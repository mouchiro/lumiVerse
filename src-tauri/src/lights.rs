//! RGB peripherals through the OpenRGB SDK server, and WLED, Govee and LIFX lights on the local network.

use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::io::{self, Read, Write};
use std::net::{Ipv4Addr, SocketAddr, TcpStream, UdpSocket};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

pub type Rgb = [u8; 3];

pub const OPENRGB: &str = "127.0.0.1:6742";
const OPENRGB_LIGHT: i32 = 11;
/// DRGB carries at most 490 LEDs; WLED ignores the ones a strip does not have.
const WLED_LEDS: usize = 490;

#[derive(Clone, Serialize, Debug)]
pub struct Device {
    pub id: String,
    pub name: String,
    /// openrgb, razer, wled, govee or lifx
    pub kind: &'static str,
    pub category: &'static str,
    pub leds: usize,
    /// "pc" for peripherals, "room" for lamps and strips
    pub group: &'static str,
    #[serde(skip)]
    addr: Option<SocketAddr>,
    #[serde(skip)]
    index: u32,
    #[serde(skip)]
    mac: [u8; 8],
    #[serde(skip)]
    before: Vec<Rgb>,
}

#[derive(Serialize)]
pub struct Scan {
    pub devices: Vec<Device>,
    pub openrgb: bool,
    pub errors: Vec<String>,
}

#[derive(Deserialize, Clone, Default)]
pub struct Group {
    pub on: bool,
    pub effect: String,
    pub colors: Vec<String>,
}

#[derive(Deserialize, Clone, Default)]
pub struct Config {
    pub pc: Group,
    pub room: Group,
    pub speed: f32,
    pub brightness: f32,
    /// Ids of devices the user left out.
    pub off: Vec<String>,
}

fn parse_hex(s: &str) -> Option<Rgb> {
    let s = s.strip_prefix('#')?;
    let channel = |i: usize| u8::from_str_radix(s.get(i..i + 2)?, 16).ok();
    Some([channel(0)?, channel(2)?, channel(4)?])
}

fn mix(a: Rgb, b: Rgb, t: f32) -> Rgb {
    std::array::from_fn(|i| (a[i] as f32 + (b[i] as f32 - a[i] as f32) * t).round() as u8)
}

fn around(colors: &[Rgb], position: f32) -> Rgb {
    let scaled = position.rem_euclid(1.0) * colors.len() as f32;
    let i = scaled as usize % colors.len();
    mix(colors[i], colors[(i + 1) % colors.len()], scaled.fract())
}

/// Colors of `n` LEDs at time `t`. Cycles stay under 0.6 Hz so nothing strobes.
pub fn frame(effect: &str, colors: &[Rgb], n: usize, t: f32, speed: f32, brightness: f32) -> Vec<Rgb> {
    let fallback = [[255, 255, 255]];
    let colors = if colors.is_empty() { &fallback[..] } else { colors };
    let turns = t * (0.03 + 0.57 * (speed.clamp(1.0, 100.0) / 100.0));
    let level = brightness.clamp(0.0, 100.0) / 100.0;
    (0..n)
        .map(|i| {
            let at = i as f32 / n as f32;
            let (color, dim) = match effect {
                "breath" => {
                    let pulse = 0.5 - 0.5 * (turns * std::f32::consts::TAU).cos();
                    (colors[turns as usize % colors.len()], 0.12 + 0.88 * pulse)
                }
                "wave" => (around(colors, at - turns), 1.0),
                "cycle" => (around(colors, turns), 1.0),
                // A single LED has nothing to chase along, so it fades between colors.
                "chase" if n == 1 => (around(colors, turns), 1.0),
                "chase" => (colors[((at + turns) * colors.len() as f32) as usize % colors.len()], 1.0),
                _ => (colors[i * colors.len() / n], 1.0),
            };
            std::array::from_fn(|c| (color[c] as f32 * dim * level).round() as u8)
        })
        .collect()
}

// OpenRGB SDK, protocol version 0.

