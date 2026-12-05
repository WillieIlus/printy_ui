#!/usr/bin/env bash
# Open PRs for remote branches and optionally merge PRs whose checks pass.
# Requires: git, GitHub CLI (gh), jq; run from any directory.
# Safe by default: without --create-pr or --merge-ready, this only reports.
set -euo pipefail

REPO="${REPO:-WillieIlus/printy_ui}"
BASE="${BASE:-main}"
MERGE_METHOD="squash"
CREATE_PR=0
MERGE_READY=0

DEFAULT_BRANCHES=(
  "arena/18f266f9-printy-ui"
  "fix/buyer-quote-pay-flow"
  "fix/cross-role-consistency"
  "feat/job-detail-workspaces"
  "arena/ada88eb4-printy-ui"
  "figma-export"
)
BRANCHES=()

usage() {
  cat <<'USAGE'
Usage:
  scripts/remote-prs.sh [options] [branch ...]

Options:
  --create-pr                 Create a PR for a remote branch if none exists.
  --merge-ready               Merge an existing open PR only if `gh pr checks` passes.
  --base BRANCH               Target branch (default: main).
  --repo OWNER/REPO           GitHub repository (default: WillieIlus/printy_ui).
  --method squash|merge|rebase  Merge strategy (default: squash).
  -h, --help                  Show this help.

With no branch arguments, checks the six branches from the Printy branch list.
The default invocation is read-only. Creating PRs and merging are separate,
explicit opt-ins; branch protection and required reviews remain enforced by GitHub.

Examples:
  scripts/remote-prs.sh
  scripts/remote-prs.sh --create-pr fix/buyer-quote-pay-flow feat/job-detail-workspaces
  scripts/remote-prs.sh --merge-ready --method squash fix/buyer-quote-pay-flow
USAGE
}

while (($#)); do
  case "$1" in
    --create-pr) CREATE_PR=1; shift ;;
    --merge-ready) MERGE_READY=1; shift ;;
    --base) [[ $# -ge 2 ]] || { echo "Missing value for --base" >&2; exit 2; }; BASE="$2"; shift 2 ;;
    --repo) [[ $# -ge 2 ]] || { echo "Missing value for --repo" >&2; exit 2; }; REPO="$2"; shift 2 ;;
    --method) [[ $# -ge 2 ]] || { echo "Missing value for --method" >&2; exit 2; }; MERGE_METHOD="$2"; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    --*) echo "Unknown option: $1" >&2; usage >&2; exit 2 ;;
    *) BRANCHES+=("$1"); shift ;;
  esac
done

case "$MERGE_METHOD" in squash|merge|rebase) ;; *) echo "Unsupported merge method: $MERGE_METHOD" >&2; exit 2 ;; esac
((${#BRANCHES[@]})) || BRANCHES=("${DEFAULT_BRANCHES[@]}")

for cmd in gh jq git; do
  command -v "$cmd" >/dev/null 2>&1 || { echo "Required command not found: $cmd" >&2; exit 127; }
done
gh auth status >/dev/null || { echo "Authenticate first with: gh auth login" >&2; exit 1; }
gh repo view "$REPO" --json nameWithOwner,defaultBranchRef >/dev/null || { echo "Cannot access $REPO" >&2; exit 1; }

REMOTE="https://github.com/${REPO}.git"
printf 'Repository: %s  base: %s  create PRs: %s  merge ready: %s\n' \
  "$REPO" "$BASE" "$CREATE_PR" "$MERGE_READY"

for branch in "${BRANCHES[@]}"; do
  printf '\n== %s ==\n' "$branch"
  if ! git ls-remote --exit-code --heads "$REMOTE" "refs/heads/$branch" >/dev/null 2>&1; then
    echo "Remote branch not found; skipping."
    continue
  fi

  prs="$(gh pr list --repo "$REPO" --state all --base "$BASE" --head "$branch" \
    --json number,state,url,mergedAt)"
  pr_count="$(jq 'length' <<<"$prs")"
  if ((pr_count == 0)); then
    if ((CREATE_PR)); then
      echo "Creating PR: $branch -> $BASE"
      gh pr create --repo "$REPO" --head "$branch" --base "$BASE" --fill
    else
      echo "No PR found. Re-run with --create-pr to open one."
    fi
    continue
  fi

  pr="$(jq '.[0]' <<<"$prs")"
  number="$(jq -r '.number' <<<"$pr")"
  state="$(jq -r '.state' <<<"$pr")"
  url="$(jq -r '.url' <<<"$pr")"
  merged_at="$(jq -r '.mergedAt // empty' <<<"$pr")"
  if [[ -n "$merged_at" || "$state" == "MERGED" ]]; then
    echo "Already merged: $url"
    continue
  fi
  echo "PR #$number ($state): $url"
  if [[ "$state" != "OPEN" ]]; then
    echo "PR is not open; skipping."
    continue
  fi
  if ((!MERGE_READY)); then
    echo "Not merging. Re-run with --merge-ready after review to merge when checks pass."
    continue
  fi

  echo "Checking required checks for PR #$number..."
  if ! gh pr checks "$number" --repo "$REPO"; then
    echo "Checks are failing or pending; not merging."
    continue
  fi
  echo "Merging PR #$number with --$MERGE_METHOD (GitHub branch protections still apply)."
  gh pr merge "$number" --repo "$REPO" "--$MERGE_METHOD"
done
