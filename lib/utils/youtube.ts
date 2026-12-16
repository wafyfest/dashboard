/**
 * YouTube URL validation and helper utility for WafyFest Special Events System.
 */

export const YOUTUBE_UI = {
  FIELD_LABEL: 'YouTube Video Link',
  PLACEHOLDER: 'https://www.youtube.com/watch?v=...',
  BUTTON_SUBMIT: 'Submit YouTube Link',
  SUCCESS_MESSAGE: 'YouTube video link submitted successfully.',
} as const;

// Robust YouTube URL regex supporting:
// - Standard watch: youtube.com/watch?v=... (with arbitrary query parameters)
// - Shortened: youtu.be/...
// - Shorts: youtube.com/shorts/...
// - Live streams: youtube.com/live/...
// - Embeds: youtube.com/embed/...
const YOUTUBE_REGEX =
  /^(https?:\/\/)?((www|m)\.)?(youtube(-nocookie)?\.com\/(watch\?(.*&)?v=|shorts\/|live\/|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})([?&]\S*)?$/;

// Events allowed to submit any valid http(s) URL instead of a YouTube-only link.
// 85 = Brand Building (AF085)
const EXTERNAL_LINK_SUBMISSION_ITEM_IDS = new Set<number>([85]);

type EventIdLike =
  | { item_id?: number | string | null; id?: number | string | null }
  | number
  | string
  | null
  | undefined;

/**
 * Returns true for events that allow any valid http(s) submission link
 * rather than enforcing a YouTube-only URL.
 */
export function allowsExternalSubmissionLink(item: EventIdLike): boolean {
  if (item === null || item === undefined) return false;
  const rawId = typeof item === 'object' ? (item.item_id ?? item.id) : item;
  const numericId = Number(rawId);
  return Number.isFinite(numericId) && EXTERNAL_LINK_SUBMISSION_ITEM_IDS.has(numericId);
}

/**
 * Validates whether the given string is a syntactically valid http:// or https:// URL.
 */
export function isValidHttpUrl(url: string | null | undefined): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!/^https?:\/\/\S+$/i.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Validates a pre-fest submission URL, allowing any http(s) URL for exempted events
 * (e.g. Brand Building, item_id 85) and requiring a YouTube URL otherwise.
 */
export function isValidPreFestSubmissionUrl(
  url: string | null | undefined,
  item: EventIdLike
): boolean {
  if (allowsExternalSubmissionLink(item)) {
    return isValidHttpUrl(url);
  }
  return isValidYouTubeUrl(url);
}

/**
 * Validates whether the given URL is a legitimate YouTube video, shorts, live, or youtu.be link.
 */
export function isValidYouTubeUrl(url: string | null | undefined): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (trimmed.length === 0) return false;
  return YOUTUBE_REGEX.test(trimmed);
}

/**
 * Extracts the 11-character video ID from a YouTube URL.
 */
export function extractYouTubeVideoId(url: string | null | undefined): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!isValidYouTubeUrl(trimmed)) return null;

  // 1. youtu.be/<id>
  const shortMatch = trimmed.match(/youtu\.be\/([a-zA-Z0-9_-]{11})/);
  if (shortMatch) return shortMatch[1];

  // 2. youtube.com/(shorts|live|embed)/<id>
  const pathMatch = trimmed.match(/youtube(?:-nocookie)?\.com\/(?:shorts|live|embed)\/([a-zA-Z0-9_-]{11})/);
  if (pathMatch) return pathMatch[1];

  // 3. youtube.com/watch?v=<id> (handles parameters before or after v=)
  const watchMatch = trimmed.match(/[?&]v=([a-zA-Z0-9_-]{11})/);
  if (watchMatch) return watchMatch[1];

  return null;
}

/**
 * Generates an embedded YouTube player URL.
 * Uses youtube-nocookie.com to minimize third-party tracking, ad calls, and CORS warnings.
 */
export function getYouTubeEmbedUrl(url: string | null | undefined): string | null {
  const videoId = extractYouTubeVideoId(url);
  if (!videoId) return null;
  return `https://www.youtube-nocookie.com/embed/${videoId}?rel=0&modestbranding=1`;
}

/**
 * Formats a canonical watch URL for display.
 */
export function getCanonicalYouTubeWatchUrl(url: string | null | undefined): string | null {
  const videoId = extractYouTubeVideoId(url);
  if (!videoId) return null;
  return `https://www.youtube.com/watch?v=${videoId}`;
}
