//! Downloads OpenRGB on first use and runs its SDK server in the background, so there is nothing to set up.

use sha2::{Digest, Sha256};
use std::io;
use std::net::TcpStream;
use std::path::{Path, PathBuf};
use std::process::{Child, Command};
use std::sync::Mutex;
use std::time::{Duration, Instant};

const URL: &str = "https://codeberg.org/OpenRGB/OpenRGB/releases/download/release_1.1/OpenRGB_1.1_Windows_64_8e16de2.zip";
const SHA256: &str = "63291726c6fc84eb479ef2ee752e97e1187f6ce9c49fd27eee40ded588a8172a";
const VERSION: &str = "1.1";
const EXE: &str = "OpenRGB.exe";

static SERVER: Mutex<Option<Child>> = Mutex::new(None);

fn listening() -> bool {
    TcpStream::connect_timeout(&crate::lights::OPENRGB.parse().unwrap(), Duration::from_millis(300)).is_ok()
}

/// Windows ships curl and bsdtar; the full path avoids picking up another program of the same name.
fn tool(name: &str) -> Command {
    let mut command = match std::env::var_os("SystemRoot") {
        Some(root) if cfg!(windows) => Command::new(Path::new(&root).join("System32").join(format!("{name}.exe"))),
        _ => Command::new(name),
    };
    hide_window(&mut command);
    command
}

fn hide_window(_command: &mut Command) {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        _command.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
}

fn run(mut command: Command, what: &str) -> io::Result<()> {
    let status = command.status()?;
    if status.success() {
        return Ok(());
    }
    Err(io::Error::other(format!("{what} ({status})")))
}

fn find(dir: &Path) -> Option<PathBuf> {
    let entries: Vec<PathBuf> = std::fs::read_dir(dir).ok()?.flatten().map(|e| e.path()).collect();
    entries
        .iter()
        .find(|p| p.file_name().is_some_and(|n| n == EXE))
        .cloned()
        .or_else(|| entries.iter().filter(|p| p.is_dir()).find_map(|p| find(p)))
}

/// Returns the program, fetching and checking the official archive if it is not there yet.
fn install(root: &Path, url: &str, sha256: &str) -> io::Result<PathBuf> {
    let target = root.join(VERSION);
    if let Some(exe) = find(&target) {
        return Ok(exe);
    }
    let archive = root.join("download.zip");
    // Unpacked aside first, so an interrupted extraction is never mistaken for a working copy.
    let staging = root.join("staging");
    let _ = std::fs::remove_dir_all(&staging);
    std::fs::create_dir_all(&staging)?;
    let mut curl = tool("curl");
    curl.args(["--fail", "--silent", "--show-error", "--location", "--max-time", "180", "--output"]).arg(&archive).arg(url);
    run(curl, "download failed, check the internet connection")?;
    let digest: String = Sha256::digest(std::fs::read(&archive)?).iter().map(|b| format!("{b:02x}")).collect();
    if digest != sha256 {
        let _ = std::fs::remove_file(&archive);
        return Err(io::Error::other("the downloaded file does not match the official one"));
    }
    let mut tar = tool("tar");
    tar.arg("-xf").arg(&archive).arg("-C").arg(&staging);
    run(tar, "extraction failed")?;
    let _ = std::fs::remove_dir_all(&target);
    std::fs::rename(&staging, &target)?;
    let _ = std::fs::remove_file(&archive);
    find(&target).ok_or_else(|| io::Error::other("OpenRGB.exe is missing from the archive"))
}

fn server_command(exe: &Path, root: &Path) -> io::Result<Command> {
    // OpenRGB prints its help and exits with code 0 when this directory does not exist.
    let config = root.join("config");
    std::fs::create_dir_all(&config)?;
    let mut command = Command::new(exe);
    command.args(["--server", "--noautoconnect", "--config"]).arg(config);
    if let Some(dir) = exe.parent() {
        command.current_dir(dir);
    }
    hide_window(&mut command);
    Ok(command)
}

/// Makes sure a server answers. One already running, started by the user, is used as it is.
pub fn ensure(root: &Path) -> io::Result<()> {
    // Held for the whole setup so two searches cannot download or start it twice.
    let mut server = SERVER.lock().unwrap_or_else(|e| e.into_inner());
    if listening() || !cfg!(windows) {
        return Ok(());
    }
    if let Some(mut old) = server.take() {
        let _ = old.kill();
        let _ = old.wait();
    }
    let exe = install(root, URL, SHA256)?;
    let mut command = server_command(&exe, root)?;
    let child = server.insert(command.spawn()?);
    let deadline = Instant::now() + Duration::from_secs(60);
    while !listening() {
        if let Some(status) = child.try_wait()? {
            return Err(io::Error::other(format!("OpenRGB closed on startup ({status})")));
        }
        if Instant::now() > deadline {
            return Err(io::Error::other("OpenRGB did not start in time"));
        }
        std::thread::sleep(Duration::from_millis(300));
    }
    crate::lights::wait_for_detection(Duration::from_secs(30));
    Ok(())
}

/// Closes the server this app started. A copy the user opened is left alone.
pub fn stop() {
    if let Ok(mut server) = SERVER.try_lock() {
        if let Some(mut child) = server.take() {
            let _ = child.kill();
            let _ = child.wait();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_settings_directory_exists_before_openrgb_is_started() {
        let root = std::env::temp_dir().join(format!("lumiverse-openrgb-config-{}", std::process::id()));
        let command = server_command(&root.join(EXE), &root).unwrap();
        let config = Path::new(command.get_args().last().unwrap());
        assert!(config.is_dir());
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn installs_once_and_rejects_a_wrong_file() {
        let root = std::env::temp_dir().join(format!("lumiverse-openrgb-{}", std::process::id()));
        let source = root.join("source/OpenRGB Windows 64-bit");
        std::fs::create_dir_all(&source).unwrap();
        std::fs::write(source.join(EXE), "program").unwrap();
        let archive = root.join("release.tar");
        let mut tar = tool("tar");
        tar.arg("-cf").arg(&archive).arg("-C").arg(root.join("source")).arg(".");
        run(tar, "pack").unwrap();
        // curl wants forward slashes and three of them after "file:", drive letter or not.
        let url = format!("file:///{}", archive.display().to_string().replace('\\', "/").trim_start_matches('/'));
        let digest: String = Sha256::digest(std::fs::read(&archive).unwrap()).iter().map(|b| format!("{b:02x}")).collect();

        let data = root.join("data");
        assert!(install(&data, &url, "00").is_err());
        assert!(find(&data.join(VERSION)).is_none());
        let exe = install(&data, &url, &digest).unwrap();
        // Already there, so the address is not used again.
        assert_eq!(install(&data, "file:///nowhere", &digest).unwrap(), exe);
        std::fs::remove_dir_all(root).unwrap();
    }
}
