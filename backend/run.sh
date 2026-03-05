#!/usr/bin/env bash
# Run the FastAPI backend. Uses .venv if present.
set -e
cd "$(dirname "$0")"
if [ -d .venv ]; then
  source .venv/bin/activate
fi
exec python3 -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
