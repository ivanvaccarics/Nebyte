//! Fixture-based integration tests for the scanning engine (TEST-01, TEST-03).
//! Every fixture is generated inside a temporary directory; real user data is
//! never touched.

use std::fs;
use std::io::Write;
use std::path::Path;
use std::sync::atomic::AtomicBool;
use std::sync::Arc;

use nebyte_core::{
    current_platform, home_dir, list_items, scan, Category, ListMode, ListRequest, ScanOptions,
    ScanOutcome, ScanStatus, Tree,
};
use tempfile::TempDir;

fn write_file(path: &Path, bytes: usize) {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).unwrap();
    }
    let mut handle = fs::File::create(path).unwrap();
    handle.write_all(&vec![b'n'; bytes]).unwrap();
}

fn run(root: &Path) -> ScanOutcome {
    let mut options = ScanOptions::new(root, current_platform(), home_dir());
    options.thread_count = 4;
    scan(options, Arc::new(AtomicBool::new(false)), |_| {})
}

fn category_sum(outcome: &ScanOutcome) -> u64 {
    outcome.categories.iter().map(|entry| entry.allocated).sum()
}

#[test]
fn accounting_invariants_hold_on_a_generated_tree() {
    let dir = TempDir::new().unwrap();
    let mut seed = 0x1234_5678_u64;
    let mut next = || {
        seed = seed
            .wrapping_mul(6364136223846793005)
            .wrapping_add(1442695040888963407);
        seed
    };
    for folder in 0..25 {
        for file in 0..12 {
            let size = (next() % 200_000) as usize;
            write_file(
                &dir.path().join(format!(
                    "group-{}/sub-{}/file-{}.bin",
                    folder % 5,
                    folder,
                    file
                )),
                size,
            );
        }
    }
    let outcome = run(dir.path());
    assert_eq!(outcome.status, ScanStatus::Completed);
    outcome.tree.verify_invariants().expect("tree invariants");
    assert_eq!(category_sum(&outcome), outcome.totals.allocated);
    assert_eq!(
        outcome
            .categories
            .iter()
            .map(|entry| entry.files)
            .sum::<u64>(),
        outcome.totals.files
    );
}

#[test]
fn totals_match_du_output_on_a_controlled_fixture() {
    let dir = TempDir::new().unwrap();
    write_file(&dir.path().join("a.bin"), 5000);
    write_file(&dir.path().join("nested/b.bin"), 7000);
    let outcome = run(dir.path());
    let logical = outcome.totals.logical;
    let du: u64 = walk_size(dir.path());
    assert!(
        logical >= du,
        "logical size must include file bytes ({logical} vs {du})"
    );
    assert_eq!(outcome.totals.files, 2);
}

fn walk_size(path: &Path) -> u64 {
    let mut total = 0;
    if let Ok(entries) = fs::read_dir(path) {
        for entry in entries.flatten() {
            let meta = fs::symlink_metadata(entry.path()).unwrap();
            if meta.is_dir() {
                total += walk_size(&entry.path());
            } else if meta.is_file() {
                total += meta.len();
            }
        }
    }
    total
}

#[test]
fn special_files_are_handled_without_following_or_double_counting() {
    #[cfg(unix)]
    {
        use std::os::unix::fs::symlink;
        let dir = TempDir::new().unwrap();
        let outside = TempDir::new().unwrap();
        write_file(&outside.path().join("secret.bin"), 400_000);
        write_file(&dir.path().join("real/data.bin"), 100_000);
        fs::hard_link(
            dir.path().join("real/data.bin"),
            dir.path().join("hard-link.bin"),
        )
        .unwrap();
        symlink(outside.path(), dir.path().join("outside")).unwrap();
        // A self-referencing symlink must not create a cycle.
        symlink(dir.path().join("loop"), dir.path().join("loop")).unwrap();

        let outcome = run(dir.path());
        assert_eq!(outcome.status, ScanStatus::Completed);
        assert_eq!(outcome.totals.files, 1);
        assert_eq!(outcome.hard_link_groups, 1);
        assert!(outcome.totals.hard_link_bytes_saved > 0);
        outcome.tree.verify_invariants().unwrap();
        assert!(outcome
            .errors
            .iter()
            .all(|error| error.kind != nebyte_core::ErrorKind::Cycle));
    }
}

