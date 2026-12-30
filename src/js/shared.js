import { wake, ST } from "./engine.js";
import { HEX } from "./keccak.js";

export const $ = (id) => document.getElementById(id);
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const num = (n) => n.toLocaleString("en-US");
export const o3 = (t) => 1 - (1 - t) ** 3;
export const io = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
export const seg = (T, a, b) => clamp((T - a) / (b - a), 0, 1);
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const easeOut = (t) => 1 - (1 - t) ** 3;
export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
export const FINE = matchMedia("(pointer: fine)").matches;

export const S = {
  paused: false,
  compact: false,
  stacked: false,
  stepPx: Math.round(innerHeight * 0.5),
  pace: 1,
  velocity: 0,
  vly: scrollY,
  carry: { active: false, skip: false, phase: 0, seat: null },
};

if (!REDUCED) {
  try {
    S.paused = sessionStorage.getItem("motion") === "paused";
  } catch {}
}

export function readFrame() {
  const css = getComputedStyle(document.documentElement);
  S.compact = css.getPropertyValue("--compact") === "1";
  S.stacked = css.getPropertyValue("--stacked") === "1";
}
readFrame();
ST.addEventListener("revert", () => {
  S.stepPx = Math.round(innerHeight * 0.5);
});
export const stepLen = () => S.stepPx;

export const GREET = () => {
  const h = new Date().getHours();
  return h >= 19 || h < 5 ? "gn" : "gm";
};

// Shared IntersectionObserver watcher that wakes the ticker when a section approaches
export function watch(el) {
  const o = { on: true };
  if (window.IntersectionObserver) {
    new IntersectionObserver(
      ([e]) => {
        o.on = e.isIntersecting;
        if (o.on) wake();
      },
      { rootMargin: "480px" }
    ).observe(el);
  }
  return o;
}

// ---------- Shared Theme Colors (ONE getComputedStyle read per theme change!) ----------
export const hex = (c) => {
  c = c.trim();
  if (c[0] === "#") {
    if (c.length === 4) c = "#" + [...c.slice(1)].map((x) => x + x).join("");
    return [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  }
  const m = c.match(/[\d.]+/g);
  return m ? m.slice(0, 3).map(Number) : [0, 0, 0];
};
export const mix = (a, b, t) => [
  Math.round(a[0] + (b[0] - a[0]) * t),
  Math.round(a[1] + (b[1] - a[1]) * t),
  Math.round(a[2] + (b[2] - a[2]) * t),
];
export const rgb = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

export const theme = { col: null, css: null };
const themeSubs = [];

function refreshTheme() {
  const s = getComputedStyle(document.documentElement);
  const raw = (n) => s.getPropertyValue("--" + n).trim();
  const g = (n) => hex(raw(n));
  const L = g("left");
  const bg = g("bg");
  theme.col = {
    bg,
    ink: g("ink"),
    top: g("top"),
    L,
    R: mix(L, g("right"), 0.45),
    mute: g("mute"),
    dim: g("dim"),
    dark: bg[0] < 80,
  };
  theme.css = {
    ink: raw("ink"),
    bg: raw("bg"),
    top: raw("top"),
    left: raw("left"),
    right: raw("right"),
    mute: raw("mute"),
    dim: raw("dim"),
    live: raw("live"),
    sans: raw("sans"),
    dark: s.colorScheme === "dark",
  };
  for (const fn of themeSubs) fn(theme);
  wake();
}
refreshTheme();
new MutationObserver(refreshTheme).observe(document.documentElement, {
  attributes: true,
  attributeFilter: ["data-theme"],
});
matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", refreshTheme);
export const onThemeChange = (fn) => {
  themeSubs.push(fn);
  return theme;
};

// ---------- Canvas quad helper ----------
export const quad = (ctx, a, b, c, d) => {
  ctx.moveTo(a[0], a[1]);
  ctx.lineTo(b[0], b[1]);
  ctx.lineTo(c[0], c[1]);
  ctx.lineTo(d[0], d[1]);
  ctx.closePath();
};

// ---------- Text decode / scramble ----------
export function cells(el, word, dur, delay = 0, old = "") {
  const id = (el._s = Symbol());
  const t0 = performance.now() + delay;
  const positions = [];
  for (const match of word.matchAll(/0x[\da-f]+(?:…[\da-f]+)?|[a-z]+|\d+/gi)) {
    const part = match[0];
    const isHex = part.startsWith("0x");
    const pool = isHex ? HEX : /^\d/.test(part) ? "0123456789" : part;
    for (let j = isHex ? 2 : 0; j < part.length; j++) {
      const i = match.index + j;
      if (part[j] !== "…" && part[j] !== old[i]) positions.push({ i, pool });
    }
  }
  let last = el.textContent;
  let beat = -1;
  function write(t) {
    if (el._s !== id || el.textContent !== last) return;
    const u = clamp((t - t0) / dur, 0, 1);
    const n = Math.floor(positions.length * u);
    if (u === 1 || !positions.length || REDUCED || S.paused || document.hidden) {
      el.textContent = word;
      return;
    }
    if (t >= t0 && n !== beat) {
      const text = word.split("");
      beat = n;
      for (const { i, pool } of positions.slice(n, n + 2)) {
        text[i] = pool[(Math.random() * pool.length) | 0];
      }
      el._last = last = el.textContent = text.join("");
    }
    requestAnimationFrame(write);
  }
  write(performance.now());
}

export const scramble = (el, final, dur = 700) => cells(el, final, dur, 0, el.textContent);

export const lineRects = (els) => {
  const out = [];
  els.forEach((el) => {
    const ls_ = [];
    const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = tw.nextNode())) {
      if (n.parentElement.closest(".sr") || !n.textContent.trim()) continue;
      const r = document.createRange();
      r.selectNodeContents(n);
      for (const q of r.getClientRects()) {
        if (q.width < 3 || q.height < 3) continue;
        const m = ls_.find((x) => Math.abs(x.top - q.top) < q.height * 0.5);
        if (m) {
          m.left = Math.min(m.left, q.left);
          m.right = Math.max(m.right, q.right);
          m.bottom = Math.max(m.bottom, q.bottom);
        } else {
          ls_.push({ left: q.left, right: q.right, top: q.top, bottom: q.bottom });
        }
      }
    }
    ls_.sort((a, b) => a.top - b.top).forEach((q, i, a) => {
      if (i && q.top < a[i - 1].bottom) q.top = a[i - 1].bottom;
    });
    out.push(...ls_);
  });
  return out;
};

