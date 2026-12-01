#!/usr/bin/env bash
#
# Cut a Nebyte release: bump the version everywhere, run the CI checks,
# commit, tag and push. The tag triggers .github/workflows/release.yml, which
# builds macOS/Windows/Linux bundles into a draft GitHub Release.
#
# Usage:
#   ./scripts/release.sh patch              # 0.1.0 -> 0.1.1
#   ./scripts/release.sh minor              # 0.1.0 -> 0.2.0
#   ./scripts/release.sh major              # 0.1.0 -> 1.0.0
#   ./scripts/release.sh 0.4.2              # explicit version
#   ./scripts/release.sh patch --dry-run    # show the plan, change nothing
#   ./scripts/release.sh patch --yes        # no confirmation prompt
#   ./scripts/release.sh patch --no-push    # commit and tag locally only
#   ./scripts/release.sh patch --skip-checks
#   ./scripts/release.sh patch --full       # also run Playwright
#
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

DRY_RUN=0
ASSUME_YES=0
PUSH=1
CHECKS=1
FULL=0
ANY_BRANCH=0
TARGET=""

usage() {
  sed -n '2,20p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'
  exit "${1:-0}"
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    patch|minor|major) TARGET="$1"; shift ;;
    --dry-run) DRY_RUN=1; shift ;;
    --yes|-y) ASSUME_YES=1; shift ;;
    --no-push) PUSH=0; shift ;;
    --skip-checks) CHECKS=0; shift ;;
    --full) FULL=1; shift ;;
    --any-branch) ANY_BRANCH=1; shift ;;
    -h|--help) usage 0 ;;
    *)
      if [[ "$1" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
        TARGET="$1"; shift
      else
        echo "Unknown argument: $1" >&2
        usage 1
      fi
      ;;
  esac
done

[[ -n "$TARGET" ]] || usage 1

step() { printf '\n\033[1;36m▸ %s\033[0m\n' "$*"; }
fail() { printf '\033[1;31m✗ %s\033[0m\n' "$*" >&2; exit 1; }
ok()   { printf '\033[1;32m✓ %s\033[0m\n' "$*"; }

# ---------------------------------------------------------------- preconditions
step "Checking the repository"

command -v node >/dev/null || fail "node is required"
command -v cargo >/dev/null || fail "cargo is required"

git rev-parse --is-inside-work-tree >/dev/null 2>&1 || fail "not a git repository"

BRANCH="$(git branch --show-current)"
[[ -n "$BRANCH" ]] || fail "detached HEAD: check out a branch first"

if [[ "$BRANCH" != "main" && "$ANY_BRANCH" -eq 0 ]]; then
  fail "on '$BRANCH', releases are cut from main (use --any-branch to override)"
fi

if [[ -n "$(git status --porcelain)" ]]; then
  fail "working tree is not clean: commit or stash before releasing"
fi

REMOTE_URL="$(git remote get-url origin 2>/dev/null || true)"
[[ -n "$REMOTE_URL" ]] || fail "no 'origin' remote configured"

CURRENT="$(node -p "require('./apps/desktop/src-tauri/tauri.conf.json').version")"

case "$TARGET" in
  major)
    IFS=. read -r MAJ _MIN _PAT <<<"$CURRENT"
    NEXT="$((MAJ + 1)).0.0"
    ;;
  minor)
    IFS=. read -r _MAJ MIN _PAT <<<"$CURRENT"
    NEXT="$((MIN + 1)).0"
    NEXT="${_MAJ}.${NEXT}"
    ;;
  patch)
    IFS=. read -r _MAJ _MIN PAT <<<"$CURRENT"
    NEXT="${_MAJ}.${_MIN}.$((PAT + 1))"
    ;;
  *)
    NEXT="$TARGET"
    ;;
esac

TAG="v$NEXT"
git rev-parse -q --verify "refs/tags/$TAG" >/dev/null && fail "tag $TAG already exists"

if [[ "$NEXT" == "$CURRENT" ]]; then
  ok "Version stays $CURRENT (tag $TAG does not exist yet)"
else
  ok "Version $CURRENT → $NEXT"
fi

step "Planned release"
cat <<EOF
  version   $NEXT
  tag       $TAG
  branch    $BRANCH
  remote    $REMOTE_URL
  checks    $([[ $CHECKS -eq 1 ]] && echo "fmt + clippy + prettier + build + unit$([[ $FULL -eq 1 ]] && echo ' + e2e')" || echo "skipped")
  push      $([[ $PUSH -eq 1 ]] && echo yes || echo no)
EOF

# Dry run: verify that every file carries the expected occurrences, then stop.
if [[ "$DRY_RUN" -eq 1 ]]; then
  step "Dry run: validating version sites"
  if ! node - "$CURRENT" <<'JS'
