import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { approvalUrl, readRequest, sign, verify } from '../app/oauth/_lib';

const exp = () => Math.floor(Date.now() / 1000) + 60;

describe('OAuth consent hand-off', () => {
  it('uses the same signature format as the Rust service', () => {
    const t = sign('Jefe', { a: 1, exp: exp() });
    const [payload, mac] = t.split('.');
    expect(mac).toBe(createHmac('sha256', 'Jefe').update(payload!).digest('base64url'));
    expect(verify('Jefe', t)?.a).toBe(1);
    expect(verify('other', t)).toBeNull();
    expect(verify('Jefe', sign('Jefe', { exp: 1 }))).toBeNull();
  });

  it('reads only signed requests and signs approvals back to the MCP service', () => {
    const req = sign('s', {
      typ: 'req',
      client_name: 'Claude Code',
      redirect_uri: 'http://localhost:6274/cb',
      scope: 'read',
      exp: exp(),
    });
    expect(readRequest('s', req)).toEqual({
      clientName: 'Claude Code',
      redirectHost: 'localhost:6274',
      scope: 'read',
    });
    expect(readRequest('x', req)).toBeNull();
    expect(readRequest('s', sign('s', { typ: 'approval', exp: exp() }))).toBeNull();

    const url = new URL(approvalUrl('s', req, { userId: 'u1' }));
    expect(url.origin + url.pathname).toBe('http://localhost:3002/oauth/approve');
    const a = verify('s', url.searchParams.get('approval')!);
    expect(a).toMatchObject({ typ: 'approval', request: req, user_id: 'u1' });
    const d = verify(
      's',
      new URL(approvalUrl('s', req, { denied: true })).searchParams.get('approval')!,
    );
    expect(d).toMatchObject({ denied: true });
  });
});
