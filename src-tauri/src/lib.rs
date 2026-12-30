mod db;
mod displays;
mod lights;
mod openrgb;
mod rgbpause;
mod update;
mod seiren;
mod media;

use base64::Engine;
use media::{bridge::Bridge, MediaHub, Playback, SourceInfo};
use rusqlite::Connection;
use serde::Serialize;
use serde_json::{json, Map, Value};
use std::sync::Mutex;
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, State, WindowEvent,
};

struct Db(Mutex<Connection>);
struct CloseToTray(Mutex<bool>);

fn lock<T>(m: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    m.lock().unwrap_or_else(|e| e.into_inner())
}

#[tauri::command]
fn db_list(db: State<Db>, table: String) -> Result<Vec<Map<String, Value>>, String> {
    db::list(&lock(&db.0), &table)
}

#[tauri::command]
fn db_put(db: State<Db>, table: String, row: Map<String, Value>) -> Result<(), String> {
    db::put(&lock(&db.0), &table, &row)
}

#[tauri::command]
fn db_delete(db: State<Db>, table: String, id: Option<String>) -> Result<(), String> {
    db::delete(&lock(&db.0), &table, id.as_deref())
}

/// Only paths picked in a native save dialog reach this command.
#[tauri::command]
fn write_text(path: String, contents: String) -> Result<(), String> {
    if !path.ends_with(".json") {
        return Err("only .json exports are allowed".into());
    }
    std::fs::write(path, contents).map_err(|e| e.to_string())
}

#[tauri::command]
fn playback_current(hub: State<MediaHub>) -> Option<Playback> {
    hub.current()
}

// Async: the platform calls block, which must not happen on the interface thread.
#[tauri::command]
async fn media_command(app: AppHandle, action: String, value: f64) -> Result<(), String> {
    media::command(&app, &action, value)
}

#[tauri::command]
fn media_configure(app: AppHandle, hub: State<MediaHub>, preferred: Option<String>, disabled: Vec<String>) {
    hub.configure(&app, preferred, disabled)
}

#[derive(Serialize)]
struct SourceStatus {
    sources: Vec<SourceInfo>,
    errors: std::collections::HashMap<String, String>,
    token: String,
    clients: usize,
}

#[tauri::command]
fn source_status(hub: State<MediaHub>, bridge: State<Bridge>) -> SourceStatus {
    SourceStatus { sources: hub.sources(), errors: hub.errors(), token: bridge.token(), clients: bridge.clients() }
}

#[tauri::command]
fn new_bridge_token(db: State<Db>, bridge: State<Bridge>) -> Result<String, String> {
    let token = random_token()?;
    db::put(&lock(&db.0), "settings", json!({"key": "bridgeToken", "value": token}).as_object().unwrap())?;
    bridge.set_token(token.clone());
    Ok(token)
}

fn random_token() -> Result<String, String> {
    let mut bytes = [0u8; 16];
    getrandom::getrandom(&mut bytes).map_err(|e| e.to_string())?;
    Ok(bytes.iter().map(|b| format!("{b:02x}")).collect())
}

#[tauri::command]
fn list_displays(app: AppHandle) -> Vec<displays::Display> {
    displays::list(&app)
}

// Async: creating a window from a synchronous command deadlocks on Windows.
#[tauri::command]
async fn overlay_sync(app: AppHandle, overlays: Vec<displays::Overlay>) -> Result<(), String> {
    displays::sync(&app, overlays)
}

#[tauri::command]
fn set_close_to_tray(state: State<CloseToTray>, enabled: bool) {
    *lock(&state.0) = enabled;
}

#[tauri::command]
fn wallpaper() -> Result<String, String> {
    #[cfg(windows)]
    let path = std::path::PathBuf::from(std::env::var("APPDATA").map_err(|e| e.to_string())?)
        .join("Microsoft\\Windows\\Themes\\TranscodedWallpaper");
    #[cfg(target_os = "macos")]
    let path = {
        let out = std::process::Command::new("/usr/bin/osascript")
            .args(["-e", "tell application \"System Events\" to get picture of current desktop"])
            .output()
            .map_err(|e| e.to_string())?;
        if !out.status.success() {
            return Err(String::from_utf8_lossy(&out.stderr).into());
        }
        std::path::PathBuf::from(String::from_utf8_lossy(&out.stdout).trim())
    };
    #[cfg(not(any(windows, target_os = "macos")))]
    let path = std::path::PathBuf::from("/nonexistent");
    let bytes = std::fs::read(path).map_err(|e| e.to_string())?;
    let mime = if bytes.starts_with(&[0x89, b'P']) { "image/png" } else { "image/jpeg" };
    Ok(format!("data:{mime};base64,{}", base64::engine::general_purpose::STANDARD.encode(bytes)))
}

#[tauri::command]
fn log_path(app: AppHandle) -> Result<String, String> {
    app.path().app_log_dir().map(|p| p.display().to_string()).map_err(|e| e.to_string())
}

