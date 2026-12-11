#!/usr/bin/env bash
# Fails if 1press itself uses Tailwind or a utility CSS framework (CLAUDE.md section 28).
# Exporters may emit Tailwind config for users as strings; only real use counts:
# dependencies, CSS directives, module imports and config files.
cd "$(dirname "$0")/.."
FW='tailwindcss|@tailwindcss/[a-z-]+|unocss|windicss'
SRC=(apps packages e2e)
skip() { grep -v node_modules | grep -v '/.next' | grep -v '/dist/' ; }
deps=$(grep -rIlE --include=package.json "\"($FW)\"[[:space:]]*:" "${SRC[@]}" package.json 2> /dev/null | skip)
css=$(grep -rIlE --include='*.css' "@tailwind|@import[[:space:]]+['\"]($FW)" "${SRC[@]}" 2> /dev/null | skip)
# JSDoc type hints inside emitted config strings ("@type {import('tailwindcss')...}") are not imports.
imports=$(grep -rIHE --include='*.ts' --include='*.tsx' --include='*.mjs' --include='*.js' --include='*.cjs' \
  "(from[[:space:]]+|require\(|import\()['\"]($FW)['\"/]" "${SRC[@]}" 2> /dev/null | skip \
  | grep -v '@type {import(' | cut -d: -f1)
configs=$(find "${SRC[@]}" . -maxdepth 4 \( -name 'tailwind.config.*' -o -name 'uno.config.*' \) 2> /dev/null | skip)
hits=$(printf '%s\n' "$deps" "$css" "$imports" "$configs" | grep -v '^$' | sort -u)
if [ -n "$hits" ]; then echo "Tailwind found in:"; echo "$hits"; exit 1; fi
echo "no-tailwind: ok"
