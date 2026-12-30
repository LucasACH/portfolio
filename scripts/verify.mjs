// usage: node scripts/verify.mjs [dir] ; checks a built site, `dist` unless a folder is given.
// Every check opens its own browser context, a few run at once, and all of them run even when one fails.
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright-core";
import { deploy, get, links, readDir } from "./deploy.mjs";
import { holdMail } from "./mail-guard.mjs";
import { startServer } from "./serve.mjs";

const CHROME_PATH =
  `${os.homedir()}/Library/Caches/ms-playwright/chromium-1248/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
const AT_ONCE = 4;
const DESKTOP = { width: 1440, height: 900 };

const dir = path.resolve(process.argv[2] || "dist");
const read = (f) => fs.readFileSync(path.join(dir, f), "utf8");
const server = await startServer({ dir, port: 0, compress: true });
const browser = await chromium.launch({
  executablePath: CHROME_PATH,
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});

const checks = [];
const check = (name, fn) => checks.push({ name, fn });
const pageErrors = [];

// The splash plays once. These are both places a build may remember it in
const introSeen = () => {
  try {
    localStorage.setItem("intro", "1");
    sessionStorage.setItem("intro", "1");
  } catch {}
};
const booted = async (page) => {
  await page.waitForFunction(() => !document.getElementById("intro") && window.Stepper?.stops.length > 1, null, { timeout: 10000 });
  await page.evaluate(() => document.fonts.ready);
};

async function open(ctx, at = "/", { init, splash = false, clock = false } = {}) {
  const page = await ctx.newPage();
  page.on("pageerror", (e) => pageErrors.push(`${at}: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && pageErrors.push(`${at}: ${m.text()}`));
  if (!splash) await page.addInitScript(introSeen);
  if (init) await page.addInitScript(init);
  if (clock) await page.clock.install();
  await page.goto(server.url + at);
  await booted(page);
  return page;
}
// Holds the page's time, for a check that has to act at an exact moment whatever else the machine is doing
const hold = async (page) => page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);

// Where the page is, once nothing moves
const place = async (page) => {
  await page.waitForFunction(() => !Stepper.busy);
  await page.waitForTimeout(260);   // the address follows 160ms after the last scroll event
  return page.evaluate(() => ({
    stop: Stepper.stops.findIndex((y) => Math.abs(y - scrollY) < 2),
    section: Stepper.sectionAt(scrollY),
    hash: location.hash,
    entries: history.length,
    current: [...document.querySelectorAll("#nav a[aria-current]")].map((a) => a.textContent),
    rail: document.getElementById("steps").ariaValueNow - 1,
    focus: document.activeElement.id,
  }));
};
// Serves the build under the site's real address. The analytics script is a stand-in, so a test never counts as a visit
const site = new URL(read("index.html").match(/<link rel="canonical" href="([^"]+)"/)[1]).origin;
const asLive = async (ctx, beacon = "") => {
  await ctx.route(`${site}/**`, async (route) => {
    const { pathname, search } = new URL(route.request().url());
    await route.fulfill({ response: await route.fetch({ url: server.url + pathname + search }) });
  });
  await ctx.route(/cloudflareinsights\.com/, (route) =>
    route.fulfill({ contentType: "text/javascript", headers: { "access-control-allow-origin": "*" }, body: beacon }));
};
const travel = (page, stop) => page.evaluate((i) => Stepper.travel(Stepper.stops.at(i), { immediate: true }), stop);

const STOPS = [0, 1, 1, 1, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 3, 4];   // the section of every stop
const FIRST = [0, 1, 4, 9, 17];   // the first stop of every section
const NAV = ["Shield", "Career", "Interests", "Contact"];
const LINKS = { shield: 1, career: 2, interests: 3, contact: 4, chain: 2, pool: 3, footer: 4 };   // the last three are older names
const HASHES = ["", "#shield", "#career", "#interests", "#contact"];

check("Static SEO & Cloudflare files (robots.txt, sitemap.xml, _headers, _redirects, icons, og.png)", async () => {
  for (const f of ["robots.txt", "sitemap.xml", "_headers", "_redirects", "favicon.svg", "favicon.ico", "apple-touch-icon.png", "og.png"]) {
    assert.ok(fs.existsSync(path.join(dir, f)), `missing ${f}`);
  }
  assert.match(read("robots.txt"), /Sitemap:\s*https:\/\/lucasachaval\.com\/sitemap\.xml/);
  assert.equal(read("sitemap.xml").match(/<loc>/g).length, 1);
  assert.ok(read("sitemap.xml").includes("<loc>https://lucasachaval.com/</loc>"));
});

