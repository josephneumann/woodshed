#!/bin/bash
# ============================================================
#  The Woodshed — one-click launcher (macOS).
#  Double-click this (or its Desktop shortcut) to turn the app on.
#  It starts the local server if needed, then opens your browser.
#  This Terminal window IS the server — close it to turn the app off.
# ============================================================
set -u

# --- work from the repo folder, wherever this file lives -----------------
cd "$(dirname "$0")" || { echo "Could not find the Woodshed folder."; read -r; exit 1; }

PORT=5173
URL="http://localhost:${PORT}/tools/index.html"

port_up() { lsof -nP -iTCP:"${PORT}" -sTCP:LISTEN >/dev/null 2>&1; }

# --- already running? just open the browser, no duplicate server ---------
if port_up; then
  echo "The Woodshed is already running — opening it in your browser..."
  open "$URL"
  sleep 1
  exit 0
fi

# --- locate node (Finder-launched shells often have a thin PATH) ---------
export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.nvm/versions/node/*/bin:$PATH"
if ! command -v node >/dev/null 2>&1; then
  # try nvm's default if present
  [ -s "$HOME/.nvm/nvm.sh" ] && . "$HOME/.nvm/nvm.sh" >/dev/null 2>&1
fi
if ! command -v node >/dev/null 2>&1; then
  echo
  echo "  Could not find Node.js on this Mac."
  echo "  Install Node 20+ from https://nodejs.org  then run this again."
  echo
  read -r -p "Press Return to close..."
  exit 1
fi

# --- first run / fresh clone: install dependencies (also seeds student/) --
if [ ! -d "node_modules/vite" ]; then
  echo "Installing dependencies — this only happens once, give it a minute..."
  if ! npm install; then
    echo
    echo "  Dependency install failed — see the messages above."
    read -r -p "Press Return to close..."
    exit 1
  fi
fi

# --- ensure the practice workspace exists (postinstall can get skipped) ---
if [ ! -d "student" ]; then
  echo "Setting up your practice workspace..."
  npm run setup || echo "  (workspace seeding hit a snag — the app will still start)"
fi

# --- open the browser once the server is up (in the background) ----------
(
  for _ in $(seq 1 30); do
    if port_up; then break; fi
    sleep 1
  done
  open "$URL"
) &

# --- become the server: this window hosts it; close the window to stop ---
echo "Starting The Woodshed server..."
echo "Leave this window open while you play. Close it (or press Ctrl-C) to turn the app off."
echo
exec npm run dev
