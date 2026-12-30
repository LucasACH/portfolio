import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import zlib from "node:zlib";
import { build } from "esbuild";
import { minify } from "terser";
import { transform } from "lightningcss";
import { SITE, CHAIN, SHIELD, POOL, MARQUEE } from "../src/data.js";
import { blockHash, shortHash, fmtDate } from "../src/js/keccak.js";
import { buildFonts } from "./subset-fonts.mjs";

// `node scripts/build.mjs <dir>` builds somewhere other than dist/
const DIST = path.resolve(process.argv[2] || "dist");
// The directory is emptied first, so it may only hold what a build writes
const OURS = /^(f|f\.css|(app|s)\.\w+\.(js|css)|index\.(html|md)|_headers|_redirects|robots\.txt|sitemap\.xml|favicon\.(ico|svg)|(og|apple-touch-icon)\.png|\.DS_Store)$/;
const alien = fs.existsSync(DIST) && fs.readdirSync(DIST).find((name) => !OURS.test(name));
if (alien) throw new Error(`refusing to empty ${DIST}: ${alien} is not part of a build`);
fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });

// 1. Precompute real keccak-256 chain hashes at build time
let prev = "0".repeat(64);
const hashedChain = CHAIN.map((b, i) => {
  const hash = blockHash(i, b, prev);
  const entry = { ...b, n: i, parent: prev, hash };
  prev = hash;
  return entry;
});

// 2. Build self-hosted subsetted WOFF2 fonts
const fonts = await buildFonts(DIST);

