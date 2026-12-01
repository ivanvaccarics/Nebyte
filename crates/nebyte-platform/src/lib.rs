//! Platform integration. All OS differences sit behind this crate; the scan
//! tree and every query stay portable.

pub mod protect;
pub mod reveal;
pub mod system;
pub mod trash;
pub mod volumes;

pub use protect::{is_protected, Protection, ProtectionHit};
pub use reveal::{reveal_in_file_manager, reveal_label_key};
pub use system::{computer_name, full_disk_access_granted, open_privacy_settings, platform_name};
pub use trash::{trash_available, trash_paths, TrashItemResult};
pub use volumes::{list_volumes, volume_for_path, Volume, VolumeKind};

#[derive(Debug, thiserror::Error)]
pub enum PlatformError {
    #[error("I/O error: {0}")]
    Io(#[from] std::io::Error),
    #[error("unavailable: {0}")]
    Unavailable(String),
    #[error("protected: {0}")]
    Protected(String),
}

pub fn home_dir() -> std::path::PathBuf {
    std::env::var_os("HOME")
        .or_else(|| std::env::var_os("USERPROFILE"))
        .map(std::path::PathBuf::from)
        .unwrap_or_else(|| std::path::PathBuf::from("/"))
}
