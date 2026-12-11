import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '@1press/ui/tokens.css';
import '@1press/ui/base.css';
import { ToastProvider } from '@1press/ui';
import { bricolage, fraunces, jetbrains } from '@/lib/fonts';
import { site } from '@/lib/site';
import { Header } from '@/components/shell/Header';
import { Footer } from '@/components/shell/Footer';
import { themeScript } from '@/components/shell/ThemeToggle';
import { Analytics } from '@/components/community/Analytics';
import s from './layout.module.css';

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: '1press: taste, in one press', template: '%s · 1press' },
  description: site.description,
  applicationName: '1press',
  openGraph: { siteName: '1press', type: 'website' },
  twitter: { card: 'summary_large_image' },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f3f2fa' },
    { media: '(prefers-color-scheme: dark)', color: '#14132a' },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className={`${fraunces.variable} ${bricolage.variable} ${jetbrains.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <a href="#main" className={s.skip}>
          Skip to content
        </a>
        <ToastProvider>
          <Header />
          <main id="main" tabIndex={-1} className={s.main}>
            {children}
          </main>
          <Footer />
          <Analytics />
        </ToastProvider>
      </body>
    </html>
  );
}
