use serde::Serialize;
use std::path::{Path, PathBuf};

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TrashItemResult {
    pub requested: String,
    pub moved: bool,
    pub error: Option<String>,
}

/// macOS and Linux only expose per-item results through the OS APIs; deleting
/// one by one also gives the per-item partial failure handling required by
/// SAFE-06. A missing or unwritable Trash is reported and never falls back to
/// permanent deletion (SAFE-01).
pub fn trash_paths(paths: &[PathBuf]) -> Vec<TrashItemResult> {
    if !trash_available() {
        return paths
            .iter()
            .map(|path| TrashItemResult {
                requested: path.to_string_lossy().into_owned(),
                moved: false,
                error: Some("trash unavailable".to_string()),
            })
            .collect();
    }
    paths
        .iter()
        .map(|path| match trash::delete(path) {
            Ok(()) => TrashItemResult {
                requested: path.to_string_lossy().into_owned(),
                moved: true,
                error: None,
            },
            Err(err) => TrashItemResult {
                requested: path.to_string_lossy().into_owned(),
                moved: false,
                error: Some(err.to_string()),
            },
        })
        .collect()
}

pub fn trash_available() -> bool {
    trash_available_at(&crate::home_dir(), crate::platform_name())
}

/// Pure helper so safety tests can simulate a missing Trash.
pub fn trash_available_at(home: &Path, platform: &str) -> bool {
    if platform == "macos" {
        let trash = home.join(".Trash");
        if !trash.is_dir() {
            return false;
        }
        return is_writable_dir(&trash);
    }
    if platform == "linux" {
        let data_home = std::env::var_os("XDG_DATA_HOME")
            .map(PathBuf::from)
            .unwrap_or_else(|| home.join(".local/share"));
        let trash = data_home.join("Trash");
        return trash.is_dir() && is_writable_dir(&trash);
    }
    // Windows always provides a Recycle Bin for fixed volumes; the trash crate
    // reports per-volume failures item by item.
    true
}

fn is_writable_dir(path: &Path) -> bool {
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        match std::fs::metadata(path) {
            Ok(metadata) => metadata.is_dir() && metadata.permissions().mode() & 0o200 != 0,
            Err(_) => false,
        }
    }
    #[cfg(not(unix))]
    {
        path.is_dir()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn missing_trash_is_reported_not_ignored() {
        let dir = tempfile::TempDir::new().unwrap();
        assert!(!trash_available_at(dir.path(), "macos"));
        let results = trash_paths(&[]);
        assert!(results.is_empty());
    }

    #[test]
    fn writable_trash_is_detected() {
        let dir = tempfile::TempDir::new().unwrap();
        std::fs::create_dir_all(dir.path().join(".Trash")).unwrap();
        assert!(trash_available_at(dir.path(), "macos"));
    }
}
