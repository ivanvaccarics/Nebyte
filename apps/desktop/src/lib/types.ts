// IPC types mirrored from the Rust DTOs. The Rust side is the source of truth;
// every field here is serialized with camelCase.

export type ScanStatus = "running" | "completed" | "cancelled" | "failed";
export type ScanPhase =
  "scanning" | "finalizing" | "completed" | "cancelled" | "failed";

export type Category =
  | "video"
  | "apps"
  | "development"
  | "system"
  | "archives"
  | "documents"
  | "caches"
  | "other";

export const CATEGORIES: Category[] = [
  "video",
  "apps",
  "development",
  "system",
  "archives",
  "documents",
  "caches",
  "other",
];

export type NodeKind = "file" | "directory" | "package" | "symlink" | "other";
export type RiskLevel = "low" | "medium" | "high";
export type RecoveryCost = "low" | "medium" | "high";
export type VolumeKind = "internal" | "external" | "network";

export interface Volume {
  id: string;
  name: string;
  mountPoint: string;
  fileSystem: string;
  kind: VolumeKind;
  totalBytes: number;
  availableBytes: number;
  usedBytes: number;
  isRemovable: boolean;
  isReadOnly: boolean;
  isNetwork: boolean;
  isBoot: boolean;
}

export interface CategoryProgress {
  category: Category;
  allocated: number;
  files: number;
}

export interface ScanProgress {
  categories: CategoryProgress[];
  files: number;
  directories: number;
  packages: number;
  logicalBytes: number;
  allocatedBytes: number;
  errors: number;
  excluded: number;
  skippedOtherVolumes: number;
  currentPath: string;
  elapsedMs: number;
  estimatePercent: number | null;
  phase: ScanPhase | null;
}

export interface SessionSnapshot {
  id: string;
  root: string;
  rootName: string;
  volume: Volume | null;
  scope: "volume" | "folder";
  status: ScanStatus;
  progress: ScanProgress;
  startedMs: number;
  finishedMs: number | null;
  stale: string | null;
  hasResult: boolean;
}

export interface CategoryOverview {
  category: Category;
  allocated: number;
  logical: number;
  files: number;
  shareOfUsed: number;
  shareOfCapacity: number;
}

export interface CleanupRuleSummary {
  ruleId: string;
  risk: RiskLevel;
  bytes: number;
  items: number;
}

export interface CleanupSummary {
  safeBytes: number;
  safeItems: number;
  potentialBytes: number;
  potentialItems: number;
  rules: CleanupRuleSummary[];
}

export interface ScanError {
  path: string;
  kind: "permissionDenied" | "notFound" | "io" | "cycle" | "other";
  message: string;
}

export interface Overview {
  sessionId: string;
  root: string;
  rootName: string;
  scope: "volume" | "folder";
  volume: Volume | null;
  volumeConnected: boolean;
  status: ScanStatus;
  incomplete: boolean;
  stale: string | null;
  scannedAllocated: number;
  scannedLogical: number;
  files: number;
  directories: number;
  packages: number;
  hardLinkSaved: number;
  excluded: number;
  skippedOtherVolumes: number;
  gapBytes: number;
  categories: CategoryOverview[];
  cleanup: CleanupSummary;
  errorCount: number;
  permissionDenied: number;
  errorSamples: ScanError[];
  startedMs: number;
  endedMs: number | null;
  elapsedMs: number;
  limitReached: boolean;
}

export interface ChartNode {
  id: number;
  name: string;
  path: string;
  kind: NodeKind;
  category: Category;
  allocated: number;
  logical: number;
  fileCount: number;
  children: ChartNode[];
  synthetic: boolean;
  omittedItems: number;
  branch: number;
  truncated: boolean;
}

export interface ChartRequestLike {
  root?: number;
  depth?: number;
  budget?: number;
  expandPackages?: boolean;
}

export interface ChartResponse {
  node: ChartNode;
  budgetUsed: number;
  totalNodes: number;
}

export interface ItemRow {
  id: number;
  name: string;
  path: string;
  kind: NodeKind;
  category: Category;
  modified: number | null;
  allocated: number;
  logical: number;
  fileCount: number;
  hardLink: boolean;
  sparse: boolean;
  cloudPlaceholder: boolean;
  packageRoot: boolean;
  reclaimable: boolean;
}

export interface FacetCount {
  category: Category;
  count: number;
  bytes: number;
}

export interface ItemPage {
  items: ItemRow[];
  total: number;
  offset: number;
  limit: number;
  matchedBytes: number;
  facets: FacetCount[];
  mode: "files" | "folders";
  root: number;
}

export interface CleanupRule {
  id: string;
  os: string;
  risk: RiskLevel;
  recovery: RecoveryCost;
  minDepth: number;
  maxDepth: number;
  requiresProcessClosed: string | null;
  nameKey: string;
  explanationKey: string;
  consequenceKey: string;
}

export interface CleanupGroup {
  rule: CleanupRule;
  bytes: number;
  items: number;
  candidates: ItemRow[];
  candidatesTruncated: boolean;
}

export interface CleanupReview {
  groups: CleanupGroup[];
  safeBytes: number;
  safeItems: number;
  potentialBytes: number;
  potentialItems: number;
}

export interface ProtectionHit {
  reasonKey: string;
  matched: string;
}

export interface SelectedItem {
  id: number;
  row: ItemRow;
  protection: ProtectionHit | null;
  risk: RiskLevel | null;
  warningKeys: string[];
}

export interface TrashItemOutcome {
  id: number;
  path: string;
  size: number;
  moved: boolean;
  error: string | null;
  reasonKey: string | null;
  warningKeys: string[];
}

export interface TrashReport {
  results: TrashItemOutcome[];
  requestedCount: number;
  movedCount: number;
  failedCount: number;
  skippedCount: number;
  movedBytes: number;
  freedBytes: number;
  requiresRescan: boolean;
  trashAvailable: boolean;
}

export interface AppInfo {
  computerName: string;
  platform: string;
  fullDiskAccess: boolean;
  homeDir: string;
  appVersion: string;
  revealLabelKey: string;
  trashAvailable: boolean;
  appPath: string | null;
  volumeCount: number;
}

export interface Settings {
  language: "system" | "it" | "en";
  theme: "system" | "light" | "dark";
  units: "auto" | "decimal" | "binary";
  exclusions: string[];
  redactPaths: boolean;
}

export interface OperationLogEntry {
  timestampMs: number;
  action: string;
  path?: string;
  size?: number;
  result: string;
  error?: string;
  sessionId?: string;
}

export interface ErrorList {
  items: ScanError[];
  total: number;
  offset: number;
  limit: number;
}

export interface ScanProgressEvent {
  sessionId: string;
  progress: ScanProgress;
}

export interface ScanFinishedEvent {
  sessionId: string;
  snapshot: SessionSnapshot;
  overview: Overview | null;
}
