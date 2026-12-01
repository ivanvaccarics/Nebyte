# Implementation notes

This file maps the technical requirements to the code and tests, and records the
manual checks and remaining deviations. Requirement IDs are the stable
references from the requirements document.

## Milestones

| Milestone | Delivered |
| --- | --- |
| M0 | Workspace, CI matrix, design tokens, typed commands, Canvas chart prototypes |
| M1 | Scanner, accounting, classifier, cleanup rules, CLI harness, fixtures and criterion benchmark |
| M2 | App shell, scanning states, Disk Overview, Largest Items |
| M3 | Sunburst and treemap on Canvas, breadcrumbs, side list, legend, keyboard alternative |
| M4 | Trash-only operations, safety re-validation, review view, rules, local log |
| M5 | Settings, Italian/English, light/dark, window sizes, app bundle. Notarization and license CI pending |

## Architecture requirements

| ID | Where |
| --- | --- |
| ARCH-01 | `apps/desktop/src-tauri/capabilities/default.json` allows only `core:default`, `dialog:allow-open` and clipboard write. No fs/shell permission. |
| ARCH-02 | Every file command takes `session_id` + node ids and resolves paths inside the tree (`commands.rs`). No path strings from the UI. |
| ARCH-03 | `nebyte_core::chart` honours depth/budget; `list_items` pages. The tree never serializes as a whole. |
| ARCH-04 | Scanner reports progress every 110 ms; events originate in `scanner::scan`. |
| ARCH-05 | Fonts/icons/fonts bundled, CSP in `tauri.conf.json`, no network code, settings/log local only. |

## Domain and scanning

| ID | Implementation / test |
| --- | --- |
| SCAN-01 | `Node.logical_size`, `allocated_size`, `own_*`; sizes from `stat` blocks. Sparse flag and both sizes shown in the table. |
| SCAN-02 | `symlink_metadata` only; symlinks never traversed. Cycle/duplicate detection with `(dev, ino)`. Test: `special_files_are_handled_without_following_or_double_counting`. |
| SCAN-03 | Hard-link groups keyed by device+inode; the lexicographically smallest path keeps the bytes. Test: `counts_hard_links_once_deterministically`. |
| SCAN-04 | Device check per directory and macOS firmlink handling; mount points skipped and counted. Tested indirectly by fixtures. |
| SCAN-05 | Metadata only; `.icloud` placeholders flagged. |
| SCAN-06 | Errors recorded with path and kind, capped at 2000; UI shows count and samples. Test: `ignores_unreadable_directories_without_panicking`. |
| SCAN-07 | Throttled progress with files, bytes, current folder, elapsed and a labelled estimate; provisional category bars while scanning. |
| SCAN-08 | `AtomicBool` checked per directory and every 256 entries; partial tree kept, status cancelled. Test: `cancellation_keeps_partial_results`. |
| SCAN-09 | Overview computes `gap_bytes = volume.used - scanned`; never rescales categories. |
| SCAN-10 | Space figures labelled as estimates; Trash report shows moved bytes and 0 freed bytes. |
| SCAN-11 | Paths are `OsString`; display names are lossy. Test: `unicode_names_are_preserved` (+ Linux non-UTF-8 variant). |
| SCAN-12 | Directory enumeration, no elevation. `getattrlistbulk` is a documented next optimization. |
| SCAN-13 | Arena `Vec<Node>` with interned `OsString` names, in-memory only. |

Classification lives in `crates/nebyte-core/rules/categories-v1.json`, cleanup
rules in `cleanup-v1.json`. Precedence and per-OS paths are enforced in
`classifier.rs`; category totals are checked by tests and by
`Tree::verify_invariants`.

## UI requirements

| ID | Where |
| --- | --- |
| UI-01 | `NavRail`, shared session/volume state in `store/app.ts` |
| UI-02 | `TopBar` with context chip, last scan, scan/cancel and throttled progress |
| UI-03 | Folder scan button, folder picker and native drag-and-drop overlay |
| OVR-01 | Wrapping volume grid; volumes refresh every 5 s |
| OVR-02 | `UsageBar` widths relative to capacity, categories + unscanned |
| OVR-03 | `CategoryTreemap` uses d3 treemap areas computed from category bytes; click opens Largest filtered by category |
| OVR-04 | `CategoryStrip` shares one scale (share of used) |
| OVR-05 | Cleanup card shows only low-risk rules and opens the review |
| MAP-01 | Sunburst and treemap share the same `ChartResponse` |
| MAP-02 | Breadcrumb, chart, side list and legend share `mapTrail` and chart children |
| MAP-03 | Header shows current root size and volume usage as secondary context |
| MAP-04 | Child angles are relative to parent size; remainder is an explicit gap or synthetic segment |
| MAP-05 | Tiny slices group into “N smaller items”, openable as a list |
| MAP-06 | Packages collapse by default; files are leaves; archives/disks are not entered |
| MAP-07 | Hover shows path, name, size, share of root; side list works with the keyboard |
| MAP-08 | Context menu: reveal, copy path, add to selection, move to Trash |
| MAP-09 | One stable top-level branch palette; legend states the mapping |
| TOP-01 | Files / Folders modes; folders are direct children so no ancestor pairs appear |
| TOP-02 | Impact bars of the first 6 filtered results with sum and share |
| TOP-03 | 50/100/500 rows, server-side sorting |
| TOP-04 | Category, minimum size and text filters; facet counts from the data |
| TOP-05 | Checkboxes, visible “select all”, row actions |
| TOP-06 | Selection keeps hidden rows counted and reports count/size |
| SUP-01 | First launch, permission help, scanning, cancelled, empty, no results, error, disconnected, stale |
| SUP-02 | Cleanup review grouped by rule, risk/recovery/consequences, all unselected |
| SUP-03 | Language, theme, units, exclusions, operation log, clearing local data |

