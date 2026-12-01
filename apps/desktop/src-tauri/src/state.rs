use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64};
use std::sync::{Arc, Mutex, MutexGuard};

use nebyte_core::{
    cleanup_review, Category, CleanupReview, CleanupRules, ScanOptions, ScanOutcome, ScanProgress,
    ScanStatus,
};
use nebyte_platform::{Protection, Volume};
use tauri::{AppHandle, Manager};

use crate::dto::{CategoryOverview, CleanupRuleSummary, CleanupSummary, Overview, SessionSnapshot};
use crate::log::OperationLogEntry;
use crate::settings::{self, Settings};

pub fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
}

pub struct Session {
    pub id: String,
    pub root_path: PathBuf,
    pub root_display: String,
    pub root_name: String,
    pub volume: Option<Volume>,
    pub scope: String,
    pub started_ms: i64,
    pub finished_ms: Mutex<Option<i64>>,
    pub cancel: Arc<AtomicBool>,
    pub progress: Mutex<ScanProgress>,
    pub outcome: Mutex<Option<Arc<ScanOutcome>>>,
    pub cleanup_rules: CleanupRules,
    pub stale: Mutex<Option<String>>,
}

impl Session {
    pub fn new(id: String, root_path: PathBuf, volume: Option<Volume>, started_ms: i64) -> Self {
        let scope = if volume
            .as_ref()
            .map(|volume| Path::new(&volume.mount_point) == root_path.as_path())
            .unwrap_or(false)
        {
            "volume"
        } else {
            "folder"
        }
        .to_string();
        let root_name = if scope == "volume" {
            volume
                .as_ref()
                .map(|volume| volume.name.clone())
                .unwrap_or_else(|| root_path.to_string_lossy().into_owned())
        } else {
            root_path
                .file_name()
                .map(|name| name.to_string_lossy().into_owned())
                .unwrap_or_else(|| root_path.to_string_lossy().into_owned())
        };
        let cleanup_rules = CleanupRules::for_platform(
            nebyte_platform::platform_name(),
            &nebyte_platform::home_dir(),
        );
        Self {
            id,
            root_display: root_path.to_string_lossy().into_owned(),
            root_path,
            root_name,
            volume,
            scope,
            started_ms,
            finished_ms: Mutex::new(None),
            cancel: Arc::new(AtomicBool::new(false)),
            progress: Mutex::new(ScanProgress::default()),
            outcome: Mutex::new(None),
            cleanup_rules,
            stale: Mutex::new(None),
        }
    }

    pub fn outcome(&self) -> Option<Arc<ScanOutcome>> {
        lock(&self.outcome).clone()
    }

    pub fn status(&self) -> ScanStatus {
        match self.outcome() {
            Some(outcome) => outcome.status,
            None => ScanStatus::Running,
        }
    }

    pub fn snapshot(&self) -> SessionSnapshot {
        let finished = *lock(&self.finished_ms);
        let progress = lock(&self.progress).clone();
        SessionSnapshot {
            id: self.id.clone(),
            root: self.root_display.clone(),
            root_name: self.root_name.clone(),
            volume: self.volume.clone(),
            scope: self.scope.clone(),
            status: self.status(),
            progress,
            started_ms: self.started_ms,
            finished_ms: finished,
            stale: lock(&self.stale).clone(),
            has_result: self.outcome().is_some(),
        }
    }

    pub fn mark_stale(&self, reason: &str) {
        let mut stale = lock(&self.stale);
        if stale.is_none() {
            *stale = Some(reason.to_string());
        }
    }

    pub fn cleanup_review(&self) -> Option<CleanupReview> {
        let outcome = self.outcome()?;
        Some(cleanup_review(
            &outcome.tree,
            &self.cleanup_rules,
            &outcome.cleanup,
        ))
    }
}

pub struct AppState {
    pub sessions: Mutex<HashMap<String, Arc<Session>>>,
    pub settings: Mutex<Settings>,
    pub settings_path: PathBuf,
    pub log_path: PathBuf,
    pub app_data_dir: PathBuf,
    pub app_path: Option<PathBuf>,
    pub counter: AtomicU64,
}

