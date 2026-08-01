#!/bin/bash
# The Woodshed — Save Progress. Commits your practice data and pushes it to your
# private woodshed-data repo, so another machine can pull it down later.
set -u
cd "$(dirname "$0")" || { echo "Could not find the Woodshed folder."; read -r; exit 1; }

# Finder-launched shells have a thin PATH — make sure node & git are found.
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null 2>&1 && [ -s "$HOME/.nvm/nvm.sh" ]; then . "$HOME/.nvm/nvm.sh" >/dev/null 2>&1; fi

echo "──────────────────────────────────────────────"
echo "  Saving your Woodshed progress to the cloud…"
echo "──────────────────────────────────────────────"
echo
node scripts/sync-data.mjs save
code=$?
echo
if [ $code -eq 0 ]; then
  echo "✓ Progress saved and pushed. You can close this window."
else
  echo "⚠ Save hit a snag (exit $code) — see the messages above."
fi
echo
read -r -p "Press Return to close…"
