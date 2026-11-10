//! Jadwal: ekspresi cron lima kolom, diperiksa sekali per menit oleh satu timer di dalam proses.
//!
//! Waktu dihitung dengan selisih UTC yang tetap (`server.utc_offset`), bukan basis data zona waktu, supaya
//! tidak menambah dependensi. Itu tepat untuk zona tanpa waktu musim panas seperti WIB; di zona yang punya,
//! jadwal bergeser satu jam selama setengah tahun.

use std::{
    sync::Arc,
    time::{Duration, SystemTime, UNIX_EPOCH},
};

use tokio::task::JoinHandle;

use crate::{
    agent::{self, Source},
    app::App,
    telegram,
};

/// Ekspresi cron: `menit jam tanggal bulan hari`. Mendukung `*`, angka, rentang `a-b`, daftar `a,b`,
/// dan langkah `*/n` atau `a-b/n`. Hari 0 dan 7 sama-sama Minggu. Nama bulan dan hari tidak didukung.
#[derive(Debug, Default, Clone, PartialEq)]
pub struct Cron {
    minutes: u64,
    hours: u64,
    days: u64,
    months: u64,
    weekdays: u64,
    any_day: bool,
    any_weekday: bool,
}

/// Waktu kalender setempat.
#[derive(Debug, PartialEq)]
pub struct Civil {
    pub year: i64,
    pub month: u32,
    pub day: u32,
    pub hour: u32,
    pub minute: u32,
    /// 0 = Minggu.
    pub weekday: u32,
}

fn field(text: &str, name: &str, min: u32, max: u32) -> Result<u64, String> {
    let bad = || format!("kolom {name} \"{text}\" tidak sah (rentang {min}-{max})");
    let number = |part: &str| part.parse::<u32>().ok().filter(|value| (min..=max).contains(value)).ok_or_else(bad);
    let mut bits = 0u64;
    for part in text.split(',') {
        let (range, step) = match part.split_once('/') {
            Some((range, step)) => (range, step.parse::<u32>().ok().filter(|step| *step > 0).ok_or_else(bad)?),
            None => (part, 1),
        };
        let (first, last) = match range.split_once('-') {
            _ if range == "*" => (min, max),
            Some((first, last)) => (number(first)?, number(last)?),
            // `5/15` berarti mulai dari 5 sampai akhir; `5` saja berarti hanya 5.
            None => (number(range)?, if part.contains('/') { max } else { number(range)? }),
        };
        if first > last {
            return Err(bad());
        }
        for value in (first..=last).step_by(step as usize) {
            bits |= 1 << value;
        }
    }
    Ok(bits)
}

impl Cron {
    pub fn parse(text: &str) -> Result<Cron, String> {
        let parts: Vec<&str> = text.split_whitespace().collect();
        let [minute, hour, day, month, weekday] = parts[..] else {
            return Err(format!("cron \"{text}\" harus lima kolom: menit jam tanggal bulan hari"));
        };
        let mut weekdays = field(weekday, "hari", 0, 7)?;
        if weekdays & (1 << 7) != 0 {
            weekdays = (weekdays & !(1 << 7)) | 1;
        }
        Ok(Cron {
            minutes: field(minute, "menit", 0, 59)?,
            hours: field(hour, "jam", 0, 23)?,
            days: field(day, "tanggal", 1, 31)?,
            months: field(month, "bulan", 1, 12)?,
            weekdays,
            any_day: day == "*",
            any_weekday: weekday == "*",
        })
    }

    pub fn matches(&self, time: &Civil) -> bool {
        let has = |bits: u64, value: u32| bits & (1 << value) != 0;
        let day = has(self.days, time.day);
        let weekday = has(self.weekdays, time.weekday);
        // Aturan cron: bila tanggal dan hari sama-sama dibatasi, cukup salah satunya cocok.
        let date = match (self.any_day, self.any_weekday) {
            (true, true) => true,
            (true, false) => weekday,
            (false, true) => day,
            (false, false) => day || weekday,
        };
        has(self.minutes, time.minute) && has(self.hours, time.hour) && has(self.months, time.month) && date
    }
}

