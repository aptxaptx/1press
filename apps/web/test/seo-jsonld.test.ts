import { describe, expect, it } from 'vitest';
import { validateJsonLd } from '../lib/seo/jsonld';

const ctx = 'https://schema.org';

describe('validateJsonLd', () => {
  it('accepts a complete breadcrumb and image', () => {
    expect(
      validateJsonLd(
        JSON.stringify({
          '@context': ctx,
          '@type': 'BreadcrumbList',
          itemListElement: [
            {
              '@type': 'ListItem',
              position: 1,
              name: 'Library',
              item: 'https://1press.com/library',
            },
          ],
        }),
      ),
    ).toEqual([]);
    expect(
      validateJsonLd(
        JSON.stringify({
          '@context': ctx,
          '@type': 'ImageObject',
          contentUrl: 'https://x.dev/a.webp',
        }),
      ),
    ).toEqual([]);
  });
  it('flags bad JSON, missing fields, relative URLs, FAQPage and unknown types', () => {
    expect(validateJsonLd('{')).toEqual([': not valid JSON']);
    expect(
      validateJsonLd(JSON.stringify({ '@context': ctx, '@type': 'Article', headline: 'x' }))[0],
    ).toMatch(/missing datePublished/);
    expect(
      validateJsonLd(
        JSON.stringify({ '@context': ctx, '@type': 'ImageObject', contentUrl: '/a.webp' }),
      )[0],
    ).toMatch(/absolute/);
    expect(validateJsonLd(JSON.stringify({ '@context': ctx, '@type': 'FAQPage' }))[0]).toMatch(
      /FAQPage/,
    );
    expect(validateJsonLd(JSON.stringify({ '@context': ctx, '@type': 'Recipe' }))[0]).toMatch(
      /unexpected/,
    );
    expect(validateJsonLd(JSON.stringify({ '@type': 'Person', name: 'a' }))[0]).toMatch(/@context/);
  });
});
