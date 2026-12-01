use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::Ordering;
use std::sync::Arc;

use nebyte_core::{
    chart, item_row, list_items, Category, ChartRequest, CleanupReview, ItemPage, ListFilter,
    ListMode, ListRequest, RiskLevel, ScanPhase, ScanProgress, SortDir, SortKey, Tree,
};
use nebyte_platform as platform;
use tauri::{AppHandle, Emitter, State};

use crate::dto::*;
use crate::log::{self, now_ms, OperationLogEntry};
use crate::settings::{self, Settings};
use crate::state::{build_overview, current_protection, lock, AppState, Session};

#[tauri::command]
pub fn get_app_info(state: State<'_, AppState>) -> AppInfo {
    let volumes = platform::list_volumes();
    AppInfo {
        computer_name: platform::computer_name(),
        platform: platform::platform_name().to_string(),
        full_disk_access: platform::full_disk_access_granted(),
        home_dir: platform::home_dir().to_string_lossy().into_owned(),
        app_version: env!("CARGO_PKG_VERSION").to_string(),
        reveal_label_key: platform::reveal_label_key().to_string(),
        trash_available: platform::trash_available(),
        app_path: state
            .app_path
            .as_ref()
            .map(|path| path.to_string_lossy().into_owned()),
        volume_count: volumes.len(),
    }
}

#[tauri::command]
pub fn list_volumes() -> Vec<platform::Volume> {
    platform::list_volumes()
}

#[tauri::command]
pub fn list_sessions(state: State<'_, AppState>) -> Vec<SessionSnapshot> {
    let mut sessions: Vec<SessionSnapshot> = lock(&state.sessions)
        .values()
        .map(|session| session.snapshot())
        .collect();
    sessions.sort_by_key(|session| std::cmp::Reverse(session.started_ms));
    sessions
}

#[tauri::command]
pub fn get_session(
    state: State<'_, AppState>,
    session_id: String,
) -> Result<SessionSnapshot, String> {
    Ok(state.session(&session_id)?.snapshot())
}

#[tauri::command]
pub fn start_scan(
    app: AppHandle,
    state: State<'_, AppState>,
    volume_id: Option<String>,
    path: Option<String>,
) -> Result<SessionSnapshot, String> {
    let volumes = platform::list_volumes();
    let (root, volume) = if let Some(path) = path {
        let canonical = fs::canonicalize(&path).map_err(|_| "scan.invalidPath".to_string())?;
        let volume = platform::volume_for_path(&canonical);
        (canonical, volume)
    } else if let Some(volume_id) = volume_id {
        let volume = volumes
            .into_iter()
            .find(|volume| volume.id == volume_id)
            .ok_or_else(|| "volume.notFound".to_string())?;
        (PathBuf::from(&volume.mount_point), Some(volume))
    } else {
        return Err("scan.targetRequired".to_string());
    };

    if !root.is_dir() {
        return Err("scan.notADirectory".to_string());
    }
    if fs::read_dir(&root).is_err() {
        return Err("scan.permissionDenied".to_string());
    }

    let settings = state.settings();
    let id = format!(
        "s-{}-{}",
        now_ms(),
        state.counter.fetch_add(1, Ordering::Relaxed)
    );
    let session = Arc::new(Session::new(
        id.clone(),
        root.clone(),
        volume.clone(),
        now_ms(),
    ));
    {
        let mut progress = lock(&session.progress);
        *progress = ScanProgress {
            phase: Some(ScanPhase::Scanning),
            current_path: root.to_string_lossy().into_owned(),
            ..ScanProgress::default()
        };
    }
    state.insert_session(Arc::clone(&session));

    let mut options = crate::state::new_scan_options(&root, volume.as_ref(), &settings);
    if session.scope != "volume" {
        options.expected_total = None;
    }

    let app_for_thread = app.clone();
    let session_for_thread = Arc::clone(&session);
    std::thread::spawn(move || {
        let progress_app = app_for_thread.clone();
        let progress_session = Arc::clone(&session_for_thread);
        let outcome = nebyte_core::scan(
            options,
            Arc::clone(&session_for_thread.cancel),
            move |progress| {
                *lock(&progress_session.progress) = progress.clone();
                let _ = progress_app.emit(
                    "scan-progress",
                    ScanProgressEvent {
                        session_id: progress_session.id.clone(),
                        progress,
                    },
                );
            },
        );
        let finished = now_ms();
        *lock(&session_for_thread.outcome) = Some(Arc::new(outcome));
        *lock(&session_for_thread.finished_ms) = Some(finished);
        let snapshot = session_for_thread.snapshot();
        let overview = build_overview(&session_for_thread).ok();
        let _ = app_for_thread.emit(
            "scan-finished",
            ScanFinishedEvent {
                session_id: session_for_thread.id.clone(),
                snapshot,
                overview,
            },
        );
    });

    Ok(session.snapshot())
}

