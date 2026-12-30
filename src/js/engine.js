// Bespoke zero-idle-CPU motion, timeline, native sticky-pin, and smooth-scroll engine.
// Replaces GSAP + ScrollTrigger + Lenis with ~2.5 KB brotli and 0% idle CPU.

const powEase = (p, m) =>
  m === "in"
    ? (t) => t ** p
    : m === "out"
      ? (t) => 1 - (1 - t) ** p
      : (t) => (t < 0.5 ? 2 ** (p - 1) * t ** p : 1 - (-2 * t + 2) ** p / 2);

const getEase = (e) => {
  if (typeof e === "function") return e;
  if (e === "none") return (t) => t;
  if (e === "sine.inOut") return (t) => -(Math.cos(Math.PI * t) - 1) / 2;
  const m = /^power([1-3])\.(in|out|inOut)$/.exec(e || "");
  return m ? powEase(+m[1] + 1, m[2]) : powEase(2, "out");
};
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// ---------- Demand-driven rAF Ticker (0% CPU when idle or tab hidden) ----------
const activeTweens = new Set();
const delayed = new Set();
const listeners = []; // { fn, once, active }
let scrollJob = null;
let rafId = 0;
let ticking = false;
let lastNow = 0;
let elapsedSec = 0;

export function wake() {
  if (rafId || ticking || document.hidden) return;
  rafId = requestAnimationFrame(tick);
}

function tick(now) {
  rafId = 0;
  if (document.hidden) {
    lastNow = 0;
    return;
  }
  ticking = true;
  const dtMs = lastNow ? Math.min(now - lastNow, 50) : 16.667;
  lastNow = now;
  const dt = dtMs / 1000;
  elapsedSec += dt;

  // 1. Smooth scroll job runs first so scrollY is fresh for ScrollTracker and Fx.tick
  if (scrollJob) {
    const j = scrollJob;
    j.t += dt;
    const u = j.dur <= 0 ? 1 : clamp(j.t / j.dur, 0, 1);
    const y = j.y0 + (j.y1 - j.y0) * j.ease(u);
    window.scrollTo(0, y);
    ST.update();
    if (u >= 1) {
      scrollJob = null;
      j.onComplete?.();
    }
  }

  // 2. Delayed calls
  if (delayed.size) {
    for (const d of [...delayed]) {
      if (!delayed.has(d)) continue;
      d.left -= dt;
      if (d.left <= 0) {
        delayed.delete(d);
        d.fn();
      }
    }
  }

  // 3. Active tweens & playing timelines
  if (activeTweens.size) {
    for (const tw of [...activeTweens]) {
      if (!activeTweens.has(tw)) continue;
      tw._step(dt);
    }
  }

  // 4. Ticker listeners: return true to stay awake, falsy to allow sleep
  let wantMore = false;
  for (let i = 0; i < listeners.length; i++) {
    const l = listeners[i];
    if (!l) continue;
    if (l.once) {
      listeners.splice(i--, 1);
      l.fn(elapsedSec, dtMs);
      continue;
    }
    if (l.fn(elapsedSec, dtMs) === true) wantMore = true;
  }

  ticking = false;
  if (scrollJob || activeTweens.size || delayed.size || wantMore) {
    rafId = requestAnimationFrame(tick);
  } else {
    lastNow = 0;
  }
}

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    lastNow = 0;
  } else {
    wake();
  }
});

export const ticker = {
  add(fn, once = false) {
    listeners.push({ fn, once });
    wake();
    return fn;
  },
  remove(fn) {
    const i = listeners.findIndex((l) => l.fn === fn);
    if (i >= 0) listeners.splice(i, 1);
  },
  wake,
};

// ---------- Element transform & property cache (zero layout reads during animation) ----------
const tfState = new WeakMap();
const TF_PROPS = new Set(["x", "y", "z", "yPercent", "scale", "scaleX", "scaleY", "rotationY"]);
const RESERVED = new Set([
  "duration",
  "delay",
  "ease",
  "stagger",
  "onUpdate",
  "onComplete",
  "clearProps",
  "immediateRender",
  "overwrite",
  "svgOrigin",
  "scrollTrigger",
]);

function getTf(el) {
  let s = tfState.get(el);
  if (!s) {
    s = { x: 0, y: 0, z: 0, yPercent: 0, scale: 1, scaleX: 1, scaleY: 1, rotationY: 0, svgOrigin: null };
    tfState.set(el, s);
  }
  return s;
}

