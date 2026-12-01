/**
 * Mocked IPC used by `npm run dev` in a browser and by Playwright.
 *
 * The real application always talks to Rust. This module exists so the UI can be
 * exercised without a desktop shell; its data is generated from a fixture tree,
 * never hardcoded into the screens.
 */
import type {
  AppInfo,
  Category,
  ChartNode,
  ChartRequestLike,
  CleanupGroup,
  CleanupReview,
  CleanupRule,
  ErrorList,
  ItemPage,
  ItemRow,
  NodeKind,
  OperationLogEntry,
  Overview,
  ScanError,
  ScanFinishedEvent,
  ScanProgress,
  ScanProgressEvent,
  SelectedItem,
  SessionSnapshot,
  Settings,
  TrashItemOutcome,
  TrashReport,
  Volume,
} from "./types";

const SYNTHETIC_ID = 4294967295;
const GB = 1_000_000_000;
const DAY = 86_400;

interface Spec {
  name: string;
  kind?: NodeKind;
  category: Category;
  size?: number;
  children?: Spec[];
  rule?: string;
  modifiedDaysAgo?: number;
}

interface MockNode {
  id: number;
  name: string;
  path: string;
  kind: NodeKind;
  category: Category;
  allocated: number;
  logical: number;
  fileCount: number;
  modified: number | null;
  children: MockNode[];
  parent: MockNode | null;
  packageRoot: boolean;
  rule?: string;
}

const RULES: Record<string, CleanupRule> = {
  "xcode.derived_data": {
    id: "xcode.derived_data",
    os: "macos",
    risk: "low",
    recovery: "low",
    minDepth: 1,
    maxDepth: 64,
    requiresProcessClosed: "Xcode",
    nameKey: "cleanupRule.xcodeDerivedData.name",
    explanationKey: "cleanupRule.xcodeDerivedData.explanation",
    consequenceKey: "cleanupRule.xcodeDerivedData.consequence",
  },
  "xcode.device_support": {
    id: "xcode.device_support",
    os: "macos",
    risk: "low",
    recovery: "medium",
    minDepth: 1,
    maxDepth: 64,
    requiresProcessClosed: null,
    nameKey: "cleanupRule.xcodeDeviceSupport.name",
    explanationKey: "cleanupRule.xcodeDeviceSupport.explanation",
    consequenceKey: "cleanupRule.xcodeDeviceSupport.consequence",
  },
  "homebrew.cache": {
    id: "homebrew.cache",
    os: "macos",
    risk: "low",
    recovery: "low",
    minDepth: 1,
    maxDepth: 64,
    requiresProcessClosed: null,
    nameKey: "cleanupRule.homebrewCache.name",
    explanationKey: "cleanupRule.homebrewCache.explanation",
    consequenceKey: "cleanupRule.homebrewCache.consequence",
  },
  "simulator.devices": {
    id: "simulator.devices",
    os: "macos",
    risk: "high",
    recovery: "high",
    minDepth: 1,
    maxDepth: 64,
    requiresProcessClosed: "Simulator",
    nameKey: "cleanupRule.simulatorDevices.name",
    explanationKey: "cleanupRule.simulatorDevices.explanation",
    consequenceKey: "cleanupRule.simulatorDevices.consequence",
  },
};

