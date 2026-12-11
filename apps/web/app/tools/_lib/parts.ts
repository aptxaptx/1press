'use client';

import type { ToolId, ToolTokens } from '@1press/tools/types';

/**
 * Tool outputs a visitor added to their system, kept in localStorage so the system exporter
 * can combine them without an account. Signed-in saves also go to tool_saves (P8-10).
 */
const KEY = 'op-system-parts';
/** Fired on window after every same-tab change; the storage event covers other tabs. */
const CHANGE_EVENT = 'op-system-parts-change';

export type Parts = Partial<Record<ToolId, { tokens: ToolTokens; at: string }>>;

export function parseParts(raw: string | null): Parts {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Parts) : {};
  } catch {
    return {};
  }
}

/** The raw stored string: a stable snapshot for useSyncExternalStore. */
export function readPartsRaw(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function readParts(): Parts {
  return parseParts(readPartsRaw());
}

function write(parts: Parts): void {
  window.localStorage.setItem(KEY, JSON.stringify(parts));
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function addPart(tool: ToolId, tokens: ToolTokens): void {
  const parts = readParts();
  parts[tool] = { tokens, at: new Date().toISOString() };
  write(parts);
}

export function removePart(tool: ToolId): void {
  const parts = readParts();
  delete parts[tool];
  write(parts);
}

/** Subscribe to part changes in this tab and others. Returns the unsubscribe function. */
export function subscribeParts(onChange: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === KEY) onChange();
  };
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener('storage', onStorage);
  };
}
