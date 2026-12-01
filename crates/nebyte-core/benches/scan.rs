use criterion::{black_box, criterion_group, criterion_main, Criterion};
use std::fs;
use std::io::Write;
use std::path::PathBuf;
use std::sync::atomic::AtomicBool;
use std::sync::Arc;

use nebyte_core::{current_platform, home_dir, scan, ScanOptions};

fn fixture() -> PathBuf {
    let root = std::env::temp_dir().join(format!("nebyte-bench-{}", std::process::id()));
    let marker = root.join(".ready");
    if marker.exists() {
        return root;
    }
    fs::create_dir_all(&root).unwrap();
    for folder in 0..50 {
        let dir = root.join(format!("folder-{folder}"));
        fs::create_dir_all(&dir).unwrap();
        for file in 0..100 {
            let path = dir.join(format!("file-{file}.bin"));
            let mut handle = fs::File::create(&path).unwrap();
            handle.write_all(&vec![0u8; 1024]).unwrap();
        }
    }
    fs::write(marker, b"ready").unwrap();
    root
}

fn bench_scan(c: &mut Criterion) {
    let root = fixture();
    let mut options = ScanOptions::new(&root, current_platform(), home_dir());
    options.thread_count = 4;

    c.bench_function("scan_5000_files", |bencher| {
        bencher.iter(|| {
            let outcome = scan(options.clone(), Arc::new(AtomicBool::new(false)), |_| {});
            black_box(outcome.totals.allocated);
        })
    });
}

criterion_group!(benches, bench_scan);
criterion_main!(benches);
