#!/usr/bin/env bash
# Main lane: tick tasks in docs/PROGRESS.md that lanes ticked in docs/lanes/<lane>.md (section 41).
cd "$(dirname "$0")/.."
for l in engine mcp press tools community design sources; do
  grep -oE '^- \[x\] P[0-9]+-[0-9]+' "docs/lanes/$l.md" 2> /dev/null | awk '{print $3}'
done | sort -u | while read -r t; do sed -i '' "s/^- \[ \] $t /- [x] $t /" docs/PROGRESS.md; done
echo "open: $(grep -c '^- \[ \]' docs/PROGRESS.md)"
