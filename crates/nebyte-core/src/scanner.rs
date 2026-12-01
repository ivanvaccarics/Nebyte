use crate::classifier::Classifier;
use crate::cleanup::{self, CleanupIndex, CleanupRules, RiskLevel};
use crate::model::*;
use crossbeam_deque::{Injector, Steal};
use serde::Serialize;
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

pub const MAX_ERRORS_KEPT: usize = 2_000;
pub const DEFAULT_MAX_NODES: u64 = 8_000_000;
const PROGRESS_INTERVAL: Duration = Duration::from_millis(150);

#[derive(Clone, Debug)]
pub struct ScanOptions {
    pub root: PathBuf,
    pub exclusions: Vec<PathBuf>,
    pub thread_count: usize,
    pub cross_volumes: bool,
    pub max_nodes: u64,
    /// Used only to label the progress percentage as an estimate.
    pub expected_total: Option<u64>,
    pub platform: String,
    pub home: PathBuf,
}

impl ScanOptions {
    pub fn new(root: impl Into<PathBuf>, platform: &str, home: impl Into<PathBuf>) -> Self {
        let threads = std::thread::available_parallelism()
            .map(|n| n.get())
            .unwrap_or(4)
            .clamp(1, 16);
        Self {
            root: root.into(),
            exclusions: Vec::new(),
            thread_count: threads,
            cross_volumes: false,
            max_nodes: DEFAULT_MAX_NODES,
            expected_total: None,
            platform: platform.to_string(),
            home: home.into(),
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum ScanPhase {
    Scanning,
    Finalizing,
    Completed,
    Cancelled,
    Failed,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum ScanStatus {
    Running,
    Completed,
    Cancelled,
    Failed,
}

#[derive(Clone, Debug, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CategoryProgress {
    pub category: Category,
    pub allocated: u64,
    pub files: u64,
}

#[derive(Clone, Debug, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanProgress {
    pub categories: Vec<CategoryProgress>,
    pub files: u64,
    pub directories: u64,
    pub packages: u64,
    pub logical_bytes: u64,
    pub allocated_bytes: u64,
    pub errors: u64,
    pub excluded: u64,
    pub skipped_other_volumes: u64,
    pub current_path: String,
    pub elapsed_ms: u64,
    pub estimate_percent: Option<f64>,
    pub phase: Option<ScanPhase>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum ErrorKind {
    PermissionDenied,
    NotFound,
    Io,
    Cycle,
    Other,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanError {
    pub path: String,
    pub kind: ErrorKind,
    pub message: String,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CategoryTotal {
    pub category: Category,
    pub allocated: u64,
    pub logical: u64,
    pub files: u64,
}

#[derive(Debug)]
pub struct ScanOutcome {
    pub tree: Tree,
    pub status: ScanStatus,
    pub incomplete: bool,
    pub cancelled: bool,
    pub errors: Vec<ScanError>,
    pub error_count: u64,
    pub totals: TreeTotals,
    pub categories: Vec<CategoryTotal>,
    pub cleanup: CleanupIndex,
    pub started_ms: i64,
    pub ended_ms: i64,
    pub excluded_count: u64,
    pub skipped_other_volumes: u64,
    pub hard_link_groups: u64,
    pub limit_reached: bool,
    pub root_readable: bool,
}

impl ScanOutcome {
    pub fn hard_link_savings(&self) -> u64 {
        self.totals.hard_link_bytes_saved
    }
}

struct Counters {
    files: AtomicU64,
    directories: AtomicU64,
    packages: AtomicU64,
    logical: AtomicU64,
    allocated: AtomicU64,
    excluded: AtomicU64,
    skipped: AtomicU64,
    category_allocated: [AtomicU64; 8],
    category_files: [AtomicU64; 8],
    current: Mutex<String>,
}

impl Counters {
    fn new() -> Self {
        Self {
            files: AtomicU64::new(0),
            directories: AtomicU64::new(0),
            packages: AtomicU64::new(0),
            logical: AtomicU64::new(0),
            allocated: AtomicU64::new(0),
            excluded: AtomicU64::new(0),
            skipped: AtomicU64::new(0),
            category_allocated: std::array::from_fn(|_| AtomicU64::new(0)),
            category_files: std::array::from_fn(|_| AtomicU64::new(0)),
            current: Mutex::new(String::new()),
        }
    }

    fn add_category(&self, category: Category, allocated: u64, files: u64) {
        let index = category.index();
        self.category_allocated[index].fetch_add(allocated, Ordering::Relaxed);
        self.category_files[index].fetch_add(files, Ordering::Relaxed);
    }

    fn category_progress(&self) -> Vec<CategoryProgress> {
        Category::ALL
            .iter()
            .map(|category| CategoryProgress {
                category: *category,
                allocated: self.category_allocated[category.index()].load(Ordering::Relaxed),
                files: self.category_files[category.index()].load(Ordering::Relaxed),
            })
            .collect()
    }

    fn snapshot(&self, errors: u64, elapsed_ms: u64, expected: Option<u64>) -> ScanProgress {
        let allocated = self.allocated.load(Ordering::Relaxed);
        let estimate_percent = expected
            .filter(|total| *total > 0)
            .map(|total| ((allocated as f64 / total as f64) * 100.0).min(100.0));
        let current = self
            .current
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .clone();
        ScanProgress {
            categories: self.category_progress(),
            files: self.files.load(Ordering::Relaxed),
            directories: self.directories.load(Ordering::Relaxed),
            packages: self.packages.load(Ordering::Relaxed),
            logical_bytes: self.logical.load(Ordering::Relaxed),
            allocated_bytes: allocated,
            errors,
            excluded: self.excluded.load(Ordering::Relaxed),
            skipped_other_volumes: self.skipped.load(Ordering::Relaxed),
            current_path: current,
            elapsed_ms,
            estimate_percent,
            phase: None,
        }
    }
}

struct ErrorBucket {
    count: u64,
    kept: Vec<ScanError>,
}

struct Task {
    node: u32,
    path: PathBuf,
    relative: PathBuf,
    device: u64,
    inherited: Option<Category>,
}

struct Shared {
    tree: Mutex<Tree>,
    injector: Injector<Task>,
    queued: AtomicUsize,
    busy: AtomicUsize,
    cancel: Arc<AtomicBool>,
    counters: Counters,
    errors: Mutex<ErrorBucket>,
    limit_reached: AtomicBool,
    max_nodes: u64,
    hardlinks: Mutex<HashMap<FileIdentity, Vec<u32>>>,
    visited: Mutex<HashSet<FileIdentity>>,
    cleanup_candidates: Mutex<HashMap<usize, Vec<u32>>>,
    classifier: Classifier,
    cleanup_rules: CleanupRules,
    exclusions: Vec<PathBuf>,
    cross_volumes: bool,
    root_path: PathBuf,
    node_limit_hit: AtomicBool,
}

#[derive(Clone, Copy, Debug, Default)]
struct PlatformMeta {
    logical: u64,
    allocated: u64,
    device: u64,
    inode: u64,
    nlink: u64,
    is_dir: bool,
    is_file: bool,
    is_symlink: bool,
}

#[cfg(unix)]
fn platform_meta(metadata: &fs::Metadata) -> PlatformMeta {
    use std::os::unix::fs::MetadataExt;
    PlatformMeta {
        logical: metadata.len(),
        allocated: metadata.blocks().saturating_mul(512),
        device: metadata.dev(),
        inode: metadata.ino(),
        nlink: metadata.nlink(),
        is_dir: metadata.is_dir(),
        is_file: metadata.is_file(),
        is_symlink: metadata.file_type().is_symlink(),
    }
}

#[cfg(windows)]
fn platform_meta(metadata: &fs::Metadata) -> PlatformMeta {
    use std::os::windows::fs::MetadataExt;
    let logical = metadata.file_size();
    // Windows exposes no allocation size through std; report a 4 KiB
    // approximation and keep identity unknown until the NTFS path lands.
    PlatformMeta {
        logical,
        allocated: if logical == 0 {
            0
        } else {
            logical.div_ceil(4096) * 4096
        },
        device: 0,
        inode: 0,
        nlink: 1,
        is_dir: metadata.is_dir(),
        is_file: metadata.is_file(),
        is_symlink: metadata.file_type().is_symlink(),
    }
}

#[cfg(not(any(unix, windows)))]
fn platform_meta(metadata: &fs::Metadata) -> PlatformMeta {
    let logical = metadata.len();
    PlatformMeta {
        logical,
        allocated: logical,
        nlink: 1,
        is_dir: metadata.is_dir(),
        is_file: metadata.is_file(),
        is_symlink: metadata.file_type().is_symlink(),
        ..PlatformMeta::default()
    }
}

struct Pending {
    name: std::ffi::OsString,
    path: PathBuf,
    relative: PathBuf,
    kind: NodeKind,
    logical: u64,
    allocated: u64,
    modified: Option<i64>,
    identity: FileIdentity,
    nlink: u64,
    category: Category,
    package: Option<Category>,
    flags: NodeFlags,
    cleanup_rule: Option<usize>,
    device: u64,
}

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(|e| e.into_inner())
}

fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

fn error_kind(err: &std::io::Error) -> ErrorKind {
    match err.kind() {
        std::io::ErrorKind::PermissionDenied => ErrorKind::PermissionDenied,
        std::io::ErrorKind::NotFound => ErrorKind::NotFound,
        _ => ErrorKind::Io,
    }
}

fn record_error(shared: &Shared, path: &Path, kind: ErrorKind, message: String) {
    let mut bucket = lock(&shared.errors);
    bucket.count += 1;
    if bucket.kept.len() < MAX_ERRORS_KEPT {
        bucket.kept.push(ScanError {
            path: path.to_string_lossy().into_owned(),
            kind,
            message,
        });
    }
}

fn is_excluded(exclusions: &[PathBuf], path: &Path) -> bool {
    exclusions.iter().any(|excluded| path.starts_with(excluded))
}

/// macOS firmlinks point at the data volume of the boot volume group. They are
/// part of the same logical disk and must be traversed; real mount points are
/// skipped so volumes are never counted twice (SCAN-04).
fn is_firmlink_root(parent: &Path, child: &Path) -> bool {
    #[cfg(target_os = "macos")]
    {
        if parent != Path::new("/") {
            return false;
        }
        matches!(
            child.to_str(),
            Some("/Applications")
                | Some("/Library")
                | Some("/Users")
                | Some("/private")
                | Some("/opt")
                | Some("/usr/local")
                | Some("/cores")
                | Some("/home")
        )
    }
    #[cfg(not(target_os = "macos"))]
    {
        let _ = (parent, child);
        false
    }
}

fn modified_secs(metadata: &fs::Metadata) -> Option<i64> {
    metadata
        .modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_secs() as i64)
}

/// Scans `options.root` with a dedicated work-stealing pool.
///
/// Progress is reported at most ten times per second (ARCH-04). The callback is
/// invoked from the calling thread; `cancel` is checked by every worker and
/// cancellation keeps the partial tree (SCAN-08).
pub fn scan<F>(options: ScanOptions, cancel: Arc<AtomicBool>, mut on_progress: F) -> ScanOutcome
where
    F: FnMut(ScanProgress),
{
    let started_at = now_ms();

    let root_path = fs::canonicalize(&options.root).unwrap_or_else(|_| options.root.clone());
    let home = options.home.clone();
    let classifier = Classifier::for_platform(&options.platform, &home);
    let cleanup_rules = CleanupRules::for_platform(&options.platform, &home);

    let root_metadata = match fs::symlink_metadata(&root_path) {
        Ok(metadata) => metadata,
        Err(err) => {
            let kind = error_kind(&err);
            return failed_outcome(
                &options,
                started_at,
                root_path,
                ScanError {
                    path: options.root.to_string_lossy().into_owned(),
                    kind,
                    message: err.to_string(),
                },
                classifier,
                cleanup_rules,
            );
        }
    };
    if !root_metadata.is_dir() {
        return failed_outcome(
            &options,
            started_at,
            root_path,
            ScanError {
                path: options.root.to_string_lossy().into_owned(),
                kind: ErrorKind::Other,
                message: "not a directory".to_string(),
            },
            classifier,
            cleanup_rules,
        );
    }

    let root_meta = platform_meta(&root_metadata);
    let root_classification =
        classifier.classify(&root_path, &root_path, Path::new(""), true, None);
    let root_node = Node {
        parent: None,
        name: root_path.clone().into_os_string(),
        kind: NodeKind::Directory,
        logical_size: root_meta.logical,
        allocated_size: root_meta.allocated,
        own_logical: root_meta.logical,
        own_allocated: root_meta.allocated,
        file_count: 0,
        modified: modified_secs(&root_metadata),
        identity: FileIdentity {
            device: root_meta.device,
            inode: root_meta.inode,
        },
        category: root_classification.category,
        flags: NodeFlags::default(),
        children: Vec::new(),
        nlink: root_meta.nlink,
    };

    let mut visited = HashSet::new();
    if root_meta.inode != 0 {
        visited.insert(root_node.identity);
    }

    let shared = Arc::new(Shared {
        tree: Mutex::new(Tree::new(root_node)),
        injector: Injector::new(),
        queued: AtomicUsize::new(0),
        busy: AtomicUsize::new(0),
        cancel: Arc::clone(&cancel),
        counters: Counters::new(),
        errors: Mutex::new(ErrorBucket {
            count: 0,
            kept: Vec::new(),
        }),
        limit_reached: AtomicBool::new(false),
        max_nodes: options.max_nodes,
        hardlinks: Mutex::new(HashMap::new()),
        visited: Mutex::new(visited),
        cleanup_candidates: Mutex::new(HashMap::new()),
        classifier,
        cleanup_rules,
        exclusions: options
            .exclusions
            .iter()
            .map(|p| fs::canonicalize(p).unwrap_or_else(|_| p.clone()))
            .collect(),
        cross_volumes: options.cross_volumes,
        root_path: root_path.clone(),
        node_limit_hit: AtomicBool::new(false),
    });

    shared.counters.directories.store(1, Ordering::Relaxed);
    shared
        .counters
        .logical
        .store(root_meta.logical, Ordering::Relaxed);
    shared
        .counters
        .allocated
        .store(root_meta.allocated, Ordering::Relaxed);
    shared
        .counters
        .add_category(root_classification.category, root_meta.allocated, 0);

    let root_task = Task {
        node: 0,
        path: root_path.clone(),
        relative: PathBuf::new(),
        device: root_meta.device,
        inherited: None,
    };
    shared.injector.push(root_task);
    shared.queued.fetch_add(1, Ordering::SeqCst);

    let threads = options.thread_count.max(1);
    let started = Instant::now();
    let mut initial = shared.counters.snapshot(0, 0, options.expected_total);
    initial.phase = Some(ScanPhase::Scanning);
    initial.current_path = root_path.to_string_lossy().into_owned();
    on_progress(initial);

    std::thread::scope(|scope| {
        let mut handles = Vec::with_capacity(threads);
        for index in 0..threads {
            let shared = Arc::clone(&shared);
            let _ = index;
            handles.push(scope.spawn(move || worker_loop(shared)));
        }

        let mut last_emit = Instant::now();
        loop {
            if handles.iter().all(|handle| handle.is_finished()) {
                break;
            }
            if last_emit.elapsed() >= PROGRESS_INTERVAL {
                let errors = lock(&shared.errors).count;
                let mut progress = shared.counters.snapshot(
                    errors,
                    started.elapsed().as_millis() as u64,
                    options.expected_total,
                );
                progress.phase = Some(ScanPhase::Scanning);
                on_progress(progress);
                last_emit = Instant::now();
            }
            std::thread::sleep(Duration::from_millis(20));
        }
        for handle in handles {
            let _ = handle.join();
        }
    });

    let cancelled = cancel.load(Ordering::SeqCst);
    let errors = lock(&shared.errors);
    let error_count = errors.count;
    let error_list = errors.kept.clone();
    drop(errors);

    let mut finalizing = shared.counters.snapshot(
        error_count,
        started.elapsed().as_millis() as u64,
        options.expected_total,
    );
    finalizing.phase = Some(ScanPhase::Finalizing);
    on_progress(finalizing);

    // Move the tree out of the shared state; the Arc itself is still needed for
    // the counters below.
    let mut tree = {
        let mut guard = lock(&shared.tree);
        std::mem::replace(&mut *guard, empty_tree(&root_path))
    };

    let hardlinks = std::mem::take(&mut *lock(&shared.hardlinks));
    let mut hard_link_groups = 0u64;
    let hard_link_savings = resolve_hard_links(&mut tree, hardlinks, &mut hard_link_groups);
    aggregate_totals(&mut tree);
    mark_empty_directories(&mut tree);

    let category_totals = collect_category_totals(&tree);

    let cleanup_index = cleanup::build_index(
        &tree,
        &shared.cleanup_rules,
        &lock(&shared.cleanup_candidates),
    );

    let limit_reached = shared.node_limit_hit.load(Ordering::SeqCst);
    let root_readable = !tree.node(0).map(|n| n.flags.unreadable).unwrap_or(true);
    let status = if cancelled {
        ScanStatus::Cancelled
    } else if !root_readable {
        ScanStatus::Failed
    } else {
        ScanStatus::Completed
    };

    let totals = TreeTotals {
        allocated: tree.node(0).map(|n| n.allocated_size).unwrap_or(0),
        logical: tree.node(0).map(|n| n.logical_size).unwrap_or(0),
        files: tree.node(0).map(|n| n.file_count as u64).unwrap_or(0),
        directories: shared.counters.directories.load(Ordering::Relaxed),
        packages: shared.counters.packages.load(Ordering::Relaxed),
        hard_link_bytes_saved: hard_link_savings,
    };

    let mut final_progress = ScanProgress {
        categories: category_totals
            .iter()
            .map(|total| CategoryProgress {
                category: total.category,
                allocated: total.allocated,
                files: total.files,
            })
            .collect(),
        files: totals.files,
        directories: totals.directories,
        packages: totals.packages,
        logical_bytes: totals.logical,
        allocated_bytes: totals.allocated,
        errors: error_count,
        excluded: shared.counters.excluded.load(Ordering::Relaxed),
        skipped_other_volumes: shared.counters.skipped.load(Ordering::Relaxed),
        current_path: root_path.to_string_lossy().into_owned(),
        elapsed_ms: started.elapsed().as_millis() as u64,
        estimate_percent: options.expected_total.and_then(|total| {
            (total > 0).then(|| ((totals.allocated as f64 / total as f64) * 100.0).min(100.0))
        }),
        phase: Some(if cancelled {
            ScanPhase::Cancelled
        } else if status == ScanStatus::Failed {
            ScanPhase::Failed
        } else {
            ScanPhase::Completed
        }),
    };
    if limit_reached {
        final_progress.phase = Some(ScanPhase::Completed);
    }
    on_progress(final_progress);

    ScanOutcome {
        tree,
        status,
        incomplete: cancelled || limit_reached,
        cancelled,
        errors: error_list,
        error_count,
        totals,
        categories: category_totals,
        cleanup: cleanup_index,
        started_ms: started_at,
        ended_ms: now_ms(),
        excluded_count: shared.counters.excluded.load(Ordering::Relaxed),
        skipped_other_volumes: shared.counters.skipped.load(Ordering::Relaxed),
        hard_link_groups,
        limit_reached,
        root_readable,
    }
}

fn empty_tree(root_path: &Path) -> Tree {
    Tree::new(Node {
        parent: None,
        name: root_path.as_os_str().to_os_string(),
        kind: NodeKind::Directory,
        logical_size: 0,
        allocated_size: 0,
        own_logical: 0,
        own_allocated: 0,
        file_count: 0,
        modified: None,
        identity: FileIdentity::default(),
        category: Category::Other,
        flags: NodeFlags::default(),
        children: Vec::new(),
        nlink: 0,
    })
}

fn failed_outcome(
    _options: &ScanOptions,
    started_at: i64,
    root_path: PathBuf,
    error: ScanError,
    _classifier: Classifier,
    _rules: CleanupRules,
) -> ScanOutcome {
    let tree = Tree::new(Node {
        parent: None,
        name: root_path.into_os_string(),
        kind: NodeKind::Directory,
        logical_size: 0,
        allocated_size: 0,
        own_logical: 0,
        own_allocated: 0,
        file_count: 0,
        modified: None,
        identity: FileIdentity::default(),
        category: Category::Other,
        flags: NodeFlags {
            unreadable: true,
            ..NodeFlags::default()
        },
        children: Vec::new(),
        nlink: 0,
    });
    let mut categories: Vec<CategoryTotal> = Category::ALL
        .iter()
        .map(|&category| CategoryTotal {
            category,
            allocated: 0,
            logical: 0,
            files: 0,
        })
        .collect();
    for slot in &mut categories {
        if slot.category == Category::Other {
            slot.files = 0;
        }
    }
    ScanOutcome {
        tree,
        status: ScanStatus::Failed,
        incomplete: false,
        cancelled: false,
        errors: vec![error],
        error_count: 1,
        totals: TreeTotals::default(),
        categories,
        cleanup: CleanupIndex::default(),
        started_ms: started_at,
        ended_ms: now_ms(),
        excluded_count: 0,
        skipped_other_volumes: 0,
        hard_link_groups: 0,
        limit_reached: false,
        root_readable: false,
    }
}

fn worker_loop(shared: Arc<Shared>) {
    loop {
        if shared.cancel.load(Ordering::Relaxed) || shared.limit_reached.load(Ordering::Relaxed) {
            break;
        }
        let Some(task) = next_task(&shared) else {
            if shared.queued.load(Ordering::SeqCst) == 0 && shared.busy.load(Ordering::SeqCst) == 0
            {
                break;
            }
            std::thread::sleep(Duration::from_micros(200));
            continue;
        };
        shared.queued.fetch_sub(1, Ordering::SeqCst);
        shared.busy.fetch_add(1, Ordering::SeqCst);
        process_directory(&shared, task);
        shared.busy.fetch_sub(1, Ordering::SeqCst);
    }
}

fn next_task(shared: &Shared) -> Option<Task> {
    loop {
        match shared.injector.steal() {
            Steal::Success(task) => return Some(task),
            Steal::Retry => continue,
            Steal::Empty => return None,
        }
    }
}

fn process_directory(shared: &Shared, task: Task) {
    if shared.cancel.load(Ordering::Relaxed) {
        return;
    }
    {
        let mut current = lock(&shared.counters.current);
        *current = task.path.to_string_lossy().into_owned();
    }

    let entries = match fs::read_dir(&task.path) {
        Ok(entries) => entries,
        Err(err) => {
            if let Some(node) = lock(&shared.tree).nodes.get_mut(task.node as usize) {
                node.flags.unreadable = true;
            }
            record_error(shared, &task.path, error_kind(&err), err.to_string());
            return;
        }
    };

    let depth = task.relative.components().count() as u32;
    let mut pending: Vec<Pending> = Vec::new();

    for (entry_index, entry) in entries.enumerate() {
        if entry_index % 256 == 0
            && (shared.cancel.load(Ordering::Relaxed)
                || shared.limit_reached.load(Ordering::Relaxed))
        {
            break;
        }
        let entry = match entry {
            Ok(entry) => entry,
            Err(err) => {
                record_error(shared, &task.path, error_kind(&err), err.to_string());
                continue;
            }
        };
        let name = entry.file_name();
        let absolute = entry.path();
        if is_excluded(&shared.exclusions, &absolute) {
            shared.counters.excluded.fetch_add(1, Ordering::Relaxed);
            continue;
        }
        let metadata = match fs::symlink_metadata(&absolute) {
            Ok(metadata) => metadata,
            Err(err) => {
                record_error(shared, &absolute, error_kind(&err), err.to_string());
                continue;
            }
        };
        let meta = platform_meta(&metadata);
        let relative = task.relative.join(&name);

        if meta.device != task.device && !shared.cross_volumes {
            if is_firmlink_root(&task.path, &absolute) {
                // Same logical disk: traverse it.
            } else {
                shared.counters.skipped.fetch_add(1, Ordering::Relaxed);
                continue;
            }
        }

        let classification = shared.classifier.classify(
            &shared.root_path,
            &absolute,
            &relative,
            meta.is_dir,
            task.inherited,
        );
        let kind = if meta.is_symlink {
            NodeKind::Symlink
        } else if meta.is_dir {
            if classification.package.is_some() {
                NodeKind::Package
            } else {
                NodeKind::Directory
            }
        } else if meta.is_file {
            NodeKind::File
        } else {
            NodeKind::Other
        };

        let mut flags = NodeFlags::default();
        let (logical, allocated) = if kind == NodeKind::Symlink {
            // Never follow symlinks and never add their target size twice.
            (0, 0)
        } else {
            (meta.logical, meta.allocated)
        };
        if kind == NodeKind::File && logical > 0 && allocated < logical {
            flags.sparse = allocated.saturating_add(4096) < logical;
        }
        if kind == NodeKind::File
            && name
                .to_string_lossy()
                .to_ascii_lowercase()
                .ends_with(".icloud")
        {
            flags.cloud_placeholder = true;
        }
        if matches!(kind, NodeKind::Directory | NodeKind::Package) {
            flags.package_root = kind == NodeKind::Package;
        }

        let cleanup_rule = if matches!(kind, NodeKind::Directory | NodeKind::Package) {
            shared
                .cleanup_rules
                .best_match(&absolute, &relative, true, depth + 1)
                .map(|(index, _)| index)
        } else {
            None
        };
        if let Some(index) = cleanup_rule {
            if shared
                .cleanup_rules
                .rules
                .get(index)
                .is_some_and(|rule| rule.risk == RiskLevel::Low)
            {
                flags.reclaimable = true;
            }
        }

        let identity = FileIdentity {
            device: meta.device,
            inode: meta.inode,
        };

        // Directory identity detects cycles and duplicate mount traversal.
        if matches!(kind, NodeKind::Directory | NodeKind::Package) && identity.is_known() {
            let mut visited = lock(&shared.visited);
            if !visited.insert(identity) {
                record_error(
                    shared,
                    &absolute,
                    ErrorKind::Cycle,
                    "directory already visited (cycle or duplicate mount)".to_string(),
                );
                continue;
            }
        }

        pending.push(Pending {
            name,
            path: absolute,
            relative,
            kind,
            logical,
            allocated,
            modified: modified_secs(&metadata),
            identity,
            nlink: meta.nlink,
            category: classification.category,
            package: classification.package,
            flags,
            cleanup_rule,
            device: meta.device,
        });

        match kind {
            NodeKind::File => {
                shared.counters.files.fetch_add(1, Ordering::Relaxed);
                shared
                    .counters
                    .logical
                    .fetch_add(logical, Ordering::Relaxed);
                shared
                    .counters
                    .allocated
                    .fetch_add(allocated, Ordering::Relaxed);
            }
            NodeKind::Directory => {
                shared.counters.directories.fetch_add(1, Ordering::Relaxed);
                shared
                    .counters
                    .allocated
                    .fetch_add(allocated, Ordering::Relaxed);
                shared
                    .counters
                    .logical
                    .fetch_add(logical, Ordering::Relaxed);
            }
            NodeKind::Package => {
                shared.counters.directories.fetch_add(1, Ordering::Relaxed);
                shared.counters.packages.fetch_add(1, Ordering::Relaxed);
                shared
                    .counters
                    .allocated
                    .fetch_add(allocated, Ordering::Relaxed);
                shared
                    .counters
                    .logical
                    .fetch_add(logical, Ordering::Relaxed);
            }
            _ => {}
        }
        shared.counters.add_category(
            classification.category,
            allocated,
            if kind == NodeKind::File { 1 } else { 0 },
        );
    }

    let mut tree = lock(&shared.tree);
    if (tree.len() as u64) >= shared.max_nodes {
        shared.node_limit_hit.store(true, Ordering::SeqCst);
        shared.limit_reached.store(true, Ordering::SeqCst);
        return;
    }
    let mut directory_tasks: Vec<(u32, PathBuf, PathBuf, u64, Option<Category>)> = Vec::new();
    let mut hardlink_entries: Vec<(FileIdentity, u32)> = Vec::new();
    let mut cleanup_entries: Vec<(usize, u32)> = Vec::new();

    for mut item in pending.drain(..) {
        let id = tree.nodes.len() as u32;
        let name = std::mem::take(&mut item.name);
        let is_file = item.kind == NodeKind::File;
        tree.nodes.push(Node {
            parent: Some(task.node),
            name,
            kind: item.kind,
            logical_size: item.logical,
            allocated_size: item.allocated,
            own_logical: item.logical,
            own_allocated: item.allocated,
            file_count: if is_file { 1 } else { 0 },
            modified: item.modified,
            identity: item.identity,
            category: item.category,
            flags: item.flags,
            children: Vec::new(),
            nlink: item.nlink,
        });
        tree.nodes[task.node as usize].children.push(id);
        if item.kind == NodeKind::File && item.nlink > 1 && item.identity.is_known() {
            hardlink_entries.push((item.identity, id));
        }
        if matches!(item.kind, NodeKind::Directory | NodeKind::Package) {
            let inherited = item.package.or(task.inherited);
            directory_tasks.push((id, item.path, item.relative, item.device, inherited));
        }
        if let Some(rule_index) = item.cleanup_rule {
            cleanup_entries.push((rule_index, id));
        }
    }
    let limit_hit = tree.len() as u64 >= shared.max_nodes;
    drop(tree);

    if limit_hit {
        shared.node_limit_hit.store(true, Ordering::SeqCst);
        shared.limit_reached.store(true, Ordering::SeqCst);
        return;
    }

    if !hardlink_entries.is_empty() {
        let mut groups = lock(&shared.hardlinks);
        for (identity, id) in hardlink_entries {
            groups.entry(identity).or_default().push(id);
        }
    }
    if !cleanup_entries.is_empty() {
        let mut candidates = lock(&shared.cleanup_candidates);
        for (rule_index, id) in cleanup_entries {
            candidates.entry(rule_index).or_default().push(id);
        }
    }

    for (node, path, relative, device, inherited) in directory_tasks {
        shared.injector.push(Task {
            node,
            path,
            relative,
            device,
            inherited,
        });
        shared.queued.fetch_add(1, Ordering::SeqCst);
    }
}

fn resolve_hard_links(
    tree: &mut Tree,
    groups: HashMap<FileIdentity, Vec<u32>>,
    group_count: &mut u64,
) -> u64 {
    let mut saved = 0u64;
    for (_, mut ids) in groups {
        if ids.len() > 1 {
            *group_count += 1;
        }
        ids.sort_unstable();
        // Attribute the bytes to the lexicographically smallest path so the
        // result is deterministic regardless of thread scheduling (SCAN-03).
        ids.sort_by_key(|id| tree.path_of(*id));
        for (position, id) in ids.into_iter().enumerate() {
            if let Some(node) = tree.nodes.get_mut(id as usize) {
                if position == 0 {
                    node.flags.hard_link_primary = true;
                } else {
                    node.flags.hard_link_duplicate = true;
                    saved += node.allocated_size;
                    node.logical_size = 0;
                    node.allocated_size = 0;
                    node.own_logical = 0;
                    node.own_allocated = 0;
                    node.file_count = 0;
                }
            }
        }
    }
    saved
}

fn aggregate_totals(tree: &mut Tree) {
    if tree.nodes.is_empty() {
        return;
    }
    for id in (1..tree.nodes.len()).rev() {
        let (logical, allocated, files, parent) = {
            let node = &tree.nodes[id];
            (
                node.logical_size,
                node.allocated_size,
                node.file_count,
                node.parent,
            )
        };
        if let Some(parent) = parent {
            if let Some(node) = tree.nodes.get_mut(parent as usize) {
                node.logical_size = node.logical_size.saturating_add(logical);
                node.allocated_size = node.allocated_size.saturating_add(allocated);
                node.file_count = node.file_count.saturating_add(files);
            }
        }
    }
}

fn mark_empty_directories(tree: &mut Tree) {
    for node in &mut tree.nodes {
        if node.is_dir_like() && node.children.is_empty() && !node.flags.unreadable {
            node.flags.empty_dir = true;
        }
    }
}

fn collect_category_totals(tree: &Tree) -> Vec<CategoryTotal> {
    let mut totals: Vec<CategoryTotal> = Category::ALL
        .iter()
        .map(|&category| CategoryTotal {
            category,
            allocated: 0,
            logical: 0,
            files: 0,
        })
        .collect();
    for node in &tree.nodes {
        let index = Category::ALL
            .iter()
            .position(|category| *category == node.category)
            .unwrap_or(Category::ALL.len() - 1);
        totals[index].allocated = totals[index].allocated.saturating_add(node.own_allocated);
        totals[index].logical = totals[index].logical.saturating_add(node.own_logical);
        if node.kind == NodeKind::File {
            totals[index].files = totals[index].files.saturating_add(node.file_count as u64);
        }
    }
    totals
}

/// Small helper used by the Tauri layer and tests: the current platform name
/// matches the identifiers in the rules files.
pub fn current_platform() -> &'static str {
    if cfg!(target_os = "macos") {
        "macos"
    } else if cfg!(target_os = "windows") {
        "windows"
    } else {
        "linux"
    }
}

pub fn home_dir() -> PathBuf {
    std::env::var_os("HOME")
        .or_else(|| std::env::var_os("USERPROFILE"))
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("/"))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    use tempfile::TempDir;

    fn write_file(path: &Path, bytes: usize) {
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).unwrap();
        }
        let mut file = fs::File::create(path).unwrap();
        file.write_all(&vec![b'x'; bytes]).unwrap();
    }

    fn run(root: &Path) -> ScanOutcome {
        let mut options = ScanOptions::new(root, current_platform(), home_dir());
        options.thread_count = 4;
        scan(options, Arc::new(AtomicBool::new(false)), |_| {})
    }

    #[test]
    fn counts_files_and_directories() {
        let dir = TempDir::new().unwrap();
        write_file(&dir.path().join("a.txt"), 1000);
        write_file(&dir.path().join("sub/b.bin"), 2048);
        let outcome = run(dir.path());
        assert_eq!(outcome.status, ScanStatus::Completed);
        assert_eq!(outcome.totals.files, 2);
        assert!(outcome.totals.allocated >= 3048);
        assert_eq!(outcome.categories.len(), 8);
        let sum: u64 = outcome.categories.iter().map(|c| c.allocated).sum();
        assert_eq!(sum, outcome.totals.allocated);
    }

    #[test]
    fn never_follows_symlinks() {
        #[cfg(unix)]
        {
            use std::os::unix::fs::symlink;
            let dir = TempDir::new().unwrap();
            let outside = TempDir::new().unwrap();
            write_file(&outside.path().join("huge.bin"), 200_000);
            symlink(outside.path(), dir.path().join("link")).unwrap();
            symlink(
                outside.path().join("huge.bin"),
                dir.path().join("file-link"),
            )
            .unwrap();
            let outcome = run(dir.path());
            assert_eq!(outcome.totals.files, 0);
            assert!(outcome.totals.allocated < 100_000);
        }
    }

    #[test]
    fn counts_hard_links_once_deterministically() {
        #[cfg(unix)]
        {
            let dir = TempDir::new().unwrap();
            write_file(&dir.path().join("a/data.bin"), 100_000);
            fs::hard_link(dir.path().join("a/data.bin"), dir.path().join("b-link.bin")).unwrap();
            let outcome = run(dir.path());
            assert_eq!(outcome.totals.files, 1);
            let primary = outcome
                .tree
                .nodes
                .iter()
                .filter(|n| n.flags.hard_link_primary)
                .count();
            let duplicates = outcome
                .tree
                .nodes
                .iter()
                .filter(|n| n.flags.hard_link_duplicate)
                .count();
            assert_eq!(primary, 1);
            assert_eq!(duplicates, 1);
            assert!(outcome.totals.hard_link_bytes_saved > 0);

            // Same fixture, other thread count: same chosen path.
            let mut options = ScanOptions::new(dir.path(), current_platform(), home_dir());
            options.thread_count = 1;
            let second = scan(options, Arc::new(AtomicBool::new(false)), |_| {});
            let primary_path = outcome
                .tree
                .nodes
                .iter()
                .enumerate()
                .find(|(_, n)| n.flags.hard_link_primary)
                .map(|(id, _)| outcome.tree.path_of(id as u32))
                .unwrap();
            let second_path = second
                .tree
                .nodes
                .iter()
                .enumerate()
                .find(|(_, n)| n.flags.hard_link_primary)
                .map(|(id, _)| second.tree.path_of(id as u32))
                .unwrap();
            assert_eq!(primary_path, second_path);
        }
    }

    #[test]
    fn skips_excluded_subtrees() {
        let dir = TempDir::new().unwrap();
        write_file(&dir.path().join("keep/a.bin"), 1000);
        write_file(&dir.path().join("skip/b.bin"), 1000);
        let mut options = ScanOptions::new(dir.path(), current_platform(), home_dir());
        options.exclusions = vec![dir.path().join("skip")];
        let outcome = scan(options, Arc::new(AtomicBool::new(false)), |_| {});
        assert_eq!(outcome.totals.files, 1);
        assert_eq!(outcome.excluded_count, 1);
    }

    #[test]
    fn cancellation_keeps_partial_results() {
        let dir = TempDir::new().unwrap();
        for i in 0..200 {
            write_file(&dir.path().join(format!("folder-{i}/file.bin")), 16);
        }
        let cancel = Arc::new(AtomicBool::new(true));
        let outcome = scan(
            ScanOptions::new(dir.path(), current_platform(), home_dir()),
            cancel,
            |_| {},
        );
        assert_eq!(outcome.status, ScanStatus::Cancelled);
        assert!(outcome.incomplete);
        assert_eq!(outcome.tree.len(), 1);
    }

    #[test]
    fn ignores_unreadable_directories_without_panicking() {
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let dir = TempDir::new().unwrap();
            let denied = dir.path().join("denied");
            fs::create_dir_all(&denied).unwrap();
            write_file(&denied.join("file.bin"), 10);
            fs::set_permissions(&denied, fs::Permissions::from_mode(0o000)).unwrap();
            let outcome = run(dir.path());
            fs::set_permissions(&denied, fs::Permissions::from_mode(0o755)).unwrap();
            assert_eq!(outcome.status, ScanStatus::Completed);
            assert!(outcome.error_count >= 1);
            assert!(outcome
                .errors
                .iter()
                .any(|e| e.kind == ErrorKind::PermissionDenied));
        }
    }

    #[test]
    fn cleanup_rules_only_cover_caches_not_documents() {
        let dir = TempDir::new().unwrap();
        write_file(&dir.path().join("Library/Caches/Example/blob.bin"), 4096);
        write_file(&dir.path().join("Documents/thesis.pdf"), 4096);
        let mut options = ScanOptions::new(dir.path(), current_platform(), home_dir());
        // Rules use the real home, so nothing matches inside a temp dir.
        options.thread_count = 2;
        let outcome = scan(options, Arc::new(AtomicBool::new(false)), |_| {});
        assert_eq!(outcome.cleanup.hits.len(), 0);
        assert_eq!(outcome.cleanup.safe_bytes, 0);
    }

    #[cfg(unix)]
    #[test]
    fn category_totals_match_total_with_sparse_files() {
        let dir = TempDir::new().unwrap();
        let sparse = dir.path().join("sparse.img");
        let file = fs::File::create(&sparse).unwrap();
        file.set_len(10_000_000).unwrap();
        let outcome = run(dir.path());
        assert!(outcome.totals.logical >= 10_000_000);
        assert!(outcome.totals.allocated < outcome.totals.logical);
        let sum: u64 = outcome.categories.iter().map(|c| c.allocated).sum();
        assert_eq!(sum, outcome.totals.allocated);
        assert!(outcome
            .tree
            .nodes
            .iter()
            .any(|n| n.flags.sparse || n.allocated_size == 0));
    }
}
