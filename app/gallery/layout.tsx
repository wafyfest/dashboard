import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Photo Gallery — Find My Photos',
  description:
    'Find yourself in every 14th State Wafy Wafiyya Arts Fest photo using privacy-first on-device AI face matching. Your selfie never leaves your phone.',
  openGraph: {
    title: 'Photo Gallery — Find My Photos | 14th State Wafy Wafiyya Arts Fest',
    description:
      'Find yourself in every 14th State Wafy Wafiyya Arts Fest photo with privacy-first AI face search and HD/ZIP downloads.',
  },
};

export default function GalleryLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
