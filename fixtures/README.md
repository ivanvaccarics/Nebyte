# Fixtures

Nebyte never runs destructive tests on real user data. Every scanner and safety
fixture is generated at test time inside a temporary directory, so this folder
only documents where those fixtures live:

- `crates/nebyte-core/tests/fixtures.rs` creates sparse files, hard links,
  symlink loops, denied folders, Unicode names, deep paths and a changing tree.
- `crates/nebyte-core/src/scanner.rs` unit tests create small trees for
  accounting, exclusions, cancellation and cleanup-rule coverage.
- `crates/nebyte-core/benches/scan.rs` builds a 5,000-file tree under the system
  temporary directory for the benchmark.

To compare totals with OS tools, generate a tree under `$TMPDIR` and run:

```bash
cargo run -p nebyte-core --bin nebyte-scan -- --path "$TMPDIR/nebyte-sample" --json
du -sk "$TMPDIR/nebyte-sample"   # allocated size, 1 KiB blocks on macOS
```

Logical sizes include every file byte; allocated sizes include APFS block
rounding. The overview reports the difference between OS volume usage and
scanned bytes as “Unscanned / system-reserved”.
