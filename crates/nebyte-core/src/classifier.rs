use serde::Deserialize;
use std::collections::HashMap;
use std::path::{Component, Path, PathBuf};

use crate::model::Category;

const RULES_JSON: &str = include_str!("../rules/categories-v1.json");

#[derive(Clone, Debug)]
pub struct Classification {
    pub category: Category,
    /// Set when the node is a package directory (`.app`, `.pvm`, ...).
    pub package: Option<Category>,
}

#[derive(Clone, Debug)]
pub struct Classifier {
    pub version: u32,
    os: String,
    path_rules: Vec<PathRule>,
    segment_rules: Vec<(String, Category)>,
    package_rules: Vec<(String, Category)>,
    extensions: HashMap<String, Category>,
}

#[derive(Clone, Debug)]
struct PathRule {
    id: String,
    category: Category,
    patterns: Vec<Pattern>,
}

#[derive(Clone, Debug)]
struct Pattern {
    absolute: PathBuf,
    relative: Option<PathBuf>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RulesFile {
    version: u32,
    path_rules: Vec<PathRuleDef>,
    segment_rules: Vec<SegmentRuleDef>,
    package_rules: Vec<PackageRuleDef>,
    extension_rules: Vec<ExtensionRuleDef>,
}

#[derive(Deserialize)]
struct PathRuleDef {
    id: String,
    os: String,
    prefixes: Vec<String>,
    category: Category,
}

#[derive(Deserialize)]
struct SegmentRuleDef {
    segments: Vec<String>,
    category: Category,
}

#[derive(Deserialize)]
struct PackageRuleDef {
    extensions: Vec<String>,
    category: Category,
}

#[derive(Deserialize)]
struct ExtensionRuleDef {
    category: Category,
    extensions: Vec<String>,
}

impl Classifier {
    pub fn for_platform(platform: &str, home: &Path) -> Self {
        match Self::from_json(RULES_JSON, platform, home) {
            Ok(c) => c,
            Err(err) => {
                debug_assert!(false, "invalid embedded classification rules: {err}");
                Self {
                    version: 0,
                    os: platform.to_string(),
                    path_rules: Vec::new(),
                    segment_rules: Vec::new(),
                    package_rules: Vec::new(),
                    extensions: HashMap::new(),
                }
            }
        }
    }

    pub fn from_json(json: &str, platform: &str, home: &Path) -> Result<Self, String> {
        let file: RulesFile = serde_json::from_str(json).map_err(|e| e.to_string())?;
        let mut path_rules = Vec::new();
        for def in file.path_rules {
            if def.os != platform && def.os != "*" {
                continue;
            }
            let mut patterns = Vec::new();
            for raw in &def.prefixes {
                let Some(absolute) = expand_path(raw, home) else {
                    continue;
                };
                let relative = relative_variant(&absolute, home);
                patterns.push(Pattern { absolute, relative });
            }
            if patterns.is_empty() {
                continue;
            }
            path_rules.push(PathRule {
                id: def.id,
                category: def.category,
                patterns,
            });
        }
        let mut segment_rules = Vec::new();
        for def in file.segment_rules {
            for segment in def.segments {
                segment_rules.push((segment.to_ascii_lowercase(), def.category));
            }
        }
        let mut package_rules = Vec::new();
        for def in file.package_rules {
            for ext in def.extensions {
                package_rules.push((normalize_ext(&ext), def.category));
            }
        }
        let mut extensions = HashMap::new();
        for def in file.extension_rules {
            for ext in def.extensions {
                extensions.insert(normalize_ext(&ext), def.category);
            }
        }
        Ok(Self {
            version: file.version,
            os: platform.to_string(),
            path_rules,
            segment_rules,
            package_rules,
            extensions,
        })
    }

    pub fn platform(&self) -> &str {
        &self.os
    }

    pub fn path_rule_id(&self, root: &Path, absolute: &Path, relative: &Path) -> Option<&str> {
        self.path_rules
            .iter()
            .find(|rule| pattern_matches(rule, root, absolute, relative))
            .map(|rule| rule.id.as_str())
    }

