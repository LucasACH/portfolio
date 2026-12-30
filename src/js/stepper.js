import { anim, ST, scroller, wake } from "./engine.js";
import { $, clamp, easeOut, easeInOut, REDUCED, FINE, S, stepLen } from "./shared.js";
import { Fx } from "./fx.js";
import { setupRail } from "./rail.js";

window.lenis = scroller;
anim.ticker.add(Fx.tick);
anim.ticker.add(() => {
  const y = scrollY;
  S.velocity += (y - S.vly - S.velocity) * 0.25;
  S.vly = y;
  if (Math.abs(S.velocity) < 0.01) {
    S.velocity = 0;
    return false;
  }
  return true;
});

export function stepped({ trigger, tl, times, onState, onProgress }) {
  const n = times.length;
  let cur = -2;
  let held = false;
  const prog = (s) => {
    if (!held && onProgress) onProgress(s.progress);
  };
  const st = ST.create({
    trigger,
    start: "top top",
    end: () => "+=" + stepLen() * (n - 1),
    pin: true,
    onUpdate: prog,
    onRefresh: prog,
  });
  const go = (i, instant) => {
    if (i === cur) return;
    const prev = cur;
    cur = i;
    const t = i < 0 ? 0 : times[i];
    const d = Math.abs(t - tl.time());
    const fwd = t > tl.time();
    anim.killTweensOf(tl);
    const direct = i >= 0 && prev >= 0 && Math.abs(i - prev) > 1;
    if (instant || REDUCED || direct || d < 0.01) tl.time(t);
    else {
      anim.to(tl, { time: t, duration: (fwd ? Math.min(d, 1.6) : Math.min(d * 0.6, 0.9)) * Math.max(S.pace, 0.3), ease: "none" });
    }
    onState(i, prev, !!instant || REDUCED);
  };
  const at = (y, instant) => go(y < st.start - innerHeight * 0.55 ? -1 : clamp(Math.round((y - st.start) / stepLen()), 0, n - 1), instant);
  const settle = () =>
    st.trigger.querySelectorAll(".ticks button").forEach((b, j) => {
      b.classList.toggle("on", j <= cur);
      if (j === cur) b.setAttribute("aria-current", "step");
      else b.removeAttribute("aria-current");
    });
  return {
    st,
    go,
    at,
    settle,
    // What a step says, for the map at the edge
    about: (k) => {
      const p = st.trigger.querySelectorAll(".panel")[k];
      return [p.querySelector("h3").textContent, p.querySelector("p")?.textContent ?? [...p.querySelectorAll("li > :last-child")].map((x) => x.textContent).join(". ")];
    },
    get ambient() {
      if (held || cur < 0 || REDUCED || S.paused || document.hidden) return false;
      const y = st.scroll();
      return y >= st.start - 0.5 && y <= st.end + 0.5;
    },
    hold: (h, y) => {
      held = false;
      y == null ? h || prog(st) : onProgress && onProgress(clamp((y - st.start) / (st.end - st.start || 1), 0, 1));
      held = h;
    },
    stops: () => times.map((_, k) => Math.round(st.start + k * stepLen())),
  };
}

// The sections in page order, as their links name them, and the names older links used
const NAMES = ["top", "shield", "career", "interests", "contact"];
const OLD = ["top", "shield", "chain", "pool", "footer"];
const TITLES = ["Home", "Shield", "Career", "Interests", "Contact"];
const named = (h) => Math.max(NAMES.indexOf(h), OLD.indexOf(h));

const HERO = () => [[...document.querySelector("h1.state").childNodes].filter((n) => !n.matches?.(".sr")).map((n) => n.textContent).join(""), document.querySelector(".lede").textContent];
const CONTACT = () => [document.querySelector("#footer .gm").textContent, [...document.querySelectorAll("#footer .flinks a")].map((a) => (a.querySelector(".brief") || a).textContent).join(", ")];

