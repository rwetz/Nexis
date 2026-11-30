// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

/** Lift every channel of a `#rgb`/`#rrggbb` colour by `amount` (0..1). */
export function lightenHex(hex: string, amount: number): string {
  const h = hex.replace(/^#/, "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  if (isNaN(n)) return hex;
  const bump = Math.round(amount * 255);
  const clamp = (v: number) => Math.min(255, Math.max(0, v + bump));
  const r = clamp((n >> 16) & 255);
  const g = clamp((n >> 8) & 255);
  const b = clamp(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

/**
 * The theme's three overlay-effect colours: its accent, then two lighter
 * tones of it. Every effect reads these unless the user picked their own
 * (`overlayEffectColors`).
 */
export function themeEffectColors(primaryHex: string): [string, string, string] {
  return [primaryHex, lightenHex(primaryHex, 0.28), lightenHex(primaryHex, 0.48)];
}
