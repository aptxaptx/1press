/**
 * Email templates (P9-06 weekly breakdown, P9-07 lifecycle, P6-09 notification emails).
 * Each returns { subject, html, text, headers } with one primary link and one unsubscribe link.
 * Kind names match notifications.ts where they overlap (new_follower, comment, creator_approved,
 * featured, pull_milestone, claim_approved).
 */
import type { EmailContent, RenderedEmail } from './layout';
import { assertHttpUrl, oneLine, renderLayout } from './layout';

export interface WeeklyData {
  issueNumber: number;
  title: string;
  slug: string;
  appName: string;
  excerpt: string;
  authorName?: string;
}

export interface WelcomeData {
  name?: string;
}

export interface FirstPullData {
  name?: string;
  /** Title of the pattern or system they pulled. */
  itemTitle: string;
}

export interface MilestoneData {
  milestone: number;
  /** Optional title of the top item. */
  itemTitle?: string;
}

export interface NewFollowerData {
  followerName?: string;
  followerHandle: string;
}

export interface CommentData {
  authorName?: string;
  authorHandle?: string;
  itemTitle: string;
  itemType: 'pattern' | 'system';
  slug: string;
}

export interface ApprovedData {
  name?: string;
}

export interface FeaturedData {
  itemTitle: string;
  itemType?: 'pattern' | 'system';
  slug: string;
}

export interface ClaimApprovedData {
  domain?: string;
}

export interface PatternReviewData {
  decision: 'approved' | 'changes' | 'rejected';
  itemTitle: string;
  /** Pattern id, for the studio link when changes are requested or it was rejected. */
  patternId: string;
  /** Public slug, for the link once approved. */
  slug?: string;
  /** Curator's note. */
  reason?: string;
  /** 'system' for design systems; patterns by default. */
  itemType?: 'pattern' | 'system';
}

export interface BenchmarkData {
  /** e.g. "November 2026" */
  month: string;
  /** Blind-vote win rate of output with 1press, 0 to 1. */
  winRate: number;
  briefs: number;
  topModel?: string;
}

export interface EmailDataMap {
  weekly: WeeklyData;
  welcome: WelcomeData;
  first_pull: FirstPullData;
  pull_milestone: MilestoneData;
  new_follower: NewFollowerData;
  comment: CommentData;
  creator_approved: ApprovedData;
  featured: FeaturedData;
  claim_approved: ClaimApprovedData;
  pattern_review: PatternReviewData;
  benchmark: BenchmarkData;
}

export type EmailKind = keyof EmailDataMap;

export const EMAIL_TEMPLATE_KINDS: EmailKind[] = [
  'weekly',
  'welcome',
  'first_pull',
  'pull_milestone',
  'new_follower',
  'comment',
  'creator_approved',
  'featured',
  'claim_approved',
  'pattern_review',
  'benchmark',
];

export interface RenderOptions {
  /** Site origin, e.g. https://1press.com */
  origin: string;
  /** Signed unsubscribe URL for this reader and kind (notifications.signUnsubscribe). */
  unsubscribeUrl: string;
}

const seg = (v: string | number) => encodeURIComponent(String(v).trim());

