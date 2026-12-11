/** The 1press origin, set by scripts/build.mjs (ONEPRESS_BASE, default https://1press.com). */
declare const __ONEPRESS_BASE__: string;

/** The one chrome.* call the popup makes. Kept local so the package needs no @types/chrome. */
declare namespace chrome.tabs {
  interface Tab {
    url?: string;
  }
  function query(info: { active: boolean; currentWindow: boolean }): Promise<Tab[]>;
}
