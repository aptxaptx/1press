export const START = '<!-- 1press:start -->';
export const END = '<!-- 1press:end -->';

export type UpsertAction = 'created' | 'added' | 'replaced' | 'unchanged';

/**
 * Put `section` between the 1press markers in a CLAUDE.md, leaving the rest of the file as it was.
 * No file: create one. No markers: append. Markers: replace what is between them.
 */
export function upsertSection(
  existing: string | null,
  section: string,
): { content: string; action: UpsertAction } {
  const block = `${START}\n${section.trim()}\n${END}`;
  if (existing === null || existing.trim() === '') {
    return { content: `${block}\n`, action: 'created' };
  }
  const start = existing.indexOf(START);
  const end = start === -1 ? -1 : existing.indexOf(END, start + START.length);
  if (start === -1 || end === -1) {
    const base = existing.replace(/\s*$/, '');
    return { content: `${base}\n\n${block}\n`, action: 'added' };
  }
  const content = existing.slice(0, start) + block + existing.slice(end + END.length);
  return { content, action: content === existing ? 'unchanged' : 'replaced' };
}
