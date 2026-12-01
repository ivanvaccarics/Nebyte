use serde::{Deserialize, Serialize};

/// Primary category of a node. Every node has exactly one category and the
/// category totals must always add up to the scanned total.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Category {
    Video,
    Apps,
    Development,
    System,
    Archives,
    Documents,
    Caches,
    #[default]
    Other,
}

impl Category {
    pub const ALL: [Category; 8] = [
        Category::Video,
        Category::Apps,
        Category::Development,
        Category::System,
        Category::Archives,
        Category::Documents,
        Category::Caches,
        Category::Other,
    ];

    /// Stable identifier used by the UI, the rules file and the operation log.
    pub fn id(self) -> &'static str {
        match self {
            Category::Video => "video",
            Category::Apps => "apps",
            Category::Development => "development",
            Category::System => "system",
            Category::Archives => "archives",
            Category::Documents => "documents",
            Category::Caches => "caches",
            Category::Other => "other",
        }
    }

    /// Parses the stable identifier used in IPC payloads and rule files.
    pub fn from_id(id: &str) -> Option<Category> {
        Self::ALL
            .iter()
            .copied()
            .find(|category| category.id() == id)
    }

    /// Dense index used by fixed-size counters.
    pub fn index(self) -> usize {
        match self {
            Category::Video => 0,
            Category::Apps => 1,
            Category::Development => 2,
            Category::System => 3,
            Category::Archives => 4,
            Category::Documents => 5,
            Category::Caches => 6,
            Category::Other => 7,
        }
    }

    /// i18n key shared by every screen.
    pub fn label_key(self) -> &'static str {
        match self {
            Category::Video => "category.video",
            Category::Apps => "category.apps",
            Category::Development => "category.development",
            Category::System => "category.system",
            Category::Archives => "category.archives",
            Category::Documents => "category.documents",
            Category::Caches => "category.caches",
            Category::Other => "category.other",
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum NodeKind {
    File,
    Directory,
    Package,
    Symlink,
    Other,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct NodeFlags {
    /// This node is the first (deterministic) link of a hard-link group and
    /// carries the bytes of the group.
    pub hard_link_primary: bool,
    /// A further hard link to data already counted in this scan.
    pub hard_link_duplicate: bool,
    pub unreadable: bool,
    pub excluded: bool,
    /// Lives on a different device and was skipped because the scan stays on
    /// the starting volume.
    pub other_volume: bool,
    /// Allocated size is much smaller than the logical size.
    pub sparse: bool,
    /// iCloud/Dropbox-style placeholder; reading it could download data.
    pub cloud_placeholder: bool,
    pub package_root: bool,
    pub empty_dir: bool,
    /// Matched by a low-risk cleanup rule.
    pub reclaimable: bool,
}

impl NodeFlags {
    pub fn bits(self) -> u32 {
        (self.hard_link_primary as u32)
            | (self.hard_link_duplicate as u32) << 1
            | (self.unreadable as u32) << 2
            | (self.excluded as u32) << 3
            | (self.other_volume as u32) << 4
            | (self.sparse as u32) << 5
            | (self.cloud_placeholder as u32) << 6
            | (self.package_root as u32) << 7
            | (self.empty_dir as u32) << 8
            | (self.reclaimable as u32) << 9
    }
}

/// File identity used for hard-link accounting and stale-selection checks.
/// `(device, inode)` on Unix; `(volume serial, file index)` on Windows.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Hash)]
pub struct FileIdentity {
    pub device: u64,
    pub inode: u64,
}

impl FileIdentity {
    pub fn is_known(self) -> bool {
        self.inode != 0
    }
}

/// A node of the scan tree. Children are stored as ids so the tree stays
/// compact in memory (SCAN-13) and can be aggregated in place.
#[derive(Clone, Debug)]
pub struct Node {
    pub parent: Option<u32>,
    pub name: std::ffi::OsString,
    pub kind: NodeKind,
    /// Logical size of this subtree (own size plus all descendants).
    pub logical_size: u64,
    /// Allocated size of this subtree (own size plus all descendants).
    pub allocated_size: u64,
    /// Own logical size, before aggregating children. Kept so totals can be
    /// verified and so the UI can explain directory overhead.
    pub own_logical: u64,
    /// Own allocated size, before aggregating children.
    pub own_allocated: u64,
    /// Files contained in this subtree; 0 for hard-link duplicates.
    pub file_count: u32,
    pub modified: Option<i64>,
    pub identity: FileIdentity,
    pub category: Category,
    pub flags: NodeFlags,
    pub children: Vec<u32>,
    /// Link count from the OS, used to resolve hard-link groups.
    pub nlink: u64,
}

impl Node {
    pub fn is_dir_like(&self) -> bool {
        matches!(self.kind, NodeKind::Directory | NodeKind::Package)
    }
}

#[derive(Clone, Debug, Default)]
pub struct TreeTotals {
    pub allocated: u64,
    pub logical: u64,
    pub files: u64,
    pub directories: u64,
    pub packages: u64,
    /// Bytes that belong to hard links counted once (informational).
    pub hard_link_bytes_saved: u64,
}

#[derive(Clone, Debug)]
pub struct Tree {
    pub root_path: std::path::PathBuf,
    pub nodes: Vec<Node>,
}

impl Tree {
    pub fn new(root: Node) -> Self {
        let root_path = std::path::PathBuf::from(&root.name);
        Self {
            root_path,
            nodes: vec![root],
        }
    }

    pub fn root_id(&self) -> u32 {
        0
    }

    pub fn node(&self, id: u32) -> Option<&Node> {
        self.nodes.get(id as usize)
    }

    pub fn len(&self) -> usize {
        self.nodes.len()
    }

    pub fn is_empty(&self) -> bool {
        self.nodes.is_empty()
    }

    /// Rebuild the on-disk path of a node. Names are kept as `OsString` so
    /// non-Unicode names survive (SCAN-11).
    pub fn path_of(&self, id: u32) -> std::path::PathBuf {
        let mut parts: Vec<&std::ffi::OsStr> = Vec::new();
        let mut cur = id;
        let mut guard = 0u32;
        while let Some(node) = self.node(cur) {
            let Some(parent) = node.parent else { break };
            parts.push(node.name.as_os_str());
            cur = parent;
            guard += 1;
            if guard > 65_536 {
                break;
            }
        }
        let mut path = self.root_path.clone();
        for part in parts.iter().rev() {
            path.push(part);
        }
        path
    }

    /// Path relative to the scan root, always starting with `/`.
    pub fn relative_path_of(&self, id: u32) -> String {
        let mut parts: Vec<String> = Vec::new();
        let mut cur = id;
        while let Some(node) = self.node(cur) {
            let Some(parent) = node.parent else { break };
            parts.push(node.name.to_string_lossy().into_owned());
            cur = parent;
        }
        let mut out = String::new();
        for part in parts.iter().rev() {
            out.push('/');
            out.push_str(part);
        }
        if out.is_empty() {
            out.push('/');
        }
        out
    }

    pub fn is_ancestor(&self, ancestor: u32, mut node: u32) -> bool {
        if ancestor == node {
            return false;
        }
        let mut guard = 0;
        while let Some(n) = self.node(node) {
            match n.parent {
                Some(parent) if parent == ancestor => return true,
                Some(parent) => node = parent,
                None => return false,
            }
            guard += 1;
            if guard > 65_536 {
                return false;
            }
        }
        false
    }

    pub fn depth_of(&self, id: u32) -> u32 {
        let mut depth = 0;
        let mut cur = id;
        while let Some(node) = self.node(cur) {
            let Some(parent) = node.parent else { break };
            cur = parent;
            depth += 1;
            if depth > 65_536 {
                break;
            }
        }
        depth
    }

    /// Aggregated totals of a subtree from its own root node.
    pub fn subtree_totals(&self, id: u32) -> TreeTotals {
        let node = match self.node(id) {
            Some(n) => n,
            None => return TreeTotals::default(),
        };
        let files = node.file_count as u64;
        let mut directories = 0u64;
        let mut packages = 0u64;
        let mut stack = vec![id];
        let mut seen = 0u64;
        while let Some(cur) = stack.pop() {
            if seen > 5_000_000 {
                break;
            }
            seen += 1;
            if let Some(n) = self.node(cur) {
                match n.kind {
                    NodeKind::Directory => directories += 1,
                    NodeKind::Package => packages += 1,
                    _ => {}
                }
                stack.extend(n.children.iter().copied());
            }
        }
        TreeTotals {
            allocated: node.allocated_size,
            logical: node.logical_size,
            files,
            directories,
            packages,
            hard_link_bytes_saved: 0,
        }
    }

    /// Checks the accounting invariants used by TEST-03: a parent equals the
    /// sum of its children plus its own metadata, and file counts add up.
    pub fn verify_invariants(&self) -> Result<(), String> {
        for (id, node) in self.nodes.iter().enumerate() {
            let mut child_allocated = 0u64;
            let mut child_logical = 0u64;
            let mut child_files = 0u64;
            for child in &node.children {
                let Some(child) = self.nodes.get(*child as usize) else {
                    return Err(format!("node {id} points at missing child {child}"));
                };
                child_allocated = child_allocated.saturating_add(child.allocated_size);
                child_logical = child_logical.saturating_add(child.logical_size);
                child_files = child_files.saturating_add(child.file_count as u64);
            }
            if node.allocated_size != node.own_allocated.saturating_add(child_allocated) {
                return Err(format!(
                    "node {id} allocated {} != own {} + children {}",
                    node.allocated_size, node.own_allocated, child_allocated
                ));
            }
            if node.logical_size != node.own_logical.saturating_add(child_logical) {
                return Err(format!(
                    "node {id} logical {} != own {} + children {}",
                    node.logical_size, node.own_logical, child_logical
                ));
            }
            let own_files = if node.kind == NodeKind::File {
                node.file_count as u64
            } else {
                0
            };
            if node.file_count as u64 != own_files.saturating_add(child_files) {
                return Err(format!(
                    "node {id} file_count {} != own {} + children {}",
                    node.file_count, own_files, child_files
                ));
            }
        }
        Ok(())
    }
}
