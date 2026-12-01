//! Small command-line harness around the scanner.
//!
//! Usage:
//!   nebyte-scan --path <dir> [--json] [--threads N] [--exclude <dir>]...
//!
//! It prints human progress on stderr and a JSON summary on stdout. The harness
//! is what makes the core testable without the desktop shell (section 3).

use std::path::PathBuf;
use std::sync::atomic::AtomicBool;
use std::sync::Arc;

use nebyte_core::{
    current_platform, home_dir, scan, ListMode, ListRequest, ScanOptions, ScanPhase,
};

fn main() {
    let mut path: Option<PathBuf> = None;
    let mut threads: Option<usize> = None;
    let mut exclusions: Vec<PathBuf> = Vec::new();
    let mut json = false;
    let mut max_nodes: Option<u64> = None;
    let mut cross_volumes = false;

    let mut args = std::env::args().skip(1);
    while let Some(arg) = args.next() {
        match arg.as_str() {
            "--path" | "-p" => path = args.next().map(PathBuf::from),
            "--threads" | "-t" => {
                threads = args.next().and_then(|value| value.parse::<usize>().ok())
            }
            "--exclude" | "-x" => {
                if let Some(value) = args.next() {
                    exclusions.push(PathBuf::from(value));
                }
            }
            "--max-nodes" => max_nodes = args.next().and_then(|value| value.parse::<u64>().ok()),
            "--cross-volumes" => cross_volumes = true,
            "--json" => json = true,
            "--help" | "-h" => {
                eprintln!(
                    "nebyte-scan --path <dir> [--json] [--threads N] [--exclude <dir>]... [--max-nodes N] [--cross-volumes]"
                );
                return;
            }
            other => {
                eprintln!("unknown argument: {other}");
                std::process::exit(2);
            }
        }
    }

    let Some(path) = path else {
        eprintln!("nebyte-scan: --path is required");
        std::process::exit(2);
    };
    let home = home_dir();
    let mut options = ScanOptions::new(&path, current_platform(), &home);
    if let Some(threads) = threads {
        options.thread_count = threads.max(1);
    }
    options.exclusions = exclusions;
    options.cross_volumes = cross_volumes;
    if let Some(max_nodes) = max_nodes {
        options.max_nodes = max_nodes.max(1);
    }

    let started = std::time::Instant::now();
    let outcome = scan(options, Arc::new(AtomicBool::new(false)), |progress| {
        if json {
            return;
        }
        let estimate = progress
            .estimate_percent
            .map(|value| format!(" ~{value:.1}%"))
            .unwrap_or_default();
        eprint!(
            "\r{} files · {} dirs · {} · {} errors{estimate}   ",
            progress.files,
            progress.directories,
            human_bytes(progress.allocated_bytes),
            progress.errors,
        );
        if matches!(progress.phase, Some(ScanPhase::Finalizing)) {
            eprintln!();
        }
    });

    if !json {
        eprintln!();
    }

    let top = nebyte_core::list_items(
        &outcome.tree,
        &ListRequest {
            mode: ListMode::Files,
            limit: 10,
            ..ListRequest::default()
        },
    );

    let summary = serde_json::json!({
        "root": outcome.tree.root_path.to_string_lossy(),
        "status": format!("{:?}", outcome.status),
        "incomplete": outcome.incomplete,
        "elapsedMs": started.elapsed().as_millis() as u64,
        "totals": {
            "allocated": outcome.totals.allocated,
            "logical": outcome.totals.logical,
            "files": outcome.totals.files,
            "directories": outcome.totals.directories,
            "packages": outcome.totals.packages,
            "hardLinkGroups": outcome.hard_link_groups,
            "hardLinkBytesSaved": outcome.totals.hard_link_bytes_saved,
        },
        "categories": outcome.categories.iter().map(|c| serde_json::json!({
            "category": c.category,
            "allocated": c.allocated,
            "logical": c.logical,
            "files": c.files,
        })).collect::<Vec<_>>(),
        "cleanup": {
            "safeBytes": outcome.cleanup.safe_bytes,
            "safeItems": outcome.cleanup.safe_items,
            "potentialBytes": outcome.cleanup.potential_bytes,
            "potentialItems": outcome.cleanup.potential_items,
            "rules": outcome.cleanup.hits.iter().map(|h| serde_json::json!({
                "rule": h.rule_id,
                "risk": h.risk,
                "bytes": h.bytes,
                "items": h.items,
            })).collect::<Vec<_>>(),
        },
        "errors": {
            "count": outcome.error_count,
            "sample": outcome.errors.iter().take(20).map(|e| serde_json::json!({
                "path": e.path,
                "kind": e.kind,
                "message": e.message,
            })).collect::<Vec<_>>(),
        },
        "topFiles": top.items.iter().map(|item| serde_json::json!({
            "id": item.id,
            "name": item.name,
            "path": item.path,
            "allocated": item.allocated,
            "logical": item.logical,
            "category": item.category,
        })).collect::<Vec<_>>(),
    });

    if json {
        println!(
            "{}",
            serde_json::to_string_pretty(&summary).unwrap_or_default()
        );
    } else {
        println!(
            "{} · {} files · {} dirs · {} ({} GB logical)",
            outcome.tree.root_path.display(),
            outcome.totals.files,
            outcome.totals.directories,
            human_bytes(outcome.totals.allocated),
            outcome.totals.logical as f64 / 1_000_000_000.0,
        );
        for category in &outcome.categories {
            if category.allocated > 0 {
                println!(
                    "  {:<12} {:>12}  {:>8} files",
                    category.category.id(),
                    human_bytes(category.allocated),
                    category.files
                );
            }
        }
        if outcome.error_count > 0 {
            println!(
                "  {} unreadable entries ({} shown)",
                outcome.error_count,
                outcome.errors.len()
            );
        }
        if outcome.cleanup.safe_bytes > 0 {
            println!(
                "  safe cleanup: {} in {} items",
                human_bytes(outcome.cleanup.safe_bytes),
                outcome.cleanup.safe_items
            );
        }
        if !top.items.is_empty() {
            println!("  largest files:");
            for item in &top.items {
                println!(
                    "    {:>12}  {}  {}",
                    human_bytes(item.allocated),
                    item.path,
                    item.category.id()
                );
            }
        }
    }
}

fn human_bytes(bytes: u64) -> String {
    const UNITS: [&str; 6] = ["B", "KiB", "MiB", "GiB", "TiB", "PiB"];
    let mut value = bytes as f64;
    let mut unit = 0;
    while value >= 1024.0 && unit < UNITS.len() - 1 {
        value /= 1024.0;
        unit += 1;
    }
    if unit == 0 {
        format!("{bytes} B")
    } else {
        format!("{value:.2} {}", UNITS[unit])
    }
}
