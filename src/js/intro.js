import { anim } from "./engine.js";
import { $, clamp, REDUCED, S } from "./shared.js";
import { Fx } from "./fx.js";
import { Stepper } from "./stepper.js";

export function intro(hero, fontsReady, ready = Promise.resolve()) {
  const el = $("intro");
  // A link to a section, or a reload further down, opens there and not on the hero
  const away = Stepper.hashIndex() > 0 || (history.state?.stop ?? "top") !== "top";
  let live = false, turn = 0;
  ready.then(() => (live = true));
  const start = () =>
    ready.then(() => {
      Stepper.unlock();
      if (turn) Stepper.step(turn);
    });
  if (REDUCED) {
    hero.rise();
    start();
    if (away) ready.then(() => el.remove());
    else el.remove();
    return;
  }
  const hey = document.querySelector(".hey.h-in");
  const words = document.querySelectorAll(".state.h-in,.lede.h-in");
  anim.set(hey, { opacity: 0 });
  anim.set(".txf.h-in", { y: 28, opacity: 0 });
  Fx.hide(words);

  let shown = false;
  const reveal = (still) => {
    if (shown) return;
    shown = true;
    hero.rise(still);
    anim.to(hey, { opacity: 1, duration: 0.25, ease: "none", clearProps: "opacity" });
    Fx.rise(words, still ? Fx.QUICK : { stagger: 0.05, len: 0.7, step: 0.014 });
    anim.to(".txf.h-in", { y: 0, opacity: 1, duration: still ? 0.4 : 0.7, delay: still ? 0 : 0.1, ease: "power3.out", clearProps: "transform,opacity" });
    start();
  };
  const fade = (duration, done) => {
    el.style.pointerEvents = "none";
    anim.to(el, { opacity: 0, duration, ease: "power1.out", onComplete: done });
    reveal(true);
  };

  let seen = true;
  try {
    seen = localStorage.getItem("intro") === "1";
    if (!away) localStorage.setItem("intro", "1");
  } catch {}
  if (seen || away) {
    (away ? ready : fontsReady).then(() => fade(0.25, () => el.remove()));
    return;
  }

  const D = $("splD"), G = $("splG");
  const dx = D.cx.baseVal.value, dy = D.cy.baseVal.value, radius = D.r.baseVal.value;
  const glide = (a, b) => (u) => u * (a + u * (3 - 2 * a - b + u * (a + b - 2)));

  const tl = anim.timeline({ paused: true });
  let lifting = null, opened = null, skipped = false;
  // The first input ends the splash. The wheel and the scroll keys go on to the page, a tap or a click only skips
  const skip = (e) => {
    if (live) Stepper.unlock();
    else if (e.type === "wheel" || e.key === "ArrowDown" || e.key === "PageDown") {
      e.preventDefault();
      turn = e.type === "wheel" ? Math.sign(e.deltaY) : 1;
    }
    if (e.type === "touchstart") e.preventDefault();
    if (skipped) return;
    skipped = true;
    ready.then(deaf);
    tl.kill();
    lifting?.kill();
    if (opened) opened.r = opened.far;
    // A finger's moves only reach the page while the element it landed on is there
    const held = e.type === "touchstart" && new Promise((r) => ["touchend", "touchcancel"].forEach((t) => el.addEventListener(t, r, { once: true })));
    fade(0.12, () => Promise.resolve(held).then(() => el.remove()));
  };
  const listen = (how) => ["keydown", "mousedown", "wheel", "touchstart"].forEach((t) => window[how](t, skip, { capture: true, passive: false }));
  const deaf = () => listen("removeEventListener");
  listen("addEventListener");

  const lift = () => {
    if (skipped) return;
    const veil = $("splVeil");
    const b = D.getBoundingClientRect();
    const cx = b.left + b.width / 2, cy = b.top + b.height / 2, r = b.width * 0.36;
    const far = Math.hypot(Math.max(cx, innerWidth - cx), Math.max(cy, innerHeight - cy)) + 2;
    const paper = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    paper.classList.add("aperture");
    paper.innerHTML = '<path fill="var(--bg)" fill-rule="evenodd"/><path fill="var(--ink)" fill-rule="evenodd"/>';
    const [mask, rim] = paper.children;
    const hole = (a) => (a > 0 ? `M${cx - a} ${cy}a${a} ${a} 0 1 0 ${a * 2} 0a${a} ${a} 0 1 0 ${-a * 2} 0Z` : "");
    const edge = (opened = { r, bw: r, far });
    const paint = () => {
      const inner = Math.max(0, edge.r - edge.bw);
      mask.setAttribute("d", "M0 0H" + far * 2 + "V" + far * 2 + "H0Z" + hole(inner + 0.35));
      rim.setAttribute("d", hole(edge.r) + hole(inner));
    };
    const opening = S.compact ? 48 : 62, sweep = 0.3;
    const vel = (2 * (opening - r)) / 0.1;
    lifting = anim.timeline({ onUpdate: paint, onComplete: () => { deaf(); el.remove(); } });
    lifting
      .to(G, { opacity: 0, duration: 0.14, ease: "sine.inOut" }, 0)
      .to(D, { scale: 0.72, svgOrigin: `${dx} ${dy}`, duration: 0.08, ease: "sine.inOut" }, 0.02)
      .call(() => {
        hero.openAt(cx, cy, edge);
        veil.replaceWith(paper);
        D.style.opacity = 0;
      }, null, 0.1)
      .to(edge, { bw: 1, duration: 0.1, ease: "power2.inOut" }, 0.1)
      .to(edge, { r: opening, duration: 0.1, ease: "power1.in" }, 0.1)
      .to(edge, { r: far, duration: sweep, ease: glide((vel * sweep) / (far - opening), 0) }, 0.2)
      .to(rim, { opacity: 0, duration: 0.14, ease: "power1.in" }, 0.3)
      .call(reveal, [], 0.13);
  };

  const gravity = 12600, resistance = 0.035, PACE = 3.2;
  const draw = (duration, paint) => {
    const clock = { t: 0 };
    tl.to(clock, { t: duration, duration: duration / PACE, ease: "none", onUpdate: () => paint(clock.t) });
  };
  const blur = $("splBlur");
  const stretch = (v) => 1 + 0.15 * (v / 4000) ** 2;
  let lastBlur = -1;
  function dot(x, y, s = 1, angle = 0, size = 1) {
    D.setAttribute("transform", `translate(${x} ${y}) rotate(${(-angle * 180) / Math.PI}) scale(${size / s} ${size * s}) translate(${-dx} ${-dy})`);
  }
  function move(x, y, v, angle = 0, size = 1) {
    const b = Math.round(5 * (v / 4000) ** 2 * 20) / 20;
    if (b !== lastBlur) {
      lastBlur = b;
      blur.setStdDeviation(0, b);
    }
    dot(x, y, stretch(v), angle, size);
  }

  function track(path, startSpeed) {
    const length = path.getTotalLength(), n = Math.ceil(length / 5), ds = length / n;
    const points = Array.from({ length: n + 1 }, (_, i) => path.getPointAtLength(i * ds));
    const samples = points.map(({ x, y }, i) => {
      const a = points[Math.max(0, i - 1)], b = points[Math.min(n, i + 1)];
      return { x, y, angle: Math.atan2(Math.max(0, b.x - a.x), b.y - a.y), v: startSpeed, t: 0, flex: 0 };
    });
    let springSpeed = 0;
    for (let i = 1; i <= n; i++) {
      const a = samples[i - 1], b = samples[i], turn = Math.abs(b.angle - a.angle);
      b.v = Math.sqrt(a.v * a.v + 2 * gravity * (b.y - a.y)) * Math.exp(-resistance * turn);
      const dt = (2 * ds) / (a.v + b.v);
      b.t = a.t + dt;
      const impulse = a.v * Math.cos(a.angle) + gravity * dt - b.v * Math.cos(b.angle);
      springSpeed += 0.25 * impulse - (4400 * a.flex + 80 * springSpeed) * dt;
      b.flex = a.flex + springSpeed * dt;
    }
    return { path, length, ds, samples, start: samples[0], end: samples[n] };
  }
  function write({ path, length, ds, samples, end }) {
    path.style.strokeDasharray = length;
    tl.set(path, { strokeOpacity: 1, immediateRender: false });
    draw(end.t, (t) => {
      let i = 1;
      while (i < samples.length - 1 && samples[i].t < t) i++;
      const a = samples[i - 1], b = samples[i], u = clamp((t - a.t) / (b.t - a.t), 0, 1);
      const s = (i - 1 + u) * ds, v = a.v + (b.v - a.v) * u, angle = a.angle + (b.angle - a.angle) * u;
      const top = first.start.y, y = a.y + (b.y - a.y) * u;
      const flex = ((a.flex + (b.flex - a.flex) * u) * Math.min(1, (length - s) / (2 * radius))) / (dy + radius - top);
      path.style.strokeDashoffset = length - s + Math.min(6, s / 2, (length - s) / 2);
      move(a.x + (b.x - a.x) * u, y + (y - top) * flex, v, angle);
    });
  }

  const firstPath = $("splP1"), pickup = 0.045;
  const drop = Math.sqrt((2 * (firstPath.getPointAtLength(0).y - 48)) / gravity);
  const first = track(firstPath, gravity * drop);
  const second = track($("splP2"), first.end.v);
  D.setAttribute("filter", "url(#splShutter)");
  draw(pickup + drop, (t) => {
    const v = gravity * (t - pickup);
    D.style.opacity = clamp(t / 0.065, 0, 1);
    move(first.start.x, 48 + (v * v) / (2 * gravity), v, 0, 1 - 0.65 * (1 - clamp(t / 0.1, 0, 1)) ** 3);
  });
  tl.set(G, { opacity: 1, immediateRender: false });
  write(first);
  const lip = first.end;
  draw((2 * lip.v) / gravity, (t) => move(lip.x, lip.y - lip.v * t + (gravity * t * t) / 2, gravity * t - lip.v));
  write(second);
  tl.call(() => G.removeAttribute("mask"));

  const tip = second.end;
  const impact = Math.sqrt(tip.v * tip.v + 2 * gravity * (dy - tip.y));
  const flight = (tip.v + impact) / gravity, contact = 0.034, restitution = 0.29, grip = 0.12;
  const rebound = (2 * impact * restitution) / gravity;
  const drag = 2.1, drift = (t) => -Math.expm1(-drag * t) / drag;
  const carry = Math.exp(-drag * flight) * grip;
  const vx = (dx - tip.x) / (drift(flight) + carry * (contact + rebound));
  draw(flight, (t) => {
    const v = gravity * t - tip.v, side = vx * Math.exp(-drag * t);
    move(tip.x + vx * drift(t), tip.y - tip.v * t + (gravity * t * t) / 2 - radius * (stretch(v) - 1) * (t / flight) ** 2, Math.hypot(v, side), Math.atan2(side, v));
  });
  tl.call(() => D.removeAttribute("filter"));

  function bounce(x, v, speed) {
    draw(contact, (t) => {
      const u = t / contact;
      const compression = ((v * contact) / Math.PI) * restitution ** u * Math.sin(Math.PI * u);
      const s = stretch(v * (1 - u)) / (1 + compression / (2 * radius));
      dot(x + speed * t, dy + radius * (1 - s), s);
    });
    const up = v * restitution, duration = (2 * up) / gravity;
    draw(duration, (t) => dot(x + speed * (contact + t), dy - up * t + (gravity * t * t) / 2));
  }
  bounce(tip.x + vx * drift(flight), impact, vx * carry);
  tl.call(() => D.removeAttribute("transform")).call(() => fontsReady.then(lift));
  anim.ticker.add(() => {
    tl.play();
    return false;
  }, true);
}
