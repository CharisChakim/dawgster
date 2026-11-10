//! Satu file SQLite (WAL) untuk semua data. Panggilan pendek dan sinkron di balik satu Mutex: pada skala
//! homelab itu lebih murah daripada pool koneksi atau thread penulis tersendiri.

use std::{
    path::Path,
    sync::{Mutex, MutexGuard},
    time::{SystemTime, UNIX_EPOCH},
};

use rusqlite::{Connection, OptionalExtension, Result, params};
use serde::Serialize;
use serde_json::Value;

pub struct Db(Mutex<Connection>);

#[derive(Debug, Serialize, PartialEq)]
pub struct Message {
    pub role: String,
    pub content: String,
    /// Untuk jawaban agen: `tool_calls` yang dimintanya. Untuk hasil tool: `tool_call_id` dan `name`.
    pub meta: Option<Value>,
    pub created_at: i64,
}

/// Skema, satu entri per versi. Yang sudah terpasang tidak pernah diubah; perubahan ditambahkan di akhir.
const MIGRATIONS: &[&str] = &[
    "
    CREATE TABLE conversations(
        id INTEGER PRIMARY KEY,
        agent_id TEXT NOT NULL,
        created_at INTEGER NOT NULL
    );
    CREATE INDEX conversations_agent ON conversations(agent_id, id);
    CREATE TABLE messages(
        id INTEGER PRIMARY KEY,
        conversation_id INTEGER NOT NULL REFERENCES conversations(id),
        role TEXT NOT NULL,
        content TEXT NOT NULL,
        created_at INTEGER NOT NULL
    );
    CREATE INDEX messages_conversation ON messages(conversation_id, id);
    ",
    "ALTER TABLE messages ADD COLUMN meta TEXT;",
    "ALTER TABLE conversations ADD COLUMN channel TEXT NOT NULL DEFAULT 'dashboard';",
];

impl Db {
    pub fn open(path: &Path) -> Result<Db> {
        let conn = Connection::open(path)?;
        conn.pragma_update(None, "journal_mode", "WAL")?;
        conn.pragma_update(None, "synchronous", "NORMAL")?;
        Db::prepare(conn)
    }

    pub fn open_in_memory() -> Result<Db> {
        Db::prepare(Connection::open_in_memory()?)
    }

    fn prepare(conn: Connection) -> Result<Db> {
        conn.pragma_update(None, "foreign_keys", "ON")?;
        let version: i64 = conn.pragma_query_value(None, "user_version", |row| row.get(0))?;
        for (index, migration) in MIGRATIONS.iter().enumerate().skip(version as usize) {
            conn.execute_batch(&format!("BEGIN; {migration} PRAGMA user_version = {}; COMMIT;", index + 1))?;
        }
        Ok(Db(Mutex::new(conn)))
    }

    fn conn(&self) -> MutexGuard<'_, Connection> {
        // Mutex yang teracuni hanya berarti thread lain panic; koneksinya sendiri masih sah dipakai.
        self.0.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    /// Percakapan terbaru agen ini di satu kanal (`dashboard`, `telegram:<chat>`, ...), kalau sudah ada.
    pub fn find_conversation(&self, agent_id: &str, channel: &str) -> Result<Option<i64>> {
        self.conn()
            .query_row(
                "SELECT id FROM conversations WHERE agent_id = ?1 AND channel = ?2 ORDER BY id DESC LIMIT 1",
                [agent_id, channel],
                |row| row.get(0),
            )
            .optional()
    }

    /// Percakapan terbaru agen ini di satu kanal; dibuat bila belum ada.
    pub fn conversation_for(&self, agent_id: &str, channel: &str) -> Result<i64> {
        if let Some(id) = self.find_conversation(agent_id, channel)? {
            return Ok(id);
        }
        let conn = self.conn();
        conn.execute(
            "INSERT INTO conversations(agent_id, channel, created_at) VALUES (?1, ?2, ?3)",
            params![agent_id, channel, now()],
        )?;
        Ok(conn.last_insert_rowid())
    }

    pub fn add_message(&self, conversation_id: i64, role: &str, content: &str, meta: Option<&Value>) -> Result<()> {
        self.conn().execute(
            "INSERT INTO messages(conversation_id, role, content, meta, created_at) VALUES (?1, ?2, ?3, ?4, ?5)",
            params![conversation_id, role, content, meta.map(Value::to_string), now()],
        )?;
        Ok(())
    }

    /// `limit` pesan terakhir, dari yang paling lama.
    pub fn history(&self, conversation_id: i64, limit: usize) -> Result<Vec<Message>> {
        let conn = self.conn();
        let mut statement = conn.prepare(
            "SELECT role, content, meta, created_at FROM (
                 SELECT id, role, content, meta, created_at FROM messages
                 WHERE conversation_id = ?1 ORDER BY id DESC LIMIT ?2
             ) ORDER BY id ASC",
        )?;
        let rows = statement.query_map(params![conversation_id, limit as i64], |row| {
            let meta: Option<String> = row.get(2)?;
            let meta = meta.and_then(|text| serde_json::from_str(&text).ok());
            Ok(Message { role: row.get(0)?, content: row.get(1)?, meta, created_at: row.get(3)? })
        })?;
        rows.collect()
    }
}

fn now() -> i64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs() as i64).unwrap_or(0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn history_keeps_the_last_messages_in_order() {
        let db = Db::open_in_memory().unwrap();
        assert_eq!(db.find_conversation("a", "dashboard").unwrap(), None);
        let id = db.conversation_for("a", "dashboard").unwrap();
        assert_eq!(db.conversation_for("a", "dashboard").unwrap(), id);
        assert_ne!(db.conversation_for("b", "dashboard").unwrap(), id);
        assert_ne!(db.conversation_for("a", "telegram:7").unwrap(), id, "tiap kanal punya percakapannya sendiri");

        for text in ["satu", "dua", "tiga"] {
            db.add_message(id, "user", text, None).unwrap();
        }
        let last: Vec<String> = db.history(id, 2).unwrap().into_iter().map(|m| m.content).collect();
        assert_eq!(last, ["dua", "tiga"]);

        let meta = serde_json::json!({ "tool_call_id": "a1" });
        db.add_message(id, "tool", "hasil", Some(&meta)).unwrap();
        assert_eq!(db.history(id, 1).unwrap()[0].meta, Some(meta));
    }

    #[test]
    fn an_older_database_is_brought_up_to_date() {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch(&format!("{} PRAGMA user_version = 1;", MIGRATIONS[0])).unwrap();
        conn.execute("INSERT INTO conversations(agent_id, created_at) VALUES ('a', 0)", []).unwrap();
        conn.execute("INSERT INTO messages(conversation_id, role, content, created_at) VALUES (1, 'user', 'lama', 0)", []).unwrap();

        let db = Db::prepare(conn).unwrap();
        let version: i64 = db.conn().pragma_query_value(None, "user_version", |row| row.get(0)).unwrap();
        assert_eq!(version as usize, MIGRATIONS.len());
        assert_eq!(db.find_conversation("a", "dashboard").unwrap(), Some(1), "percakapan lama menjadi milik dashboard");
        let old = db.history(1, 10).unwrap();
        assert_eq!((old[0].content.as_str(), &old[0].meta), ("lama", &None));
    }
}