#[tauri::command]
pub fn cancel_scan(state: State<'_, AppState>, session_id: String) -> Result<(), String> {
    let session = state.session(&session_id)?;
    session.cancel.store(true, Ordering::SeqCst);
    Ok(())
}

#[tauri::command]
pub fn get_overview(state: State<'_, AppState>, session_id: String) -> Result<Overview, String> {
    let session = state.session(&session_id)?;
    build_overview(&session)
}

#[tauri::command]
pub fn get_chart(
    state: State<'_, AppState>,
    session_id: String,
    root: Option<u32>,
    depth: Option<u32>,
    budget: Option<u32>,
    expand_packages: Option<bool>,
) -> Result<nebyte_core::ChartResponse, String> {
    let session = state.session(&session_id)?;
    let outcome = session
        .outcome()
        .ok_or_else(|| "scan.running".to_string())?;
    Ok(chart(
        &outcome.tree,
        &ChartRequest {
            root: root.unwrap_or(0),
            depth: depth.unwrap_or(6).clamp(1, 6),
            budget: budget.unwrap_or(4_000),
            expand_packages: expand_packages.unwrap_or(false),
        },
    ))
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub fn get_items(
    state: State<'_, AppState>,
    session_id: String,
    mode: Option<String>,
    root: Option<u32>,
    offset: Option<usize>,
    limit: Option<usize>,
    sort_key: Option<String>,
    sort_dir: Option<String>,
    categories: Option<Vec<String>>,
    min_size: Option<u64>,
    text: Option<String>,
    expand_packages: Option<bool>,
) -> Result<ItemPage, String> {
    let session = state.session(&session_id)?;
    let outcome = session
        .outcome()
        .ok_or_else(|| "scan.running".to_string())?;
    let mode = match mode.as_deref() {
        Some("folders") => ListMode::Folders,
        _ => ListMode::Files,
    };
    let sort = match sort_key.as_deref() {
        Some("name") => SortKey::Name,
        Some("category") => SortKey::Category,
        Some("modified") => SortKey::Modified,
        _ => SortKey::Size,
    };
    let direction = match sort_dir.as_deref() {
        Some("asc") => SortDir::Asc,
        _ => SortDir::Desc,
    };
    let requested_categories: Vec<Category> = categories
        .unwrap_or_default()
        .iter()
        .filter_map(|value| Category::from_id(value))
        .collect();
    let page = list_items(
        &outcome.tree,
        &ListRequest {
            root: root.unwrap_or(0),
            mode,
            offset: offset.unwrap_or(0),
            limit: limit.unwrap_or(50),
            sort,
            dir: direction,
            filter: ListFilter {
                categories: requested_categories,
                min_size,
                text,
            },
            expand_packages: expand_packages.unwrap_or(false),
        },
    );
    Ok(page)
}

#[tauri::command]
pub fn get_selected_items(
    state: State<'_, AppState>,
    session_id: String,
    ids: Vec<u32>,
) -> Result<Vec<SelectedItem>, String> {
    let session = state.session(&session_id)?;
    let outcome = session
        .outcome()
        .ok_or_else(|| "scan.running".to_string())?;
    if ids.len() > 10_000 {
        return Err("selection.tooLarge".to_string());
    }
    let protection = current_protection(&state);
    let mut seen = HashSet::new();
    let mut items = Vec::new();
    for id in ids {
        if !seen.insert(id) {
            continue;
        }
        if let Some(item) = selected_item(&session, &outcome.tree, id, &protection) {
            items.push(item);
        }
    }
    Ok(items)
}

fn selected_item(
    session: &Session,
    tree: &Tree,
    id: u32,
    protection: &nebyte_platform::Protection,
) -> Option<SelectedItem> {
    let row = item_row(tree, id)?;
    let path = tree.path_of(id);
    let protected = nebyte_platform::is_protected(&path, protection);
    let relative = PathBuf::from(tree.relative_path_of(id).trim_start_matches('/'));
    let is_dir = matches!(
        row.kind,
        nebyte_core::NodeKind::Directory | nebyte_core::NodeKind::Package
    );
    let rule = session
        .cleanup_rules
        .best_match(&path, &relative, is_dir, tree.depth_of(id));
    let risk = rule
        .and_then(|(index, _)| session.cleanup_rules.rules.get(index))
        .map(|rule| rule.risk);
    let mut warning_keys: Vec<String> = Vec::new();
    if let Some(hit) = &protected {
        warning_keys.push("warning.protected".to_string());
        warning_keys.push(hit.reason_key.to_string());
    }
    if let Some(key) = nebyte_core::cleanup::artifact_warning(&path) {
        warning_keys.push(key.to_string());
    }
    if matches!(risk, Some(RiskLevel::High)) {
        warning_keys.push("warning.highRisk".to_string());
    } else if matches!(risk, Some(RiskLevel::Medium)) {
        warning_keys.push("warning.mediumRisk".to_string());
    }
    if row.package_root {
        warning_keys.push("warning.package".to_string());
    }
    if row.hard_link {
        warning_keys.push("warning.hardLink".to_string());
    }
    if row.cloud_placeholder {
        warning_keys.push("warning.cloudPlaceholder".to_string());
    }
    if row.sparse {
        warning_keys.push("warning.sparse".to_string());
    }
    Some(SelectedItem {
        id,
        row,
        protection: protected,
        risk,
        warning_keys,
    })
}

#[tauri::command]
pub fn get_cleanup_review(
    state: State<'_, AppState>,
    session_id: String,
) -> Result<CleanupReview, String> {
    let session = state.session(&session_id)?;
    session
        .cleanup_review()
        .ok_or_else(|| "scan.running".to_string())
}

#[tauri::command]
pub fn get_scan_errors(
    state: State<'_, AppState>,
    session_id: String,
    offset: Option<usize>,
    limit: Option<usize>,
) -> Result<ErrorList, String> {
    let session = state.session(&session_id)?;
    let outcome = session
        .outcome()
        .ok_or_else(|| "scan.running".to_string())?;
    let offset = offset.unwrap_or(0);
    let limit = limit.unwrap_or(200).clamp(1, 1_000);
    let items = outcome
        .errors
        .iter()
        .skip(offset)
        .take(limit)
        .cloned()
        .collect();
    Ok(ErrorList {
        items,
        total: outcome.error_count,
        offset,
        limit,
    })
}

#[tauri::command]
pub fn reveal_item(
    state: State<'_, AppState>,
    session_id: String,
    node_id: u32,
) -> Result<String, String> {
    let session = state.session(&session_id)?;
    let outcome = session
        .outcome()
        .ok_or_else(|| "scan.running".to_string())?;
    let path = outcome.tree.path_of(node_id);
    platform::reveal_in_file_manager(&path).map_err(|err| err.to_string())?;
    state.write_log(OperationLogEntry {
        timestamp_ms: now_ms(),
        action: "reveal".to_string(),
        path: Some(path.to_string_lossy().into_owned()),
        size: None,
        result: "revealed".to_string(),
        error: None,
        session_id: Some(session.id.clone()),
    });
    Ok(path.to_string_lossy().into_owned())
}

#[tauri::command]
pub fn copy_item_path(
    state: State<'_, AppState>,
    session_id: String,
    node_id: u32,
) -> Result<String, String> {
    let session = state.session(&session_id)?;
    let outcome = session
        .outcome()
        .ok_or_else(|| "scan.running".to_string())?;
    let path = outcome.tree.path_of(node_id);
    Ok(path.to_string_lossy().into_owned())
}

#[tauri::command]
pub fn trash_items(
    state: State<'_, AppState>,
    session_id: String,
    ids: Vec<u32>,
    confirmed: bool,
    acknowledge_high_risk: bool,
) -> Result<TrashReport, String> {
    if !confirmed {
        return Err("trash.notConfirmed".to_string());
    }
    if ids.is_empty() {
        return Err("trash.emptySelection".to_string());
    }
    let session = state.session(&session_id)?;
    let outcome = session
        .outcome()
        .ok_or_else(|| "scan.running".to_string())?;
    let tree = &outcome.tree;
    let available = platform::trash_available();
    if !available {
        return Err("trash.unavailable".to_string());
    }
    let protection = current_protection(&state);
    let ordered = dedupe_selection(tree, ids);

    // Never touch a high-risk item unless the confirmation dialog explicitly
    // acknowledged the consequence (SAFE-07).
    let risky = ordered.iter().any(|id| {
        let path = tree.path_of(*id);
        nebyte_platform::is_protected(&path, &protection).is_none()
            && (nebyte_core::cleanup::artifact_warning(&path).is_some()
                || tree
                    .node(*id)
                    .map(|node| node.flags.package_root)
                    .unwrap_or(false)
                || item_risk(&session, tree, *id) == Some(RiskLevel::High))
    });
    if risky && !acknowledge_high_risk {
        return Err("trash.highRiskNotAcknowledged".to_string());
    }

    let mut results = Vec::new();
    let mut moved_count = 0u64;
    let mut failed_count = 0u64;
    let mut skipped_count = 0u64;
    let mut moved_bytes = 0u64;

    for id in ordered {
        let Some(node) = tree.node(id) else {
            continue;
        };
        let path = tree.path_of(id);
        let size = node.allocated_size;
        let warning_keys = selected_item(&session, tree, id, &protection)
            .map(|item| item.warning_keys)
            .unwrap_or_default();

        let check = safety_check(tree, id, &protection);
        if let Safety::Blocked(reason) = check {
            skipped_count += 1;
            results.push(TrashItemOutcome {
                id,
                path: path.to_string_lossy().into_owned(),
                size,
                moved: false,
                error: None,
                reason_key: Some(reason.to_string()),
                warning_keys,
            });
            write_operation(
                &state,
                &session_id,
                &path,
                size,
                "skipped",
                Some(reason.to_string()),
            );
            continue;
        }

        let result = platform::trash_paths(std::slice::from_ref(&path))
            .into_iter()
            .next();
        match result {
            Some(item) if item.moved => {
                moved_count += 1;
                moved_bytes = moved_bytes.saturating_add(size);
                results.push(TrashItemOutcome {
                    id,
                    path: path.to_string_lossy().into_owned(),
                    size,
                    moved: true,
                    error: None,
                    reason_key: None,
                    warning_keys,
                });
                write_operation(&state, &session_id, &path, size, "moved", None);
            }
            Some(item) => {
                failed_count += 1;
                let error = item.error.unwrap_or_else(|| "trash.failed".to_string());
                results.push(TrashItemOutcome {
                    id,
                    path: path.to_string_lossy().into_owned(),
                    size,
                    moved: false,
                    error: Some(error.clone()),
                    reason_key: None,
                    warning_keys,
                });
                write_operation(&state, &session_id, &path, size, "failed", Some(error));
            }
            None => {
                failed_count += 1;
                results.push(TrashItemOutcome {
                    id,
                    path: path.to_string_lossy().into_owned(),
                    size,
                    moved: false,
                    error: Some("trash.failed".to_string()),
                    reason_key: None,
                    warning_keys,
                });
                write_operation(
                    &state,
                    &session_id,
                    &path,
                    size,
                    "failed",
                    Some("trash.failed".to_string()),
                );
            }
        }
    }

    let requires_rescan = moved_count > 0;
    if moved_count > 0 {
        session.mark_stale("filesMoved");
    }

    Ok(TrashReport {
        requested_count: results.len() as u64,
        results,
        moved_count,
        failed_count,
        skipped_count,
        moved_bytes,
        // Moving to the Trash does not free space until it is emptied.
        freed_bytes: 0,
        requires_rescan,
        trash_available: available,
    })
}

fn write_operation(
    state: &AppState,
    session_id: &str,
    path: &Path,
    size: u64,
    result: &str,
    error: Option<String>,
) {
    state.write_log(OperationLogEntry {
        timestamp_ms: now_ms(),
        action: "trash".to_string(),
        path: Some(path.to_string_lossy().into_owned()),
        size: Some(size),
        result: result.to_string(),
        error,
        session_id: Some(session_id.to_string()),
    });
}

fn item_risk(session: &Session, tree: &Tree, id: u32) -> Option<RiskLevel> {
    let path = tree.path_of(id);
    let relative = PathBuf::from(tree.relative_path_of(id).trim_start_matches('/'));
    let is_dir = tree
        .node(id)
        .map(|node| node.is_dir_like())
        .unwrap_or(false);
    session
        .cleanup_rules
        .best_match(&path, &relative, is_dir, tree.depth_of(id))
        .and_then(|(index, _)| session.cleanup_rules.rules.get(index))
        .map(|rule| rule.risk)
}

enum Safety {
    Ok,
    Blocked(&'static str),
}

fn safety_check(tree: &Tree, id: u32, protection: &nebyte_platform::Protection) -> Safety {
    let Some(node) = tree.node(id) else {
        return Safety::Blocked("stale.missing");
    };
    let path = tree.path_of(id);
    if nebyte_platform::is_protected(&path, protection).is_some() {
        return Safety::Blocked("protection.blocked");
    }
    let metadata = match fs::symlink_metadata(&path) {
        Ok(metadata) => metadata,
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => {
            return Safety::Blocked("stale.missing")
        }
        Err(_) => return Safety::Blocked("stale.unreadable"),
    };
    if metadata.file_type().is_symlink() {
        return Safety::Blocked("stale.symlink");
    }
    if metadata.is_dir() != node.is_dir_like() {
        return Safety::Blocked("stale.type");
    }
    if node.identity.is_known() {
        let (device, inode) = identity(&metadata);
        if device != node.identity.device || inode != node.identity.inode {
            return Safety::Blocked("stale.identity");
        }
    }
    if node.kind == nebyte_core::NodeKind::File {
        if !node.flags.hard_link_duplicate {
            if metadata.len() != node.own_logical {
                return Safety::Blocked("stale.changed");
            }
            if let Some(modified) = node.modified {
                if modified_secs(&metadata) != Some(modified) {
                    return Safety::Blocked("stale.changed");
                }
            }
        }
    } else {
        // Re-enumerate the directory: a mount point or protected content must
        // stop the operation (SAFE-03, SAFE-04).
        if platform::system::contains_mount_point(&path) {
            return Safety::Blocked("stale.mountPoint");
        }
        match directory_size(&path, protection, 0) {
            Ok(current) => {
                // Directories change while caches are written, so a small drift
                // is expected. A large change means the user should rescan.
                let original = node.allocated_size;
                let changed = if original == 0 {
                    current > 1_000_000
                } else {
                    current < original / 2
                        || current > original.saturating_mul(2).saturating_add(1_000_000)
                };
                if changed {
                    return Safety::Blocked("stale.changed");
                }
            }
            Err(reason) => return Safety::Blocked(reason),
        }
    }
    Safety::Ok
}

fn directory_size(
    path: &Path,
    protection: &nebyte_platform::Protection,
    depth: u32,
) -> Result<u64, &'static str> {
    if depth > 96 {
        return Err("stale.unreadable");
    }
    let entries = fs::read_dir(path).map_err(|_| "stale.unreadable")?;
    let mut total = 0u64;
    let mut count = 0u64;
    for entry in entries.flatten() {
        let child = entry.path();
        if nebyte_platform::is_protected(&child, protection).is_some() {
            return Err("protection.inside");
        }
        let metadata = fs::symlink_metadata(&child).map_err(|_| "stale.unreadable")?;
        if metadata.file_type().is_symlink() {
            continue;
        }
        total = total.saturating_add(allocated_bytes(&metadata));
        if metadata.is_dir() {
            total = total.saturating_add(directory_size(&child, protection, depth + 1)?);
        }
        count += 1;
        if count > 200_000 {
            return Err("stale.unreadable");
        }
    }
    Ok(total)
}

#[cfg(unix)]
fn allocated_bytes(metadata: &fs::Metadata) -> u64 {
    use std::os::unix::fs::MetadataExt;
    metadata.blocks().saturating_mul(512)
}

#[cfg(not(unix))]
fn allocated_bytes(metadata: &fs::Metadata) -> u64 {
    metadata.len()
}

fn dedupe_selection(tree: &Tree, ids: Vec<u32>) -> Vec<u32> {
    let mut ids = ids;
    ids.sort_unstable();
    ids.dedup();
    let mut kept: Vec<u32> = Vec::new();
    for id in ids {
        if tree.node(id).is_none() {
            continue;
        }
        if kept.iter().any(|ancestor| tree.is_ancestor(*ancestor, id)) {
            continue;
        }
        kept.push(id);
    }
    kept
}

#[cfg(unix)]
fn identity(metadata: &fs::Metadata) -> (u64, u64) {
    use std::os::unix::fs::MetadataExt;
    (metadata.dev(), metadata.ino())
}

#[cfg(not(unix))]
fn identity(_metadata: &fs::Metadata) -> (u64, u64) {
    (0, 0)
}

fn modified_secs(metadata: &fs::Metadata) -> Option<i64> {
    metadata
        .modified()
        .ok()
        .and_then(|time| time.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|duration| duration.as_secs() as i64)
}

#[tauri::command]
pub fn get_settings(state: State<'_, AppState>) -> Settings {
    state.settings()
}

#[tauri::command]
pub fn set_settings(state: State<'_, AppState>, settings: Settings) -> Result<Settings, String> {
    settings.validate()?;
    settings::save(&state.settings_path, &settings)?;
    *lock(&state.settings) = settings.clone();
    state.write_log(OperationLogEntry {
        timestamp_ms: now_ms(),
        action: "settings".to_string(),
        path: None,
        size: None,
        result: "updated".to_string(),
        error: None,
        session_id: None,
    });
    Ok(settings)
}

#[tauri::command]
pub fn read_operation_log(
    state: State<'_, AppState>,
    limit: Option<usize>,
) -> Vec<OperationLogEntry> {
    log::read(&state.log_path, limit.unwrap_or(200))
}

#[tauri::command]
pub fn clear_operation_log(state: State<'_, AppState>) -> Result<(), String> {
    log::clear(&state.log_path)
}

#[tauri::command]
pub fn clear_local_data(state: State<'_, AppState>) -> Result<(), String> {
    let defaults = Settings::default();
    settings::save(&state.settings_path, &defaults)?;
    *lock(&state.settings) = defaults;
    log::clear(&state.log_path)?;
    Ok(())
}

#[tauri::command]
pub fn open_privacy_settings() -> Result<(), String> {
    platform::open_privacy_settings().map_err(|err| err.to_string())
}

/// Diagnostic helper used by the CLI and tests: never called by the UI.
#[tauri::command]
pub fn scan_summary(
    state: State<'_, AppState>,
    session_id: String,
) -> Result<serde_json::Value, String> {
    let session = state.session(&session_id)?;
    let outcome = session
        .outcome()
        .ok_or_else(|| "scan.running".to_string())?;
    Ok(serde_json::json!({
        "status": format!("{:?}", outcome.status),
        "files": outcome.totals.files,
        "directories": outcome.totals.directories,
        "allocated": outcome.totals.allocated,
        "categories": outcome.categories.iter().map(|category| serde_json::json!({
            "category": category.category,
            "allocated": category.allocated,
        })).collect::<Vec<_>>(),
        "errors": outcome.error_count,
        "hardLinkGroups": outcome.hard_link_groups,
    }))
}
