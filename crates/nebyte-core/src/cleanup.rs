use serde::{Deserialize, Serialize};
use std::cmp::Reverse;
use std::collections::HashMap;
use std::path::{Path, PathBuf};

/// Risk of losing something the user cannot get back easily.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum RiskLevel {
    #[default]
    Low,
    Medium,
    High,
}

/// How expensive it is to recreate the data.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum RecoveryCost {
    #[default]
    Low,
    Medium,
    High,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CleanupRule {
    pub id: String,
    pub os: String,
    pub risk: RiskLevel,
    pub recovery: RecoveryCost,
    pub min_depth: u32,
    pub max_depth: u32,
    pub requires_process_closed: Option<String>,
    pub name_key: String,
    pub explanation_key: String,
    pub consequence_key: String,
}

#[derive(Clone, Debug)]
struct Pattern {
    absolute: PathBuf,
    len: usize,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct RuleFile {
    version: u32,
    rules: Vec<RuleDef>,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct RuleDef {
    id: String,
    os: String,
    prefixes: Vec<String>,
    risk: RiskLevel,
    recovery: RecoveryCost,
    min_depth: u32,
    max_depth: u32,
    requires_process_closed: Option<String>,
    name_key: String,
    explanation_key: String,
    consequence_key: String,
}

#[derive(Clone, Debug)]
pub struct CleanupRules {
    pub version: u32,
    os: String,
    pub rules: Vec<CleanupRule>,
    patterns: Vec<Vec<Pattern>>,
}

impl CleanupRules {
    pub fn for_platform(platform: &str, home: &Path) -> Self {
        let json = include_str!("../rules/cleanup-v1.json");
        match Self::from_json(json, platform, home) {
            Ok(rules) => rules,
            Err(err) => {
                debug_assert!(false, "invalid embedded cleanup rules: {err}");
                Self {
                    version: 0,
                    os: platform.to_string(),
                    rules: Vec::new(),
                    patterns: Vec::new(),
                }
            }
        }
    }

    pub fn from_json(json: &str, platform: &str, home: &Path) -> Result<Self, String> {
        let file: RuleFile = serde_json::from_str(json).map_err(|e| e.to_string())?;
        let mut rules = Vec::new();
        let mut patterns = Vec::new();
        for def in file.rules {
            if def.os != platform && def.os != "*" {
                continue;
            }
            let mut pats = Vec::new();
            for raw in &def.prefixes {
                let Some(abs) = expand_path(raw, home) else {
                    continue;
                };
                let len = abs.components().count();
                pats.push(Pattern { absolute: abs, len });
            }
            if pats.is_empty() {
                continue;
            }
            rules.push(CleanupRule {
                id: def.id,
                os: def.os,
                risk: def.risk,
                recovery: def.recovery,
                min_depth: def.min_depth,
                max_depth: def.max_depth,
                requires_process_closed: def.requires_process_closed,
                name_key: def.name_key,
                explanation_key: def.explanation_key,
                consequence_key: def.consequence_key,
            });
            patterns.push(pats);
        }
        Ok(Self {
            version: file.version,
            os: platform.to_string(),
            rules,
            patterns,
        })
    }

    pub fn rule(&self, id: &str) -> Option<&CleanupRule> {
        self.rules.iter().find(|r| r.id == id)
    }

    /// Returns the index of the most specific matching rule and the number of
    /// path components it matched (used to attribute a directory to one rule
    /// only, so totals never double count nested rules).
    pub fn best_match(
        &self,
        absolute: &Path,
        _relative: &Path,
        is_dir: bool,
        depth: u32,
    ) -> Option<(usize, usize)> {
        if !is_dir {
            return None;
        }
        let mut best: Option<(usize, usize)> = None;
        for (idx, rule) in self.rules.iter().enumerate() {
            if depth < rule.min_depth || depth > rule.max_depth {
                continue;
            }
            for pattern in &self.patterns[idx] {
                // Cleanup matches absolute paths only: a folder that merely
                // looks like ~/Library/Caches on another volume must never be
                // proposed as a cache.
                if absolute.starts_with(&pattern.absolute) {
                    let score = pattern.len;
                    if best.map_or(true, |(_, best_len)| score > best_len) {
                        best = Some((idx, score));
                    }
                }
            }
        }
        best
    }

    pub fn platform(&self) -> &str {
        &self.os
    }
}

/// Files whose loss can break a VM, container runtime or backup. These are
/// never proposed by the automatic rules and are flagged as high risk when the
/// user selects them explicitly.
pub fn is_protected_artifact(path: &Path, is_dir: bool) -> bool {
    let name = path
        .file_name()
        .map(|n| n.to_string_lossy().to_ascii_lowercase())
        .unwrap_or_default();
    if name == "docker.raw"
        || name == "docker.raw.sock"
        || name == "parallels" && is_dir
        || name == "virtual machines.localized"
    {
        return true;
    }
    let ext = path
        .extension()
        .map(|e| e.to_string_lossy().to_ascii_lowercase())
        .unwrap_or_default();
    matches!(
        ext.as_str(),
        "pvm"
            | "vmwarevm"
            | "vbox"
            | "vmdk"
            | "vdi"
            | "qcow2"
            | "sparsebundle"
            | "sparseimage"
            | "dmg"
            | "ipsw"
    )
}

/// Explains why a specific item is high risk, for the confirmation dialog.
pub fn artifact_warning(path: &Path) -> Option<&'static str> {
    let name = path
        .file_name()
        .map(|n| n.to_string_lossy().to_ascii_lowercase())
        .unwrap_or_default();
    if name == "docker.raw" {
        return Some("warning.dockerDisk");
    }
    let ext = path
        .extension()
        .map(|e| e.to_string_lossy().to_ascii_lowercase())
        .unwrap_or_default();
    match ext.as_str() {
        "pvm" | "vmwarevm" | "vbox" | "vmdk" | "vdi" | "qcow2" => Some("warning.vmDisk"),
        "dmg" | "ipsw" => Some("warning.installerImage"),
        "sparsebundle" | "sparseimage" => Some("warning.diskImage"),
        _ => None,
    }
}

#[derive(Clone, Debug, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct RuleHit {
    pub rule_id: String,
    pub risk: RiskLevel,
    pub recovery: RecoveryCost,
    pub bytes: u64,
    pub items: u64,
    pub candidates: Vec<u32>,
}

