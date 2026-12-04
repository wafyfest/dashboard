import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Photo Gallery — Find My Photos',
  description:
    'Find yourself in every 14th Wafy State Arts Fest 2026 photo using privacy-first on-device AI face matching. Your selfie never leaves your phone.',
  openGraph: {
    title: 'Photo Gallery — Find My Photos | 14th Wafy Arts Fest',
    description:
      'Find yourself in every Wafy State Arts Fest 2026 photo with privacy-first AI face search and HD/ZIP downloads.',
  },
};

export default function GalleryLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