function count(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

function truncate(s: string, max: number): string {
  const t = oneLine(s);
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,.;:]+$/, '')}…`;
}

function hi(name: string | undefined): string {
  const n = oneLine(name);
  return n ? `Hi ${n},` : 'Hi,';
}

type Builder<K extends EmailKind> = (
  data: EmailDataMap[K],
  link: (path: string) => string,
) => EmailContent;

const builders: { [K in EmailKind]: Builder<K> } = {
  weekly: (d, link) => ({
    subject: `1press weekly #${count(d.issueNumber)}: ${oneLine(d.title)}`,
    preheader: `A close look at ${oneLine(d.appName)}.`,
    headline: oneLine(d.title),
    paragraphs: [
      `Issue ${count(d.issueNumber)} breaks down ${oneLine(d.appName)}${d.authorName ? `, by ${oneLine(d.authorName)}` : ''}.`,
    ],
    quote: truncate(d.excerpt, 280),
    cta: { label: 'Read the breakdown', url: link(`/weekly/${seg(d.slug)}`) },
    reason: 'You get this because you subscribed to the 1press weekly breakdown.',
  }),
  welcome: (d, link) => ({
    subject: 'Welcome to 1press',
    preheader: 'Put great real-world UI inside your AI tool.',
    headline: 'Welcome to 1press',
    paragraphs: [
      hi(d.name),
      '1press is a free library of real UI you can pull into whatever your AI builds.',
      'The fastest way to use it is the MCP: add it to Claude, ChatGPT or Cursor once, and your AI can search patterns and follow a design system on every screen.',
    ],
    cta: { label: 'Install the MCP', url: link('/docs/mcp') },
    reason: 'You get this because you created a 1press account.',
  }),
  first_pull: (d, link) => ({
    subject: 'Your first pull landed',
    preheader: `You pulled ${oneLine(d.itemTitle)}.`,
    headline: 'Your first pull landed',
    paragraphs: [
      hi(d.name),
      `You pulled ${oneLine(d.itemTitle)}. If your AI is using it, the next screen is a search away.`,
      'Try a plain description, like "pricing page with yearly toggle".',
    ],
    cta: { label: 'Search the library', url: link('/library') },
    reason: 'You get this once, after your first pull on 1press.',
  }),
  pull_milestone: (d, link) => ({
    subject: `Your work was pulled ${count(d.milestone)} times`,
    preheader: 'Builders are using your taste in their products.',
    headline: `Pulled ${count(d.milestone)} times`,
    paragraphs: [
      `Your work on 1press has been pulled ${count(d.milestone)} times${d.itemTitle ? `, led by ${oneLine(d.itemTitle)}` : ''}.`,
      'Each pull is a builder putting your taste into a real product, with credit to you.',
    ],
    cta: { label: 'See your analytics', url: link('/studio') },
    reason: 'You get this because you publish on 1press and milestone emails are on.',
  }),
  new_follower: (d, link) => {
    const handle = oneLine(d.followerHandle).replace(/^@/, '');
    const who = oneLine(d.followerName) || `@${handle}`;
    return {
      subject: `${who} followed you on 1press`,
      preheader: 'You have a new follower.',
      headline: `${who} followed you`,
      paragraphs: [`${who} will see what you publish next on 1press.`],
      cta: { label: 'View their profile', url: link(`/@${seg(handle)}`) },
      reason: 'You get this because follower emails are on.',
    };
  },
  comment: (d, link) => {
    const who =
      oneLine(d.authorName) || (d.authorHandle ? `@${oneLine(d.authorHandle)}` : 'Someone');
    return {
      subject: `${who} commented on ${oneLine(d.itemTitle)}`,
      preheader: 'A new comment on your work.',
      headline: 'New comment',
      paragraphs: [`${who} commented on ${oneLine(d.itemTitle)}.`],
      cta: {
        label: 'Read the comment',
        url: link(`${d.itemType === 'system' ? '/s/' : '/p/'}${seg(d.slug)}`),
      },
      reason: 'You get this because comment emails are on.',
    };
  },
  creator_approved: (d, link) => ({
    subject: 'You are a 1press creator',
    preheader: 'Your application was approved.',
    headline: 'Your application was approved',
    paragraphs: [
      hi(d.name),
      'You can now publish patterns and design systems. Every pull credits you and shows in your analytics.',
    ],
    cta: { label: 'Open the studio', url: link('/studio') },
    reason: 'You get this because you applied to be a 1press creator.',
  }),
  featured: (d, link) => ({
    subject: `${oneLine(d.itemTitle)} is featured on 1press`,
    preheader: 'A curator featured your work.',
    headline: `${oneLine(d.itemTitle)} is featured`,
    paragraphs: [
      `A curator featured ${oneLine(d.itemTitle)}. It now shows on the home page and in search.`,
    ],
    cta: {
      label: d.itemType === 'system' ? 'See the system' : 'See the pattern',
      url: link(`${d.itemType === 'system' ? '/s/' : '/p/'}${seg(d.slug)}`),
    },
    reason: 'You get this because you publish on 1press.',
  }),
  claim_approved: (d, link) => ({
    subject: 'Your claim was approved',
    preheader: 'Pulls now credit you.',
    headline: 'Your claim was approved',
    paragraphs: [
      d.domain
        ? `Your claim for ${oneLine(d.domain)} was approved. Pulls of its screens and patterns now credit you.`
        : 'Your claim was approved. Pulls now credit you.',
    ],
    cta: { label: 'Open the studio', url: link('/studio') },
    reason: 'You get this because you claimed work on 1press.',
  }),
  pattern_review: (d, link) => {
    const title = oneLine(d.itemTitle);
    const reason = d.reason ? truncate(d.reason, 400) : '';
    const sys = d.itemType === 'system';
    const noun = sys ? 'design system' : 'pattern';
    const editUrl = sys
      ? `/studio/systems/edit/${seg(d.patternId)}`
      : `/studio/${seg(d.patternId)}`;
    if (d.decision === 'approved') {
      return {
        subject: `${title} is published on 1press`,
        preheader: `A curator approved your ${noun}.`,
        headline: `${title} is published`,
        paragraphs: [
          `A curator approved ${title}. ${sys ? 'It is now public' : 'It is now in the library'}, and every pull credits you.`,
        ],
        cta: {
          label: `See the ${noun}`,
          url: link(d.slug ? `${sys ? '/s/' : '/p/'}${seg(d.slug)}` : editUrl),
        },
        reason: 'You get this because you submitted work for review on 1press.',
      };
    }
    const changes = d.decision === 'changes';
    return {
      subject: changes ? `Changes requested on ${title}` : `${title} was not approved`,
      preheader: changes
        ? `A curator left a note on your ${noun}.`
        : `A curator reviewed your ${noun}.`,
      headline: changes ? 'A curator asked for changes' : `Your ${noun} was not approved`,
      paragraphs: [
        changes
          ? `A curator reviewed ${title} and asked for a few changes before it can be published.`
          : `A curator reviewed ${title} against the taste standard and did not approve it this time.`,
      ],
      ...(reason ? { quote: reason } : {}),
      cta: {
        label: changes ? `Edit the ${noun}` : 'Open the studio',
        url: link(editUrl),
      },
      reason: 'You get this because you submitted work for review on 1press.',
    };
  },
  benchmark: (d, link) => {
    const rate = Math.round(Math.min(1, Math.max(0, d.winRate)) * 100);
    return {
      subject: `1press benchmark, ${oneLine(d.month)}: ${rate}% win rate`,
      preheader: 'Does taste make AI output better? This month’s blind votes.',
      headline: `${oneLine(d.month)} benchmark results`,
      paragraphs: [
        `Across ${count(d.briefs)} briefs, screens built with 1press won ${rate}% of blind community votes against the same models without it.`,
        ...(d.topModel ? [`Top model this month: ${oneLine(d.topModel)}.`] : []),
      ],
      cta: { label: 'See the leaderboard', url: link('/benchmark') },
      reason: 'You get this because benchmark emails are on.',
    };
  },
};

/**
 * Render one email. Dynamic values are HTML-escaped; `origin` and `unsubscribeUrl` must be
 * absolute http(s) URLs.
 */
export function renderEmail<K extends EmailKind>(
  kind: K,
  data: EmailDataMap[K],
  opts: RenderOptions,
): RenderedEmail {
  const origin = assertHttpUrl(opts.origin, 'origin').replace(/\/+$/, '');
  const link = (path: string) => `${origin}${path.startsWith('/') ? path : `/${path}`}`;
  const build = builders[kind] as Builder<K> | undefined;
  if (!build) throw new Error(`Unknown email kind: ${String(kind)}`);
  return renderLayout(build(data, link), opts.unsubscribeUrl);
}

export function isEmailKind(kind: string): kind is EmailKind {
  return (EMAIL_TEMPLATE_KINDS as string[]).includes(kind);
}