const fs = require("fs");
const current = process.argv[2];
const sites = [
  ["apps/desktop/src-tauri/tauri.conf.json", `"version": "${current}"`, 1],
  ["apps/desktop/package.json", `"version": "${current}"`, 1],
  ["apps/desktop/package-lock.json", `"version": "${current}"`, 2],
  ["Cargo.toml", `version = "${current}"`, 1],
  ...["nebyte-core", "nebyte-platform", "nebyte-desktop"].map((name) => [
    "Cargo.lock",
    `name = "${name}"\nversion = "${current}"`,
    1,
  ]),
];
let failed = false;
for (const [file, needle, expected] of sites) {
  const text = fs.readFileSync(file, "utf8");
  const count = text.split(needle).length - 1;
  const ok = count === expected;
  console.log(`  ${ok ? "✓" : "✗"} ${file} (${count}/${expected})`);
  if (!ok) failed = true;
}
process.exit(failed ? 1 : 0);
JS
  then
    fail "version sites do not match $CURRENT"
  fi
  ok "Dry run complete, nothing changed"
  exit 0
fi

if [[ "$ASSUME_YES" -eq 0 ]]; then
  echo
  read -r -p "Release $TAG from $BRANCH? [y/N] " reply
  [[ "$reply" =~ ^[Yy]$ ]] || { echo "Aborted."; exit 1; }
fi

# ---------------------------------------------------------------- checks
if [[ "$CHECKS" -eq 1 ]]; then
  step "Running the CI checks"
  cargo fmt --all -- --check
  cargo clippy -p nebyte-core -p nebyte-platform --all-targets -- -D warnings
  (
    cd apps/desktop
    npm run format:check
    npm run build
    npm test
    if [[ "$FULL" -eq 1 ]]; then
      npx playwright test
    fi
  )
  ok "Checks passed"
fi

# ---------------------------------------------------------------- version bump
if [[ "$NEXT" != "$CURRENT" ]]; then
  step "Bumping the version to $NEXT"
  node - "$CURRENT" "$NEXT" <<'JS'
const fs = require("fs");
const [current, next] = process.argv.slice(2);
const sites = [
  ["apps/desktop/src-tauri/tauri.conf.json", `"version": "${current}"`, 1],
  ["apps/desktop/package.json", `"version": "${current}"`, 1],
  ["apps/desktop/package-lock.json", `"version": "${current}"`, 2],
  ["Cargo.toml", `version = "${current}"`, 1],
  ...["nebyte-core", "nebyte-platform", "nebyte-desktop"].map((name) => [
    "Cargo.lock",
    `name = "${name}"\nversion = "${current}"`,
    1,
  ]),
];
for (const [file, needle, expected] of sites) {
  const text = fs.readFileSync(file, "utf8");
  const count = text.split(needle).length - 1;
  if (count !== expected) {
    console.error(`✗ ${file}: expected ${expected} occurrence(s), found ${count}`);
    process.exit(1);
  }
  fs.writeFileSync(file, text.split(needle).join(needle.replace(current, next)));
  console.log(`  ✓ ${file}`);
}
JS

  # Cargo.lock is updated by the Node step above, so no network round-trip.
  ok "Version set to $NEXT"
else
  step "Version already at $NEXT, skipping the bump"
fi

# ---------------------------------------------------------------- commit + tag
step "Committing and tagging"
git add -A
if git diff --cached --quiet; then
  ok "Nothing to commit"
else
  git commit -q -m "chore(release): $TAG"
  ok "Committed $(git log -1 --format='%h %s')"
fi

git tag -a "$TAG" -m "Nebyte $NEXT"
ok "Tagged $TAG"

# ---------------------------------------------------------------- push
if [[ "$PUSH" -eq 1 ]]; then
  step "Pushing $BRANCH and $TAG"
  git push origin "$BRANCH"
  git push origin "$TAG"
  ok "Pushed"

  WEB_URL="$(printf '%s' "$REMOTE_URL" \
    | sed -E 's#^git@github.com:#https://github.com/#; s#\.git$##')"

  cat <<EOF

Release $TAG pushed.

  Actions   $WEB_URL/actions/workflows/release.yml
  Releases  $WEB_URL/releases

The workflow builds macOS (universal .dmg), Linux (.deb/.rpm/.AppImage) and
Windows (.msi/.exe). When it finishes, open the draft release, check the
assets and publish it.
EOF
  if command -v gh >/dev/null; then
    echo
    echo "Watch it with:  gh run watch \$(gh run list --workflow=release.yml --limit 1 --json databaseId --jq '.[0].databaseId')"
  fi
else
  step "Skipping the push"
  cat <<EOF

Committed and tagged locally. Push when ready:

  git push origin $BRANCH
  git push origin $TAG
EOF
fi