fn send_packet(stream: &mut TcpStream, device: u32, kind: u32, data: &[u8]) -> io::Result<()> {
    let mut out = b"ORGB".to_vec();
    for value in [device, kind, data.len() as u32] {
        out.extend(value.to_le_bytes());
    }
    out.extend(data);
    stream.write_all(&out)
}

fn read_packet(stream: &mut TcpStream, expected: u32) -> io::Result<Vec<u8>> {
    loop {
        let mut head = [0u8; 16];
        stream.read_exact(&mut head)?;
        let size = u32::from_le_bytes(head[12..16].try_into().unwrap()) as usize;
        if &head[..4] != b"ORGB" || size > 4_000_000 {
            return Err(io::Error::new(io::ErrorKind::InvalidData, "not an OpenRGB packet"));
        }
        let mut data = vec![0; size];
        stream.read_exact(&mut data)?;
        // The server may push a "device list changed" notice before the answer.
        if u32::from_le_bytes(head[8..12].try_into().unwrap()) == expected {
            return Ok(data);
        }
    }
}

struct Cursor<'a>(&'a [u8]);

impl Cursor<'_> {
    fn take(&mut self, n: usize) -> Option<&[u8]> {
        if n > self.0.len() {
            return None;
        }
        let (head, tail) = self.0.split_at(n);
        self.0 = tail;
        Some(head)
    }
    fn u16(&mut self) -> Option<u16> {
        Some(u16::from_le_bytes(self.take(2)?.try_into().ok()?))
    }
    fn u32(&mut self) -> Option<u32> {
        Some(u32::from_le_bytes(self.take(4)?.try_into().ok()?))
    }
    fn text(&mut self) -> Option<String> {
        let n = self.u16()? as usize;
        Some(String::from_utf8_lossy(self.take(n)?).trim_end_matches('\0').to_string())
    }
}

/// Returns type, name and current LED colors.
pub fn parse_controller(data: &[u8]) -> Option<(i32, String, Vec<Rgb>)> {
    let mut c = Cursor(data);
    c.u32()?;
    let kind = c.u32()? as i32;
    let name = c.text()?;
    for _ in 0..4 {
        c.text()?;
    }
    let modes = c.u16()?;
    c.u32()?;
    for _ in 0..modes {
        c.text()?;
        c.take(9 * 4)?;
        let colors = c.u16()? as usize;
        c.take(colors * 4)?;
    }
    for _ in 0..c.u16()? {
        c.text()?;
        c.take(4 * 4)?;
        if c.u16()? > 0 {
            let height = c.u32()? as usize;
            let width = c.u32()? as usize;
            c.take(height.checked_mul(width)?.checked_mul(4)?)?;
        }
    }
    for _ in 0..c.u16()? {
        c.text()?;
        c.u32()?;
    }
    let count = c.u16()?;
    let colors = (0..count).map(|_| c.take(4).map(|p| [p[0], p[1], p[2]])).collect::<Option<Vec<_>>>()?;
    Some((kind, name, colors))
}

fn category(kind: i32) -> &'static str {
    const NAMES: [&str; 19] = [
        "motherboard", "memory", "gpu", "cooler", "strip", "keyboard", "mouse", "mousemat", "headset", "stand",
        "gamepad", "light", "speaker", "virtual", "storage", "case", "microphone", "accessory", "keypad",
    ];
    NAMES.get(kind as usize).copied().unwrap_or("other")
}

fn update_leds(stream: &mut TcpStream, index: u32, colors: &[Rgb]) -> io::Result<()> {
    let mut data = ((6 + colors.len() * 4) as u32).to_le_bytes().to_vec();
    data.extend((colors.len() as u16).to_le_bytes());
    for [r, g, b] in colors {
        data.extend([*r, *g, *b, 0]);
    }
    send_packet(stream, index, 1050, &data)
}

fn openrgb_connect() -> io::Result<TcpStream> {
    let stream = TcpStream::connect_timeout(&OPENRGB.parse().unwrap(), Duration::from_millis(400))?;
    stream.set_read_timeout(Some(Duration::from_secs(2)))?;
    stream.set_write_timeout(Some(Duration::from_secs(1)))?;
    stream.set_nodelay(true)?;
    let mut stream = stream;
    send_packet(&mut stream, 0, 50, b"LumiVerse\0")?;
    Ok(stream)
}

