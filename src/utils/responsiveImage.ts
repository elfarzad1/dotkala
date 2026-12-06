const LOCAL_MEDIA_URL_RE = /^(https?:\/\/[^/?#]+)?(\/media\/[a-zA-Z0-9_-]{1,100}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:jpg|png|webp))(\?[^#]*)?$/i;

export const ALLOWED_MEDIA_WIDTHS = [160, 320, 480, 640, 800, 1200, 1600] as const;

export function isLocalMediaUrl(url: string): boolean {
  if (!url || typeof url !== 'string') return false;
  return LOCAL_MEDIA_URL_RE.test(url.trim());
}

export function buildMediaWidthUrl(url: string, width: number): string {
  if (!url || typeof url !== 'string') return url;
  const trimmed = url.trim();
  const match = trimmed.match(LOCAL_MEDIA_URL_RE);
  if (!match) return trimmed;
  const originPrefix = match[1] || '';
  const pathPart = match[2];
  return `${originPrefix}${pathPart}?w=${width}`;
}

export function buildMediaSrcSet(url: string, widths: readonly number[] = [320, 480, 800, 1200]): string | undefined {
  if (!isLocalMediaUrl(url)) return undefined;
  const normalized = Array.from(
    new Set(widths.filter((w) => (ALLOWED_MEDIA_WIDTHS as readonly number[]).includes(w)))
  ).sort((a, b) => a - b);
  if (normalized.length === 0) return undefined;
  return normalized.map((w) => `${buildMediaWidthUrl(url, w)} ${w}w`).join(', ');
}