export const Stepper = (() => {
  const links = [...document.querySelectorAll("#nav a[data-to]")];
  let stops = [0];
  let keys = ["top"];
  let marks = [0];
  let sections = [];
  let busy = false;
  let locked = true;
  let gate = 0;
  let goal = 0;
  let aimCall = null;
  let doneCall = null;
  let at = 0;
  let resizing = false;
  let held = false;
  let hold = () => {};
  const now = () => performance.now();
  const compute = () => {
    const max = ST.maxScroll();
    const vh = innerHeight;
    const s = [[0, "top"]];
    const first = sections[0].st.start;
    if (first - vh > 8) s.push([first - vh, "fold"]);
    sections.forEach((x, i) => x.stops().forEach((v, k) => s.push([v, i + ":" + k])));
    s.push([Math.min(max, $("footer").offsetTop), "foot"], [max, "end"]);
    const kept = s
      .map(([v, k]) => [Math.round(v), k])
      .sort((a, b) => a[0] - b[0])
      .filter((v, i, a) => !i || v[0] - a[i - 1][0] > 6);
    stops = kept.map((v) => v[0]);
    keys = kept.map((v) => v[1]);
    marks = [0, ...sections.map((x) => Math.round(x.st.start)), stops[stops.length - 1]];
    rail.set(keys);
  };
  let kOn = -1;
  let lit = -1;
  let lift = 0;
  let pending = [];
  let abortJump = null;
  const nearest = (y) => stops.reduce((a, s, i) => (Math.abs(s - y) < Math.abs(stops[a] - y) ? i : a), 0);
  const sectionAt = (y) => marks.reduce((a, m, i) => (y >= m - innerHeight * 0.5 ? i : a), 0);
  const outline = (list) => {
    pending.forEach((el) => el.classList.remove("pending"));
    pending = list.filter(Boolean);
    pending.forEach((el) => el.classList.add("pending"));
  };
  const intend = (t) => {
    const i = sectionAt(t);
    const pin = sections[i - 1];
    const row = i === kOn && pin?.st.trigger.querySelector(".ticks");
    outline([row && row.children[pin.stops().indexOf(t)]]);
  };

  // The nav's mark: a dash for every step of the section, and one line of ink over the ones already read. A step makes the line
  // longer. Another section makes it run there with the scroll, its front leaving before its back
  const dashes = links.map((a) => a.appendChild(Object.assign(document.createElement("span"), { className: "dash" })));
  const ink = $("nav").appendChild(Object.assign(document.createElement("i"), { className: "ink", hidden: true }));
  let marked = -1;
  let run = null;
  const mark = (i, dur, again) => {
    if (i === marked && !again) return;
    const k = sectionAt(stops[i]);
    const step = +keys[i].split(":")[1] || 0;
    const count = sections[k - 1]?.stops().length || 1;
    const row = dashes[k - 1];
    if (row && row.childElementCount !== count) row.replaceChildren(...Array.from({ length: count }, () => document.createElement("i")));
    const nav = $("nav").getBoundingClientRect();
    const box = (a, b = a) => {
      const from = a.getBoundingClientRect(), to = b.getBoundingClientRect();
      return from.width && { l: from.left - nav.left, r: to.right - nav.left, t: from.top - nav.top };
    };
    const was = !ink.hidden && box(ink);   // where it is drawn, even in the middle of a run
    const now = row && box(row.children[0], row.children[step]);   // nothing when the frame has no room for that link
    const same = marked >= 0 && sectionAt(stops[Math.min(marked, stops.length - 1)]) === k;
    marked = i;
    rail.at(i);
    run?.cancel();
    run = null;
    links.forEach((a, j) => a.classList.toggle("at", j === k - 1));
    ink.hidden = !now && !(was && dur);
    if (now) Object.assign(ink.style, { left: now.l + "px", top: now.t + "px", width: now.r - now.l + "px" });
    if (!dur || !(was || now)) return;
    const a = was || { l: now.l, r: now.l };
    const b = now || { l: was.l, r: was.l };
    const base = now || was;
    if (!now) Object.assign(ink.style, { left: was.l + "px", width: was.r - was.l + "px" });
    const right = b.l > a.l;
    const lag = same || !was || !now ? 0 : 0.25;
    const ease = lag ? easeInOut : easeOut;
    run = ink.animate(
      Array.from({ length: 25 }, (_, q) => {
        const front = ease(clamp(q / 24 / (1 - lag), 0, 1));
        const back = ease(clamp((q / 24 - lag) / (1 - lag), 0, 1));
        const l = a.l + (b.l - a.l) * (right ? back : front);
        const r = a.r + (b.r - a.r) * (right ? front : back);
        return { transform: `translateX(${l - base.l}px) scaleX(${(r - l) / (base.r - base.l)})` };
      }),
      { duration: (lag ? dur : Math.min(dur, 0.45)) * 1000 }
    );
    if (!now) run.onfinish = () => (ink.hidden = true);
  };
  // The address names the section and the entry's state keeps the exact stop, so Back and a reload return to the step
  const write = (how, y) => {
    const stop = keys[nearest(y)];
    const k = sectionAt(y);
    const hash = k ? "#" + NAMES[k] : "";
    if (how === "replaceState" && location.hash === hash && history.state?.stop === stop) return;
    try { history[how]({ stop }, "", hash || location.pathname + location.search); } catch {}
  };
  const hashIndex = () => Math.max(named(location.hash.slice(1)), 0);
  const addressed = () => {
    const i = keys.indexOf(history.state?.stop);
    return i < 0 ? marks[hashIndex()] : stops[i];
  };
  // Tab and a screen reader carry on from the section, as after a native anchor
  const stand = (i) => {
    const el = i ? sections[i - 1]?.st.trigger.querySelector("h2") || $("footer") : $("top");
    el.tabIndex = -1;
    el.focus({ preventScroll: true });
    el.addEventListener("blur", () => el.removeAttribute("tabindex"), { once: true });
  };
  // A click that asks for a place: another section takes an entry in the history
  const visit = (t) => {
    const i = sectionAt(t);
    if (i !== sectionAt(busy ? goal : scrollY)) {
      if (!busy) write("replaceState", scrollY);
      write("pushState", t);
    }
    stand(i);
    travel(t);
  };
  const rail = setupRail((j) => {
    const i = sectionAt(stops[j]);
    const [pin, k] = keys[j].split(":");
    const [title, text] = k ? sections[pin].about(+k) : i ? CONTACT() : HERO();
    return { name: TITLES[i], step: k ? +k + 1 : 1, of: k ? sections[pin].stops().length : 1, title, text };
  }, (j) => visit(stops[j]));
  const sync = (y = scrollY, instant) => {
    const k = sectionAt(y);
    sections.forEach((s, idx) => {
      // Defer resetting off-screen sections on an instant landing so jump frames stay under 16ms at 6x CPU
      if (instant && idx + 1 !== k) setTimeout(() => s.at(scrollY, true), 0);
      else s.at(y, instant);
    });
    if (k !== kOn) {
      const was = kOn;
      kOn = k;
      if (was >= 0 && !instant) Fx.enter(k);
    }
    if (busy) return;
    outline([]);
    mark(nearest(y), instant || REDUCED ? 0 : 0.3);
    if (k !== lit) {
      lit = k;
      links.forEach((a) => (+a.dataset.to === k ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current")));
    }
    sections.forEach((s) => s.settle?.());
    S.carry.home?.(k === 0);
  };
  const fTopNow = () => Math.round($("footer").offsetTop);
  const glide = (t, quick) => {
    if (jumping) {
      abortJump?.(t);
      return;
    }
    if (document.documentElement.classList.contains("composing")) window.Composer && Composer.close();
    if (t < fTopNow() - 2) skipped = null;
    const y = scrollY;
    const dist = Math.abs(t - y);
    if (dist < 1.5) {
      if (busy) return;
      sync(t);
      return;
    }
    const inPin = dist <= stepLen() + 2;
    const chase = busy;
    const same = sections.some((s) => Math.min(y, t) >= s.st.start - 2 && Math.max(y, t) <= s.st.end + 2);
    const base = inPin ? 0.62 : clamp(0.6 + (dist / innerHeight) * 0.14, 0.72, 1.05);
    const dur = REDUCED ? 0 : quick ? Math.min(base, quick * (inPin ? 1 : 1.4)) : base;
    S.pace = REDUCED ? 1 : dur / base;
    at = nearest(t);
    intend(t);
    mark(at, dur);
    busy = true;
    goal = t;
    gate = now() + (REDUCED ? 120 : (inPin ? 260 : same ? 360 : 540) * S.pace);
    aimCall && aimCall.kill();
    doneCall && doneCall.kill();
    const aim = () => sync(t);
    if (inPin || same || REDUCED) aim();
    else aimCall = anim.delayedCall(dur * 0.36, aim);
    const done = () => {
      busy = false;
      doneCall && doneCall.kill();
      sync();
    };
    doneCall = anim.delayedCall(dur + 0.25, done);
    let ease = inPin ? easeOut : easeInOut;
    if (chase) {
      const v0 = Math.abs(S.velocity) * 60;
      const k = Math.sign(S.velocity) === Math.sign(t - y) && dist > 0 ? clamp((v0 * dur) / dist, 0, 3) : 0;
      ease = (s) => {
        const a = s * s;
        const b = a * s;
        return 3 * a - 2 * b + k * (b - 2 * a + s);
      };
    }
    scroller.scrollTo(t, { duration: dur, easing: ease, immediate: REDUCED, force: true, lock: true, onComplete: done });
  };

  let jumping = false;
  let skipped = null;
  let kq = 0;
  const blocks = () => {
    const fold = $("fold");
    const foot = $("footer");
    return [
      { el: fold, top: 0, bot: fold.offsetHeight },
      ...sections.map((s) => {
        const el = s.st.spacer;
        const top = Math.round(s.st.start);
        return { el, sec: s, top, bot: top + el.offsetHeight, pin: [top, Math.round(s.st.end)] };
      }),
      { el: foot, foot: true, top: Math.round(foot.offsetTop), bot: Infinity },
    ];
  };
  const travel = (t, { immediate = false } = {}) => {
    if (jumping) {
      abortJump?.(t);
      return;
    }
    if (document.documentElement.classList.contains("composing")) window.Composer && Composer.close();
    if (REDUCED && !immediate) {
      const origin = scrollY;
      glide(t);
      if (t === stops.at(-1) && origin < t) skipped = origin;
      return;
    }
    if (busy || immediate) {
      busy = true;
      aimCall?.kill();
      doneCall?.kill();
      skipped = null;
      gate = 0;
      S.pace = 1;
      at = stops.indexOf(t);
      goal = t;
      scroller.scrollTo(t, { immediate: true, force: true });
      S.vly = scrollY;
      S.velocity = 0;
      busy = false;
      sync(t, true);
      Fx.tick();
      return;
    }
    const y = scrollY;
    const B = blocks();
    const of = (v) => B.reduce((a, b, i) => (v >= b.top - 2 ? i : a), 0);
    const c = of(y);
    const k = of(t);
    if (c === k) {
      glide(t);
      return;
    }
    const fwd = k > c;
    const C = B[c];
    const T = B[k];
    const L = fwd ? T : C;
    const from = C.pin ? C.pin[fwd ? 1 : 0] : y;
    const land = T.pin ? T.pin[fwd ? 0 : 1] : t;
    const shift = fwd ? T.top - C.bot : C.top - T.bot;
    const a = fwd ? from : from - shift;
    const b = fwd ? land - shift : land;
    skipped = fwd && T.foot ? y : null;
    jumping = busy = true;
    goal = t;
    S.pace = 1;
    aimCall && aimCall.kill();
    doneCall && doneCall.kill();
    at = nearest(t);
    const dur = clamp(0.6 + (Math.abs(b - a) / innerHeight) * 0.14, 0.72, 1.05);
    intend(t);
    mark(at, dur);
    kOn = k;
    Fx.cover(fwd ? C.el : T.el, fwd ? T.el : C.el, -shift);
    const entrance = anim.delayedCall(dur * 0.4, () => Fx.enter(k));
    gate = now() + dur * 1000 + 200;
    sections.forEach((s) => s.hold(true));
    if (T.sec) {
      T.sec.hold(true, t);
      if (fwd) {
        T.sec.go(-1, true);
        aimCall = anim.delayedCall(dur * 0.36, () => T.sec.at(t));
      } else T.sec.at(t, true);
    }
    lift = L.foot ? shift : 0;
    const st = L.el.style;
    const was = [st.transform, st.position, st.zIndex];
    st.transform = `translateY(${-shift}px)`;
    st.zIndex = 10;
    if (getComputedStyle(L.el).position === "static") st.position = "relative";
    if (Math.abs(scrollY - a) > 0.5) scroller.scrollTo(a, { immediate: true, force: true });
    S.vly = scrollY;
    S.velocity = 0;
    const fx = window.FooterFx || {};
    const footTick = () => {
      const r = L.top - shift - scrollY;
      const vh = innerHeight;
      fx.place?.(1 - clamp(r / vh, 0, 1));
      if (r < vh * 0.55) fx.gm && fx.gm.play();
      if (r < vh * 0.45) fx.cta && fx.cta.play();
      return true;
    };
    if (L.foot) anim.ticker.add(footTick);
    const end = (destination = t) => {
      abortJump = null;
      entrance.kill();
      if (L.foot) {
        anim.ticker.remove(footTick);
        footTick();
      }
      Fx.cover(null);
      [st.transform, st.position, st.zIndex] = was;
      lift = 0;
      scroller.scrollTo(destination, { immediate: true, force: true });
      S.vly = scrollY;
      S.velocity = 0;
      sections.forEach((s) => s.hold(false));
      aimCall && aimCall.kill();
      busy = jumping = false;
      sync(destination, true);
      Fx.tick();
      if (kq) {
        const d = kq;
        kq = 0;
        step(d);
      }
    };
    abortJump = (yy) => {
      kq = 0;
      skipped = null;
      at = stops.indexOf(yy);
      goal = yy;
      gate = 0;
      end(yy);
    };
    if (Math.abs(b - a) < 1) end();
    else scroller.scrollTo(b, { duration: dur, easing: easeInOut, force: true, lock: true, onComplete: () => end() });
  };
  const step = (dir, quick) => {
    if (locked || jumping) return;
    const y = busy ? goal : scrollY;
    if (skipped != null && dir < 0 && !busy && Math.abs(y - fTopNow()) < 3) {
      travel(skipped);
      return;
    }
    const t = dir > 0 ? stops.find((s) => s > y + 3) : [...stops].reverse().find((s) => s < y - 3);
    if (t != null) glide(t, quick);
  };
  const init = (list) => {
    sections = list;
    compute();
    let rz = 0;
    let shown = 0;
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) shown = now();
    });
    const unrest = () => {
      rz = setTimeout(() => {
        if (document.hidden || now() - shown < 1000) unrest();
        else resizing = false;
      }, 1500);
    };
    addEventListener("resize", () => {
      resizing = true;
      clearTimeout(rz);
      unrest();
    });
    let cut = false;
    ST.addEventListener("refreshInit", () => {
      if (jumping) {
        cut = true;
        abortJump(goal);
      } else if (busy) {
        cut = true;
        aimCall?.kill();
        doneCall?.kill();
        scroller.scrollTo(scrollY, { immediate: true, force: true });
        gate = 0;
        S.pace = 1;
        busy = false;
      }
    });
    ST.addEventListener("refresh", () => {
      const was = resizing || cut;
      const key = keys[at];
      resizing = cut = false;
      clearTimeout(rz);
      compute();
      mark(Math.min(Math.max(marked, 0), stops.length - 1), 0, true);   // the words may have moved
      if (!busy) {
        const y = scrollY;
        const k = keys.indexOf(key);
        const i = was
          ? k >= 0
            ? k
            : Math.min(at, stops.length - 1)
          : nearest(y);
        const t = stops[i];
        at = i;
        if (Math.abs(t - y) > 1) scroller.scrollTo(t, { immediate: true, force: true });
        S.vly = scrollY;
        S.velocity = 0;
        sync(t, true);
      }
    });
    ST.create({ start: 0, end: "max", onUpdate: () => !busy && sync() });
    const settleFree = () => {
      if (busy || locked || resizing || held) return;
      const y = scrollY;
      const t = stops[nearest(y)];
      if (Math.abs(t - y) > 2) glide(t);
      else at = nearest(y);
    };
    ST.addEventListener("scrollEnd", () => {
      settleFree();
      if (!busy && !held && !resizing) write("replaceState", scrollY);
    });
    hold = (v) => {
      held = v;
      if (v) return;
      settleFree();
      if (!busy) write("replaceState", scrollY);
    };

    // One flick moves one stop, or two if it is firm. It gets the second only if the first stayed in the section it
    // started from, so no flick goes past the near edge of the next one
    const here = () => sectionAt(busy ? goal : scrollY);
    let home = 0;
    const flick = (dir) => {
      home = here();
      step(dir);
    };
    const further = (dir) => here() === home && step(dir);

    const FIRM = 640, WIN = 420, KQUICK = 520, KREP = 150;
    let lastT = 0, lastAbs = 0, prevT = 0, peak = 0, low = 0, acc = 0, sent = 0, gdir = 0, g0 = 0;
    let pT = -1e9, pGap = 1e9, pKind = "", nT = -1e9, tok = 2, tokT = 0, spun = false;
    const classify = (e, a, gap) => {
      if (e.deltaX && Math.abs(e.deltaX) >= 1) return "trackpad";
      if (e.deltaMode) return "notch";
      const w = e.wheelDeltaY;
      if (w && Math.abs(w) % 120 === 0 && Math.abs(w + 3 * e.deltaY) > 2) return gap < 30 && pKind === "trackpad" ? "trackpad" : "notch";
      if (w && Math.abs(w + 3 * e.deltaY) > 2) return "trackpad";
      if (a >= 4 && gap < 400 && ((gap >= 45 && pGap >= 45) || (gap >= 20 && pKind === "notch"))) return "notch";
      return "trackpad";
    };
    const notch = (dir, t) => {
      tok = Math.min(2, tok + (t - tokT) / KREP);
      tokT = t;
      if (tok < 1) {
        spun = true;
        return;
      }
      tok -= 1;
      if (jumping) {
        kq = dir;
        return;
      }
      const gap = t - nT;
      nT = t;
      step(dir, spun && gap < KREP * 1.5 ? (KREP * 1.6) / 1000 : gap < KQUICK || busy ? clamp(gap * 1.25, 220, 550) / 1000 : 0);
      spun = false;
    };
    const dbg = /[?&]wheel(=|&|$)/.test(location.search)
      ? (() => {
          const el = document.createElement("pre");
          el.style.cssText =
            "position:fixed;left:8px;top:84px;z-index:2147483647;isolation:isolate;margin:0;padding:8px 10px;max-width:calc(100vw - 16px);overflow:hidden;font:11px/1.45 ui-monospace,Menlo,monospace;background:#111;color:#fff;border-radius:6px;pointer-events:none;white-space:pre";
          document.body.appendChild(el);
          const rows = [];
          return (e, gap, kind) => {
            const f = (v) => (v == null ? "-" : String(+(+v).toFixed(4)));
            rows.push(`${f(e.deltaY).padStart(10)} ${String(e.deltaMode).padStart(2)} ${f(e.wheelDeltaY).padStart(6)} ${(gap > 9999 ? "-" : Math.round(gap) + "ms").padStart(7)}  ${kind}`);
            if (rows.length > 16) rows.shift();
            el.textContent = "    deltaY mode wheelY   since  class\n" + rows.join("\n");
          };
        })()
      : null;
    const composing = () => document.documentElement.classList.contains("composing");
    addEventListener(
      "wheel",
      (e) => {
        if (composing()) {
          if (!e.target.closest?.(".lt-f")) {
            e.preventDefault();
            window.Composer && Composer.nudge();
          }
          return;
        }
        if (e.ctrlKey || e.metaKey) return;
        e.preventDefault();
        const mode = e.deltaMode;
        const d = e.deltaY * (mode === 1 ? 40 : mode === 2 ? innerHeight : 1);
        const a = Math.abs(d);
        const t = now();
        const dir = d > 0 ? 1 : -1;
        const ts = e.timeStamp || t;
        const gap = ts - pT;
        const kind = a || e.deltaX ? classify(e, a, gap) : pKind;
        if (a || e.deltaX) {
          pGap = gap;
          pT = ts;
          pKind = kind;
        }
        dbg && dbg(e, gap, kind);
        if (a < 2 || Math.abs(e.deltaX) > a) return;
        if (kind === "notch") {
          lastT = ts;
          prevT = ts - 16.7;
          lastAbs = acc = peak = low = a;
          sent = 1;
          gdir = dir;
          g0 = ts;
          home = here();
          notch(dir, t);
          return;
        }
        // The speed over two events, in px a frame: a dropped frame joins two events into one, twice as big but no faster
        const v = ((a + lastAbs) * 16.7) / Math.max(ts - prevT, 8);
        const grows = t >= gate && v > low * 1.4 + 3;
        // Growing after dying down is a new flick over the last one's tail. Growing before that is the same hand, pushing harder
        const fresh = dir !== gdir || ts - lastT > 140 || (grows && low < peak * 0.6);
        prevT = lastT;
        lastT = ts;
        lastAbs = a;
        low = Math.min(low, v);
        if (v > peak) peak = low = v;
        if (fresh) {
          if (dir === gdir && t < gate) return;
          acc = 0;
          sent = 0;
          peak = low = a;
          prevT = ts - 16.7;
          gdir = dir;
          g0 = ts;
        } else if (grows) g0 = ts;
        acc += a;
        if (!sent) {
          sent = 1;
          nT = t;
          flick(dir);
        }
        if (sent < 2 && acc >= FIRM && ts - g0 < WIN) {
          sent = 2;
          further(dir);
        }
      },
      { passive: false }
    );

    let ty = null, y0 = 0, ly = 0, t0 = 0, fired = false;
    addEventListener(
      "touchstart",
      (e) => {
        ty = e.touches.length === 1 ? e.touches[0].clientY : null;
        y0 = ly = ty;
        t0 = now();
        fired = false;
      },
      { passive: true }
    );
    addEventListener(
      "touchmove",
      (e) => {
        if (composing()) {
          if (e.cancelable && !e.target.closest?.(".lt-f")) {
            e.preventDefault();
            window.Composer && Composer.nudge();
          }
          return;
        }
        if (e.touches.length > 1) return;
        if (e.cancelable) e.preventDefault();
        if (ty === null) return;
        ly = e.touches[0].clientY;
        const dy = ty - ly;
        if (!fired && Math.abs(dy) > 22 && now() >= gate) {
          fired = true;
          flick(dy > 0 ? 1 : -1);
        }
      },
      { passive: false }
    );
    addEventListener(
      "touchend",
      () => {
        if (ty === null || !fired || composing()) {
          ty = null;
          return;
        }
        const dy = y0 - ly;
        const v = Math.abs(dy) / Math.max(now() - t0, 16);
        ty = null;
        if (v > 1) further(dy > 0 ? 1 : -1);
      },
      { passive: true }
    );

    let kT = -1e9;
    addEventListener("keydown", (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable) return;
      if (composing()) {
        if (!/^(ArrowUp|ArrowDown|PageUp|PageDown|Home|End)$/.test(e.key) && !(e.key === " " && !/^(BUTTON|A)$/.test(e.target.tagName))) return;
        e.preventDefault();
        window.Composer && Composer.close();
        if (e.key !== "Home" && e.key !== "End") return;
      }
      const k = e.key;
      const isBtn = /^(BUTTON|A)$/.test(e.target.tagName);
      const dir =
        k === "ArrowDown" || k === "PageDown" || (k === " " && !e.shiftKey && !isBtn)
          ? 1
          : k === "ArrowUp" || k === "PageUp" || (k === " " && e.shiftKey && !isBtn)
            ? -1
            : 0;
      if (dir) {
        e.preventDefault();
        if (locked) return;
        const t = now();
        const gap = t - kT;
        if (e.repeat && gap < KREP) return;
        if (jumping) {
          kq = dir;
          return;
        }
        kT = t;
        step(dir, e.repeat ? (KREP * 1.6) / 1000 : gap < KQUICK || busy ? clamp(gap * 1.25, 220, 550) / 1000 : 0);
      } else if (k === "Home") {
        e.preventDefault();
        travel(0);
      } else if (k === "End") {
        e.preventDefault();
        travel(stops[stops.length - 1]);
      }
    });
    const leads = (el, i) => {
      el.onclick = (e) => {
        if (el.href && (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) return;
        e.preventDefault();
        visit(marks[i]);
      };
    };
    links.forEach((a) => leads(a, +a.dataset.to));
    leads($("homeLink"), 0);
    leads($("topBtn"), 0);

    // Back, Forward and a hash typed by hand. Both events can fire for one move: the second finds it under way
    const follow = (e) => {
      if (location.hash && named(location.hash.slice(1)) < 0) return;
      const t = addressed();
      if (t === (busy ? goal : scrollY)) return;
      stand(sectionAt(t));
      travel(t, { immediate: !!e.hasUAVisualTransition });   // the browser already drew the move
    };
    addEventListener("popstate", follow);
    addEventListener("hashchange", follow);

    const t = addressed();
    if (t) {
      const k = sectionAt(t);
      if (k) stand(k);
      travel(t, { immediate: true });
    } else sync(scrollY, true);
    write("replaceState", t);
  };
  return {
    init,
    glide,
    travel,
    step,
    sync,
    hold: (v) => hold(v),
    unlock: () => {
      locked = false;
    },
    sectionAt,
    hashIndex,
    get lift() {
      return lift;
    },
    // The step on screen, as section/step
    get spot() {
      const i = nearest(scrollY);
      return `${NAMES[sectionAt(stops[i])]}/${+keys[i].split(":")[1] || 0}`;
    },
    get stops() {
      return stops;
    },
    get busy() {
      return busy;
    },
  };
})();
window.Stepper = Stepper;

