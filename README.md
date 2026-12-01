# Nebyte

<img src="screenshots/icon.png" width="96" alt="Nebyte icon" align="right">

Nebyte is a desktop app that scans storage volumes, shows what takes up space
in interactive charts, and helps you reclaim it safely by moving items to the
Trash. macOS is the first target; Windows and Linux bundles build from the same
code.

The interface uses **Aurora**, a light-first design system with a dark parity
theme: warm paper surfaces, one deep-teal accent, hairline cards and tabular
numbers. [Design notes and mockups](mockups/aurora).

> The screenshots below come from the mocked IPC layer that runs the UI in a
> browser. The shipping app reads real file metadata through Rust; the fixture
> module is only reached when the webview is not running inside Tauri.

![Disk overview](screenshots/disks.png)

| Interactive map | Safe cleanup review |
| --- | --- |
| ![Map](screenshots/map.png) | ![Cleanup](screenshots/cleanup.png) |

## Download

Prebuilt bundles are produced by [the release workflow](.github/workflows/release.yml)
and attached to a GitHub Release on every `v*` tag:

- **macOS** — universal `.dmg` (Intel and Apple Silicon)
- **Windows** — `.msi` and NSIS `.exe`
- **Linux** — `.deb`, `.rpm` and self-contained `.AppImage`

Builds are unsigned until the Apple and Windows signing secrets are configured,
so macOS asks for a right-click ▸ Open the first time and Windows shows the
SmartScreen prompt.

## Release

`scripts/release.sh` cuts a release end to end: it bumps the version everywhere
(`Cargo.toml`, `tauri.conf.json`, `package.json`, `package-lock.json`), runs the
CI checks, commits, tags and pushes. The tag starts the multi-platform build.

```bash
./scripts/release.sh patch            # 0.1.0 -> 0.1.1
./scripts/release.sh 0.4.0 --dry-run  # show the plan, change nothing
./scripts/release.sh minor --no-push  # commit and tag locally only
```

## Status

| Milestone | State |
| --- | --- |
| M0 foundation | Done: workspace, Tauri 2 + React + TypeScript strict, design tokens, typed Rust commands, CI for three systems |
| M1 engine | Done: portable parallel scanner, size accounting, classification rules, cleanup rules, CLI harness, fixtures, benchmark |
| M2 read-only app | Done: shell, scanning states, Disk Overview, Largest Items |
| M3 visualization | Done: Canvas sunburst and treemap, breadcrumbs, side list, accessibility equivalent, legend |
| M4 cleanup | Done: Trash only, safety re-checks, protected paths, review view, rules and local log |
| M5 release | Mostly done: settings, Italian/English, dark theme, app bundle. Signing, notarization and dependency-license CI are pending |
| M6 design refresh | Done: Aurora palette and tokens, new rail and top bar, rebuilt overview, map, largest, cleanup, settings and first run, new app icon |

## Stack

- **Tauri 2** with a Rust core and a React + TypeScript UI.
- **Rust workspace**: `nebyte-core` (model, scanner, classification, queries),
  `nebyte-platform` (volumes, Trash, reveal, protection), and
  `apps/desktop/src-tauri` (narrow Tauri commands).
- **React 19 + Vite + Tailwind CSS**, Zustand for UI state, TanStack Table and
  Virtual for the paged list, d3-hierarchy/d3-shape for layout, and Canvas 2D
  for rendering.
- **i18next** with Italian and English resources from the first release.
- No database, no network calls, no telemetry. Settings are JSON and the
  operation log is JSON Lines, both local.

## Architecture

```
crates/nebyte-core/        domain model, classifier, rules, scanner, chart/list queries
crates/nebyte-platform/    volumes, Trash, reveal, protection rules, Full Disk Access
apps/desktop/src-tauri/    Tauri commands, session state, settings and log
apps/desktop/src/          React UI (views, components, i18n, mocked IPC)
apps/desktop/e2e/          Playwright tests against the mocked IPC layer
```

