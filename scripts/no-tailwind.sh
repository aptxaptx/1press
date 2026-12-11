#!/usr/bin/env bash
# Fails if Tailwind or a utility CSS framework appears in the codebase (CLAUDE.md section 28).
cd "$(dirname "$0")/.."
hits=$(grep -rIl --include=package.json --include='*.css' --include='*.mjs' --include='*.ts' --include='*.tsx' -E 'tailwindcss|@tailwind|unocss|windicss' apps packages e2e 2>/dev/null | grep -v node_modules | grep -v '/.next/' | grep -v 'no-tailwind' | grep -v 'exporters' || true)
if [ -n "$hits" ]; then echo "Tailwind found in:"; echo "$hits"; exit 1; fi
echo "no-tailwind: ok"
