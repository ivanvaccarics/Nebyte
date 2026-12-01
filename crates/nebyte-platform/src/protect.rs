use serde::Serialize;
use std::path::{Path, PathBuf};

/// A protection hit explains why an action is refused. The key is translated
/// in the UI so the reason is always shown (SAFE-04).
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProtectionHit {
    pub reason_key: &'static str,
    pub matched: String,
}

#[derive(Clone, Debug, Default)]
pub struct Protection {
    pub volume_roots: Vec<PathBuf>,
    pub system_roots: Vec<PathBuf>,
    pub home: PathBuf,
    pub app_path: Option<PathBuf>,
    pub sensitive: Vec<PathBuf>,
}

pub fn protection(
    home: &Path,
    app_path: Option<&Path>,
    volume_roots: impl IntoIterator<Item = PathBuf>,
) -> Protection {
    let mut system_roots = vec![
        PathBuf::from("/System"),
        PathBuf::from("/Library"),
        PathBuf::from("/usr"),
        PathBuf::from("/bin"),
        PathBuf::from("/sbin"),
        PathBuf::from("/etc"),
        PathBuf::from("/private"),
        PathBuf::from("/var"),
        PathBuf::from("/dev"),
        PathBuf::from("/opt"),
        PathBuf::from("/Applications"),
        PathBuf::from("/Volumes"),
        PathBuf::from("/cores"),
        PathBuf::from("/System/Volumes"),
    ];
    if cfg!(windows) {
        system_roots = vec![
            PathBuf::from("C:\\Windows"),
            PathBuf::from("C:\\Program Files"),
            PathBuf::from("C:\\Program Files (x86)"),
            PathBuf::from("C:\\ProgramData"),
        ];
    }
    let mut sensitive = vec![
        home.join("Library/Keychains"),
        home.join("Library/Mail"),
        home.join("Library/Messages"),
        home.join("Library/Safari"),
        home.join("Library/Accounts"),
        home.join("Library/IdentityServices"),
        home.join("Library/Mobile Documents"),
        home.join("Library/Group Containers/group.com.apple.icloud"),
        home.join("Pictures/Photos Library.photoslibrary"),
        home.join(".ssh"),
        home.join(".gnupg"),
        home.join(".Trash"),
        home.join("Library/Application Support/app.nebyte.desktop"),
    ];
    if cfg!(windows) {
        sensitive = vec![
            home.join("AppData/Roaming/Microsoft/Crypto"),
            home.join("AppData/Local/Microsoft/Windows"),
        ];
    }
    Protection {
        volume_roots: volume_roots.into_iter().collect(),
        system_roots,
        home: home.to_path_buf(),
        app_path: app_path.map(Path::to_path_buf),
        sensitive,
    }
}

/// Returns the first matching protection, if any. Paths are compared after
/// resolving symlinks so a link cannot be used to bypass the check.
pub fn is_protected(path: &Path, protection: &Protection) -> Option<ProtectionHit> {
    let resolved = std::fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf());
    let candidate = normalize(&resolved);
    let original = normalize(path);

    if candidate.as_os_str().is_empty() || candidate == Path::new("/") {
        return Some(ProtectionHit {
            reason_key: "protection.volumeRoot",
            matched: candidate.to_string_lossy().into_owned(),
        });
    }
    if candidate == protection.home || original == protection.home {
        return Some(ProtectionHit {
            reason_key: "protection.homeRoot",
            matched: candidate.to_string_lossy().into_owned(),
        });
    }
    if let Some(app) = &protection.app_path {
        let app = normalize(app);
        if candidate == app || candidate.starts_with(&app) {
            return Some(ProtectionHit {
                reason_key: "protection.app",
                matched: app.to_string_lossy().into_owned(),
            });
        }
    }
    for root in &protection.volume_roots {
        let root = normalize(root);
        if candidate == root || original == root {
            return Some(ProtectionHit {
                reason_key: "protection.volumeRoot",
                matched: root.to_string_lossy().into_owned(),
            });
        }
    }
    for root in &protection.system_roots {
        let root = normalize(root);
        if candidate.starts_with(&root) {
            return Some(ProtectionHit {
                reason_key: "protection.system",
                matched: root.to_string_lossy().into_owned(),
            });
        }
    }
    for sensitive in &protection.sensitive {
        let sensitive = normalize(sensitive);
        if candidate == sensitive || candidate.starts_with(&sensitive) {
            return Some(ProtectionHit {
                reason_key: "protection.sensitive",
                matched: sensitive.to_string_lossy().into_owned(),
            });
        }
    }
    None
}

/// Prevents a symlinked selection from being accepted as the real node: the
/// resolved path must equal the path shown to the user.
pub fn is_symlink_swap(path: &Path) -> bool {
    match std::fs::canonicalize(path) {
        Ok(resolved) => normalize(&resolved) != normalize(path),
        Err(_) => false,
    }
}

fn normalize(path: &Path) -> PathBuf {
    let mut out = PathBuf::new();
    for component in path.components() {
        use std::path::Component;
        match component {
            Component::CurDir => {}
            Component::ParentDir => {
                out.pop();
            }
            other => out.push(other.as_os_str()),
        }
    }
    out
}

#[cfg(all(test, unix))]
mod tests {
    use super::*;

    fn p(home: &Path) -> Protection {
        protection(
            home,
            Some(Path::new("/Applications/Nebyte.app")),
            [PathBuf::from("/")],
        )
    }

    #[test]
    fn blocks_volume_root_and_system_paths() {
        let home = Path::new("/Users/test");
        let protection = p(home);
        assert_eq!(
            is_protected(Path::new("/"), &protection)
                .unwrap()
                .reason_key,
            "protection.volumeRoot"
        );
        assert_eq!(
            is_protected(Path::new("/System/Library"), &protection)
                .unwrap()
                .reason_key,
            "protection.system"
        );
        assert_eq!(
            is_protected(Path::new("/usr/bin"), &protection)
                .unwrap()
                .reason_key,
            "protection.system"
        );
    }

    #[test]
    fn blocks_home_root_and_nebyte_itself() {
        let home = Path::new("/Users/test");
        let protection = p(home);
        assert_eq!(
            is_protected(home, &protection).unwrap().reason_key,
            "protection.homeRoot"
        );
        assert_eq!(
            is_protected(Path::new("/Applications/Nebyte.app/Contents"), &protection)
                .unwrap()
                .reason_key,
            "protection.app"
        );
    }

    #[test]
    fn blocks_sensitive_roots_but_allows_normal_files() {
        let home = Path::new("/Users/test");
        let protection = p(home);
        assert_eq!(
            is_protected(
                Path::new("/Users/test/Library/Mail/Inbox.mbox"),
                &protection
            )
            .unwrap()
            .reason_key,
            "protection.sensitive"
        );
        assert_eq!(
            is_protected(Path::new("/Users/test/Library/Keychains"), &protection)
                .unwrap()
                .reason_key,
            "protection.sensitive"
        );
        assert!(is_protected(Path::new("/Users/test/Documents/report.pdf"), &protection).is_none());
        assert!(
            is_protected(Path::new("/Users/test/Library/Caches/example"), &protection).is_none()
        );
        assert_eq!(
            is_protected(Path::new("/Users/test/.Trash"), &protection)
                .unwrap()
                .reason_key,
            "protection.sensitive"
        );
    }
}
