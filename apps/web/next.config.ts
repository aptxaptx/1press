import type { NextConfig } from 'next';

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  distDir: process.env.NEXT_DIST_DIR ?? '.next',
  // Playwright and local e2e hit the dev server via 127.0.0.1
  allowedDevOrigins: ['127.0.0.1', 'localhost'],
  transpilePackages: [
    '@1press/ui',
    '@1press/taste',
    '@1press/db',
    '@1press/tools',
    '@1press/community',
    '@1press/install',
  ],
  serverExternalPackages: ['postgres'],
  // Curator hub intros are read from disk at render time (P5-08).
  outputFileTracingIncludes: { '/**/*': ['./content/hubs/**/*.md'] },
  // Rewrite barrel imports to direct ones so one Toast import does not ship every Radix primitive.
  experimental: {
    optimizePackageImports: ['@1press/ui'],
    // About 20 KB of CSS per page: inlining it removes three render-blocking requests (LCP).
    inlineCss: true,
  },
  images: { formats: ['image/webp'] },
  async rewrites() {
    // Creator profiles live at /@handle (section 9); Next treats @ folders as parallel-route slots, so they render from /u.
    return [
      { source: '/@:handle', destination: '/u/:handle' },
      { source: '/@:handle/:path*', destination: '/u/:handle/:path*' },
    ];
  },
};

export default config;
