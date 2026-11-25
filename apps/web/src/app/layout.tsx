import type { Metadata } from 'next';
import { Suspense } from 'react';
import localFont from 'next/font/local';
import { Navigation } from '@/components/layout/navigation';
import { Footer } from '@/components/layout/footer';
import { PublicChrome } from '@/components/layout/public-chrome';
import './globals.css';

const sans = localFont({
  variable: '--font-body',
  src: '../assets/fonts/manrope-latin.woff2',
  weight: '200 800',
  display: 'swap',
});

const serif = localFont({
  variable: '--font-display',
  src: [
    {
      path: '../assets/fonts/cormorant-garamond-latin.woff2',
      weight: '300 700',
      style: 'normal',
    },
    {
      path: '../assets/fonts/cormorant-garamond-latin-italic.woff2',
      weight: '300 700',
      style: 'italic',
    },
  ],
  display: 'swap',
});

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000',
  ),
  title: {
    default: 'APEX Builders & Developers | Building Tomorrow’s Landmarks',
    template: '%s | APEX Builders & Developers',
  },
  description:
    'A demonstration of considered residential and commercial architecture. Discover four fictional APEX developments and a people-first vision for the places we live.',
  openGraph: {
    title: 'APEX — Building Tomorrow’s Landmarks',
    description:
      'An architectural vision. Four fictional developments. Endless possibility. Explore the APEX demonstration portfolio.',
    type: 'website',
    locale: 'en_US',
    siteName: 'APEX Builders & Developers',
    images: [
      {
        url: '/images/villa.jpg',
        width: 1920,
        height: 1280,
        alt: 'Illustrative architectural photography for the APEX demo',
      },
    ],
  },
  twitter: { card: 'summary_large_image' },
  robots: { index: false, follow: false },
  icons: { icon: '/icon.svg' },
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${sans.variable} ${serif.variable}`}>
      <body>
        <a className="skip-link" href="#main-content">
          Skip to content
        </a>
        <Suspense fallback={null}>
          <PublicChrome>
            <Navigation />
          </PublicChrome>
        </Suspense>
        {children}
        <Suspense fallback={null}>
          <PublicChrome>
            <Footer />
          </PublicChrome>
        </Suspense>
      </body>
    </html>
  );
}
