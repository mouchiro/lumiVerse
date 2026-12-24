pub mod bridge;
#[cfg(any(windows, test))]
mod timeline;
#[cfg(target_os = "macos")]
mod macos;
#[cfg(windows)]
mod windows_smtc;

use serde::{Deserialize, Serialize};
use std::{collections::HashMap, sync::Mutex, thread, time::Duration};
use tauri::{AppHandle, Emitter, Manager};

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
pub struct Track {
    pub title: String,
    #[serde(default)]
    pub artist: String,
    #[serde(default)]
    pub album: String,
    #[serde(default)]
    pub duration: f64,
    #[serde(default)]
    pub artwork: Option<String>,
}

/// What the current player accepts.
#[derive(Serialize, Deserialize, Clone, Copy, Debug, Default, PartialEq)]
#[serde(default)]
pub struct Controls {
    pub toggle: bool,
    pub next: bool,
    pub previous: bool,
    pub seek: bool,
    pub shuffle: bool,
    pub repeat: bool,
}

#[derive(Serialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct Playback {
    pub source: String,
    pub source_name: String,
    pub track: Track,
    pub playing: bool,
    pub position: f64,
    pub rate: f64,
    pub sampled_at: i64,
    pub controls: Controls,
    pub shuffle: bool,
    /// 0 off, 1 current track, 2 whole list.
    pub repeat: u8,
}

pub fn now_ms() -> i64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis() as i64).unwrap_or(0)
}

#[derive(Default)]
struct Inner {
    sources: HashMap<String, Playback>,
    preferred: Option<String>,
    disabled: Vec<String>,
    last: Option<Playback>,
    errors: HashMap<String, String>,
}

#[derive(Default)]
pub struct MediaHub(Mutex<Inner>);

#[derive(Serialize)]
pub struct SourceInfo {
    pub id: String,
    pub name: String,
    pub playing: bool,
    pub title: String,
}

/// The extension is more precise than the system session of the same browser tab.
fn shadowed(p: &Playback, all: &HashMap<String, Playback>, disabled: &[String]) -> bool {
    p.source.starts_with("windows:")
        && !disabled.iter().any(|d| d == "browser:")
        && all.values().any(|o| o.source.starts_with("browser:") && o.track.title == p.track.title)
}

/// A change worth telling the interface about: track, state or a jump in position.
pub fn differs(a: &Playback, b: &Playback) -> bool {
    let expected = a.position + if a.playing { (b.sampled_at - a.sampled_at) as f64 / 1000.0 * a.rate } else { 0.0 };
    a.source != b.source
        || a.playing != b.playing
        || a.controls != b.controls
        || a.shuffle != b.shuffle
        || a.repeat != b.repeat
        || a.track.title != b.track.title
        || a.track.artist != b.track.artist
        || a.track.artwork.is_some() != b.track.artwork.is_some()
        || (a.track.duration - b.track.duration).abs() > 0.5
        || (expected - b.position).abs() > 0.15
        || b.sampled_at - a.sampled_at > 1000
}

impl MediaHub {
    /// Replaces every session owned by a provider (ids are prefixed `provider:`).
    pub fn publish(&self, app: &AppHandle, provider: &str, sessions: Vec<Playback>) {
        let mut inner = self.0.lock().unwrap_or_else(|e| e.into_inner());
        inner.sources.retain(|id, _| !id.starts_with(provider));
        for s in sessions {
            inner.sources.insert(s.source.clone(), s);
        }
        Self::emit(app, &mut inner);
    }