function flushTf(el, s) {
  if (s.svgOrigin) {
    const [ox, oy] = s.svgOrigin;
    const sc = s.scale;
    el.setAttribute("transform", `translate(${ox} ${oy}) scale(${sc}) translate(${-ox} ${-oy})`);
    return;
  }
  const parts = [];
  if (s.x || s.y || s.z) parts.push(`translate3d(${s.x}px,${s.y}px,${s.z}px)`);
  if (s.yPercent) parts.push(`translateY(${s.yPercent}%)`);
  if (s.rotationY) parts.push(`rotateY(${s.rotationY}deg)`);
  const sx = s.scale * s.scaleX;
  const sy = s.scale * s.scaleY;
  if (sx !== 1 || sy !== 1) parts.push(sx === sy ? `scale(${sx})` : `scale(${sx},${sy})`);
  el.style.transform = parts.length ? parts.join(" ") : "none";
}

function isEl(t) {
  return t && typeof t === "object" && t.nodeType === 1;
}

function resolveTargets(target) {
  if (!target) return [];
  if (typeof target === "string") return [...document.querySelectorAll(target)];
  if (Array.isArray(target)) return target.flatMap(resolveTargets);
  if (target instanceof NodeList || target instanceof HTMLCollection) return [...target];
  return [target];
}

function readProp(t, k) {
  if (!isEl(t)) return Number(t[k]) || 0;
  if (TF_PROPS.has(k)) return getTf(t)[k];
  if (k === "autoAlpha" || k === "opacity") {
    const v = t.style.opacity;
    if (v !== "") return parseFloat(v);
    if (k === "autoAlpha" && t.style.visibility === "hidden") return 0;
    return 1;
  }
  if (k.startsWith("--")) {
    const v = t.style.getPropertyValue(k);
    return v !== "" ? parseFloat(v) : 0;
  }
  if (k === "strokeOpacity") return parseFloat(t.style.strokeOpacity || 0);
  if (k === "width" || k === "height") return parseFloat(t.style[k]) || 0;
  return 0;
}

function writeProp(t, k, v, dirtyTf) {
  if (!isEl(t)) {
    t[k] = v;
    return;
  }
  if (TF_PROPS.has(k)) {
    getTf(t)[k] = v;
    dirtyTf.add(t);
    return;
  }
  if (k === "autoAlpha") {
    t.style.opacity = String(v);
    t.style.visibility = v > 0.0001 ? "visible" : "hidden";
    return;
  }
  if (k === "opacity") {
    t.style.opacity = String(v);
    return;
  }
  if (k.startsWith("--")) {
    t.style.setProperty(k, String(v));
    return;
  }
  if (k === "strokeOpacity") {
    t.style.strokeOpacity = String(v);
    return;
  }
  if (k === "width" || k === "height") {
    t.style[k] = typeof v === "number" ? v + "px" : v;
  }
}

function clearElProps(t, spec) {
  if (!isEl(t)) return;
  if (spec === "all") {
    t.removeAttribute("style");
    tfState.delete(t);
    return;
  }
  for (const raw of spec.split(",")) {
    const p = raw.trim();
    if (p === "transform") {
      t.style.transform = "";
      tfState.delete(t);
    } else if (p === "opacity") {
      t.style.opacity = "";
    } else if (p) {
      t.style[p] = "";
    }
  }
}

function parseEndVal(raw, startVal, idx, target) {
  const v = typeof raw === "function" ? raw(idx, target) : raw;
  if (typeof v === "string") {
    if (v.startsWith("+=")) return startVal + parseFloat(v.slice(2));
    if (v.startsWith("-=")) return startVal - parseFloat(v.slice(2));
    return parseFloat(v);
  }
  return Number(v);
}

