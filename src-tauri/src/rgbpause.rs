//! Pauses the other programs that drive LEDs and brings them back when asked, or when this app exits.

use base64::Engine;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::Mutex;

/// Present while the pause should last; the elevated helper watches it.
static FLAG: Mutex<Option<PathBuf>> = Mutex::new(None);

const SERVICES: &str = "'Razer Chroma*','Razer Synapse*','Razer Central*','RzActionSvc','CorsairService','Corsair LLA*','CorsairDevice*','CorsairCpuId*','LightingService','ArmouryCrate*','Mystic_Light*','MSI_Central*','SignalRgb*','NZXT*','LGHUBUpdaterService'";
const PROCESSES: &str = "'Razer Synapse*','RazerAppEngine','Razer Central','RzChroma*','RzSDK*','RzSynapse','iCUE','Corsair.Service','SignalRgb*','lghub*','SteelSeriesGG','ArmouryCrate*','LightingService','NZXT CAM','RGBFusion','MysticLight*'";

/// Runs elevated. Only what was actually running is started again.
fn script(flag: &str, app: u32) -> String {
    let flag = flag.replace('\'', "''");
    format!(
        r#"$ErrorActionPreference = 'SilentlyContinue'
$names = @({SERVICES})
$services = @(Get-Service | Where-Object {{ $s = $_; $s.Status -eq 'Running' -and ($names | Where-Object {{ $s.Name -like $_ -or $s.DisplayName -like $_ }}) }})
$found = @(Get-Process -Name @({PROCESSES}))
$ids = $found.Id
$paths = @($found | Where-Object {{ $ids -notcontains (Get-CimInstance Win32_Process -Filter "ProcessId=$($_.Id)").ParentProcessId }} | ForEach-Object {{ $_.Path }} | Where-Object {{ $_ }} | Sort-Object -Unique)
$services | Stop-Service -Force
$found | Stop-Process -Force
while ((Test-Path -LiteralPath '{flag}') -and (Get-Process -Id {app})) {{ Start-Sleep -Seconds 2 }}
$services | Start-Service
foreach ($p in $paths) {{ Start-Process explorer.exe -ArgumentList ('"' + $p + '"') }}
"#
    )
}

/// PowerShell takes an encoded command as UTF-16, so no script file is left for another program to change.
fn encode(script: &str) -> String {
    let bytes: Vec<u8> = script.encode_utf16().flat_map(u16::to_le_bytes).collect();
    base64::engine::general_purpose::STANDARD.encode(bytes)
}

fn powershell() -> PathBuf {
    let root = std::env::var_os("SystemRoot").unwrap_or_else(|| "C:\\Windows".into());
    Path::new(&root).join("System32\\WindowsPowerShell\\v1.0\\powershell.exe")
}

/// Starts the helper. Windows asks the user to allow it.
pub fn pause(dir: &Path) -> Result<(), String> {
    if !cfg!(windows) {
        return Err("only available on Windows".into());
    }
    let mut current = FLAG.lock().unwrap_or_else(|e| e.into_inner());
    if current.is_some() {
        return Ok(());
    }
    std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    // A new name each time, so a helper still winding down is not revived.
    let stamp = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_or(0, |d| d.as_millis());
    let flag = dir.join(format!("rgb-pause-{stamp}"));
    std::fs::write(&flag, "").map_err(|e| e.to_string())?;
    let helper = encode(&script(&flag.display().to_string(), std::process::id()));
    let start = format!(
        "$ErrorActionPreference='Stop'; Start-Process -FilePath '{}' -Verb RunAs -WindowStyle Hidden -ArgumentList '-NoProfile','-EncodedCommand','{helper}'",
        powershell().display()
    );
    let mut command = Command::new(powershell());
    command.args(["-NoProfile", "-EncodedCommand", &encode(&start)]);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    if command.status().is_ok_and(|s| s.success()) {
        *current = Some(flag);
        Ok(())
    } else {
        let _ = std::fs::remove_file(flag);
        Err("Windows did not allow pausing the RGB software".into())
    }
}

pub fn resume() {
    if let Some(flag) = FLAG.lock().unwrap_or_else(|e| e.into_inner()).take() {
        let _ = std::fs::remove_file(flag);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_flag_path_cannot_end_the_quoted_string() {
        assert!(script("C:\\Users\\O'Neil\\flag", 1).contains("'C:\\Users\\O''Neil\\flag'"));
        assert_eq!(encode("a"), "YQA=");
    }

    /// Prints the helper so that it can be checked with a PowerShell parser.
    #[test]
    #[ignore]
    fn print_script() {
        println!("{}", script("C:\\flag", 1));
    }
}