    /// Precedence: specific path rule, package rule, inherited package
    /// category, extension, Other (Technical Requirements, section 4).
    pub fn classify(
        &self,
        root: &Path,
        absolute: &Path,
        relative: &Path,
        is_dir: bool,
        inherited: Option<Category>,
    ) -> Classification {
        let package = if is_dir {
            extension_key(absolute).and_then(|ext| {
                self.package_rules
                    .iter()
                    .find(|(candidate, _)| *candidate == ext)
                    .map(|(_, category)| *category)
            })
        } else {
            None
        };

        for rule in &self.path_rules {
            if pattern_matches(rule, root, absolute, relative) {
                return Classification {
                    category: rule.category,
                    package,
                };
            }
        }

        if let Some(category) = package {
            return Classification { category, package };
        }

        if let Some(category) = inherited {
            return Classification { category, package };
        }

        if is_dir {
            // Segment rules only make sense for directories: a file called
            // "target" is not build output.
            for comp in relative.components() {
                if let Component::Normal(part) = comp {
                    let name = part.to_string_lossy().to_ascii_lowercase();
                    if let Some((_, category)) = self
                        .segment_rules
                        .iter()
                        .find(|(segment, _)| *segment == name)
                    {
                        return Classification {
                            category: *category,
                            package,
                        };
                    }
                }
            }
        }

        let category = extension_key(absolute)
            .and_then(|ext| self.extensions.get(&ext).copied())
            .unwrap_or(Category::Other);

        Classification { category, package }
    }
}

fn pattern_matches(rule: &PathRule, root: &Path, absolute: &Path, relative: &Path) -> bool {
    rule.patterns.iter().any(|pattern| {
        // Relative matching is what makes the same rules work on any volume.
        if pattern
            .relative
            .as_ref()
            .is_some_and(|rel| relative.starts_with(rel))
        {
            return true;
        }
        // Absolute prefixes only apply when they are inside the scan root.
        // Otherwise a scan under /private/tmp would classify every document as
        // system data just because /private is an ancestor of the root.
        let inside_root = root == Path::new("/") || pattern.absolute.starts_with(root);
        inside_root && absolute.starts_with(&pattern.absolute)
    })
}

fn normalize_ext(ext: &str) -> String {
    ext.trim_start_matches('.').to_ascii_lowercase()
}

/// Extension key. Dotfiles such as `.gitignore` yield `gitignore`.
fn extension_key(path: &Path) -> Option<String> {
    let name = path.file_name()?.to_string_lossy();
    let dot = name.rfind('.')?;
    if dot + 1 >= name.len() {
        return None;
    }
    Some(name[dot + 1..].to_ascii_lowercase())
}

fn expand_path(raw: &str, home: &Path) -> Option<PathBuf> {
    let mut value = raw.to_string();
    if value == "~" {
        return Some(home.to_path_buf());
    }
    if let Some(rest) = value.strip_prefix("~/") {
        value = home.join(rest).to_string_lossy().into_owned();
    }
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
            match std::env::var(&after[..end]) {
                Ok(v) => out.push_str(&v),
                Err(_) => {
                    out.push('%');
                    out.push_str(&after[..end]);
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

fn relative_variant(absolute: &Path, home: &Path) -> Option<PathBuf> {
    let stripped = absolute.strip_prefix(home).ok();
    let path = stripped.unwrap_or(absolute);
    let mut out = PathBuf::new();
    for comp in path.components() {
        match comp {
            Component::Prefix(_) | Component::RootDir | Component::CurDir => {}
            Component::Normal(part) => out.push(part),
            Component::ParentDir => return None,
        }
    }
    if out.as_os_str().is_empty() {
        None
    } else {
        Some(out)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn classifier() -> Classifier {
        Classifier::from_json(RULES_JSON, "macos", Path::new("/Users/test")).unwrap()
    }

    fn category(rel: &str, is_dir: bool) -> Category {
        let c = classifier();
        let absolute = Path::new("/Users/test").join(rel.trim_start_matches('/'));
        c.classify(
            Path::new("/Users/test"),
            &absolute,
            Path::new(rel.trim_start_matches('/')),
            is_dir,
            None,
        )
        .category
    }

    #[test]
    fn path_rules_win_over_extensions() {
        // A .mov inside a cache is still a cache by path.
        assert_eq!(
            category("Library/Caches/com.apple.foo/clip.mov", false),
            Category::Caches
        );
        assert_eq!(
            category("Library/Developer/Xcode/DerivedData", true),
            Category::Development
        );
    }

    #[test]
    fn package_rules_apply_to_directories_only() {
        let c = classifier();
        let abs = Path::new("/Users/test/Downloads/Some.app");
        let classified = c.classify(
            Path::new("/Users/test"),
            abs,
            Path::new("Downloads/Some.app"),
            true,
            None,
        );
        assert_eq!(classified.package, Some(Category::Apps));
        assert_eq!(classified.category, Category::Apps);

        let file = c.classify(
            Path::new("/Users/test"),
            abs,
            Path::new("Downloads/Some.app"),
            false,
            None,
        );
        assert_eq!(file.package, None);
    }

    #[test]
    fn inherited_package_category_beats_extension() {
        let c = classifier();
        let abs = Path::new("/Users/test/Download/Game.app/Contents/Resources/clip.mov");
        let classified = c.classify(
            Path::new("/Users/test"),
            abs,
            Path::new("Download/Game.app/Contents/Resources/clip.mov"),
            false,
            Some(Category::Apps),
        );
        assert_eq!(classified.category, Category::Apps);
    }

    #[test]
    fn every_extension_rule_is_reachable() {
        let c = classifier();
        for (ext, expected) in [
            ("mov", Category::Video),
            ("zip", Category::Archives),
            ("pdf", Category::Documents),
            ("log", Category::Caches),
            ("unknown", Category::Other),
        ] {
            let name = format!("/Users/test/file.{ext}");
            let classified = c.classify(
                Path::new("/Users/test"),
                Path::new(&name),
                Path::new(format!("file.{ext}").as_str()),
                false,
                None,
            );
            assert_eq!(classified.category, expected, "extension {ext}");
        }
    }

    #[test]
    fn segment_rules_only_match_directories() {
        assert_eq!(
            category("Projects/app/node_modules", true),
            Category::Development
        );
        assert_eq!(
            category("Projects/app/node_modules", false),
            Category::Other
        );
    }

    #[test]
    fn path_rules_match_relative_path_on_external_volumes() {
        let c = classifier();
        let abs = Path::new("/Volumes/External/System/Library/CoreServices");
        let classified = c.classify(
            Path::new("/Volumes/External"),
            abs,
            Path::new("System/Library/CoreServices"),
            true,
            None,
        );
        assert_eq!(classified.category, Category::System);
    }
}
