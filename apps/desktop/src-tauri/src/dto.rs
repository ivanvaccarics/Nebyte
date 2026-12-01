use serde::Serialize;

use nebyte_core::{Category, ItemRow, RiskLevel, ScanError, ScanProgress, ScanStatus};
use nebyte_platform::{ProtectionHit, Volume};

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppInfo {
    pub computer_name: String,
    pub platform: String,
    pub full_disk_access: bool,
    pub home_dir: String,
    pub app_version: String,
    pub reveal_label_key: String,
    pub trash_available: bool,
    pub app_path: Option<String>,
    pub volume_count: usize,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionSnapshot {
    pub id: String,
    pub root: String,
    pub root_name: String,
    pub volume: Option<Volume>,
    /// "volume" when the scan root is the mount point, "folder" otherwise.
    pub scope: String,
    pub status: ScanStatus,
    pub progress: ScanProgress,
    pub started_ms: i64,
    pub finished_ms: Option<i64>,
    pub stale: Option<String>,
    pub has_result: bool,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CategoryOverview {
    pub category: Category,
    pub allocated: u64,
    pub logical: u64,
    pub files: u64,
    /// Percent of used space (or of the scanned total for folder scans).
    pub share_of_used: f64,
    pub share_of_capacity: f64,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CleanupRuleSummary {
    pub rule_id: String,
    pub risk: RiskLevel,
    pub bytes: u64,
    pub items: u64,
}

#[derive(Clone, Debug, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CleanupSummary {
    pub safe_bytes: u64,
    pub safe_items: u64,
    pub potential_bytes: u64,
    pub potential_items: u64,
    pub rules: Vec<CleanupRuleSummary>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Overview {
    pub session_id: String,
    pub root: String,
    pub root_name: String,
    pub scope: String,
    pub volume: Option<Volume>,
    pub volume_connected: bool,
    pub status: ScanStatus,
    pub incomplete: bool,
    pub stale: Option<String>,
    pub scanned_allocated: u64,
    pub scanned_logical: u64,
    pub files: u64,
    pub directories: u64,
    pub packages: u64,
    pub hard_link_saved: u64,
    pub excluded: u64,
    pub skipped_other_volumes: u64,
    /// Volume used space minus scanned bytes. Positive means "Unscanned /
    /// system-reserved"; never scaled away (SCAN-09).
    pub gap_bytes: i64,
    pub categories: Vec<CategoryOverview>,
    pub cleanup: CleanupSummary,
    pub error_count: u64,
    pub permission_denied: u64,
    pub error_samples: Vec<ScanError>,
    pub started_ms: i64,
    pub ended_ms: Option<i64>,
    pub elapsed_ms: u64,
    pub limit_reached: bool,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SelectedItem {
    pub id: u32,
    pub row: ItemRow,
    pub protection: Option<ProtectionHit>,
    pub risk: Option<RiskLevel>,
    pub warning_keys: Vec<String>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TrashItemOutcome {
    pub id: u32,
    pub path: String,
    pub size: u64,
    pub moved: bool,
    pub error: Option<String>,
    /// i18n key that explains why the item was skipped before touching the
    /// file system.
    pub reason_key: Option<String>,
    pub warning_keys: Vec<String>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TrashReport {
    pub results: Vec<TrashItemOutcome>,
    pub requested_count: u64,
    pub moved_count: u64,
    pub failed_count: u64,
    pub skipped_count: u64,
    pub moved_bytes: u64,
    /// Moving to the Trash frees no space until it is emptied (SAFE-05).
    pub freed_bytes: u64,
    pub requires_rescan: bool,
    pub trash_available: bool,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanProgressEvent {
    pub session_id: String,
    pub progress: ScanProgress,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanFinishedEvent {
    pub session_id: String,
    pub snapshot: SessionSnapshot,
    pub overview: Option<Overview>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ErrorList {
    pub items: Vec<ScanError>,
    pub total: u64,
    pub offset: usize,
    pub limit: usize,
}
