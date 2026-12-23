import type { Metadata } from 'next';
import { getPublicResultsPayload } from '@/lib/server/publicResultsData';
import { PublicResultsClient } from '@/components/fest/results/PublicResultsClient';

export const revalidate = 60;

export const metadata: Metadata = {
  title: 'Live Public Results & Point Table',
  description:
    'Official public scoreboard, championship point tables, division trophies, individual stars, and published event results for the 14th State Wafy Wafiyya Arts Fest.',
  openGraph: {
    title: 'Live Public Results & Point Table | 14th State Wafy Wafiyya Arts Fest',
    description:
      'Explore live championship standings, division point tables, top individual stars, and published event score sheets.',
  },
};

export default async function PublicResultsPage() {
  const initialData = await getPublicResultsPayload();
  return <PublicResultsClient initialData={initialData} />;
}
