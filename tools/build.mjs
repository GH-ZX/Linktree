// Builds the whole site from site.json into _site/: the contact page, the developer page,
// the print page with the QR and the A5 desk card, the ShamCash code, icons and the link preview.
// Run: npm run build   (GitHub Actions runs it on every push and publishes _site to Pages)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Resvg } from "@resvg/resvg-js";
import { palette, rgba } from "./lib/color.mjs";
import { qrSvg } from "./lib/qr.mjs";
import { scCard, NAVY } from "./lib/shamcash.mjs";
import { BRAND, LINE, lineSvg, brandSvg } from "./lib/icons.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "_site");
const T = (p) => path.join(ROOT, "template", p);
const warn = (m) => console.warn("⚠ " + m);

// ---------- read site.json ----------

let S;
try {
  S = JSON.parse(fs.readFileSync(path.join(ROOT, "site.json"), "utf8"));
} catch (e) {
  console.error("✖ site.json is not valid JSON: " + e.message + "\n  Check for a missing comma or quote near that position.");
  process.exit(1);
}
const str = (v) => (typeof v === "string" ? v.trim() : "");
const list = (v) => (Array.isArray(v) ? v : []);
const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const name = str(S.name);
if (!name) { console.error("✖ site.json: \"name\" is empty."); process.exit(1); }
const C = palette(str(S.theme) || "sun", S.colors || {});

// ---------- the page address (the QR points here) ----------

function siteUrl() {
  const domain = str(S.domain).replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  if (domain) return `https://${domain}/`;
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/?$/, "/");
  const repo = process.env.GITHUB_REPOSITORY;
  if (repo) {
    const [owner, project] = repo.split("/");
    const host = `${owner.toLowerCase()}.github.io`;
    return project.toLowerCase() === host ? `https://${host}/` : `https://${host}/${project}/`;
  }
  warn("No address known (not on GitHub and no domain in site.json); the QR points to http://localhost/. Set SITE_URL to test another one.");
  return "http://localhost/";
}
const URL_ = siteUrl();

// ---------- numbers and links ----------

