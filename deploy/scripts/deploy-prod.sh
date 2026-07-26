#!/usr/bin/env bash
# Production deploy for LOGBOOK (Docker Compose).
#
# - Builds/recreates only requested services (or ALL).
# - Tags current images as :predeploy before recreate.
# - On health failure, restores :predeploy images and recreates — old version stays up.
# - If `docker compose build` fails, running containers are left untouched.
#
# Usage:
#   ./deploy/scripts/deploy-prod.sh                 # detect from ORIG_HEAD..HEAD after pull
#   ./deploy/scripts/deploy-prod.sh ALL
#   ./deploy/scripts/deploy-prod.sh api-gateway web
#   FROM_SHA=abc TO_SHA=def ./deploy/scripts/deploy-prod.sh
#
# Env:
#   COMPOSE_PROJECT_NAME  default: logbook
#   DEPLOY_HEALTH_URL     optional override; default = in-container gateway /health
#   DEPLOY_WEB_HEALTH_URL default: http://127.0.0.1:${PROD_WEB_PORT:-8088}/health
#   DEPLOY_WAIT_TIMEOUT   default: 180

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "${ROOT}"

if [[ ! -f .env ]]; then
  echo "error: .env missing in ${ROOT}; copy from .env.example and set secrets" >&2
  exit 1
fi

# shellcheck disable=SC1091
set -a
source .env
set +a

COMPOSE_PROJECT_NAME="${COMPOSE_PROJECT_NAME:-logbook}"
export COMPOSE_PROJECT_NAME

COMPOSE=(
  docker compose
  -f docker-compose.yml
  -f docker-compose.prod.yml
)

WAIT_TIMEOUT="${DEPLOY_WAIT_TIMEOUT:-180}"
WEB_PORT="${PROD_WEB_PORT:-8088}"
LANDING_PORT="${PROD_LANDING_PORT:-8090}"
# Gateway is not published on the host in prod — probe inside the container unless overridden.
HEALTH_URL="${DEPLOY_HEALTH_URL:-}"
WEB_HEALTH_URL="${DEPLOY_WEB_HEALTH_URL:-http://127.0.0.1:${WEB_PORT}/health}"
LANDING_HEALTH_URL="${DEPLOY_LANDING_HEALTH_URL:-http://127.0.0.1:${LANDING_PORT}/health}"

DEPLOY_MARKER="${ROOT}/.deploy-last-sha"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

CRITICAL_SERVICES=(redis rabbitmq postgres core-api api-gateway web)
WORKER_SERVICES=(transcription llm telegram-bot notifications)
FRONTEND_EXTRA=(admin landing-contact landing)