// ---------- Console geth logger ----------
export function glog(lvl, msg, kv = {}) {
  const d = new Date();
  const p = (v, l = 2) => String(v).padStart(l, "0");
  const t = `${p(d.getMonth() + 1)}-${p(d.getDate())}|${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}.${p(d.getMilliseconds(), 3)}`;
  const out = lvl === "WARN" ? console.warn : lvl === "ERROR" ? console.error : console.log;
  out(
    `%c${lvl.padEnd(5)}[${t}]%c ${msg.padEnd(36)} ${Object.entries(kv)
      .map(([k, v]) => `${k}=${v}`)
      .join(" ")}`,
    "color:#8C8C88",
    ""
  );
}
export const gsay = (s) => console.log(`%c${s}`, "font-style:italic");

// ---------- CSS 3D cuboid builder ----------
export function cuboid(w, h, d, { front = "", side = "", top = "", cls = "brick", fs = 11 } = {}) {
  const el = document.createElement("div");
  el.className = cls;
  const F = (c, W, Hh, tr, txt = "") =>
    `<i class="${c}" style="width:${W}px;height:${Hh}px;margin:${-Hh / 2}px 0 0 ${-W / 2}px;font-size:${fs}px;transform:${tr}">${txt ? `<span class="lb">${txt}</span>` : ""}</i>`;
  el.innerHTML =
    F("t", w, d, `rotateX(90deg) translateZ(${h / 2}px)`, top) +
    F("t", w, d, `rotateX(-90deg) translateZ(${h / 2}px)`) +
    F("s", w, h, `translateZ(${d / 2}px)`, front) +
    F("s", w, h, `rotateY(180deg) translateZ(${d / 2}px)`, front) +
    F("e", d, h, `rotateY(90deg) translateZ(${w / 2}px)`, side) +
    F("e", d, h, `rotateY(-90deg) translateZ(${w / 2}px)`, side);
  return el;
}

// ---------- Canvas drawing press helper ----------
export function drawingPress(el, hit, activate, focus = () => {}) {
  let press = null;
  const cancel = () => {
    press = null;
    focus(null);
    el.style.cursor = "";
  };
  const moved = (e) => press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 9;
  el.addEventListener("pointermove", (e) => {
    if (moved(e)) {
      cancel();
      return;
    }
    if (e.pointerType === "touch") return;
    const k = hit(e);
    focus(k);
    el.style.cursor = k == null ? "" : "pointer";
  });
  el.addEventListener("pointerdown", (e) => {
    if (!e.isPrimary || e.button !== 0) {
      cancel();
      return;
    }
    const k = hit(e);
    if (k == null) return;
    press = { k, x: e.clientX, y: e.clientY, id: e.pointerId };
    focus(k);
  });
  el.addEventListener("pointerup", (e) => {
    const a = press;
    if (!a) return;
    const ok = e.pointerId === a.id && !moved(e) && hit(e) === a.k;
    cancel();
    if (ok) activate(a.k);
  });
  for (const event of ["pointercancel", "pointerleave", "lostpointercapture"]) el.addEventListener(event, cancel);
  addEventListener("blur", cancel);
}
