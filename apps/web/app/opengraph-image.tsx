import { OG_SIZE, OG_TYPE, ogCard } from '@/lib/seo/og';

export const size = OG_SIZE;
export const contentType = OG_TYPE;
export const alt = '1press';

export default function Image() {
  return ogCard({
    kicker: 'The library of taste',
    title: 'Taste, in one press.',
    detail:
      'Real screens from great apps, with why they work. Pull any of them into whatever your AI builds.',
  });
}