check("Every font's name carries the hash of its bytes, every font asked for exists, and /f/ is immutable", async () => {
  const files = fs.readdirSync(path.join(dir, "f"));
  assert.ok(files.length >= 5, `only ${files.length} fonts were built`);
  for (const f of files) {
    const hash = crypto.createHash("sha256").update(fs.readFileSync(path.join(dir, "f", f))).digest("hex").slice(0, 8);
    assert.equal(f.match(/\.([0-9a-f]{8})\.woff2$/)?.[1], hash, `/f/${f} does not carry the hash of its bytes`);
  }
  const script = fs.readdirSync(dir).filter((f) => /^app\..+\.js$/.test(f));
  assert.equal(script.length, 1);
  const asked = new Set();
  for (const f of ["index.html", "f.css", ...script]) {
    const urls = read(f).match(/\/f\/[^"'`)\s]+/g) || [];
    assert.ok(urls.length || f === "index.html", `${f} asks for no font`);   // the page inlines its first font and the script loads the rest
    for (const url of urls) {
      assert.ok(files.includes(url.slice(3)), `${f} asks for ${url}, which is not there`);
      asked.add(url.slice(3));
    }
  }
  assert.deepEqual(files.filter((f) => !asked.has(f)), [], "fonts nothing asks for");
  assert.match(read("_headers"), /^\/f\/\*\n(?:  .+\n)*?  Cache-Control: public, max-age=31536000, immutable$/m);
});

check("No-JS crawler HTML renders full Hero, Marquee, Shield (3), Career (5 + real hashes), Interests (6), Footer, JSON-LD, OG/Twitter", async (context) => {
  const page = await (await context({ javaScriptEnabled: false })).newPage();
  await page.goto(server.url, { waitUntil: "domcontentloaded" });
  const data = await page.evaluate(() => {
    const ld = JSON.parse(document.querySelector('script[type="application/ld+json"]')?.textContent || "{}");
    const meta = (k) => document.querySelector(`meta[property="${k}"],meta[name="${k}"]`)?.content;
    const text = (e) => e?.textContent.replace(/\s+/g, " ").trim();
    return {
      canonical: document.querySelector('link[rel="canonical"]')?.href,
      title: document.title,
      description: meta("description"),
      ogTitle: meta("og:title"),
      ogDescription: meta("og:description"),
      ogImage: meta("og:image"),
      twCard: meta("twitter:card"),
      ldTypes: (ld["@graph"] || []).map((x) => x["@type"]),
      h1: text(document.querySelector("h1.state")),
      marqueeCount: document.querySelectorAll("#track span").length,
      shieldCount: document.querySelectorAll("#spanels article.panel").length,
      panels: [...document.querySelectorAll("#panels article.panel")].map((a) => ({
        title: text(a.querySelector("h3")),
        hash: a.dataset.hash,
        parent: a.dataset.parent,
        txs: a.querySelectorAll("ul li").length,
      })),
      interests: document.querySelectorAll("#pool ul.sr li").length,
      progress: document.getElementById("progLabel").textContent,
      keys: document.querySelectorAll(".keys").length,
      footerGm: document.querySelector("#footer .gm")?.textContent,
      orb: document.getElementById("orb").href,
      introDisplay: getComputedStyle(document.getElementById("intro")).display,
    };
  });
  assert.equal(data.canonical, "https://lucasachaval.com/");
  assert.equal(data.title, "Lucas Achaval · Tech lead and software engineer");
  assert.match(data.description, /^Tech lead at Shield, building dollar and stablecoin payment systems\. Shield has processed \$700M\+/);
  assert.ok(data.description.length <= 160, `description is ${data.description.length} characters`);
  assert.equal(data.ogTitle, data.title);
  assert.equal(data.ogDescription, data.description);
  assert.ok(data.ogImage && data.twCard === "summary_large_image");
  assert.deepEqual(data.ldTypes, ["ProfilePage", "Person", "WebSite"]);
  assert.match(data.h1, /I build payment systems for dollars and stablecoins\.$/);
  assert.ok(data.marqueeCount >= 12);
  assert.equal(data.shieldCount, 3);
  assert.equal(data.panels.length, 5);
  assert.equal(data.panels[0].title, "Tech lead at Shield", "the career starts at the head");
  assert.equal(data.panels[4].title, "3D design & carbon fiber", "the career ends at genesis");
  assert.equal(data.panels[4].parent, "0".repeat(64));
  data.panels.forEach((p, i) => {
    assert.match(p.hash, /^[0-9a-f]{64}$/);
    if (i) assert.equal(data.panels[i - 1].parent, p.hash, `hash chain broken at ${i}`);
  });
  assert.equal(data.panels.reduce((s, p) => s + p.txs, 0), 15);
  assert.equal(data.interests, 6);
  assert.equal(data.progress, "");
  assert.equal(data.keys, 0);
  assert.match(data.footerGm, /gm\./);
  assert.match(data.orb, /^mailto:/);
  assert.equal(data.introDisplay, "none");
});

// Agents read the page in one of three ways: its HTML with the tags stripped, its Markdown, or a browser's accessibility tree
const EXACT = ["achaval.lucas@gmail.com", "github.com/LucasACH", "linkedin.com/in/lucas-achaval", "shieldfinancial.com"];
const flat = (s) => s.replace(/&nbsp;|\u00a0/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ");

check("With its tags stripped, the page still spells the email and every link on their own", async () => {
  const text = flat(read("index.html").replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1>/g, "").replace(/<[^>]+>/g, ""));
  for (const words of EXACT) {
    const found = text.split(" ").filter((w) => w.includes(words));
    assert.ok(found.length, `no ${words}`);
    assert.deepEqual(found.filter((w) => w !== words), [], `${words} runs into its neighbours`);
  }
});

check("Accept: text/markdown gets the page in Markdown, a browser gets HTML, and caches keep the two apart", async () => {
  const get = async (accept) => {
    const res = await fetch(server.url, { headers: { accept } });
    return { type: res.headers.get("content-type"), vary: res.headers.get("vary"), body: await res.text() };
  };
  // What Claude Code, Cursor and OpenCode send
  for (const accept of ["text/markdown, text/html, */*", "text/markdown,text/html;q=0.9,*/*;q=0.5", "text/markdown;q=1.0, text/x-markdown;q=0.9, text/html;q=0.7, */*;q=0.1"]) {
    const { type, vary, body } = await get(accept);
    assert.equal(type, "text/markdown; charset=utf-8");
    assert.match(vary, /\bAccept\b(?!-)/);
    assert.equal(body, read("index.md"));
  }
  for (const accept of ["text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8", "*/*"]) {
    assert.match((await get(accept)).type, /^text\/html/);
  }
  for (const at of ["/", "/index.md"]) assert.match(read("_headers").split("\n\n").find((rule) => rule.startsWith(`${at}\n`)), /^  Vary: Accept$/m, `_headers for ${at}`);
});

check("Cloudflare is told to leave every email in the page alone", async () => {
  const [, body] = read("index.html").split("<body>");
  const [before, inside, after] = body.split(/<!--\/?email_off-->/);
  assert.ok(inside.includes("achaval.lucas@gmail.com"));
  assert.doesNotMatch(before + after, /@/);
});

check("The last site's addresses go to the home page, and none of this site's do", async () => {
  const rules = read("_redirects").trim().split("\n").map((line) => line.split(" "));
  for (const [from, to, code] of rules) assert.deepEqual([to, code], ["/", "308"], from);
  const moved = (at) => rules.some(([from]) => new RegExp(`^${from.replace(".", "\\.").replace("*", ".*")}$`).test(at));
  for (const at of ["/es", "/es/", "/resume", "/resume/", "/resume.md", "/resume/lucas-achaval-resume.pdf", "/resume/lucas-achaval-cv.pdf", "/resume/english.pdf", "/resume/spanish.pdf"]) {
    assert.ok(moved(at), `${at} is a dead link`);
  }
  const files = fs.readdirSync(dir, { recursive: true }).map((f) => `/${f}`);
  assert.deepEqual(["/", ...files].filter(moved), []);
});

check("A deploy never shows a page whose files are missing, while the servers change one by one", async () => {
  const built = readDir(dir);
  // The last version: the same site with every hashed file under another name
  const rename = (s) => s.replace(/\.[0-9a-f]{8}\.(js|css|woff2)/g, ".00000000.$1");
  const last = new Map([...built].map(([f, body]) => [rename(f), /\.(html|css|js)$/.test(f) ? Buffer.from(rename(body.toString())) : body]));
  const fleet = Array(6).fill(last);
  const cloud = http.createServer((req, res) => {
    const body = fleet[Math.floor(Math.random() * fleet.length)].get(req.url === "/" ? "index.html" : req.url.slice(1));
    res.writeHead(body ? 200 : 404).end(req.method === "HEAD" ? undefined : body);
  });
  await new Promise((up) => cloud.listen(0, "127.0.0.1", up));
  const site = `http://127.0.0.1:${cloud.address().port}`;
  const missing = new Set();
  let visits = 0, done = false;
  const visitor = async () => {
    for (; !done; visits++) {
      const files = links((await get(site, "index.html")).body);
      assert.ok(files.length >= 2);
      for (const f of files) if ((await get(site, f, "HEAD")).status !== 200) missing.add(f);
    }
  };
  const visitors = Promise.all([visitor(), visitor(), visitor()]);
  const published = [];
  const publish = async (files) => {
    published.push(files);
    fleet.forEach((_, i) => setTimeout(() => (fleet[i] = files), i * 80));
  };
  try {
    await deploy({ site, built, publish, holds: [600, 600], every: 30, giveUp: 10_000 });
  } finally {
    done = true;
    await visitors;
    cloud.close();
  }
  assert.deepEqual([...missing], [], `in ${visits} visits`);
  assert.ok(visits > 20, `only ${visits} visits`);
  assert.equal(published.length, 2);
  assert.ok(published[0].get("index.html").equals(last.get("index.html")), "the page changed in the first step");
  for (const [f, body] of built) assert.ok(published[1].get(f)?.equals(body), `${f} is not the one that was built`);
});

check("The Markdown and the browser's accessibility tree say what the page says, before the script runs too", async (context) => {
  const md = flat(read("index.md"));
  assert.doesNotMatch(md, /<|&\w+;|undefined/);
  const crawler = await (await context({ javaScriptEnabled: false })).newPage();
  await crawler.goto(server.url, { waitUntil: "domcontentloaded" });
  const [headings, early, rest] = await crawler.evaluate(() => [
    [...document.querySelectorAll(".panel h3")].map((e) => e.closest(".panel").dataset.h || e.textContent),
    [...document.querySelectorAll(".panel h3")].map((e) => e.textContent),
    [...[...document.querySelectorAll(".panel .pp, #panels .d, #panels li > span:last-child, #pool ul.sr li")].map((e) => e.textContent),
    ...[...document.querySelectorAll(".flinks a")].map((e) => e.href.replace("mailto:", ""))],
  ]);
  const facts = [...headings, ...rest];
  assert.ok(facts.length >= 40, `only ${facts.length} facts on the page`);
  const page = await open(await context());
  // An agent may read the page before its script has run, so one page never gets the script
  const loading = await (await context()).newPage();
  await loading.route(/\/app\.\w+\.js$/, (route) => route.abort());
  await loading.goto(server.url);
  const treeOf = async (p) => flat((await p.locator("body").ariaSnapshot()).replace(/\\"/g, '"'));
  const [tree, earlyTree] = [await treeOf(page), await treeOf(loading)];
  for (const fact of facts.map(flat)) {
    assert.ok(md.includes(fact), `the Markdown lacks “${fact}”`);
    assert.ok(tree.includes(fact), `the accessibility tree lacks “${fact}”`);
  }
  for (const fact of [...early, ...rest].map(flat)) assert.ok(earlyTree.includes(fact), `before the script runs, the accessibility tree lacks “${fact}”`);
});

check("No-JS section links land on their section", async (context) => {
  for (const viewport of [DESKTOP, { width: 390, height: 844 }]) {
    const page = await (await context({ javaScriptEnabled: false, viewport })).newPage();
    await page.goto(server.url, { waitUntil: "load" });
    const targets = await page.evaluate(() => [...document.querySelectorAll("#nav a[data-to]")].map((a) => a.hash));
    assert.deepEqual(targets, HASHES.slice(1));
    for (const name of Object.keys(LINKS)) {
      await page.goto(`${server.url}/#${name}`);
      const at = await page.evaluate((id) => ({
        top: document.getElementById(id).getBoundingClientRect().top,
        end: scrollY + innerHeight >= document.documentElement.scrollHeight - 1,
      }), name);
      assert.ok(Math.abs(at.top) < 2 || (at.end && at.top >= 0), `#${name} landed ${at.top}px away at ${viewport.width}`);
    }
  }
});

check("The CV exists for print and stays hidden on screen", async (context) => {
  const page = await open(await context());
  const cv = () => page.evaluate(() => {
    const el = document.querySelector("section.cv");
    return { shown: el.getClientRects().length > 0, text: el.innerText, others: [...document.body.children].filter((e) => e !== el && e.getClientRects().length).length };
  });
  assert.equal((await cv()).shown, false);
  await page.emulateMedia({ media: "print" });
  const print = await cv();
  assert.equal(print.shown, true);
  assert.equal(print.others, 0, "something else prints next to the CV");
  for (const words of ["Tech lead at Shield", "3D design", "Data Science, UNSAM", "achaval.lucas@gmail.com"]) assert.ok(print.text.includes(words), `the CV lacks “${words}”`);
  for (const colorScheme of ["light", "dark"]) {
    await page.emulateMedia({ media: "print", colorScheme });
    const pages = (await page.pdf({ preferCSSPageSize: true, printBackground: true })).toString("latin1").match(/\/Type\s*\/Page\b/g).length;
    assert.equal(pages, 1, `the CV prints on ${pages} pages in ${colorScheme}`);
  }
});

check("The poster number and every step title stay inside the page's two edges", async (context) => {
  for (const [width, height] of [[2560, 1440], [1920, 1080], [1440, 900], [1280, 720], [1024, 768], [768, 1024], [390, 844], [320, 568], [844, 390]]) {
    const page = await open(await context({ viewport: { width, height }, reducedMotion: "reduce" }));
    const over = await page.evaluate(() => [...document.querySelectorAll(".panel h3")].flatMap((h) => {
      const range = document.createRange();
      range.selectNodeContents(h);
      const text = range.getBoundingClientRect(), box = h.closest(".panels").getBoundingClientRect();
      return text.right > box.right + 1 ? [`${h.textContent} by ${Math.round(text.right - box.right)}px`] : [];
    }));
    assert.deepEqual(over, [], `${width}x${height}`);
    await page.close();
  }
});

check("What I’m into: an empty block, one interest a step, then the block, forwards and back", async (context) => {
  for (const reducedMotion of ["no-preference", "reduce"]) {
    const page = await open(await context({ reducedMotion }), "/#interests");
    const list = await page.evaluate(() => [...document.querySelectorAll("#pool ul.sr li")].map((li) => li.textContent.split(/: (.*)/, 2)));
    const want = [["Six txs, six interests.", "Scroll to include them in block #5."], ...list, ["Block #5, proposed.", "Into any of these? Always up for a good conversation."]];
    const see = () => page.evaluate(() => ({
      caption: ["pt", "pd"].map((id) => document.getElementById(id).textContent),
      label: document.getElementById("gasLabel").textContent,
      landed: document.querySelectorAll("#river b.in").length / 2,   // each row is drawn twice
      cur: [...document.querySelectorAll("#poolWorld .brick:not(.ghost)")].findIndex((e) => e.classList.contains("cur")),
      proposed: document.getElementById("poolWorld").classList.contains("proposed"),
    }));
    const steps = [...want.keys()];
    for (const i of [...steps, ...steps.slice(0, -1).reverse()]) {
      await page.waitForFunction((n) => !Stepper.busy && Math.abs(scrollY - Stepper.stops[n]) < 2, FIRST[3] + i, { timeout: 3000 });
      const k = Math.min(i, 6);
      assert.deepEqual(await see(), { caption: want[i], label: `${k} / 6 included`, landed: k, cur: i && i < 7 ? i - 1 : -1, proposed: i === 7 }, `step ${i}, ${reducedMotion}`);
      const down = i < 7 && !page.turned;
      page.turned ||= i === 7;
      if (down || i) await page.keyboard.press(down ? "ArrowDown" : "ArrowUp");
    }
    await page.close();
  }
});

check("Eighteen stops, one press each, on every kind of frame, and nothing is wider than the page", async (context) => {
  for (const viewport of [DESKTOP, { width: 390, height: 844 }, { width: 320, height: 568 }, { width: 844, height: 390 }]) {
    const page = await open(await context({ viewport, reducedMotion: "reduce" }));
    const at = `${viewport.width}x${viewport.height}`;
    assert.deepEqual(await page.evaluate(() => Stepper.stops.map((y) => Stepper.sectionAt(y))), STOPS, at);
    for (let i = 1; i < STOPS.length; i++) {
      await page.keyboard.press("ArrowDown");
      await page.waitForFunction((n) => !Stepper.busy && Math.abs(scrollY - Stepper.stops[n]) < 2, i, { timeout: 3000 }).catch(() => assert.fail(`press ${i} missed its stop at ${at}`));
      if (STOPS[i] === 2) assert.equal(await page.textContent("#progLabel"), "", "the progress row carries a label");
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `the page is wider than ${at}`);
  }
});

// A trackpad flick as [time, delta]: it rises to a peak and dies away
const flick = (peak, rise = 70) => Array.from({ length: 72 }, (_, i) => i * 16.7).map((t) => [t, Math.round(t < rise ? peak * (0.1 + 0.9 * (t / rise) ** 2) : peak * Math.exp((rise - t) / 230))]).filter(([, d]) => d > 1);
// A dropped frame hands the page two events as one
const dropped = (events) => events.flatMap(([t, d], i) => (i > 6 && i % 5 === 0 && events[i + 1] ? [] : [[t, d + (i > 7 && i % 5 === 1 ? events[i - 1][1] : 0)]]));
const from = (page, stop) => page.evaluate((i) => Stepper.travel(Stepper.stops[i], { immediate: true }), stop);
const landed = async (page) => {
  await page.waitForTimeout(120);
  await page.waitForFunction(() => !Stepper.busy);
  return page.evaluate(() => Stepper.stops.findIndex((y) => Math.abs(y - scrollY) < 2));
};

check("One trackpad flick moves two stops at most and never past the next section's near edge, and two flicks count as two", async (context) => {
  const page = await open(await context());
  const wheel = (events, dir) => page.evaluate(async ([events, dir]) => {
    const t0 = performance.now();
    for (const [t, d] of events) {
      while (performance.now() - t0 < t) await new Promise((r) => setTimeout(r, 1));
      const e = new WheelEvent("wheel", { deltaY: d * dir, bubbles: true, cancelable: true });
      Object.defineProperty(e, "wheelDeltaY", { value: -3 * d * dir });
      Object.defineProperty(e, "timeStamp", { value: t0 + t });
      dispatchEvent(e);
    }
  }, [events, dir]);
  for (const [name, events, dir, moves] of [
    ["a normal flick", flick(40), 1, [[1, 2], [4, 5]]],
    ["a normal flick with dropped frames", dropped(flick(40)), 1, [[1, 2], [4, 5]]],
    ["a hard flick", flick(250), 1, [[0, 1], [1, 3], [3, 4], [8, 9], [16, 17]]],
    ["a hard flick with dropped frames", dropped(flick(250)), 1, [[0, 1], [4, 6]]],
    ["a hard flick that starts slowly", flick(130, 350), 1, [[0, 1], [1, 3]]],
    ["two normal flicks", [...flick(40).filter(([t]) => t < 450), ...flick(40).map(([t, d]) => [t + 450, d])], 1, [[1, 3], [3, 5]]],
    ["a hard flick up", flick(250), -1, [[17, 16], [9, 8], [6, 4], [4, 3], [1, 0]]],
  ]) for (const [start, end] of moves) {
    await from(page, start);
    await wheel(events, dir);
    assert.equal(await landed(page), end, `${name} from stop ${start}`);
  }
});

check("One swipe moves two stops at most and never past the next section's near edge", async (context) => {
  const page = await open(await context({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }));
  const swipe = (dy, ms) => page.evaluate(async ([dy, ms]) => {
    const at = (y) => new Touch({ identifier: 1, target: document.body, clientX: 195, clientY: y });
    const send = (type, y) => document.body.dispatchEvent(new TouchEvent(type, { touches: type === "touchend" ? [] : [at(y)], changedTouches: [at(y)], bubbles: true, cancelable: true }));
    const t0 = performance.now(), y0 = dy > 0 ? 700 : 150;
    send("touchstart", y0);
    for (let k = 0; k < 1; ) {
      await new Promise((r) => setTimeout(r, 8));
      k = Math.min((performance.now() - t0) / ms, 1);
      send("touchmove", y0 - dy * k);
    }
    send("touchend", y0 - dy);
  }, [dy, ms]);
  for (const [name, dy, ms, moves] of [
    ["a slow swipe", 200, 400, [[0, 1], [1, 2], [4, 5]]],
    ["a fast swipe", 500, 60, [[0, 1], [1, 3], [3, 4], [16, 17]]],
    ["a fast swipe back", -500, 60, [[17, 16], [6, 4], [4, 3]]],
  ]) for (const [start, end] of moves) {
    await from(page, start);
    await swipe(dy, ms);
    assert.equal(await landed(page), end, `${name} from stop ${start}`);
  }
});

for (const reducedMotion of ["no-preference", "reduce"]) check(`A link to a section opens there, before the veil lifts, for every name and older name${reducedMotion === "reduce" ? ", reduced motion" : ""}`, async (context) => {
  // The first scroll position a visitor can see
  const watchVeil = () => {
    const look = () => {
      const veil = document.getElementById("intro");
      if (document.body && window.Stepper && (!veil || +getComputedStyle(veil).opacity < 1)) window.firstSeen = scrollY;
      else requestAnimationFrame(look);
    };
    look();
  };
  const ctx = await context({ reducedMotion });
  for (const [name, k] of Object.entries(LINKS)) {
    const page = await open(ctx, `/#${name}`, { init: watchVeil });
    const { stop, section, hash, current, rail, focus, entries } = await place(page);
    assert.deepEqual({ stop, section, hash, current, rail }, { stop: FIRST[k], section: k, hash: HASHES[k], current: [NAV[k - 1]], rail: FIRST[k] }, `#${name}`);
    assert.equal(entries, 2, "opening a link must not add to the history");   // about:blank and the page
    assert.equal(focus, ["top", "shieldTitle", "chainTitle", "poolTitle", "footer"][k], `#${name} leaves the keyboard elsewhere`);
    assert.equal(await page.evaluate(() => Math.abs(window.firstSeen - scrollY) < 2), true, `#${name} shows another place first`);
    await page.close();
  }
  for (const name of ["top", "nope", "constructor"]) {
    const page = await open(ctx, `/#${name}`);
    const { stop, hash, current } = await place(page);
    assert.deepEqual({ stop, hash, current }, { stop: 0, hash: "", current: [] }, `#${name}`);
    await page.close();
  }
});

check("The address follows the scroll without adding history, and a reload returns to the same stop", async (context) => {
  const page = await open(await context(), "/", {
    init: () => {
      window.writes = { pushState: 0, replaceState: 0 };
      for (const k of Object.keys(window.writes)) {
        const own = history[k];
        history[k] = function (...a) { window.writes[k]++; return own.apply(this, a); };
      }
    },
  });
  assert.equal((await place(page)).hash, "");
  await page.evaluate(() => (window.writes.replaceState = 0));
  for (const i of [1, 2, 3, 4, 5, 6]) {
    await page.keyboard.press("ArrowDown");
    const at = await place(page);
    assert.deepEqual([at.stop, at.hash, at.entries], [i, HASHES[STOPS[i]], 2]);
  }
  const writes = await page.evaluate(() => window.writes);
  assert.equal(writes.pushState, 0);
  assert.ok(writes.replaceState <= 6, `${writes.replaceState} writes for 6 stops`);
  await page.reload();
  await booted(page);
  assert.equal((await place(page)).stop, 6, "a reload lost the stop");
  await page.keyboard.press("Home");
  assert.equal((await place(page)).hash, "", "the first screen has no hash");
});

check("Section links, the wordmark, the rail and Back to top work with back and forward", async (context) => {
  const page = await open(await context());
  await page.click('#nav a[data-to="2"]');
  let at = await place(page);
  assert.deepEqual([at.stop, at.hash, at.entries, at.focus], [FIRST[2], "#career", 3, "chainTitle"]);
  await page.keyboard.press("ArrowDown");
  assert.equal((await place(page)).stop, FIRST[2] + 1);
  await page.click('#nav a[data-to="4"]');
  at = await place(page);
  assert.deepEqual([at.stop, at.hash, at.entries], [FIRST[4], "#contact", 4]);
  await page.goBack();
  at = await place(page);
  assert.deepEqual([at.stop, at.hash], [FIRST[2] + 1, "#career"], "Back must return to the stop that was left");
  await page.goBack();
  at = await place(page);
  assert.deepEqual([at.stop, at.hash, at.current], [0, "", []]);
  await page.goForward();
  await page.goForward();
  at = await place(page);
  assert.deepEqual([at.stop, at.hash], [FIRST[4], "#contact"]);
  await page.click("#topBtn");
  at = await place(page);
  assert.deepEqual([at.stop, at.hash, at.entries], [0, "", 5]);
  await page.locator("#steps i").nth(FIRST[3]).click();
  at = await place(page);
  assert.deepEqual([at.stop, at.hash, at.entries], [FIRST[3], "#interests", 6]);
  await page.click("#homeLink");
  at = await place(page);
  assert.deepEqual([at.stop, at.hash, at.entries], [0, "", 7]);
  await page.evaluate(() => (location.hash = "#pool"));   // typed into the address bar
  at = await place(page);
  assert.deepEqual([at.stop, at.hash], [FIRST[3], "#interests"]);
});

check("A progress tick clicked in the middle of a jump lands on its step and never locks the page", async (context) => {
  for (const [to, row, tick] of [[1, "#sTicks", 1], [2, "#ticks", 2]]) {
    const page = await open(await context(), "/", { clock: true });
    await hold(page);
    await page.evaluate((k) => document.querySelector(`#nav a[data-to="${k}"]`).click(), to);
    await page.clock.runFor(650);
    assert.equal(await page.evaluate(() => Stepper.busy), true, "the jump was over before the click");
    await page.evaluate(([r, i]) => document.querySelectorAll(`${r} button`)[i].click(), [row, tick]);
    await page.clock.resume();
    const want = FIRST[to] + tick;
    assert.equal((await place(page)).stop, want, `${row}: the page does not rest on the step`);
    await page.keyboard.press("ArrowDown");
    assert.equal((await place(page)).stop, want + 1, `${row}: ArrowDown does nothing after it`);
    await page.mouse.move(400, 400);
    await page.mouse.wheel(0, 120);
    assert.equal((await place(page)).stop, want + 2, `${row}: the wheel does nothing after it`);
  }
});

for (const key of ["ArrowDown", "PageDown"]) check(`${key} during the first splash ends it and moves to the first stop, however early`, async (context) => {
  for (const early of [true, false]) {
    const page = await (await context()).newPage();
    page.on("pageerror", (e) => pageErrors.push(`splash: ${e.message}`));
    // Stopped before the page loads, so the page starts one timer at a time and the press lands between the same two every run
    await page.clock.install({ time: 0 });
    await page.clock.pauseAt(1000);
    await page.goto(server.url, { waitUntil: "load" });
    // The splash listens from its first frame. The stops are only measured a few tasks later: a press between the two must wait for them
    const [listening, measured] = [() => !!document.getElementById("splP1").style.strokeDasharray, () => window.Stepper?.stops.length > 1];
    for (let ms = 0; !(await page.evaluate(early ? listening : measured)); ms++) {
      assert.ok(ms < 1000, "the splash never started");
      await page.clock.runFor(1);
    }
    if (early) assert.equal(await page.evaluate(measured), false, "too late to be early");
    else await page.clock.runFor(100);
    assert.ok(await page.evaluate(() => !!document.getElementById("intro")), "the splash was over before the press");
    await page.keyboard.press(key);
    await page.clock.runFor(200);
    assert.equal(await page.evaluate(() => !!document.getElementById("intro")), false, "the press did not end the splash");
    await page.clock.resume();
    const { stop, hash } = await place(page);
    assert.deepEqual([stop, hash], [1, "#shield"], `${early ? "an early" : "a"} press was lost`);
  }
});

check("A modified click on a section link is left to the browser", async (context) => {
  const ctx = await context();
  const page = await open(ctx);
  for (const how of [{ modifiers: ["Meta"] }, { button: "middle" }]) {
    const [tab] = await Promise.all([ctx.waitForEvent("page"), page.click('#nav a[data-to="3"]', how)]);
    assert.equal(new URL(tab.url() === "about:blank" ? await tab.waitForURL(/#/).then(() => tab.url()) : tab.url()).hash, "#interests");
    await tab.close();
  }
  assert.equal((await place(page)).stop, 0);
});

for (const colorScheme of ["light", "dark"]) check(`The nav fits, reads and marks the section at 320, 390, 480, 768, 1024 and 1440, ${colorScheme}`, async (context) => {
  for (const [width, height] of [[320, 568], [390, 844], [480, 800], [768, 1024], [1024, 768], [1440, 900]]) {
    const page = await open(await context({ viewport: { width, height }, colorScheme, isMobile: width < 700, hasTouch: width < 700 }));
    const boxes = await page.evaluate(() => {
      const hit = (e) => {
        const r = e.getBoundingClientRect(), a = getComputedStyle(e, "::after"), b = getComputedStyle(e);
        const left = r.left + parseFloat(b.borderLeftWidth) + parseFloat(a.left), top = r.top + parseFloat(b.borderTopWidth) + parseFloat(a.top);
        return { left, top, right: left + parseFloat(a.width), bottom: top + parseFloat(a.height) };
      };
      return [document.getElementById("homeLink"), ...document.querySelectorAll("#nav .r > *")]
        .filter((e) => e.getClientRects().length)
        .map((e) => {
          const r = e.getBoundingClientRect(), h = hit(e);
          const own = (x) => e.contains(document.elementFromPoint(x, (h.top + h.bottom) / 2));
          return { name: e.id || e.textContent, left: r.left, right: r.right, hit: h, own: own(h.left + 1) && own(h.right - 1) && own((h.left + h.right) / 2) };
        });
    });
    const names = boxes.map((b) => b.name);
    assert.deepEqual(names, ["homeLink", ...NAV.slice(width < 390 ? 2 : width < 480 ? 1 : 0), "motionBtn", "themeBtn"]);
    boxes.forEach((b, i) => {
      const what = `${b.name} at ${width}`;
      assert.ok(b.left >= 8 && b.right <= width - 8, `${what} touches the edge`);
      assert.ok(b.hit.right - b.hit.left >= 44 && b.hit.bottom - b.hit.top >= 44, `${what} is a ${(b.hit.right - b.hit.left).toFixed(1)}x${(b.hit.bottom - b.hit.top).toFixed(1)} target`);
      assert.ok(b.own, `something covers ${what}`);
      if (i) assert.ok(b.left - boxes[i - 1].right >= 12, `${what} is ${(b.left - boxes[i - 1].right).toFixed(1)}px from ${boxes[i - 1].name}`);
    });

    for (const k of [0, 1, 2, 3, 4]) {
      await travel(page, FIRST[k]);
      const { current, rail } = await place(page);
      assert.deepEqual([current, rail], [k ? [NAV[k - 1]] : [], FIRST[k]]);
      await page.waitForTimeout(500);   // colours cross-fade
      const look = await page.evaluate(() => {
        const lum = (c) => {
          const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        const nav = document.getElementById("nav");
        const over = nav.getBoundingClientRect().bottom <= 0 ? null : nav.classList.contains("foot") ? document.getElementById("footer") : document.body;
        if (!over) return null;
        const paper = lum(getComputedStyle(over).backgroundColor);
        return [...nav.querySelectorAll(".r > *")].filter((e) => e.getClientRects().length).map((e) => {
          const ink = lum(getComputedStyle(e).color);
          return { name: e.id || e.textContent, current: e.hasAttribute("aria-current"), color: getComputedStyle(e).color, contrast: (Math.max(ink, paper) + 0.05) / (Math.min(ink, paper) + 0.05) };
        });
      });
      if (!look) {
        assert.ok(k === 4 && width < 1024, `the nav left the screen in section ${k} at ${width}`);
        continue;
      }
      for (const l of look) assert.ok(l.contrast >= (l.current ? 12 : 4.5), `${l.name} reads at ${l.contrast.toFixed(1)}:1 in section ${k} at ${width}, ${colorScheme}`);
      for (const { color } of look) {
        const rgb = color.match(/[\d.]+/g).slice(0, 3);
        assert.ok(Math.max(...rgb) - Math.min(...rgb) < 12, `the nav is ink and grey only, it uses ${color}`);
      }
    }
  }
});

for (const reducedMotion of ["no-preference", "reduce"]) check(`The line in the nav covers the steps read, one dash a step${reducedMotion === "reduce" ? ", reduced motion" : ""}`, async (context) => {
  const page = await open(await context({ reducedMotion }));
  const rest = () => page.waitForFunction(() => !Stepper.busy && !document.querySelector("#nav .ink").getAnimations().length);
  // What the line covers, read from what is drawn: the word above it, the dashes under it and how far its ends are from theirs
  const see = () => page.evaluate(() => {
    const ink = document.querySelector("#nav .ink").getBoundingClientRect();
    const lit = [...document.querySelectorAll("#nav .r a")].filter((a) => +getComputedStyle(a.querySelector(".dash")).opacity === 1 && a.offsetWidth);
    const dashes = lit.flatMap((a) => [...a.querySelectorAll(".dash i")].map((d) => d.getBoundingClientRect()));
    const read = dashes.filter((d) => d.left > ink.left - 1 && d.right < ink.right + 1);
    const off = read.length ? Math.max(Math.abs(read[0].left - ink.left), Math.abs(read.at(-1).right - ink.right), Math.abs(read[0].top - ink.top)) : 0;
    return { words: lit.map((a) => a.textContent), steps: dashes.length, read: ink.width ? read.length : 0, fits: off < 0.6 };
  });
  const want = (i) => {
    const k = STOPS[i];
    return { words: k ? [NAV[k - 1]] : [], steps: k ? STOPS.filter((s) => s === k).length : 0, read: k ? i - FIRST[k] + 1 : 0, fits: true };
  };
  const at = async (i, how) => {
    await rest();
    await page.waitForTimeout(350);   // the dashes fade in
    assert.deepEqual(await see(), want(i), `stop ${i}, ${how}`);
  };
  for (let i = 0; i < STOPS.length; i++) {
    await travel(page, i);
    await at(i, "landed on");
  }
  await travel(page, 3);
  for (const [key, i] of [["ArrowDown", 4], ["ArrowDown", 5], ["ArrowUp", 4], ["ArrowUp", 3]]) {
    await page.keyboard.press(key);
    await at(i, key);
  }
  // Changing your mind in the middle of a run
  await page.click('#nav a[data-to="4"]');
  await page.waitForTimeout(150);
  await page.click('#nav a[data-to="2"]');
  await at(FIRST[2], "after turning back");
  await page.click("#homeLink");
  await at(0, "home");
  // The words move with the window, and below 480px Shield has no word to stand under
  await travel(page, 2);
  for (const [width, height] of [[1024, 768], [460, 900], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(700);
    await rest();
    const got = await see();
    assert.deepEqual(got, width < 480 ? { words: [], steps: 0, read: 0, fits: true } : want(2), `resized to ${width}`);
  }
});

const map = async (page) => {
  const lines = page.locator("#steps i");
  return {
    lines,
    see: () => page.evaluate(() => {
      const card = document.getElementById("peek"), r = card.getBoundingClientRect();
      const [label, title, text] = [...card.children].map((e) => e.textContent.trim());
      const long = [...document.querySelectorAll("#steps i")].map((i) => i.getBoundingClientRect());
      const width = long.map((l) => l.width);
      return { on: +getComputedStyle(card).opacity === 1, label, title, text, longest: width.indexOf(Math.max(...width)), left: Math.min(...long.map((l) => l.left)), whole: long[0].top % 1 === 0, r: { left: r.left, right: r.right, top: r.top, bottom: r.bottom } };
    }),
    over: async (i) => {
      const box = await lines.nth(i).boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.waitForTimeout(380);   // the lines and the card settle in .3s
    },
  };
};
for (const [width, height] of [[1440, 900], [1024, 701], [2560, 1300]]) check(`The map at the edge has a line for every step and says what each one is at ${width}x${height}`, async (context) => {
  const page = await open(await context({ viewport: { width, height } }));
  const { lines, see, over } = await map(page);
  assert.equal(await lines.count(), STOPS.length);
  // One control at least 24px each way, as WCAG 2.5.8 and Lighthouse ask, and nothing smaller to press inside it
  const target = await page.locator("#steps").boundingBox();
  assert.ok(target.width >= 24 && target.height >= 24, JSON.stringify(target));
  assert.equal(await page.locator("#steps :is(button,a,[tabindex],[role])").count(), 0, "a line is a target of its own");
  const said = new Set();
  for (let i = 0; i < STOPS.length; i++) {
    await over(i);
    const s = await see();
    const k = STOPS[i], of = STOPS.filter((x) => x === k).length;
    assert.ok(s.on && s.title && s.text, `nothing is said about step ${i}`);
    assert.equal(s.label, (["Home", ...NAV][k]) + (of > 1 ? ` · ${i - FIRST[k] + 1} / ${of}` : ""));
    assert.equal(s.longest, i, `another line is the longest over step ${i}`);
    assert.ok(s.r.top >= 8 && s.r.bottom <= height - 8 && s.r.right <= s.left - 8, `the card of step ${i} is out of place: ${JSON.stringify(s)}`);
    assert.ok(s.whole, "the lines are off the pixel grid");
    said.add(s.title);
  }
  assert.equal(said.size, STOPS.length, "two steps have the same title");
});

check("A line of the map goes to the step its card names, by mouse, keyboard and touch", async (context) => {
  const page = await open(await context());
  const { lines, see, over } = await map(page);
  for (const [i, title] of [[2, "#spanels .panel:nth-child(2) h3"], [6, "#panels .panel:nth-child(3) h3"], [12, "#pt"]]) {
    await over(i);
    const { title: want } = await see();
    const box = await lines.nth(i).boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    const p = await place(page);
    assert.deepEqual([p.stop, p.rail, p.hash], [i, i, HASHES[STOPS[i]]]);
    assert.equal((await page.locator(title).textContent()).trim(), want);
    assert.equal((await see()).on, false, "the card stays over the step you asked for");
  }
  await page.mouse.move(600, 500);
  await page.waitForTimeout(380);
  assert.equal(await page.evaluate(() => Math.round(document.querySelector("#steps i").getBoundingClientRect().width)), 8, "the lines did not go back");
  await page.goBack();
  assert.equal((await place(page)).stop, 6, "Back returns to the step");
  // A press between two lines, and just past the last one, takes the nearest
  const box = await page.locator("#steps").boundingBox();
  await page.mouse.click(box.x + 2, box.y + 8 * 9 + 1);
  assert.equal((await place(page)).stop, 9);
  await page.mouse.click(box.x + 2, box.y + box.height - 1);
  assert.equal((await place(page)).stop, STOPS.length - 1);
  // It says where the page is, and the page's keys move it
  const said = () => page.evaluate(() => { const s = document.getElementById("steps"); return [document.activeElement === s, s.ariaValueNow, s.ariaValueMax, s.ariaValueText]; });
  await page.focus("#steps");
  await page.keyboard.press("Home");
  await place(page);
  assert.deepEqual(await said(), [true, "1", String(STOPS.length), "Home"]);
  for (const stop of [1, 2]) {
    await page.keyboard.press("ArrowDown");
    assert.equal((await place(page)).stop, stop);
  }
  const second = (await page.locator("#spanels .panel:nth-child(2) h3").textContent()).trim();
  assert.deepEqual(await said(), [true, "3", String(STOPS.length), `Shield, 2 of 3: ${second}`]);

  const touch = await open(await context({ viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: true }));
  await touch.locator("#steps i").nth(6).tap();
  assert.equal((await place(touch)).stop, 6);
  assert.equal(await touch.evaluate(() => getComputedStyle(document.getElementById("peek")).opacity), "0");
  const phone = await open(await context({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }));
  assert.equal(await phone.locator("#steps").isVisible(), false);
});

check("The nav holds still while the fonts load", async (context) => {
  for (const viewport of [DESKTOP, { width: 390, height: 844 }, { width: 320, height: 568 }]) {
    const ctx = await context({ viewport });
    await ctx.route("**/*.woff2", async (route) => {
      await new Promise((r) => setTimeout(r, 500));
      await route.continue();
    });
    const page = await open(ctx, "/", {
      init: () => {
        window.shifts = [];
        new PerformanceObserver((list) => list.getEntries().forEach((e) => window.shifts.push(e.value))).observe({ type: "layout-shift", buffered: true });
      },
    });
    await page.waitForTimeout(700);
    const total = (await page.evaluate(() => window.shifts)).reduce((a, b) => a + b, 0);
    assert.ok(total < 0.005, `layout moved by ${total.toFixed(4)} at ${viewport.width}`);
  }
});

check("The marquee's quiet names pass AA at the size they have, in both themes", async (context) => {
  for (const colorScheme of ["light", "dark"]) {
    const page = await open(await context({ colorScheme }));
    for (const [width, height] of [[390, 844], [901, 700], [1024, 768], [1180, 820], [1231, 800], [1232, 800], [1440, 900], [1920, 1080]]) {
      await page.setViewportSize({ width, height });
      const { size, contrast } = await page.evaluate(() => {
        const lum = (c) => c.match(/[\d.]+/g).slice(0, 3).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
        const name = getComputedStyle(document.querySelector("#track .o"));
        const [dark, light] = [lum(name.color), lum(getComputedStyle(document.querySelector(".marquee")).backgroundColor)].sort((a, b) => a - b);
        return { size: parseFloat(name.fontSize), contrast: (light + 0.05) / (dark + 0.05) };
      });
      assert.ok(contrast >= (size >= 24 ? 3 : 4.5), `${size}px at ${contrast.toFixed(2)}:1, ${width}x${height}, ${colorScheme}`);
    }
  }
});

check("Every progress diamond is at least 24px wide on small phones, with room for the longest label", async (context) => {
  const page = await open(await context({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } }));
  for (const [width, height] of [[280, 653], [320, 568], [360, 740], [375, 667], [390, 844], [844, 390]]) {
    await page.setViewportSize({ width, height });
    const rows = await page.evaluate(() => {
      const label = document.getElementById("progLabel"), was = label.textContent;
      label.textContent = "#4 forged · 4 unlinked";
      const rows = [...document.querySelectorAll(".progress")].map((row) => {
        const box = (e) => e.getBoundingClientRect();
        return { sizes: [...row.querySelectorAll(".ticks button")].map((b) => Math.min(box(b).width, box(b).height)), gap: box(row.querySelector(".ticks")).left - (!row.contains(label) ? 0 : getComputedStyle(label).overflowX === "hidden" ? box(label).right : box(label).left + label.scrollWidth), right: box(row.querySelector(".ticks")).right };
      });
      label.textContent = was;
      return rows;
    });
    assert.deepEqual(rows.map((r) => r.sizes.length), [3, 5]);
    for (const { sizes, gap, right } of rows) {
      assert.ok(Math.min(...sizes) >= 24, `${Math.min(...sizes)}px at ${width}x${height}`);
      assert.ok(gap >= 8 && right <= width, `no room at ${width}x${height}: ${gap}px after the label, and the diamonds end at ${right}`);
    }
  }
  assert.equal(await page.evaluate(() => [...document.querySelectorAll("#river span")].map((e) => e.textContent).join("")), "", "the river's made-up transactions are text again");
  assert.match(await page.evaluate(() => getComputedStyle(document.querySelector("#river span"), "::before").content), /0x/);
});

check("Every arrow is Geist's own glyph, turned the way its link goes", async (context) => {
  const ctx = await context();
  const page = await open(ctx);
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("DOM.enable");
  await cdp.send("CSS.enable");
  const nodes = [];
  const walk = (n) => {
    const text = (n.children || []).filter((c) => c.nodeType === 3).map((c) => c.nodeValue).join("").trim();
    if (/[←-⇿]/.test(text) && !/^(SCRIPT|STYLE)$/.test(n.nodeName)) nodes.push({ id: n.nodeId, text });
    (n.children || []).forEach(walk);
  };
  walk((await cdp.send("DOM.getDocument", { depth: -1 })).root);
  assert.ok(nodes.length, "no arrow on the page");
  const foreign = new Set();
  for (const { id, text } of nodes) for (const f of (await cdp.send("CSS.getPlatformFontsForNode", { nodeId: id })).fonts) if (!f.isCustomFont) foreign.add(`“${text}” in ${f.familyName}`);
  assert.deepEqual([...foreign], []);
  const turned = await page.evaluate(() => [...document.querySelectorAll(".aw")].map((e) => {
    const a = e.closest("a");
    return { text: e.textContent, hidden: e.getAttribute("aria-hidden"), turn: getComputedStyle(e).rotate, want: a?.target === "_blank" ? "45deg" : "90deg", where: (a || e.parentElement).textContent.trim() };
  }));
  for (const { text, hidden, turn, want, where } of turned) assert.deepEqual([text, hidden, turn], ["↑", "true", want], where);
});

check("The footer's orb opens the letter, the labels say what they do, and nothing claims a mail was sent", async (context) => {
  const page = await open(await context(), "/#contact");
  const words = (sel) => page.evaluate((s) => document.querySelector(s).innerText.replace(/\s+/g, " ").trim(), sel);
  assert.equal(await words("#orb"), "Write to Lucas");
  assert.equal(await words("#sendLabel"), "Write to Lucas");
  await page.click("#orb");
  await page.waitForSelector("html.writing #ltBody");
  assert.equal(await page.evaluate(() => scrollY), 0);
  assert.equal(await page.evaluate(() => document.activeElement.id), "ltBody");
  assert.equal(await words("#sendLabel"), "Sign & send");
  await page.fill("#ltBody", "gm Lucas, a test");
  await page.click("#txform button[type=submit]");
  const claims = [];
  const until = Date.now() + 3600;   // signing, opening the mail app and the fallback that follows
  while (Date.now() < until) {
    claims.push(...(await page.evaluate(() => [document.getElementById("hleft").innerText, document.getElementById("msg").placeholder, document.getElementById("ltLive").textContent])));
    await page.waitForTimeout(150);
  }
  assert.deepEqual([...new Set(claims)].filter((t) => /\bsent\b/i.test(t)), []);
  const mail = await page.evaluate(() => window.__mail);
  assert.equal(mail.length, 1, `the letter asked for the mail app ${mail.length} times`);
  assert.ok(mail[0].held, "the mail app was not held back");
  const letter = new URL(mail[0].url);
  assert.equal(letter.protocol + letter.pathname, "mailto:achaval.lucas@gmail.com");
  assert.equal(letter.searchParams.get("body"), "gm Lucas, a test");
  const shipped = fs.readdirSync(dir).filter((f) => /\.(html|js)$/.test(f));
  for (const f of shipped) assert.doesNotMatch(read(f), /\bSent\b/, `${f} says “Sent”`);
});

// Chrome calls a form whose own `action` is a mailto: insecure, and Lighthouse takes 23 points for it. It only
// looks on https, so this serves the build under the site's real address.
check("Over https Chrome logs no issue, and the bar still opens a mail when the script is off", async (context) => {
  for (const javaScriptEnabled of [true, false]) {
    const ctx = await context({ javaScriptEnabled });
    await asLive(ctx);
    const page = await ctx.newPage();
    const devtools = await ctx.newCDPSession(page);
    const issues = [], opened = [];
    devtools.on("Audits.issueAdded", ({ issue }) => issues.push(JSON.stringify(issue)));
    devtools.on("Page.frameRequestedNavigation", ({ url }) => opened.push(url));
    await devtools.send("Audits.enable");
    await devtools.send("Page.enable");
    await page.goto(`${site}/`);
    if (javaScriptEnabled) await booted(page);
    assert.deepEqual(issues, [], `script ${javaScriptEnabled ? "on" : "off"}`);
    if (!javaScriptEnabled) {
      await page.fill("#msg", "gm Lucas");
      await page.press("#msg", "Enter", { noWaitAfter: true });
      for (const until = Date.now() + 3000; !opened.length && Date.now() < until; ) await new Promise((r) => setTimeout(r, 50));
      assert.deepEqual(opened, ["mailto:achaval.lucas@gmail.com?body=gm+Lucas"]);
    }
  }
});

check("A visit counts once, on the real address only, after the page has loaded, and a new section is not a new visit", async (context) => {
  const ctx = await context();
  await asLive(ctx, `window.__counted = (window.__counted || 0) + 1`);
  const asked = [];
  ctx.on("request", (r) => new URL(r.url()).origin !== site && new URL(r.url()).origin !== server.url && /^http/.test(r.url()) && asked.push(r.url()));
  const page = await ctx.newPage();
  await page.addInitScript(introSeen);
  await page.goto(`${site}/`);
  await booted(page);
  await page.waitForFunction(() => window.__counted, null, { timeout: 5000 });
  await page.click("#nav a[href='#career']");
  assert.equal((await place(page)).hash, "#career");
  const { counted, tags, settings, late } = await page.evaluate(() => {
    const all = [...document.querySelectorAll("script[data-cf-beacon]")];
    const [load] = performance.getEntriesByType("navigation");
    return {
      counted: window.__counted,
      tags: all.length,
      settings: JSON.parse(all[0].dataset.cfBeacon),
      late: performance.getEntriesByName(all[0].src)[0].startTime >= load.loadEventStart,
    };
  });
  assert.equal(counted, 1);
  assert.equal(tags, 1);
  assert.match(settings.token, /^[0-9a-f]{32}$/);
  assert.equal(settings.spa, false, "the script would count every section as a page view");
  assert.ok(late, "the script was asked for before the page had loaded");
  assert.deepEqual(asked, ["https://static.cloudflareinsights.com/beacon.min.js"], "requests to other sites");

  asked.length = 0;
  const local = await open(ctx);
  await local.waitForTimeout(2500);   // longer than the script waits for an idle moment
  assert.equal(await local.evaluate(() => document.querySelectorAll("script[data-cf-beacon]").length), 0, "a local build counts visits");
  assert.deepEqual(asked, [], "a local build asks other sites for something");
});

check("Leaving reports the steps read and what was pressed, and neither ?me nor an automated browser is counted", async (context) => {
  const visit = async (query, person = true) => {
    const ctx = await context();
    await asLive(ctx);
    const page = await ctx.newPage();
    await page.addInitScript(introSeen);
    if (person) await page.addInitScript(() => Object.defineProperty(navigator, "webdriver", { get: () => false }));
    await page.addInitScript(() => {
      window.__sent = [];
      navigator.sendBeacon = (to, body) => to === "/visit" && window.__sent.push(JSON.parse(body));
    });
    await page.goto(`${site}/${query}`);
    await booted(page);
    await page.waitForFunction(() => document.querySelector("script[data-cf-beacon]") || localStorage.getItem("me"));
    await page.waitForTimeout(1300);
    await page.click("#nav a[href='#career']");
    await place(page);
    await page.waitForTimeout(1300);
    await page.click("#themeBtn");
    const leave = () => page.evaluate(() => (dispatchEvent(new Event("pagehide")), window.__sent));
    await leave();
    return leave();
  };
  const [sent, mine, robot] = await Promise.all([visit("?ref=cv"), visit("?me"), visit("", false)]);
  assert.equal(sent.length, 1, "leaving twice with nothing new reports twice");
  const [{ id, tag, from, screen, time, acts }] = sent;
  assert.match(id, /^[0-9a-f-]{36}$/);
  assert.deepEqual([tag, from, screen], ["cv", "", "desktop"]);
  assert.ok(time["top/0"] >= 1 && time["career/0"] >= 1, JSON.stringify(time));
  assert.deepEqual(acts, { nav: 1, theme: 1 });
  assert.deepEqual([mine, robot], [[], []]);
});

check("window.lucas JSON-RPC & 32 ETH Block #5 proposer easter egg", async (context) => {
  const page = await open(await context());
  await page.waitForFunction(() => window.lucas);
  const rpc = await page.evaluate(async () => {
    const L = window.lucas;
    const ver = await L.web3_clientVersion();
    const cid = await L.eth_chainId();
    const bn = await L.eth_blockNumber();
    const gen = await L.eth_getBlockByNumber("0x0", true);
    const head = await L.eth_getBlockByNumber("latest", true);
    const pend = await L.eth_getBlockByNumber("pending", true);
    const reqCid = await L.request({ method: "eth_chainId" });
    const byHash = await L.eth_getBlockByHash(head.hash.slice(0, 10));
    const gas = await L.eth_estimateGas({ data: "0x676d" });
    const chain = [];
    for (let i = 0; i < 5; i++) chain.push(await L.eth_getBlockByNumber("0x" + i, true));
    let errCode = 0;
    try { await L.request({ method: "eth_nope" }); } catch (e) { errCode = e.code; }
    // Deposit 32 ETH to the beacon deposit contract to propose the next block
    const txHash = await L.eth_sendTransaction({ to: "0x00000000219ab540356cBB839Cbe05303d7705Fa", value: "0x1bc16d674ec800000" });
    return { ver, cid, bn, genT: gen.title, headT: head.title, pendH: pend.hash, reqCid, byHashOk: byHash.hash === head.hash, gas, errCode, txHash, chain: chain.map((b) => [Number(b.number), b.hash, b.parentHash]) };
  });
  assert.match(rpc.ver, /^Lucas\/v/);
  assert.equal(rpc.cid, "0x7d0");
  assert.equal(rpc.bn, "0x4");
  assert.equal(rpc.genT.replace(/\s/g, " "), "3D design & carbon fiber");
  assert.equal(rpc.headT, "Tech lead at Shield");
  assert.equal(rpc.pendH, null);
  assert.equal(rpc.reqCid, "0x7d0");
  assert.equal(rpc.byHashOk, true);
  assert.equal(rpc.errCode, -32601);
  assert.match(rpc.txHash, /^0x[0-9a-f]{64}$/);
  rpc.chain.forEach(([number, , parent], i) => {
    assert.equal(number, i, "blocks count up from genesis");
    if (i) assert.equal(parent, rpc.chain[i - 1][1], `block ${i} does not point at block ${i - 1}`);
  });
  // Verify proposer state activates in #pool
  await page.waitForFunction(() => /^BLOCK #5 · /.test(document.getElementById("pk").textContent), null, { timeout: 6000 });
});

check("The block you propose answers to its own hash", async (context) => {
  const page = await open(await context(), "/", { clock: true });
  await page.keyboard.type("stake");
  assert.equal(await page.evaluate(() => lucas.eth_blockNumber()), "0x4", "the block is not final before its slot");
  await hold(page);
  await page.clock.fastForward(16000);   // a slot is at most 15s away
  await page.clock.runFor(8000);         // signed, attested, final
  const { mine, found, short, parent, head } = await page.evaluate(() => {
    const mine = lucas.eth_getBlockByNumber("latest");
    return {
      mine,
      found: lucas.eth_getBlockByHash(mine.hash),
      short: lucas.eth_getBlockByHash(mine.hash.slice(0, 10) + "…" + mine.hash.slice(-4)),
      parent: lucas.eth_getBlockByHash(mine.parentHash),
      head: lucas.eth_getBlockByNumber(4),
    };
  });
  assert.deepEqual([mine.number, mine.proposer, mine.status], ["0x5", "you", "finalized"]);
  assert.match(mine.hash, /^0x[0-9a-f]{64}$/);
  assert.deepEqual(found, mine, "its hash finds nothing");
  assert.deepEqual(short, mine, "its short hash finds nothing");
  assert.deepEqual(parent, head, "it does not sit on the head");
});

check("Typing stake reveals a shortcut straight to an editable letter, preserving drafts", async (context) => {
  const page = await open(await context());
  const hello = page.getByRole("button", { name: "Say hi to Lucas" });
  assert.equal(await hello.isVisible(), false);
  await page.keyboard.type("stake");
  await page.waitForFunction(() => document.activeElement.id === "eggHello" && !Stepper.busy);
  assert.equal(await page.textContent("#pt"), "Easter egg unlocked.");
  assert.ok(await page.locator(".egg-spark").count());
  await hello.evaluate(button => {
    window.returnPath = [];
    button.addEventListener("click", () => {
      addEventListener("scroll", () => window.returnPath.push(scrollY));
    }, { capture: true, once: true });
  });
  await hello.click();
  await page.waitForSelector("html.writing #ltBody");
  assert.deepEqual(await page.evaluate(() => [...new Set([...window.returnPath, scrollY])]), [0]);
  assert.equal(await page.evaluate(() => document.activeElement.id), "ltBody");
  assert.match(await page.inputValue("#ltBody"), /I found your Easter egg/);
  await page.fill("#ltBody", "Keep my draft");
  await page.keyboard.press("Escape");
  await page.waitForSelector("html:not(.composing)");
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.type("stake");
  await page.waitForFunction(() => document.activeElement.id === "eggHello" && !Stepper.busy);
  await page.keyboard.press("Enter");
  await page.waitForSelector("html.writing #ltBody");
  assert.equal(await page.inputValue("#ltBody"), "Keep my draft");
});

check("The Easter egg's button stands apart from its title, on screen at every size, and the caption comes back whole", async (context) => {
  for (const [width, height] of [[1440, 900], [1920, 1080], [390, 844], [320, 568], [320, 480], [844, 390]]) {
    const page = await open(await context({ viewport: { width, height }, reducedMotion: "reduce" }));
    const see = () => page.evaluate(() => {
      const [label, title, button, block] = ["pk", "pt", "eggHello", "poolScene"].map((id) => document.getElementById(id).getBoundingClientRect());
      const size = parseFloat(getComputedStyle(document.getElementById("pt")).fontSize);
      return { above: (title.top - label.bottom) / size, below: (button.top - title.bottom) / size, bottom: innerHeight - button.bottom, label: label.top, title: title.top, prose: document.getElementById("pd").getBoundingClientRect().top, block: block.top };
    });
    await travel(page, FIRST[3] + 7);
    const before = await see();
    await page.keyboard.type("stake");
    await page.waitForSelector("#eggHello:visible");
    const egg = await see();
    const at = `${width}x${height}`;
    assert.ok(egg.below > 0.75 && egg.below > egg.above * 3, `the button crowds the title at ${at}: ${JSON.stringify(egg)}`);
    assert.ok(egg.bottom >= 8, `the button is ${egg.bottom}px from the bottom at ${at}`);
    await travel(page, FIRST[3] + 6);
    assert.equal(await page.locator("#eggHello").isVisible(), false);
    const after = await see();
    if (width !== 844) assert.deepEqual([after.label, after.title, after.prose], [before.label, before.title, before.prose], `the normal caption moved at ${at}`);
    await page.close();
  }
});

check("Ethereum appears with its heading and the cubes orbit during the transition", async (context) => {
  const page = await (await context({ colorScheme: "dark" })).newPage();
  await page.addInitScript(introSeen);
  await page.clock.install();
  await page.goto(server.url, { waitUntil: "networkidle" });
  await booted(page);
  await travel(page, FIRST[2] + 1);   // the block after this one is Ethereum
  await page.waitForSelector("#panels .panel:nth-child(2)", { state: "visible" });
  await page.clock.pauseAt(new Date(Date.now() + 1000));
  const sample = () => page.evaluate(() => {
    const canvas = document.getElementById("careerCv");
    const { data } = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
    // The first solid column belongs to the left cube. Ignore the grid, thin orbit and trail.
    const columns = new Uint16Array(canvas.width);
    let bright = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] > 80) columns[(i / 4) % canvas.width]++;
      if (data[i] > 150 && data[i + 3] > 230) bright++;
    }
    const cubeX = columns.findIndex(n => n > 15) / canvas.width;
    return { bright, cubeX, opacity: +document.querySelectorAll("#panels .panel")[2].style.opacity };
  });
  await page.keyboard.press("ArrowDown");
  await page.clock.runFor(240);
  const entering = await sample();
  await page.clock.runFor(176);
  const turning = await sample();
  await page.clock.runFor(624);
  const settled = await sample();
  assert.ok(entering.opacity >= 0.5 && entering.opacity < 1, `The heading is at ${entering.opacity} on entry`);
  assert.ok(entering.bright > settled.bright / 4, "Ethereum lagged behind its heading");
  assert.ok(entering.cubeX > 0 && turning.cubeX < 0.33 && turning.cubeX - entering.cubeX > 0.01,
    `Orbit stalled during entry (${entering.cubeX} → ${turning.cubeX})`);
});

check("Tamper-evident Career chain edit -> INVALID pill + canon hash + reorg restore", async (context) => {
  const page = await open(await context());
  await travel(page, FIRST[2] + 2);
  await page.waitForTimeout(350);
  const origTitle = await page.evaluate(() => {
    const h3 = document.querySelectorAll("#panels article.panel")[2].querySelector("h3");
    const t = h3.textContent;
    h3.textContent = "Tampered Block Title";
    return t;
  });
  await page.waitForFunction(() => !!document.querySelector("#panels .pill.bad") && !!document.querySelector("#panels b.canon"), null, { timeout: 3000 });
  const badState = await page.evaluate(() => ({
    pill: document.querySelector("#panels .pill.bad")?.textContent,
    struck: !!document.querySelector("#panels b.h.x"),
    canon: document.querySelector("#panels b.canon")?.textContent,
  }));
  assert.equal(badState.pill, "invalid");
  assert.equal(badState.struck, true);
  assert.match(badState.canon, /^0x[0-9a-f]{8}…[0-9a-f]{4}$/);
  // Wait for automatic reorg restoration
  await page.waitForFunction((want) => document.querySelectorAll("#panels article.panel")[2].querySelector("h3").textContent === want && !document.querySelector("#panels .pill.bad"), origTitle, { timeout: 6000 });
});

check("Footer gm. switches to gn. after dark (19:00–05:00 Buenos Aires)", async (context) => {
  const page = await open(await context(), "/", {
    init: () => {
      const NIGHT = Date.parse("2026-12-12T23:30:00.000Z"); // 20:30 Buenos Aires
      const RealDate = Date, START = RealDate.now();
      window.Date = class extends RealDate {
        constructor(...a) { super(...(a.length ? a : [NIGHT + (RealDate.now() - START)])); }
        static now() { return NIGHT + (RealDate.now() - START); }
      };
      window.Date.UTC = RealDate.UTC;
      window.Date.parse = RealDate.parse;
    },
  });
  await page.waitForFunction(() => document.querySelector("#footer .gm .dim")?.textContent === "gn.", null, { timeout: 4000 });
});

check("Keyboard navigation: skip link, ledger arrows, composer Enter/Tab trap/Esc, stepper ArrowDown/End/Home", async (context) => {
  const page = await open(await context());
  await page.waitForTimeout(300);

  // Skip link is first Tab stop
  await page.keyboard.press("Tab");
  assert.equal(await page.evaluate(() => document.activeElement?.classList.contains("skip")), true);

  // Ledger keyboard arrows update aria-label and Enter sends a slab moving focus announcement to destination
  await page.focus("#ledgerKey");
  const lbl0 = await page.getAttribute("#ledgerKey", "aria-label");
  await page.keyboard.press("ArrowRight");
  const lbl1 = await page.getAttribute("#ledgerKey", "aria-label");
  assert.notEqual(lbl1, lbl0, "ledgerKey aria-label did not change on ArrowRight");
  await page.keyboard.press("Enter");
  await page.waitForFunction(
    (prev) =>
      document.getElementById("ledgerKey")?.getAttribute("aria-label") !== prev ||
      (document.getElementById("ledgerStatus")?.textContent || "").length > 0,
    lbl1,
    { timeout: 4000 }
  );

  // Enter on #msg opens composer, focuses #ltBody, Tab stays inside composer, Esc returns focus to #msg
  await page.focus("#msg");
  await page.keyboard.press("Enter");
  await page.waitForSelector("html.writing #ltBody");
  assert.equal(await page.evaluate(() => document.activeElement?.id), "ltBody");
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press("Tab");
    const inComposer = await page.evaluate(() => !!document.activeElement?.closest("#letter, #txform"));
    assert.equal(inComposer, true, "Tab escaped composer trap");
  }
  await page.keyboard.press("Escape");
  await page.waitForSelector("html:not(.composing)");
  assert.equal(await page.evaluate(() => document.activeElement?.id), "msg");

  // Stepper End -> footer, Home -> top
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("End");
  assert.equal((await place(page)).stop, STOPS.length - 1, "End did not scroll to footer");
  assert.ok((await page.evaluate(() => scrollY)) > 5000);
  await page.keyboard.press("Home");
  assert.equal((await place(page)).stop, 0, "Home did not return to top");
});

check("Reduced-motion hides #motionBtn, skips the splash and keeps the stake shortcut", async (context) => {
  const page = await open(await context({ reducedMotion: "reduce" }), "/", { splash: true });
  await page.waitForTimeout(400);
  assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById("motionBtn")).display), "none");
  await page.keyboard.type("stake");
  await page.waitForSelector("#eggHello:visible");
  assert.equal(await page.locator(".egg-spark").count(), 0);
  await page.keyboard.press("Enter");
  await page.waitForSelector("html.writing #ltBody");
  assert.equal(await page.evaluate(() => scrollY), 0);
});

const started = Date.now();
const run = async ({ name, fn }) => {
  const own = [];
  const context = async (options) => {
    const ctx = await browser.newContext({ viewport: DESKTOP, ...options });
    ctx.setDefaultTimeout(10000);
    await holdMail(ctx);   // no check may open the mail app of whoever runs this
    own.push(ctx);
    return ctx;
  };
  const t0 = Date.now();
  const error = await fn(context).then(() => null, (e) => e);
  await Promise.all(own.map((ctx) => ctx.close()));
  return { name, error, took: Date.now() - t0 };
};

let results;
try {
  results = new Array(checks.length);
  let next = 0;
  const lane = async () => {
    for (let i; (i = next++) < checks.length; ) results[i] = await run(checks[i]);
  };
  await Promise.all(Array.from({ length: AT_ONCE }, lane));
  results.push({ name: "No errors in the console on any page above", error: pageErrors.length ? new Error([...new Set(pageErrors)].join("\n")) : null, took: 0 });
} finally {
  await browser.close();
  await server.close();
}

const failed = results.filter((r) => r.error);
const line = ({ name, took }) => `${name} (${(took / 1000).toFixed(1)}s)`;
for (const r of results.filter((r) => !r.error)) console.log("  ✓", line(r));
for (const r of failed) console.log("  ✗", line(r), "\n     ", r.error.message.trim().replace(/\n\s+at .*/g, "").replace(/\n/g, "\n      "));
console.log(`\n${failed.length ? `${failed.length} OF ${results.length} VERIFICATION CHECKS FAILED` : `ALL ${results.length} VERIFICATION CHECKS PASSED`} in ${((Date.now() - started) / 1000).toFixed(0)}s, ${dir}`);
process.exitCode = failed.length ? 1 : 0;