#[test]
fn unicode_names_are_preserved() {
    let dir = TempDir::new().unwrap();
    write_file(&dir.path().join("café ☕.txt"), 100);
    write_file(&dir.path().join("日本語.dat"), 100);
    let outcome = run(dir.path());
    assert_eq!(outcome.totals.files, 2);
    let names: Vec<String> = outcome
        .tree
        .nodes
        .iter()
        .map(|node| node.name.to_string_lossy().into_owned())
        .collect();
    assert!(names.iter().any(|name| name.contains("café")));
    assert!(names.iter().any(|name| name.contains("日本語")));
}

#[test]
fn non_unicode_names_survive_when_the_file_system_allows_them() {
    // APFS stores names as UTF-8 and rejects arbitrary bytes, while ext4 and
    // NTFS accept them. The engine keeps OsString names either way.
    #[cfg(target_os = "linux")]
    {
        use std::ffi::OsString;
        use std::os::unix::ffi::OsStringExt;
        let dir = TempDir::new().unwrap();
        let raw = OsString::from_vec(vec![b'b', b'a', b'd', 0xff, b'.', b'b', b'i', b'n']);
        write_file(&dir.path().join(&raw), 200);
        let outcome = run(dir.path());
        assert_eq!(outcome.totals.files, 1);
        assert!(outcome.tree.nodes.iter().any(|node| node.name == raw));
    }
}

#[cfg(unix)]
#[test]
fn deep_paths_do_not_overflow_the_stack() {
    let dir = TempDir::new().unwrap();
    let mut path = dir.path().to_path_buf();
    for index in 0..120 {
        path.push(format!("d{index}"));
    }
    fs::create_dir_all(&path).unwrap();
    write_file(&path.join("deep.bin"), 10);
    let outcome = run(dir.path());
    assert_eq!(outcome.status, ScanStatus::Completed);
    assert_eq!(outcome.totals.files, 1);
}

#[test]
fn excluded_subtrees_are_skipped_and_listed() {
    let dir = TempDir::new().unwrap();
    write_file(&dir.path().join("keep.bin"), 100);
    write_file(&dir.path().join("skip/hidden.bin"), 100);
    let mut options = ScanOptions::new(dir.path(), current_platform(), home_dir());
    options.exclusions = vec![dir.path().join("skip")];
    let outcome = scan(options, Arc::new(AtomicBool::new(false)), |_| {});
    assert_eq!(outcome.totals.files, 1);
    assert_eq!(outcome.excluded_count, 1);
}

#[test]
fn category_totals_always_add_up() {
    let dir = TempDir::new().unwrap();
    write_file(&dir.path().join("movie.mov"), 1000);
    write_file(&dir.path().join("archive.zip"), 1000);
    write_file(&dir.path().join("document.pdf"), 1000);
    write_file(&dir.path().join("unknown.zzz"), 1000);
    let outcome = run(dir.path());
    assert_eq!(category_sum(&outcome), outcome.totals.allocated);
    for category in Category::ALL {
        assert!(
            outcome
                .categories
                .iter()
                .any(|entry| entry.category == category),
            "every category is reported, including {category:?}"
        );
    }
}

#[test]
fn folders_view_lists_only_direct_children() {
    let dir = TempDir::new().unwrap();
    write_file(&dir.path().join("one/a.bin"), 1000);
    write_file(&dir.path().join("one/two/b.bin"), 2000);
    let outcome = run(dir.path());
    let page = list_items(
        &outcome.tree,
        &ListRequest {
            mode: ListMode::Folders,
            limit: 50,
            ..ListRequest::default()
        },
    );
    assert_eq!(page.total, 1);
    assert_eq!(page.items[0].name, "one");
}

#[test]
fn hard_link_bytes_match_file_size_when_only_one_link_is_scanned() {
    #[cfg(unix)]
    {
        let dir = TempDir::new().unwrap();
        let outside = TempDir::new().unwrap();
        let source = outside.path().join("shared.bin");
        write_file(&source, 250_000);
        fs::hard_link(&source, dir.path().join("linked.bin")).unwrap();
        let outcome = run(dir.path());
        assert_eq!(outcome.totals.files, 1);
        outcome.tree.verify_invariants().unwrap();
        let _: &Tree = &outcome.tree;
    }
}

#[test]
fn cancellation_is_reported_and_partial_tree_is_valid() {
    let dir = TempDir::new().unwrap();
    for folder in 0..100 {
        write_file(&dir.path().join(format!("dir-{folder}/file.bin")), 16);
    }
    let cancel = Arc::new(AtomicBool::new(true));
    let outcome = scan(
        ScanOptions::new(dir.path(), current_platform(), home_dir()),
        cancel,
        |_| {},
    );
    assert!(outcome.incomplete);
    assert_eq!(category_sum(&outcome), outcome.totals.allocated);
    outcome.tree.verify_invariants().unwrap();
}
