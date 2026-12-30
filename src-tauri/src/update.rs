//! Updates from the GitHub releases of this project, fetched with the system curl.

use serde_json::Value;
use sha2::{Digest, Sha256};
use std::path::Path;
use std::process::Command;

const LATEST: &str = "https://api.github.com/repos/mouchiro/lumiVerse/releases/latest";
const PAGE: &str = "https://github.com/mouchiro/lumiVerse/releases/latest";
const INSTALLER: &str = "LumiVerse-windows.exe";

struct Release {
    version: String,
    url: String,
    sha256: String,
}

#[derive(serde::Serialize)]
pub struct Update {
    pub version: String,
    /// An install of this version was already started and the app is still the old one.
    pub tried: bool,
}

fn curl() -> Command {
    let mut command = match std::env::var_os("SystemRoot") {
        Some(root) if cfg!(windows) => Command::new(Path::new(&root).join("System32").join("curl.exe")),
        _ => Command::new("curl"),
    };
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    command.args(["--fail", "--silent", "--location", "--proto", "=https", "--user-agent", "LumiVerse"]);
    command
}

fn numbers(version: &str) -> Vec<u32> {
    version.trim_start_matches('v').split('.').map(|n| n.parse().unwrap_or(0)).collect()
}

fn parse(json: &Value) -> Option<Release> {
    let version = json["tag_name"].as_str()?.trim_start_matches('v').to_string();
    let asset = json["assets"].as_array()?.iter().find(|a| a["name"] == INSTALLER)?;
    Some(Release {
        version,
        url: asset["browser_download_url"].as_str()?.into(),
        // Without a published checksum nothing is installed.
        sha256: asset["digest"].as_str()?.strip_prefix("sha256:")?.into(),
    })
}

fn newer(current: &str) -> Result<Option<Release>, String> {
    let out = curl().args(["--max-time", "20", LATEST]).output().map_err(|e| e.to_string())?;
    if !out.status.success() {
        return Err("GitHub could not be reached".into());
    }
    let json: Value = serde_json::from_slice(&out.stdout).map_err(|e| e.to_string())?;
    let release = parse(&json).ok_or("the latest release has no Windows installer")?;
    Ok((numbers(&release.version) > numbers(current)).then_some(release))
}

pub fn check(dir: &Path, current: &str) -> Result<Option<Update>, String> {
    let tried = std::fs::read_to_string(dir.join("update-tried")).unwrap_or_default();
    Ok(newer(current)?.map(|r| Update { tried: tried == r.version, version: r.version }))
}

/// Downloads, checks and starts the installer. The caller then closes the app.
pub fn install(dir: &Path, current: &str) -> Result<(), String> {
    if !cfg!(windows) {
        // The macOS build is not signed, so it is replaced by hand.
        return Command::new("open").arg(PAGE).status().map(drop).map_err(|e| e.to_string());
    }
    let release = newer(current)?.ok_or("already up to date")?;
    std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    let file = dir.join("LumiVerse-update.exe");
    let status = curl().args(["--max-time", "300", "--output"]).arg(&file).arg(&release.url).status().map_err(|e| e.to_string())?;
    if !status.success() {
        return Err("the update could not be downloaded".into());
    }
    let digest: String = Sha256::digest(std::fs::read(&file).map_err(|e| e.to_string())?).iter().map(|b| format!("{b:02x}")).collect();
    if digest != release.sha256 {
        let _ = std::fs::remove_file(&file);
        return Err("the downloaded update does not match the published one".into());
    }
    std::fs::write(dir.join("update-tried"), &release.version).map_err(|e| e.to_string())?;
    // Progress bar only, keep the install folder, reopen the app afterwards.
    Command::new(&file).args(["/P", "/R", "/UPDATE"]).spawn().map(drop).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_a_release_and_compares_versions() {
        let json = serde_json::json!({"tag_name": "v1.15.0", "assets": [
            {"name": INSTALLER, "browser_download_url": "https://x/a.exe", "digest": "sha256:ab"}]});
        let release = parse(&json).unwrap();
        assert_eq!((release.version.as_str(), release.sha256.as_str()), ("1.15.0", "ab"));
        assert!(numbers("1.15.0") > numbers("1.9.3"));
        assert!(parse(&serde_json::json!({"tag_name": "v2.0.0", "assets": []})).is_none());
    }

    #[test]
    #[ignore]
    fn reads_the_real_latest_release() {
        assert!(newer("0.0.0").unwrap().is_some());
    }
}
