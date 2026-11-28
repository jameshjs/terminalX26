#!/usr/bin/env bash
set -euo pipefail

DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$DIR"

echo "Starting VoiceArchitect 3D backend on http://127.0.0.1:8765 ..."
"$DIR/.venv/bin/python" -m uvicorn backend.app:app --host 127.0.0.1 --port 8765 &
BACKEND_PID=$!

cleanup() {
  kill "$BACKEND_PID" 2>/dev/null || true
}
trap cleanup EXIT

echo "Starting VoiceArchitect 3D webapp on http://127.0.0.1:5173 ..."
cd "$DIR/frontend"
npm run dev
