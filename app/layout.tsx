import type { Metadata } from 'next';
import Script from 'next/script';
import { Cormorant_Garamond, Plus_Jakarta_Sans, Noto_Sans_Malayalam, Anek_Malayalam, Caveat } from 'next/font/google';
import './globals.css';
import { FestProvider } from '@/lib/context/FestContext';
import AnalyticsTracker from '@/components/analytics/AnalyticsTracker';
import { ThemedAlertProvider } from '@/components/ui/ThemedAlertProvider';
import { PwaInstallRegistrar } from '@/components/pwa/PwaInstallRegistrar';

const cormorantGaramond = Cormorant_Garamond({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  style: ['normal', 'italic'],
  variable: '--font-display',
  display: 'swap',
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-body',
  display: 'swap',
});

const notoSansMalayalam = Noto_Sans_Malayalam({
  subsets: ['malayalam'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-malayalam',
  display: 'swap',
});

const anekMalayalam = Anek_Malayalam({
  subsets: ['malayalam', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-anek-malayalam',
  display: 'swap',
});

const caveat = Caveat({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-hand',
  display: 'swap',
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://fest.wafycic.com';

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: '14th State Wafy Wafiyya Arts Fest | Official Fest Management Portal',
    template: '%s | 14th State Wafy Wafiyya Arts Fest',
  },
  description: 'Official enterprise management portal for the 14th State Wafy Wafiyya Arts Fest, organized by Wafy Students Federation (WSF) under Coordination of Islamic Colleges (CIC). Featuring live stage calls, blind judging, hall tickets, and real-time tabulation.',
  keywords: [
    '14th State Wafy Wafiyya Arts Fest',
    'Wafy Arts Fest',
    'WSF',
    'CIC',
    'Coordination of Islamic Colleges',
    'Arts Fest Management',
    'Student Login',
    'Hall Ticket',
    'Live Stage Tracking',
    'Inter-College Fest',
  ],
  authors: [{ name: 'Wafy Students Federation' }, { name: 'Coordination of Islamic Colleges' }],
  creator: 'WSF IT & Tabulation Directorate',
  publisher: 'Coordination of Islamic Colleges (CIC)',
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/images/fest-emblem.png', type: 'image/png' },
    ],
    apple: '/images/fest-emblem.png',
  },
  manifest: '/manifest.webmanifest',
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: siteUrl,
    siteName: '14th State Wafy Wafiyya Arts Fest',
    title: '14th State Wafy Wafiyya Arts Fest | Official Fest Management Portal',
    description: 'Enterprise multi-tenant Arts Fest Management System organized by WSF under CIC with live stage calls, blind judging, and instant hall tickets.',
  },
  twitter: {
    card: 'summary_large_image',
    title: '14th State Wafy Wafiyya Arts Fest | Official Fest Management Portal',
    description: 'Enterprise multi-tenant Arts Fest Management System organized by WSF under CIC.',
  },
  ...(process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION
    ? {
        verification: {
          google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION,
        },
      }
    : {}),
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${cormorantGaramond.variable} ${plusJakartaSans.variable} ${notoSansMalayalam.variable} ${anekMalayalam.variable} ${caveat.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-screen flex flex-col antialiased bg-[var(--bg-page)] text-[var(--text-primary)] selection:bg-neutral-900 selection:text-white dark:selection:bg-white dark:selection:text-black transition-colors duration-150">
        <Script
          id="theme-preloader-init"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  var saved = localStorage.getItem('arts_fest_theme');
                  var isDark = saved === 'dark';
                  if (isDark) {
                    document.documentElement.classList.add('dark');
                  } else {
                    document.documentElement.classList.remove('dark');
                  }
                  if (sessionStorage.getItem('wsf_preloader_seen') === '1') {
                    document.documentElement.dataset.preloaderSeen = '1';
                  }
                } catch (e) {}
              })();
            `,
          }}
        />
        <AnalyticsTracker />
        <PwaInstallRegistrar />
        <FestProvider>
          <ThemedAlertProvider>
            {children}
          </ThemedAlertProvider>
        </FestProvider>
      </body>
    </html>
  );
}
