#!/usr/bin/env bash
# run-lanes.sh: run the five parallel lanes from CLAUDE.md section 41.
# Each lane loops headless Claude sessions in its own worktree until docs/lanes/<lane>.DONE exists.
set -u
cd "$(dirname "$0")"
ROOT="$(pwd)"
LANES_DIR="$(dirname "$ROOT")/1press-lanes"
mkdir -p "$LANES_DIR" logs/lanes

lane_loop() {
  lane="$1"; port="$2"; dir="$LANES_DIR/$lane"
  [ -d "$dir" ] || git -C "$ROOT" worktree add -q "$dir" -b "lane/$lane" main
  cp -n "$ROOT/.env" "$dir/.env" 2>/dev/null
  prompt="You are the $lane lane of the 1press build. Read CLAUDE.md section 41 first: it overrides the phase order. Your worktree is $dir on branch lane/$lane; your dev port is $port. Work only on tasks tagged [lane: $lane] in docs/PROGRESS.md. Your checklist and notes live in docs/lanes/$lane.md (create it from those tasks if missing, then pick up at the first unchecked task). Before each task run git merge --no-edit main. Follow every rule in section 41 and the quality bar of the rest of CLAUDE.md, using subagents for independent workstreams. Never stop to ask; choose defaults and record them. Before context fills, write exact next steps in docs/lanes/$lane.md and commit. When all your tasks are ticked, write docs/lanes/$lane.DONE, commit, and stop."
  i=0
  until [ -f "$dir/docs/lanes/$lane.DONE" ]; do
    (cd "$dir" && claude -p "$prompt" --dangerously-skip-permissions > "$ROOT/logs/lanes/$lane-$i.log" 2>&1)
    i=$((i+1)); sleep 10
    if [ "$i" -gt 150 ]; then echo "$lane stopped after 150 sessions"; break; fi
  done
  echo "$lane lane finished"
}

lane_loop engine 3001 &
lane_loop mcp 3002 &
lane_loop press 3003 &
lane_loop tools 3004 &
lane_loop community 3005 &
lane_loop sources 3007 &
wait
echo "all lanes finished"
