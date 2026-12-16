#!/bin/sh
# Starts Cheevo Studio in the background and opens it in your browser. Stop it from the Setup tab.
# To watch its messages instead, run:  node server.js
cd "$(dirname "$0")"
node launcher.js || exit 1
(xdg-open http://localhost:4747 || open http://localhost:4747) >/dev/null 2>&1 &
