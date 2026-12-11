import { describe, expect, it } from 'vitest';
import { authorized, handleCheck, MAX_CODE } from '../app/api/mcp/check/handler';

describe('internal check route for the MCP', () => {
  it('scores code with the site checker and returns a fix prompt', () => {
    const r = handleCheck({
      code: '<button style="outline:none;font-size:13px">🚀 Go</button>',
      roast: true,
    });
    expect(r.status).toBe(200);
    expect(typeof r.body.score).toBe('number');
    expect((r.body.marks as unknown[]).length).toBeGreaterThan(0);
    expect(r.body.prompt).toContain('1press taste standard');
    expect(r.body.roast).toBeTruthy();
    expect(r.body.engine).toBe('full');
  });

  it('rejects empty and oversized input', () => {
    expect(handleCheck({ code: '   ' }).status).toBe(400);
    expect(handleCheck({ code: 'a'.repeat(MAX_CODE + 1) }).status).toBe(413);
    expect(handleCheck({}).status).toBe(400);
  });

  it('needs the internal token in production', () => {
    expect(authorized('Bearer s3cret', 's3cret', true)).toBe(true);
    expect(authorized('Bearer nope', 's3cret', true)).toBe(false);
    expect(authorized(null, undefined, true)).toBe(false);
    expect(authorized(null, undefined, false)).toBe(true);
  });
});