// ---------- Core Tween ----------
class Tween {
  constructor(targets, fromVars, toVars, opts = {}) {
    this._targets = resolveTargets(targets);
    this._fromVars = fromVars;
    this._toVars = toVars;
    this._dur = toVars.duration ?? 0.5;
    this._delay = toVars.delay ?? 0;
    this._ease = getEase(toVars.ease);
    this._stagger = toVars.stagger ?? 0;
    this._onUpdate = toVars.onUpdate || null;
    this._onComplete = toVars.onComplete || null;
    this._clearProps = toVars.clearProps || null;
    this._svgOrigin = toVars.svgOrigin ? toVars.svgOrigin.split(/\s+/).map(Number) : null;
    this._time = 0;
    this._inited = false;
    this._done = false;
    this._paused = !!opts.paused;
    this._records = null;

    const keys = new Set();
    for (const k of Object.keys(toVars)) if (!RESERVED.has(k)) keys.add(k);
    if (fromVars) for (const k of Object.keys(fromVars)) if (!RESERVED.has(k)) keys.add(k);
    this._keys = [...keys];

    const n = this._targets.length;
    const stagSpan = n > 1 ? Math.abs(this._stagger) * (n - 1) : 0;
    this._totalDur = this._dur + stagSpan;

    if (toVars.overwrite) killTweensOf(this._targets);

    if (fromVars && toVars.immediateRender !== false && !opts.inTimeline) {
      this._init();
      this._render(0);
    }
    if (!this._paused && !opts.inTimeline) {
      activeTweens.add(this);
      wake();
    }
  }

  targets() {
    return this._targets;
  }

  _init() {
    if (this._inited) return;
    this._inited = true;
    const n = this._targets.length;
    this._records = this._targets.map((t, idx) => {
      if (this._svgOrigin && isEl(t)) getTf(t).svgOrigin = this._svgOrigin;
      const offset = this._stagger >= 0 ? idx * this._stagger : (n - 1 - idx) * -this._stagger;
      const props = [];
      for (const k of this._keys) {
        const cur = readProp(t, k);
        const hasFrom = this._fromVars && k in this._fromVars;
        const hasTo = k in this._toVars;
        const a = hasFrom ? parseEndVal(this._fromVars[k], cur, idx, t) : cur;
        const b = hasTo ? parseEndVal(this._toVars[k], a, idx, t) : cur;
        props.push([k, a, b]);
      }
      return { t, offset, props };
    });
  }

  _render(localTime) {
    if (!this._inited) this._init();
    const dirtyTf = new Set();
    for (const rec of this._records) {
      const lt = localTime - rec.offset;
      const u = this._dur <= 0 ? (lt >= 0 ? 1 : 0) : clamp(lt / this._dur, 0, 1);
      const e = this._ease(u);
      for (const [k, a, b] of rec.props) {
        writeProp(rec.t, k, a + (b - a) * e, dirtyTf);
      }
    }
    for (const el of dirtyTf) flushTf(el, getTf(el));
    if (this._onUpdate) this._onUpdate.call(this);
  }

  _step(dt) {
    if (this._paused || this._done) return;
    this._time += dt;
    const lt = this._time - this._delay;
    if (lt < 0) return;
    this._render(lt);
    if (lt >= this._totalDur) {
      this._done = true;
      activeTweens.delete(this);
      if (this._clearProps) {
        for (const t of this._targets) clearElProps(t, this._clearProps);
      }
      this._onComplete?.();
    }
  }

  play() {
    this._paused = false;
    if (this._done) return this;
    activeTweens.add(this);
    wake();
    return this;
  }

  pause() {
    this._paused = true;
    activeTweens.delete(this);
    return this;
  }

  progress(p) {
    if (p == null) return this._totalDur ? clamp((this._time - this._delay) / this._totalDur, 0, 1) : 1;
    this._time = this._delay + p * this._totalDur;
    this._render(p * this._totalDur);
    if (p >= 1 && !this._done) {
      this._done = true;
      activeTweens.delete(this);
      if (this._clearProps) {
        for (const t of this._targets) clearElProps(t, this._clearProps);
      }
      this._onComplete?.();
    }
    return this;
  }

  isActive() {
    return activeTweens.has(this) && !this._done;
  }

  kill() {
    this._done = true;
    activeTweens.delete(this);
    return this;
  }
}

// ---------- Core Timeline ----------
class Timeline {
  constructor(opts = {}) {
    this._items = []; // { start, end, tw?, fn?, type }
    this._time = 0;
    this._dur = 0;
    this._lastStart = 0;
    this._paused = !!opts.paused;
    this._onUpdate = opts.onUpdate || null;
    this._onComplete = opts.onComplete || null;
    this._done = false;
    if (!this._paused) {
      activeTweens.add(this);
      wake();
    }
  }

  _pos(p) {
    if (p == null) return this._dur;
    if (p === "<") return this._lastStart;
    return Number(p);
  }

