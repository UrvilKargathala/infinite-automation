/** WCAG AA contrast for small text. */
const MIN_CONTRAST = 4.5;
/** Status pills sit on their own colour at this opacity (the "18" hex suffix). */
const TINT_ALPHA = 0x18 / 255;

type RGB = [number, number, number];

function luminance(rgb: RGB): number {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const cache = new Map<string, string>();

/** Darkens a `#RRGGBB` status colour just enough to be readable as small text on its own light tint. */
export function inkFor(hex: string): string {
  const hit = cache.get(hex);
  if (hit) return hit;
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  const base = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB;
  const bg = luminance(base.map((v) => v * TINT_ALPHA + 255 * (1 - TINT_ALPHA)) as RGB);
  let ink = base;
  for (let f = 1; f > 0 && (bg + 0.05) / (luminance(ink) + 0.05) < MIN_CONTRAST; f -= 0.02) {
    ink = base.map((v) => Math.round(v * f)) as RGB;
  }
  const out = `#${ink.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
  cache.set(hex, out);
  return out;
}

/** Inline style for a tinted status pill: light background, readable text. */
export function pillStyle(hex: string): { backgroundColor: string; color: string } {
  return { backgroundColor: `${hex}18`, color: inkFor(hex) };
}
