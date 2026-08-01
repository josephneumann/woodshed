#!/bin/bash
# The Woodshed — Load Progress. Pulls the latest practice data from your private
# woodshed-data repo (e.g. changes you saved on another machine).
set -u
cd "$(dirname "$0")" || { echo "Could not find the Woodshed folder."; read -r; exit 1; }

# Finder-launched shells have a thin PATH — make sure node & git are found.
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null 2>&1 && [ -s "$HOME/.nvm/nvm.sh" ]; then . "$HOME/.nvm/nvm.sh" >/dev/null 2>&1; fi

echo "──────────────────────────────────────────────"
echo "  Loading the latest Woodshed progress…"
echo "──────────────────────────────────────────────"
echo
node scripts/sync-data.mjs load
code=$?
echo
if [ $code -eq 0 ]; then
  echo "✓ Up to date. Refresh the app in your browser to see it."
else
  echo "⚠ Load hit a snag (exit $code) — see the messages above."
  echo "  (If it mentions diverged history, you have local changes to Save first.)"
fi
echo
read -r -p "Press Return to close…"
