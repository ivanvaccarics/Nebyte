use serde::Serialize;
use std::collections::HashSet;

use crate::cleanup::{CleanupIndex, CleanupRule, CleanupRules};
use crate::model::*;

pub const MAX_CHART_NODES: u32 = 10_000;
pub const SYNTHETIC_ID: u32 = u32::MAX;

#[derive(Clone, Debug)]
pub struct ChartRequest {
    pub root: u32,
    pub depth: u32,
    pub budget: u32,
    pub expand_packages: bool,
}

impl Default for ChartRequest {
    fn default() -> Self {
        Self {
            root: 0,
            depth: 6,
            budget: 4_000,
            expand_packages: false,
        }
    }
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChartNode {
    pub id: u32,
    pub name: String,
    pub path: String,
    pub kind: NodeKind,
    pub category: Category,
    pub allocated: u64,
    pub logical: u64,
    pub file_count: u32,
    pub children: Vec<ChartNode>,
    /// Synthetic group such as "12 smaller items". Not a real node.
    pub synthetic: bool,
    pub omitted_items: u32,
    /// Stable top-level branch used for colors; children inherit it.
    pub branch: u32,
    /// True when this node has children that were not included in the payload.
    pub truncated: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChartResponse {
    pub node: ChartNode,
    pub budget_used: u32,
    pub total_nodes: usize,
}

pub fn chart(tree: &Tree, request: &ChartRequest) -> ChartResponse {
    let root_id = if tree.node(request.root).is_some() {
        request.root
    } else {
        tree.root_id()
    };
    let mut budget = request.budget.clamp(1, MAX_CHART_NODES);
    let mut used = 0u32;
    let node = build_chart_node(tree, root_id, 0, request, &mut budget, &mut used, 0);
    ChartResponse {
        node,
        budget_used: used,
        total_nodes: tree.len(),
    }
}

fn build_chart_node(
    tree: &Tree,
    id: u32,
    depth: u32,
    request: &ChartRequest,
    budget: &mut u32,
    used: &mut u32,
    branch: u32,
) -> ChartNode {
    let node = match tree.node(id) {
        Some(node) => node,
        None => {
            return ChartNode {
                id: SYNTHETIC_ID,
                name: String::new(),
                path: String::new(),
                kind: NodeKind::Other,
                category: Category::Other,
                allocated: 0,
                logical: 0,
                file_count: 0,
                children: Vec::new(),
                synthetic: true,
                omitted_items: 0,
                branch,
                truncated: false,
            }
        }
    };
    *used += 1;
    *budget = budget.saturating_sub(1);

    let mut children: Vec<u32> = node.children.clone();
    children.sort_by(|a, b| {
        let left = tree.node(*a).map(|n| n.allocated_size).unwrap_or(0);
        let right = tree.node(*b).map(|n| n.allocated_size).unwrap_or(0);
        right.cmp(&left).then_with(|| a.cmp(b))
    });

    let descend = depth < request.depth
        && node.is_dir_like()
        && (request.expand_packages || node.kind != NodeKind::Package)
        && !children.is_empty();

    let mut chart_children = Vec::new();
    let mut truncated = false;

    if descend {
        let child_sum: u64 = children
            .iter()
            .filter_map(|child| tree.node(*child))
            .map(|child| child.allocated_size)
            .sum();
        let denominator = child_sum.max(1);
        let mut included_bytes = 0u64;
        let mut included_items = 0u32;
        let mut omitted_items = 0u32;
        let mut omitted_files = 0u32;

        for (position, child_id) in children.iter().enumerate() {
            let child = match tree.node(*child_id) {
                Some(child) => child,
                None => continue,
            };
            // Group tiny slices instead of dropping them (MAP-05).
            let share = child.allocated_size as f64 / denominator as f64;
            if *budget == 0 || (position > 0 && share < 0.0005) {
                omitted_items += 1;
                omitted_files = omitted_files.saturating_add(child.file_count);
                continue;
            }
            let child_branch = if depth == 0 { position as u32 } else { branch };
            chart_children.push(build_chart_node(
                tree,
                *child_id,
                depth + 1,
                request,
                budget,
                used,
                child_branch,
            ));
            included_bytes = included_bytes.saturating_add(child.allocated_size);
            included_items += 1;
        }

        // Unlisted bytes stay visible as an explicit synthetic segment
        // (MAP-04). Directory metadata is a few KiB and is shown as a gap
        // unless it is a meaningful share of the parent.
        let remainder = node.allocated_size.saturating_sub(included_bytes);
        let remainder_threshold = (node.allocated_size / 200).max(1);
        if omitted_items > 0 || remainder > remainder_threshold {
            {
                *used += 1;
                chart_children.push(ChartNode {
                    id: SYNTHETIC_ID,
                    name: String::new(),
                    path: tree.path_of(id).to_string_lossy().into_owned(),
                    kind: NodeKind::Other,
                    category: node.category,
                    allocated: remainder,
                    logical: 0,
                    file_count: omitted_files,
                    children: Vec::new(),
                    synthetic: true,
                    omitted_items,
                    branch: if depth == 0 { included_items } else { branch },
                    truncated: false,
                });
            }
        }
        truncated = omitted_items > 0 || children.len() > included_items as usize;
    }

    ChartNode {
        id,
        name: node.name.to_string_lossy().into_owned(),
        path: tree.path_of(id).to_string_lossy().into_owned(),
        kind: node.kind,
        category: node.category,
        allocated: node.allocated_size,
        logical: node.logical_size,
        file_count: node.file_count,
        children: chart_children,
        synthetic: false,
        omitted_items: 0,
        branch,
        truncated,
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum ListMode {
    Files,
    Folders,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum SortKey {
    Size,
    Name,
    Category,
    Modified,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum SortDir {
    Asc,
    Desc,
}

#[derive(Clone, Debug, Default)]
pub struct ListFilter {
    pub categories: Vec<Category>,
    pub min_size: Option<u64>,
    pub text: Option<String>,
}

#[derive(Clone, Debug)]
pub struct ListRequest {
    pub root: u32,
    pub mode: ListMode,
    pub offset: usize,
    pub limit: usize,
    pub sort: SortKey,
    pub dir: SortDir,
    pub filter: ListFilter,
    pub expand_packages: bool,
}

impl Default for ListRequest {
    fn default() -> Self {
        Self {
            root: 0,
            mode: ListMode::Files,
            offset: 0,
            limit: 50,
            sort: SortKey::Size,
            dir: SortDir::Desc,
            filter: ListFilter::default(),
            expand_packages: false,
        }
    }
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ItemRow {
    pub id: u32,
    pub name: String,
    pub path: String,
    pub kind: NodeKind,
    pub category: Category,
    pub modified: Option<i64>,
    pub allocated: u64,
    pub logical: u64,
    pub file_count: u32,
    pub hard_link: bool,
    pub sparse: bool,
    pub cloud_placeholder: bool,
    pub package_root: bool,
    pub reclaimable: bool,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FacetCount {
    pub category: Category,
    pub count: u64,
    pub bytes: u64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ItemPage {
    pub items: Vec<ItemRow>,
    pub total: u64,
    pub offset: usize,
    pub limit: usize,
    pub matched_bytes: u64,
    pub facets: Vec<FacetCount>,
    pub mode: ListMode,
    pub root: u32,
}

/// Resolves a node id to the row shape used by the tables and dialogs.
pub fn item_row(tree: &Tree, id: u32) -> Option<ItemRow> {
    tree.node(id).map(|node| ItemRow::from_node(tree, id, node))
}

impl ItemRow {
    fn from_node(tree: &Tree, id: u32, node: &Node) -> Self {
        Self {
            id,
            name: node.name.to_string_lossy().into_owned(),
            path: tree.path_of(id).to_string_lossy().into_owned(),
            kind: node.kind,
            category: node.category,
            modified: node.modified,
            allocated: node.allocated_size,
            logical: node.logical_size,
            file_count: node.file_count,
            hard_link: node.flags.hard_link_primary || node.flags.hard_link_duplicate,
            sparse: node.flags.sparse,
            cloud_placeholder: node.flags.cloud_placeholder,
            package_root: node.flags.package_root,
            reclaimable: node.flags.reclaimable,
        }
    }
}

pub fn list_items(tree: &Tree, request: &ListRequest) -> ItemPage {
    let root_id = if tree.node(request.root).is_some() {
        request.root
    } else {
        tree.root_id()
    };
    let categories: HashSet<Category> = request.filter.categories.iter().copied().collect();
    let text = request
        .filter
        .text
        .as_ref()
        .map(|value| value.trim().to_lowercase())
        .filter(|value| !value.is_empty());
    let min_size = request.filter.min_size.unwrap_or(0);

    let mut facets: Vec<FacetCount> = Category::ALL
        .iter()
        .map(|&category| FacetCount {
            category,
            count: 0,
            bytes: 0,
        })
        .collect();
    let mut matched: Vec<u32> = Vec::new();
    let mut matched_bytes = 0u64;
    let mut total = 0u64;

    let consider = |id: u32,
                    node: &Node,
                    facets: &mut Vec<FacetCount>,
                    matched: &mut Vec<u32>,
                    total: &mut u64,
                    matched_bytes: &mut u64| {
        if node.allocated_size < min_size {
            return;
        }
        if let Some(text) = &text {
            let name_matches = node.name.to_string_lossy().to_lowercase().contains(text);
            if !name_matches {
                let path = tree.path_of(id).to_string_lossy().to_lowercase();
                if !path.contains(text) {
                    return;
                }
            }
        }
        let facet_index = Category::ALL
            .iter()
            .position(|category| *category == node.category)
            .unwrap_or(Category::ALL.len() - 1);
        facets[facet_index].count += 1;
        facets[facet_index].bytes = facets[facet_index]
            .bytes
            .saturating_add(node.allocated_size);
        if !categories.is_empty() && !categories.contains(&node.category) {
            return;
        }
        *total += 1;
        *matched_bytes = matched_bytes.saturating_add(node.allocated_size);
        matched.push(id);
    };

    match request.mode {
        ListMode::Folders => {
            if let Some(root) = tree.node(root_id) {
                for child in &root.children {
                    if let Some(node) = tree.node(*child) {
                        if node.is_dir_like() {
                            consider(
                                *child,
                                node,
                                &mut facets,
                                &mut matched,
                                &mut total,
                                &mut matched_bytes,
                            );
                        }
                    }
                }
            }
        }
        ListMode::Files => {
            let mut stack = vec![root_id];
            while let Some(id) = stack.pop() {
                let Some(node) = tree.node(id) else { continue };
                if id != root_id && node.kind == NodeKind::File {
                    consider(
                        id,
                        node,
                        &mut facets,
                        &mut matched,
                        &mut total,
                        &mut matched_bytes,
                    );
                    continue;
                }
                if node.kind == NodeKind::Package && !request.expand_packages {
                    continue;
                }
                stack.extend(node.children.iter().copied());
            }
        }
    }

    // Sort ids, not rows: building an ItemRow allocates a path, and a million
    // files would allocate a million paths even though only one page is shown.
    let descending = request.dir == SortDir::Desc;
    if request.sort == SortKey::Name {
        let mut keyed: Vec<(u32, String)> = matched
            .iter()
            .map(|id| {
                let name = tree
                    .node(*id)
                    .map(|node| node.name.to_string_lossy().to_lowercase())
                    .unwrap_or_default();
                (*id, name)
            })
            .collect();
        keyed.sort_by(|a, b| {
            let ordering = a.1.cmp(&b.1);
            let ordering = if descending {
                ordering.reverse()
            } else {
                ordering
            };
            ordering.then_with(|| a.0.cmp(&b.0))
        });
        matched = keyed.into_iter().map(|(id, _)| id).collect();
    } else {
        matched.sort_by(|a, b| {
            let left = tree.node(*a);
            let right = tree.node(*b);
            let ordering = match request.sort {
                SortKey::Size => {
                    let left = left.map(|node| node.allocated_size).unwrap_or(0);
                    let right = right.map(|node| node.allocated_size).unwrap_or(0);
                    left.cmp(&right)
                }
                SortKey::Category => {
                    let left_category = left.map(|node| node.category).unwrap_or(Category::Other);
                    let right_category = right.map(|node| node.category).unwrap_or(Category::Other);
                    let left_index = left_category.index();
                    let right_index = right_category.index();
                    let left_bytes = left.map(|node| node.allocated_size).unwrap_or(0);
                    let right_bytes = right.map(|node| node.allocated_size).unwrap_or(0);
                    left_index
                        .cmp(&right_index)
                        .then_with(|| right_bytes.cmp(&left_bytes))
                }
                SortKey::Modified => {
                    let left = left.and_then(|node| node.modified).unwrap_or(0);
                    let right = right.and_then(|node| node.modified).unwrap_or(0);
                    left.cmp(&right)
                }
                SortKey::Name => unreachable!(),
            };
            let ordering = if descending {
                ordering.reverse()
            } else {
                ordering
            };
            ordering.then_with(|| a.cmp(b))
        });
    }

    let offset = request.offset.min(matched.len());
    let limit = request.limit.clamp(1, 10_000);
    let items = matched
        .iter()
        .skip(offset)
        .take(limit)
        .filter_map(|id| item_row(tree, *id))
        .collect::<Vec<ItemRow>>();

    ItemPage {
        items,
        total,
        offset,
        limit,
        matched_bytes,
        facets,
        mode: request.mode,
        root: root_id,
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CleanupGroup {
    pub rule: CleanupRule,
    pub bytes: u64,
    pub items: u64,
    pub candidates: Vec<ItemRow>,
    pub candidates_truncated: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CleanupReview {
    pub groups: Vec<CleanupGroup>,
    pub safe_bytes: u64,
    pub safe_items: u64,
    pub potential_bytes: u64,
    pub potential_items: u64,
}

pub fn cleanup_review(tree: &Tree, rules: &CleanupRules, index: &CleanupIndex) -> CleanupReview {
    let mut groups = Vec::new();
    for hit in &index.hits {
        let Some(rule) = rules.rule(&hit.rule_id) else {
            continue;
        };
        let candidates: Vec<ItemRow> = hit
            .candidates
            .iter()
            .filter_map(|id| {
                tree.node(*id)
                    .map(|node| ItemRow::from_node(tree, *id, node))
            })
            .collect();
        groups.push(CleanupGroup {
            rule: rule.clone(),
            bytes: hit.bytes,
            items: hit.items,
            candidates_truncated: hit.candidates.len() < hit.items as usize,
            candidates,
        });
    }
    CleanupReview {
        groups,
        safe_bytes: index.safe_bytes,
        safe_items: index.safe_items,
        potential_bytes: index.potential_bytes,
        potential_items: index.potential_items,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::scanner::{current_platform, home_dir, scan, ScanOptions};
    use std::fs;
    use std::sync::atomic::AtomicBool;
    use std::sync::Arc;
    use tempfile::TempDir;

    fn fixture() -> (TempDir, Tree) {
        let dir = TempDir::new().unwrap();
        fs::create_dir_all(dir.path().join("Movies")).unwrap();
        fs::create_dir_all(dir.path().join("Docs")).unwrap();
        fs::write(dir.path().join("Movies/a.mov"), vec![0u8; 400_000]).unwrap();
        fs::write(dir.path().join("Movies/b.mov"), vec![0u8; 100_000]).unwrap();
        fs::write(dir.path().join("Docs/thesis.pdf"), vec![0u8; 50_000]).unwrap();
        let options = ScanOptions::new(dir.path(), current_platform(), home_dir());
        let outcome = scan(options, Arc::new(AtomicBool::new(false)), |_| {});
        (dir, outcome.tree)
    }

    #[test]
    fn chart_groups_small_items_and_respects_budget() {
        let (_dir, tree) = fixture();
        let response = chart(
            &tree,
            &ChartRequest {
                root: 0,
                depth: 6,
                budget: 3,
                expand_packages: false,
            },
        );
        assert!(response.budget_used <= 3 + 4);
        assert!(!response.node.children.is_empty());
        let sum: u64 = response
            .node
            .children
            .iter()
            .map(|child| child.allocated)
            .sum();
        assert_eq!(
            sum, response.node.allocated,
            "children must fill the parent"
        );
    }

    #[test]
    fn list_files_excludes_directories_and_sorts_by_size() {
        let (_dir, tree) = fixture();
        let page = list_items(
            &tree,
            &ListRequest {
                limit: 50,
                ..ListRequest::default()
            },
        );
        assert_eq!(page.total, 3);
        assert_eq!(page.items[0].name, "a.mov");
        assert!(page.items.iter().all(|item| item.kind == NodeKind::File));
    }

    #[test]
    fn list_folders_returns_direct_children_only() {
        let (_dir, tree) = fixture();
        let page = list_items(
            &tree,
            &ListRequest {
                mode: ListMode::Folders,
                limit: 50,
                ..ListRequest::default()
            },
        );
        assert_eq!(page.total, 2);
        let names: Vec<&str> = page.items.iter().map(|i| i.name.as_str()).collect();
        assert!(names.contains(&"Movies"));
        assert!(names.contains(&"Docs"));
    }

    #[test]
    fn list_filters_by_category_and_text_and_reports_facets() {
        let (_dir, tree) = fixture();
        let page = list_items(
            &tree,
            &ListRequest {
                filter: ListFilter {
                    categories: vec![Category::Documents],
                    ..ListFilter::default()
                },
                limit: 50,
                ..ListRequest::default()
            },
        );
        assert_eq!(page.total, 1);
        assert_eq!(page.items[0].name, "thesis.pdf");
        let video = page
            .facets
            .iter()
            .find(|f| f.category == Category::Video)
            .unwrap();
        assert_eq!(video.count, 2);

        let text_page = list_items(
            &tree,
            &ListRequest {
                filter: ListFilter {
                    text: Some("thesis".into()),
                    ..ListFilter::default()
                },
                limit: 50,
                ..ListRequest::default()
            },
        );
        assert_eq!(text_page.total, 1);
    }

    #[test]
    fn list_paging_reports_totals() {
        let (_dir, tree) = fixture();
        let first = list_items(
            &tree,
            &ListRequest {
                limit: 1,
                ..ListRequest::default()
            },
        );
        let second = list_items(
            &tree,
            &ListRequest {
                limit: 1,
                offset: 1,
                ..ListRequest::default()
            },
        );
        assert_eq!(first.total, 3);
        assert_eq!(first.items.len(), 1);
        assert_ne!(first.items[0].id, second.items[0].id);
    }
}
