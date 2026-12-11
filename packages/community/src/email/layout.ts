/**
 * Email layout: inline-styled, table-based HTML that renders in common email clients, plus a
 * plain-text twin. No dependencies. Every email has exactly one primary link and one
 * unsubscribe link (CLAUDE.md section 24).
 */

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
  /** Headers for the sender (Resend): one-click unsubscribe. */
  headers: Record<string, string>;
}

export interface EmailContent {
  subject: string;
  /** Hidden preview line shown by inbox lists. */
  preheader: string;
  headline: string;
  paragraphs: string[];
  /** Optional quoted excerpt (weekly breakdown). */
  quote?: string;
  cta: { label: string; url: string };
  /** Why the reader gets this email, shown above the unsubscribe link. */
  reason: string;
}

export const EMAIL_COLORS = {
  canvas: '#f3f2fa',
  surface: '#ffffff',
  ink: '#1c1b3a',
  muted: '#5d5b7a',
  line: '#e3e1f0',
  accent: '#5b45e0',
  onAccent: '#ffffff',
} as const;

const SERIF = "Georgia, 'Times New Roman', serif";
const SANS = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

/** Escape a value for HTML text and double-quoted attributes. */
export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** One line of plain text: no control characters or line breaks (safe for subjects). */
export function oneLine(value: unknown): string {
  return (
    String(value ?? '')
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u001f\u007f]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  );
}

/** Absolute http(s) URL or throw; the result is safe to place in href after escaping. */
export function assertHttpUrl(url: string, label: string): string {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(`${label} must be an absolute URL`);
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error(`${label} must use http or https`);
  }
  return parsed.toString();
}

const p = (body: string) =>
  `<p style="margin:0 0 16px 0;font-family:${SANS};font-size:16px;line-height:1.6;color:${EMAIL_COLORS.ink};">${body}</p>`;

export function renderLayout(content: EmailContent, unsubscribeUrl: string): RenderedEmail {
  const ctaUrl = assertHttpUrl(content.cta.url, 'cta url');
  const unsub = assertHttpUrl(unsubscribeUrl, 'unsubscribe url');
  const subject = oneLine(content.subject);
  const headline = oneLine(content.headline);
  const paragraphs = content.paragraphs.map(oneLine).filter(Boolean);
  const quote = content.quote ? oneLine(content.quote) : '';
  const c = EMAIL_COLORS;

  const html = [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="color-scheme" content="light">',
    `<title>${escapeHtml(subject)}</title>`,
    '</head>',
    `<body style="margin:0;padding:0;background-color:${c.canvas};">`,
    `<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(oneLine(content.preheader))}</div>`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${c.canvas};">`,
    '<tr><td align="center" style="padding:32px 16px;">',
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">',
    `<tr><td style="padding:0 4px 16px 4px;font-family:${SERIF};font-size:20px;font-weight:500;color:${c.ink};">1press</td></tr>`,
    `<tr><td style="background-color:${c.surface};border:1px solid ${c.line};border-radius:16px;padding:32px;">`,
    `<h1 style="margin:0 0 16px 0;font-family:${SERIF};font-size:28px;font-weight:500;line-height:1.2;color:${c.ink};">${escapeHtml(headline)}</h1>`,
    ...paragraphs.map((t) => p(escapeHtml(t))),
    quote
      ? `<blockquote style="margin:0 0 16px 0;padding:0 0 0 16px;border-left:3px solid ${c.line};font-family:${SANS};font-size:16px;line-height:1.6;color:${c.muted};">${escapeHtml(quote)}</blockquote>`
      : '',
    '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 0 0;">',
    `<tr><td style="background-color:${c.accent};border-radius:999px;">`,
    `<a href="${escapeHtml(ctaUrl)}" style="display:inline-block;padding:12px 24px;font-family:${SANS};font-size:16px;font-weight:600;line-height:20px;color:${c.onAccent};text-decoration:none;border-radius:999px;">${escapeHtml(oneLine(content.cta.label))}</a>`,
    '</td></tr>',
    '</table>',
    '</td></tr>',
    `<tr><td style="padding:16px 4px 0 4px;font-family:${SANS};font-size:12px;line-height:1.5;color:${c.muted};">`,
    `${escapeHtml(oneLine(content.reason))} <a href="${escapeHtml(unsub)}" style="color:${c.muted};text-decoration:underline;">Unsubscribe</a>`,
    '</td></tr>',
    '</table>',
    '</td></tr>',
    '</table>',
    '</body>',
    '</html>',
  ]
    .filter(Boolean)
    .join('\n');

  const text = [
    headline,
    '',
    ...paragraphs.flatMap((t) => [t, '']),
    ...(quote ? [`> ${quote}`, ''] : []),
    `${oneLine(content.cta.label)}: ${ctaUrl}`,
    '',
    '--',
    oneLine(content.reason),
    `Unsubscribe: ${unsub}`,
    '',
  ].join('\n');

  return {
    subject,
    html,
    text,
    headers: {
      'List-Unsubscribe': `<${unsub}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    },
  };
}