## Safety

All rules are enforced in Rust (`commands::trash_items`, `commands::safety_check`,
`nebyte-platform/protect.rs`):

- Trash only, per item, no permanent fallback.
- Every item is re-stated, identity and type compared, files re-checked for size
  and mtime, folders re-enumerated for mount points and protected content.
  Directory allocated size is compared with a 50 %/2× tolerance because caches
  change while the app is open; a larger drift is treated as a stale selection.
- Protected roots: volume roots, system folders, home root, the app bundle,
  Keychains, Mail, Messages, Safari, Accounts, iCloud/Mobile Documents, Photos
  library, `.ssh`, `.gnupg`.
- High-risk artefacts (Docker.raw, `.pvm`, `.vmdk`, `.qcow2`, `.sparsebundle`,
  `.dmg`, `.ipsw`, packages) require the acknowledgement checkbox.
- The confirmation dialog lists every path before anything moves; the operation
  log records each result, optionally with redacted paths.
- Space freed is always reported as 0 until the Trash is emptied.

## Tests

- `cargo test -p nebyte-core -p nebyte-platform`: 41 tests, fixtures generated in
  temporary directories.
- `cargo clippy --workspace --all-targets -- -D warnings`: clean.
- `cargo bench -p nebyte-core`: 5000-file fixture.
- `npm test`: 15 Vitest tests for formatting, contrast, mock data consistency,
  plural counts and the confirmation flow.
- `npm run typecheck`, `npm run format:check`: TypeScript strict check and
  Prettier formatting, both in CI.
- `npx playwright test`: 8 UI flows against the mocked IPC layer (overview, map
  zoom/treemap, largest filters/confirmation, cleanup group, language/theme,
  first run, permission help, scan/cancel).
- Manual: launch the .app, grant/deny Full Disk Access, scan a folder and a
  volume, reveal an item, move a cache folder to the Trash and restore it from
  the Finder.
- Automated packaged-binary smoke test: `NEBYTE_SMOKE_SCAN=<fixture>
  NEBYTE_SMOKE_OUT=<file> target/release/nebyte-desktop` starts a real scan
  through the Tauri state and writes the resulting overview, chart and page
  counts. It was run on a fixture with a hard link, a symlink loop, a video file
  and a Homebrew cache; categories matched the scanned total and the cleanup
  host correctly ignored the non-home path.

## Deviations and remaining work

1. **IPC type generation.** Types are mirrored by hand in
   `apps/desktop/src/lib/types.ts`. tauri-specta/ts-rs integration was deferred
   because the pinned Tauri/TS toolchain versions differ; the Rust DTOs remain
   the source of truth.
2. **Signing/notarization and updater** are not configured; PLAT-04 secrets are
   not available locally. The bundle is built unsigned and only for the host
   architecture: a universal DMG needs `x86_64-apple-darwin` added and a second
   compile for Apple silicon + Intel.
3. **Dependency license audit** (NFR-03) is not yet a CI job; font/icon licenses
   are bundled and listed.
4. **Windows allocation size and identity** use a 4 KiB approximation and no
   file id via `std`; the NTFS/MFT path is future work. Linux is testable but
   not shipping-verified.
5. **APFS shared containers**: `used` comes from the OS for the volume group, so
   other APFS volumes in the same container are not itemized. The difference is
   reported as unscanned rather than hidden.
6. **`getattrlistbulk`** optimization on macOS (SCAN-12) is benchmarked, not yet
   implemented.
7. **WebDriver automation** of the native window was not automated; Tauri's
   macOS WebDriver support is limited. UI tests run against the mocked IPC layer
   and the packaged-binary smoke hook covers the real Rust path.
8. **Name clearance** for “Nebyte” remains open; the identifier and display name
   are isolated in `tauri.conf.json` / translations so they can be changed.

## Manual verification notes

- Compare scanned totals with `du -sk` on a generated fixture; logical sizes
  match file bytes, allocated sizes match APFS blocks rounded to 4 KiB.
- Scan `/Users/<name>/Library/Developer/Xcode/DerivedData` and check that it
  appears under Development & Build and in the low-risk cleanup group.
- Move a file to the Trash, confirm that the Finder can restore it and that the
  app reports “moved” and “space freed 0”.
- Toggle “Reduce motion” and “Increase contrast” in macOS: charts redraw without
  animations and labels keep readable ink.
- Rescan a folder after moving a file to the Trash: the stale banner appears, and
  the next scan omits the moved file.
