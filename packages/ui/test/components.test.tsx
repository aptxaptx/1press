import { describe, expect, it, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Button, Input, Tabs, SearchField, PressMascot, EmptyState } from '../src';

afterEach(cleanup);

describe('Button', () => {
  it('defaults to type=button and applies the variant', () => {
    render(<Button variant="primary">Press</Button>);
    const b = screen.getByRole('button', { name: 'Press' });
    expect(b.getAttribute('type')).toBe('button');
    expect(b.className).toContain('primary');
  });
});

describe('Input', () => {
  it('links label, hint and error for assistive tech', () => {
    render(<Input label="App link" hint="Public sites only" error="Use https" />);
    const input = screen.getByLabelText('App link');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    const ids = input.getAttribute('aria-describedby')!.split(' ');
    expect(ids.map((id) => document.getElementById(id)?.textContent)).toEqual([
      'Public sites only',
      'Use https',
    ]);
  });
});

describe('SearchField', () => {
  it('focuses on Cmd+K', () => {
    render(<SearchField />);
    fireEvent.keyDown(window, { key: 'k', metaKey: true });
    expect(document.activeElement).toBe(screen.getByRole('searchbox', { name: 'Search 1press' }));
  });
});

describe('Tabs', () => {
  it('selects a tab on press and shows its panel', () => {
    render(
      <Tabs
        label="Variants"
        tabs={[
          { value: 'a', label: 'Claude Code', content: 'A' },
          { value: 'b', label: 'Cursor', content: 'B' },
        ]}
      />,
    );
    const cursor = screen.getByRole('tab', { name: 'Cursor' });
    fireEvent.click(cursor);
    expect(cursor.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tabpanel').textContent).toBe('B');
  });
});

describe('Tabs keyboard', () => {
  it('moves selection and focus with arrows, Home and End, with one tab stop', () => {
    render(
      <Tabs
        label="Variants"
        tabs={[
          { value: 'a', label: 'One', content: 'A' },
          { value: 'b', label: 'Two', content: 'B' },
          { value: 'c', label: 'Three', content: 'C' },
        ]}
      />,
    );
    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((t) => t.tabIndex)).toEqual([0, -1, -1]);
    tabs[0]!.focus();
    fireEvent.keyDown(tabs[0]!, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(tabs[2]);
    expect(tabs[2]!.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tabpanel').textContent).toBe('C');
    fireEvent.keyDown(tabs[2]!, { key: 'Home' });
    expect(document.activeElement).toBe(tabs[0]);
    fireEvent.keyDown(tabs[0]!, { key: 'End' });
    expect(tabs[2]!.getAttribute('aria-selected')).toBe('true');
    const panel = screen.getByRole('tabpanel');
    expect(panel.getAttribute('aria-labelledby')).toBe(tabs[2]!.id);
  });
});

describe('Illustrations', () => {
  it('are labelled when titled and hidden otherwise', () => {
    render(<PressMascot title="The little press" />);
    expect(screen.getByRole('img', { name: 'The little press' })).toBeTruthy();
    const { container } = render(<EmptyState />);
    expect(container.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  });
});
