import { NextRequest, NextResponse } from 'next/server';
import { verifyFestMoodAdmin } from '@/lib/verifyAdmin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BUCKET = 'fest-stories';

export async function POST(req: NextRequest) {
  const auth = await verifyFestMoodAdmin(req);
  if (!auth.ok) return auth.response;

  try {
    const formData = await req.formData();
    const file = formData.get('file') as File | null;
    const caption = String(formData.get('caption') || '').trim().slice(0, 300);

    if (!file) {
      return NextResponse.json({ error: 'Image file is required.' }, { status: 400 });
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const ext = file.type === 'image/webp' ? 'webp' : 'jpg';
    const storagePath = `highlights/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

    const { error: uploadErr } = await auth.admin.storage
      .from(BUCKET)
      .upload(storagePath, bytes, {
        contentType: file.type || 'image/webp',
        upsert: false,
      });

    if (uploadErr) {
      return NextResponse.json({ error: uploadErr.message }, { status: 500 });
    }

    const { data: pubData } = auth.admin.storage.from(BUCKET).getPublicUrl(storagePath);
    const imageUrl = pubData.publicUrl;

    const { data: inserted, error: insErr } = await auth.admin
      .from('fest_highlights')
      .insert({
        image_url: imageUrl,
        storage_path: storagePath,
        caption,
        created_by: auth.user.email || 'festmood@wafyfest.in',
      })
      .select('id, image_url, storage_path, caption, created_at')
      .single();

    if (insErr) {
      await auth.admin.storage.from(BUCKET).remove([storagePath]);
      return NextResponse.json({ error: insErr.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, highlight: inserted });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to upload highlight';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await verifyFestMoodAdmin(req);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const id = String(body?.id || '').trim();
    if (!id) {
      return NextResponse.json({ error: 'id is required.' }, { status: 400 });
    }

    const { data: existing } = await auth.admin
      .from('fest_highlights')
      .select('storage_path')
      .eq('id', id)
      .maybeSingle();

    if (existing?.storage_path) {
      await auth.admin.storage.from(BUCKET).remove([existing.storage_path]);
    }

    const { error } = await auth.admin.from('fest_highlights').delete().eq('id', id);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to delete highlight';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
