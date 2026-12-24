//! Reads Global System Media Transport Controls sessions.

use super::{
    now_ms,
    timeline::{estimate, Anchor},
    Controls, MediaHub, Playback, Track,
};
use base64::Engine;
use std::{collections::HashMap, thread, time::Duration};
use tauri::{AppHandle, Manager};
use windows::{
    Media::MediaPlaybackAutoRepeatMode as Repeat,
    Media::Control::{
        GlobalSystemMediaTransportControlsSession as Session, GlobalSystemMediaTransportControlsSessionManager as Manager_,
        GlobalSystemMediaTransportControlsSessionPlaybackStatus as Status,
    },
    Storage::Streams::{DataReader, IRandomAccessStreamReference},
    Win32::System::WinRT::{RoInitialize, RO_INIT_MULTITHREADED},
};

/// 100 ns intervals between 1601 and 1970.
const EPOCH_GAP: i64 = 116_444_736_000_000_000;

fn friendly(id: &str) -> String {
    let low = id.to_lowercase();
    for (key, name) in [
        ("spotify", "Spotify"), ("applemusic", "Apple Music"), ("itunes", "iTunes"), ("chrome", "Google Chrome"),
        ("msedge", "Microsoft Edge"), ("firefox", "Firefox"), ("zunemusic", "Media Player"), ("vlc", "VLC"),
    ] {
        if low.contains(key) {
            return name.into();
        }
    }
    id.split(['!', '\\']).next_back().unwrap_or(id).trim_end_matches(".exe").into()
}

fn artwork(reference: IRandomAccessStreamReference) -> windows::core::Result<String> {
    let stream = reference.OpenReadAsync()?.get()?;
    let size = stream.Size()?.min(4_000_000) as u32;
    let reader = DataReader::CreateDataReader(&stream)?;
    reader.LoadAsync(size)?.get()?;
    let mut bytes = vec![0u8; size as usize];
    reader.ReadBytes(&mut bytes)?;
    let mime = if bytes.starts_with(&[0x89, b'P']) { "image/png" } else { "image/jpeg" };
    Ok(format!("data:{mime};base64,{}", base64::engine::general_purpose::STANDARD.encode(bytes)))
}

fn read(
    session: &Session,
    art: &mut HashMap<String, (String, Option<String>, u32)>,
    anchors: &mut HashMap<String, (String, Anchor)>,
) -> windows::core::Result<Option<Playback>> {
    let app_id = session.SourceAppUserModelId()?.to_string_lossy();
    let props = session.TryGetMediaPropertiesAsync()?.get()?;
    let title = props.Title()?.to_string_lossy();
    if title.is_empty() {
        return Ok(None);
    }
    let artist = props.Artist()?.to_string_lossy();
    let info = session.GetPlaybackInfo()?;
    let playing = info.PlaybackStatus()? == Status::Playing;
    let rate = info.PlaybackRate().and_then(|r| r.Value()).unwrap_or(1.0);
    let timeline = session.GetTimelineProperties()?;
    let start = timeline.StartTime()?.Duration;
    let duration = (timeline.EndTime()?.Duration - start).max(0) as f64 / 1e7;
    let raw = (timeline.Position()?.Duration - start).max(0) as f64 / 1e7;
    let updated = (timeline.LastUpdatedTime()?.UniversalTime - EPOCH_GAP) / 10_000;
    let now = now_ms();
    let song = format!("{artist}\u{0}{title}");
    let previous = anchors.get(&app_id).filter(|(s, _)| *s == song).map(|(_, a)| *a);
    let (mut position, anchor) = estimate(previous, raw, updated, playing, rate, now);
    anchors.insert(app_id.clone(), (song, anchor));
    if duration > 0.0 {
        position = position.min(duration);
    }
    // Some players publish the cover after the title, so retry a few times.
    let key = format!("{artist}\u{0}{title}");
    let entry = art.entry(app_id.clone()).or_insert_with(|| (String::new(), None, 0));
    if entry.0 != key {
        *entry = (key, None, 0);
    }
    if entry.2 < 20 {
        entry.2 += 1;
        if entry.2 <= 2 || entry.1.is_none() {
            entry.1 = props.Thumbnail().and_then(artwork).ok().or(entry.1.take());
        }
    }
    let c = info.Controls()?;
    let controls = Controls {
        toggle: c.IsPlayPauseToggleEnabled().unwrap_or(false) || c.IsPlayEnabled().unwrap_or(false) || c.IsPauseEnabled().unwrap_or(false),
        next: c.IsNextEnabled().unwrap_or(false),
        previous: c.IsPreviousEnabled().unwrap_or(false),
        seek: c.IsPlaybackPositionEnabled().unwrap_or(false),
        shuffle: c.IsShuffleEnabled().unwrap_or(false),
        repeat: c.IsRepeatEnabled().unwrap_or(false),
    };
    let shuffle = info.IsShuffleActive().and_then(|r| r.Value()).unwrap_or(false);
    let repeat = match info.AutoRepeatMode().and_then(|r| r.Value()) {
        Ok(Repeat::Track) => 1,
        Ok(Repeat::List) => 2,
        _ => 0,
    };
    Ok(Some(Playback {
        source: format!("windows:{app_id}"),
        source_name: friendly(&app_id),
        track: Track { title, artist, album: props.AlbumTitle()?.to_string_lossy(), duration, artwork: entry.1.clone() },
        playing,
        position,
        rate,
        sampled_at: now,
        controls,
        shuffle,
        repeat,
    }))
}

