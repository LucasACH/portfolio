import { anim, ST } from "./engine.js";
import { $, REDUCED, readFrame } from "./shared.js";
import { Stepper, setupCursor, setupScrollbar, setupNav } from "./stepper.js";
import { setupHero } from "./hero.js";
import { setupMarquee } from "./marquee.js";
import { setupShield } from "./shield.js";
import { setupChain } from "./career.js";
import { setupPool } from "./pool.js";
import { setupNode } from "./node.js";
import { setupFooter, setupMisc } from "./footer.js";
import { intro } from "./intro.js";
import { countVisit } from "./visits.js";

const yieldTask = () => new Promise((r) => setTimeout(r, 0));

async function boot() {
  try { history.scrollRestoration = "manual"; } catch {}
  scrollTo(0, 0);

  // Load primary fonts via FontFace API so they swap atomically only after decoding
  // (eliminating the blank-metrics layout shift during download) and add them yielded so no long task occurs.
  const loadFonts = () => {
    if (typeof FontFace !== "function" || typeof __FONTS__ === "undefined") return Promise.resolve();
    const loaded = __FONTS__.map(([fam, url, desc]) =>
      new FontFace(fam, `url(${url}) format("woff2")`, desc).load().catch(() => null)
    );
    return Promise.all(loaded).then(async (faces) => {
      for (const f of faces) {
        if (!f) continue;
        await yieldTask();
        document.fonts.add(f);
      }
    });
  };
  const fontsLoaded = loadFonts();

  // Chunk 1: minimal above-the-fold setup (< 10ms even at 6x CPU)
  setupNav();
  setupMisc();
  const hero = setupHero();

  let resolveReady;
  const ready = new Promise((r) => (resolveReady = r));
  const fontsReady =
    document.fonts && !REDUCED
      ? Promise.race([
          fontsLoaded.then(() => document.fonts.ready),
          new Promise((r) => setTimeout(r, 1200)),
        ])
      : fontsLoaded;

  // Yield before hero layout + splash track integration so no single task exceeds 50ms
  await yieldTask();
  hero.place();
  await yieldTask();
  intro(hero, fontsReady, ready);

  // Wait for deferred below-the-fold stylesheet before measuring below-the-fold sections
  const restCss = $("restCss");
  if (restCss && !restCss.sheet) {
    await new Promise((res) => restCss.addEventListener("load", res, { once: true }));
  }

  // Chunk 2: marquee + Shield
  await yieldTask();
  const trace = setupMarquee();
  await yieldTask();
  const shield = setupShield();

  // Chunk 3: Career chain
  await yieldTask();
  const chain = setupChain();

  // Chunk 4: Mempool + Footer + JSON-RPC node
  await yieldTask();
  const pool = setupPool(chain.chain, hero.openLetter);
  anim.ticker.add(trace);
  await yieldTask();
  setupFooter(hero.openLetter);
  setupNode(hero, pool, chain.chain);

  // Chunk 5: Measure & wire Stepper, cursor, scrollbar
  await yieldTask();
  const relayout = () => {
    readFrame();
    hero.place();
    shield.fit();
    chain.fit();
    pool.fit();
  };
  ST.addEventListener("revert", relayout);
  ST.refresh();
  await yieldTask();
  Stepper.init([shield, chain, pool]);
  await yieldTask();
  setupCursor();
  setupScrollbar();
  resolveReady();

  fontsLoaded.then(() => document.fonts && document.fonts.ready.then(() => ST.refresh()));
  const density = () => {
    const m = matchMedia(`(resolution: ${devicePixelRatio}dppx)`);
    const f = () => {
      m.removeEventListener?.("change", f);
      requestAnimationFrame(() => ST.refresh());
      density();
    };
    m.addEventListener?.("change", f);
  };
  density();
}

setTimeout(() => {
  boot().catch((err) => {
    console.error(err);
    const i = $("intro");
    i && i.remove();
  }).finally(countVisit);
}, 0);
