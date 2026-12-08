export function resolveHeroSurfaceColor(colorHex?: string): string {
  const clean = (colorHex || '#14271e').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(clean)) {
    return clean.toLowerCase();
  }
  return '#14271e';
}

export function isDarkHexColor(colorHex?: string): boolean {
  const hex = resolveHeroSurfaceColor(colorHex);
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance < 0.52;
}

export function buildHeroGradientOverlay(colorHex?: string, isFa = true): string {
  const direction = isFa ? 'to left' : 'to right';
  const clean = resolveHeroSurfaceColor(colorHex);
  const r = parseInt(clean.slice(1, 3), 16);
  const g = parseInt(clean.slice(3, 5), 16);
  const b = parseInt(clean.slice(5, 7), 16);
  return `linear-gradient(${direction}, rgba(${r}, ${g}, ${b}, 0.94) 0%, rgba(${r}, ${g}, ${b}, 0.72) 52%, rgba(${r}, ${g}, ${b}, 0.22) 100%)`;
}
