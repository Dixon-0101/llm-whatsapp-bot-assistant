#!/bin/bash
# Corre las pruebas de integración contra un PostgreSQL desechable en Docker.
# El contenedor se borra al terminar, pase lo que pase.
# Con "source" se relanza en un proceso aparte: así un error no cierra la terminal (ni la sesión SSH).
if [[ "${BASH_SOURCE[0]}" != "$0" ]]; then
  bash "${BASH_SOURCE[0]}" "$@"
  return $?
fi
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

CONTAINER_NAME="bot-whatsapp-test-db"
POSTGRES_IMAGE="postgres:17.6-alpine3.21"
HOST_PORT=55432
PASSWORD="test-only"
MAX_WAIT_SECONDS=30

cleanup() {
  docker rm -f "$CONTAINER_NAME" >/dev/null 2>&1 || true
}
trap cleanup EXIT
cleanup

echo "🐘 Levantando PostgreSQL de pruebas..."
docker run -d --name "$CONTAINER_NAME" \
  -e POSTGRES_PASSWORD="$PASSWORD" -e POSTGRES_DB=bot_whatsapp_test \
  -p "127.0.0.1:$HOST_PORT:5432" "$POSTGRES_IMAGE" >/dev/null

for _ in $(seq "$MAX_WAIT_SECONDS"); do
  if docker exec "$CONTAINER_NAME" pg_isready -U postgres -d bot_whatsapp_test >/dev/null 2>&1; then
    break
  fi
  sleep 1
done

echo "🧪 Corriendo pruebas de integración..."
TEST_DATABASE_URL="postgres://postgres:$PASSWORD@127.0.0.1:$HOST_PORT/bot_whatsapp_test" \
  npx vitest run --config vitest.integration.config.ts
