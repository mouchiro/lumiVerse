//! Spotify and Apple Music through their AppleScript dictionaries.

use super::{now_ms, Controls, MediaHub, Playback, Track};
use base64::Engine;
use std::{process::Command, thread, time::Duration};
use tauri::{AppHandle, Manager};

fn script(app: &str) -> String {
    let (duration, art) = if app == "Spotify" { ("(duration of t) / 1000", "artwork url of t") } else { ("duration of t", "\"\"") };
    format!(
        "if application \"{app}\" is running then\n\
         tell application \"{app}\"\n\
         if player state is stopped then return \"\"\n\
         set t to current track\n\
         set sep to (ASCII character 31)\n\
         return (name of t) & sep & (artist of t) & sep & (album of t) & sep & ({duration}) & sep & (player position) & sep & (player state as text) & sep & ({art})\n\
         end tell\n\
         end if\n\
         return \"\""
    )
}

fn osascript(source: &str) -> Result<String, String> {
    let out = Command::new("/usr/bin/osascript").args(["-e", source]).output().map_err(|e| e.to_string())?;
    if out.status.success() {
        Ok(String::from_utf8_lossy(&out.stdout).trim_end().to_string())
    } else {
        Err(String::from_utf8_lossy(&out.stderr).trim().to_string())
    }
}

/// AppleScript formats numbers with the system decimal separator.
fn number(s: &str) -> f64 {
    s.replace(',', ".").parse().unwrap_or(0.0)
}

fn music_artwork() -> Option<String> {
    let path = std::env::temp_dir().join("lumiverse-cover");
    let source = format!(
        "tell application \"Music\"\n\
         set d to raw data of artwork 1 of current track\n\
         end tell\n\
         set f to open for access POSIX file \"{}\" with write permission\n\
         set eof f to 0\n\
         write d to f\n\
         close access f",
        path.display()
    );
    osascript(&source).ok()?;
    let bytes = std::fs::read(path).ok()?;
    let mime = if bytes.starts_with(&[0x89, b'P']) { "image/png" } else { "image/jpeg" };
    Some(format!("data:{mime};base64,{}", base64::engine::general_purpose::STANDARD.encode(bytes)))
}

pub fn control(player: &str, action: &str, value: f64) -> Result<(), String> {
    if !matches!(player, "Spotify" | "Music") {
        return Err("unknown player".into());
    }
    let verb = match action {
        "toggle" => "playpause".to_string(),
        "next" => "next track".to_string(),
        "previous" => "previous track".to_string(),
        "seek" => format!("set player position to {}", value.round() as i64),
        _ => return Err("not supported by this player".into()),
    };
    osascript(&format!("tell application \"{player}\" to {verb}")).map(|_| ())
}

pub fn run(app: AppHandle) {
    let hub = app.state::<MediaHub>();
    let mut cover: (String, Option<String>) = Default::default();
    loop {
        let mut found = Vec::new();
        for (player, name) in [("Spotify", "Spotify"), ("Music", "Apple Music")] {
            let started = now_ms();
            match osascript(&script(player)) {
                Ok(out) => {
                    hub.set_error(player, None);
                    let f: Vec<&str> = out.split('\u{1f}').collect();
                    if f.len() < 6 {
                        continue;
                    }
                    let artwork = if player == "Spotify" {
                        f.get(6).filter(|u| u.starts_with("https://")).map(|u| u.to_string())
                    } else {
                        let key = format!("{}{}", f[0], f[1]);
                        if cover.0 != key {
                            cover = (key, music_artwork());
                        }
                        cover.1.clone()
                    };
                    found.push(Playback {
                        source: format!("mac:{player}"),
                        source_name: name.into(),
                        track: Track { title: f[0].into(), artist: f[1].into(), album: f[2].into(), duration: number(f[3]), artwork },
                        playing: f[5] == "playing",
                        position: number(f[4]),
                        rate: 1.0,
                        // Midpoint of the script call approximates when the position was read.
                        sampled_at: (started + now_ms()) / 2,
                        controls: Controls { toggle: true, next: true, previous: true, seek: true, ..Default::default() },
                        ..Default::default()
                    });
                }
                Err(e) => hub.set_error(player, Some(e)),
            }
        }
        let idle = !found.iter().any(|p| p.playing);
        hub.publish(&app, "mac:", found);
        thread::sleep(Duration::from_millis(if idle { 2000 } else { 1000 }));
    }
}