impl AppState {
    pub fn new(app: &AppHandle) -> Self {
        let home = nebyte_platform::home_dir();
        let data_dir = app
            .path()
            .app_data_dir()
            .unwrap_or_else(|_| home.join("Library/Application Support/app.nebyte.desktop"));
        let _ = fs::create_dir_all(&data_dir);
        let settings_path = data_dir.join("settings.json");
        let log_path = data_dir.join("operations.jsonl");
        let settings = settings::load(&settings_path);
        Self {
            sessions: Mutex::new(HashMap::new()),
            settings: Mutex::new(settings),
            settings_path,
            log_path,
            app_data_dir: data_dir,
            app_path: detect_app_path(),
            counter: AtomicU64::new(1),
        }
    }

    pub fn session(&self, id: &str) -> Result<Arc<Session>, String> {
        lock(&self.sessions)
            .get(id)
            .cloned()
            .ok_or_else(|| "session.notFound".to_string())
    }

    pub fn insert_session(&self, session: Arc<Session>) {
        let mut sessions = lock(&self.sessions);
        sessions.insert(session.id.clone(), session);
        if sessions.len() > 8 {
            let mut finished: Vec<(i64, String)> = sessions
                .values()
                .filter(|session| session.outcome().is_some())
                .map(|session| (session.started_ms, session.id.clone()))
                .collect();
            finished.sort();
            while sessions.len() > 6 {
                let Some((_, id)) = finished.first().cloned() else {
                    break;
                };
                sessions.remove(&id);
                finished.remove(0);
            }
        }
    }

    pub fn settings(&self) -> Settings {
        lock(&self.settings).clone()
    }

    pub fn write_log(&self, mut entry: OperationLogEntry) {
        let current = self.settings();
        if current.redact_paths {
            if let Some(path) = entry.path.take() {
                entry.path = Some(crate::log::redact_path(&path));
            }
        }
        let _ = crate::log::append(&self.log_path, &entry);
    }
}

pub fn current_protection(state: &AppState) -> Protection {
    let volumes = nebyte_platform::list_volumes();
    nebyte_platform::protect::protection(
        &nebyte_platform::home_dir(),
        state.app_path.as_deref(),
        volumes
            .into_iter()
            .map(|volume| PathBuf::from(volume.mount_point)),
    )
}

