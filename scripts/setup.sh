#!/usr/bin/env bash
set -euo pipefail

echo "=== Campus Sync Phase-2 One-Command Setup ==="

if ! command -v node >/dev/null 2>&1; then
  echo "ERROR: Node.js is required (>= 22.0.0)." >&2
  exit 1
fi

NODE_MAJOR=$(node -p "process.versions.node.split('.')[0]")
if [ "$NODE_MAJOR" -lt 22 ]; then
  echo "ERROR: Node.js 22+ is required for built-in node:sqlite (found $(node -v))." >&2
  exit 1
fi

if [ ! -d "node_modules" ]; then
  echo "Installing dependencies..."
  npm install
else
  echo "Dependencies already installed (node_modules present)."
fi

if [ ! -f ".env" ] && [ -f ".env.example" ]; then
  cp .env.example .env
  echo "Created .env from .env.example (edit GEMINI_API_KEY / ADMIN_PASSCODE / SESSION_SECRET as needed)."
else
  echo "Keeping existing .env configuration."
fi

echo "Running TypeScript lint..."
npm run lint

echo "Building web client and Express SQLite server..."
npm run build

echo "Running automated unit and integration tests..."
npm test

echo "=== Setup complete ==="
echo "Start development server: npm run dev"
echo "Start production server:  npm start"
