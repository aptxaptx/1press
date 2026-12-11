#!/usr/bin/env bash
# supervise.sh: keep run.sh (main) and run-lanes.sh alive until the product is complete.
set -u
cd "$(dirname "$0")"
lanes_done() { for l in engine mcp press tools community; do [ -f "../1press-lanes/$l/docs/lanes/$l.DONE" ] || [ -f "docs/lanes/$l.DONE" ] || return 1; done; }
while :; do
  if [ -f docs/REPORT.md ] && lanes_done; then
    echo "$(date) build complete, iterating"
    mkdir -p docs/iterations
    for n in $(seq 1 10); do
      [ -f docs/iterations/DONE ] && break
      [ -f "docs/iterations/round-$n.md" ] && continue
      claude -p "Iteration round $n. Follow CLAUDE.md section 42 exactly. Write docs/iterations/round-$n.md when the round is done (or docs/iterations/DONE if nothing above nit level is left). Keep the dev server on port 3000 and docs/LIVE_URL current." --dangerously-skip-permissions > "logs/iterate-$n.log" 2>&1
      sleep 10
    done
    echo "$(date) iteration finished"; touch docs/iterations/FINISHED; break
  fi
  if ! lanes_done && ! pgrep -f "bash run-lanes.sh" > /dev/null; then
    echo "$(date) restarting lanes"; nohup bash run-lanes.sh >> logs/lanes.out 2>&1 < /dev/null &
  fi
  if [ ! -f docs/REPORT.md ] && ! pgrep -f "bash run.sh" > /dev/null; then
    echo "$(date) restarting main"; nohup bash run.sh >> logs/run.out 2>&1 < /dev/null &
  fi
  if ! curl -s -o /dev/null localhost:3000; then
    echo "$(date) restarting dev server"; (cd apps/web && nohup npx next dev -p 3000 >> ../../logs/dev.log 2>&1 < /dev/null &)
  fi
  sleep 120
done
