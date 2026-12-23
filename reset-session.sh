#!/bin/bash
# ⚠️ BORRA la sesión de WhatsApp y levanta el bot para escanear un QR nuevo.
# Úsalo solo si la sesión quedó inválida ("logged out") o quieres vincular otro número.
# Con "source" se relanza en un proceso aparte: así un error no cierra la terminal (ni la sesión SSH).
if [[ "${BASH_SOURCE[0]}" != "$0" ]]; then
  bash "${BASH_SOURCE[0]}" "$@"
  return $?
fi
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"

VOLUME_NAME="bot_whatsapp_whatsapp_auth"
CONFIRMATION="BORRAR"

echo "🧨 Esto borra la sesión de WhatsApp (volumen $VOLUME_NAME)."
echo "   Habrá que escanear el QR de nuevo desde el teléfono."
read -r -p "Escribe $CONFIRMATION para continuar: " ANSWER
if [ "$ANSWER" != "$CONFIRMATION" ]; then
  echo "❎ Cancelado: no se borró nada."
  exit 1
fi

echo "🛑 Deteniendo el bot..."
docker compose down || true

echo "🧨 Eliminando volumen de sesión..."
docker volume rm "$VOLUME_NAME" || true

echo "🔨 Levantando el bot..."
docker compose up --build -d bot

echo "📱 Escanea el QR que aparece a continuación (Ctrl+C para salir de los logs):"
docker compose logs -f --tail 100 bot
