// Palettes. A preset gives every colour; colors.accent / colors.second in site.json override two of them.
export const PRESETS = {
  sun:   { paper: "#F6F4EE", ink: "#141414", accent: "#F7CE10", second: "#92CD97", dot: "#DCD6C6" },
  mint:  { paper: "#F1F6F4", ink: "#0F1A17", accent: "#0E8A78", second: "#C9A227", dot: "#CFE0DA" },
  ocean: { paper: "#F2F5FA", ink: "#0E1626", accent: "#2563EB", second: "#F5A524", dot: "#D3DCEB" },
  rose:  { paper: "#FAF4F4", ink: "#1C1214", accent: "#E0245E", second: "#F3B13B", dot: "#EAD6D9" },
  plum:  { paper: "#F6F3F8", ink: "#17121C", accent: "#7C3AED", second: "#22C3A6", dot: "#DDD4E6" },
  sand:  { paper: "#F7F2EA", ink: "#1D1712", accent: "#C2702E", second: "#5E8C61", dot: "#E2D6C3" },
};

const hex = (h) => { const s = h.replace("#", ""); const f = s.length === 3 ? s.split("").map((c) => c + c).join("") : s; return [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16)); };
const toHex = (rgb) => "#" + rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("").toUpperCase();
export const mix = (a, b, t) => { const x = hex(a), y = hex(b); return toHex(x.map((v, i) => v + (y[i] - v) * t)); };
export const rgba = (h, a) => `rgba(${hex(h).join(", ")}, ${a})`;
const lum = (h) => { const [r, g, b] = hex(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const isLight = (h) => lum(h) > 0.45;
/** The colour darkened until it reads as text on white (contrast about 4.5:1). */
export const readable = (h) => { let c = h; for (let i = 0; i < 12 && lum(c) > 0.18; i++) c = mix(c, "#000000", 0.1); return c; };
const valid = (h) => typeof h === "string" && /^#?[0-9a-f]{3}([0-9a-f]{3})?$/i.test(h.trim());

/** Every colour the page, the link preview and the print card use. */
export function palette(theme = "sun", colors = {}) {
  const p = { ...(PRESETS[theme] || PRESETS.sun) };
  if (valid(colors.accent)) p.accent = "#" + colors.accent.trim().replace("#", "");
  if (valid(colors.second)) p.second = "#" + colors.second.trim().replace("#", "");
  const light = isLight(p.accent);
  return {
    ...p,
    surface: "#FFFFFF",
    ink2: mix(p.ink, p.paper, 0.14),
    muted: mix(p.ink, p.paper, 0.4),
    line: mix(p.paper, p.ink, 0.09),
    // Text-safe accent: a light accent (yellow) is too pale to read on white, so it darkens.
    deep: readable(p.accent),
    soft: mix(p.accent, "#FFFFFF", light ? 0.72 : 0.86),
    // The band under the name: a light accent as is, a dark one as a tint so the name stays readable.
    mark: light ? p.accent : mix(p.accent, "#FFFFFF", 0.62),
    onDark: light ? p.accent : mix(p.accent, "#FFFFFF", 0.45),
    secondDeep: readable(p.second),
    secondSoft: mix(p.second, "#FFFFFF", 0.7),
  };
}
