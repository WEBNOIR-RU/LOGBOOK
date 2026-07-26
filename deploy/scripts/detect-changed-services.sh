#!/usr/bin/env bash
# Detect Compose services that must be rebuilt between two git SHAs.
# Usage: detect-changed-services.sh <from_sha> <to_sha>
# Prints space-separated service names to stdout (or "ALL").

set -euo pipefail

FROM_SHA="${1:-}"
TO_SHA="${2:-HEAD}"

if [[ -z "${FROM_SHA}" || "${FROM_SHA}" == "0000000000000000000000000000000000000000" ]]; then
  echo "ALL"
  exit 0
fi

if ! git cat-file -e "${FROM_SHA}^{commit}" 2>/dev/null; then
  echo "ALL"
  exit 0
fi

mapfile -t CHANGED < <(git diff --name-only "${FROM_SHA}" "${TO_SHA}" || true)

if [[ ${#CHANGED[@]} -eq 0 ]]; then
  exit 0
fi

PYTHON_SERVICES=(
  api-gateway
  core-api
  admin-api
  transcription
  llm
  telegram-bot
  notifications
)

declare -A NEED=()
REBUILD_ALL_PYTHON=0
NEED_INFRA=0

for path in "${CHANGED[@]}"; do
  case "${path}" in
    docker-compose.yml|docker-compose.prod.yml|deploy/docker/*|Makefile)
      echo "ALL"
      exit 0
      ;;
    deploy/rabbitmq/*)
      NEED_INFRA=1
      ;;
    libs/common/*)
      REBUILD_ALL_PYTHON=1
      ;;
    services/api-gateway/*) NEED[api-gateway]=1 ;;
    services/core-api/*) NEED[core-api]=1 ;;
    services/admin-api/*) NEED[admin-api]=1 ;;
    services/transcription/*) NEED[transcription]=1 ;;
    services/llm/*) NEED[llm]=1 ;;
    services/telegram-bot/*) NEED[telegram-bot]=1 ;;
    services/notifications/*) NEED[notifications]=1 ;;
    apps/web/*) NEED[web]=1 ;;
    apps/admin/*) NEED[admin]=1 ;;
    apps/landing/server/*|apps/landing/Dockerfile.contact)
      NEED[landing-contact]=1
      NEED[landing]=1
      ;;
    apps/landing/*) NEED[landing]=1 ;;
    .env.example|.gitignore|.gitattributes|STRUCTURE.md|LICENSE|LICENSE.*|README.md)
      # Repo meta / env template — no image rebuild.
      ;;
    docs/*|*.md|deploy/scripts/*|deploy/nginx/*|deploy/db/*)
      # Docs, markdown, deploy helpers — no image rebuild.
      ;;
    *)
      # Unknown path: rebuild everything to be safe.
      echo "ALL"
      exit 0
      ;;
  esac
done

if [[ "${REBUILD_ALL_PYTHON}" -eq 1 ]]; then
  for svc in "${PYTHON_SERVICES[@]}"; do
    NEED["${svc}"]=1
  done
fi

if [[ "${NEED_INFRA}" -eq 1 ]]; then
  NEED[redis]=1
  NEED[rabbitmq]=1
  NEED[postgres]=1
fi

ORDER=(redis rabbitmq postgres core-api api-gateway transcription llm telegram-bot notifications web admin landing-contact landing)
OUT=()
for svc in "${ORDER[@]}"; do
  if [[ -n "${NEED[$svc]+x}" ]]; then
    OUT+=("${svc}")
  fi
done

printf '%s\n' "${OUT[*]}"
