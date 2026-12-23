use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindowBuilder};

#[derive(Serialize, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Display {
    pub id: String,
    pub name: String,
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
    pub scale: f64,
    pub primary: bool,
}

/// Bounds are fractions of the monitor, so they survive resolution changes.
#[derive(Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Overlay {
    pub display_id: String,
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
    pub click_through: bool,
    pub always_on_top: bool,
    pub desktop: bool,
}

pub fn list(app: &AppHandle) -> Vec<Display> {
    let primary = app.primary_monitor().ok().flatten().map(|m| *m.position());
    let monitors = app.available_monitors().unwrap_or_default();
    monitors
        .iter()
        .enumerate()
        .map(|(i, m)| {
            let name = m.name().cloned().unwrap_or_else(|| format!("Display {}", i + 1));
            Display {
                id: name.clone(),
                name,
                x: m.position().x,
                y: m.position().y,
                width: m.size().width,
                height: m.size().height,
                scale: m.scale_factor(),
                primary: primary == Some(*m.position()),
            }
        })
        .collect()
}

pub fn label(display_id: &str) -> String {
    let safe: String = display_id.chars().map(|c| if c.is_ascii_alphanumeric() { c } else { '_' }).collect();
    format!("overlay-{safe}")
}

pub fn sync(app: &AppHandle, wanted: Vec<Overlay>) -> Result<(), String> {
    let displays = list(app);
    let mut keep = Vec::new();
    for o in wanted {
        let Some(d) = displays.iter().find(|d| d.id == o.display_id) else { continue };
        let name = label(&d.id);
        let window = match app.get_webview_window(&name) {
            Some(w) => w,
            None => {
                let url = format!("index.html?overlay={}", encode(&d.id));
                WebviewWindowBuilder::new(app, &name, WebviewUrl::App(url.into()))
                    .title("LumiVerse")
                    .transparent(true)
                    .decorations(false)
                    .shadow(false)
                    .skip_taskbar(true)
                    .focused(false)
                    .visible(false)
                    .build()
                    .map_err(|e| e.to_string())?
            }
        };
        let e = |e: tauri::Error| e.to_string();
        window.set_position(PhysicalPosition::new(d.x + (o.x * d.width as f64).round() as i32, d.y + (o.y * d.height as f64).round() as i32)).map_err(e)?;
        window.set_size(PhysicalSize::new((o.width * d.width as f64).round() as u32, (o.height * d.height as f64).round() as u32)).map_err(e)?;
        window.set_ignore_cursor_events(o.click_through).map_err(e)?;
        window.set_resizable(!o.click_through).map_err(e)?;
        window.set_always_on_bottom(o.desktop).map_err(e)?;
        window.set_always_on_top(o.always_on_top && !o.desktop).map_err(e)?;
        window.show().map_err(e)?;
        keep.push(name);
    }
    for (name, w) in app.webview_windows() {
        if name.starts_with("overlay-") && !keep.contains(&name) {
            let _ = w.destroy();
        }
    }
    Ok(())
}

fn encode(s: &str) -> String {
    s.bytes().map(|b| if b.is_ascii_alphanumeric() { (b as char).to_string() } else { format!("%{b:02X}") }).collect()
}

/// Tauri exposes no monitor hotplug event.
pub fn watch(app: &AppHandle) {
    let app = app.clone();
    std::thread::spawn(move || {
        let mut last = list(&app);
        loop {
            std::thread::sleep(std::time::Duration::from_secs(3));
            let now = list(&app);
            if now != last {
                last = now.clone();
                let _ = app.emit("displays", now);
            }
        }
    });
}
