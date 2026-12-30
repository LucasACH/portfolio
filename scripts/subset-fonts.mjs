import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import subsetFont from "subset-font";

const RAW_DIR = path.resolve("src/fonts-raw");

// Primary subsets: exact glyphs rendered on the site in Geist (sans) and Geist Mono (mono).
// Secondary ext subsets: remaining ASCII letters/digits/symbols + Spanish/German accents,
// loaded lazily when opening the letter composer so typing any character still renders in Geist / Geist Mono.
const SANS_PRIMARY = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 .,:?-/+&$#@()%\u00A0·’“”…↑−";
const MONO_PRIMARY = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 .,!?'-:/$%+&()#@;\u00A0’·…©•↑↓○✓";
const EXT_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789\"'*;<=>@[\\]^_`{|}~!?%()¡¿ÁÉÍÓÚÜÑÄÖßáéíóúüñäö–—“”";

function toUnicodeRange(chars) {
  const cps = [...new Set([...chars].map((c) => c.codePointAt(0)))].sort((a, b) => a - b);
  const ranges = [];
  let start = cps[0], prev = cps[0];
  for (let i = 1; i <= cps.length; i++) {
    if (i < cps.length && cps[i] === prev + 1) {
      prev = cps[i];
    } else {
      const a = start.toString(16).toUpperCase();
      const b = prev.toString(16).toUpperCase();
      ranges.push(start === prev ? `U+${a}` : `U+${a}-${b}`);
      start = prev = cps[i];
    }
  }
  return ranges.join(",");
}

export async function buildFonts(outDir) {
  const fontDir = path.join(outDir, "f");
  fs.mkdirSync(fontDir, { recursive: true });

  const geistRaw = fs.readFileSync(path.join(RAW_DIR, "geist-latin.woff2"));
  const monoRaw = fs.readFileSync(path.join(RAW_DIR, "geist-mono-latin.woff2"));
  const newsRaw = fs.readFileSync(path.join(RAW_DIR, "newsreader-gmn.woff2"));

  const sansExtChars = [...EXT_CHARS].filter((c) => !SANS_PRIMARY.includes(c)).join("");
  const monoExtChars = [...EXT_CHARS].filter((c) => !MONO_PRIMARY.includes(c)).join("");

  const jobs = [
    ["g", geistRaw, SANS_PRIMARY, { wght: { min: 400, max: 600, default: 400 } }],
    ["gx", geistRaw, sansExtChars, { wght: { min: 400, max: 600, default: 400 } }],
    ["m", monoRaw, MONO_PRIMARY, { wght: { min: 400, max: 500, default: 400 } }],
    ["mx", monoRaw, monoExtChars, { wght: { min: 400, max: 500, default: 400 } }],
    ["n", newsRaw, "gmn.", undefined],
  ];

  // Served immutable for a year, so a file's name carries the hash of its bytes
  const files = {};
  const sizes = {};
  for (const [name, buf, text, axes] of jobs) {
    const out = await subsetFont(buf, text, {
      targetFormat: "woff2",
      variationAxes: axes,
      noLayoutClosure: true,
    });
    const file = `${name}.${crypto.createHash("sha256").update(out).digest("hex").slice(0, 8)}.woff2`;
    fs.writeFileSync(path.join(fontDir, file), out);
    files[name] = `/f/${file}`;
    sizes[name] = out.length;
  }

  // Exact hero H1 glyphs at weight 600
  // Inlined inside index.html (< 14 KB first RTT) under its own family "Geist H1" so H1 paints
  // in real webfonts on RTT #1 and never repaints or shifts when the full Geist font arrives.
  const H1_CHARS = "I build payment systems for dollars and stablecoins.\u00A0";
  const gH1 = await subsetFont(geistRaw, H1_CHARS, {
    targetFormat: "woff2",
    variationAxes: { wght: 600 },
    noLayoutClosure: true,
  });

  const cssCritical = [
    `@font-face{font-family:"Geist H1";font-style:normal;font-weight:600;font-display:swap;src:url(data:font/woff2;base64,${gH1.toString("base64")}) format("woff2");unicode-range:${toUnicodeRange(H1_CHARS)}}`,
    `@font-face{font-family:"Geist FB";font-weight:400 500;src:local("Helvetica Neue"),local("Arial");ascent-override:99.5%;descent-override:28.6%;line-gap-override:0%;size-adjust:101.5%}`,
    `@font-face{font-family:"Geist FB";font-weight:600;src:local("Helvetica Neue"),local("Arial");ascent-override:96.7%;descent-override:27.8%;line-gap-override:0%;size-adjust:104.5%}`,
    `@font-face{font-family:"Geist Mono FB";src:local("Menlo"),local("Consolas"),local("Courier New");ascent-override:101.3%;descent-override:29.1%;line-gap-override:0%;size-adjust:99.7%}`,
  ].join("");

  const gRange = toUnicodeRange(SANS_PRIMARY);
  const mRange = toUnicodeRange(MONO_PRIMARY);
  const nRange = "U+2E,U+67,U+6D-6E";
  const gxRange = toUnicodeRange(sansExtChars);
  const mxRange = toUnicodeRange(monoExtChars);

  const cssDefer = "";

  const cssDeferNoJs = [
    `@font-face{font-family:"Geist";font-style:normal;font-weight:400 600;font-display:swap;src:url(${files.g}) format("woff2");unicode-range:${gRange}}`,
    `@font-face{font-family:"Geist";font-style:normal;font-weight:400 600;font-display:swap;src:url(${files.gx}) format("woff2");unicode-range:${gxRange}}`,
    `@font-face{font-family:"Geist Mono";font-style:normal;font-weight:400 500;font-display:swap;src:url(${files.m}) format("woff2");unicode-range:${mRange}}`,
    `@font-face{font-family:"Geist Mono";font-style:normal;font-weight:400 500;font-display:swap;src:url(${files.mx}) format("woff2");unicode-range:${mxRange}}`,
    `@font-face{font-family:"Newsreader";font-style:italic;font-weight:500;font-display:swap;src:url(${files.n}) format("woff2");unicode-range:${nRange}}`,
  ].join("");

  const fontManifest = [
    ["Geist", files.g, { weight: "400 600", unicodeRange: gRange }],
    ["Geist Mono", files.m, { weight: "400 500", unicodeRange: mRange }],
    ["Newsreader", files.n, { style: "italic", weight: "500", unicodeRange: nRange }],
  ];

  const extFontManifest = [
    ["Geist", files.gx, { weight: "400 600", unicodeRange: gxRange }],
    ["Geist Mono", files.mx, { weight: "400 500", unicodeRange: mxRange }],
  ];

  return { files, sizes, cssCritical, cssDefer, cssDeferNoJs, fontManifest, extFontManifest };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const res = await buildFonts(path.resolve("dist"));
  console.log("Built fonts:", res.sizes);
  console.log("Primary total:", res.sizes.g + res.sizes.m + res.sizes.n, "bytes");
}