fn openrgb_devices(stream: &mut TcpStream) -> io::Result<Vec<Device>> {
    send_packet(stream, 0, 0, &[])?;
    let reply = read_packet(stream, 0)?;
    let count = reply.get(..4).map_or(0, |b| u32::from_le_bytes(b.try_into().unwrap())).min(64);
    let mut devices = Vec::new();
    for index in 0..count {
        send_packet(stream, index, 1, &[])?;
        let Some((kind, name, before)) = parse_controller(&read_packet(stream, 1)?) else { continue };
        if before.is_empty() {
            continue;
        }
        devices.push(Device {
            id: format!("openrgb:{index}:{name}"),
            name,
            kind: "openrgb",
            category: category(kind),
            leds: before.len(),
            group: if kind == OPENRGB_LIGHT { "room" } else { "pc" },
            addr: None,
            index,
            mac: [0; 8],
            before,
        });
    }
    Ok(devices)
}

/// Right after starting, the server lists devices while it is still finding them: wait for the count to settle.
pub fn wait_for_detection(limit: Duration) {
    let Ok(mut stream) = openrgb_connect() else { return };
    let deadline = Instant::now() + limit;
    let (mut last, mut since) = (0, Instant::now());
    while Instant::now() < deadline {
        let count = send_packet(&mut stream, 0, 0, &[]).and_then(|_| read_packet(&mut stream, 0)).map_or(0, |r| r.first().copied().unwrap_or(0));
        if count != last {
            (last, since) = (count, Instant::now());
        }
        let quiet = if last == 0 { 12 } else { 4 };
        if since.elapsed() >= Duration::from_secs(quiet) {
            return;
        }
        std::thread::sleep(Duration::from_millis(500));
    }
}

fn lamp(kind: &'static str, id: String, name: String, addr: SocketAddr, leds: usize) -> Device {
    Device { id, name, kind, category: "light", leds, group: "room", addr: Some(addr), index: 0, mac: [0; 8], before: Vec::new() }
}

/// Reads datagrams until the deadline. Windows reports unreachable peers as errors, which are skipped.
fn collect(socket: &UdpSocket, wait: Duration, mut each: impl FnMut(&[u8], SocketAddr)) -> io::Result<()> {
    socket.set_read_timeout(Some(Duration::from_millis(150)))?;
    let deadline = Instant::now() + wait;
    let mut buffer = [0u8; 2048];
    while Instant::now() < deadline {
        if let Ok((n, from)) = socket.recv_from(&mut buffer) {
            each(&buffer[..n], from);
        }
    }
    Ok(())
}

/// The one peripheral driven directly rather than through OpenRGB.
pub fn seiren() -> Option<Device> {
    crate::seiren::present().then(|| Device {
        id: "razer:056f".into(),
        name: "Razer Seiren V3 Chroma".into(),
        kind: "razer",
        category: "microphone",
        leds: crate::seiren::LEDS,
        group: "pc",
        addr: None,
        index: 0,
        mac: [0; 8],
        before: Vec::new(),
    })
}

