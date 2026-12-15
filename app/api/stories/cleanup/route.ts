import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { requireServerRole } from '@/lib/serverAuth';
import { getGameSupabaseAdmin } from '@/lib/gameSupabase';
import { verifyFestMoodAdmin } from '@/lib/verifyAdmin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function runCleanup(req: NextRequest) {
  // Allow Secondary Supabase Bearer token (festmode@gmail.com), cleanup secret, OR main portal admin
  const secretHeader = req.headers.get('x-cleanup-secret');
  const serviceKey = process.env.GAME_SUPABASE_SERVICE_ROLE_KEY;
  const hasSecretAuth = Boolean(serviceKey && secretHeader && secretHeader === serviceKey);

  if (!hasSecretAuth) {
    const hasBearer = (req.headers.get('authorization') || '').startsWith('Bearer ');
    if (hasBearer) {
      const fmAuth = await verifyFestMoodAdmin(req);
      if (!fmAuth.ok) return fmAuth.response;
    } else {
      const auth = await requireServerRole(['admin', 'convenor']);
      if (!auth.ok) return auth.response;
    }
  }

  const admin = getGameSupabaseAdmin();
  if (!admin) {
    return NextResponse.json(
      { error: 'Secondary Supabase is not configured.' },
      { status: 503 }
    );
  }

  const nowIso = new Date().toISOString();

  // 1. Find all expired stories with storage paths
  const { data: expiredRows, error: fetchErr } = await admin
    .from('college_stories')
    .select('id, storage_path')
    .lt('expires_at', nowIso);

  if (fetchErr) {
    return NextResponse.json({ error: fetchErr.message }, { status: 500 });
  }

  const rows = expiredRows || [];
  const pathsToDelete = rows
    .map((r) => r.storage_path)
    .filter((p): p is string => typeof p === 'string' && p.length > 0);

  let filesRemoved = 0;
  if (pathsToDelete.length > 0) {
    // Supabase storage remove accepts arrays of paths
    const { data: removed, error: storageErr } = await admin.storage
      .from('fest-stories')
      .remove(pathsToDelete);

    if (storageErr) {
      return NextResponse.json({ error: storageErr.message }, { status: 500 });
    }
    filesRemoved = removed?.length ?? pathsToDelete.length;
  }

  // 2. Delete expired rows from college_stories
  const { error: deleteErr } = await admin
    .from('college_stories')
    .delete()
    .lt('expires_at', nowIso);

  if (deleteErr) {
    return NextResponse.json({ error: deleteErr.message }, { status: 500 });
  }

  revalidateTag('fest-mood-stories', 'max');

  return NextResponse.json({
    ok: true,
    deletedStories: rows.length,
    deletedStorageFiles: filesRemoved,
    cleanedAt: nowIso,
  });
}

export async function POST(req: NextRequest) {
  return runCleanup(req);
}

export async function DELETE(req: NextRequest) {
  return runCleanup(req);
}
