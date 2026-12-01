//! Nebyte core: domain model, classification, parallel scanning and queries.
//!
//! The UI never receives the full tree: [`query::chart`] honours a depth limit
//! and a node budget, lists are paged, and file actions resolve node ids inside
//! a scan session.

pub mod classifier;
pub mod cleanup;
pub mod model;
pub mod query;
pub mod scanner;

pub use classifier::{Classification, Classifier};
pub use cleanup::{CleanupIndex, CleanupRule, CleanupRules, RiskLevel, RuleHit};
pub use model::{Category, FileIdentity, Node, NodeFlags, NodeKind, Tree, TreeTotals};
pub use query::{
    chart, cleanup_review, item_row, list_items, ChartNode, ChartRequest, ChartResponse,
    CleanupGroup, CleanupReview, FacetCount, ItemPage, ItemRow, ListFilter, ListMode, ListRequest,
    SortDir, SortKey, SYNTHETIC_ID,
};
pub use scanner::{
    current_platform, home_dir, scan, CategoryProgress, CategoryTotal, ErrorKind, ScanError,
    ScanOptions, ScanOutcome, ScanPhase, ScanProgress, ScanStatus,
};