// 3. Split CSS into critical (first view: intro + nav + hero + marquee) and deferred (below-the-fold)
// while keeping src/styles.css as a single hand-editable stylesheet.
const CRIT_RE =
  /(^|[\s,>~+])(:root|\*|html|body|a\b|button|input|textarea|::selection|:focus-visible|\.wrap|\.label|\.mask|\.skip|\.pin-spacer|\.intro|\.ic-|\.veil|\.aperture|#nav|\bnav\b|#themeBtn|#motionBtn|\.changing-pen|\.fold|\.hero|\.ledger|\.sr\b|\.hbot|\.hleft|\.state|\.caret|\.lede|\.hey|\.txfoot|\.txlinks|\.txvia|\.txf|\.txdata|\.txbar|\.btn|\.aw|\.marquee|\.track|\b@keyframes\s+caret\b)/;
const DEFER_ONLY_RE = /(\.chain|\.shield|\.pool|\.river|\.phd|\.gas|\.gbar|\.pstage|\.pcap|\.pk|\.pt|\.pd|\.panel|\.hashes|\.pill|\.stage|\.progress|\.verify|\.brick|\.ghost|\.scene|\.world|\bfooter\b|\.fin|\.ftop|\.gm\b|\.fcta|\.orb|\.flinks|\.wmbox|\.bigwm|\.fbar|\.fend|\.totop|\.cursor|\.ring|\.steps|\.peek|\.sbar|\.sb-|\.cv|\.lt-|\.writing|\.composing|\.fx-|\.inherited|\.txbar\.signing|\.changing-pen|\.ledger\.masked|\.intro \.aperture|:hover|:focus-visible|::selection|\.skip:focus|#chain|#shield|#foot|#ticks|@property|@container)/;

function splitCssBlocks(css) {
  // Strip comments first so braces inside comments never confuse splitting
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const crit = [];
  const defer = [];
  let i = 0;
  const n = clean.length;

  function parseRuleList(str, outC, outD) {
    let p = 0;
    const len = str.length;
    while (p < len) {
      while (p < len && /\s/.test(str[p])) p++;
      if (p >= len) break;
      const start = p;
      while (p < len && str[p] !== "{" && str[p] !== ";") p++;
      if (p >= len) break;
      if (str[p] === ";") {
        p++;
        outC.push(str.slice(start, p));
        continue;
      }
      const header = str.slice(start, p).trim();
      let depth = 0;
      const bodyStart = p + 1;
      while (p < len) {
        if (str[p] === "{") depth++;
        else if (str[p] === "}") {
          depth--;
          if (depth === 0) break;
        }
        p++;
      }
      const body = str.slice(bodyStart, p);
      p++;
      const full = `${header}{${body}}`;
      if (header.startsWith("@media") || header.startsWith("@supports")) {
        if (/max-height:\s*(540|319|400)px|max-width:\s*309px|hover:\s*hover/.test(header)) {
          outD.push(full);
          continue;
        }
        const subC = [];
        const subD = [];
        parseRuleList(body, subC, subD);
        if (subC.length) outC.push(`${header}{${subC.join("")}}`);
        if (subD.length) outD.push(`${header}{${subD.join("")}}`);
      } else if (header.startsWith("@keyframes")) {
        if (header.includes("caret")) outC.push(full);
        else outD.push(full);
      } else if (header.startsWith("@property") || header.startsWith("@container")) {
        outD.push(full);
      } else if (header === ".letter") {
        // Keep .letter{display:none} in critical so composer never flashes before deferred CSS loads
        outC.push(".letter{display:none}");
        outD.push(full);
      } else if (DEFER_ONLY_RE.test(header)) {
        outD.push(full);
      } else if (CRIT_RE.test(header)) {
        outC.push(full);
      } else {
        outD.push(full);
      }
    }
  }

  parseRuleList(clean, crit, defer);
  return { critCss: crit.join(""), deferCss: defer.join("") };
}

const rawCss = fs.readFileSync("src/styles.css", "utf8");
const { critCss, deferCss } = splitCssBlocks(rawCss);
const minCss = (src) =>
  transform({
    filename: "styles.css",
    code: Buffer.from(src),
    minify: true,
    targets: { chrome: 125 << 16, safari: (17 << 16) | (5 << 8), firefox: 125 << 16 },
  })
    .code.toString()
    .replace(/--lightningcss-(?:light|dark):[^;{}]*;?/g, "");

const critMin =
  minCss(critCss) +
  ".shield,.chain,.pool,footer{overflow:hidden;max-width:100%}.sbar,.cursor,.ring{position:fixed}";
const deferMin = fonts.cssDefer + minCss(deferCss);
const cssHash = crypto.createHash("sha256").update(deferMin).digest("hex").slice(0, 8);
const cssName = `s.${cssHash}.css`;
fs.writeFileSync(path.join(DIST, cssName), deferMin);
fs.writeFileSync(path.join(DIST, "f.css"), fonts.cssDeferNoJs);

// 4. Bundle + Terser-minify JS
const esRes = await build({
  entryPoints: ["src/js/main.js"],
  bundle: true,
  write: false,
  format: "iife",
  target: "es2022",
  minifySyntax: true,
  define: {
    __FONTS__: JSON.stringify(fonts.fontManifest),
    __EXT_FONTS__: JSON.stringify(fonts.extFontManifest),
  },
});
const terserRes = await minify(esRes.outputFiles[0].text, {
  ecma: 2022,
  compress: {
    passes: 5,
    pure_getters: true,
    unsafe_arrows: true,
    unsafe_methods: true,
    toplevel: true,
  },
  mangle: { toplevel: true, properties: { regex: /^_/ } },
});
const jsCode = terserRes.code;
const jsHash = crypto.createHash("sha256").update(jsCode).digest("hex").slice(0, 8);
const jsName = `app.${jsHash}.js`;
fs.writeFileSync(path.join(DIST, jsName), jsCode);

// 5. Pre-render all dynamic sections as real semantic HTML
const marqueeTrack = MARQUEE.map(
  (w, i) => `<span class="${i % 2 ? "o" : ""}">${w}</span><svg viewBox="0 0 24 24"><use href="#cubeicon"/></svg>`
).join("");
const marqueeSr = MARQUEE.join(", ") + ".";

const shieldPanels = SHIELD.map(
  (s) => `<article class="panel" data-h="${s.h}"><div class="num">${s.num}</div><h3${s.big ? ' class="big"' : ""}>${s.big || s.h}</h3><p class="pp">${s.p}</p></article>`
).join("");
const shieldTicks = SHIELD.map((s) => `<button aria-label="${s.step}"></button>`).join("");

const n = hashedChain.length;
// Only the two ends of the chain carry a pill. The status of every block is in the console's RPC
const chainStatus = (i) => (i === n - 1 ? '<span class="pill head">now</span>' : i === 0 ? '<span class="pill gen">genesis</span>' : "");
const blockDate = (b) => b.when ?? fmtDate(b.date);
// The page reads from the head back to genesis: each panel's parent hash is the next panel's hash
const newestFirst = [...hashedChain].reverse();
const chainPanels = newestFirst
  .map(
    (b) =>
      `<article class="panel" data-n="${b.n}" data-date="${b.date}" data-hash="${b.hash}" data-parent="${b.parent}"><div class="num">#${b.n} ${chainStatus(b.n)} <span class="d">${blockDate(b)}</span></div><h3>${b.title}</h3><ul>${b.txs.map((t, k) => `<li><span class="tid">tx ${String(k).padStart(2, "0")}</span> <span>${t}</span></li>`).join("")}</ul><div class="hashes"><span>hash</span> <b class="h" data-h="${shortHash(b.hash)}">${shortHash(b.hash)}</b> <span>parent</span> <b class="p">${b.n ? shortHash(b.parent) : "0x00000000…0000"}</b></div></article>`
  )
  .join("");
const chainTicks = newestFirst.map((b) => `<button aria-label="Block ${b.n}: ${b.title}"></button>`).join("");

const poolSr = `<ul class="sr">${POOL.map((p) => `<li data-g="${p[2]}">${p[0]}: ${p[1]}</li>`).join("")}</ul>`;

// What prints: the same facts as a one-page CV. `hidden` on screen, shown by @media print
const host = (u) => u.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
// The newest entry also carries Shield's lines, which say whose figures those are
const cvLines = (b, i) => [...b.txs, ...(i ? [] : SHIELD.map((s) => s.cv))];
const cv = `<section class="cv" hidden aria-hidden="true"><header><h1>${SITE.name}</h1><p>${SITE.role}</p><p>${[SITE.email, host(SITE.url), host(SITE.github), host(SITE.linkedin)].join(" · ")}</p></header><h2>Career</h2>${newestFirst.map((b, i) => `<div><h3>${b.title} <span>${blockDate(b)}</span></h3><ul>${cvLines(b, i).map((t) => `<li>${t}</li>`).join("")}</ul></div>`).join("")}<h2>Works with</h2><p>${MARQUEE.join(", ")}</p></section>`;

// 6. Structured data (JSON-LD ProfilePage + Person + WebSite)
const jsonLd = JSON.stringify({
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "ProfilePage",
      "@id": `${SITE.url}#page`,
      url: SITE.url,
      name: SITE.title,
      mainEntity: { "@id": `${SITE.url}#person` },
      isPartOf: { "@id": `${SITE.url}#website` },
    },
    {
      "@type": "Person",
      "@id": `${SITE.url}#person`,
      name: SITE.name,
      url: SITE.url,
      email: `mailto:${SITE.email}`,
      jobTitle: "Tech lead and software engineer",
      description: SITE.description,
      image: SITE.ogImage,
      address: { "@type": "PostalAddress", addressLocality: "Buenos Aires", addressCountry: "AR" },
      worksFor: { "@type": "Organization", name: "Shield", url: SITE.shieldUrl },
      alumniOf: { "@type": "EducationalOrganization", name: "Goethe Schule Buenos Aires" },
      knowsAbout: [...MARQUEE, ...POOL.map((p) => p[0])],
      sameAs: [SITE.github, SITE.linkedin],
    },
    {
      "@type": "WebSite",
      "@id": `${SITE.url}#website`,
      url: SITE.url,
      name: SITE.title,
      description: SITE.description,
      author: { "@id": `${SITE.url}#person` },
    },
  ],
});

