//! Nebyte desktop shell. Commands are narrow Rust APIs (ARCH-01): the webview
//! has no generic file system or shell permission, and file actions resolve
//! node ids inside a scan session (ARCH-02).

mod commands;
mod dto;
mod log;
mod settings;
mod state;

pub use state::AppState;

use std::time::Duration;

use tauri::Manager;

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .setup(|app| {
            let state = AppState::new(app.handle());
            app.manage(state);
            spawn_smoke_scan(app.handle().clone());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_app_info,
            commands::list_volumes,
            commands::list_sessions,
            commands::get_session,
            commands::start_scan,
            commands::cancel_scan,
            commands::get_overview,
            commands::get_chart,
            commands::get_items,
            commands::get_selected_items,
            commands::get_cleanup_review,
            commands::get_scan_errors,
            commands::reveal_item,
            commands::copy_item_path,
            commands::trash_items,
            commands::get_settings,
            commands::set_settings,
            commands::read_operation_log,
            commands::clear_operation_log,
            commands::clear_local_data,
            commands::open_privacy_settings,
            commands::scan_summary,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Nebyte");
}

/// Optional end-to-end smoke hook used during development:
/// `NEBYTE_SMOKE_SCAN=<dir> NEBYTE_SMOKE_OUT=<file> Nebyte.app/Contents/MacOS/nebyte-desktop`
/// starts one real scan and writes a JSON report. It never deletes anything.
fn spawn_smoke_scan(app: tauri::AppHandle) {
    let Ok(path) = std::env::var("NEBYTE_SMOKE_SCAN") else {
        return;
    };
    let output =
        std::env::var("NEBYTE_SMOKE_OUT").unwrap_or_else(|_| "/tmp/nebyte-smoke.json".to_string());
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(900));
        let started = commands::start_scan(app.clone(), app.state(), None, Some(path));
        let snapshot = match started {
            Ok(snapshot) => snapshot,
            Err(error) => {
                let _ = std::fs::write(&output, serde_json::json!({ "error": error }).to_string());
                return;
            }
        };
        for _ in 0..2_000 {
            let Ok(session) = app.state::<AppState>().session(&snapshot.id) else {
                break;
            };
            if let Some(outcome) = session.outcome() {
                let overview = state::build_overview(&session).ok();
                let chart = nebyte_core::chart(
                    &outcome.tree,
                    &nebyte_core::ChartRequest {
                        root: 0,
                        depth: 6,
                        budget: 4_000,
                        expand_packages: false,
                    },
                );
                let page = nebyte_core::list_items(
                    &outcome.tree,
                    &nebyte_core::ListRequest {
                        limit: 50,
                        ..Default::default()
                    },
                );
                let report = serde_json::json!({
                    "snapshot": session.snapshot(),
                    "treeNodes": outcome.tree.len(),
                    "totals": {
                        "allocated": outcome.totals.allocated,
                        "logical": outcome.totals.logical,
                        "files": outcome.totals.files,
                        "directories": outcome.totals.directories,
                    },
                    "categories": outcome.categories,
                    "overview": overview,
                    "chart": {
                        "rootAllocated": chart.node.allocated,
                        "budgetUsed": chart.budget_used,
                    },
                    "list": {
                        "total": page.total,
                        "first": page.items.first().map(|item| item.name.clone()),
                    },
                    "errors": outcome.errors.iter().take(5).collect::<Vec<_>>(),
                });
                let _ = std::fs::write(
                    &output,
                    serde_json::to_string_pretty(&report).unwrap_or_default(),
                );
                return;
            }
            std::thread::sleep(Duration::from_millis(100));
        }
        let _ = std::fs::write(
            &output,
            serde_json::json!({ "error": "scan did not finish in time" }).to_string(),
        );
    });
}
