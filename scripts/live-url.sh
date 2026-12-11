#!/usr/bin/env bash
# Point the 15-second capture loop at the page being worked on: scripts/live-url.sh /library
set -eu
cd "$(dirname "$0")/.."
p="${1:-/}"
case "$p" in http*) url="$p" ;; *) url="http://localhost:3000/${p#/}" ;; esac
mkdir -p docs
printf '%s\n' "$url" > docs/LIVE_URL
echo "LIVE_URL -> $url"
