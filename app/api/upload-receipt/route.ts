import { NextRequest, NextResponse } from 'next/server';
import { requireServerRole } from '@/lib/serverAuth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ALLOWED_MIME_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

export async function POST(req: NextRequest) {
  try {
    const auth = await requireServerRole(['college', 'admin', 'controller', 'convenor']);
    if (!auth.ok) return auth.response;

    const formData = await req.formData();
    const file = formData.get('file') as File | null;
    const requestedAfflNo = formData.get('collegeAfflNo');
    const paymentId = (formData.get('paymentId') as string) || 'payment';

    if (!file) {
      return NextResponse.json({ error: 'No file provided.' }, { status: 400 });
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json({ error: 'File size exceeds 5MB limit.' }, { status: 400 });
    }

    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      return NextResponse.json(
        { error: 'Invalid file format. Only PDF, JPEG, PNG, and WebP files are supported.' },
        { status: 400 }
      );
    }

    const afflNo = auth.role === 'college' ? auth.collegeAfflNo : (Number(requestedAfflNo) || auth.collegeAfflNo || 0);

    const ext = file.name.split('.').pop()?.toLowerCase() || (file.type === 'application/pdf' ? 'pdf' : 'jpg');
    const cleanId = paymentId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 30);
    const fileName = `${afflNo}/${Date.now()}_${cleanId || 'receipt'}.${ext}`;

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // Upload to Supabase Storage fest-receipts bucket
    const { data: uploadData, error: uploadErr } = await auth.db.storage
      .from('fest-receipts')
      .upload(fileName, buffer, {
        contentType: file.type,
        upsert: true,
      });

    if (uploadErr) {
      return NextResponse.json({ error: uploadErr.message || 'Storage upload failed.' }, { status: 500 });
    }

    // Generate signed download URL valid for 2 years (63,072,000 seconds)
    const { data: signedData, error: signErr } = await auth.db.storage
      .from('fest-receipts')
      .createSignedUrl(fileName, 63072000);

    if (signErr || !signedData?.signedUrl) {
      return NextResponse.json({ error: 'Failed to generate signed download link.' }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      url: signedData.signedUrl,
      path: uploadData.path,
      fileName: file.name,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal upload error.' }, { status: 500 });
  }
}
