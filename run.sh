#!/usr/bin/env bash
# run.sh: build 1press end to end with no human input,
# and screenshot the site every 15 seconds for the time capsule.
set -u
cd "$(dirname "$0")"
mkdir -p docs logs timemachine/frames
npx -y playwright@1.49.1 install --with-deps chromium > logs/playwright-install.log 2>&1

capture() {
  last=""
  while [ ! -f docs/REPORT.md ]; do
    url="http://localhost:3000"
    [ -s docs/LIVE_URL ] && url="$(head -n1 docs/LIVE_URL)"
    f="timemachine/frames/$(date -u +%Y%m%dT%H%M%SZ).png"
    if npx -y playwright@1.49.1 screenshot --viewport-size=1280,800 --wait-for-timeout=800 "$url" "$f" > /dev/null 2>&1; then
      h="$(md5sum "$f" | cut -d' ' -f1)"
      if [ "$h" = "$last" ]; then rm -f "$f"; else last="$h"; echo "$f $url" >> timemachine/frames/index.txt; fi
    fi
    sleep 15
  done
}
capture &
CAP=$!
trap 'kill $CAP 2>/dev/null' EXIT

if [ ! -f docs/PROGRESS.md ]; then
  claude -p "$(cat MASTER_PROMPT.md)" --dangerously-skip-permissions > logs/session-0.log 2>&1
fi
i=$(ls logs/session-*.log 2>/dev/null | wc -l | tr -d ' ')
until [ -f docs/REPORT.md ]; do
  claude -p "continue: read docs/PROGRESS.md and keep building until every phase in section 34 is done and docs/REPORT.md is written. You are the main lane: follow CLAUDE.md section 41 (merge lane/* branches after every task). Keep the open-source skill, MCP docs and CONTRIBUTING.md current. Keep the dev server on port 3000 and docs/LIVE_URL current." --dangerously-skip-permissions > "logs/session-$i.log" 2>&1
  i=$((i+1))
  sleep 10
  if [ "$i" -gt 300 ]; then echo "stopped after 300 sessions"; break; fi
done

# final time-lapse of every frame, 10 frames per second
if command -v ffmpeg > /dev/null && ls timemachine/frames/*.png > /dev/null 2>&1; then
  ffmpeg -y -framerate 10 -pattern_type glob -i 'timemachine/frames/*.png' \
    -vf "scale=1280:-2,format=yuv420p" -c:v libx264 -preset veryfast timemachine/full-build.mp4 > logs/timelapse.log 2>&1
fi
echo "1press build finished. See docs/REPORT.md and timemachine/full-build.mp4"
