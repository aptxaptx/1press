# 1press browser extension

Save any site to 1press and see its Taste DNA: palette, type, rhythm, a one-line summary and a taste score. Manifest V3, Chrome 120 and later (and other Chromium browsers).

## Permissions

| Permission                          | Why                                                                                                                                                                                       |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `activeTab`                         | Read the URL of the current tab, and only after you click the 1press button. Nothing is read before that, and nothing in the background.                                                  |
| `https://1press.com/*` (host)       | Fetch the Taste DNA card from the 1press API. This is the only site the extension talks to.                                                                                              |

Not requested, on purpose:

- No content scripts and no broad host permissions: the extension never reads or changes the pages you visit. The Taste DNA is measured by 1press from the public home page, not from your browser.
- No `tabs`: `activeTab` already gives the active tab's URL at the moment you click.
- No `storage`, `history`, `cookies` or `scripting`: nothing is kept between clicks, and requests go out without your cookies (`credentials: 'omit'`).
- No background service worker.

"Save to 1press" opens `https://1press.com/submit?url=<page>` in a new tab, where you confirm the submission on the site. Opening a tab needs no permission.

## What the popup does

1. Reads the active tab's URL and turns it into a domain (`www.stripe.com/pricing` becomes `stripe.com`). Browser pages, files, localhost and raw IP addresses get "1press can only read public websites." and no request is sent.
2. Calls `GET /api/press/dna/<domain>`. A card on hand is shown at once. A missing card is queued by loading `/dna/<domain>` once, then the API is polled until the card is done (about ten seconds), failed, or slow.
3. Shows the card, a "Save to 1press" primary action, a link to the full card on 1press.com, and the credit line.

Server values are always written as text; colors are only applied after they match `#rgb` or `#rrggbb`.

The popup also accepts `popup.html?url=<site>`. The page is not web accessible, so only the extension can open it; tests use it to drive the popup without a real active tab.

## Build and load

```sh
corepack pnpm --filter @1press/extension build      # dist/, pointed at https://1press.com
ONEPRESS_BASE=http://localhost:3000 corepack pnpm --filter @1press/extension build   # a local site
```

`ONEPRESS_BASE` sets the API origin and the only host permission. It must be https, or http on localhost.

Load it: open `chrome://extensions`, turn on Developer mode, choose "Load unpacked" and pick `apps/extension/dist`.

## Store package

```sh
corepack pnpm --filter @1press/extension zip   # artifacts/1press-extension-<version>.zip
```

The zip script refuses a build that is not pointed at https://1press.com. The version comes from package.json.

## Tests

```sh
corepack pnpm --filter @1press/extension test   # vitest: URL and domain parsing, the API client
corepack pnpm --filter @1press/extension e2e    # build, then Playwright loads dist/ in Chromium
```

The Playwright test launches Chromium (new headless mode, `channel: 'chromium'`) with `--load-extension`, opens `chrome-extension://<id>/popup.html?url=…`, and mocks https://1press.com with `context.route`, so it needs no server or network. It covers the card, Save, a missing card being queued, a done card without fields, browser pages, an unreachable server with retry, and light and dark screenshots. On macOS, Chromium cannot start inside the Claude Code sandbox; run it outside.