#[derive(Clone, Debug, Default)]
pub struct CleanupIndex {
    pub hits: Vec<RuleHit>,
    pub safe_bytes: u64,
    pub safe_items: u64,
    pub potential_bytes: u64,
    pub potential_items: u64,
}

/// Builds per-rule hits from the candidate nodes collected during the scan.
/// Candidates are aggregated sizes, ancestors win over descendants (a nested
/// folder is never counted twice) and protected artifacts are dropped.
pub fn build_index(
    tree: &crate::model::Tree,
    rules: &CleanupRules,
    raw: &HashMap<usize, Vec<u32>>,
) -> CleanupIndex {
    let mut hits = Vec::new();
    for (rule_idx, rule) in rules.rules.iter().enumerate() {
        let Some(ids) = raw.get(&rule_idx) else {
            continue;
        };
        if ids.is_empty() {
            continue;
        }
        // Parents always have a lower id than their children, so sorting by id
        // puts ancestors first. Keep a candidate only if no kept candidate is
        // an ancestor of it.
        let mut ids = ids.clone();
        ids.sort_unstable();
        ids.dedup();
        let mut kept: Vec<u32> = Vec::new();
        for id in ids {
            let path = tree.path_of(id);
            let is_dir = tree.node(id).map(|n| n.is_dir_like()).unwrap_or(false);
            if is_protected_artifact(&path, is_dir) {
                continue;
            }
            if kept.iter().any(|&ancestor| tree.is_ancestor(ancestor, id)) {
                continue;
            }
            kept.push(id);
        }
        let mut bytes = 0u64;
        let mut items = 0u64;
        for &id in &kept {
            if let Some(node) = tree.node(id) {
                bytes += node.allocated_size;
                items += 1;
            }
        }
        if items == 0 {
            continue;
        }
        let capped: Vec<u32> = kept.iter().copied().take(5_000).collect();
        hits.push(RuleHit {
            rule_id: rule.id.clone(),
            risk: rule.risk,
            recovery: rule.recovery,
            bytes,
            items,
            candidates: capped,
        });
    }
    hits.sort_by_key(|hit| Reverse(hit.bytes));
    let mut index = CleanupIndex {
        hits,
        ..CleanupIndex::default()
    };
    for hit in &index.hits {
        index.potential_bytes += hit.bytes;
        index.potential_items += hit.items;
        if hit.risk == RiskLevel::Low {
            index.safe_bytes += hit.bytes;
            index.safe_items += hit.items;
        }
    }
    index
}

