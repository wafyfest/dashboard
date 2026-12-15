import { NextRequest, NextResponse } from 'next/server';
import { getGameSupabaseAdmin } from '@/lib/gameSupabase';

export const runtime = 'nodejs';

const INDEX_TTL_MS = 30 * 60 * 1000; // 30 minutes

let cachedIndex: Map<string, string> | null = null;
let lastIndexFetchAt = 0;
let indexInFlight: Promise<Map<string, string>> | null = null;

function extractDriveFolderId(raw: string | undefined): string {
  const val = (raw || '').trim();
  if (!val) return '1jkgJCvAeG0mzdTPLbmj3N0LQe90aMUrd';
  // Support full Drive folder URLs like https://drive.google.com/drive/folders/<ID>?usp=sharing
  const folderMatch = val.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  if (folderMatch?.[1]) return folderMatch[1];
  const idMatch = val.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (idMatch?.[1]) return idMatch[1];
  return val;
}

function normalizeCicKey(raw: string): string {
  return raw
    .trim()
    .replace(/\.[^.]+$/, '')
    .replace(/^(ST-|CH-)/i, '')
    .trim()
    .toUpperCase();
}

async function getDrivePhotoIndex(): Promise<Map<string, string>> {
  const now = Date.now();
  if (cachedIndex && now - lastIndexFetchAt < INDEX_TTL_MS) {
    return cachedIndex;
  }
  if (indexInFlight) {
    return indexInFlight;
  }

  const folderId = extractDriveFolderId(process.env.NEXT_PUBLIC_STUDENT_DRIVE_FOLDER_ID);

  indexInFlight = (async () => {
    const map = new Map<string, string>();
    try {
      const res = await fetch(
        `https://drive.google.com/embeddedfolderview?id=${encodeURIComponent(folderId)}#list`,
        { cache: 'no-store' }
      );
      if (res.ok) {
        const html = await res.text();
        const re = /id="entry-([^"]+)"[\s\S]*?class="flip-entry-title">([^<]+)</g;
        let match: RegExpExecArray | null;
        while ((match = re.exec(html)) !== null) {
          const fileId = match[1];
          const filename = match[2];
          if (fileId && filename) {
            const key = normalizeCicKey(filename);
            if (key && !map.has(key)) {
              map.set(key, fileId);
            }
          }
        }
      }
      if (map.size > 0) {
        cachedIndex = map;
        lastIndexFetchAt = Date.now();
      }
    } catch {
      // Retain previous cache if available
    } finally {
      indexInFlight = null;
    }
    return cachedIndex || map;
  })();

  return indexInFlight;
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ cicno: string }> }
) {
  const { cicno } = await context.params;
  const decoded = decodeURIComponent(cicno || '').trim();
  const cicKey = normalizeCicKey(decoded);

  if (!cicKey) {
    return NextResponse.json({ error: 'Missing cicno' }, { status: 400 });
  }

  let fileId: string | null = null;

  // 1. Check students_cache.drive_file_id if available
  const admin = getGameSupabaseAdmin();
  if (admin) {
    const { data } = await admin
      .from('students_cache')
      .select('drive_file_id')
      .ilike('cicno', decoded)
      .maybeSingle();

    if (data?.drive_file_id) {
      fileId = String(data.drive_file_id);
    }
  }

  // 2. Otherwise look up <cicno>.jpg / <cicno>.webp in the public Google Drive folder index
  if (!fileId) {
    const index = await getDrivePhotoIndex();
    fileId = index.get(cicKey) ?? null;
  }

  if (!fileId) {
    return new NextResponse('Avatar not found', {
      status: 404,
      headers: {
        'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=3600',
      },
    });
  }

  return NextResponse.redirect(`https://lh3.googleusercontent.com/d/${encodeURIComponent(fileId)}=w400`, {
    status: 302,
    headers: {
      'Cache-Control': 'public, max-age=86400, s-maxage=86400, stale-while-revalidate=86400',
    },
  });
}