/// Selisih UTC seperti `+07:00` atau `-03:30`, dalam detik.
pub fn parse_offset(text: &str) -> Result<i32, String> {
    let bad = || format!("utc_offset \"{text}\" harus berbentuk +HH:MM atau -HH:MM");
    let (sign, rest) = match text.as_bytes().first() {
        Some(b'+') => (1, &text[1..]),
        Some(b'-') => (-1, &text[1..]),
        _ => return Err(bad()),
    };
    let (hours, minutes) = rest.split_once(':').ok_or_else(bad)?;
    let hours = hours.parse::<i32>().ok().filter(|hours| (0..=14).contains(hours)).ok_or_else(bad)?;
    let minutes = minutes.parse::<i32>().ok().filter(|minutes| (0..60).contains(minutes)).ok_or_else(bad)?;
    Ok(sign * (hours * 3600 + minutes * 60))
}

/// Detik Unix menjadi waktu kalender di selisih UTC yang diberikan.
pub fn civil(unix: i64, offset_seconds: i32) -> Civil {
    let local = unix + i64::from(offset_seconds);
    let (days, seconds) = (local.div_euclid(86_400), local.rem_euclid(86_400));
    // Hari sejak 1970 ke tahun-bulan-tanggal, dengan tahun yang dimulai Maret supaya Februari di akhir.
    let shifted = days + 719_468;
    let (era, day_of_era) = (shifted.div_euclid(146_097), shifted.rem_euclid(146_097));
    let year_of_era = (day_of_era - day_of_era / 1_460 + day_of_era / 36_524 - day_of_era / 146_096) / 365;
    let day_of_year = day_of_era - (365 * year_of_era + year_of_era / 4 - year_of_era / 100);
    let march_month = (5 * day_of_year + 2) / 153;
    let day = day_of_year - (153 * march_month + 2) / 5 + 1;
    let month = if march_month < 10 { march_month + 3 } else { march_month - 9 };
    Civil {
        year: year_of_era + era * 400 + i64::from(month <= 2),
        month: month as u32,
        day: day as u32,
        hour: (seconds / 3600) as u32,
        minute: (seconds % 3600 / 60) as u32,
        weekday: (days + 4).rem_euclid(7) as u32, // 1 Januari 1970 hari Kamis
    }
}

fn unix_now() -> i64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|elapsed| elapsed.as_secs() as i64).unwrap_or(0)
}

/// Timer jadwal: bangun di awal tiap menit. Menit yang terlewat saat daemon mati tidak dikejar.
pub async fn run(app: Arc<App>) {
    loop {
        let wait = 60 - unix_now().rem_euclid(60);
        tokio::time::sleep(Duration::from_secs(wait as u64)).await;
        tick(&app, unix_now());
    }
}

/// Menjalankan semua jadwal yang jatuh pada menit `unix`. Tiap jadwal berjalan di tugasnya sendiri supaya
/// giliran yang lama tidak menahan timer; pegangannya dikembalikan untuk tes.
pub fn tick(app: &Arc<App>, unix: i64) -> Vec<JoinHandle<()>> {
    let minute = unix.div_euclid(60);
    let time = civil(minute * 60, app.config.server.offset_seconds);
    let due = app.config.schedules.iter().enumerate().filter(|(_, schedule)| schedule.when.matches(&time));
    due.map(|(index, _)| tokio::spawn(fire(app.clone(), index, minute))).collect()
}

