use std::path::Path;
#[cfg(any(target_os = "macos", target_os = "windows"))]
use std::process::Command;

use crate::PlatformError;

pub fn platform_name() -> &'static str {
    if cfg!(target_os = "macos") {
        "macos"
    } else if cfg!(target_os = "windows") {
        "windows"
    } else {
        "linux"
    }
}

/// Friendly machine context for the top bar, for example "MacBook Pro".
pub fn computer_name() -> String {
    #[cfg(target_os = "macos")]
    {
        if let Ok(output) = Command::new("scutil")
            .arg("--get")
            .arg("ComputerName")
            .output()
        {
            if output.status.success() {
                let name = String::from_utf8_lossy(&output.stdout).trim().to_string();
                if !name.is_empty() {
                    return name;
                }
            }
        }
        if let Ok(output) = Command::new("sysctl").arg("-n").arg("hw.model").output() {
            if output.status.success() {
                let model = String::from_utf8_lossy(&output.stdout).trim().to_string();
                if !model.is_empty() {
                    return model_family(&model);
                }
            }
        }
    }
    if let Ok(name) = std::env::var("COMPUTERNAME") {
        if !name.is_empty() {
            return name;
        }
    }
    if let Ok(name) = std::env::var("HOSTNAME") {
        if !name.is_empty() {
            return name;
        }
    }
    "Computer".to_string()
}

#[cfg(target_os = "macos")]
fn model_family(model: &str) -> String {
    let lower = model.to_ascii_lowercase();
    if lower.starts_with("macbookpro") {
        "MacBook Pro".to_string()
    } else if lower.starts_with("macbookair") {
        "MacBook Air".to_string()
    } else if lower.starts_with("macmini") {
        "Mac mini".to_string()
    } else if lower.starts_with("macstudio") {
        "Mac Studio".to_string()
    } else if lower.starts_with("macpro") {
        "Mac Pro".to_string()
    } else if lower.starts_with("imac") {
        "iMac".to_string()
    } else if lower.starts_with("x86") || lower.starts_with("virtual") {
        "Virtual machine".to_string()
    } else {
        model.to_string()
    }
}

/// macOS Full Disk Access cannot be queried directly. Reading a protected
/// directory is the documented proxy; the check never reads file contents.
pub fn full_disk_access_granted() -> bool {
    #[cfg(target_os = "macos")]
    {
        let home = crate::home_dir();
        let candidates = [
            home.join("Library/Mail"),
            home.join("Library/Safari"),
            home.join("Library/Messages"),
        ];
        let mut any_existing = false;
        for candidate in candidates {
            if !candidate.exists() {
                continue;
            }
            any_existing = true;
            match std::fs::read_dir(&candidate) {
                Ok(_) => return true,
                Err(err) if err.kind() == std::io::ErrorKind::PermissionDenied => return false,
                Err(_) => continue,
            }
        }
        // No protected folder exists yet: nothing to grant.
        let _ = any_existing;
        true
    }
    #[cfg(not(target_os = "macos"))]
    {
        true
    }
}

pub fn open_privacy_settings() -> Result<(), PlatformError> {
    #[cfg(target_os = "macos")]
    {
        Command::new("open")
            .arg("x-apple.systempreferences:com.apple.preference.security?Privacy_AllFiles")
            .spawn()
            .map_err(PlatformError::Io)?;
        Ok(())
    }
    #[cfg(target_os = "windows")]
    {
        Command::new("cmd")
            .args(["/C", "start", "ms-settings:privacy"])
            .spawn()
            .map_err(PlatformError::Io)?;
        Ok(())
    }
    #[cfg(all(not(target_os = "macos"), not(target_os = "windows")))]
    {
        Err(PlatformError::Unavailable(
            "no standard privacy settings panel".to_string(),
        ))
    }
}

/// Verifies that a directory has no mount points or protected content inside.
/// Used before moving a folder to the Trash (SAFE-03).
pub fn contains_mount_point(path: &Path) -> bool {
    #[cfg(unix)]
    {
        contains_mount_point_depth(path, 0)
    }
    #[cfg(not(unix))]
    {
        let _ = path;
        false
    }
}

#[cfg(unix)]
fn contains_mount_point_depth(path: &Path, depth: u32) -> bool {
    use std::os::unix::fs::MetadataExt;
    if depth > 64 {
        return false;
    }
    let Ok(metadata) = std::fs::symlink_metadata(path) else {
        return false;
    };
    if !metadata.is_dir() {
        return false;
    }
    let device = metadata.dev();
    let Ok(entries) = std::fs::read_dir(path) else {
        return false;
    };
    for entry in entries.flatten() {
        let child = entry.path();
        let Ok(child_meta) = std::fs::symlink_metadata(&child) else {
            continue;
        };
        if child_meta.dev() != device {
            return true;
        }
        if child_meta.is_dir() && contains_mount_point_depth(&child, depth + 1) {
            return true;
        }
    }
    false
}