  _addTw(targets, fromVars, toVars, pos) {
    const start = this._pos(pos);
    const tw = new Tween(targets, fromVars, toVars, { inTimeline: true, paused: true });
    const end = start + tw._totalDur;
    this._items.push({ type: "tw", start, end, tw, started: false });
    this._lastStart = start;
    if (end > this._dur) this._dur = end;
    return this;
  }

  to(targets, vars, pos) {
    return this._addTw(targets, null, vars, pos);
  }

  fromTo(targets, fromVars, toVars, pos) {
    return this._addTw(targets, fromVars, toVars, pos);
  }

  set(targets, vars, pos) {
    const start = this._pos(pos);
    const copy = { ...vars, duration: 0 };
    if (vars.immediateRender !== false && start === 0) {
      setProps(targets, copy);
    }
    const tw = new Tween(targets, null, copy, { inTimeline: true, paused: true });
    this._items.push({ type: "set", start, end: start, tw, ran: false });
    this._lastStart = start;
    if (start > this._dur) this._dur = start;
    return this;
  }

  call(fn, args, pos) {
    const start = this._pos(pos);
    this._items.push({ type: "call", start, end: start, fn: () => fn(...(args || [])), ran: false });
    this._lastStart = start;
    if (start > this._dur) this._dur = start;
    return this;
  }

  add(fn, pos) {
    return typeof fn === "function" ? this.call(fn, null, pos) : this;
  }

  duration() {
    return this._dur;
  }

  eventCallback(name, fn) {
    if (name === "onUpdate") this._onUpdate = fn;
    if (name === "onComplete") this._onComplete = fn;
    return this;
  }

  time(t, suppressEvents = false) {
    if (t == null) return this._time;
    const prev = this._time;
    const next = clamp(t, 0, this._dur);
    this._time = next;
    const fwd = next >= prev;

    // Pass 1: rewind items that are now ahead of `next` in reverse order
    for (let i = this._items.length - 1; i >= 0; i--) {
      const item = this._items[i];
      if (next >= item.start) continue;
      if (item.type === "set") {
        item.ran = false;
      } else if (item.type === "call") {
        item.ran = false;
      } else if (item.started) {
        if (!item.tw._inited) item.tw._init();
        item.tw._render(0);
        item.started = false;
      }
    }

    // Pass 2: apply items at or before `next` in chronological order
    for (let i = 0; i < this._items.length; i++) {
      const item = this._items[i];
      if (next < item.start) continue;
      if (item.type === "call") {
        if (!suppressEvents && fwd && !item.ran) {
          item.ran = true;
          item.fn();
        }
      } else if (item.type === "set") {
        if (!item.ran) {
          item.ran = true;
          item.tw._render(0);
        }
      } else {
        const tw = item.tw;
        if (!tw._inited) tw._init();
        tw._render(next - item.start);
        item.started = true;
      }
    }

    if (!suppressEvents && this._onUpdate) this._onUpdate();
    return this;
  }

  progress(p) {
    if (p == null) return this._dur ? this._time / this._dur : 1;
    this.time(p * this._dur, false);
    if (p >= 1 && !this._done) {
      this._done = true;
      activeTweens.delete(this);
      this._onComplete?.();
    }
    return this;
  }

  _step(dt) {
    if (this._paused || this._done) return;
    const next = this._time + dt;
    this.time(next, false);
    if (next >= this._dur) {
      this._done = true;
      activeTweens.delete(this);
      this._onComplete?.();
    }
  }

  play() {
    this._paused = false;
    this._done = false;
    activeTweens.add(this);
    wake();
    return this;
  }

  pause() {
    this._paused = true;
    activeTweens.delete(this);
    return this;
  }

  isActive() {
    return activeTweens.has(this) && !this._done;
  }

  kill() {
    this._done = true;
    activeTweens.delete(this);
    return this;
  }
}

function setProps(targets, vars) {
  const list = resolveTargets(targets);
  const dirtyTf = new Set();
  for (let i = 0; i < list.length; i++) {
    const t = list[i];
    if (vars.clearProps) {
      clearElProps(t, vars.clearProps);
      continue;
    }
    for (const k of Object.keys(vars)) {
      if (RESERVED.has(k)) continue;
      const raw = vars[k];
      const needCur = typeof raw === "function" || (typeof raw === "string" && (raw.startsWith("+=") || raw.startsWith("-=")));
      const cur = needCur ? readProp(t, k) : 0;
      writeProp(t, k, parseEndVal(raw, cur, i, t), dirtyTf);
    }
  }
  for (const el of dirtyTf) flushTf(el, getTf(el));
}