export function setupCursor() {
  if (!FINE || REDUCED) return;
  const root = document.documentElement;
  root.classList.add("has-cursor");
  const c = $("cursor");
  const r = $("ring");
  const HOT = 'a,button,[role="button"],summary,label,select,.txbar,.sbar,.steps,#chain .panel .h';
  const hot = (t) => !!t?.closest && (!!t.closest(HOT) || t.style?.cursor === "pointer") && !t.closest(".lt-f");
  addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerType === "touch") return;
      c.style.transform = r.style.transform = `translate3d(${e.clientX}px,${e.clientY}px,0)`;
      root.classList.add("cursor-on");
      root.classList.toggle("cursor-hot", hot(e.target) && !e.target.closest(".ledger"));
      root.classList.toggle("over-map", !!e.target.closest?.(".steps"));
    },
    { passive: true }
  );
  addEventListener("pointerdown", (e) => e.pointerType !== "touch" && root.classList.add("cursor-down"), { passive: true });
  for (const t of ["pointerup", "pointercancel"]) addEventListener(t, () => root.classList.remove("cursor-down"), { passive: true });
  const leave = () => root.classList.remove("cursor-on", "cursor-down");
  document.addEventListener("mouseout", (e) => !e.relatedTarget && leave());
  addEventListener("blur", leave);
}