// 7. Assemble & minify index.html
let html = fs.readFileSync("src/template.html", "utf8");
// Round 2-decimal SVG path coords in #wmLetters and splash paths to 1 decimal (0.005% of viewBox -> visually identical)
html = html.replace(/(id="(?:wmLetters|splG|splP1|splP2)"[^>]*d=")([^"]+)(")/g, (_, a, d, c) => {
  const rd = d.replace(/\d+\.\d{2,}/g, (m) => String(Math.round(parseFloat(m) * 10) / 10));
  return a + rd + c;
});
const reps = {
  "{{TITLE}}": SITE.title,
  "{{NAME}}": SITE.name,
  "{{DESCRIPTION}}": SITE.description,
  "{{URL}}": SITE.url,
  "{{EMAIL}}": SITE.email,
  "{{GITHUB}}": SITE.github,
  "{{LINKEDIN}}": SITE.linkedin,
  "{{SHIELD_URL}}": SITE.shieldUrl,
  "{{OG_IMAGE}}": SITE.ogImage,
  "{{OG_ALT}}": SITE.ogAlt,
  "{{JSONLD}}": jsonLd,
  "{{FONTS_CSS}}": fonts.cssCritical,
  "{{CSS_CRITICAL}}": critMin,
  "{{JS_FILE}}": jsName,
  "{{CSS_DEFER}}": `<noscript><link rel="stylesheet" href="/${cssName}"><link rel="stylesheet" href="/f.css"></noscript>`,
  "{{MARQUEE_TRACK}}": marqueeTrack,
  "{{MARQUEE_SR}}": marqueeSr,
  "{{SHIELD_PANELS}}": shieldPanels,
  "{{SHIELD_TICKS}}": shieldTicks,
  "{{CHAIN_PANELS}}": chainPanels,
  "{{CHAIN_TICKS}}": chainTicks,
  "{{CHAIN_LEN}}": String(n),
  "{{POOL_LEN}}": String(POOL.length),
  "{{POOL_SR}}": poolSr,
  "{{CV}}": cv,
  "{{JS_SCRIPT}}": `<script>document.fonts.ready.then(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>setTimeout(()=>{let l=document.createElement("link");l.id="restCss";l.rel="stylesheet";l.media="print";l.href="/${cssName}";l.onload=()=>setTimeout(()=>{l.media="all";setTimeout(()=>{let s=document.createElement("script");s.src="/${jsName}";document.body.appendChild(s)},0)},0);document.head.appendChild(l)},0))))</script>`,
};
for (const [k, v] of Object.entries(reps)) html = html.replaceAll(k, v);
// Preserve intentional inline spaces between adjacent inline tags (e.g. "</span> <span>↑</span>")
html = html.replace(/>\s*\n\s*</g, "><").replace(/\n\s*/g, "");
// Agents often read the page by stripping its tags. Without a space between blocks the email and the links run into their neighbours
html = html.replace(/<\/(?:p|h\d|li|ul|div|article|header|section|nav|a|button)>(?=<[^/])/g, "$& ");
fs.writeFileSync(path.join(DIST, "index.html"), html);

