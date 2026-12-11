import type { NextConfig } from 'next';

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: ['@1press/ui', '@1press/taste', '@1press/db'],
  serverExternalPackages: ['postgres'],
  images: { formats: ['image/webp'] },
};

export default config;