const digits = (v) => str(v).replace(/[^\d]/g, "").replace(/^00/, "");
const prettyPhone = (v) => { const d = digits(v); if (!d) return ""; const m = d.match(/^(963)(\d{3})(\d{3})(\d{3})$/); return m ? `+${m[1]} ${m[2]} ${m[3]} ${m[4]}` : `+${d}`; };
const host = (u) => { try { return new URL(u).host.replace(/^www\./, ""); } catch { return u; } };
const withHttps = (u) => (/^https?:\/\//i.test(u) ? u : `https://${u}`);
const handle = (v) => str(v).replace(/^@/, "").replace(/^https?:\/\/[^/]+\//, "").replace(/\/$/, "");
const waLink = (number, text) => `https://wa.me/${digits(number)}${text ? `?text=${encodeURIComponent(text)}` : ""}`;

const LINK_KINDS = {
  telegram: (v) => { const isNum = /^\+?\d[\d\s]+$/.test(v); return { href: isNum ? `https://t.me/+${digits(v)}` : `https://t.me/${handle(v)}`, sub: isNum ? prettyPhone(v) : `@${handle(v)}`, title: "تيليجرام", icon: brandSvg("telegram"), cls: "tg", brand: "telegram" }; },
  instagram: (v) => ({ href: `https://www.instagram.com/${handle(v)}/`, sub: `@${handle(v)}`, title: "إنستغرام", icon: brandSvg("instagram"), cls: "ig", brand: "instagram" }),
  facebook: (v) => ({ href: /^https?:/.test(v) ? v : `https://www.facebook.com/${handle(v)}`, sub: /^https?:/.test(v) ? "صفحتنا على فيسبوك" : handle(v), ltr: !/^https?:/.test(v), title: "فيسبوك", icon: brandSvg("facebook"), cls: "fb", brand: "facebook" }),
  tiktok: (v) => { const u = /^https?:/.test(v) ? v.split("?")[0] : `https://www.tiktok.com/@${handle(v)}`; return { href: u, sub: "@" + handle(u).replace(/^@/, ""), title: "تيك توك", icon: brandSvg("tiktok"), cls: "tt", brand: "tiktok" }; },
  whatsapp: (v) => ({ href: waLink(v), sub: prettyPhone(v), title: "واتساب", icon: brandSvg("whatsapp"), cls: "wa", brand: "whatsapp" }),
  phone: (v) => ({ href: `tel:+${digits(v)}`, sub: prettyPhone(v), title: "اتصال مباشر", icon: lineSvg("phone"), cls: "plain" }),
  website: (v) => ({ href: withHttps(v), sub: host(withHttps(v)), title: "الموقع", icon: lineSvg("globe"), cls: "plain" }),
  store: (v) => ({ href: withHttps(v), sub: host(withHttps(v)), title: "المتجر", icon: lineSvg("bag"), cls: "plain" }),
  maps: (v) => ({ href: withHttps(v), sub: "افتح الموقع على الخريطة", title: "موقعنا", icon: lineSvg("pin"), cls: "plain", ltr: false }),
  email: (v) => ({ href: `mailto:${v}`, sub: v, title: "البريد", icon: lineSvg("mail"), cls: "plain" }),
  youtube: (v) => ({ href: withHttps(v), sub: host(withHttps(v)), title: "يوتيوب", icon: lineSvg("youtube"), cls: "plain" }),
  x: (v) => ({ href: /^https?:/.test(v) ? v : `https://x.com/${handle(v)}`, sub: `@${handle(v)}`, title: "إكس", icon: lineSvg("x"), cls: "plain" }),
  link: (v) => ({ href: withHttps(v), sub: host(withHttps(v)), title: "رابط", icon: lineSvg("link"), cls: "plain" }),
};
function makeLinks(items) {
  const out = [];
  for (const item of list(items)) {
    const value = str(item?.value);
    if (!value) continue;
    const kind = LINK_KINDS[str(item.type)];
    if (!kind) { warn(`links: unknown type "${item.type}" (skipped). Known: ${Object.keys(LINK_KINDS).join(", ")}`); continue; }
    const l = kind(value);
    out.push({ ...l, title: str(item.title) || l.title, sub: str(item.note) || l.sub, ltr: l.ltr !== false && !str(item.note) });
  }
  return out;
}

const WA = S.whatsapp || {};
const waNumber = str(WA.number);
const links = makeLinks(S.links);

// ---------- pictures ----------

/** "GH" stands for the GH. mark of م. أحمد غاوي, drawn in this page's colours. */
function ghPicture() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 120" role="img" aria-label="GH."><path d="M92 22H40L22 40V80L40 98H80V62H54" fill="none" stroke="${C.deep}" stroke-width="24"/><path d="M122 10V110M182 10V110M122 60H182" fill="none" stroke="${C.ink}" stroke-width="24"/><path d="M212 86H224L230 92V104L224 110H212L206 104V92Z" fill="${C.secondDeep}"/></svg>`;
  const buf = Buffer.from(svg);
  return { gh: true, svg, ext: "svg", buf, uri: `data:image/svg+xml;base64,${buf.toString("base64")}` };
}
function readPicture(rel) {
  const p = str(rel);
  if (!p) return null;
  if (p.toUpperCase() === "GH") return ghPicture();
  const file = path.join(ROOT, p);
  if (!fs.existsSync(file)) { warn(`${p} was not found; using the first letter of the name instead.`); return null; }
  const ext = path.extname(file).slice(1).toLowerCase();
  const mime = { svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg" }[ext];
  if (!mime) { warn(`${p}: use SVG, PNG or JPG for the logo (the print card can't read .${ext}).`); return null; }
  const buf = fs.readFileSync(file);
  return { file, ext: ext === "jpeg" ? "jpg" : ext, buf, uri: `data:${mime};base64,${buf.toString("base64")}` };
}
const logo = readPicture(S.logo);
const logoIsPhoto = logo && str(S.logoStyle) === "photo";
const initial = (n) => { const w = n.replace(/^(م\.|د\.|أ\.|المهندس|الدكتور|شركة|مؤسسة|متجر|مكتب)\s+/, ""); return Array.from(w.replace(/^ال/, ""))[0] || "•"; };
const LETTER = initial(name);

/** The logo for SVG art, filling a circle of radius r at (cx, cy). */
function logoArt(cx, cy, r, id) {
  if (logoIsPhoto) return `<clipPath id="${id}"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath><image href="${logo.uri}" x="${cx - r}" y="${cy - r}" width="${r * 2}" height="${r * 2}" preserveAspectRatio="xMidYMid slice" clip-path="url(#${id})"/>`;
  if (logo) { const s = r * 1.28; return `<image href="${logo.uri}" x="${cx - s / 2}" y="${cy - s / 2}" width="${s}" height="${s}" preserveAspectRatio="xMidYMid meet"/>`; }
  return `<text x="${cx}" y="${cy + r * 0.36}" text-anchor="middle" font-family="Tajawal" font-weight="800" font-size="${r * 1.05}" fill="${C.deep}">${esc(LETTER)}</text>`;
}

// ---------- rendering ----------

const FONT_DIR = path.join(ROOT, "tools", "fonts");
const FONTS = fs.readdirSync(FONT_DIR).filter((f) => f.endsWith(".ttf")).map((f) => path.join(FONT_DIR, f));
const png = (svg, width) => new Resvg(svg, { fitTo: { mode: "width", value: width }, font: { fontFiles: FONTS, loadSystemFonts: false, defaultFontFamily: "Tajawal" } }).render().asPng();
const inner = (svg) => svg.slice(svg.indexOf(">") + 1, svg.lastIndexOf("</svg>"));
/** A font size that keeps Arabic text of this length inside width w (Tajawal runs about 0.5em a letter). */
const fit = (text, w, max, k = 0.52) => Math.min(max, Math.floor(w / Math.max(1, Array.from(text).length * k)));

// ---------- output folders ----------

fs.rmSync(OUT, { recursive: true, force: true });
for (const d of ["", "assets", "assets/fonts", "dev", "print"]) fs.mkdirSync(path.join(OUT, d), { recursive: true });
const write = (rel, data) => fs.writeFileSync(path.join(OUT, rel), data);
const fileBase = (str(S.fileName) || (process.env.GITHUB_REPOSITORY || "").split("/")[1] || "page").replace(/[^\w.-]+/g, "-");

for (const f of fs.readdirSync(T("fonts"))) fs.copyFileSync(T(`fonts/${f}`), path.join(OUT, "assets/fonts", f));
fs.copyFileSync(T("shamcash-logo.svg"), path.join(OUT, "assets/shamcash-logo.svg"));
fs.copyFileSync(T("app.js"), path.join(OUT, "app.js"));
write(".nojekyll", "");
if (str(S.domain)) write("CNAME", str(S.domain).replace(/^https?:\/\//, "").replace(/\/.*$/, "") + "\n");

// styles: the template plus this page's colours
const root = `:root {
  --paper: ${C.paper}; --surface: #FFFFFF; --ink: ${C.ink}; --ink-2: ${C.ink2}; --muted: ${C.muted};
  --line: ${C.line}; --line-strong: ${C.dot}; --dot: ${C.dot};
  --accent: ${C.accent}; --deep: ${C.deep}; --soft: ${C.soft}; --mark: ${C.mark}; --on-dark: ${C.onDark};
  --second: ${C.second}; --second-deep: ${C.secondDeep}; --second-soft: ${C.secondSoft};
  --wa: #25D366; --navy: ${NAVY}; --navy-soft: #E7EBF5;
  --shadow: 0 1px 0 ${rgba(C.ink, 0.04)}, 0 10px 30px -14px ${rgba(C.ink, 0.22)};
  --radius: 22px; --ease: cubic-bezier(.2, .8, .2, 1);
  color-scheme: light;
}`;
write("styles.css", fs.readFileSync(T("styles.css"), "utf8").replace("/*ROOT*/", root));

let logoSrc = "";
if (logo) { logoSrc = `assets/logo.${logo.ext}`; fs.writeFileSync(path.join(OUT, logoSrc), logo.buf); }

// ---------- images: favicon, touch icon, link preview ----------

const favicon = logo?.gh
  ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="#FFFFFF"/><svg x="7" y="18" width="50" height="25" viewBox="0 0 240 120">${inner(logo.svg)}</svg></svg>`
  : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="${C.accent}"/><text x="32" y="45" text-anchor="middle" font-family="Tajawal, system-ui, sans-serif" font-weight="800" font-size="38" fill="${C.mark === C.accent ? C.ink : "#FFFFFF"}">${esc(LETTER)}</text></svg>`;
// The browser draws favicon.svg with its own fonts; the PNG versions are drawn here with Tajawal.
write("assets/favicon.svg", favicon);
write("assets/favicon.png", png(favicon, 64));
write("assets/apple-touch-icon.png", png(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 180"><rect width="180" height="180" fill="${logoIsPhoto ? C.paper : "#FFFFFF"}"/>${logo ? logoArt(90, 90, logoIsPhoto ? 90 : 66, "t") : `<rect width="180" height="180" fill="${C.accent}"/><text x="90" y="124" text-anchor="middle" font-family="Tajawal" font-weight="800" font-size="104" fill="${C.mark === C.accent ? C.ink : "#FFFFFF"}">${esc(LETTER)}</text>`}</svg>`, 180));

const tagline = str(S.tagline), about = str(S.about), status = str(S.status);
const values = list(S.values).map(str).filter(Boolean).slice(0, 4);
{
  const nameSize = fit(name, 600, 104), tagSize = fit(tagline, 600, 44, 0.48), aboutSize = fit(about, 600, 30, 0.46);
  const pill = status ? (() => { const fs_ = 27, w = Array.from(status).length * fs_ * 0.5 + 64; return `<rect x="${640 - w}" y="452" width="${w}" height="56" rx="28" fill="${C.second}" fill-opacity="0.3"/><text x="${612}" y="490" text-anchor="end" font-family="Tajawal" font-weight="700" font-size="${fs_}" fill="${C.secondDeep}">${esc(status)}</text>`; })() : "";
  const og = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630"><defs>
<pattern id="d" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="12" cy="12" r="1.5" fill="${C.dot}"/></pattern>
<radialGradient id="g" cx="0.78" cy="0.45" r="0.55"><stop offset="0" stop-color="${C.accent}" stop-opacity="0.34"/><stop offset="1" stop-color="${C.accent}" stop-opacity="0"/></radialGradient>
<radialGradient id="g2" cx="0.05" cy="1" r="0.5"><stop offset="0" stop-color="${C.second}" stop-opacity="0.32"/><stop offset="1" stop-color="${C.second}" stop-opacity="0"/></radialGradient></defs>
<rect width="1200" height="630" fill="${C.paper}"/><rect width="1200" height="630" fill="url(#d)"/><rect width="1200" height="630" fill="url(#g)"/><rect width="1200" height="630" fill="url(#g2)"/>
<g fill="none" stroke="${C.deep}" stroke-opacity="0.22" stroke-width="2"><circle cx="905" cy="300" r="215"/><circle cx="905" cy="300" r="268"/></g>
<circle cx="905" cy="300" r="172" fill="#FFFFFF"/>${logoArt(905, 300, logoIsPhoto ? 172 : 150, "o")}<circle cx="905" cy="300" r="172" fill="none" stroke="${C.accent}" stroke-opacity="0.4" stroke-width="12"/>
<text x="640" y="250" text-anchor="end" font-family="Tajawal" font-weight="800" font-size="${nameSize}" fill="${C.ink}">${esc(name)}</text>
<rect x="${640 - Math.min(560, Array.from(name).length * nameSize * 0.5)}" y="268" width="${Math.min(560, Array.from(name).length * nameSize * 0.5)}" height="16" rx="4" fill="${C.mark}"/>
${tagline ? `<text x="640" y="350" text-anchor="end" font-family="Tajawal" font-weight="700" font-size="${tagSize}" fill="${C.ink2}">${esc(tagline)}</text>` : ""}
${about && !status ? `<text x="640" y="420" text-anchor="end" font-family="Tajawal" font-weight="500" font-size="${aboutSize}" fill="${C.muted}">${esc(about)}</text>` : ""}
${values.length ? `<text x="640" y="415" text-anchor="end" font-family="Tajawal" font-weight="700" font-size="30" fill="${C.muted}">${esc(values.join("  ·  "))}</text>` : ""}
${pill}</svg>`;
  write("assets/og.png", png(og, 1200));
}

// ---------- ShamCash ----------

const SCH = S.shamcash || {};
const account = str(SCH.account).replace(/\s+/g, "");
if (account) {
  write("assets/shamcash-qr.svg", scCard(account).svg);
  write("assets/shamcash-qr.png", png(scCard(account, { footer: { bg: "#0B0F14", name: esc(name), number: account } }).svg, 1200));
}

// ---------- HTML pieces ----------

const GO = `<svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ext = (href) => (/^(https?:)/.test(href) ? ` target="_blank" rel="noopener"` : "");
let d = 0; // animation order
const R = (cls) => `class="${cls} rise" style="--d:${d++}"`;

function head({ title, description, base = "", noindex = false, og = true }) {
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <meta name="theme-color" content="${C.paper}">
  <meta name="color-scheme" content="light">${noindex ? `\n  <meta name="robots" content="noindex">` : ""}${og ? `
  <meta property="og:type" content="website">
  <meta property="og:locale" content="ar_SY">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:url" content="${URL_}">
  <meta property="og:image" content="${URL_}assets/og.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">` : ""}
  <link rel="icon" href="${base}assets/favicon.svg" type="image/svg+xml">
  <link rel="icon" href="${base}assets/favicon.png" type="image/png" sizes="64x64">
  <link rel="apple-touch-icon" href="${base}assets/apple-touch-icon.png">
  <link rel="preload" href="${base}assets/fonts/tajawal-arabic-800.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="${base}assets/fonts/tajawal-arabic-500.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="${base}styles.css">
</head>`;
}
const beacon = ({ img, alt, photo, base = "" }) => `<div ${R(`beacon${photo ? " beacon--photo" : ""}`)}>
        <span class="beacon__ring"></span><span class="beacon__ring"></span><span class="beacon__ring"></span>
        <div class="beacon__disc">${img ? `<img src="${base}${img}"${photo ? ` width="360" height="360"` : ` class="is-mark"`} alt="${esc(alt)}">` : `<span class="mono" aria-hidden="true">${esc(LETTER)}</span>`}</div>
      </div>`;
const waCard = ({ number, title, note, message }) => `<a ${R("wa press")} href="${waLink(number, message)}" target="_blank" rel="noopener">
        <span class="wa__icon" aria-hidden="true">${brandSvg("whatsapp")}</span>
        <span class="wa__text">
          <span class="wa__title">${esc(title)}</span>
          ${note ? `<span class="wa__sub">${esc(note)}</span>` : ""}
          <span class="wa__num" dir="ltr">${prettyPhone(number)}</span>
        </span>
        <span class="wa__go" aria-hidden="true">${GO}</span>
      </a>`;
const linkList = (items) => !items.length ? "" : `<ul ${R("links")}>${items.map((l) => `
        <li>
          <a class="link press" href="${esc(l.href)}"${ext(l.href)}>
            <span class="link__icon link__icon--${l.cls}" aria-hidden="true">${l.icon}</span>
            <span class="link__text"><span class="link__title">${esc(l.title)}</span><span class="link__sub"${l.ltr ? ` dir="ltr"` : ""}>${esc(l.sub)}</span></span>
            <span class="link__go" aria-hidden="true">${GO}</span>
          </a>
        </li>`).join("")}
      </ul>`;

// ---------- the contact page ----------

const services = list(S.services).filter((s) => str(s?.title));
const credit = S.credit !== false && S.developer && digits(S.developer.whatsapp) !== digits(waNumber);
const groups = account.match(/.{1,4}/g) || [];
const title = tagline ? `${name} · ${tagline}` : name;
const description = about || tagline || name;

d = 0;
const index = `${head({ title, description })}
<body data-title="${esc(name)}" data-file="${esc(fileBase)}">
  <div class="field" aria-hidden="true"></div>

  <main class="page">
    <header class="hero">
      ${beacon({ img: logoSrc, alt: `شعار ${name}`, photo: logoIsPhoto })}
      <h1 ${R("name")}><span class="name__mark">${esc(name)}</span></h1>
      ${tagline ? `<p ${R("lede")}>${esc(tagline)}</p>` : ""}
      ${about ? `<p ${R("about")}>${esc(about)}</p>` : ""}
      ${values.length ? `<ul ${R("values")}>${values.map((v) => `<li>${esc(v)}</li>`).join("")}</ul>` : ""}
      ${status ? `<p ${R("live")}>
        <span class="bars" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
        <span>${esc(status)}</span>
      </p>` : ""}
    </header>

    <section class="reach" aria-label="تواصل معنا">
      ${waNumber ? waCard({ number: waNumber, title: str(WA.title) || "راسلنا على واتساب", note: str(WA.note), message: str(WA.message) }) : ""}
      ${linkList(links)}
    </section>
${services.length ? `
    <section class="services" aria-labelledby="services-title">
      <h2 ${R("heading")} id="services-title"><span>${esc(str(S.servicesTitle) || "خدماتنا")}</span></h2>
      <ul class="tiles">${services.map((s) => `
        <li ${R("tile")}>
          <span class="tile__icon" aria-hidden="true">${lineSvg(LINE[str(s.icon)] ? str(s.icon) : "star")}</span>
          <b>${esc(str(s.title))}</b>${str(s.note) ? `<small>${esc(str(s.note))}</small>` : ""}
        </li>`).join("")}
      </ul>
    </section>
` : ""}${account ? `
    <section ${R("pay")} aria-labelledby="pay-title">
      <h2 class="heading" id="pay-title"><span>الدفع</span></h2>
      <div class="pay__card">
        <div class="pay__head">
          <img class="pay__logo" src="assets/shamcash-logo.svg" width="48" height="48" alt="">
          <div>
            <p class="pay__title">شام كاش</p>
            <p class="pay__hint">امسح الرمز من تطبيق شام كاش</p>
          </div>
        </div>
        <figure class="pay__code">
          <img src="assets/shamcash-qr.svg" alt="رمز حساب شام كاش لـ${esc(name)}">
          <span class="pay__scan" aria-hidden="true"></span>
        </figure>
        <div class="pay__account">
          <span class="pay__label">رقم الحساب</span>
          <code id="account" data-value="${esc(account)}" dir="ltr">${groups.join(" ")}</code>
        </div>
        <div class="pay__actions">
          <button type="button" class="btn btn--solid press" id="copy">
            <svg class="i-copy" width="17" height="17" viewBox="0 0 24 24" aria-hidden="true"><rect x="8.5" y="8.5" width="12" height="12" rx="3" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M15.5 5.6V5a2.5 2.5 0 0 0-2.5-2.5H6A2.5 2.5 0 0 0 3.5 5v7A2.5 2.5 0 0 0 6 14.5h.6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>
            <svg class="i-check" width="17" height="17" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
            <span>نسخ الرقم</span>
          </button>
          <button type="button" class="btn btn--ghost press" id="save" data-src="assets/shamcash-qr.png">
            <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5v11m0 0l-4.2-4.2M12 14.5l4.2-4.2M4.5 15.5v1.5a3 3 0 0 0 3 3h9a3 3 0 0 0 3-3v-1.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>
            <span>حفظ الرمز</span>
          </button>
        </div>${waNumber ? `
        <a class="receipt press" href="${waLink(waNumber, str(SCH.receipt) || "مرحباً، هذا إشعار التحويل عبر شام كاش")}" target="_blank" rel="noopener">
          <span class="receipt__icon" aria-hidden="true">${brandSvg("whatsapp")}</span>
          <span class="receipt__text"><b>بعد التحويل، أرسل الإشعار على واتساب</b><small>نثبّت الدفعة فور وصول الإشعار</small></span>
          <span class="link__go" aria-hidden="true">${GO}</span>
        </a>` : ""}
      </div>
    </section>
` : ""}
    <div ${R("end")}>
      <button type="button" class="share press" id="share">
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3.8m0 0L8 7.8M12 3.8l4 4M6.5 11H6a2.5 2.5 0 0 0-2.5 2.5v5A2.5 2.5 0 0 0 6 21h12a2.5 2.5 0 0 0 2.5-2.5v-5A2.5 2.5 0 0 0 18 11h-.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>
        <span>شارك الصفحة</span>
      </button>
    </div>
  </main>

  <footer class="foot">
    <span class="foot__arcs" aria-hidden="true"><i></i><i></i><i></i></span>
    <span>${esc(str(S.footer) || name)}</span>
  </footer>${credit ? `
  <p class="credit">تمّت البرمجة والتجهيز بواسطة <a href="dev/">${esc(str(S.developer.name))}</a></p>` : ""}

  <div class="toast" id="toast" role="status" aria-live="polite"></div>

  <script src="app.js" defer></script>
</body>
</html>
`;
write("index.html", index);

// ---------- the developer page ----------

if (credit) {
  const D = S.developer;
  const photo = readPicture(D.photo);
  if (photo) fs.writeFileSync(path.join(OUT, `assets/developer.${photo.ext}`), photo.buf);
  const devLinks = makeLinks([
    { type: "telegram", value: str(D.telegram), note: "" },
    { type: "instagram", value: str(D.instagram) },
    { type: "store", value: str(D.store), title: "متجري GH Store" },
    { type: "website", value: str(D.website), title: "موقعي وأعمالي" },
  ]);
  d = 0;
  const dev = `${head({ title: `${str(D.name)} · مبرمج هذه الصفحة`, description: `تواصل مع ${str(D.name)}، مبرمج صفحة ${name}: صفحات تواصل مع رمز QR، متاجر، بوتات تيليجرام ومواقع.`, base: "../", noindex: true, og: false })}
<body data-title="${esc(str(D.name))}">
  <div class="field" aria-hidden="true"></div>

  <main class="page">
    <a ${R("back press")} href="../">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
      <span>صفحة ${esc(name)}</span>
    </a>

    <header class="hero">
      ${beacon({ img: photo ? `assets/developer.${photo.ext}` : "", alt: photo && photo.ext === "svg" ? `شعار ${str(D.name)}` : `صورة ${str(D.name)}`, photo: Boolean(photo) && photo.ext !== "svg", base: "../" })}
      <p ${R("kicker")}>مبرمج هذه الصفحة</p>
      <h1 ${R("name")}><span class="name__mark">${esc(str(D.name))}</span></h1>
      ${str(D.tagline) ? `<p ${R("lede")}>${esc(str(D.tagline))}</p>` : ""}
      <p ${R("live")}>
        <span class="bars" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
        <span>صفحة تواصل مع رمز QR لعملك</span>
      </p>
    </header>

    <section class="reach" aria-label="تواصل مع المبرمج">
      ${str(D.whatsapp) ? waCard({ number: str(D.whatsapp), title: "اطلب صفحة مثلها", note: "راسلني على واتساب", message: `مرحباً، شاهدت صفحة ${name} وأريد صفحة تواصل مثلها.` }) : ""}
      ${linkList(devLinks)}
    </section>
  </main>

  <footer class="foot">
    <span class="foot__arcs" aria-hidden="true"><i></i><i></i><i></i></span>
    <span>${esc(str(D.footer) || str(D.name))}</span>
  </footer>
</body>
</html>
`;
  write("dev/index.html", dev);
}

// ---------- print: the page QR and the A5 desk card ----------

const qrCenter = logo ? (x, y, s) => (logoIsPhoto
  ? `<clipPath id="qc"><circle cx="${x + s / 2}" cy="${y + s / 2}" r="${s / 2}"/></clipPath><image href="${logo.uri}" x="${x}" y="${y}" width="${s}" height="${s}" preserveAspectRatio="xMidYMid slice" clip-path="url(#qc)"/>`
  : `<image href="${logo.uri}" x="${x}" y="${y}" width="${s}" height="${s}" preserveAspectRatio="xMidYMid meet"/>`)
  : (x, y, s) => `<text x="${x + s / 2}" y="${y + s * 0.8}" text-anchor="middle" font-family="Tajawal" font-weight="800" font-size="${s * 0.95}" fill="${C.deep}">${esc(LETTER)}</text>`;
const pageQr = qrSvg(URL_, { ink: C.ink, center: qrCenter, title: esc(name) });
write("print/qr.svg", pageQr);
write("print/qr.png", png(pageQr, 2400));

const W = 1748, H = 2480; // A5 at 300 dpi
const defs = `<pattern id="dots" width="44" height="44" patternUnits="userSpaceOnUse"><circle cx="22" cy="22" r="2.8" fill="${C.dot}"/></pattern>
<radialGradient id="glow" cx="0.5" cy="0.06" r="0.62"><stop offset="0" stop-color="${C.accent}" stop-opacity="0.3"/><stop offset="1" stop-color="${C.accent}" stop-opacity="0"/></radialGradient>
<radialGradient id="glow2" cx="1" cy="1" r="0.55"><stop offset="0" stop-color="${C.second}" stop-opacity="0.28"/><stop offset="1" stop-color="${C.second}" stop-opacity="0"/></radialGradient>
<linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0.3" stop-color="${C.paper}" stop-opacity="0"/><stop offset="0.8" stop-color="${C.paper}" stop-opacity="0.75"/></linearGradient>
<radialGradient id="ig" cx="0.3" cy="1.07" r="1.2"><stop offset="0" stop-color="#FDF497"/><stop offset="0.45" stop-color="#FD5949"/><stop offset="0.6" stop-color="#D6249F"/><stop offset="0.9" stop-color="#285AEB"/></radialGradient>`;
const ground = `<rect width="${W}" height="${H}" fill="${C.paper}"/><rect width="${W}" height="${H}" fill="url(#dots)"/><rect width="${W}" height="${H}" fill="url(#fade)"/><rect width="${W}" height="${H}" fill="url(#glow)"/><rect width="${W}" height="${H}" fill="url(#glow2)"/>`;
const doc = (body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><defs>${defs}</defs>${ground}${body}</svg>`;
const qrSide = (svg) => +svg.match(/viewBox="0 0 ([\d.]+)/)[1];
const qrPanel = (svg, x, y, size) => {
  const pad = 46, b = 92, sw = 8, n = qrSide(svg);
  const px = x - pad, py = y - pad, ps = size + pad * 2, g = 28, bx = px - g, by = py - g, bs = ps + g * 2;
  const br = (dd) => `<path d="${dd}" fill="none" stroke="${C.deep}" stroke-width="${sw}" stroke-linecap="round"/>`;
  return `<rect x="${px}" y="${py}" width="${ps}" height="${ps}" rx="54" fill="#FFFFFF" stroke="${C.line}" stroke-width="2"/>
<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 ${n} ${n}">${inner(svg)}</svg>
${br(`M${bx} ${by + b}V${by + 40}a40 40 0 0 1 40 -40H${bx + b}`)}${br(`M${bx + bs - b} ${by}H${bx + bs - 40}a40 40 0 0 1 40 40V${by + b}`)}
${br(`M${bx} ${by + bs - b}V${by + bs - 40}a40 40 0 0 0 40 40H${bx + b}`)}${br(`M${bx + bs - b} ${by + bs}H${bx + bs - 40}a40 40 0 0 0 40 -40V${by + bs - b}`)}`;
};
const ICON = {
  whatsapp: { bg: "#25D366", fg: "#FFFFFF", scale: 0.6 },
  telegram: { bg: "#FFFFFF", fg: "#229ED9", full: true },
  instagram: { bg: "url(#ig)", fg: "#FFFFFF" },
  facebook: { bg: "#1877F2", fg: "#FFFFFF", scale: 0.6 },
  tiktok: { bg: "#111111", fg: "#FFFFFF", scale: 0.5 },
};
const icon = (id, cx, cy, s) => { const i = ICON[id], g = i.full ? s : s * (i.scale || 0.52); return `<circle cx="${cx}" cy="${cy}" r="${s / 2}" fill="${i.bg}"/><svg x="${cx - g / 2}" y="${cy - g / 2}" width="${g}" height="${g}" viewBox="0 0 24 24"><path fill="${i.fg}" d="${BRAND[id]}"/></svg>`; };
const beaconArt = (cx, cy, r) => `<g fill="none" stroke-width="5"><circle cx="${cx}" cy="${cy}" r="${r * 1.24}" stroke="${C.deep}" stroke-opacity="0.28"/><circle cx="${cx}" cy="${cy}" r="${r * 1.46}" stroke="${C.second}" stroke-opacity="0.5" stroke-dasharray="4 22" stroke-linecap="round"/></g>
<circle cx="${cx}" cy="${cy}" r="${r + 22}" fill="${C.accent}" fill-opacity="0.22"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="#FFFFFF"/>${logoArt(cx, cy, logoIsPhoto ? r - 10 : r * 0.78, "b")}`;

const brands = [...(waNumber ? ["whatsapp"] : []), ...links.map((l) => l.brand).filter(Boolean)].filter((v, i, a) => a.indexOf(v) === i).slice(0, 5).reverse();
const nameSize = fit(name, 1480, 190), tagSize = fit(tagline, 1480, 66, 0.5);
const markW = Math.min(1480, Array.from(name).length * nameSize * 0.5);
const qrSize = 820;
const front = doc(`
${beaconArt(W / 2, 360, 200)}
<text x="${W / 2}" y="830" text-anchor="middle" font-family="Tajawal" font-weight="800" font-size="${nameSize}" fill="${C.ink}">${esc(name)}</text>
<rect x="${W / 2 - markW / 2}" y="852" width="${markW}" height="26" rx="8" fill="${C.mark}"/>
${tagline ? `<text x="${W / 2}" y="975" text-anchor="middle" font-family="Tajawal" font-weight="700" font-size="${tagSize}" fill="${C.ink2}">${esc(tagline)}</text>` : ""}
${qrPanel(pageQr, (W - qrSize) / 2, 1110, qrSize)}
<text x="${W / 2}" y="2120" text-anchor="middle" font-family="Tajawal" font-weight="800" font-size="76" fill="${C.ink}">امسح الرمز وتواصل معنا</text>
${brands.map((id, k) => icon(id, W / 2 + (k - (brands.length - 1) / 2) * 150, 2245, 104)).join("")}
${waNumber ? `<text x="${W / 2}" y="2400" text-anchor="middle" font-family="Tajawal" font-weight="800" font-size="62" fill="${C.ink}" letter-spacing="2">${prettyPhone(waNumber)}</text>` : ""}
`);
write("print/card-front.png", png(front, W));

if (account) {
  const sc = scCard(account);
  const cw = 820, ch = (cw * sc.height) / sc.width, stW = 1200, stH = ch + 180, stX = (W - stW) / 2, stY = 560;
  const g4 = account.match(/.{1,4}/g);
  const back = doc(`
<defs><radialGradient id="stageGlow" cx="0.5" cy="0" r="0.75"><stop offset="0" stop-color="#7486E0" stop-opacity="0.32"/><stop offset="1" stop-color="#7486E0" stop-opacity="0"/></radialGradient></defs>
<text x="${W / 2}" y="330" text-anchor="middle" font-family="Tajawal" font-weight="800" font-size="130" fill="${C.ink}">ادفع عبر شام كاش</text>
<text x="${W / 2}" y="440" text-anchor="middle" font-family="Tajawal" font-weight="500" font-size="56" fill="${C.muted}">امسح الرمز من تطبيق شام كاش وحوّل المبلغ مباشرة</text>
<rect x="${stX}" y="${stY}" width="${stW}" height="${stH}" rx="70" fill="#0B0F14"/><rect x="${stX}" y="${stY}" width="${stW}" height="${stH}" rx="70" fill="url(#stageGlow)"/>
<svg x="${(W - cw) / 2}" y="${stY + 90}" width="${cw}" height="${ch}" viewBox="0 0 ${sc.width} ${sc.height}">${inner(sc.svg)}</svg>
<text x="${W / 2}" y="${stY + stH + 105}" text-anchor="middle" font-family="Tajawal" font-weight="700" font-size="46" fill="${C.muted}">رقم الحساب</text>
<text x="${W / 2}" y="${stY + stH + 195}" text-anchor="middle" font-family="Tajawal" font-weight="800" font-size="62" fill="${NAVY}" letter-spacing="3">${g4.slice(0, 4).join("  ")}</text>
<text x="${W / 2}" y="${stY + stH + 285}" text-anchor="middle" font-family="Tajawal" font-weight="800" font-size="62" fill="${NAVY}" letter-spacing="3">${g4.slice(4).join("  ")}</text>
${waNumber ? `<rect x="${(W - 1240) / 2}" y="2180" width="1240" height="150" rx="75" fill="#25D366" fill-opacity="0.12" stroke="#25D366" stroke-opacity="0.4" stroke-width="3"/>
${icon("whatsapp", (W + 1240) / 2 - 80, 2255, 96)}
<text x="${(W + 1240) / 2 - 158}" y="2240" text-anchor="end" font-family="Tajawal" font-weight="800" font-size="50" fill="${C.ink}">بعد التحويل أرسل الإشعار على واتساب</text>
<text x="${(W + 1240) / 2 - 158}" y="2302" text-anchor="end" font-family="Tajawal" font-weight="700" font-size="44" fill="#1E7A43">${prettyPhone(waNumber)}</text>` : ""}
<text x="${W / 2}" y="2420" text-anchor="middle" font-family="Tajawal" font-weight="800" font-size="48" fill="${C.ink2}">${esc(name)}</text>
`);
  write("print/card-back.png", png(back, W));
}

// The print page: open it, press Print, and the card comes out at A5 (or download the files).
d = 0;
const sheet = (file, label) => `<li class="sheet rise" style="--d:${d++}">
        <p class="sheet__name no-print">${label}</p>
        <img src="${file}" width="${W}" height="${H}" alt="${label}">
        <div class="sheet__row no-print"><a class="btn btn--ghost press" href="${file}" download="${fileBase}-${file.replace(".png", "")}.png">تحميل</a></div>
      </li>`;
write("print/index.html", `${head({ title: `ملفات الطباعة · ${name}`, description: `رمز QR وبطاقة A5 لصفحة ${name}`, base: "../", noindex: true, og: false })}
<body>
  <div class="field" aria-hidden="true"></div>
  <main class="page">
    <a class="back press no-print" href="../"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg><span>صفحة ${esc(name)}</span></a>
    <header class="hero no-print"><h1 class="name"><span class="name__mark">ملفات الطباعة</span></h1><p class="lede">بطاقة A5 للمكتب، ورمز QR وحده</p></header>
    <button type="button" class="btn btn--solid btn--print press no-print" onclick="print()">اطبع البطاقة (A5)</button>
    <ul class="sheets">
      ${sheet("card-front.png", "الوجه الأمامي")}
      ${account ? sheet("card-back.png", "الوجه الخلفي: شام كاش") : ""}
    </ul>
    <div class="sheet no-print">
      <p class="sheet__name">رمز QR وحده</p>
      <img src="qr.svg" alt="رمز QR لصفحة ${esc(name)}">
      <div class="sheet__row"><a class="btn btn--ghost press" href="qr.svg" download="${fileBase}-QR.svg">SVG للمطبعة</a><a class="btn btn--ghost press" href="qr.png" download="${fileBase}-QR.png">PNG</a></div>
    </div>
    <p class="print-note no-print">الرمز يفتح: <span dir="ltr">${esc(URL_)}</span></p>
  </main>
</body>
</html>
`);

console.log(`✓ Built _site for ${name}\n  page:  ${URL_}\n  print: ${URL_}print/${credit ? `\n  dev:   ${URL_}dev/` : ""}`);
