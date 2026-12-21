#!/bin/sh
# Starts Cheevo Studio in the background and opens its window (the installed app if you installed it, else a tab). Stop it from the Setup tab.
# To watch its messages instead, run:  node server.js
cd "$(dirname "$0")"
node launcher.js --open || exit 1
