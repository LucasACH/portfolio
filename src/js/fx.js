import { ST, wake } from "./engine.js";
import { $, clamp, REDUCED, S, cells, lineRects } from "./shared.js";

export const Fx = (() => {
  const idle = (f) => (window.requestIdleCallback ? requestIdleCallback(f, { timeout: 400 }) : setTimeout(f, 60));
  const LIN = !!(window.CSS && CSS.supports && CSS.supports("transition-timing-function", "linear(0, 1)"));
  const curve = (f, fb) => {
    if (!LIN) return fb;
    const n = 80;
    const p = [];
    for (let i = 0; i <= n; i++) {
      const t = (i / n) ** 1.8;
      p.push(`${+f(t).toFixed(5)} ${+(t * 100).toFixed(3)}%`);
    }
    return `linear(${p.join(",")})`;
  };
  const EXPO = curve((t) => (t >= 1 ? 1 : 1 - 2 ** (-10 * t)), "cubic-bezier(.16,1,.3,1)");
  const O0 = 0.004;
  const CAN = !!Element.prototype.animate;
  const live = new WeakMap();

  function play(el, kf, dur, { delay = 0, ease = EXPO, origin } = {}) {
    if (!el || !CAN) return null;
    const a0 = live.get(el);
    if (a0) a0.cancel();
    if (origin) el.style.transformOrigin = origin;
    const a = el.animate(kf, { duration: dur * 1000, delay: delay * 1000, easing: ease, fill: "backwards" });
    live.set(el, a);
    a.onfinish = a.oncancel = () => {
      if (live.get(el) !== a) return;
      live.delete(el);
      if (origin) el.style.transformOrigin = "";
    };
    return a;
  }

  const W0 = "perspective(600px) translate3d(-14px,22px,0) rotateX(-55deg)";
  const W1 = "perspective(600px) translate3d(0,0,0) rotateX(0deg)";
  const WAVE = [
    { opacity: O0, transform: W0 },
    { opacity: 1, transform: W1 },
  ];
  const WK = 5.5;
  const WCUT = WK / 10;
  const WEASE = curve((t) => (1 - 2 ** (-WK * t)) / (1 - 2 ** -WK), "cubic-bezier(.2,.9,.35,1)");

  const unsplit = (el) => {
    const c = el._cf;
    if (!c) return;
    el._cf = null;
    c.anims && c.anims.forEach((a) => a.cancel());
    if (c.whole) {
      el.style.opacity = c.o0;
      el.style.transformOrigin = c.t0;
    } else {
      c.parts.forEach(([b, t]) => b.replaceWith(t));
    }
  };

  let gen = 0;
  const fits = new WeakMap();

  function split(el) {
    if (el._cf && !el._cf.anims && el._cf.hidden) {
      el._cf.hidden = false;
      return el._cf;
    }
    unsplit(el);
    const key = el.textContent + "|" + innerWidth + "|" + gen;
    const v = fits.get(el);
    const known = v && v[0] === key;
    if (known && !v[1]) return (el._cf = { whole: true, words: [el], parts: [], o0: el.style.opacity, t0: el.style.transformOrigin });
    const nodes = [];
    const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = tw.nextNode())) {
      if (!n.parentElement.closest(".sr") && n.nodeValue.trim()) nodes.push(n);
    }
    const h0 = known ? 0 : el.offsetHeight;
    const w0 = known ? 0 : el.scrollWidth;
    const parts = [];
    const words = [];
    nodes.forEach((t) => {
      const box = document.createElement("span");
      box.className = "fx-tx";
      let dec = null;
      for (let a = t.parentElement; a && a !== el.parentElement; a = a.parentElement) {
        if (a.tagName !== "A") continue;
        const d = getComputedStyle(a);
        if (d.textDecorationLine !== "none") {
          dec = d;
          break;
        }
      }
      t.nodeValue.split(/( +)/).forEach((seg) => {
        if (!seg) return;
        if (/^ +$/.test(seg)) {
          box.appendChild(document.createTextNode(seg));
          return;
        }
        const w = document.createElement("span");
        w.className = "fx-w";
        w.textContent = seg;
        if (dec) {
          Object.assign(w.style, {
            textDecorationLine: dec.textDecorationLine,
            textDecorationThickness: dec.textDecorationThickness,
            textUnderlineOffset: dec.textUnderlineOffset,
            textDecorationColor: dec.textDecorationColor,
          });
        }
        box.appendChild(w);
        words.push(w);
      });
      t.replaceWith(box);
      parts.push([box, t]);
    });
    const c = (el._cf = { parts, words, anims: null });
    if (!known) {
      const ok = el.offsetHeight === h0 && el.scrollWidth === w0;
      fits.set(el, [key, ok]);
      if (!ok) {
        unsplit(el);
        return split(el);
      }
    }
    return c;
  }

  function warmList(list) {
    if (REDUCED || !CAN) return;
    const q = [...list];
    const run = (d) => {
      while (q.length && (!d || d.timeRemaining() > 3)) {
        const el = q.shift();
        if (!el._cf) {
          split(el);
          unsplit(el);
        }
      }
      if (q.length) idle(run);
    };
    idle(run);
  }
  const WARM = "#spanels h3,#spanels .pp,#panels h3,#panels li>span:last-child";
  const warm = () => warmList(document.querySelectorAll(WARM));

  const hide = (els) => {
    if (REDUCED || !CAN) return;
    [...els].forEach((el) => {
      if (!el) return;
      const c = split(el);
      c.hidden = true;
      c.words.forEach((w) => (w.style.opacity = "0"));
    });
  };

  function splitFast(el) {
    // Avoid synchronous layout reflow when text changed dynamically (e.g. Mempool #pt/#pd)
    if (el.id === "pt" || el.id === "pd") {
      fits.set(el, [el.textContent + "|" + innerWidth + "|" + gen, true]);
    }
    return split(el);
  }

  function rise(els, { delay = 0, stagger = 0.07, dur = 0.6, pace = 1, len = dur + 0.55, step = 0.045, gap = 0.35 } = {}) {
    els = [...els].filter(Boolean);
    if (REDUCED || !CAN || !els.length) return;
    let at = delay;
    els.forEach((el) => {
      const c = el._cf && !el._cf.anims ? el._cf : splitFast(el);
      const n = c.words.length;
      const each = Math.min(step, 0.55 / Math.max(n, 1)) * pace;
      const d = len * pace * 1000;
      if (c.whole) el.style.transformOrigin = "50% 100%";
      c.anims = c.words.map((w, i) => {
        const a = w.animate(WAVE, { duration: d * WCUT, delay: (at + i * each) * 1000, easing: WEASE, fill: "backwards" });
        w.style.opacity = c.whole ? c.o0 : "";
        return a;
      });
      if (n && el.classList.contains("state")) {
        const caret = el.querySelector(".caret");
        if (caret) {
          caret.style.visibility = "hidden";
          c.anims[n - 1].finished.then(
            () => {
              if (el._cf === c) caret.style.visibility = "";
            },
            () => (caret.style.visibility = "")
          );
        }
      }
      if (n) {
        c.anims[n - 1].onfinish = () => {
          if (el._cf === c) idle(() => el._cf === c && unsplit(el));
        };
      }
      at += Math.min(n * each, gap * pace) + stagger * pace;
    });
  }

  function decode(el, { dur = 0.5, delay = 0, old = "" } = {}) {
    if (!el || el.childNodes.length !== 1 || el.firstChild.nodeType !== 3) return;
    const word = el.textContent === el._last ? el._word : el.textContent;
    el._word = word;
    cells(el, word, dur * 1000, delay * 1000, old);
  }

  const QUICK = { stagger: 0.03, len: 0.36, step: 0.012, gap: 0.06 };
  function panel(p, fwd) {
    if (REDUCED || !p) return;
    const pace = clamp(S.pace, 0.35, 1);
    rise([...p.querySelectorAll("h3,li>span:last-child,.pp")], { ...QUICK, delay: (fwd ? 0.09 : 0.05) * pace, pace });
  }

  const SINK = 0.06;
  const DRIFT = 0.12;
  const DIM = 0.22;
  let closing;
  let scrim = null;
  let cu = null;
  let cd = null;
  let over = null;
  let lastY = -1;
  let lastH = -1;
  let dirty = true;
  let geo = null;
  let parked = false;
  const unit = (el) => (el && el.parentNode.classList.contains("pin-spacer") ? el.parentNode : el);
  const blocks = () => ["fold", "shield", "chain", "pool", "footer"].map((id) => unit($(id))).filter(Boolean);
  const face = (el) => (el.classList.contains("pin-spacer") ? el.firstElementChild : el);
  const docTop = (el) => {
    let t = 0;
    for (let e = el; e; e = e.offsetParent) t += e.offsetTop;
    return t;
  };
  let ro = null;
  let seen = "";
  function measure() {
    const B = blocks();
    geo = { B, top: B.map(docTop), h: B.map((b) => b.offsetHeight), stat: B.map((b) => getComputedStyle(b).position === "static") };
    dirty = true;
    const k = B.map((b) => b.id || b.className).join();
    if (window.ResizeObserver && k !== seen) {
      seen = k;
      ro && ro.disconnect();
      ro = new ResizeObserver(() => measure());
      B.forEach((b) => ro.observe(b));
    }
  }
  const at = (el) => geo.B.indexOf(el);
  function release() {
    parked = false;
    if (cu) {
      cu.style.transform = cu._dt || "";
      cu.style.transformOrigin = cu._do || "";
      cu.style.willChange = "";
    }
    if (cd && cd._dz != null) {
      cd.style.zIndex = cd._dz;
      cd.style.position = cd._dp;
      cd._dz = null;
    }
    if (closing) closing.style.opacity = 0;
    cu = cd = null;
    if (scrim) {
      scrim.style.opacity = 0;
      scrim.style.willChange = "";
    }
  }
  function pose(U, D, p, vh) {
    U.style.transform = `translate3d(0,${(p * vh * (1 - DRIFT)).toFixed(2)}px,0) scale(${(1 - SINK * p).toFixed(5)})`;
    closing.style.transform = `translate3d(0,${Math.round(vh * (1 - p))}px,0)`;
    closing.style.opacity = 0.86 * clamp(Math.min(p * 8, (1 - p) * 5), 0, 1);
    scrim.style.opacity = (DIM * p).toFixed(4);
  }
  function frame() {
    const y = scrollY;
    const vh = innerHeight;
    if (!dirty && y === lastY && vh === lastH) return false;
    if (!geo) measure();
    const vhChanged = vh !== lastH;
    dirty = false;
    lastY = y;
    lastH = vh;
    const top = (el) => (over && el === over[1] ? over.top - y : geo.top[at(el)] - y);
    let U = null;
    let D = null;
    if (over) [U, D] = over;
    else {
      const { B } = geo;
      for (let i = 1; i < B.length; i++) {
        const t = geo.top[i] - y;
        if (t > 0.5 && t < vh - 0.5) {
          U = B[i - 1];
          D = B[i];
          break;
        }
      }
    }
    if (U && U.id === "fold") U = D = null;
    let p = D ? 1 - top(D) / vh : 0;
    if (D && !(p > 0 && p < 1)) U = D = null;
    if (!U) {
      if (cu && !parked) {
        parked = true;
        const q = 1 - top(cd) / vh;
        pose(cu, cd, q >= 0.5 ? 1 : 0, vh);
        const c = cu;
        idle(() => {
          if (parked && cu === c) release();
        });
      }
      return false;
    }
    if (U !== cu || D !== cd || vhChanged) {
      if (U !== cu || D !== cd) {
        release();
        cu = U;
        cd = D;
        U._dt = U.style.transform;
        U._do = U.style.transformOrigin;
        U.style.willChange = "transform";
        if (!closing) {
          closing = document.createElement("i");
          closing.className = "fx-close";
          closing.setAttribute("aria-hidden", "true");
          document.body.appendChild(closing);
        }
        closing.style.marginInline = face(D).id === "footer" ? "28px" : "0";
        if (!over) {
          const i = at(D);
          D._dz = D.style.zIndex;
          D._dp = D.style.position;
          D.style.zIndex = 2;
          if (geo.stat[i]) D.style.position = "relative";
        }
        if (!scrim) {
          scrim = document.createElement("i");
          scrim.className = "fx-dim";
          scrim.setAttribute("aria-hidden", "true");
          document.body.appendChild(scrim);
        }
        scrim.style.willChange = "opacity";
      }
      const i = at(U);
      U.style.transformOrigin = `50% ${((i >= 0 ? geo.h[i] : U.offsetHeight) - vh / 2).toFixed(1)}px`;
    }
    parked = false;
    pose(U, D, p, vh);
    return false;
  }

  if (!REDUCED) {
    ST.addEventListener("refreshInit", () => {
      release();
      dirty = true;
    });
    ST.addEventListener("refresh", () => {
      measure();
      gen++;
      warm();
    });
  }

  const cover = (u, d, dy = 0) => {
    if (REDUCED) return;
    release();
    if (!geo) measure();
    S.carry.skip = !!(u && d && dy);
    if (u && d) {
      const D = unit(d);
      const i = at(D);
      over = Object.assign([unit(u), D], { top: (i >= 0 ? geo.top[i] : docTop(D)) + dy });
    } else over = null;
    dirty = true;
    wake();
  };

  const visited = new Set();
  const HD = [null, "#shieldHd", "#chain .hd", "#pool .phd", "#footer .ftop"];
  function enter(k) {
    if (REDUCED || !HD[k]) return;
    const hd = document.querySelector(HD[k]);
    if (!hd || visited.has(k)) return;
    visited.add(k);
    const draw = (el) => play(el, [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], 0.77, { origin: "0% 50%" });
    draw(hd.querySelector(".hr,.gbar"));
    draw(hd.closest("section")?.querySelector(".progress .rail"));
    hd.querySelectorAll(".label").forEach((l) => {
      if (l.id !== "gasLabel") decode(l, { dur: 0.38 });
    });
  }

  function swap(tl, P, i, t0) {
    if (i > 0) tl.to(P[i - 1], { autoAlpha: 0, y: -30, duration: 0.16, ease: "power2.in" }, t0);
    tl.fromTo(P[i], { autoAlpha: 0, y: 36 }, { autoAlpha: 1, y: 0, duration: 0.3, ease: "power2.out", immediateRender: false }, t0 + (i ? 0.16 : 0.1));
  }

  return { lineRects, hide, rise, decode, panel, swap, cover, enter, QUICK, tick: REDUCED ? () => false : frame };
})();
window.Fx = Fx;