resolve_services() {
  if [[ $# -gt 0 ]]; then
    if [[ "$1" == "ALL" ]]; then
      echo "ALL"
      return
    fi
    echo "$*"
    return
  fi

  local from_sha to_sha
  from_sha="${FROM_SHA:-}"
  to_sha="${TO_SHA:-HEAD}"
  if [[ -z "${from_sha}" ]] && git rev-parse --verify ORIG_HEAD >/dev/null 2>&1; then
    from_sha="$(git rev-parse ORIG_HEAD)"
  fi
  if [[ -z "${from_sha}" ]]; then
    echo "ALL"
    return
  fi
  "${SCRIPT_DIR}/detect-changed-services.sh" "${from_sha}" "${to_sha}"
}

image_ref_for() {
  local service="$1"
  # Compose v2 default image name: {project}-{service}
  echo "${COMPOSE_PROJECT_NAME}-${service}"
}

tag_predeploy() {
  local service="$1"
  local image
  image="$(image_ref_for "${service}")"
  if docker image inspect "${image}:latest" >/dev/null 2>&1; then
    docker tag "${image}:latest" "${image}:predeploy"
    echo "tagged ${image}:latest -> ${image}:predeploy"
  else
    # First deploy / image built with a different name — try running container.
    local cid
    cid="$("${COMPOSE[@]}" ps -q "${service}" 2>/dev/null || true)"
    if [[ -n "${cid}" ]]; then
      local img_id
      img_id="$(docker inspect -f '{{.Image}}' "${cid}")"
      docker tag "${img_id}" "${image}:predeploy"
      echo "tagged running ${service} image -> ${image}:predeploy"
    else
      echo "no existing image for ${service}; skip predeploy tag"
    fi
  fi
}

restore_predeploy() {
  local service="$1"
  local image
  image="$(image_ref_for "${service}")"
  if docker image inspect "${image}:predeploy" >/dev/null 2>&1; then
    docker tag "${image}:predeploy" "${image}:latest"
    "${COMPOSE[@]}" up -d --no-deps --force-recreate "${service}"
    echo "restored ${service} from ${image}:predeploy"
    return 0
  fi
  echo "warning: no predeploy image for ${service}; cannot rollback image" >&2
  return 1
}

wait_http() {
  local url="$1"
  local label="$2"
  local i
  for i in $(seq 1 60); do
    if curl -fsS "${url}" >/dev/null; then
      echo "${label} OK (${url})"
      return 0
    fi
    sleep 3
  done
  echo "${label} FAILED (${url})" >&2
  return 1
}

wait_gateway_internal() {
  local i
  for i in $(seq 1 60); do
    if "${COMPOSE[@]}" exec -T api-gateway \
      python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=3)" \
      >/dev/null 2>&1; then
      echo "gateway health OK (in-container)"
      return 0
    fi
    sleep 3
  done
  echo "gateway health FAILED (in-container)" >&2
  return 1
}

post_deploy_health() {
  local services=("$@")
  local need_gateway=0
  local need_web=0
  local need_landing=0
  local svc

  for svc in "${services[@]}"; do
    case "${svc}" in
      api-gateway|core-api|ALL) need_gateway=1 ;;
      web|ALL) need_web=1 ;;
      landing|landing-contact|ALL) need_landing=1 ;;
    esac
  done

  if [[ "${need_gateway}" -eq 1 ]]; then
    if [[ -n "${HEALTH_URL}" ]]; then
      wait_http "${HEALTH_URL}" "gateway health"
    else
      wait_gateway_internal
    fi
  fi
  if [[ "${need_web}" -eq 1 ]]; then
    wait_http "${WEB_HEALTH_URL}" "web health"
    assert_web_production
  fi
  if [[ "${need_landing}" -eq 1 ]]; then
    wait_http "${LANDING_HEALTH_URL}" "landing health"
    assert_landing_production
  fi
}

assert_web_production() {
  local cid cmd mode
  cid="$("${COMPOSE[@]}" ps -q web 2>/dev/null || true)"
  if [[ -z "${cid}" ]]; then
    echo "web container not running" >&2
    return 1
  fi
  cmd="$(docker inspect -f '{{json .Config.Cmd}}' "${cid}")"
  mode="$(docker inspect -f '{{index .Config.Labels "logbook.web.mode"}}' "${cid}" 2>/dev/null || true)"
  if [[ "${cmd}" != *nginx* ]]; then
    echo "web is not nginx production image (Cmd=${cmd}). Refusing Vite/dev frontend on prod." >&2
    return 1
  fi
  if [[ -n "${mode}" && "${mode}" != "production" ]]; then
    echo "web label logbook.web.mode=${mode} (expected production)" >&2
    return 1
  fi
  echo "web production OK (nginx, label=${mode:-unset})"
}

assert_landing_production() {
  local cid cmd mode
  cid="$("${COMPOSE[@]}" ps -q landing 2>/dev/null || true)"
  if [[ -z "${cid}" ]]; then
    echo "landing container not running" >&2
    return 1
  fi
  cmd="$(docker inspect -f '{{json .Config.Cmd}}' "${cid}")"
  mode="$(docker inspect -f '{{index .Config.Labels "logbook.landing.mode"}}' "${cid}" 2>/dev/null || true)"
  if [[ "${cmd}" != *nginx* ]]; then
    echo "landing is not nginx production image (Cmd=${cmd}). Refusing Vite/dev frontend on prod." >&2
    return 1
  fi
  if [[ -n "${mode}" && "${mode}" != "production" ]]; then
    echo "landing label logbook.landing.mode=${mode} (expected production)" >&2
    return 1
  fi
  echo "landing production OK (nginx, label=${mode:-unset})"
}

record_deploy_sha() {
  local sha="${TO_SHA:-HEAD}"
  sha="$(git rev-parse "${sha}")"
  echo "${sha}" > "${DEPLOY_MARKER}"
  echo "recorded deploy marker ${sha}"
}

contains_service() {
  local needle="$1"
  shift
  local item
  for item in "$@"; do
    if [[ "${item}" == "${needle}" ]]; then
      return 0
    fi
  done
  return 1
}

