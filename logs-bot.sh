#!/bin/bash
# Muestra los logs del bot en vivo. La primera vez aquí aparece el QR para vincular WhatsApp.
# Ctrl+C solo cierra la vista; el bot sigue corriendo.
# Con "source" se relanza en un proceso aparte: así un error no cierra la terminal (ni la sesión SSH).
if [[ "${BASH_SOURCE[0]}" != "$0" ]]; then
  bash "${BASH_SOURCE[0]}" "$@"
  return $?
fi
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"

TAIL_LINES=${1:-100}

docker compose logs -f --tail "$TAIL_LINES" bot
