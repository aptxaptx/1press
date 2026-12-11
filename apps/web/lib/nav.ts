export const primaryNav = [
  { href: '/library', label: 'Library' },
  { href: '/press', label: 'Press' },
  { href: '/systems', label: 'Systems' },
  { href: '/learn', label: 'Learn' },
  { href: '/tools', label: 'Tools' },
] as const;

export const footerNav = [
  {
    title: 'Product',
    links: [
      { href: '/library', label: 'Library' },
      { href: '/press', label: 'Press my app' },
      { href: '/systems', label: 'Design systems' },
      { href: '/collections', label: 'Collections' },
      { href: '/tools', label: 'Free tools' },
      { href: '/dna', label: 'Taste DNA' },
      { href: '/benchmark', label: 'Benchmark' },
    ],
  },
  {
    title: 'Learn',
    links: [
      { href: '/learn', label: 'Lessons' },
      { href: '/standard', label: 'Taste standard' },
      { href: '/weekly', label: 'Weekly breakdown' },
      { href: '/creators', label: 'Creators' },
    ],
  },
  {
    title: 'Developers',
    links: [
      { href: '/docs/mcp', label: 'MCP server' },
      { href: '/docs/skills', label: 'Agent Skill' },
      { href: '/docs/api', label: 'REST API' },
      { href: '/docs/cli', label: 'CLI' },
      { href: '/sources', label: 'Sources' },
      { href: '/status', label: 'Status' },
    ],
  },
  {
    title: '1press',
    links: [
      { href: '/about', label: 'About' },
      { href: '/guidelines', label: 'Guidelines' },
      { href: '/featuring-log', label: 'Featuring log' },
      { href: '/takedown', label: 'Takedown' },
      { href: '/terms', label: 'Terms' },
      { href: '/privacy', label: 'Privacy' },
    ],
  },
] as const;
