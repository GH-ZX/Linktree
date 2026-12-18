// A QR as one SVG string: rounded finder eyes, square data modules (any scanner reads them),
// and an optional picture on a white plate in the middle (then error correction H is used).
import QRCode from "qrcode";

const r2 = (n) => Math.round(n * 1000) / 1000;
export function roundRect(x, y, w, h, r) {
  const k = Math.min(r, w / 2, h / 2);
  return `M${r2(x + k)} ${r2(y)}H${r2(x + w - k)}A${r2(k)} ${r2(k)} 0 0 1 ${r2(x + w)} ${r2(y + k)}V${r2(y + h - k)}A${r2(k)} ${r2(k)} 0 0 1 ${r2(x + w - k)} ${r2(y + h)}H${r2(x + k)}A${r2(k)} ${r2(k)} 0 0 1 ${r2(x)} ${r2(y + h - k)}V${r2(y + k)}A${r2(k)} ${r2(k)} 0 0 1 ${r2(x + k)} ${r2(y)}Z`;
}

/** center: (x, y, size) => svg markup drawn inside the middle plate. */
export function qrSvg(text, { ink, eye = ink, bg = "#FFFFFF", center = null, plate = "#FFFFFF", margin = 4, title = "" }) {
  const qr = QRCode.create(text, { errorCorrectionLevel: center ? "H" : "Q" });
  const n = qr.modules.size;
  const dark = (r, c) => qr.modules.data[r * n + c] === 1;
  const full = n + margin * 2;
  let hole = null;
  if (center) {
    let w = Math.round(n * 0.24);
    if ((n - w) % 2) w += 1;
    hole = { x: (n - w) / 2, w };
  }
  const inEye = (r, c) => (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);
  const underHole = (r, c) => hole && c >= hole.x - 0.5 && c < hole.x + hole.w + 0.5 && r >= hole.x - 0.5 && r < hole.x + hole.w + 0.5;

  let dots = "";
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++)
      if (dark(r, c) && !inEye(r, c) && !underHole(r, c)) dots += roundRect(c + margin + 0.02, r + margin + 0.02, 0.96, 0.96, 0.22);

  const eyeAt = (r, c) => {
    const x = c + margin, y = r + margin;
    return `<path d="${roundRect(x, y, 7, 7, 2.2)}${roundRect(x + 1, y + 1, 5, 5, 1.5)}" fill="${eye}" fill-rule="evenodd"/><path d="${roundRect(x + 2, y + 2, 3, 3, 1)}" fill="${eye}"/>`;
  };

  let middle = "";
  if (center) {
    const x = hole.x + margin - 0.3, w = hole.w + 0.6, pad = w * 0.12;
    middle = `<path d="${roundRect(x, x, w, w, w * 0.24)}" fill="${plate}"/>` + center(r2(x + pad), r2(x + pad), r2(w - pad * 2));
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${full} ${full}" role="img"${title ? ` aria-label="${title}"` : ""}>` +
    (title ? `<title>${title}</title>` : "") +
    `<rect width="${full}" height="${full}" fill="${bg}"/><path d="${dots}" fill="${ink}"/>` +
    eyeAt(0, 0) + eyeAt(0, n - 7) + eyeAt(n - 7, 0) + middle + `</svg>`
  );
}