export function killTweensOf(target) {
  const set = new Set(resolveTargets(target));
  for (const tw of [...activeTweens]) {
    if (tw._targets && tw._targets.some((t) => set.has(t))) tw.kill();
  }
}

export function delayedCall(sec, fn) {
  const d = { left: sec, fn, kill: () => delayed.delete(d) };
  if (sec <= 0) {
    fn();
    return d;
  }
  delayed.add(d);
  wake();
  return d;
}

// Helper for tweening a Timeline's .time() property cleanly
function wrapTimeTarget(target, vars) {
  if (target instanceof Timeline && "time" in vars) {
    const proxy = { t: target.time() };
    const origUpdate = vars.onUpdate;
    return {
      target: proxy,
      vars: {
        ...vars,
        t: vars.time,
        time: undefined,
        onUpdate() {
          target.time(proxy.t);
          origUpdate?.();
        },
      },
      owner: target,
    };
  }
  return null;
}

const timelineTweens = new WeakMap();

export const anim = {
  ticker,
  set: setProps,
  to(target, vars) {
    if (vars.scrollTrigger) return bindScrollTween(target, null, vars);
    const wrapped = wrapTimeTarget(target, vars);
    if (wrapped) {
      const prev = timelineTweens.get(target);
      prev?.kill();
      const tw = new Tween(wrapped.target, null, wrapped.vars);
      timelineTweens.set(target, tw);
      return tw;
    }
    return new Tween(target, null, vars);
  },
  from(target, vars) {
    if (vars.scrollTrigger) return bindScrollTween(target, vars, vars);
    const toVars = { duration: vars.duration, delay: vars.delay, ease: vars.ease, stagger: vars.stagger, clearProps: vars.clearProps, onComplete: vars.onComplete };
    for (const k of Object.keys(vars)) {
      if (!RESERVED.has(k)) toVars[k] = k === "opacity" || k === "autoAlpha" || k === "scale" || k === "scaleX" || k === "scaleY" ? 1 : 0;
    }
    return new Tween(target, vars, toVars);
  },
  fromTo(target, fromVars, toVars) {
    return new Tween(target, fromVars, toVars);
  },
  timeline(opts) {
    return new Timeline(opts);
  },
  delayedCall,
  killTweensOf(target) {
    if (target instanceof Timeline) {
      timelineTweens.get(target)?.kill();
      return;
    }
    killTweensOf(target);
  },
};

function bindScrollTween(target, fromVars, vars) {
  const stCfg = vars.scrollTrigger;
  const cleanVars = { ...vars };
  delete cleanVars.scrollTrigger;
  if (stCfg.scrub) {
    const tw = new Tween(target, fromVars, cleanVars, { paused: true });
    tw._init();
    ST.create({
      trigger: stCfg.trigger,
      start: stCfg.start,
      end: stCfg.end,
      onUpdate: (s) => tw._render(s.progress * tw._totalDur),
      onRefresh: (s) => tw._render(s.progress * tw._totalDur),
    });
    return tw;
  }
  // One-shot reveal when scrolled past start (used by footer gm & cta)
  const toVars = {
    duration: cleanVars.duration,
    delay: cleanVars.delay,
    ease: cleanVars.ease,
    stagger: cleanVars.stagger,
    clearProps: cleanVars.clearProps,
    onComplete: cleanVars.onComplete,
  };
  if (fromVars) {
    for (const k of Object.keys(fromVars)) {
      if (!RESERVED.has(k)) toVars[k] = k === "opacity" || k === "autoAlpha" || k === "scale" ? 1 : 0;
    }
  }
  const tw = new Tween(target, fromVars, toVars, { paused: true });
  if (fromVars) {
    tw._init();
    tw._render(0);
  }
  let played = false;
  ST.create({
    trigger: stCfg.trigger,
    start: stCfg.start,
    end: stCfg.end || "bottom top",
    onUpdate: (s) => {
      if (!played && s.progress > 0) {
        played = true;
        tw.play();
      }
    },
  });
  return tw;
}

// ---------- Native Sticky ScrollTracker (replaces ScrollTrigger) ----------
const triggers = [];
const stEvents = { refreshInit: [], revert: [], refresh: [], scrollEnd: [] };
const docTop = (el) => {
  let t = 0;
  for (let e = el; e; e = e.offsetParent) t += e.offsetTop;
  return t;
};