The full scan tree never crosses the IPC boundary: charts take a root, a depth
limit and a node budget, lists are paged, and every file action refers to a
session id plus node ids. The webview has no file system or shell permissions.

## Run it on macOS

Prerequisites: macOS 14+, Xcode Command Line Tools, Rust stable, Node 22+.

```bash
cd apps/desktop
npm install
npm run tauri dev     # desktop app
```

Build a bundle:

```bash
cd apps/desktop
npm run tauri build   # .app and .dmg in the workspace target/release/bundle
```

The produced bundle is unsigned. Signing/notarization needs an Apple Developer
identity and is left to CI secrets (PLAT-04).

For an end-to-end smoke test of the packaged binary (real scan, real Rust
commands, no UI interaction) use the development hook:

```bash
NEBYTE_SMOKE_SCAN=/some/fixture NEBYTE_SMOKE_OUT=/tmp/nebyte-smoke.json   target/release/nebyte-desktop
```

It writes a JSON report with the session, totals, categories, overview, chart
budget and page count; it never deletes anything.

### UI in a browser

The UI can run without Tauri against a fixture IPC layer, which is also what the
Playwright tests use:

```bash
cd apps/desktop
npm run dev
# open http://localhost:1420/?mock=1
# states: ?mock=1&mockState=firstRun, ?mock=1&mockFda=0
```

## Design

- **Tokens** live in `apps/desktop/src/index.css` (`:root` for light, `.dark`
  for the parity theme) and feed the Tailwind theme; components never hardcode
  a colour.
- **Mockups** for the current UI, in dark and light, are in `mockups/aurora`
  with the FigCraft build scripts that render them.
- **App icon**: source at `apps/desktop/src-tauri/icons/icon-source.png`,
  designed in FigCraft (`mockups/aurora/icon.py`). Regenerate the platform set
  with `cd apps/desktop && npx tauri icon src-tauri/icons/icon-source.png`.

## Tests

```bash
cargo test -p nebyte-core -p nebyte-platform   # fixtures + invariants + safety helpers
cargo clippy --workspace --all-targets -- -D warnings
cargo bench -p nebyte-core                     # scan benchmark

cd apps/desktop
npm run typecheck                              # TypeScript strict
npm run format:check                           # Prettier
npm test                                       # Vitest
npm run test:e2e                               # Playwright (uses Chrome locally)
```

The engine tests generate every fixture in temporary directories. They cover
sparse files, hard links, symlink loops, denied folders, Unicode and non-Unicode
names, deep paths, cancellation, exclusions, category totals and parent/child
accounting.

The CLI harness makes the core usable without the desktop shell:

```bash
cargo run -p nebyte-core --bin nebyte-scan -- --path ~/Downloads --json
```

## Safety model

- **Trash only.** There is no permanent delete and no empty-Trash action,
  including in later versions.
- **Review first.** The confirmation dialog lists every path, size, count and
  warning. High-risk items require an explicit acknowledgement.
- **Re-check before acting.** The backend re-stats every item, compares file
  identity, type, size and modification time, and re-enumerates folders to look
  for mount points or protected content. Changed items are skipped.
- **Protected paths are enforced in Rust**: volume roots, system folders, the
  home root, Nebyte itself, Keychains, Mail, Messages, Safari, iCloud data and
  other sensitive folders.
- **No fallback.** If the Trash is unavailable, the operation stops and reports
  it. Space freed is reported separately from bytes moved, because moving to the
  Trash frees nothing until it is emptied.
- **Never proposes** personal documents, `Docker.raw`, VM disks, disk images or
  backups. Unused Docker images are guidance only (SAFE-10).

The full requirement-to-code map, manual checks and remaining deviations are in
[IMPLEMENTATION.md](IMPLEMENTATION.md).

## License

MIT. See [LICENSE](LICENSE). Fonts (Plus Jakarta Sans, Instrument Sans, Source
Code Pro) are SIL OFL, Material Symbols is Apache 2.0; license files ship in
`apps/desktop/src/assets/fonts/licenses`.
