import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Student Dashboard',
  description: 'View registered arts events, competition stage timings, and live score updates.',
};

export default function StudentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
