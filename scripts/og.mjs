// usage: node scripts/og.mjs [dir] [out.png] ; redraws the 1200×630 share card from a built site.
// Run it after changing the headline, the lede or the name, then build again so the card ships.
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright-core";
import { startServer } from "./serve.mjs";

const CHROME_PATH =
  `${os.homedir()}/Library/Caches/ms-playwright/chromium-1248/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
const [dir = "dist", out = "src/static/og.png"] = process.argv.slice(2);

// A card is read at 400 to 500px wide in a chat, so the type is set for that size and the controls go.
const CARD = `
  :root{--pad:64px!important;--gut:64px!important}
  nav .r,.txf,.marquee,.steps,.sbar,.caret{display:none!important}
  nav{top:22px!important}
  .hero{padding-bottom:60px!important}
  .hleft{--hs:86px!important;width:760px!important;max-width:none!important}
  .hey{font-size:26px!important}
  .lede{max-width:none!important;margin-bottom:0!important;font-size:30px!important}
`;

const server = await startServer({ dir: path.resolve(dir), port: 0 });
const browser = await chromium.launch({ executablePath: CHROME_PATH, headless: true, args: ["--no-sandbox"] });

const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, colorScheme: "light", reducedMotion: "reduce" });
await page.addInitScript((text) => {
  addEventListener("DOMContentLoaded", () => document.head.append(Object.assign(document.createElement("style"), { textContent: text })));
}, CARD);
await page.goto(server.url, { waitUntil: "networkidle" });
await page.waitForFunction(() => window.Stepper?.stops.length > 1);
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(800);
await page.screenshot({ path: out });
console.log(`${out} drawn from ${dir}`);
await browser.close();
await server.close();
