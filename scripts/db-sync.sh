#!/usr/bin/env bash
set -euo pipefail

# ==========================================
# CloudPulse — PostgreSQL Backup & Sync
# Usage: ./scripts/db-sync.sh <source_container> <target_container>
# Example: ./scripts/db-sync.sh cloudpulse-db cloudpulse-green-db
# ==========================================

SRC_CONTAINER="${1:-cloudpulse-db}"
TGT_CONTAINER="${2:-}"
DB_USER="${DB_USER:-postgres}"
DB_NAME="${DB_NAME:-cloudpulse}"
BACKUP_DIR="./backups"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
DUMP_FILE="${BACKUP_DIR}/${DB_NAME}_${TIMESTAMP}.sql"

mkdir -p "${BACKUP_DIR}"

echo "[1/3] Dumping database '${DB_NAME}' from '${SRC_CONTAINER}'..."
docker exec -t "${SRC_CONTAINER}" pg_dump -U "${DB_USER}" -d "${DB_NAME}" --clean --if-exists > "${DUMP_FILE}"
echo "      Backup saved: ${DUMP_FILE}"

echo "[2/3] Verifying row count in source '${SRC_CONTAINER}'..."
docker exec -i "${SRC_CONTAINER}" psql -U "${DB_USER}" -d "${DB_NAME}" -c "SELECT COUNT(*) AS source_orders FROM orders;"

if [[ -n "${TGT_CONTAINER}" ]]; then
  echo "[3/3] Restoring dump into target '${TGT_CONTAINER}'..."
  docker exec -i "${TGT_CONTAINER}" psql -U "${DB_USER}" -d "${DB_NAME}" < "${DUMP_FILE}"
  echo "      Verifying row count in target '${TGT_CONTAINER}'..."
  docker exec -i "${TGT_CONTAINER}" psql -U "${DB_USER}" -d "${DB_NAME}" -c "SELECT COUNT(*) AS target_orders FROM orders;"
  echo "SYNC COMPLETE!"
else
  echo "[3/3] No target container specified. Backup-only mode complete."
fi