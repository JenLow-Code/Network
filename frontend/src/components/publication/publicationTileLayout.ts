import type { Publication } from '@/domain/publication';

/**
 * One column per card, without featured spans. Only the Discovery screen uses
 * this variation; detail-page related publications retain the editorial gallery.
 * Heights estimate the full copy so long Dreams and Bible verses are not clipped.
 */
function estimatedLines(copy: string, width: number, fontSize: number): number {
  const maxChars = Math.max(8, Math.floor(width / (fontSize * 0.56)));
  let lines = 1;
  let used = 0;
  for (const word of copy.split(/\s+/).filter(Boolean)) {
    const length = word.length;
    if (used > 0 && used + 1 + length > maxChars) {
      lines += 1;
      used = 0;
    }
    if (length > maxChars) {
      lines += Math.floor((length - 1) / maxChars);
      used = length % maxChars || maxChars;
    } else {
      used += (used ? 1 : 0) + length;
    }
  }
  return lines;
}

export function adaptiveTileHeight(item: Publication, width: number): number {
  if (item.type === 'bible') {
    const compact = width < 230;
    const fontSize = compact ? 17 : Math.min(32, width * 0.06);
    const lineHeight = compact ? 23 : Math.min(42, width * 0.082);
    const verseWidth = width - (compact ? 28 : 52);
    const lines = estimatedLines((item.excerpt || 'Texte du verset indisponible.'), verseWidth, fontSize);
    return Math.max(160, Math.ceil(lines * lineHeight + (compact ? 94 : 112)));
  }
  if (item.type === 'dream') {
    const fontSize = width < 195 ? 17 : 20;
    const inset = width < 220 ? 11 : 14;
    const lines = estimatedLines(item.title, width - inset * 2, fontSize);
    // Room for the phase badge, readable title, and photography.
    return Math.max(Math.round(width * 1.08), 98 + lines * (fontSize + 6));
  }
  if (item.type === 'music') return Math.max(184, Math.round(width * 1.12));
  return Math.max(190, Math.round(width * 1.17));
}

