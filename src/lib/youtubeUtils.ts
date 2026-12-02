export interface ParseResult {
  videoId: string | null;
  error: string | null;
}

/**
 * Safely parses and validates any YouTube URL or 11-char ID.
 * Supports standard watch, shorts, youtu.be, mobile, music, and embed URLs.
 */
export function parseYouTubeUrl(input: string): ParseResult {
  if (!input || typeof input !== 'string') {
    return { videoId: null, error: 'Please enter a YouTube video URL or ID.' };
  }

  const trimmed = input.trim();
  if (!trimmed) {
    return { videoId: null, error: 'Please enter a YouTube video URL or ID.' };
  }

  // 1. Direct 11-character video ID
  const directIdRegex = /^[a-zA-Z0-9_-]{11}$/;
  if (directIdRegex.test(trimmed)) {
    return { videoId: trimmed, error: null };
  }

  // 2. Validate URL structure
  let url: URL;
  try {
    // Add protocol if missing
    const withProtocol = trimmed.startsWith('http://') || trimmed.startsWith('https://') 
      ? trimmed 
      : `https://${trimmed}`;
    url = new URL(withProtocol);
  } catch {
    return { videoId: null, error: 'Invalid URL format. Please paste a valid web link.' };
  }

  const hostname = url.hostname.toLowerCase().replace(/^www\./, '');

  // 3. Check for youtu.be shortened links (e.g., https://youtu.be/dQw4w9WgXcQ)
  if (hostname === 'youtu.be') {
    const pathnameId = url.pathname.slice(1).split('/')[0].split('?')[0];
    if (directIdRegex.test(pathnameId)) {
      return { videoId: pathnameId, error: null };
    }
    return { videoId: null, error: 'The youtu.be link does not contain a valid video ID.' };
  }

  // 4. Check for youtube.com domains (youtube.com, m.youtube.com, music.youtube.com)
  if (hostname === 'youtube.com' || hostname.endsWith('.youtube.com')) {
    // /watch?v=VIDEO_ID
    if (url.pathname === '/watch' || url.pathname === '/watch/') {
      const v = url.searchParams.get('v');
      if (v && directIdRegex.test(v)) {
        return { videoId: v, error: null };
      }
      return { videoId: null, error: 'The YouTube watch link is missing a valid "?v=" parameter.' };
    }

    // /shorts/VIDEO_ID
    if (url.pathname.startsWith('/shorts/')) {
      const parts = url.pathname.split('/shorts/')[1]?.split('/')[0]?.split('?')[0];
      if (parts && directIdRegex.test(parts)) {
        return { videoId: parts, error: null };
      }
      return { videoId: null, error: 'The YouTube Shorts link does not contain a valid video ID.' };
    }

    // /live/VIDEO_ID
    if (url.pathname.startsWith('/live/')) {
      const parts = url.pathname.split('/live/')[1]?.split('/')[0]?.split('?')[0];
      if (parts && directIdRegex.test(parts)) {
        return { videoId: parts, error: null };
      }
      return { videoId: null, error: 'The YouTube Live link does not contain a valid video ID.' };
    }

    // /embed/VIDEO_ID
    if (url.pathname.startsWith('/embed/')) {
      const parts = url.pathname.split('/embed/')[1]?.split('/')[0]?.split('?')[0];
      if (parts && directIdRegex.test(parts)) {
        return { videoId: parts, error: null };
      }
      return { videoId: null, error: 'The YouTube embed link does not contain a valid video ID.' };
    }

    // /v/VIDEO_ID
    if (url.pathname.startsWith('/v/')) {
      const parts = url.pathname.split('/v/')[1]?.split('/')[0]?.split('?')[0];
      if (parts && directIdRegex.test(parts)) {
        return { videoId: parts, error: null };
      }
    }

    return { 
      videoId: null, 
      error: 'Unrecognized YouTube URL structure. Please use a standard watch or shorts link.' 
    };
  }

  return { 
    videoId: null, 
    error: 'Only YouTube links are supported (youtube.com or youtu.be).' 
  };
}

/**
 * Formats a duration in seconds to mm:ss or hh:mm:ss.
 */
export function formatTime(seconds: number): string {
  if (isNaN(seconds) || seconds < 0) return '00:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;

  const paddedMins = String(mins).padStart(2, '0');
  const paddedSecs = String(secs).padStart(2, '0');

  if (hrs > 0) {
    return `${hrs}:${paddedMins}:${paddedSecs}`;
  }
  return `${paddedMins}:${paddedSecs}`;
}

export const SAMPLE_VIDEOS = [
  { id: 'jfKfPfyJRdk', title: 'Lofi Hip Hop Radio', label: 'Lofi Beats' },
  { id: 'aqz-KE-bpKQ', title: 'Big Buck Bunny (4K)', label: 'Animation' },
  { id: '4xDzrJKXOOY', title: 'Synthwave Chill Radio', label: 'Synthwave' },
  { id: '5qap5aO4i9A', title: 'Lofi Girl - Relaxing beats', label: 'Relax Beats' },
];