pub fn build_overview(session: &Session) -> Result<Overview, String> {
    let outcome = session.outcome();
    let progress = lock(&session.progress).clone();
    let snapshot_volume = session.volume.clone();
    let live_volume = snapshot_volume.as_ref().and_then(|snapshot| {
        nebyte_platform::list_volumes()
            .into_iter()
            .find(|candidate| candidate.id == snapshot.id)
    });
    let volume_connected = snapshot_volume.is_none() || live_volume.is_some();
    let volume = live_volume.clone().or(snapshot_volume.clone());
    let is_volume_scope = session.scope == "volume";
    let finished = *lock(&session.finished_ms);

    let mut scanned_allocated = progress.allocated_bytes;
    let mut scanned_logical = progress.logical_bytes;
    let mut files = progress.files;
    let mut directories = progress.directories;
    let mut packages = progress.packages;
    let mut hard_link_saved = 0u64;
    let mut excluded = progress.excluded;
    let mut skipped_other_volumes = progress.skipped_other_volumes;
    let mut limit_reached = false;
    let mut error_count = progress.errors;
    let mut permission_denied = 0u64;
    let mut error_samples = Vec::new();
    let mut incomplete = true;
    let mut cleanup = CleanupSummary::default();
    let mut category_rows: Vec<(Category, u64, u64, u64)> = progress
        .categories
        .iter()
        .map(|category| (category.category, category.allocated, 0, category.files))
        .collect();

    if let Some(outcome) = &outcome {
        scanned_allocated = outcome.totals.allocated;
        scanned_logical = outcome.totals.logical;
        files = outcome.totals.files;
        directories = outcome.totals.directories;
        packages = outcome.totals.packages;
        hard_link_saved = outcome.totals.hard_link_bytes_saved;
        excluded = outcome.excluded_count;
        skipped_other_volumes = outcome.skipped_other_volumes;
        limit_reached = outcome.limit_reached;
        error_count = outcome.error_count;
        permission_denied = outcome
            .errors
            .iter()
            .filter(|error| error.kind == nebyte_core::ErrorKind::PermissionDenied)
            .count() as u64;
        error_samples = outcome.errors.iter().take(20).cloned().collect();
        incomplete = outcome.incomplete;
        category_rows = outcome
            .categories
            .iter()
            .map(|category| {
                (
                    category.category,
                    category.allocated,
                    category.logical,
                    category.files,
                )
            })
            .collect();
        cleanup = CleanupSummary {
            safe_bytes: outcome.cleanup.safe_bytes,
            safe_items: outcome.cleanup.safe_items,
            potential_bytes: outcome.cleanup.potential_bytes,
            potential_items: outcome.cleanup.potential_items,
            rules: outcome
                .cleanup
                .hits
                .iter()
                .map(|hit| CleanupRuleSummary {
                    rule_id: hit.rule_id.clone(),
                    risk: hit.risk,
                    bytes: hit.bytes,
                    items: hit.items,
                })
                .collect(),
        };
    }

    let used_denominator = if is_volume_scope {
        volume.as_ref().map(|volume| volume.used_bytes).unwrap_or(0)
    } else {
        scanned_allocated
    };
    let capacity = volume
        .as_ref()
        .map(|volume| volume.total_bytes)
        .unwrap_or(0);
    let categories = category_rows
        .into_iter()
        .map(
            |(category, allocated, logical, category_files)| CategoryOverview {
                category,
                allocated,
                logical,
                files: category_files,
                share_of_used: percent(allocated, used_denominator),
                share_of_capacity: percent(allocated, capacity),
            },
        )
        .collect();

    let gap_bytes = if is_volume_scope {
        volume
            .as_ref()
            .map(|volume| volume.used_bytes as i64 - scanned_allocated as i64)
            .unwrap_or(0)
    } else {
        0
    };

    let mut stale = lock(&session.stale).clone();
    if let (Some(scan_volume), Some(live)) = (&snapshot_volume, &live_volume) {
        let threshold = (live.total_bytes / 100).max(500 * 1024 * 1024);
        if live.used_bytes.abs_diff(scan_volume.used_bytes) > threshold {
            stale = Some("volumeChanged".to_string());
        }
    }
    if snapshot_volume.is_some() && !volume_connected {
        stale = Some("volumeDisconnected".to_string());
    }

    let ended_ms = if let Some(finished) = finished {
        Some(finished)
    } else {
        outcome.as_ref().map(|outcome| outcome.ended_ms)
    };
    let elapsed_ms = ended_ms
        .map(|ended| (ended - session.started_ms).max(0) as u64)
        .unwrap_or(progress.elapsed_ms);

    Ok(Overview {
        session_id: session.id.clone(),
        root: session.root_display.clone(),
        root_name: session.root_name.clone(),
        scope: session.scope.clone(),
        volume,
        volume_connected,
        status: outcome
            .as_ref()
            .map(|outcome| outcome.status)
            .unwrap_or(ScanStatus::Running),
        incomplete,
        stale,
        scanned_allocated,
        scanned_logical,
        files,
        directories,
        packages,
        hard_link_saved,
        excluded,
        skipped_other_volumes,
        gap_bytes,
        categories,
        cleanup,
        error_count,
        permission_denied,
        error_samples,
        started_ms: session.started_ms,
        ended_ms,
        elapsed_ms,
        limit_reached,
    })
}

fn percent(value: u64, total: u64) -> f64 {
    if total == 0 {
        0.0
    } else {
        (value as f64 / total as f64) * 100.0
    }
}

pub fn new_scan_options(root: &Path, volume: Option<&Volume>, settings: &Settings) -> ScanOptions {
    let mut options = ScanOptions::new(
        root,
        nebyte_platform::platform_name(),
        nebyte_platform::home_dir(),
    );
    options.exclusions = settings
        .exclusions
        .iter()
        .map(PathBuf::from)
        .filter(|path| path.is_absolute())
        .collect();
    options.expected_total = volume.map(|volume| volume.used_bytes);
    options
}

pub fn detect_app_path() -> Option<PathBuf> {
    let executable = std::env::current_exe().ok()?;
    for ancestor in executable.ancestors() {
        if ancestor
            .extension()
            .map(|extension| extension.eq_ignore_ascii_case("app"))
            .unwrap_or(false)
        {
            return Some(ancestor.to_path_buf());
        }
    }
    None
}
