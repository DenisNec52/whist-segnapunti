//! Stanze in memoria. La partita vera sta sul dispositivo di chi segna:
//! se il server riparte, il suo prossimo invio ricrea la stanza.

use std::{
    collections::HashMap,
    sync::{Arc, Mutex, MutexGuard, PoisonError},
    time::Duration,
};

use serde_json::json;
use sha2::{Digest, Sha256};
use subtle::ConstantTimeEq;
use tokio::{sync::watch, time::Instant};
use whist_core::Game;

/// Senza 0/O e 1/I/L, facili da confondere.
const ALPHABET: &[u8; 31] = b"23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const CODE_LEN: usize = 5;

type Hash = [u8; 32];

#[derive(Debug, PartialEq, Eq)]
pub enum RoomError {
    NotFound,
    Forbidden,
    ServerFull,
    RoomFull,
    Random,
}

struct Room {
    token: Hash,
    rev: u64,
    updated: Instant,
    /// Ultimo messaggio "state"; quando il mittente sparisce la stanza è chiusa.
    state: watch::Sender<Arc<str>>,
}

pub struct Rooms {
    map: Mutex<HashMap<String, Room>>,
    max_rooms: usize,
    max_viewers: usize,
    ttl: Duration,
}

fn message(rev: u64, game: &Game) -> Arc<str> {
    json!({ "type": "state", "rev": rev, "game": game })
        .to_string()
        .into()
}

fn hash(token: &str) -> Hash {
    Sha256::digest(token).into()
}

fn random_code() -> Result<String, RoomError> {
    let mut code = String::with_capacity(CODE_LEN);
    while code.len() < CODE_LEN {
        let mut bytes = [0u8; 8];
        getrandom::fill(&mut bytes).map_err(|_| RoomError::Random)?;
        // 248 = 31 * 8: oltre si scarta, così le lettere sono equiprobabili.
        let letters = bytes.iter().filter(|&&b| b < 248);
        code.extend(
            letters
                .map(|&b| char::from(ALPHABET[usize::from(b) % 31]))
                .take(CODE_LEN - code.len()),
        );
    }
    Ok(code)
}

fn random_token() -> Result<String, RoomError> {
    let mut bytes = [0u8; 32];
    getrandom::fill(&mut bytes).map_err(|_| RoomError::Random)?;
    Ok(bytes.iter().map(|b| format!("{b:02x}")).collect())
}

/// Il codice in maiuscolo, se ha la forma giusta.
fn normalize(code: &str) -> Result<String, RoomError> {
    let code = code.to_ascii_uppercase();
    if code.len() == CODE_LEN && code.bytes().all(|b| ALPHABET.contains(&b)) {
        Ok(code)
    } else {
        Err(RoomError::NotFound)
    }
}

impl Rooms {
    pub fn new(max_rooms: usize, max_viewers: usize, ttl: Duration) -> Self {
        Rooms {
            map: Mutex::default(),
            max_rooms,
            max_viewers,
            ttl,
        }
    }

    fn lock(&self) -> MutexGuard<'_, HashMap<String, Room>> {
        self.map.lock().unwrap_or_else(PoisonError::into_inner)
    }

    fn insert(
        &self,
        map: &mut HashMap<String, Room>,
        code: String,
        token: Hash,
        rev: u64,
        game: &Game,
    ) -> Result<(), RoomError> {
        if map.len() >= self.max_rooms {
            return Err(RoomError::ServerFull);
        }
        let room = Room {
            token,
            rev,
            updated: Instant::now(),
            state: watch::Sender::new(message(rev, game)),
        };
        map.insert(code, room);
        Ok(())
    }

    /// Restituisce codice e token.
    pub fn create(&self, rev: u64, game: &Game) -> Result<(String, String), RoomError> {
        let token = random_token()?;
        let mut map = self.lock();
        let code = loop {
            let code = random_code()?;
            if !map.contains_key(&code) {
                break code;
            }
        };
        self.insert(&mut map, code.clone(), hash(&token), rev, game)?;
        Ok((code, token))
    }

    pub fn update(&self, code: &str, token: &str, rev: u64, game: &Game) -> Result<(), RoomError> {
        let code = normalize(code)?;
        let token = hash(token);
        let mut map = self.lock();
        let Some(room) = map.get_mut(&code) else {
            return self.insert(&mut map, code, token, rev, game);
        };
        if !bool::from(room.token.ct_eq(&token)) {
            return Err(RoomError::Forbidden);
        }
        room.updated = Instant::now();
        if rev > room.rev {
            room.rev = rev;
            room.state.send_replace(message(rev, game));
        }
        Ok(())
    }

    pub fn close(&self, code: &str, token: &str) -> Result<(), RoomError> {
        let code = normalize(code)?;
        let mut map = self.lock();
        let room = map.get(&code).ok_or(RoomError::NotFound)?;
        if !bool::from(room.token.ct_eq(&hash(token))) {
            return Err(RoomError::Forbidden);
        }
        map.remove(&code);
        Ok(())
    }

    pub fn watch(&self, code: &str) -> Result<watch::Receiver<Arc<str>>, RoomError> {
        let code = normalize(code)?;
        let map = self.lock();
        let room = map.get(&code).ok_or(RoomError::NotFound)?;
        if room.state.receiver_count() >= self.max_viewers {
            return Err(RoomError::RoomFull);
        }
        Ok(room.state.subscribe())
    }

    /// Chiude le stanze senza aggiornamenti da troppo tempo.
    pub fn sweep(&self) {
        self.lock().retain(|_, r| r.updated.elapsed() < self.ttl);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn codici_e_token() {
        for _ in 0..500 {
            let code = random_code().unwrap();
            assert_eq!(normalize(&code.to_lowercase()), Ok(code));
        }
        assert_eq!(random_token().unwrap().len(), 64);
        for bad in ["", "ABCD", "ABCDEF", "ABCD0", "ABCDé", "AB/DE"] {
            assert!(normalize(bad).is_err());
        }
    }
}
