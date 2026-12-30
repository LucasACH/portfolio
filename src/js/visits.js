import { Stepper } from "./stepper.js";

// Two counters, neither with cookies. Cloudflare Web Analytics counts page loads and times them; its token is public, it
// only says which site a visit belongs to, and its settings are in the comments of wrangler.jsonc. The site's own counter
// adds what people do here: how long each step was read and what was pressed. src/worker.js stores it, `npm run stats` reads it.
const BEACON = "https://static.cloudflareinsights.com/beacon.min.js";
const TOKEN = "757ac9aa55b44f3987691675c60c8631";
const IDLE = 60_000;   // with no input for this long, nobody is reading

const time = {};   // seconds on each step, by name: { "career/2": 14 }
const acts = {};   // how many times each thing was done: { github: 1 }
export const did = (what) => (acts[what] = (acts[what] || 0) + 1);

// What a press on the page is called. The letter names its own steps in hero.js
const PRESSES = {
  "#viaGmail": "gmail",
  "#viaOutlook": "outlook",
  "#viaCopy": "copy",
  "#themeBtn": "theme",
  "#motionBtn": "motion",
  "#nav a[data-to]": "nav",
  ".verify": "shield",
  '.flinks a[href^="mailto:"]': "email",
  '.flinks a[href*="github.com"]': "github",
  '.flinks a[href*="linkedin.com"]': "linkedin",
};

function countReading() {
  const id = crypto.randomUUID();   // names this page load, so a second report replaces the first. It is stored nowhere here
  const query = new URLSearchParams(location.search);
  let from = "";
  try { from = new URL(document.referrer).hostname; } catch {}
  const about = {
    id,
    from: from === location.hostname ? "" : from,
    tag: query.get("utm_source") || query.get("ref") || "",
    screen: matchMedia("(pointer: coarse)").matches ? (Math.min(screen.width, screen.height) < 600 ? "phone" : "tablet") : "desktop",
  };

  let active = performance.now(), sent = "";
  for (const type of ["pointermove", "pointerdown", "keydown", "wheel", "touchmove", "scroll"]) {
    addEventListener(type, () => (active = performance.now()), { passive: true, capture: true });
  }
  setInterval(() => {
    if (document.hidden || performance.now() - active > IDLE) return;
    time[Stepper.spot] = (time[Stepper.spot] || 0) + 1;
  }, 1000);

  // A middle click opens a link too, and only arrives as auxclick
  const press = (e) => {
    if (e.type === "auxclick" && e.button !== 1) return;
    for (const [at, name] of Object.entries(PRESSES)) if (e.target.closest?.(at)) return did(name);
  };
  addEventListener("click", press, true);
  addEventListener("auxclick", press, true);

  // The last moment a phone is sure to give a page is when it is hidden. Coming back and leaving again sends the new total
  const send = () => {
    const body = JSON.stringify({ ...about, time, acts });
    if (body === sent || !Object.keys(time).length) return;
    if (navigator.sendBeacon("/visit", body)) sent = body;
  };
  document.addEventListener("visibilitychange", () => document.hidden && send());
  addEventListener("pagehide", send);
}

// lucasachaval.com/?me stops counting this browser, and ?me=0 counts it again
function mine() {
  try {
    const me = new URLSearchParams(location.search).get("me");
    if (me === "0") localStorage.removeItem("me");
    else if (me !== null) localStorage.setItem("me", "1");
    return !!localStorage.getItem("me");
  } catch {
    return false;
  }
}

// Runs last and waits for an idle moment, so it never competes with the page. Only the real address counts: not a
// local build, a test or a copy of the site.
export function countVisit() {
  if (location.hostname !== "lucasachaval.com" || mine()) return;
  if (!navigator.webdriver) countReading();
  const add = () => {
    const s = document.createElement("script");
    s.type = "module";
    s.src = BEACON;
    // The address follows the reader from section to section. With `spa` on, each one would count as another page view
    s.dataset.cfBeacon = JSON.stringify({ token: TOKEN, spa: false });
    document.body.append(s);
  };
  const idle = () => (window.requestIdleCallback ? requestIdleCallback(add, { timeout: 2000 }) : setTimeout(add, 200));
  if (document.readyState === "complete") idle();
  else addEventListener("load", idle, { once: true });
}
