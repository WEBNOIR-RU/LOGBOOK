#!/usr/bin/env bash
# Pull main and deploy changed services. Intended for SSH from GitHub Actions.
#
# Usage:
#   ./deploy/scripts/remote-deploy.sh <expected_sha> [from_sha]
#
# Env:
#   DEPLOY_BRANCH  default: main

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "${ROOT}"

EXPECTED_SHA="${1:-}"
FROM_SHA="${2:-}"
BRANCH="${DEPLOY_BRANCH:-main}"

if [[ -z "${EXPECTED_SHA}" ]]; then
  echo "usage: remote-deploy.sh <expected_sha> [from_sha]" >&2
  exit 1
fi

if [[ -n "$(git status --porcelain)" ]]; then
  echo "error: working tree dirty in ${ROOT}; refuse to deploy" >&2
  git status --porcelain
  exit 1
fi

echo "Fetching origin/${BRANCH}..."
git fetch --prune origin "${BRANCH}"

# Diff against what is actually running on the server, not github.event.before.
# The latter only covers the latest push and misses commits when a prior deploy failed.
PREV="$(git rev-parse HEAD)"

git checkout "${BRANCH}"
git merge --ff-only "origin/${BRANCH}"

NEW="$(git rev-parse HEAD)"
if [[ "${NEW}" != "${EXPECTED_SHA}" ]]; then
  if git merge-base --is-ancestor "${EXPECTED_SHA}" "${NEW}" 2>/dev/null; then
    echo "note: origin/${BRANCH} advanced during CI (${EXPECTED_SHA} -> ${NEW})" >&2
    echo "note: deploying latest ${BRANCH}." >&2
  else
    echo "error: server HEAD ${NEW} is not a fast-forward of expected ${EXPECTED_SHA}" >&2
    echo "Push may still be propagating, or server tracks a different remote." >&2
    exit 1
  fi
fi

DEPLOY_MARKER="${ROOT}/.deploy-last-sha"
if [[ -f "${DEPLOY_MARKER}" ]]; then
  LAST_DEPLOYED="$(tr -d '[:space:]' < "${DEPLOY_MARKER}")"
  if git cat-file -e "${LAST_DEPLOYED}^{commit}" 2>/dev/null \
    && git merge-base --is-ancestor "${LAST_DEPLOYED}" "${NEW}" 2>/dev/null \
    && [[ "${LAST_DEPLOYED}" != "${NEW}" ]]; then
    echo "note: last successful deploy ${LAST_DEPLOYED}; git at ${NEW}" >&2
    PREV="${LAST_DEPLOYED}"
  fi
elif [[ "${PREV}" == "${NEW}" ]]; then
  echo "note: no ${DEPLOY_MARKER}; containers may lag behind git" >&2
  export FORCE_CRITICAL_DEPLOY=1
fi

if [[ -n "${FROM_SHA}" && "${FROM_SHA}" != "0000000000000000000000000000000000000000" ]]; then
  if [[ "${PREV}" != "${FROM_SHA}" ]]; then
    echo "note: server was at ${PREV}; GitHub push parent was ${FROM_SHA}" >&2
    echo "note: deploying all changes since server HEAD, not only the last push." >&2
  fi
fi

echo "Deploy ${PREV} -> ${NEW}"
export FROM_SHA="${PREV}"
export TO_SHA="${NEW}"
chmod +x ./deploy/scripts/*.sh
exec bash ./deploy/scripts/deploy-prod.sh
