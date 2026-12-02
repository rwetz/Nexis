// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

/** Per-theme accent colors for the FolderPreview component. */
const FOLDER_COLORS: Record<string, { dark: string; light: string }> = {
  // Nexis themes — each entry is the theme's own `primary`.
  "nexis-default": { dark: "#5227FF", light: "#4318D6" },
  "halcyon":       { dark: "#b3a0ff", light: "#6e4fc1" },
  "meridian":      { dark: "#81b2ff", light: "#2865c3" },
  "cinder":        { dark: "#8bb7db", light: "#446d8f" },
  "aurelian":      { dark: "#e5a323", light: "#8b6000" },
  "thicket":       { dark: "#68ca80", light: "#0a7e3a" },
  "vermillion":    { dark: "#ff8987", light: "#b3363d" },
  // The loud half of the Nexis set.
  "hotwire":       { dark: "#ff8798", light: "#bc1f4b" },
  "tangerine":     { dark: "#ff8f51", light: "#a74900" },
  "sulfur":        { dark: "#d0af00", light: "#7c6700" },
  "acid":          { dark: "#8ec629", light: "#527700" },
  "absinthe":      { dark: "#00d097", light: "#007c59" },
  "cyanotype":     { dark: "#00c9cf", light: "#00787b" },
  "glacier":       { dark: "#00c5ea", light: "#00758d" },
  "ultramarine":   { dark: "#96acff", light: "#4759d1" },
  "ultraviolet":   { dark: "#d190ff", light: "#8a3db8" },
  "synthwave":     { dark: "#fd7ad6", light: "#aa2b8a" },
  // Gradients: generated from GRADIENT_THEMES in generate-theme-palettes.py.
  "violet-daybreak":{ dark: "#f886bb", light: "#a63c72" },
  "peach-sunrise":  { dark: "#ff8d65", light: "#b13e06" },
  "sakura-pond":    { dark: "#fe82b6", light: "#ab366e" },
  "lagoon-morning": { dark: "#00cbc6", light: "#007976" },
  "sunflower-noon": { dark: "#dea700", light: "#856300" },
  "bamboo-light":   { dark: "#a5be43", light: "#607200" },
  "camellia-dusk":  { dark: "#fb83bf", light: "#a83876" },
  "orchid-twilight":{ dark: "#ff85a4", light: "#b32f5c" },
  "star-river":     { dark: "#b0a2ff", light: "#6a57b3" },
  "glacier-sky":    { dark: "#40befd", light: "#00729f" },
  "candy-bloom":    { dark: "#ff81b6", light: "#ae316e" },
  "champagne-haze": { dark: "#d6a771", light: "#8a5f28" },
  "peach-sunset":   { dark: "#f29676", light: "#a14d2f" },
  "blue-hour":      { dark: "#8bafff", light: "#4365b3" },
  "apricot-dream":  { dark: "#e79e6b", light: "#985521" },
  "solar-cream":    { dark: "#d4ab4f", light: "#856300" },
  "acid-lagoon":    { dark: "#8fc531", light: "#527700" },
  "midnight-bloom": { dark: "#ff81b6", light: "#ae316e" },
  "peacock":        { dark: "#8bafff", light: "#3a61c4" },
  "electric-dream": { dark: "#00cbc6", light: "#007976" },
  "cherry-cola":    { dark: "#ff8b79", light: "#af3e30" },
  "rose-gold":      { dark: "#e99c70", light: "#9a5328" },
  "steel-sky":      { dark: "#7fb6ee", light: "#386ca0" },
  "tropical-punch": { dark: "#ff9213", light: "#9a5500" },
  "volcanic":       { dark: "#ff8e59", light: "#ab4500" },
  "cotton-candy":   { dark: "#ea91bc", light: "#9a4873" },
  "matcha-latte":   { dark: "#98c06d", light: "#517621" },
  "deep-ocean":     { dark: "#0cc1fd", light: "#007399" },
  "coral-reef":     { dark: "#ff8b79", light: "#b63325" },
  "lilac-haze":     { dark: "#a9a5ff", light: "#635bb0" },
  "desert-sand":    { dark: "#e2a355", light: "#915b00" },
  "neon-citrus":    { dark: "#afbd00", light: "#677000" },
  "sea-glass":      { dark: "#58c8ad", light: "#007b66" },
  "watermelon":     { dark: "#ff869c", light: "#b42f52" },
  "mango-tango":    { dark: "#f29b00", light: "#915b00" },
  "aurora-night":   { dark: "#40cd9b", light: "#007c59" },
};

const FALLBACK = FOLDER_COLORS["nexis-default"];

export function getFolderColor(
  themeId: string,
  resolvedMode: "dark" | "light",
): string {
  return (FOLDER_COLORS[themeId] ?? FALLBACK)[resolvedMode];
}
