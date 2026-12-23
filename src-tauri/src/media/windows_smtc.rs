//! Reads Global System Media Transport Controls sessions.

use super::{now_ms, MediaHub, Playback, Track};
use base64::Engine;
use std::{collections::HashMap, thread, time::Duration};
use tauri::{AppHandle, Manager};
use windows::{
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

fn read(session: &Session, art: &mut HashMap<String, (String, Option<String>, u32)>) -> windows::core::Result<Option<Playback>> {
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
    let mut position = (timeline.Position()?.Duration - start).max(0) as f64 / 1e7;
    // Position is only as fresh as LastUpdatedTime, so extrapolate to now.
    let updated = (timeline.LastUpdatedTime()?.UniversalTime - EPOCH_GAP) / 10_000;
    let now = now_ms();
    if playing && updated > 0 && now > updated && now - updated < 24 * 3_600_000 {
        position += (now - updated) as f64 / 1000.0 * rate;
    }
    if duration > 0.0 {
        position = position.min(duration);
    }
    // Some players publish the cover after the title, so retry a few times.
    let key = format!("{artist}\u{0}{title}");
    let entry = art.entry(app_id.clone()).or_insert_with(|| (String::new(), None, 0));
    if entry.0 != key {
        *entry = (key, None, 0);
    }
    if entry.2 < 8 {
        entry.2 += 1;
        if entry.2 <= 2 || entry.1.is_none() {
            entry.1 = props.Thumbnail().and_then(artwork).ok().or(entry.1.take());
        }
    }
    Ok(Some(Playback {
        source: format!("windows:{app_id}"),
        source_name: friendly(&app_id),
        track: Track { title, artist, album: props.AlbumTitle()?.to_string_lossy(), duration, artwork: entry.1.clone() },
        playing,
        position,
        rate,
        sampled_at: now,
    }))
}

pub fn run(app: AppHandle) {
    let hub = app.state::<MediaHub>();
    // SAFETY: called once on this dedicated thread before any WinRT use.
    let _ = unsafe { RoInitialize(RO_INIT_MULTITHREADED) };
    let mut art = HashMap::new();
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
                let found = list.into_iter().filter_map(|s| read(&s, &mut art).ok().flatten()).collect();
                hub.publish(&app, "windows:", found);
            }
            Err(e) => {
                log::warn!("media session list failed: {e}");
                manager = None;
            }
        }
        thread::sleep(Duration::from_millis(500));
    }
}