// Async: discovery waits a couple of seconds for answers.
#[tauri::command]
async fn lights_scan(app: AppHandle, state: State<'_, lights::Lights>) -> Result<lights::Scan, String> {
    let dir = app.path().app_local_data_dir().map_err(|e| e.to_string())?.join("openrgb");
    let lights = state.inner().clone();
    let found = tauri::async_runtime::spawn_blocking(move || lights::scan(Some(&dir))).await.map_err(|e| e.to_string())?;
    lights.set_devices(found.devices.clone());
    Ok(found)
}

// Async: waits for the answer to the Windows permission prompt.
#[tauri::command]
async fn rgb_pause(app: AppHandle, lights: State<'_, lights::Lights>, on: bool) -> Result<(), String> {
    if !on {
        rgbpause::resume();
        return Ok(());
    }
    let dir = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
    tauri::async_runtime::spawn_blocking(move || rgbpause::pause(&dir)).await.map_err(|e| e.to_string())??;
    // Devices the other programs were holding have to be taken over again.
    lights.retake();
    Ok(())
}

#[tauri::command]
async fn update_check(app: AppHandle) -> Result<Option<update::Update>, String> {
    let dir = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
    let current = app.package_info().version.to_string();
    tauri::async_runtime::spawn_blocking(move || update::check(&dir, &current)).await.map_err(|e| e.to_string())?
}

#[tauri::command]
async fn update_install(app: AppHandle) -> Result<(), String> {
    let dir = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
    let current = app.package_info().version.to_string();
    tauri::async_runtime::spawn_blocking(move || update::install(&dir, &current)).await.map_err(|e| e.to_string())??;
    if cfg!(windows) {
        app.exit(0);
    }
    Ok(())
}

#[tauri::command]
fn lights_mic(lights: State<lights::Lights>) -> Option<lights::Device> {
    let mic = lights::seiren();
    lights.set_mic(mic.clone());
    mic
}

#[tauri::command]
fn lights_apply(app: AppHandle, lights: State<lights::Lights>, config: lights::Config) {
    lights.apply(config, move |preview| {
        let _ = app.emit("lights", preview);
    })
}

fn show_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}

fn tray(app: &AppHandle) -> tauri::Result<()> {
    let menu = Menu::with_items(
        app,
        &[
            &MenuItem::with_id(app, "open", "LumiVerse", true, None::<&str>)?,
            &MenuItem::with_id(app, "toggle", "Lyrics on/off  |  Paroles", true, None::<&str>)?,
            &MenuItem::with_id(app, "unlock", "Unlock overlay  |  Déverrouiller", true, None::<&str>)?,
            &MenuItem::with_id(app, "quit", "Quit  |  Quitter", true, None::<&str>)?,
        ],
    )?;
    let mut builder = TrayIconBuilder::new()
        .menu(&menu)
        .show_menu_on_left_click(false)
        .tooltip("LumiVerse")
        .on_menu_event(|app, event| match event.id.as_ref() {
            "open" => show_main(app),
            "quit" => app.exit(0),
            other => {
                let _ = app.emit("tray", other);
            }
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                show_main(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }
    builder.build(app)?;
    Ok(())
}

pub fn run() {
    let result = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| show_main(app)))
        .plugin(tauri_plugin_log::Builder::new().level(log::LevelFilter::Info).build())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_autostart::init(tauri_plugin_autostart::MacosLauncher::LaunchAgent, None))
        .manage(MediaHub::default())
        .manage(Bridge::default())
        .manage(lights::Lights::default())
        .manage(CloseToTray(Mutex::new(true)))
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&dir)?;
            let conn = db::open(&dir.join("lumiverse.db"))?;
            let stored = db::list(&conn, "settings")?
                .into_iter()
                .find(|r| r["key"] == "bridgeToken")
                .and_then(|r| r["value"].as_str().map(String::from));
            let token = match stored {
                Some(t) => t,
                None => {
                    let t = random_token()?;
                    db::put(&conn, "settings", json!({"key": "bridgeToken", "value": t}).as_object().unwrap())?;
                    t
                }
            };
            app.state::<Bridge>().set_token(token);
            app.manage(Db(Mutex::new(conn)));
            let handle = app.handle();
            media::start(handle);
            media::bridge::start(handle);
            displays::watch(handle);
            if let Err(e) = tray(handle) {
                log::warn!("tray unavailable: {e}");
                *lock(&app.state::<CloseToTray>().0) = false;
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() != "main" {
                return;
            }
            if let WindowEvent::CloseRequested { api, .. } = event {
                if *lock(&window.state::<CloseToTray>().0) {
                    api.prevent_close();
                    let _ = window.hide();
                } else {
                    window.app_handle().exit(0);
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            db_list, db_put, db_delete, write_text, playback_current, media_configure, source_status,
            new_bridge_token, media_command, list_displays, overlay_sync, set_close_to_tray, wallpaper, log_path,
            lights_scan, lights_apply, lights_mic, rgb_pause, update_check, update_install
        ])
        .build(tauri::generate_context!())
        .map(|app| {
            app.run(|app, event| {
                if let tauri::RunEvent::Exit = event {
                    app.state::<lights::Lights>().stop();
                    openrgb::stop();
                }
            })
        });
    if let Err(e) = result {
        log::error!("fatal: {e}");
        std::process::exit(1);
    }
}
