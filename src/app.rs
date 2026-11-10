//! Keadaan bersama daemon: satu nilai yang dipegang oleh web, Telegram, dan jadwal.

use std::{
    collections::HashMap,
    sync::{Arc, Mutex},
};

use tokio::sync::oneshot;

use crate::{auth::Auth, config::Config, db::Db, mcp::Mcp};

pub struct App {
    pub config: Config,
    pub db: Db,
    pub http: reqwest::Client,
    pub auth: Auth,
    pub mcp: Mcp,
    pub approvals: Approvals,
    /// Satu kunci per agen, sejajar dengan `config.agents`. Dua giliran bersamaan untuk satu agen akan
    /// saling menyelip di riwayatnya, jadi giliran dijalankan satu per satu: dashboard menolak bila
    /// kuncinya terpakai, sedangkan Telegram dan jadwal menunggu.
    pub turns: Vec<Arc<tokio::sync::Mutex<()>>>,
}

impl App {
    pub fn new(config: Config, db: Db, http: reqwest::Client) -> Arc<App> {
        let mcp = Mcp::new(&config.mcp);
        let turns = config.agents.iter().map(|_| Arc::default()).collect();
        Arc::new(App { config, db, http, auth: Auth::default(), mcp, approvals: Approvals::default(), turns })
    }
}

/// Permintaan izin menjalankan tool yang sedang menunggu jawaban pemilik di dashboard.
#[derive(Default)]
pub struct Approvals(Mutex<(u64, HashMap<u64, oneshot::Sender<bool>>)>);

impl Approvals {
    pub fn open(&self) -> (u64, oneshot::Receiver<bool>) {
        let mut state = self.0.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
        state.0 += 1;
        let id = state.0;
        let (sender, receiver) = oneshot::channel();
        state.1.insert(id, sender);
        (id, receiver)
    }

    /// `false` bila permintaan itu tidak ada (sudah dijawab, kedaluwarsa, atau tidak pernah dibuat).
    pub fn answer(&self, id: u64, allow: bool) -> bool {
        let sender = self.0.lock().unwrap_or_else(|poisoned| poisoned.into_inner()).1.remove(&id);
        sender.is_some_and(|sender| sender.send(allow).is_ok())
    }

    pub fn close(&self, id: u64) {
        self.0.lock().unwrap_or_else(|poisoned| poisoned.into_inner()).1.remove(&id);
    }
}
