// A ShamCash code drawn the way the ShamCash app shares one: navy square modules on a white
// card with the ShamCash logo on a tab above it, nothing in the middle (customers know it on sight).
import QRCode from "qrcode";
import fs from "node:fs";

const r2 = (v) => Math.round(v * 1000) / 1000;
const rr = (x, y, w, h, r) =>
  `M${r2(x + r)} ${r2(y)}H${r2(x + w - r)}A${r} ${r} 0 0 1 ${r2(x + w)} ${r2(y + r)}V${r2(y + h - r)}A${r} ${r} 0 0 1 ${r2(x + w - r)} ${r2(y + h)}H${r2(x + r)}A${r} ${r} 0 0 1 ${r2(x)} ${r2(y + h - r)}V${r2(y + r)}A${r} ${r} 0 0 1 ${r2(x + r)} ${r2(y)}Z`;

const SC = fs.readFileSync(new URL("../../template/shamcash-logo.svg", import.meta.url), "utf8");
const SC_INNER = SC.slice(SC.indexOf("<defs>"), SC.lastIndexOf("</svg>"));
export const NAVY = "#344672";

/** Returns { svg, width, height }. footer: { bg, name, number } adds a dark band under the card (for the saved PNG). */
export function scCard(text, { ink = NAVY, footer = null } = {}) {
  const qr = QRCode.create(text, { errorCorrectionLevel: "M" });
  const n = qr.modules.size;
  const dark = (r, c) => qr.modules.data[r * n + c] === 1;
  const pad = 3, W = n + pad * 2;
  const tabW = Math.round(W * 0.27), tabH = Math.round(W * 0.2), tabR = 1.4, fil = 0.9;
  const m = footer ? 3.2 : 0.2;
  const top = m + tabH, left = m, ox = left + pad, oy = top + pad;
  const inEye = (r, c) => (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);

  let mods = "";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (dark(r, c) && !inEye(r, c)) mods += `M${ox + c} ${oy + r}h1.02v1.02h-1.02Z`;
  const eye = (r, c) => { const x = ox + c, y = oy + r; return rr(x, y, 7, 7, 1.5) + rr(x + 1, y + 1, 5, 5, 0.75) + rr(x + 2, y + 2, 3, 3, 0.7); };

  const cx = left + W / 2, tx0 = cx - tabW / 2, tx1 = cx + tabW / 2, R = 2;
  const card =
    `M${left + R} ${top}H${tx0 - fil}A${fil} ${fil} 0 0 0 ${tx0} ${top - fil}V${top - tabH + tabR}A${tabR} ${tabR} 0 0 1 ${tx0 + tabR} ${top - tabH}` +
    `H${tx1 - tabR}A${tabR} ${tabR} 0 0 1 ${tx1} ${top - tabH + tabR}V${top - fil}A${fil} ${fil} 0 0 0 ${tx1 + fil} ${top}` +
    `H${left + W - R}A${R} ${R} 0 0 1 ${left + W} ${top + R}V${top + W - R}A${R} ${R} 0 0 1 ${left + W - R} ${top + W}H${left + R}A${R} ${R} 0 0 1 ${left} ${top + W - R}V${top + R}A${R} ${R} 0 0 1 ${left + R} ${top}Z`;
  const lh = tabH * 0.78, lw = (lh * 374) / 424;
  const logo = `<svg x="${r2(cx - lw / 2)}" y="${r2(top - tabH + (tabH - lh) / 2 + 0.15)}" width="${r2(lw)}" height="${r2(lh)}" viewBox="440 686 374 424">${SC_INNER}</svg>`;

  const width = W + m * 2;
  let height = top + W + m, back = "", foot = "";
  if (footer) {
    height = top + W + 8.6;
    back = `<rect width="${width}" height="${r2(height)}" fill="${footer.bg}"/>`;
    foot =
      `<text x="${cx}" y="${r2(top + W + 3.6)}" text-anchor="middle" font-family="Tajawal" font-weight="800" font-size="2.5" fill="#FFFFFF">${footer.name}</text>` +
      `<text x="${cx}" y="${r2(top + W + 6.6)}" text-anchor="middle" font-family="Tajawal" font-weight="500" font-size="1.85" fill="#FFFFFF" opacity="0.92">${footer.number}</text>`;
  }
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${r2(width)} ${r2(height)}"><title>ShamCash</title>${back}` +
    `<path d="${card}" fill="#FFFFFF"/>${logo}<path d="${mods}" fill="${ink}" shape-rendering="crispEdges"/>` +
    `<path d="${eye(0, 0)}${eye(0, n - 7)}${eye(n - 7, 0)}" fill="${ink}" fill-rule="evenodd"/>${foot}</svg>`;
  return { svg, width, height };
}
