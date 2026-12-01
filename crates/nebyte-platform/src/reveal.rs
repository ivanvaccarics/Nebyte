use std::path::Path;
use std::process::Command;

use crate::PlatformError;

/// Reveals a path in the native file manager. Labels differ per OS and are
/// translated in the UI; this function only performs the action.
pub fn reveal_in_file_manager(path: &Path) -> Result<(), PlatformError> {
    if !path.exists() {
        return Err(PlatformError::Unavailable(format!(
            "path no longer exists: {}",
            path.display()
        )));
    }
    #[cfg(target_os = "macos")]
    {
        Command::new("open")
            .arg("-R")
            .arg(path)
            .spawn()
            .map_err(PlatformError::Io)?;
        Ok(())
    }
    #[cfg(target_os = "windows")]
    {
        Command::new("explorer")
            .arg(format!("/select,{}", path.display()))
            .spawn()
            .map_err(PlatformError::Io)?;
        Ok(())
    }
    #[cfg(all(not(target_os = "macos"), not(target_os = "windows")))]
    {
        // No portable "reveal" on Linux: open the parent folder.
        let target = if path.is_dir() {
            path
        } else {
            path.parent().unwrap_or(path)
        };
        Command::new("xdg-open")
            .arg(target)
            .spawn()
            .map_err(PlatformError::Io)?;
        Ok(())
    }
}

pub fn reveal_label_key() -> &'static str {
    if cfg!(target_os = "macos") {
        "action.revealFinder"
    } else if cfg!(target_os = "windows") {
        "action.revealExplorer"
    } else {
        "action.revealManager"
    }
}
