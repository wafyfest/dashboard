import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';

const DRIVE_FOLDER_ID = '1jkgJCvAeG0mzdTPLbmj3N0LQe90aMUrd';
const INDEX_TTL_MS = 30 * 60 * 1000; // 30 minutes

let cachedIndex: Map<string, string> | null = null;
let lastIndexFetchAt = 0;
let indexInFlight: Promise<Map<string, string>> | null = null;

function normalizeCicKey(raw: string): string {
  return raw
    .trim()
    .replace(/\.[^.]+$/, '') // strip file extension if any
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

  indexInFlight = (async () => {
    const map = new Map<string, string>();
    try {
      const res = await fetch(
        `https://drive.google.com/embeddedfolderview?id=${DRIVE_FOLDER_ID}#list`,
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

export async function GET(req: NextRequest) {
  const rawCic = req.nextUrl.searchParams.get('cic') || '';
  const cicKey = normalizeCicKey(rawCic);

  if (!cicKey) {
    return NextResponse.json({ error: 'Missing cic parameter' }, { status: 400 });
  }

  const index = await getDrivePhotoIndex();
  const fileId = index.get(cicKey);

  if (!fileId) {
    return NextResponse.json({ error: 'Photo not found' }, { status: 404 });
  }

  const isHd = req.nextUrl.searchParams.get('hd') === '1';

  // Fetch full-resolution (s0) or high-res (w1200) image from Google Drive CDN
  const urls = isHd
    ? [
        `https://lh3.googleusercontent.com/d/${fileId}=s0`,
        `https://lh3.googleusercontent.com/d/${fileId}=w1600`,
        `https://drive.google.com/uc?export=view&id=${fileId}`,
      ]
    : [
        `https://lh3.googleusercontent.com/d/${fileId}=w1200`,
        `https://drive.google.com/uc?export=view&id=${fileId}`,
      ];

  for (const targetUrl of urls) {
    try {
      const imgRes = await fetch(targetUrl);
      const contentType = imgRes.headers.get('content-type') || '';
      if (imgRes.ok && contentType.startsWith('image/')) {
        const buffer = await imgRes.arrayBuffer();
        return new NextResponse(buffer, {
          status: 200,
          headers: {
            'Content-Type': contentType,
            'Cache-Control': 'public, max-age=86400, s-maxage=86400',
          },
        });
      }
    } catch {
      // Try next URL
    }
  }

  return NextResponse.json({ error: 'Failed to load photo' }, { status: 502 });
}