split_deploy_groups() {
  local input=("$@")
  local svc
  CRITICAL=()
  WORKERS=()
  for svc in "${input[@]}"; do
    if contains_service "${svc}" "${CRITICAL_SERVICES[@]}"; then
      CRITICAL+=("${svc}")
    elif contains_service "${svc}" "${WORKER_SERVICES[@]}"; then
      WORKERS+=("${svc}")
    else
      CRITICAL+=("${svc}")
    fi
  done
}

compose_up_wait() {
  local services=("$@")
  "${COMPOSE[@]}" up -d --no-deps --wait --wait-timeout "${WAIT_TIMEOUT}" "${services[@]}"
}

rollback_built() {
  local services=("$@")
  local svc
  for svc in "${services[@]}"; do
    restore_predeploy "${svc}" || true
  done
}

deploy_services() {
  local services=("$@")
  local svc
  local built=()
  local critical=()
  local workers=()

  if [[ ${#services[@]} -eq 1 && "${services[0]}" == "ALL" ]]; then
    services=("${CRITICAL_SERVICES[@]}" "${WORKER_SERVICES[@]}" "${FRONTEND_EXTRA[@]}")
  fi

  if [[ ${#services[@]} -eq 0 ]]; then
    local from_sha="${FROM_SHA:-}"
    local to_sha="${TO_SHA:-HEAD}"
    if [[ -n "${from_sha}" && "${from_sha}" != "${to_sha}" ]]; then
      echo "Git advanced (${from_sha} -> ${to_sha}) but no mapped paths changed."
      echo "Rebuilding critical stack to sync API/UI with server HEAD."
      services=("${CRITICAL_SERVICES[@]}")
    elif [[ "${FORCE_CRITICAL_DEPLOY:-0}" == "1" ]]; then
      echo "No deploy marker and git unchanged; rebuilding critical stack."
      services=("${CRITICAL_SERVICES[@]}")
    else
      echo "No service image changes detected; skip rebuild."
      post_deploy_health api-gateway web || true
      return 0
    fi
  fi

  echo "Deploying services: ${services[*]}"

  # Tag current images before any recreate (build failure keeps old containers).
  for svc in "${services[@]}"; do
    case "${svc}" in
      redis|rabbitmq|postgres) ;;
      *) tag_predeploy "${svc}" ;;
    esac
  done

  # Build app images first. Failure here leaves running stack intact.
  local to_build=()
  for svc in "${services[@]}"; do
    case "${svc}" in
      redis|rabbitmq|postgres) ;;
      *) to_build+=("${svc}") ;;
    esac
  done

  if [[ ${#to_build[@]} -gt 0 ]]; then
    echo "Building: ${to_build[*]}"
    "${COMPOSE[@]}" build "${to_build[@]}"
    built=("${to_build[@]}")
  fi

  split_deploy_groups "${services[@]}"
  critical=("${CRITICAL[@]}")
  workers=("${WORKERS[@]}")

  if [[ ${#critical[@]} -gt 0 ]]; then
    echo "Recreating critical: ${critical[*]}"
    if ! compose_up_wait "${critical[@]}"; then
      echo "critical compose up failed — rolling back critical app images" >&2
      rollback_built "${built[@]}"
      exit 1
    fi
    if ! post_deploy_health "${critical[@]}"; then
      echo "critical health check failed — rolling back app images" >&2
      rollback_built "${built[@]}"
      "${COMPOSE[@]}" ps -a
      exit 1
    fi
  fi

  if [[ ${#workers[@]} -gt 0 ]]; then
    echo "Recreating workers (best effort): ${workers[*]}"
    local worker_built=()
    for svc in "${workers[@]}"; do
      if contains_service "${svc}" "${built[@]}"; then
        worker_built+=("${svc}")
      fi
    done
    if ! compose_up_wait "${workers[@]}"; then
      echo "warning: worker health wait failed; rolling back workers only" >&2
      rollback_built "${worker_built[@]}"
    fi
  fi

  record_deploy_sha
  echo "Deploy succeeded: ${services[*]}"
  "${COMPOSE[@]}" ps
}

SERVICES_STR="$(resolve_services "$@")"
# shellcheck disable=SC2206
SERVICES=(${SERVICES_STR})
deploy_services "${SERVICES[@]}"
