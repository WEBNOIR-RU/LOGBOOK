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
#   DEPLOY_HEALTH_URL     default: http://127.0.0.1:${PROD_GATEWAY_PORT:-8000}/health
#   DEPLOY_WEB_HEALTH_URL default: http://127.0.0.1:${PROD_WEB_PORT:-80}/health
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
  --profile web
)

WAIT_TIMEOUT="${DEPLOY_WAIT_TIMEOUT:-180}"
GATEWAY_PORT="${PROD_GATEWAY_PORT:-8000}"
WEB_PORT="${PROD_WEB_PORT:-80}"
HEALTH_URL="${DEPLOY_HEALTH_URL:-http://127.0.0.1:${GATEWAY_PORT}/health}"
WEB_HEALTH_URL="${DEPLOY_WEB_HEALTH_URL:-http://127.0.0.1:${WEB_PORT}/health}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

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

post_deploy_health() {
  local services=("$@")
  local need_gateway=0
  local need_web=0
  local svc

  for svc in "${services[@]}"; do
    case "${svc}" in
      api-gateway|core-api|ALL) need_gateway=1 ;;
      web|ALL) need_web=1 ;;
    esac
  done

  if [[ "${need_gateway}" -eq 1 ]]; then
    wait_http "${HEALTH_URL}" "gateway health"
  fi
  if [[ "${need_web}" -eq 1 ]]; then
    wait_http "${WEB_HEALTH_URL}" "web health"
  fi
}

deploy_services() {
  local services=("$@")
  local svc
  local built=()

  if [[ ${#services[@]} -eq 1 && "${services[0]}" == "ALL" ]]; then
    services=(redis rabbitmq postgres core-api api-gateway transcription llm telegram-bot notifications web)
  fi

  if [[ ${#services[@]} -eq 0 ]]; then
    echo "No service image changes detected; skip rebuild."
    post_deploy_health api-gateway web || true
    return 0
  fi

  echo "Deploying services: ${services[*]}"

  # Tag current images before any recreate (build failure keeps old containers).
  for svc in "${services[@]}"; do
    case "${svc}" in
      redis|rabbitmq|postgres)
        # Upstream images — no local build tag dance.
        ;;
      *)
        tag_predeploy "${svc}"
        ;;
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

  # Recreate (infra first if present).
  echo "Recreating: ${services[*]}"
  "${COMPOSE[@]}" up -d --no-deps --wait --wait-timeout "${WAIT_TIMEOUT}" "${services[@]}" \
    || {
      echo "compose up failed — rolling back built services" >&2
      for svc in "${built[@]}"; do
        restore_predeploy "${svc}" || true
      done
      exit 1
    }

  if ! post_deploy_health "${services[@]}"; then
    echo "health check failed — rolling back built services" >&2
    for svc in "${built[@]}"; do
      restore_predeploy "${svc}" || true
    done
    "${COMPOSE[@]}" ps -a
    exit 1
  fi

  echo "Deploy succeeded: ${services[*]}"
  "${COMPOSE[@]}" ps
}

SERVICES_STR="$(resolve_services "$@")"
# shellcheck disable=SC2206
SERVICES=(${SERVICES_STR})
deploy_services "${SERVICES[@]}"