// The same page in Markdown, for agents that ask for it (Accept: text/markdown)
const plain = (s) => s.replace(/&nbsp;|\u00a0/g, " ");
const md = plain(`# ${SITE.name}

${SITE.role}

${SITE.description}

## Contact

- Email: ${SITE.email}
- GitHub: ${SITE.github}
- LinkedIn: ${SITE.linkedin}
- Website: ${SITE.url}

## Now: Shield

${SITE.shieldUrl}

${SHIELD.map((s) => `### ${s.h}\n\n${s.p}`).join("\n\n")}

## Career, newest first

${newestFirst.map((b, i) => `### ${b.title}\n\n${blockDate(b)}\n\n${cvLines(b, i).map((t) => `- ${t}`).join("\n")}`).join("\n\n")}

## What I’m into

${POOL.map((p) => `- ${p[0]}: ${p[1]}`).join("\n")}

## Works with

${MARQUEE.join(", ")}
`);
fs.writeFileSync(path.join(DIST, "index.md"), md);

// 8. Static assets: optimized favicon.svg + untouched binary icons/og.png + SEO files + Cloudflare's _headers and _redirects
const minFavicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="224 224 576 576"><style>path,circle{fill:#111}@media(prefers-color-scheme:dark){path,circle{fill:#fff}}</style><path d="M275.5 230.4h35.3a15.7 15.7 0 0 1 15.7 15.7v424.5c0 47.3 16.9 68.3 52.9 68.3s52.9-21 52.9-68.3v-148.4a15.7 15.7 0 0 1 15.7-15.7h35.3a15.7 15.7 0 0 1 15.7 15.7v148.4c0 47.3 16.9 68.3 52.9 68.3s52.9-21 52.9-68.3v-148.4a15.7 15.7 0 0 1 15.7-15.7h35.3a15.7 15.7 0 0 1 15.7 15.7v165.2c0 66.8-45.6 106.2-119.6 106.2-33.9 0-61.8-8.2-82.1-23.6a6.9 6.9 0 0 0-8.3 0c-20.3 15.4-48.2 23.6-82.1 23.6-74 0-119.6-39.4-119.6-106.2V246.1a15.7 15.7 0 0 1 15.7-15.7Z"/><circle cx="729.7" cy="759.1" r="34.5"/></svg>`;
fs.writeFileSync(path.join(DIST, "favicon.svg"), minFavicon);
for (const f of ["favicon.ico", "apple-touch-icon.png", "og.png"]) {
  fs.copyFileSync(path.join("src/static", f), path.join(DIST, f));
}

fs.writeFileSync(path.join(DIST, "robots.txt"), `User-agent: *\nAllow: /\nSitemap: ${SITE.url}sitemap.xml\n`);
fs.writeFileSync(
  path.join(DIST, "sitemap.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${SITE.url}</loc><lastmod>${new Date().toISOString().slice(0, 10)}</lastmod><priority>1.0</priority></url></urlset>\n`
);
fs.writeFileSync(
  path.join(DIST, "_headers"),
  `/
  Cache-Control: public, max-age=0, must-revalidate
  Vary: Accept
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin

/index.md
  Content-Type: text/markdown; charset=utf-8
  Vary: Accept
  Link: <${SITE.url}>; rel="canonical"

/f/*
  Cache-Control: public, max-age=31536000, immutable

/app.*.js
  Cache-Control: public, max-age=31536000, immutable

/s.*.css
  Cache-Control: public, max-age=31536000, immutable

/favicon.*
  Cache-Control: public, max-age=604800
`
);
// What the last site had at its own addresses
fs.writeFileSync(path.join(DIST, "_redirects"), ["/es", "/es/", "/resume", "/resume.md", "/resume/*"].map((from) => `${from} / 308\n`).join(""));

// 9. Print exact size table
const sz = (buf, pre = false) => ({
  raw: buf.length,
  gz: pre ? buf.length : zlib.gzipSync(buf, { level: 9 }).length,
  br: pre ? buf.length : zlib.brotliCompressSync(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } }).length,
});

const items = [
  ["index.html", sz(Buffer.from(html))],
  [cssName, sz(Buffer.from(deferMin))],
  [jsName, sz(Buffer.from(jsCode))],
  ...["g", "m", "n"].map((k) => [fonts.files[k].slice(1), sz(fs.readFileSync(path.join(DIST, fonts.files[k])), true)]),
  ["favicon.svg", sz(Buffer.from(minFavicon))],
];
let totRaw = 0, totGz = 0, totBr = 0;
console.log("\n=== DIST BUILD SUMMARY ===");
for (const [name, s] of items) {
  totRaw += s.raw;
  totGz += s.gz;
  totBr += s.br;
  console.log(`${name.padEnd(18)} raw=${String(s.raw).padStart(7)}  gz=${String(s.gz).padStart(6)}  br=${String(s.br).padStart(6)}`);
}
console.log(`${"TOTAL (primary)".padEnd(18)} raw=${String(totRaw).padStart(7)}  gz=${String(totGz).padStart(6)}  br=${String(totBr).padStart(6)}  (${(totBr / 1024).toFixed(2)} KiB br)`);