    fn emit(app: &AppHandle, inner: &mut Inner) {
        let allowed = |p: &&Playback| {
            !inner.disabled.iter().any(|d| p.source.starts_with(d.as_str())) && !shadowed(p, &inner.sources, &inner.disabled)
        };
        let chosen = inner
            .preferred
            .as_ref()
            .and_then(|id| inner.sources.get(id))
            .filter(allowed)
            .or_else(|| {
                inner.sources.values().filter(allowed).max_by_key(|p| {
                    let sticky = inner.last.as_ref().is_some_and(|l| l.source == p.source);
                    (p.playing, sticky, p.sampled_at)
                })
            })
            .cloned();
        let changed = match (&inner.last, &chosen) {
            (Some(a), Some(b)) => differs(a, b),
            (None, None) => false,
            _ => true,
        };
        if changed {
            inner.last = chosen.clone();
            let _ = app.emit("playback", chosen);
        }
    }

    pub fn configure(&self, app: &AppHandle, preferred: Option<String>, disabled: Vec<String>) {
        let mut inner = self.0.lock().unwrap_or_else(|e| e.into_inner());
        inner.preferred = preferred;
        inner.disabled = disabled;
        inner.last = None;
        Self::emit(app, &mut inner);
        if inner.last.is_none() {
            let _ = app.emit("playback", None::<Playback>);
        }
    }

    pub fn current(&self) -> Option<Playback> {
        self.0.lock().unwrap_or_else(|e| e.into_inner()).last.clone()
    }

    pub fn sources(&self) -> Vec<SourceInfo> {
        let inner = self.0.lock().unwrap_or_else(|e| e.into_inner());
        let mut out: Vec<_> = inner
            .sources
            .values()
            .map(|p| SourceInfo { id: p.source.clone(), name: p.source_name.clone(), playing: p.playing, title: p.track.title.clone() })
            .collect();
        out.sort_by(|a, b| a.id.cmp(&b.id));
        out
    }

    pub fn errors(&self) -> HashMap<String, String> {
        self.0.lock().unwrap_or_else(|e| e.into_inner()).errors.clone()
    }

    pub fn set_error(&self, provider: &str, error: Option<String>) {
        let mut inner = self.0.lock().unwrap_or_else(|e| e.into_inner());
        match error {
            Some(e) => inner.errors.insert(provider.into(), e),
            None => inner.errors.remove(provider),
        };
    }
}

/// Sends a transport command to the player currently shown.
pub fn command(app: &AppHandle, action: &str, value: f64) -> Result<(), String> {
    if !matches!(action, "toggle" | "next" | "previous" | "seek" | "shuffle" | "repeat") || !value.is_finite() || value < 0.0 {
        return Err(format!("unknown command {action}"));
    }
    let current = app.state::<MediaHub>().current().ok_or("no player")?;
    if current.source.starts_with("browser:") {
        app.state::<bridge::Bridge>().send(&current.source, action, value);
        return Ok(());
    }
    #[cfg(windows)]
    if let Some(id) = current.source.strip_prefix("windows:") {
        return windows_smtc::control(id, action, value);
    }
    #[cfg(target_os = "macos")]
    if let Some(player) = current.source.strip_prefix("mac:") {
        return macos::control(player, action, value);
    }
    Err("this player cannot be controlled".into())
}

pub fn start(app: &AppHandle) {
    #[cfg(windows)]
    {
        let app = app.clone();
        thread::spawn(move || windows_smtc::run(app));
    }
    #[cfg(target_os = "macos")]
    {
        let app = app.clone();
        thread::spawn(move || macos::run(app));
    }
    // Expires browser sessions whose tab or extension went silent.
    let app = app.clone();
    thread::spawn(move || loop {
        thread::sleep(Duration::from_secs(2));
        app.state::<bridge::Bridge>().expire(&app);
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    fn at(position: f64, sampled_at: i64, playing: bool) -> Playback {
        Playback { source: "x:1".into(), playing, position, rate: 1.0, sampled_at, ..Default::default() }
    }

    #[test]
    fn detects_seeks_and_pauses_but_not_normal_progress() {
        assert!(!differs(&at(10.0, 0, true), &at(10.5, 500, true)));
        assert!(differs(&at(10.0, 0, true), &at(42.0, 500, true)));
        assert!(differs(&at(10.0, 0, true), &at(10.5, 500, false)));
    }
}
