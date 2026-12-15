import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { verifyFestMoodAdmin } from '@/lib/verifyAdmin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const auth = await verifyFestMoodAdmin(req);
  if (!auth.ok) return auth.response;

  const [pollsRes, votesRes] = await Promise.all([
    auth.admin
      .from('fest_polls')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(20),
    auth.admin.from('poll_votes').select('poll_id, option_id'),
  ]);

  if (pollsRes.error) {
    return NextResponse.json({ error: pollsRes.error.message }, { status: 500 });
  }

  const voteMap = new Map<string, Map<string, number>>();
  for (const v of votesRes.data || []) {
    const m = voteMap.get(v.poll_id) ?? new Map<string, number>();
    m.set(v.option_id, (m.get(v.option_id) ?? 0) + 1);
    voteMap.set(v.poll_id, m);
  }

  const polls = (pollsRes.data || []).map((p) => {
    const rawOpts = Array.isArray(p.options) ? p.options : [];
    const pVotes = voteMap.get(p.id) ?? new Map<string, number>();
    let totalVotes = 0;

    const options = rawOpts.map((o: { id?: string; label?: string }, idx: number) => {
      const id = String(o?.id || `opt-${idx + 1}`);
      const votes = pVotes.get(id) ?? 0;
      totalVotes += votes;
      return { id, label: String(o?.label || `Option ${idx + 1}`), votes };
    });

    return {
      id: p.id,
      question: p.question,
      is_active: Boolean(p.is_active),
      created_at: p.created_at,
      totalVotes,
      options,
    };
  });

  return NextResponse.json({ polls });
}

export async function POST(req: NextRequest) {
  const auth = await verifyFestMoodAdmin(req);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const action = body?.action === 'toggle' ? 'toggle' : 'create';

    if (action === 'toggle') {
      const id = String(body?.id || '').trim();
      const isActive = Boolean(body?.is_active);
      if (!id) return NextResponse.json({ error: 'Missing poll id' }, { status: 400 });

      const { error } = await auth.admin
        .from('fest_polls')
        .update({ is_active: isActive })
        .eq('id', id);

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    } else {
      const question = String(body?.question || '').trim();
      const rawOptions = Array.isArray(body?.options) ? body.options : [];
      const cleanOptions = rawOptions
        .map((label: unknown, idx: number) => ({
          id: `opt-${idx + 1}`,
          label: String(label || '').trim(),
        }))
        .filter((o: { id: string; label: string }) => o.label.length > 0);

      if (!question || cleanOptions.length < 2) {
        return NextResponse.json(
          { error: 'Question and at least 2 options are required.' },
          { status: 400 }
        );
      }

      const { error } = await auth.admin.from('fest_polls').insert({
        question,
        options: cleanOptions,
        is_active: body?.is_active !== false,
      });

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    }

    revalidateTag('fest-mood-feed', 'max');
    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Poll operation failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