fn expand_path(raw: &str, home: &Path) -> Option<PathBuf> {
    let mut value = raw.to_string();
    if value == "~" {
        return Some(home.to_path_buf());
    }
    if let Some(rest) = value.strip_prefix("~/") {
        value = home.join(rest).to_string_lossy().into_owned();
    }
    // Expand %VAR% on Windows and allow environment-relative rules.
    if value.contains('%') {
        let mut out = String::new();
        let mut rest = value.as_str();
        while let Some(start) = rest.find('%') {
            out.push_str(&rest[..start]);
            let after = &rest[start + 1..];
            let Some(end) = after.find('%') else {
                out.push_str(after);
                rest = "";
                break;
            };
            let name = &after[..end];
            match std::env::var(name) {
                Ok(v) => out.push_str(&v),
                Err(_) => {
                    out.push('%');
                    out.push_str(name);
                    out.push('%');
                }
            }
            rest = &after[end + 1..];
        }
        out.push_str(rest);
        value = out;
    }
    let path = PathBuf::from(value);
    // Windows reports POSIX-style paths such as /Users/x as rooted but
    // not absolute; rules must still expand on every platform.
    if path.is_absolute() || path.has_root() {
        Some(path)
    } else {
        None
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::Path;

    fn rules() -> CleanupRules {
        CleanupRules::from_json(
            include_str!("../rules/cleanup-v1.json"),
            "macos",
            Path::new("/Users/test"),
        )
        .unwrap()
    }

    #[test]
    fn picks_the_most_specific_rule() {
        let rules = rules();
        let (idx, _) = rules
            .best_match(
                Path::new("/Users/test/Library/Caches/Homebrew"),
                Path::new("Library/Caches/Homebrew"),
                true,
                3,
            )
            .unwrap();
        assert_eq!(rules.rules[idx].id, "homebrew.cache");

        assert!(rules
            .best_match(
                Path::new("/Users/test/Library/Caches/com.example"),
                Path::new("Library/Caches/com.example"),
                true,
                3,
            )
            .is_none());
    }

    #[test]
    fn never_matches_files() {
        let rules = rules();
        assert!(rules
            .best_match(
                Path::new("/Users/test/.npm/_cacache/index"),
                Path::new(".npm/_cacache/index"),
                false,
                3
            )
            .is_none());
    }

    #[test]
    fn docker_and_vm_images_are_protected() {
        assert!(is_protected_artifact(
            Path::new("/Users/test/Library/Containers/com.docker.docker/Data/vms/0/Docker.raw"),
            false
        ));
        assert!(is_protected_artifact(
            Path::new("/Users/test/Parallels/Win.pvm"),
            true
        ));
        assert!(!is_protected_artifact(
            Path::new("/Users/test/Library/Caches/Homebrew/foo.tar.gz"),
            false
        ));
    }
}