export function setupScrollbar() {
  const bar = $("sbar");
  const th = $("sbThumb");
  const tag = $("sbTag");
  let docH = 0, vh = 0, h = 40, track = 0, lastY = -1, idle = 0, drag = null;
  const measure = () => {
    docH = document.documentElement.scrollHeight;
    vh = innerHeight;
    track = vh - 20;
    h = Math.max(36, Math.round((track * vh) / Math.max(docH, 1)));
    th.style.height = h + "px";
    lastY = -1;
    wake();
  };
  measure();
  ST.addEventListener("refresh", measure);
  const max = () => Math.max(1, docH - vh);
  const show = () => {
    bar.classList.add("on");
    clearTimeout(idle);
    idle = setTimeout(() => bar.classList.remove("on"), 900);
  };
  anim.ticker.add(() => {
    const y = scrollY;
    if (y === lastY) return false;
    const first = lastY < 0;
    const moved = y !== lastY;
    lastY = y;
    const top = 10 + (track - h) * clamp(y / max(), 0, 1);
    th.style.translate = `0 ${top}px`;
    tag.style.translate = `0 ${top + h / 2}px`;
    const name = TITLES[Stepper.sectionAt(y)] + ` · ${String(Math.round(clamp(y / max(), 0, 1) * 100)).padStart(2, "0")}%`;
    if (tag.textContent !== name) tag.textContent = name;
    if (!first && moved) show();
    return false;
  });
  const to = (cy) => {
    const v = clamp((cy - 10 - drag) / (track - h), 0, 1) * max();
    scrollTo({ top: v, behavior: "instant" });
  };
  bar.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const top = 10 + (track - h) * clamp(scrollY / max(), 0, 1);
    drag = e.clientY >= top && e.clientY <= top + h ? e.clientY - top : h / 2;
    bar.setPointerCapture(e.pointerId);
    bar.classList.add("drag");
    Stepper.hold(true);
    to(e.clientY);
  });
  bar.addEventListener("pointermove", (e) => drag != null && to(e.clientY));
  const end = () => {
    if (drag == null) return;
    drag = null;
    bar.classList.remove("drag");
    Stepper.hold(false);
  };
  bar.addEventListener("pointerup", end);
  bar.addEventListener("pointercancel", end);
  bar.addEventListener("lostpointercapture", end);
}

export function setupNav() {
  const nav = $("nav");
  const footer = $("footer");
  let footTop = footer.offsetTop;
  const update = () => {
    nav.classList.toggle("solid", scrollY > 40);
    nav.classList.toggle("foot", footTop - Stepper.lift - scrollY < 40);
  };
  ST.create({
    start: 0,
    end: "max",
    onUpdate: update,
    onRefresh: () => {
      footTop = footer.offsetTop;
      update();
    },
  });
  const fmtClock = new Intl.DateTimeFormat("en-GB", {
    timeZone: "America/Argentina/Buenos_Aires",
    hour: "2-digit",
    minute: "2-digit",
  });
  const clock = () => {
    if (document.hidden) return;
    const t = fmtClock.format(new Date());
    $("clock2").textContent = " · " + t;
  };
  clock();
  setInterval(clock, 15000);
  document.addEventListener("visibilitychange", () => !document.hidden && clock());
}
