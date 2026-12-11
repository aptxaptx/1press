import { describe, expect, it } from 'vitest';
import { CLIENTS, MCP_URL } from '../src/clients';

describe('CLIENTS', () => {
  it('covers the major editors and points at the public MCP', () => {
    const ids = CLIENTS.map((c) => c.id);
    expect(ids).toContain('claude-code');
    expect(ids).toContain('cursor');
    expect(ids).toContain('chatgpt');
    expect(CLIENTS.every((c) => c.mcp.includes('mcp') || c.mcp === MCP_URL)).toBe(true);
    expect(MCP_URL).toMatch(/^https:\/\/mcp\.1press\.com\/mcp$/);
  });
});
