'use client';

import type { ToolId, ToolTokens } from '@1press/tools/types';

/**
 * Tool outputs a visitor added to their system, kept in localStorage so the system exporter
 * can combine them without an account. Signed-in saves also go to tool_saves (P8-10).
 */
const KEY = 'op-system-parts';

export type Parts = Partial<Record<ToolId, { tokens: ToolTokens; at: string }>>;

export function readParts(): Parts {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Parts) : {};
  } catch {
    return {};
  }
}

export function addPart(tool: ToolId, tokens: ToolTokens): void {
  const parts = readParts();
  parts[tool] = { tokens, at: new Date().toISOString() };
  window.localStorage.setItem(KEY, JSON.stringify(parts));
}

export function removePart(tool: ToolId): void {
  const parts = readParts();
  delete parts[tool];
  window.localStorage.setItem(KEY, JSON.stringify(parts));
}
