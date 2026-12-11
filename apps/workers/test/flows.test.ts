import { describe, expect, it } from 'vitest';
import { detectFlows, stepNote, type FlowPage } from '../src/flows/detect';

const u = (p: string) => `https://acme.com${p}`;
const page = (path: string, pageType: string, links: string[]): FlowPage => ({
  url: u(path),
  pageType,
  links: links.map(u),
});

describe('flow detection', () => {
  const graph: FlowPage[] = [
    page('/', 'home', ['/features', '/pricing', '/login', '/signup', '/docs']),
    page('/pricing', 'pricing', ['/signup', '/contact']),
    page('/features', 'features', ['/customers', '/signup']),
    page('/customers', 'customers', []),
    page('/signup', 'sign-up', ['/login']),
    page('/login', 'sign-in', []),
    page('/contact', 'contact', []),
    page('/docs', 'docs', ['/docs/start']),
    page('/docs/start', 'docs', []),
  ];

  it('finds ordered flows of 3 steps with types and notes', () => {
    const flows = detectFlows(graph, { maxFlows: 10 });
    expect(flows[0]).toMatchObject({
      flowType: 'sign-up',
      urls: [u('/'), u('/pricing'), u('/signup')],
    });
    for (const f of flows) {
      expect(f.urls.length).toBeGreaterThanOrEqual(3);
      expect(f.stepNotes).toHaveLength(f.urls.length);
      expect(new Set(f.urls).size).toBe(f.urls.length);
    }
    const types = flows.map((f) => f.flowType);
    expect(types).toContain('upgrade');
    expect(types).toContain('documentation');
    expect(types).not.toContain('onboarding');
  });
  it('requires real links between steps', () => {
    const cut = graph.map((p) => (p.pageType === 'home' ? { ...p, links: [] } : p));
    expect(detectFlows(cut)).toEqual([]);
  });
  it('caps the number of flows and never repeats a path', () => {
    const flows = detectFlows(graph, { maxFlows: 2 });
    expect(flows).toHaveLength(2);
    expect(new Set(flows.map((f) => f.urls.join())).size).toBe(2);
  });
  it('writes a fallback note for unknown types', () => {
    expect(stepNote('weird', 0, 3)).toMatch(/one decision closer/);
    expect(stepNote('sign-up', 2, 3)).toMatch(/ends the flow/);
  });
});
