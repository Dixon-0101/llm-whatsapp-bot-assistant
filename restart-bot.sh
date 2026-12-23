#!/bin/bash
# Rebuild the bot image and start it again. The WhatsApp session (volume) is kept.
# With "source" it relaunches in a separate process: an error won't close the terminal (or SSH session).
if [[ "${BASH_SOURCE[0]}" != "$0" ]]; then
  bash "${BASH_SOURCE[0]}" "$@"
  return $?
fi
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"

export DOCKER_BUILDKIT=1
SERVICE_NAME="bot"

echo "🛑 Stopping service $SERVICE_NAME..."
docker compose stop "$SERVICE_NAME" || true

echo "🧹 Removing old container $SERVICE_NAME..."
docker compose rm -f "$SERVICE_NAME" || true

echo "🧹 Cleaning build cache (builder)..."
docker builder prune -f

echo "🧹 Removing dangling images (unused)..."
docker image prune -f

echo "🔨 Rebuilding and starting $SERVICE_NAME..."
docker compose up --build -d "$SERVICE_NAME"

echo "✅ Service $SERVICE_NAME started"
echo "👉 Check logs (and the QR code the first time): ./logs-bot.sh"
