import { anim, wake } from "./engine.js";
import { $, clamp, o3, io, seg, mix, rgb, quad, REDUCED, S, watch, theme, onThemeChange } from "./shared.js";
import { Fx } from "./fx.js";
import { stepped, Stepper } from "./stepper.js";
import { CHIP, CHIP_SLOTS, chipAxes, chipSize, chipPlace, drawChip } from "./chip.js";

export function setupShield() {
  const sec$ = $("shield");
  const cv = $("shieldCv");
  const ctx = cv.getContext("2d");
  const stage = cv.parentElement;
  const onScreen = watch(sec$);
  const D2R = Math.PI / 180;

  let col = theme.col;
  let dirty = true;
  onThemeChange((th) => {
    col = th.col;
    dirty = true;
  });

  const SL = 0.12, AS = 0.44, FP = 0.9, GAP = 1.5;
  const HS = [1, 2, 3, 5, 7, 10, 13, 17, 22];
  const N = HS.length;
  const COLS = HS.map((n, j) => ({ j, n, z: ((N - 1) / 2 - j) * GAP }));
  const LAST = COLS[N - 1];
  const TOP = LAST.n * SL;
  const WIN = (j) => (j === 0 ? [0.25, 0.85] : j < 4 ? [1.02 + 0.14 * (j - 1), 1.6 + 0.14 * (j - 1)] : [2.02 + 0.1 * (j - 4), 2.55 + 0.1 * (j - 4)]);
  const AG = [
    [-3.4, -1.2, 0.6],
    [-2.1, -3.2, -0.8],
    [0, -4, -2],
    [2.1, -3.2, -0.8],
    [3.4, -1.2, 0.6],
  ].map(([sx, sy, dd], j) => {
    const c = Math.cos(48 * D2R), s = Math.sin(48 * D2R), p0 = 32 * D2R;
    return { x: sx * c + dd * s, z: LAST.z - sx * s + dd * c, y: (dd * Math.sin(p0) - sy) / Math.cos(p0) + TOP, j };
  });
  const CHIPS = [
    [3, { head: "$150M+", sub: "2025, first full year" }],
    [N - 1, { head: "$700M+", sub: "Total processed" }],
  ];

  let W = 0, H = 0, DPR = 1, cs = 0, sn = 0, sp = 0, cp = 0, k = 40, ox = 0, oy = 0, clock = 0;
  let fit = { l: 0, t: 0, r: 1, b: 1 };
  let placed = [];
  const cam = { yaw: 48, pitch: 32, sway: 0 };
  const setCam = () => {
    const y = (cam.yaw + cam.sway) * D2R;
    const q = cam.pitch * D2R;
    cs = Math.cos(y); sn = Math.sin(y); sp = Math.sin(q); cp = Math.cos(q);
  };
  const S1 = (x, y, z) => [x * cs - z * sn, (x * sn + z * cs) * sp - y * cp];
  const P = (x, y, z) => [ox + (x * cs - z * sn) * k, oy + ((x * sn + z * cs) * sp - y * cp) * k];
  const depth = (x, z) => x * sn + z * cs;

  const ptsA = [], ptsB = [];
  const corners = (arr, x, z, h, y0, y1) => {
    for (const a of [-h, h]) for (const b of [-h, h]) for (const y of [y0, y1]) arr.push([x + a, y, z + b]);
  };
  COLS.forEach((c) => corners(ptsA, 0, c.z, FP / 2, 0, c.n * SL + 0.35));
  corners(ptsB, 0, LAST.z, FP / 2, TOP * 0.45, TOP);
  AG.forEach((a) => corners(ptsB, a.x, a.z, AS / 2, a.y, a.y + AS));
  const frame = (pts, cap) => {
    let l = 1e9, r = -1e9, t = 1e9, b = -1e9;
    for (const p of pts) {
      const s = S1(...p);
      if (s[0] < l) l = s[0];
      if (s[0] > r) r = s[0];
      if (s[1] < t) t = s[1];
      if (s[1] > b) b = s[1];
    }
    const kk = Math.min((fit.r - fit.l) / (r - l), (fit.b - fit.t) / (b - t), cap || 1e9);
    return { k: kk, ox: (fit.l + fit.r) / 2 - ((l + r) / 2) * kk, oy: (fit.t + fit.b) / 2 - ((t + b) / 2) * kk };
  };

  let left = 0, origin = 0;
  const layout = () => {
    const r = stage.getBoundingClientRect();
    W = r.width;
    H = r.height;
    DPR = Math.min(devicePixelRatio || 1, 3);
    left = r.left;
    origin = $("fold").offsetHeight + r.top - sec$.getBoundingClientRect().top;
    S.carry.seat = null;
    cv.width = Math.round(W * DPR);
    cv.height = Math.round(H * DPR);
    if (S.compact) fit = { l: 12, t: clamp(48, H * 0.14, H * 0.25), r: W - 12, b: H * 0.84 };
    else {
      const hd = $("shieldHd").getBoundingClientRect();
      const pr = $("sProg").getBoundingClientRect();
      fit = { l: 8, t: Math.max(H * 0.2, hd.bottom - r.top + 56), r: W - 8, b: Math.min(H * 0.82, pr.top - r.top - 40) };
    }
    dirty = true;
    wake();
  };

  function box(x0, x1, y0, y1, z0, z1, fT, fL, fR, stroke, lw = 1, slabs = 1) {
    const a = P(x0, y1, z0), b = P(x1, y1, z0), c = P(x1, y1, z1), d = P(x0, y1, z1);
    const e = P(x1, y0, z0), f = P(x1, y0, z1), g = P(x0, y0, z1);
    ctx.lineWidth = lw;
    ctx.strokeStyle = stroke;
    ctx.beginPath(); quad(ctx, g, f, c, d); ctx.fillStyle = fL; ctx.fill();
    ctx.beginPath(); quad(ctx, e, f, c, b); ctx.fillStyle = fR; ctx.fill();
    ctx.beginPath(); quad(ctx, a, b, c, d); ctx.fillStyle = fT; ctx.fill();
    ctx.beginPath(); quad(ctx, g, f, c, d); quad(ctx, e, f, c, b); quad(ctx, a, b, c, d); ctx.stroke();
    if (slabs > 1) {
      ctx.beginPath();
      for (let n = 1; n < slabs; n++) {
        const y = y0 + ((y1 - y0) * n) / slabs;
        const p1 = P(x1, y, z0), p2 = P(x1, y, z1), p3 = P(x0, y, z1);
        ctx.moveTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.lineTo(p3[0], p3[1]);
      }
      const ga = ctx.globalAlpha;
      ctx.lineWidth = lw * 0.75;
      ctx.globalAlpha = ga * 0.32;
      ctx.stroke();
      ctx.globalAlpha = ga;
    }
  }
  const at = (x, z, f, y0, y1, ...r) => box(x - f / 2, x + f / 2, y0, y1, z - f / 2, z + f / 2, ...r);
  const agent = (x, z, y) => at(x, z, AS, y, y + AS, rgb(col.ink), rgb(mix(col.ink, col.bg, 0.2)), rgb(mix(col.ink, col.bg, 0.36)), rgb(mix(col.ink, col.bg, 0.5)));
  const rectOf = (x0, x1, y0, y1, z0, z1) => {
    let l = 1e9, r = -1e9, t = 1e9, b = -1e9;
    for (const x of [x0, x1])
      for (const y of [y0, y1])
        for (const z of [z0, z1]) {
          const q = P(x, y, z);
          if (q[0] < l) l = q[0];
          if (q[0] > r) r = q[0];
          if (q[1] < t) t = q[1];
          if (q[1] > b) b = q[1];
        }
    return { lx: l, ly: t, w: r - l, h: b - t };
  };

  const shieldFloorPts = (() => {
    const out = [];
    for (let x = -4; x <= 4; x += 0.5) {
      for (let z = -10; z <= 10; z += 0.5) {
        const b1 = clamp(1.12 - Math.hypot(x / 2.6, z / 8.6), 0, 1);
        const b2 = clamp(1.1 - Math.hypot(x / 4, (z - LAST.z) / 4), 0, 1);
        if (Math.max(b1, b2) * 0.3 < 0.02) continue;
        const major = Math.round(x * 2) % 2 === 0 && Math.round(z * 2) % 2 === 0;
        out.push([x, z, b1, b2, major ? 1 : 0.55, major ? 1.8 : 1.2]);
      }
    }
    return out;
  })();

  function floor(e) {
    ctx.fillStyle = rgb(col.ink);
    for (let i = 0; i < shieldFloorPts.length; i++) {
      const pt = shieldFloorPts[i];
      const a = Math.max(pt[2] * (1 - e * 0.6), pt[3] * e) * 0.3;
      if (a < 0.02) continue;
      const q = P(pt[0], 0, pt[1]);
      if (q[0] < -4 || q[0] > W + 4 || q[1] < -4 || q[1] > H + 4) continue;
      ctx.globalAlpha = a * pt[4];
      const s = pt[5];
      ctx.fillRect(q[0] - s / 2, q[1] - s / 2, s, s);
    }
    ctx.globalAlpha = 1;
  }

  const roof = (x, y, z) => {
    const e = clamp(5.5 / k, 0.05, 0.12);
    return [P(x - e, y, z - e), P(x + e, y, z - e), P(x + e, y, z + e), P(x - e, y, z + e)];
  };
  function chip(x, y, c, t, mark = null, obst = placed) {
    if (t <= 0.01) return;
    const mob = S.compact;
    const M = mob ? CHIP.m : CHIP.d;
    const sz = chipSize(ctx, c, mob);
    const ax = chipAxes(P);
    const atSlot = (si, ex) => chipPlace(x, y, si, sz, ax, M.lead + ex, M.run);
    const inb = (r) => r.lx >= 4 && r.lx + r.w <= W - 4 && r.ly >= Math.max(4, fit.t - 56) && r.ly + r.h <= H - 6;
    const free = (r) => inb(r) && !obst.some((q) => r.lx < q.lx + q.w + 6 && r.lx + r.w + 6 > q.lx && r.ly < q.ly + q.h + 6 && r.ly + r.h + 6 > q.ly);
    let si = -1, ex = 0;
    for (ex of [0, 20, 40, 64, -12]) {
      si = CHIP_SLOTS.findIndex((_, i) => free(atSlot(i, ex)));
      if (si >= 0) break;
    }
    if (si < 0 && mob) return;
    if (si < 0) {
      ex = 0;
      si = Math.max(0, CHIP_SLOTS.findIndex((_, i) => inb(atSlot(i, 0))));
    }
    const r = atSlot(si, ex);
    placed.push(r);
    drawChip(ctx, { r, c, t, col, dpr: DPR, mob, mark });
  }

  function draw() {
    const T = tl.time();
    const e = io(seg(T, 3.05, 4.05));
    setCam();
    const A = frame(ptsA), B = frame(ptsB, A.k * 1.6);
    k = A.k + (B.k - A.k) * e;
    ox = A.ox + (B.ox - A.ox) * e;
    oy = A.oy + (B.oy - A.oy) * e;
    oy -= (1 - o3(seg(T, 1, 3))) * (1 - e) * H * 0.08;
    const ink = rgb(col.ink);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.lineJoin = "round";
    floor(e);
    const tracing = S.carry.active && !S.paused && W && H && T <= 1;
    if (S.carry.active && !tracing) S.carry.seat = null;
    if (tracing) {
      const h = FP / 2, z = COLS[0].z;
      S.carry.seat = [P(-h, 0, z - h), P(h, 0, z - h), P(h, 0, z + h), P(-h, 0, z + h)].map(([x, y]) => [left + x, origin + y]);
    }
    const cols = COLS.map((c) => {
      const [a, b] = WIN(c.j);
      const q = tracing && !c.j ? seg(S.carry.phase, 0.79, 0.9) : o3(seg(T, a, b));
      return { ...c, q, s: q > 0 ? Math.max(1, Math.ceil(c.n * q)) : 0 };
    });
    const back = (i) => (i < N - 1 ? e * 0.55 : 0);
    const r0 = P(0, 0, COLS[0].z + FP / 2), r1 = P(0, 0, LAST.z - FP / 2);
    const reach = cols.filter((c) => c.s > 0).length;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.3 * o3(seg(T, 0, 0.6));
    ctx.beginPath(); ctx.moveTo(r0[0], r0[1]); ctx.lineTo(r1[0], r1[1]); ctx.stroke();
    if (reach) {
      const q = P(0, 0, COLS[reach - 1].z);
      ctx.globalAlpha = 0.85; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(r0[0], r0[1]); ctx.lineTo(q[0], q[1]); ctx.stroke();
    }
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1;
    cols.forEach((c) => {
      const a = (1 - c.q) * 0.55 * o3(seg(T, 0, 0.6));
      if (a < 0.02) return;
      const h = FP / 2;
      ctx.globalAlpha = a;
      ctx.beginPath();
      quad(ctx, P(-h, 0, c.z - h), P(h, 0, c.z - h), P(h, 0, c.z + h), P(-h, 0, c.z + h));
      ctx.stroke();
    });
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    [...cols].sort((a, b) => depth(0, a.z) - depth(0, b.z)).forEach((c) => {
      if (!c.s) return;
      ctx.globalAlpha = Math.min(1, c.q * 4);
      const r = back(c.j);
      const m = (v) => rgb(mix(v, col.bg, r));
      at(0, c.z, FP, 0, c.s * SL, m(col.top), m(col.L), m(col.R), m(col.ink), 1, c.s);
    });
    ctx.globalAlpha = 1;
    const door = P(0, TOP, LAST.z);
    const ag = AG.map((a) => {
      const r = o3(seg(T, 3.3 + 0.08 * a.j, 3.85 + 0.08 * a.j));
      const bob = REDUCED ? 0 : 0.07 * Math.sin(clock * 1.3 + a.j * 1.7);
      const yy = a.y + bob - (1 - r) * 1.2;
      const q = P(a.x, yy, a.z);
      const edge = clamp(Math.min(q[0] - 10, W - 10 - q[0], q[1] - 10) / 50, 0, 1);
      return { ...a, r: r * edge, yy, lp: seg(T, 3.45 + 0.08 * a.j, 3.83 + 0.08 * a.j) };
    });
    const foot = (a) => {
      const h = AS / 2;
      let v = null;
      for (const dx of [-h, h])
        for (const dz of [-h, h]) {
          const p = P(a.x + dx, a.yy, a.z + dz);
          if (!v || p[1] > v[1]) v = p;
        }
      return v;
    };
    ag.forEach((a) => {
      if (a.lp <= 0) return;
      const q = foot(a);
      const ex = q[0] + (door[0] - q[0]) * a.lp;
      const ey = q[1] + (door[1] - q[1]) * a.lp;
      ctx.globalAlpha = 0.55 * a.r;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 4]);
      ctx.beginPath(); ctx.moveTo(q[0], q[1]); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.setLineDash([]);
      if (a.lp >= 1) {
        ctx.fillStyle = ink;
        for (let n = 0; n < 2; n++) {
          const ph = ((REDUCED ? 0.3 : clock * 0.42) + a.j * 0.29 + n * 0.5) % 1;
          const g = n ? ph : 1 - ph;
          ctx.globalAlpha = a.r * Math.sin(ph * Math.PI);
          ctx.fillRect(q[0] + (door[0] - q[0]) * g - 2, q[1] + (door[1] - q[1]) * g - 2, 4, 4);
        }
      }
    });
    const lv = seg(T, 3.85, 4.05);
    if (lv > 0) {
      const ph = REDUCED ? 0 : (clock * 0.42) % 1;
      ctx.fillStyle = "#17A34A";
      ctx.globalAlpha = lv;
      ctx.beginPath(); ctx.arc(door[0], door[1], 3.5, 0, 7); ctx.fill();
      ctx.globalAlpha = lv * (1 - ph) * 0.45;
      ctx.beginPath(); ctx.arc(door[0], door[1], 3.5 + ph * 11, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ag.sort((a, b) => depth(a.x, a.z) - depth(b.x, b.z)).forEach((a) => {
      if (a.r <= 0.001) return;
      ctx.globalAlpha = a.r;
      agent(a.x, a.z, a.yy);
    });
    ctx.globalAlpha = 1;
    placed = [];
    cols.forEach((c) => c.s && placed.push(rectOf(-FP / 2, FP / 2, 0, c.s * SL, c.z - FP / 2, c.z + FP / 2)));
    ag.forEach((a) => a.r > 0.1 && placed.push(rectOf(a.x - AS / 2, a.x + AS / 2, a.yy, a.yy + AS, a.z - AS / 2, a.z + AS / 2)));
    CHIPS.forEach(([j, cc], i) => {
      const a = clamp(1 - Math.abs(T - times[i]) * 5, 0, 1);
      const c = cols[j];
      if (a <= 0 || !c.s) return;
      const y = c.s * SL, q = P(0, y, c.z), Te = times[i];
      const obst = COLS.map((o) => {
        const [a0, b0] = WIN(o.j), qq = o3(seg(Te, a0, b0));
        return qq > 0 ? rectOf(-FP / 2, FP / 2, 0, Math.max(1, Math.ceil(o.n * qq)) * SL, o.z - FP / 2, o.z + FP / 2) : null;
      }).filter(Boolean);
      chip(q[0], q[1], cc, a, roof(0, y, c.z), [...obst, ...placed.slice(cols.filter((o) => o.s).length)]);
    });
    const ta = seg(T, 3.9, 4.2);
    if (ta > 0) {
      const q = P(FP / 2, TOP, LAST.z - FP / 2);
      const n0 = cols.filter((o) => o.s).length + ag.filter((o) => o.r > 0.1).length;
      const fin = AG.map((o) => rectOf(o.x - AS / 2, o.x + AS / 2, o.y, o.y + AS, o.z - AS / 2, o.z + AS / 2));
      chip(q[0], q[1], { head: "AI agents", sub: "Reviewed by our engineers" }, ta, null, [...placed.slice(0, cols.filter((o) => o.s).length), ...fin, ...placed.slice(n0)]);
    }
  }

  // Hydrate pre-rendered Shield panels & ticks directly from DOM, then add screen-reader list
  const panels = $("spanels");
  const ticks = $("sTicks");
  const PN = [...panels.children];
  const TK = [...ticks.children];
  panels.setAttribute("aria-hidden", "true");
  panels.insertAdjacentHTML("beforebegin", `<ol class="sr">${PN.map((p) => `<li><h3>${p.dataset.h}</h3><p>${p.querySelector(".pp").innerHTML}</p></li>`).join("")}</ol>`);
  const times = [2, 3, 4.2];
  const tl = anim.timeline({ paused: true });
  tl.to({ v: 0 }, { v: 1, duration: times[times.length - 1], ease: "none" }, 0);
  PN.forEach((_, i) => Fx.swap(tl, PN, i, i ? times[i - 1] : 0));

  let lastT = -1;
  const sec = stepped({
    trigger: "#shield",
    tl,
    times,
    onProgress: (p) => anim.set("#sRail", { scaleX: p }),
    onState: (i, prev, inst) => {
      if (!inst && PN[i]) Fx.panel(PN[i], i > prev);
      TK.forEach((t, k) => {
        t.classList.toggle("on", k <= i);
        k === i ? t.setAttribute("aria-current", "step") : t.removeAttribute("aria-current");
      });
      dirty = true;
      wake();
    },
  });
  TK.forEach((t, k) => (t.onclick = () => Stepper.glide(sec.stops()[k])));
  sec.fit = layout;

  anim.ticker.add((t, dtm) => {
    if (document.hidden) return false;
    const vis = onScreen.on || S.carry.active;
    if (!vis) return false;
    const T = tl.time();
    const ambient = !REDUCED && !S.paused;
    if (ambient) {
      clock += Math.min(dtm / 1000, 0.05);
      cam.sway = Math.sin(clock * 0.3) * 2.5;
    }
    if (!ambient && !dirty && T === lastT && !S.carry.active) return false;
    lastT = T;
    dirty = false;
    draw();
    return ambient || S.carry.active;
  });
  return sec;
}