function parsePos(spec, elTop, elH, vh, maxS) {
  if (typeof spec === "number") return spec;
  if (spec === "max") return maxS;
  const [ePart, vPart = "top"] = String(spec).split(/\s+/);
  const elY = ePart === "top" ? elTop : ePart === "bottom" ? elTop + elH : elTop + (parseFloat(ePart) / 100) * elH;
  const vpOff = vPart === "top" ? 0 : vPart === "bottom" ? vh : (parseFloat(vPart) / 100) * vh;
  return elY - vpOff;
}

export const ST = {
  maxScroll() {
    return Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  },
  addEventListener(name, fn) {
    if (stEvents[name]) stEvents[name].push(fn);
  },
  create(cfg) {
    const el = typeof cfg.trigger === "string" ? document.querySelector(cfg.trigger) : cfg.trigger || null;
    const spacer = cfg.pin && el && el.parentElement?.classList.contains("pin-spacer") ? el.parentElement : el;
    const t = {
      trigger: el,
      pin: cfg.pin ? el : null,
      spacer,
      cfg,
      start: 0,
      end: 0,
      progress: 0,
      scroll: () => window.scrollY,
      _lastP: -1,
    };
    triggers.push(t);
    return t;
  },
  refresh() {
    for (const fn of stEvents.refreshInit) fn();
    for (const fn of stEvents.revert) fn();
    const vh = window.innerHeight;
    // Size every native sticky pin-spacer first
    for (const t of triggers) {
      if (t.cfg.pin && t.spacer) {
        const rawEnd = typeof t.cfg.end === "function" ? t.cfg.end() : t.cfg.end;
        const delta = typeof rawEnd === "string" && rawEnd.startsWith("+=") ? parseFloat(rawEnd.slice(2)) : 0;
        t.spacer.style.height = Math.round(vh + delta) + "px";
      }
    }
    const maxS = ST.maxScroll();
    const y = window.scrollY;
    for (const t of triggers) {
      const box = t.spacer || t.trigger;
      const top = box ? docTop(box) : 0;
      const h = box ? box.offsetHeight : 0;
      t.start = parsePos(t.cfg.start ?? 0, top, h, vh, maxS);
      const rawEnd = typeof t.cfg.end === "function" ? t.cfg.end() : t.cfg.end;
      if (typeof rawEnd === "string" && rawEnd.startsWith("+=")) {
        t.end = t.start + parseFloat(rawEnd.slice(2));
      } else {
        t.end = parsePos(rawEnd ?? "max", top, h, vh, maxS);
      }
      t.progress = t.end > t.start ? clamp((y - t.start) / (t.end - t.start), 0, 1) : y >= t.start ? 1 : 0;
      t._lastP = t.progress;
      t.cfg.onRefresh?.(t);
    }
    for (const fn of stEvents.refresh) fn();
    ST.update(true);
  },
  update(force = false) {
    const y = window.scrollY;
    for (const t of triggers) {
      const p = t.end > t.start ? clamp((y - t.start) / (t.end - t.start), 0, 1) : y >= t.start ? 1 : 0;
      t.progress = p;
      if (force || p !== t._lastP) {
        t._lastP = p;
        t.cfg.onUpdate?.(t);
      }
    }
  },
};

let scrollEndT = 0;
let resizeT = 0;
window.addEventListener(
  "scroll",
  () => {
    ST.update();
    wake();
    clearTimeout(scrollEndT);
    scrollEndT = setTimeout(() => {
      for (const fn of stEvents.scrollEnd) fn();
    }, 160);
  },
  { passive: true }
);
window.addEventListener("resize", () => {
  clearTimeout(resizeT);
  resizeT = setTimeout(() => ST.refresh(), 80);
});

// ---------- Bespoke Smooth Scroller (replaces Lenis) ----------
export const scroller = {
  get scroll() {
    return window.scrollY;
  },
  resize() {},
  stop() {
    scrollJob = null;
  },
  scrollTo(y, o = {}) {
    scrollJob = null;
    const target = clamp(y, 0, ST.maxScroll());
    if (o.immediate || !o.duration) {
      window.scrollTo(0, target);
      ST.update(true);
      wake();
      o.onComplete?.();
      return;
    }
    scrollJob = {
      y0: window.scrollY,
      y1: target,
      t: 0,
      dur: o.duration,
      ease: getEase(o.easing || "power3.out"),
      onComplete: o.onComplete,
    };
    wake();
  },
};
