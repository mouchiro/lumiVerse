//! Loopback WebSocket endpoint for the browser extension.

use super::{now_ms, MediaHub, Playback, Track};
use serde::Deserialize;
use std::{
    collections::HashMap,
    net::{TcpListener, TcpStream},
    sync::{
        atomic::{AtomicUsize, Ordering},
        Mutex,
    },
    thread,
};
use tauri::{AppHandle, Emitter, Manager};
use tungstenite::{
    handshake::server::{ErrorResponse, Request, Response},
    http::StatusCode,
    Message,
};

pub const PORT: u16 = 47831;
const STALE_MS: i64 = 8000;
const MAX_MESSAGE: usize = 64 * 1024;

#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "lowercase")]
pub enum Incoming {
    Hello { token: String },
    #[serde(rename_all = "camelCase")]
    State { tab: i64, site: String, track: Track, playing: bool, position: f64, rate: f64 },
    Closed { tab: i64 },
    Ping,
}

#[derive(Default)]
pub struct Bridge {
    token: Mutex<String>,
    tabs: Mutex<HashMap<String, Playback>>,
    clients: AtomicUsize,
}

impl Bridge {
    pub fn set_token(&self, token: String) {
        *self.token.lock().unwrap_or_else(|e| e.into_inner()) = token;
    }

    pub fn token(&self) -> String {
        self.token.lock().unwrap_or_else(|e| e.into_inner()).clone()
    }

    pub fn clients(&self) -> usize {
        self.clients.load(Ordering::SeqCst)
    }

    fn flush(&self, app: &AppHandle) {
        let tabs: Vec<_> = self.tabs.lock().unwrap_or_else(|e| e.into_inner()).values().cloned().collect();
        app.state::<MediaHub>().publish(app, "browser:", tabs);
    }

    pub fn expire(&self, app: &AppHandle) {
        let dropped = {
            let mut tabs = self.tabs.lock().unwrap_or_else(|e| e.into_inner());
            let before = tabs.len();
            tabs.retain(|_, p| now_ms() - p.sampled_at < STALE_MS);
            before != tabs.len()
        };
        if dropped {
            self.flush(app);
        }
    }
}

pub fn session(tab: i64, site: &str, mut track: Track, playing: bool, position: f64, rate: f64) -> Option<Playback> {
    if track.title.trim().is_empty() || !position.is_finite() || position < 0.0 {
        return None;
    }
    if !track.duration.is_finite() {
        track.duration = 0.0;
    }
    track.artwork = track.artwork.filter(|a| a.starts_with("https://"));
    Some(Playback {
        source: format!("browser:{tab}"),
        source_name: site.chars().take(40).collect(),
        track,
        playing,
        position,
        rate: if rate.is_finite() && rate > 0.0 { rate } else { 1.0 },
        sampled_at: now_ms(),
    })
}

/// Web pages can open loopback sockets, so only extension origins are accepted.
pub fn origin_allowed(origin: Option<&str>) -> bool {
    origin.is_some_and(|o| o.starts_with("chrome-extension://"))
}

fn serve(app: AppHandle, stream: TcpStream) {
    #[allow(clippy::result_large_err)]
    let check = |req: &Request, res: Response| -> Result<Response, ErrorResponse> {
        if origin_allowed(req.headers().get("origin").and_then(|v| v.to_str().ok())) {
            Ok(res)
        } else {
            let mut denied = ErrorResponse::new(None);
            *denied.status_mut() = StatusCode::FORBIDDEN;
            Err(denied)
        }
    };
    let config = tungstenite::protocol::WebSocketConfig { max_message_size: Some(MAX_MESSAGE), ..Default::default() };
    let Ok(mut ws) = tungstenite::accept_hdr_with_config(stream, check, Some(config)) else { return };
    let bridge = app.state::<Bridge>();
    let mut authed = false;
    let mut tabs: Vec<String> = Vec::new();
    while let Ok(msg) = ws.read() {
        let Message::Text(body) = msg else { continue };
        let Ok(msg) = serde_json::from_str::<Incoming>(&body) else { continue };
        match msg {
            Incoming::Hello { token } => {
                if token != bridge.token() {
                    let _ = ws.send(Message::Text(r#"{"type":"denied"}"#.into()));
                    break;
                }
                if !authed {
                    authed = true;
                    bridge.clients.fetch_add(1, Ordering::SeqCst);
                    let _ = app.emit("bridge", bridge.clients());
                }
                let _ = ws.send(Message::Text(r#"{"type":"ready"}"#.into()));
            }
            _ if !authed => break,
            Incoming::State { tab, site, track, playing, position, rate } => {
                if let Some(s) = session(tab, &site, track, playing, position, rate) {
                    if !tabs.contains(&s.source) {
                        tabs.push(s.source.clone());
                    }
                    bridge.tabs.lock().unwrap_or_else(|e| e.into_inner()).insert(s.source.clone(), s);
                    bridge.flush(&app);
                }
            }
            Incoming::Closed { tab } => {
                bridge.tabs.lock().unwrap_or_else(|e| e.into_inner()).remove(&format!("browser:{tab}"));
                bridge.flush(&app);
            }
            Incoming::Ping => {
                let _ = ws.send(Message::Text(r#"{"type":"pong"}"#.into()));
            }
        }
    }
    if authed {
        bridge.clients.fetch_sub(1, Ordering::SeqCst);
        bridge.tabs.lock().unwrap_or_else(|e| e.into_inner()).retain(|k, _| !tabs.contains(k));
        bridge.flush(&app);
        let _ = app.emit("bridge", bridge.clients());
    }
}

pub fn start(app: &AppHandle) {
    let app = app.clone();
    thread::spawn(move || match TcpListener::bind(("127.0.0.1", PORT)) {
        Ok(listener) => {
            for stream in listener.incoming().flatten() {
                let app = app.clone();
                thread::spawn(move || serve(app, stream));
            }
        }
        Err(e) => {
            log::error!("bridge port unavailable: {e}");
            app.state::<MediaHub>().set_error("browser", Some(e.to_string()));
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_extension_messages_and_filters_bad_ones() {
        let m: Incoming = serde_json::from_str(
            r#"{"type":"state","tab":3,"site":"YouTube","track":{"title":"A","artist":"B","duration":10,"artwork":"file:///etc"},"playing":true,"position":2,"rate":1}"#,
        )
        .unwrap();
        let Incoming::State { tab, site, track, playing, position, rate } = m else { panic!() };
        let s = session(tab, &site, track, playing, position, rate).unwrap();
        assert_eq!(s.source, "browser:3");
        assert!(s.track.artwork.is_none());
        assert!(session(1, "x", Track::default(), true, 0.0, 1.0).is_none());
        assert!(!origin_allowed(Some("https://evil.example")));
        assert!(origin_allowed(Some("chrome-extension://abc")));
    }
}
