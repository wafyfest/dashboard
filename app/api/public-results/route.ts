import { NextResponse } from 'next/server';
import { getPublicResultsPayload } from '@/lib/server/publicResultsData';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const payload = await getPublicResultsPayload();
    return NextResponse.json(payload, {
      headers: {
        'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
      },
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Failed to load public results';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
