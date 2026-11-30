import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Supervisor Portal',
  description: 'Time-bounded competition topics, full event schedule, and full-screen presentation display.',
};

export default function SupervisorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