pub fn control(app_id: &str, action: &str, value: f64) -> Result<(), String> {
    // SAFETY: repeated initialisation of the same apartment type is harmless.
    let _ = unsafe { RoInitialize(RO_INIT_MULTITHREADED) };
    let run = || -> windows::core::Result<bool> {
        for session in Manager_::RequestAsync()?.get()?.GetSessions()? {
            if session.SourceAppUserModelId()?.to_string_lossy() != app_id {
                continue;
            }
            return match action {
                "toggle" => session.TryTogglePlayPauseAsync()?.get(),
                "next" => session.TrySkipNextAsync()?.get(),
                "previous" => session.TrySkipPreviousAsync()?.get(),
                "seek" => {
                    let start = session.GetTimelineProperties()?.StartTime()?.Duration;
                    session.TryChangePlaybackPositionAsync(start + (value * 1e7) as i64)?.get()
                }
                "shuffle" => session.TryChangeShuffleActiveAsync(value > 0.5)?.get(),
                "repeat" => {
                    let mode = match value as u8 { 1 => Repeat::Track, 2 => Repeat::List, _ => Repeat::None };
                    session.TryChangeAutoRepeatModeAsync(mode)?.get()
                }
                _ => Ok(false),
            };
        }
        Ok(false)
    };
    match run() {
        Ok(true) => Ok(()),
        Ok(false) => Err("the player refused the command".into()),
        Err(e) => Err(e.message()),
    }
}

pub fn run(app: AppHandle) {
    let hub = app.state::<MediaHub>();
    // SAFETY: called once on this dedicated thread before any WinRT use.
    let _ = unsafe { RoInitialize(RO_INIT_MULTITHREADED) };
    let mut art = HashMap::new();
    let mut anchors = HashMap::new();
    let mut manager = None;
    loop {
        if manager.is_none() {
            match Manager_::RequestAsync().and_then(|op| op.get()) {
                Ok(m) => {
                    manager = Some(m);
                    hub.set_error("windows", None);
                }
                Err(e) => {
                    log::error!("media sessions unavailable: {e}");
                    hub.set_error("windows", Some(e.message()));
                    thread::sleep(Duration::from_secs(5));
                    continue;
                }
            }
        }
        match manager.as_ref().unwrap().GetSessions() {
            Ok(list) => {
                let found = list.into_iter().filter_map(|s| read(&s, &mut art, &mut anchors).ok().flatten()).collect();
                hub.publish(&app, "windows:", found);
            }
            Err(e) => {
                log::warn!("media session list failed: {e}");
                manager = None;
            }
        }
        thread::sleep(Duration::from_millis(200));
    }
}
