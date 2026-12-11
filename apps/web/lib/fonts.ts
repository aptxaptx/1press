import localFont from 'next/font/local';

export const fraunces = localFont({
  src: '../app/fonts/fraunces-500.woff2',
  weight: '500',
  style: 'normal',
  variable: '--font-fraunces',
  display: 'swap',
  fallback: ['Iowan Old Style', 'Georgia', 'serif'],
  adjustFontFallback: 'Times New Roman',
});

export const bricolage = localFont({
  src: '../app/fonts/bricolage-wght.woff2',
  weight: '200 800',
  style: 'normal',
  variable: '--font-bricolage',
  display: 'swap',
  fallback: ['ui-sans-serif', 'system-ui', 'sans-serif'],
  adjustFontFallback: 'Arial',
});

export const jetbrains = localFont({
  src: '../app/fonts/jetbrains-mono-400.woff2',
  weight: '400',
  style: 'normal',
  variable: '--font-jetbrains',
  display: 'swap',
  preload: false,
  fallback: ['ui-monospace', 'Menlo', 'monospace'],
  adjustFontFallback: false,
});