fn govee_scan() -> io::Result<Vec<Device>> {
    // The protocol fixes the reply port, so only one program can scan at a time.
    let socket = UdpSocket::bind((Ipv4Addr::UNSPECIFIED, 4002))?;
    socket.send_to(br#"{"msg":{"cmd":"scan","data":{"account_topic":"reserve"}}}"#, "239.255.255.250:4001")?;
    let mut found: Vec<Device> = Vec::new();
    collect(&socket, Duration::from_millis(1500), |bytes, from| {
        let Ok(value) = serde_json::from_slice::<serde_json::Value>(bytes) else { return };
        let data = &value["msg"]["data"];
        let (Some(mac), Some(sku)) = (data["device"].as_str(), data["sku"].as_str()) else { return };
        let id = format!("govee:{mac}");
        if found.iter().all(|d| d.id != id) {
            found.push(lamp("govee", id, format!("Govee {sku}"), SocketAddr::new(from.ip(), 4003), 1));
        }
    })?;
    Ok(found)
}

pub fn lifx_packet(kind: u16, mac: [u8; 8], tagged: bool, payload: &[u8]) -> Vec<u8> {
    let mut out = ((36 + payload.len()) as u16).to_le_bytes().to_vec();
    out.extend(if tagged { 0x3400u16 } else { 0x1400 }.to_le_bytes());
    out.extend(0x4C75_6D69u32.to_le_bytes());
    out.extend(mac);
    out.extend([0; 16]);
    out.extend(kind.to_le_bytes());
    out.extend([0; 2]);
    out.extend(payload);
    out
}

/// SetColor payload: LIFX takes hue, saturation, brightness and a white temperature.
pub fn lifx_color([r, g, b]: Rgb, millis: u32) -> Vec<u8> {
    let (r, g, b) = (r as f32 / 255.0, g as f32 / 255.0, b as f32 / 255.0);
    let max = r.max(g).max(b);
    let span = max - r.min(g).min(b);
    let hue = if span == 0.0 {
        0.0
    } else if max == r {
        ((g - b) / span).rem_euclid(6.0)
    } else if max == g {
        (b - r) / span + 2.0
    } else {
        (r - g) / span + 4.0
    } / 6.0;
    let saturation = if max == 0.0 { 0.0 } else { span / max };
    let mut out = vec![0];
    for value in [hue, saturation, max] {
        out.extend(((value * 65535.0).round() as u16).to_le_bytes());
    }
    out.extend(3500u16.to_le_bytes());
    out.extend(millis.to_le_bytes());
    out
}

fn lifx_scan() -> io::Result<Vec<Device>> {
    let socket = UdpSocket::bind((Ipv4Addr::UNSPECIFIED, 0))?;
    socket.set_broadcast(true)?;
    socket.send_to(&lifx_packet(2, [0; 8], true, &[]), (Ipv4Addr::BROADCAST, 56700))?;
    let mut found: Vec<Device> = Vec::new();
    collect(&socket, Duration::from_millis(1500), |bytes, from| {
        // StateService (3) announcing the UDP service (1).
        if bytes.len() < 41 || u16::from_le_bytes([bytes[32], bytes[33]]) != 3 || bytes[36] != 1 {
            return;
        }
        let mac: [u8; 8] = bytes[8..16].try_into().unwrap();
        let hex: String = mac[..6].iter().map(|b| format!("{b:02x}")).collect();
        let id = format!("lifx:{hex}");
        if found.iter().all(|d| d.id != id) {
            let mut device = lamp("lifx", id, format!("LIFX {}", &hex[6..]), SocketAddr::new(from.ip(), 56700), 1);
            device.mac = mac;
            found.push(device);
        }
    })?;
    Ok(found)
}

fn wled_scan() -> Result<Vec<Device>, mdns_sd::Error> {
    let daemon = mdns_sd::ServiceDaemon::new()?;
    let events = daemon.browse("_wled._tcp.local.")?;
    let deadline = Instant::now() + Duration::from_millis(2000);
    let mut found: Vec<Device> = Vec::new();
    while let Some(left) = deadline.checked_duration_since(Instant::now()) {
        let Ok(event) = events.recv_timeout(left) else { break };
        if let mdns_sd::ServiceEvent::ServiceResolved(info) = event {
            let name = info.get_fullname().split("._wled").next().unwrap_or("WLED").to_string();
            let id = format!("wled:{name}");
            let Some(ip) = info.get_addresses().iter().find(|a| a.is_ipv4()) else { continue };
            let ip: std::net::IpAddr = ip.to_string().parse().unwrap_or(Ipv4Addr::UNSPECIFIED.into());
            if found.iter().all(|d| d.id != id) {
                found.push(lamp("wled", id, name, SocketAddr::new(ip, 21324), 0));
            }
        }
    }
    let _ = daemon.shutdown();
    Ok(found)
}

/// `openrgb_dir` is where the app keeps its own copy of OpenRGB.
pub fn scan(openrgb_dir: Option<&std::path::Path>) -> Scan {
    let mut errors = Vec::new();
    let mut openrgb = false;
    let (mut devices, govee, lifx, wled) = std::thread::scope(|s| {
        let govee = s.spawn(govee_scan);
        let lifx = s.spawn(lifx_scan);
        let wled = s.spawn(wled_scan);
        if let Some(Err(e)) = openrgb_dir.map(crate::openrgb::ensure) {
            errors.push(format!("OpenRGB: {e}"));
        }
        let devices = match openrgb_connect() {
            Ok(mut stream) => {
                openrgb = true;
                openrgb_devices(&mut stream).map_err(|e| errors.push(format!("OpenRGB: {e}"))).unwrap_or_default()
            }
            Err(_) => Vec::new(),
        };
        (devices, govee.join(), lifx.join(), wled.join())
    });
    for (name, result) in [("Govee", govee), ("LIFX", lifx)] {
        match result {
            Ok(Ok(found)) => devices.extend(found),
            Ok(Err(e)) => errors.push(format!("{name}: {e}")),
            Err(_) => errors.push(name.to_string()),
        }
    }
    match wled {
        Ok(Ok(found)) => devices.extend(found),
        Ok(Err(e)) => errors.push(format!("WLED: {e}")),
        Err(_) => errors.push("WLED".to_string()),
    }
    devices.extend(seiren());
    Scan { devices, openrgb, errors }
}

#[derive(Default)]
struct State {
    config: Config,
    devices: Vec<Device>,
    running: bool,
    retake: bool,
}

#[derive(Default, Clone)]
pub struct Lights(Arc<Mutex<State>>);

/// What each group is showing, for the preview in the app.
#[derive(Serialize, Clone, Default)]
pub struct Preview {
    pub pc: Vec<Rgb>,
    pub room: Vec<Rgb>,
}

fn active(config: &Config, device: &Device) -> bool {
    let group = if device.group == "pc" { &config.pc } else { &config.room };
    group.on && !config.off.contains(&device.id)
}

/// Sends frames to the devices and remembers which ones it has taken over.
struct Output {
    udp: UdpSocket,
    openrgb: Option<TcpStream>,
    mic: Option<crate::seiren::Mic>,
    held: HashMap<String, Device>,
    last: HashMap<String, (Instant, Vec<Rgb>)>,
    retry: HashMap<String, Instant>,
}

impl Output {
    fn new() -> io::Result<Self> {
        Ok(Output { udp: UdpSocket::bind((Ipv4Addr::UNSPECIFIED, 0))?, openrgb: None, mic: None, held: HashMap::new(), last: HashMap::new(), retry: HashMap::new() })
    }

    fn openrgb(&mut self) -> io::Result<&mut TcpStream> {
        if self.openrgb.is_none() {
            self.openrgb = Some(openrgb_connect()?);
        }
        Ok(self.openrgb.as_mut().unwrap())
    }

    fn light_mic(&mut self, colors: &[Rgb]) -> io::Result<()> {
        match &self.mic {
            Some(mic) => mic.light(colors),
            None => {
                self.mic = Some(crate::seiren::Mic::open(colors)?);
                Ok(())
            }
        }
    }

    fn take(&mut self, device: &Device) -> io::Result<()> {
        match device.kind {
            // Custom mode lets the SDK drive every LED.
            "openrgb" => send_packet(self.openrgb()?, device.index, 1100, &[])?,
            "govee" => {
                self.udp.send_to(br#"{"msg":{"cmd":"turn","data":{"value":1}}}"#, device.addr.unwrap())?;
            }
            "lifx" => {
                self.udp.send_to(&lifx_packet(21, device.mac, false, &[1]), device.addr.unwrap())?;
            }
            _ => {}
        }
        Ok(())
    }

    /// Puts back what can be: OpenRGB colors and the microphone's color cycle. WLED returns to its own effect by itself.
    fn release(&mut self, id: &str) {
        self.last.remove(id);
        let Some(device) = self.held.remove(id) else { return };
        if device.kind == "openrgb" {
            if let Ok(stream) = self.openrgb() {
                let _ = update_leds(stream, device.index, &device.before);
            }
        }
        if device.kind == "razer" {
            if let Some(mic) = self.mic.take() {
                let _ = mic.release();
            }
        }
    }

    fn send(&mut self, device: &Device, config: &Config, t: f32) -> io::Result<()> {
        // Lamps drop commands sent too fast.
        let interval = Duration::from_millis(match device.kind {
            "govee" => 150,
            "lifx" => 100,
            "razer" => 66,
            _ => 45,
        });
        if self.retry.get(&device.id).is_some_and(|at| Instant::now() < *at) {
            return Ok(());
        }
        if self.last.get(&device.id).is_some_and(|(at, _)| at.elapsed() < interval) {
            return Ok(());
        }
        let group = if device.group == "pc" { &config.pc } else { &config.room };
        let colors: Vec<Rgb> = group.colors.iter().filter_map(|c| parse_hex(c)).collect();
        let leds = if device.kind == "wled" { WLED_LEDS } else { device.leds };
        let out = frame(&group.effect, &colors, leds, t, config.speed, config.brightness);
        // Rewriting an unchanged color makes some devices blink. Network lamps still need a reminder.
        let refresh = match device.kind {
            "wled" => Some(Duration::from_secs(1)),
            "govee" | "lifx" => Some(Duration::from_secs(5)),
            _ => None,
        };
        if self.last.get(&device.id).is_some_and(|(at, sent)| *sent == out && refresh.is_none_or(|r| at.elapsed() < r)) {
            return Ok(());
        }
        if !self.held.contains_key(&device.id) {
            self.take(device)?;
            self.held.insert(device.id.clone(), device.clone());
        }
        match device.kind {
            "openrgb" => update_leds(self.openrgb()?, device.index, &out)?,
            "razer" => self.light_mic(&out)?,
            "wled" => {
                // DRGB; the strip leaves realtime mode 2 s after the last packet.
                let mut data = vec![2, 2];
                data.extend(out.iter().flatten());
                self.udp.send_to(&data, device.addr.unwrap())?;
            }
            "govee" => {
                let [r, g, b] = out[0];
                let message = serde_json::json!({"msg":{"cmd":"colorwc","data":{"color":{"r":r,"g":g,"b":b},"colorTemInKelvin":0}}});
                self.udp.send_to(message.to_string().as_bytes(), device.addr.unwrap())?;
            }
            _ => {
                self.udp.send_to(&lifx_packet(102, device.mac, false, &lifx_color(out[0], 100)), device.addr.unwrap())?;
            }
        }
        self.last.insert(device.id.clone(), (Instant::now(), out));
        Ok(())
    }
}

impl Lights {
    pub fn set_devices(&self, devices: Vec<Device>) {
        let mut state = self.lock();
        let mut devices = devices;
        // A rescan during an animation reads the animated colors, so keep the originals.
        if state.running {
            for device in &mut devices {
                if let Some(known) = state.devices.iter().find(|d| d.id == device.id) {
                    device.before.clone_from(&known.before);
                }
            }
        }
        state.devices = devices;
    }

    /// Adds or removes the microphone as it is plugged and unplugged, without a new search.
    pub fn set_mic(&self, mic: Option<Device>) {
        let mut state = self.lock();
        state.devices.retain(|d| d.kind != "razer");
        state.devices.extend(mic);
    }

    fn lock(&self) -> std::sync::MutexGuard<'_, State> {
        self.0.lock().unwrap_or_else(|e| e.into_inner())
    }

    /// Sends the mode selection and colors again on the next frame.
    pub fn retake(&self) {
        self.lock().retake = true;
    }

    /// Stores the settings and starts the animation thread when something is on.
    pub fn apply(&self, config: Config, mut notify: impl FnMut(Preview) + Send + 'static) {
        let mut state = self.lock();
        let wanted = config.pc.on || config.room.on;
        state.config = config;
        if !wanted || state.running {
            return;
        }
        state.running = true;
        drop(state);
        let shared = self.clone();
        std::thread::spawn(move || shared.run(&mut notify));
    }

    fn run(&self, notify: &mut dyn FnMut(Preview)) {
        let mut output = match Output::new() {
            Ok(o) => o,
            Err(e) => {
                log::warn!("lights unavailable: {e}");
                self.lock().running = false;
                return;
            }
        };
        let start = Instant::now();
        let mut previewed = start;
        let mut failed: HashSet<String> = HashSet::new();
        loop {
            let (config, devices) = {
                let mut state = self.lock();
                let done = !state.config.pc.on && !state.config.room.on;
                if done {
                    state.running = false;
                }
                (state.config.clone(), if done { Vec::new() } else { state.devices.clone() })
            };
            if std::mem::take(&mut self.lock().retake) {
                output.held.clear();
                output.last.clear();
                output.mic = None;
            }
            let dropped: Vec<String> = output
                .held
                .keys()
                .filter(|id| !devices.iter().any(|d| &d.id == *id && active(&config, d)))
                .cloned()
                .collect();
            for id in dropped {
                output.release(&id);
            }
            if !config.pc.on && !config.room.on {
                notify(Preview::default());
                return;
            }
            let t = start.elapsed().as_secs_f32();
            for device in devices.iter().filter(|d| active(&config, d)) {
                match output.send(device, &config, t) {
                    Ok(()) => {
                        failed.remove(&device.id);
                    }
                    Err(e) => {
                        if device.kind == "openrgb" {
                            output.openrgb = None;
                            output.held.remove(&device.id);
                        }
                        if device.kind == "razer" {
                            output.mic = None;
                            output.held.remove(&device.id);
                        }
                        output.last.remove(&device.id);
                        output.retry.insert(device.id.clone(), Instant::now() + Duration::from_secs(2));
                        if failed.insert(device.id.clone()) {
                            log::warn!("{}: {e}", device.name);
                        }
                    }
                }
            }
            if previewed.elapsed() >= Duration::from_millis(100) {
                previewed = Instant::now();
                let show = |g: &Group| {
                    let colors: Vec<Rgb> = g.colors.iter().filter_map(|c| parse_hex(c)).collect();
                    if g.on { frame(&g.effect, &colors, 24, t, config.speed, config.brightness) } else { Vec::new() }
                };
                notify(Preview { pc: show(&config.pc), room: show(&config.room) });
            }
            std::thread::sleep(Duration::from_millis(25));
        }
    }

    /// Stops everything and waits for the colors to be restored, used when quitting.
    pub fn stop(&self) {
        {
            let mut state = self.lock();
            state.config.pc.on = false;
            state.config.room.on = false;
        }
        for _ in 0..40 {
            if !self.lock().running {
                return;
            }
            std::thread::sleep(Duration::from_millis(25));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn effects_fill_every_led_and_respect_brightness() {
        let colors = [[200, 0, 0], [0, 0, 200]];
        for effect in ["static", "breath", "wave", "cycle", "chase"] {
            assert_eq!(frame(effect, &colors, 7, 1.3, 50.0, 100.0).len(), 7);
            assert!(frame(effect, &colors, 7, 1.3, 50.0, 0.0).iter().all(|c| *c == [0, 0, 0]));
        }
        assert_eq!(frame("static", &colors, 4, 0.0, 50.0, 50.0), vec![[100, 0, 0], [100, 0, 0], [0, 0, 100], [0, 0, 100]]);
    }

    /// Runs against tests/fake_lights.py, which stands in for every kind of device.
    #[test]
    #[ignore]
    fn drives_simulated_devices() {
        let found = scan(None);
        for device in &found.devices {
            println!("{} {} {} {}", device.kind, device.group, device.leds, device.name);
        }
        println!("errors: {:?}", found.errors);
        let lights = Lights::default();
        lights.set_devices(found.devices);
        let group = |effect: &str| Group { on: true, effect: effect.into(), colors: vec!["#ff0000".into(), "#0000ff".into()] };
        lights.apply(Config { pc: group("static"), room: group("static"), speed: 30.0, brightness: 100.0, off: vec![] }, |_| {});
        std::thread::sleep(Duration::from_millis(700));
        lights.stop();
    }
}
