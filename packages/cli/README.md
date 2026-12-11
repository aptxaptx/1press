# 1press

Taste, in one press. Search the 1press library of real-world UI, pull a design system into your repo as `tokens.css` and a `CLAUDE.md` section, and check your UI code against the 1press taste standard.

No sign-up needed for public items. Node 24 or newer (see `docs/STACK.md`).

```sh
npx 1press search dark pricing page with yearly toggle
npx 1press pull linear-inspired
npx 1press check app/page.tsx
```

## Commands

### search

```sh
1press search <query...> [--type screens|patterns|systems] [--limit 10] [--json]
```

Lists screens (default), curated patterns or design systems, each with a link and the credit for who made it.

### pull

```sh
1press pull <system> [--dir .] [--format css] [--no-claude-md]
1press pull --mine
```

Writes the system's tokens into `--dir` (`tokens.css` by default) and adds or refreshes a section in `CLAUDE.md` between these markers:

```md
<!-- 1press:start -->
...
<!-- 1press:end -->
```

The rest of `CLAUDE.md` is left as it was, so you can run `pull` again to update. Other formats: `json`, `tailwind`, `shadcn`, `react-native`, `figma`, `claude-md` (only the CLAUDE.md section) and `cursorrules`. Every file keeps its credit line linking back to the system on 1press.

`--mine` pulls your active workspace system and needs an API key.

### pattern

```sh
1press pattern <slug> [--tool claude-code|cursor|lovable|v0|bolt|replit] [--json]
```

Prints only the prompt, so you can pipe it: `1press pattern stripe-pricing-toggle | pbcopy`.

### check

```sh
1press check <file...> [--roast] [--min 70] [--json]
cat page.tsx | 1press check -
```

Scores HTML, CSS, JSX, TSX or Tailwind, lists the marks by severity with a fix and a lesson for each, and prints a prompt that fixes them. With `--min`, exits with code 1 when any score is lower, which suits CI. Your code is not stored.

### press

```sh
1press press <url> [--taste linear] [--wait 45]
```

Press my app from the terminal: captures a public page, scores it, reprints it in the chosen taste and prints the score, the top marks, a prompt and the result page. Three free presses a day without a key.

## Options and environment

| Option | Environment | Default |
| --- | --- | --- |
| `--key <key>` | `ONEPRESS_API_KEY` | none (anonymous, lower rate limit) |
| `--api <url>` | `ONEPRESS_API_URL` | `https://mcp.1press.com` |
| `--no-color` | `NO_COLOR` | color only on a terminal |

Create a free API key at https://1press.com/me/keys for higher limits and `pull --mine`.

Exit codes: 0 done, 1 failed (network, API error, or a score below `--min`), 2 wrong usage.

## Also in your AI tool

The same library is available as an MCP server, so Claude, Cursor and others can search it directly:

```sh
claude mcp add --transport http 1press https://mcp.1press.com/mcp
```

Docs: https://1press.com/docs/cli