async fn fire(app: Arc<App>, index: usize, minute: i64) {
    let schedule = &app.config.schedules[index];
    match app.db.claim_run(&schedule.id, minute) {
        Ok(true) => {}
        // Sudah dijalankan untuk menit ini, misalnya daemon restart di dalam menit yang sama.
        Ok(false) => return,
        Err(error) => {
            eprintln!("db: {error}");
            return;
        }
    }
    let Some(agent) = app.config.agents.iter().position(|agent| agent.id == schedule.agent) else { return };

    let _turn = app.turns[agent].clone().lock_owned().await;
    let result = match app.db.conversation_for(&schedule.agent, &format!("schedule:{}", schedule.id)) {
        Ok(conversation) => agent::run_turn(&app, agent, conversation, &schedule.prompt, Source::Background, |_| {}).await,
        Err(error) => {
            eprintln!("db: {error}");
            Err("database gagal dibaca atau ditulis".into())
        }
    };
    let (ok, output) = match result {
        Ok(text) => (true, text),
        Err(message) => {
            eprintln!("jadwal {}: {message}", schedule.id);
            (false, message)
        }
    };
    if let Err(error) = app.db.finish_run(&schedule.id, minute, ok, &output) {
        eprintln!("db: {error}");
    }
    if let Some(chat) = schedule.telegram_chat {
        if let Some(bot) = app.config.telegram.iter().position(|bot| bot.agent == schedule.agent) {
            let text = if ok { output } else { format!("Jadwal \"{}\" gagal: {output}", schedule.id) };
            telegram::send_text(&app, bot, chat, &text).await;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn at(month: u32, day: u32, hour: u32, minute: u32, weekday: u32) -> Civil {
        Civil { year: 2026, month, day, hour, minute, weekday }
    }

    #[test]
    fn fields_accept_lists_ranges_and_steps() {
        let cron = Cron::parse("*/15 7-9,22 * * *").unwrap();
        assert!(cron.matches(&at(11, 10, 7, 0, 2)) && cron.matches(&at(11, 10, 22, 45, 2)));
        assert!(!cron.matches(&at(11, 10, 7, 10, 2)) && !cron.matches(&at(11, 10, 10, 0, 2)));

        let from = Cron::parse("5/20 0 1 1 *").unwrap();
        assert!(from.matches(&at(1, 1, 0, 5, 4)) && from.matches(&at(1, 1, 0, 45, 4)) && !from.matches(&at(1, 1, 0, 0, 4)));
        assert!(!from.matches(&at(2, 1, 0, 5, 0)));
    }

    #[test]
    fn day_and_weekday_follow_the_cron_rule() {
        let weekdays = Cron::parse("0 7 * * 1-5").unwrap();
        assert!(weekdays.matches(&at(11, 10, 7, 0, 2)) && !weekdays.matches(&at(11, 8, 7, 0, 0)));
        assert_eq!(Cron::parse("0 7 * * 7").unwrap(), Cron::parse("0 7 * * 0").unwrap());

        // Keduanya dibatasi: tanggal 1 ATAU hari Jumat.
        let either = Cron::parse("0 7 1 * 5").unwrap();
        assert!(either.matches(&at(11, 1, 7, 0, 0)) && either.matches(&at(11, 13, 7, 0, 5)) && !either.matches(&at(11, 10, 7, 0, 2)));
    }

    #[test]
    fn bad_expressions_say_which_field() {
        for (text, word) in [("* * * *", "lima kolom"), ("60 * * * *", "menit"), ("* 24 * * *", "jam"), ("* * 0 * *", "tanggal"), ("* * * 13 *", "bulan"), ("* * * * 8", "hari"), ("*/0 * * * *", "menit"), ("9-3 * * * *", "menit"), ("a * * * *", "menit")] {
            let error = Cron::parse(text).unwrap_err();
            assert!(error.contains(word), "{text} -> {error}");
        }
    }

    #[test]
    fn unix_time_becomes_local_calendar_time() {
        assert_eq!(civil(0, 0), Civil { year: 1970, month: 1, day: 1, hour: 0, minute: 0, weekday: 4 });
        // 29 Februari 2000 pukul 12.00 UTC, hari Selasa.
        assert_eq!(civil(951_825_600, 0), Civil { year: 2000, month: 2, day: 29, hour: 12, minute: 0, weekday: 2 });
        // 31 Desember 2026 pukul 23.30 UTC sudah 1 Januari 2027 pukul 06.30 di WIB, hari Jumat.
        assert_eq!(civil(1_798_759_800, 7 * 3600), Civil { year: 2027, month: 1, day: 1, hour: 6, minute: 30, weekday: 5 });
        assert_eq!(civil(-1, 0), Civil { year: 1969, month: 12, day: 31, hour: 23, minute: 59, weekday: 3 });
    }

    #[test]
    fn offsets_are_parsed_strictly() {
        assert_eq!(parse_offset("+07:00"), Ok(25_200));
        assert_eq!(parse_offset("-03:30"), Ok(-12_600));
        assert_eq!(parse_offset("+00:00"), Ok(0));
        for bad in ["7", "07:00", "+7", "+25:00", "+07:60", "WIB"] {
            assert!(parse_offset(bad).is_err(), "{bad}");
        }
    }
}
