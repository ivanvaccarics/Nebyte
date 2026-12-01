use serde::Serialize;
use std::collections::HashSet;
use std::path::Path;
use sysinfo::{DiskKind, Disks};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum VolumeKind {
    Internal,
    External,
    Network,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Volume {
    pub id: String,
    pub name: String,
    pub mount_point: String,
    pub file_system: String,
    pub kind: VolumeKind,
    pub total_bytes: u64,
    pub available_bytes: u64,
    pub used_bytes: u64,
    pub is_removable: bool,
    pub is_read_only: bool,
    pub is_network: bool,
    pub is_boot: bool,
}

const NETWORK_FS: &[&str] = &[
    "smbfs",
    "nfs",
    "nfs4",
    "afpfs",
    "cifs",
    "webdav",
    "davfs",
    "ftp",
    "osxfuse",
    "fuse",
    "fuse.sshfs",
    "9p",
    "ceph",
    "glusterfs",
];

const VIRTUAL_FS: &[&str] = &[
    "devfs",
    "autofs",
    "proc",
    "sysfs",
    "cgroup",
    "cgroup2",
    "overlay",
    "tmpfs",
    "devpts",
    "securityfs",
    "debugfs",
    "tracefs",
    "configfs",
    "fusectl",
    "mqueue",
    "pstore",
    "bpf",
    "hugetlbfs",
    "ramfs",
    "squashfs",
    "nsfs",
];

fn fnv1a(value: &str) -> String {
    let mut hash: u64 = 0xcbf2_9ce4_8422_2325;
    for byte in value.as_bytes() {
        hash ^= *byte as u64;
        hash = hash.wrapping_mul(0x1000_0000_01b3);
    }
    format!("{hash:016x}")
}

fn is_virtual_mount(_mount: &Path, file_system: &str) -> bool {
    let fs = file_system.to_ascii_lowercase();
    if VIRTUAL_FS.contains(&fs.as_str()) {
        return true;
    }
    #[cfg(target_os = "macos")]
    {
        // APFS exposes internal system volumes under /System/Volumes; they
        // belong to the boot volume group and would duplicate the main card.
        if _mount.starts_with("/System/Volumes") {
            return true;
        }
        if _mount.starts_with("/private/var/vm") {
            return true;
        }
    }
    false
}

fn looks_network(mount: &Path, file_system: &str) -> bool {
    let fs = file_system.to_ascii_lowercase();
    NETWORK_FS.contains(&fs.as_str())
        || mount.to_string_lossy().starts_with("//")
        || mount.to_string_lossy().contains("@")
}

pub fn list_volumes() -> Vec<Volume> {
    let disks = Disks::new_with_refreshed_list();
    let mut seen_mounts = HashSet::new();
    let mut volumes: Vec<Volume> = Vec::new();
    for disk in disks.list() {
        let mount = disk.mount_point().to_path_buf();
        let file_system = disk.file_system().to_string_lossy().into_owned();
        if is_virtual_mount(&mount, &file_system) {
            continue;
        }
        if !seen_mounts.insert(mount.clone()) {
            continue;
        }
        let total = disk.total_space();
        let available = disk.available_space();
        if total == 0 {
            continue;
        }
        let network = looks_network(&mount, &file_system);
        let removable = disk.is_removable();
        let kind = if network {
            VolumeKind::Network
        } else if removable || (cfg!(target_os = "macos") && mount.starts_with("/Volumes/")) {
            VolumeKind::External
        } else {
            VolumeKind::Internal
        };
        let name = {
            let raw = disk.name().to_string_lossy().into_owned();
            if !raw.trim().is_empty() {
                raw
            } else {
                mount
                    .file_name()
                    .map(|name| name.to_string_lossy().into_owned())
                    .unwrap_or_else(|| mount.to_string_lossy().into_owned())
            }
        };
        let is_boot = mount == Path::new("/");
        // A physical disk reports its kind; an APFS volume on SSD reports SSD.
        let _kind_hint = matches!(disk.kind(), DiskKind::SSD | DiskKind::HDD);
        volumes.push(Volume {
            id: fnv1a(&mount.to_string_lossy()),
            name,
            mount_point: mount.to_string_lossy().into_owned(),
            file_system,
            kind,
            total_bytes: total,
            available_bytes: available.min(total),
            used_bytes: total.saturating_sub(available),
            is_removable: removable,
            is_read_only: disk.is_read_only(),
            is_network: network,
            is_boot,
        });
    }
    volumes.sort_by(|a, b| {
        b.is_boot
            .cmp(&a.is_boot)
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });
    volumes
}

pub fn volume_for_path(path: &Path) -> Option<Volume> {
    let canonical = std::fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf());
    list_volumes()
        .into_iter()
        .filter(|volume| canonical.starts_with(&volume.mount_point))
        .max_by_key(|volume| volume.mount_point.len())
}

/// Used to reject automatic scans of network shares (PLAT-02).
pub fn is_network_path(path: &Path) -> bool {
    volume_for_path(path)
        .map(|volume| volume.is_network)
        .unwrap_or(false)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn volume_ids_stable() {
        assert_eq!(fnv1a("/Volumes/Test"), fnv1a("/Volumes/Test"));
        assert_ne!(fnv1a("/Volumes/Test"), fnv1a("/Volumes/Other"));
    }

    #[test]
    fn network_file_systems_are_detected() {
        assert!(looks_network(Path::new("/Volumes/share"), "smbfs"));
        assert!(looks_network(Path::new("/mnt/nfs"), "nfs4"));
        assert!(!looks_network(Path::new("/"), "apfs"));
    }

    #[test]
    fn virtual_mounts_are_hidden() {
        assert!(is_virtual_mount(Path::new("/proc"), "proc"));
        assert!(is_virtual_mount(Path::new("/dev"), "devfs"));
        assert!(!is_virtual_mount(Path::new("/"), "apfs"));
    }
}
