// Reads the built QR codes back to make sure they scan: the page QR, the ShamCash code and both card faces.
// Run after a build: npm run check
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PNG } from "pngjs";
import jsQR from "jsqr";

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "_site");
const read = (rel) => {
  const file = path.join(OUT, rel);
  if (!fs.existsSync(file)) return null;
  const img = PNG.sync.read(fs.readFileSync(file));
  return jsQR(new Uint8ClampedArray(img.data), img.width, img.height)?.data ?? "";
};
const site = JSON.parse(fs.readFileSync(path.join(OUT, "..", "site.json"), "utf8"));
const html = fs.readFileSync(path.join(OUT, "index.html"), "utf8");
const url = html.match(/property="og:url" content="([^"]+)"/)[1];
const account = String(site.shamcash?.account || "").replace(/\s+/g, "");

let bad = 0;
const expect = (rel, want) => {
  const got = read(rel);
  if (got === null) return;
  const ok = got === want;
  if (!ok) bad++;
  console.log(`${ok ? "✓" : "✖"} ${rel}${ok ? "" : `  read "${got}", expected "${want}"`}`);
};
expect("print/qr.png", url);
expect("print/card-front.png", url);
if (account) { expect("assets/shamcash-qr.png", account); expect("print/card-back.png", account); }
process.exit(bad ? 1 : 0);
