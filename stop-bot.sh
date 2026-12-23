#!/bin/bash
# Detiene y elimina el contenedor del bot. La sesión de WhatsApp (volumen) se conserva.
# Con "source" se relanza en un proceso aparte: así un error no cierra la terminal (ni la sesión SSH).
if [[ "${BASH_SOURCE[0]}" != "$0" ]]; then
  bash "${BASH_SOURCE[0]}" "$@"
  return $?
fi
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"

export DOCKER_BUILDKIT=1

echo "🛑 Deteniendo contenedores de Docker Compose..."
docker compose down || true

echo "🧹 Limpiando cache de build..."
docker builder prune -f

echo "🧹 Eliminando imágenes dangling (no usadas)..."
docker image prune -f

echo "✅ Bot detenido y cache limpiado correctamente (la sesión de WhatsApp se conserva)"