const FIXTURE: Spec = {
  name: "demo",
  category: "other",
  children: [
    {
      name: "Movies",
      category: "video",
      children: [
        {
          name: "Editing",
          category: "video",
          children: [
            {
              name: "2026_Documentario",
              category: "video",
              children: [
                {
                  name: "BRAW_A_Cam",
                  category: "video",
                  children: [
                    {
                      name: "Clip_001.braw",
                      kind: "file",
                      category: "video",
                      size: 22.4 * GB,
                      modifiedDaysAgo: 3,
                    },
                    {
                      name: "Clip_002.braw",
                      kind: "file",
                      category: "video",
                      size: 19.8 * GB,
                      modifiedDaysAgo: 3,
                    },
                    {
                      name: "Clip_003.braw",
                      kind: "file",
                      category: "video",
                      size: 16.0 * GB,
                      modifiedDaysAgo: 4,
                    },
                  ],
                },
                {
                  name: "Master_Cut",
                  category: "video",
                  children: [
                    {
                      name: "Progetto_Documentario_4K.mov",
                      kind: "file",
                      category: "video",
                      size: 28.4 * GB,
                      modifiedDaysAgo: 1,
                    },
                    {
                      name: "render_cache.mov",
                      kind: "file",
                      category: "video",
                      size: 9.8 * GB,
                      modifiedDaysAgo: 1,
                    },
                  ],
                },
              ],
            },
            {
              name: "Motion_Templates",
              category: "video",
              children: [
                {
                  name: "LUTs.mov",
                  kind: "file",
                  category: "video",
                  size: 34.4 * GB,
                  modifiedDaysAgo: 20,
                },
                {
                  name: "Overlays.mov",
                  kind: "file",
                  category: "video",
                  size: 20.0 * GB,
                  modifiedDaysAgo: 20,
                },
              ],
            },
          ],
        },
      ],
    },
    {
      name: "Library",
      category: "system",
      children: [
        {
          name: "Containers",
          category: "apps",
          children: [
            {
              name: "com.docker.docker",
              category: "apps",
              children: [
                {
                  name: "Data",
                  category: "apps",
                  children: [
                    {
                      name: "vms",
                      category: "apps",
                      children: [
                        {
                          name: "Docker.raw",
                          kind: "file",
                          category: "apps",
                          size: 52.0 * GB,
                          modifiedDaysAgo: 9,
                        },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        },
        {
          name: "Developer",
          category: "development",
          children: [
            {
              name: "Xcode",
              category: "development",
              children: [
                {
                  name: "DerivedData",
                  category: "development",
                  rule: "xcode.derived_data",
                  children: [
                    {
                      name: "Index.noindex",
                      kind: "file",
                      category: "development",
                      size: 11.2 * GB,
                      modifiedDaysAgo: 2,
                    },
                    {
                      name: "BuildProducts.bin",
                      kind: "file",
                      category: "development",
                      size: 7.2 * GB,
                      modifiedDaysAgo: 2,
                    },
                    {
                      name: "Core_Engine.bin",
                      kind: "file",
                      category: "development",
                      size: 20.2 * GB,
                      modifiedDaysAgo: 5,
                    },
                  ],
                },
                {
                  name: "iOS DeviceSupport",
                  category: "development",
                  rule: "xcode.device_support",
                  children: [
                    {
                      name: "19.2.symbols",
                      kind: "file",
                      category: "development",
                      size: 12.0 * GB,
                      modifiedDaysAgo: 12,
                    },
                    {
                      name: "18.4.symbols",
                      kind: "file",
                      category: "development",
                      size: 6.0 * GB,
                      modifiedDaysAgo: 40,
                    },
                  ],
                },
              ],
            },
            {
              name: "CoreSimulator",
              category: "development",
              children: [
                {
                  name: "Devices",
                  category: "development",
                  rule: "simulator.devices",
                  children: [
                    {
                      name: "iPhone 17 Pro",
                      kind: "file",
                      category: "development",
                      size: 8.4 * GB,
                      modifiedDaysAgo: 6,
                    },
                    {
                      name: "iPad Air",
                      kind: "file",
                      category: "development",
                      size: 3.6 * GB,
                      modifiedDaysAgo: 30,
                    },
                  ],
                },
              ],
            },
          ],
        },
        {
          name: "Caches",
          category: "caches",
          children: [
            {
              name: "Homebrew",
              category: "caches",
              rule: "homebrew.cache",
              children: [
                {
                  name: "downloads",
                  kind: "file",
                  category: "caches",
                  size: 11.2 * GB,
                  modifiedDaysAgo: 8,
                },
                {
                  name: "bottles",
                  kind: "file",
                  category: "caches",
                  size: 8.2 * GB,
                  modifiedDaysAgo: 15,
                },
              ],
            },
            {
              name: "pip",
              category: "caches",
              children: [
                {
                  name: "wheels",
                  kind: "file",
                  category: "caches",
                  size: 7.8 * GB,
                  modifiedDaysAgo: 21,
                },
              ],
            },
          ],
        },
      ],
    },
    {
      name: "Documents",
      category: "documents",
      children: [
        {
          name: "thesis.pdf",
          kind: "file",
          category: "documents",
          size: 50_000_000,
          modifiedDaysAgo: 90,
        },
        {
          name: "notes.md",
          kind: "file",
          category: "documents",
          size: 2_000_000,
          modifiedDaysAgo: 4,
        },
      ],
    },
    {
      name: "Desktop",
      category: "documents",
      children: [
        {
          name: "Budget_2026.xlsx",
          kind: "file",
          category: "documents",
          size: 1.2 * GB,
          modifiedDaysAgo: 7,
        },
      ],
    },
    {
      name: "Downloads",
      category: "other",
      children: [
        {
          name: "Dataset_v3.tar.gz",
          kind: "file",
          category: "archives",
          size: 22.5 * GB,
          modifiedDaysAgo: 33,
        },
        {
          name: "Adobe_CC.dmg",
          kind: "file",
          category: "archives",
          size: 14.0 * GB,
          modifiedDaysAgo: 60,
        },
      ],
    },
    {
      name: "Parallels",
      category: "apps",
      children: [
        {
          name: "Windows_11_ARM.pvm",
          category: "apps",
          kind: "package",
          children: [
            {
              name: "disk0.hdd",
              kind: "file",
              category: "apps",
              size: 28.5 * GB,
              modifiedDaysAgo: 14,
            },
            {
              name: "nvram",
              kind: "file",
              category: "apps",
              size: 5.6 * GB,
              modifiedDaysAgo: 14,
            },
          ],
        },
      ],
    },
  ],
};

const ROOT_PATH = "/Users/demo";
const HOME = "/Users/demo";

const VOLUMES: Volume[] = [
  {
    id: "vol-boot",
    name: "Macintosh HD",
    mountPoint: "/",
    fileSystem: "apfs",
    kind: "internal",
    totalBytes: 1000 * GB,
    availableBytes: 257.2 * GB,
    usedBytes: 742.8 * GB,
    isRemovable: false,
    isReadOnly: false,
    isNetwork: false,
    isBoot: true,
  },
  {
    id: "vol-archive",
    name: "SSD Archivio Pro",
    mountPoint: "/Volumes/SSD Archivio Pro",
    fileSystem: "exfat",
    kind: "external",
    totalBytes: 2000 * GB,
    availableBytes: 580 * GB,
    usedBytes: 1420 * GB,
    isRemovable: true,
    isReadOnly: false,
    isNetwork: false,
    isBoot: false,
  },
  {
    id: "vol-nas",
    name: "Backup NAS",
    mountPoint: "/Volumes/Backup NAS",
    fileSystem: "smbfs",
    kind: "network",
    totalBytes: 4000 * GB,
    availableBytes: 1500 * GB,
    usedBytes: 2500 * GB,
    isRemovable: false,
    isReadOnly: false,
    isNetwork: true,
    isBoot: false,
  },
];

function nowSeconds(): number {
  return Math.floor(Date.now() / 1000);
}

function buildTree(): MockNode {
  let nextId = 0;

  const walk = (
    spec: Spec,
    parent: MockNode | null,
    path: string,
  ): MockNode => {
    const node: MockNode = {
      id: nextId++,
      name: spec.name,
      path,
      kind: spec.kind ?? (spec.children ? "directory" : "file"),
      category: spec.category,
      allocated: 0,
      logical: 0,
      fileCount: 0,
      modified:
        spec.modifiedDaysAgo === undefined
          ? null
          : nowSeconds() - spec.modifiedDaysAgo * DAY,
      children: [],
      parent,
      packageRoot: spec.kind === "package",
      rule: spec.rule,
    };
    if (spec.children) {
      for (const child of spec.children) {
        node.children.push(
          walk(child, node, `${path === "/" ? "" : path}/${child.name}`),
        );
      }
    }
    if (node.children.length === 0) {
      node.allocated = spec.size ?? 0;
      node.logical = Math.round(node.allocated * 1.02);
      node.fileCount = 1;
    } else {
      node.allocated = node.children.reduce(
        (sum, child) => sum + child.allocated,
        0,
      );
      node.logical = node.children.reduce(
        (sum, child) => sum + child.logical,
        0,
      );
      node.fileCount = node.children.reduce(
        (sum, child) => sum + child.fileCount,
        0,
      );
    }
    return node;
  };

  return walk(FIXTURE, null, `${ROOT_PATH}/${FIXTURE.name}`);
}

interface MockState {
  tree: MockNode;
  session: SessionSnapshot | null;
  sessions: SessionSnapshot[];
  settings: Settings;
  log: OperationLogEntry[];
  scanTimers: number[];
  listeners: Map<string, Set<(payload: unknown) => void>>;
  fda: boolean;
}

function buildRoot(): MockNode {
  const tree = buildTree();
  // The fixture root represents the user folder; the scan root is the volume
  // home folder path, which keeps breadcrumbs realistic.
  tree.path = "/Users/demo";
  const fixPaths = (node: MockNode) => {
    for (const child of node.children) {
      child.path = `${node.path === "/" ? "" : node.path}/${child.name}`;
      fixPaths(child);
    }
  };
  fixPaths(tree);
  return tree;
}

const query =
  typeof location !== "undefined" ? new URLSearchParams(location.search) : null;
const firstRun = query?.get("mockState") === "firstRun";
const fda = query?.get("mockFda") !== "0";

const state: MockState = {
  tree: buildRoot(),
  session: null,
  sessions: [],
  settings: {
    language: "system",
    theme: "system",
    units: "auto",
    exclusions: [],
    redactPaths: false,
  },
  log: [],
  scanTimers: [],
  listeners: new Map(),
  fda,
};

function emit(event: string, payload: unknown): void {
  for (const handler of state.listeners.get(event) ?? []) {
    handler(payload);
  }
}

export async function mockListen<T>(
  event: string,
  handler: (payload: T) => void,
): Promise<() => void> {
  const set = state.listeners.get(event) ?? new Set();
  set.add(handler as (payload: unknown) => void);
  state.listeners.set(event, set);
  return async () => {
    set.delete(handler as (payload: unknown) => void);
  };
}

function categoryTotals(tree: MockNode): {
  category: Category;
  allocated: number;
  logical: number;
  files: number;
}[] {
  const map = new Map<
    Category,
    { allocated: number; logical: number; files: number }
  >();
  // Only leaves contribute bytes: a directory and its children would
  // otherwise be counted twice.
  const walk = (node: MockNode) => {
    if (node.children.length === 0) {
      const current = map.get(node.category) ?? {
        allocated: 0,
        logical: 0,
        files: 0,
      };
      current.allocated += node.allocated;
      current.logical += node.logical;
      current.files += 1;
      map.set(node.category, current);
      return;
    }
    node.children.forEach(walk);
  };
  walk(tree);
  const categories: Category[] = [
    "video",
    "apps",
    "development",
    "system",
    "archives",
    "documents",
    "caches",
    "other",
  ];
  return categories.map((category) => ({
    category,
    allocated: map.get(category)?.allocated ?? 0,
    logical: map.get(category)?.logical ?? 0,
    files: map.get(category)?.files ?? 0,
  }));
}

function progressFor(tree: MockNode, ratio = 1): ScanProgress {
  const categories = categoryTotals(tree);
  return {
    categories: categories.map((entry) => ({
      category: entry.category,
      allocated: Math.round(entry.allocated * ratio),
      files: Math.round(entry.files * ratio),
    })),
    files: Math.round(tree.fileCount * ratio),
    directories: Math.max(1, Math.round(18 * ratio)),
    packages: 1,
    logicalBytes: Math.round(tree.logical * ratio),
    allocatedBytes: Math.round(tree.allocated * ratio),
    errors: 0,
    excluded: 0,
    skippedOtherVolumes: 2,
    currentPath: tree.path,
    elapsedMs: Math.round(1400 * ratio),
    estimatePercent: ratio * 100,
    phase: ratio >= 1 ? "completed" : "scanning",
  };
}

function snapshot(
  tree: MockNode,
  status: SessionSnapshot["status"],
): SessionSnapshot {
  return {
    id: "mock-1",
    root: ROOT_PATH,
    rootName: "Macintosh HD",
    volume: VOLUMES[0],
    scope: "folder",
    status,
    progress: progressFor(tree, status === "running" ? 0.4 : 1),
    startedMs: Date.now() - 12 * 60_000,
    finishedMs: status === "running" ? null : Date.now() - 11 * 60_000,
    stale: null,
    hasResult: status !== "running",
  };
}

if (!firstRun) {
  state.session = snapshot(state.tree, "completed");
  state.sessions = [state.session];
}

function walkNodes(tree: MockNode, visit: (node: MockNode) => void): void {
  visit(tree);
  tree.children.forEach((child) => walkNodes(child, visit));
}

function findNode(tree: MockNode, id: number): MockNode | null {
  if (tree.id === id) return tree;
  for (const child of tree.children) {
    const found = findNode(child, id);
    if (found) return found;
  }
  return null;
}

function itemRow(node: MockNode): ItemRow {
  return {
    id: node.id,
    name: node.name,
    path: node.path,
    kind: node.kind,
    category: node.category,
    modified: node.modified,
    allocated: node.allocated,
    logical: node.logical,
    fileCount: node.fileCount,
    hardLink: false,
    sparse: node.name.endsWith(".raw"),
    cloudPlaceholder: false,
    packageRoot: node.packageRoot,
    reclaimable: Boolean(node.rule && RULES[node.rule]?.risk === "low"),
  };
}

function overviewFor(tree: MockNode, session: SessionSnapshot): Overview {
  const volume = VOLUMES[0];
  const categories = categoryTotals(tree);
  const used = session.scope === "volume" ? volume.usedBytes : tree.allocated;
  const cleanupGroups = cleanupGroupsFor(tree);
  const safeBytes = cleanupGroups
    .filter((group) => group.rule.risk === "low")
    .reduce((sum, group) => sum + group.bytes, 0);
  const safeItems = cleanupGroups
    .filter((group) => group.rule.risk === "low")
    .reduce((sum, group) => sum + group.items, 0);
  const potentialBytes = cleanupGroups.reduce(
    (sum, group) => sum + group.bytes,
    0,
  );
  const potentialItems = cleanupGroups.reduce(
    (sum, group) => sum + group.items,
    0,
  );
  const errorSamples: ScanError[] = state.fda
    ? []
    : [
        {
          path: "/Users/demo/Library/Mail",
          kind: "permissionDenied",
          message: "Operation not permitted",
        },
        {
          path: "/Users/demo/Library/Messages",
          kind: "permissionDenied",
          message: "Operation not permitted",
        },
      ];
  return {
    sessionId: session.id,
    root: ROOT_PATH,
    rootName: "Macintosh HD",
    scope: "folder",
    volume,
    volumeConnected: true,
    status: session.status,
    incomplete: false,
    stale: session.stale,
    scannedAllocated: tree.allocated,
    scannedLogical: tree.logical,
    files: tree.fileCount,
    directories: 18,
    packages: 1,
    hardLinkSaved: 0,
    excluded: 0,
    skippedOtherVolumes: 2,
    gapBytes:
      session.scope === "volume" ? volume.usedBytes - tree.allocated : 0,
    categories: categories.map((entry) => ({
      ...entry,
      shareOfUsed: used ? (entry.allocated / used) * 100 : 0,
      shareOfCapacity: (entry.allocated / volume.totalBytes) * 100,
    })),
    cleanup: {
      safeBytes,
      safeItems,
      potentialBytes,
      potentialItems,
      rules: cleanupGroups.map((group) => ({
        ruleId: group.rule.id,
        risk: group.rule.risk,
        bytes: group.bytes,
        items: group.items,
      })),
    },
    errorCount: errorSamples.length,
    permissionDenied: errorSamples.length,
    errorSamples,
    startedMs: session.startedMs,
    endedMs: session.finishedMs,
    elapsedMs: 1400,
    limitReached: false,
  };
}

function cleanupGroupsFor(tree: MockNode): CleanupGroup[] {
  const groups: CleanupGroup[] = [];
  for (const [ruleId, rule] of Object.entries(RULES)) {
    const candidates: MockNode[] = [];
    walkNodes(tree, (node) => {
      if (node.rule === ruleId) candidates.push(node);
    });
    if (candidates.length === 0) continue;
    groups.push({
      rule,
      bytes: candidates.reduce((sum, node) => sum + node.allocated, 0),
      items: candidates.length,
      candidates: candidates.map(itemRow),
      candidatesTruncated: false,
    });
  }
  return groups.sort((a, b) => b.bytes - a.bytes);
}

function chartFor(
  tree: MockNode,
  request: ChartRequestLike,
): { node: ChartNode; budgetUsed: number; totalNodes: number } {
  const budget = {
    left: Math.max(1, Math.min(request.budget ?? 4000, 10_000)),
  };
  let used = 0;
  const root = findNode(tree, request.root ?? tree.id) ?? tree;

  const build = (node: MockNode, depth: number, branch: number): ChartNode => {
    used += 1;
    budget.left -= 1;
    const children = [...node.children].sort(
      (a, b) => b.allocated - a.allocated,
    );
    const expandPackages = request.expandPackages ?? false;
    const descend =
      depth < (request.depth ?? 6) &&
      children.length > 0 &&
      (expandPackages || node.kind !== "package");

    const chartChildren: ChartNode[] = [];
    let includedBytes = 0;
    let includedItems = 0;
    let omittedItems = 0;
    let omittedFiles = 0;

    if (descend) {
      children.forEach((child, position) => {
        const share = child.allocated / Math.max(1, node.allocated);
        if (budget.left <= 0 || (position > 0 && share < 0.0005)) {
          omittedItems += 1;
          omittedFiles += child.fileCount;
          return;
        }
        chartChildren.push(
          build(child, depth + 1, depth === 0 ? position : branch),
        );
        includedBytes += child.allocated;
        includedItems += 1;
      });
      const remainder = node.allocated - includedBytes;
      if (
        omittedItems > 0 ||
        remainder > Math.max(1, Math.floor(node.allocated / 200))
      ) {
        chartChildren.push({
          id: SYNTHETIC_ID,
          name: "",
          path: node.path,
          kind: "other",
          category: node.category,
          allocated: remainder,
          logical: 0,
          fileCount: omittedFiles,
          children: [],
          synthetic: true,
          omittedItems,
          branch: depth === 0 ? includedItems : branch,
          truncated: false,
        });
      }
    }

    return {
      id: node.id,
      name: node.name,
      path: node.path,
      kind: node.kind,
      category: node.category,
      allocated: node.allocated,
      logical: node.logical,
      fileCount: node.fileCount,
      children: chartChildren,
      synthetic: false,
      omittedItems: 0,
      branch,
      truncated: omittedItems > 0,
    };
  };

  return {
    node: build(root, 0, 0),
    budgetUsed: used,
    totalNodes: countNodes(tree),
  };
}

function countNodes(tree: MockNode): number {
  return 1 + tree.children.reduce((sum, child) => sum + countNodes(child), 0);
}

function itemsFor(
  tree: MockNode,
  args: {
    mode?: string;
    root?: number;
    offset?: number;
    limit?: number;
    sortKey?: string;
    sortDir?: string;
    categories?: string[];
    minSize?: number;
    text?: string;
    expandPackages?: boolean;
  },
): ItemPage {
  const mode = args.mode === "folders" ? "folders" : "files";
  const root = findNode(tree, args.root ?? tree.id) ?? tree;
  const rows: ItemRow[] = [];
  const facets = new Map<Category, { count: number; bytes: number }>();
  const categories = new Set(args.categories ?? []);
  const minSize = args.minSize ?? 0;
  const text = (args.text ?? "").trim().toLowerCase();
  let matchedBytes = 0;
  let total = 0;

  const consider = (node: MockNode) => {
    if (node.allocated < minSize) return;
    if (
      text &&
      !node.name.toLowerCase().includes(text) &&
      !node.path.toLowerCase().includes(text)
    ) {
      return;
    }
    const facet = facets.get(node.category) ?? { count: 0, bytes: 0 };
    facet.count += 1;
    facet.bytes += node.allocated;
    facets.set(node.category, facet);
    if (categories.size > 0 && !categories.has(node.category)) return;
    total += 1;
    matchedBytes += node.allocated;
    rows.push(itemRow(node));
  };

  if (mode === "folders") {
    root.children.forEach((child) => {
      if (child.kind === "directory" || child.kind === "package")
        consider(child);
    });
  } else {
    const visit = (node: MockNode) => {
      if (node !== root && node.kind === "file") {
        consider(node);
        return;
      }
      if (node.kind === "package" && node !== root && !args.expandPackages)
        return;
      node.children.forEach(visit);
    };
    visit(root);
  }

  rows.sort((a, b) => {
    let comparison = 0;
    if (args.sortKey === "name") comparison = a.name.localeCompare(b.name);
    else if (args.sortKey === "category")
      comparison =
        a.category.localeCompare(b.category) || b.allocated - a.allocated;
    else if (args.sortKey === "modified")
      comparison = (a.modified ?? 0) - (b.modified ?? 0);
    else comparison = a.allocated - b.allocated;
    return (args.sortDir === "asc" ? comparison : -comparison) || a.id - b.id;
  });

  const offset = args.offset ?? 0;
  const limit = Math.min(args.limit ?? 50, 10_000);
  const allCategories: Category[] = [
    "video",
    "apps",
    "development",
    "system",
    "archives",
    "documents",
    "caches",
    "other",
  ];
  return {
    items: rows.slice(offset, offset + limit),
    total,
    offset,
    limit,
    matchedBytes,
    facets: allCategories.map((category) => ({
      category,
      count: facets.get(category)?.count ?? 0,
      bytes: facets.get(category)?.bytes ?? 0,
    })),
    mode,
    root: root.id,
  };
}

function selectedItemsFor(tree: MockNode, ids: number[]): SelectedItem[] {
  const items: SelectedItem[] = [];
  const seen = new Set<number>();
  for (const id of ids) {
    if (seen.has(id)) continue;
    seen.add(id);
    const node = findNode(tree, id);
    if (!node) continue;
    const warningKeys: string[] = [];
    if (/docker\.raw$/i.test(node.name)) warningKeys.push("warning.dockerDisk");
    if (/\.pvm$/i.test(node.name)) warningKeys.push("warning.vmDisk");
    if (/\.dmg$/i.test(node.name)) warningKeys.push("warning.installerImage");
    if (node.packageRoot) warningKeys.push("warning.package");
    if (node.rule && RULES[node.rule].risk === "high")
      warningKeys.push("warning.highRisk");
    if (node.rule && RULES[node.rule].risk === "medium")
      warningKeys.push("warning.mediumRisk");
    items.push({
      id,
      row: itemRow(node),
      protection: null,
      risk: node.rule ? RULES[node.rule].risk : null,
      warningKeys,
    });
  }
  return items;
}

function removeNode(tree: MockNode, id: number): boolean {
  const index = tree.children.findIndex((child) => child.id === id);
  if (index >= 0) {
    tree.children.splice(index, 1);
    const recompute = (node: MockNode) => {
      if (node.children.length === 0) return;
      node.allocated = node.children.reduce(
        (sum, child) => sum + child.allocated,
        0,
      );
      node.logical = node.children.reduce(
        (sum, child) => sum + child.logical,
        0,
      );
      node.fileCount = node.children.reduce(
        (sum, child) => sum + child.fileCount,
        0,
      );
      node.children.forEach(recompute);
    };
    recompute(tree);
    return true;
  }
  return tree.children.some((child) => removeNode(child, id));
}

function logEntry(entry: OperationLogEntry): void {
  state.log.unshift(entry);
}

function appInfo(): AppInfo {
  return {
    computerName: "MacBook Pro",
    platform: "macos",
    fullDiskAccess: state.fda,
    homeDir: HOME,
    appVersion: "0.1.0",
    revealLabelKey: "action.revealFinder",
    trashAvailable: true,
    appPath: null,
    volumeCount: VOLUMES.length,
  };
}

function finishScan(tree: MockNode): void {
  const session = snapshot(tree, "completed");
  state.session = session;
  state.sessions = [
    session,
    ...state.sessions.filter((entry) => entry.id !== session.id),
  ];
  const overview = overviewFor(tree, session);
  emit("scan-finished", {
    sessionId: session.id,
    snapshot: session,
    overview,
  } satisfies ScanFinishedEvent);
}

function startMockScan(_args: {
  volumeId?: string;
  path?: string;
}): SessionSnapshot {
  state.scanTimers.forEach((timer) => window.clearTimeout(timer));
  state.scanTimers = [];
  const session = snapshot(state.tree, "running");
  state.session = session;
  state.sessions = [
    session,
    ...state.sessions.filter((entry) => entry.id !== session.id),
  ];
  for (let step = 1; step <= 5; step += 1) {
    const timer = window.setTimeout(() => {
      const progress = progressFor(state.tree, step / 5);
      state.session = { ...session, progress };
      emit("scan-progress", {
        sessionId: session.id,
        progress,
      } satisfies ScanProgressEvent);
      if (step === 5) finishScan(state.tree);
    }, step * 160);
    state.scanTimers.push(timer);
  }
  return session;
}

function cancelMockScan(): void {
  state.scanTimers.forEach((timer) => window.clearTimeout(timer));
  state.scanTimers = [];
  if (!state.session) return;
  const cancelled = {
    ...state.session,
    status: "cancelled" as const,
    hasResult: true,
    finishedMs: Date.now(),
    progress: {
      ...state.session.progress,
      phase: "cancelled" as const,
      estimatePercent: 40,
    },
  };
  state.session = cancelled;
  state.sessions = [cancelled];
  emit("scan-finished", {
    sessionId: cancelled.id,
    snapshot: cancelled,
    overview: overviewFor(state.tree, cancelled),
  } satisfies ScanFinishedEvent);
}

export async function mockInvoke<T>(
  command: string,
  args: Record<string, unknown>,
): Promise<T> {
  const session = state.session;
  const requireSession = (): SessionSnapshot => {
    if (!session) throw new Error("session.notFound");
    return session;
  };
  switch (command) {
    case "get_app_info":
      return appInfo() as T;
    case "list_volumes":
      return VOLUMES as T;
    case "list_sessions":
      return state.sessions as T;
    case "get_session":
      return requireSession() as T;
    case "start_scan":
      return startMockScan({
        volumeId: typeof args.volumeId === "string" ? args.volumeId : undefined,
        path: typeof args.path === "string" ? args.path : undefined,
      }) as T;
    case "cancel_scan":
      cancelMockScan();
      return undefined as T;
    case "get_overview":
      return overviewFor(state.tree, requireSession()) as T;
    case "get_chart": {
      const request: ChartRequestLike = {
        root: typeof args.root === "number" ? args.root : state.tree.id,
        depth: typeof args.depth === "number" ? args.depth : 6,
        budget: typeof args.budget === "number" ? args.budget : 4000,
        expandPackages: args.expandPackages === true,
      };
      return chartFor(state.tree, request) as T;
    }
    case "get_items": {
      const page = itemsFor(state.tree, {
        mode: typeof args.mode === "string" ? args.mode : undefined,
        root: typeof args.root === "number" ? args.root : undefined,
        offset: typeof args.offset === "number" ? args.offset : undefined,
        limit: typeof args.limit === "number" ? args.limit : undefined,
        sortKey: typeof args.sortKey === "string" ? args.sortKey : undefined,
        sortDir: typeof args.sortDir === "string" ? args.sortDir : undefined,
        categories: Array.isArray(args.categories)
          ? (args.categories as string[])
          : undefined,
        minSize: typeof args.minSize === "number" ? args.minSize : undefined,
        text: typeof args.text === "string" ? args.text : undefined,
        expandPackages: args.expandPackages === true,
      });
      return page as T;
    }
    case "get_selected_items": {
      const ids = Array.isArray(args.ids) ? (args.ids as number[]) : [];
      return selectedItemsFor(state.tree, ids) as T;
    }
    case "get_cleanup_review": {
      const groups = cleanupGroupsFor(state.tree);
      return {
        groups,
        safeBytes: groups
          .filter((group) => group.rule.risk === "low")
          .reduce((sum, group) => sum + group.bytes, 0),
        safeItems: groups
          .filter((group) => group.rule.risk === "low")
          .reduce((sum, group) => sum + group.items, 0),
        potentialBytes: groups.reduce((sum, group) => sum + group.bytes, 0),
        potentialItems: groups.reduce((sum, group) => sum + group.items, 0),
      } satisfies CleanupReview as T;
    }
    case "get_scan_errors": {
      const items: ScanError[] = state.fda
        ? []
        : [
            {
              path: "/Users/demo/Library/Mail",
              kind: "permissionDenied",
              message: "Operation not permitted",
            },
            {
              path: "/Users/demo/Library/Messages",
              kind: "permissionDenied",
              message: "Operation not permitted",
            },
          ];
      return {
        items: items.slice(typeof args.offset === "number" ? args.offset : 0),
        total: items.length,
        offset: 0,
        limit: 200,
      } satisfies ErrorList as T;
    }
    case "reveal_item": {
      const node = findNode(state.tree, args.nodeId as number);
      if (!node) throw new Error("stale.missing");
      logEntry({
        timestampMs: Date.now(),
        action: "reveal",
        path: node.path,
        result: "revealed",
        sessionId: state.session?.id,
      });
      return node.path as T;
    }
    case "copy_item_path": {
      const node = findNode(state.tree, args.nodeId as number);
      if (!node) throw new Error("stale.missing");
      return node.path as T;
    }
    case "trash_items": {
      if (args.confirmed !== true) throw new Error("trash.notConfirmed");
      const ids = Array.isArray(args.ids) ? (args.ids as number[]) : [];
      const acknowledge = args.acknowledgeHighRisk === true;
      const selected = selectedItemsFor(state.tree, ids);
      const risky = selected.some(
        (item) =>
          item.risk === "high" ||
          item.row.packageRoot ||
          item.warningKeys.includes("warning.dockerDisk"),
      );
      if (risky && !acknowledge)
        throw new Error("trash.highRiskNotAcknowledged");
      const results: TrashItemOutcome[] = [];
      let movedCount = 0;
      let movedBytes = 0;
      for (const item of selected) {
        const node = findNode(state.tree, item.id);
        if (!node) {
          results.push({
            id: item.id,
            path: item.row.path,
            size: item.row.allocated,
            moved: false,
            error: "stale.missing",
            reasonKey: "stale.missing",
            warningKeys: item.warningKeys,
          });
          continue;
        }
        removeNode(state.tree, item.id);
        movedCount += 1;
        movedBytes += node.allocated;
        results.push({
          id: item.id,
          path: node.path,
          size: node.allocated,
          moved: true,
          error: null,
          reasonKey: null,
          warningKeys: item.warningKeys,
        });
        logEntry({
          timestampMs: Date.now(),
          action: "trash",
          path: node.path,
          size: node.allocated,
          result: "moved",
          sessionId: state.session?.id,
        });
      }
      if (state.session) {
        state.session = {
          ...state.session,
          stale: movedCount > 0 ? "filesMoved" : state.session.stale,
        };
      }
      return {
        results,
        requestedCount: results.length,
        movedCount,
        failedCount: 0,
        skippedCount: 0,
        movedBytes,
        freedBytes: 0,
        requiresRescan: movedCount > 0,
        trashAvailable: true,
      } satisfies TrashReport as T;
    }
    case "get_settings":
      return state.settings as T;
    case "set_settings":
      state.settings = args.settings as Settings;
      logEntry({
        timestampMs: Date.now(),
        action: "settings",
        result: "updated",
      });
      return state.settings as T;
    case "read_operation_log":
      return state.log as T;
    case "clear_operation_log":
      state.log = [];
      return undefined as T;
    case "clear_local_data":
      state.settings = {
        language: "system",
        theme: "system",
        units: "auto",
        exclusions: [],
        redactPaths: false,
      };
      state.log = [];
      return undefined as T;
    case "open_privacy_settings":
      return undefined as T;
    case "scan_summary":
      return { status: "completed" } as T;
    default:
      throw new Error(`mock: unknown command ${command}`);
  }
}
