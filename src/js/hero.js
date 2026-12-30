import { Stepper } from "./stepper.js";
import { anim, ST, scroller, wake } from "./engine.js";
import { $, clamp, num, o3, io, mix, rgb, quad, REDUCED, FINE, S, GREET, theme, onThemeChange, scramble, lineRects } from "./shared.js";
import { HEX } from "./keccak.js";
import { Fx } from "./fx.js";
import { did } from "./visits.js";
import { CHIP, CHIP_SLOTS, chipAxes, chipSize, chipPlace, drawChip } from "./chip.js";

export function setupHero() {
  const hero = $("hero");
  const cv = $("ledger");
  const ctx = cv.getContext("2d");
  const rng = (a) => () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const D2R = Math.PI / 180;
  const FOOT = 0.74;
  const T = 0.12;
  const BK = { step: 0.06, body: 0.86, ent: 0.1, roof: 0.32, fp: 1.36 };
  BK.eave = BK.step * 2 + BK.body;
  BK.ridge = BK.eave + BK.ent + BK.roof;

  let W = 0, H = 0, DPR = 1, k = 60, ox = 0, oy = 0, R = 16;
  let cs = 0, sn = 0, sp = 0, cp = 0;
  let col = theme.col;
  let excl = [], top = 0;
  let stacks = [], banks = [], flyers = [], tags = [], floorPts = [];
  let hover = null, hoverAt = 0, rise = REDUCED ? 1 : 0, p = 0, nextAt = 0, clock = 0, dirty = true, spread = 1;
  const cam = { yaw: 38, pitch: 31 };
  const par = { x: 0, y: 0, tx: 0, ty: 0 };

  onThemeChange((th) => {
    col = th.col;
    dirty = true;
    wake();
  });

  const setCam = () => {
    const y = (cam.yaw + par.x * 2.6) * D2R;
    const q = (cam.pitch - par.y * 1.8) * D2R;
    cs = Math.cos(y);
    sn = Math.sin(y);
    sp = Math.sin(q);
    cp = Math.cos(q);
  };
  const P = (x, y, z) => [ox + offset.x + (x * cs - z * sn) * k, oy + offset.y + ((x * sn + z * cs) * sp - y * cp) * k];
  const depth = (x, z) => x * sn + z * cs;
  const short4 = (r) => "0x" + [...Array(4)].map(() => HEX[(r() * 16) | 0]).join("") + "…" + [...Array(4)].map(() => HEX[(r() * 16) | 0]).join("");

  const book = new Map();
  let box0 = null, receipt = null, foldH = 0, lastView = "", first = null;
  const offset = { x: 0, y: 0 };
  const keyBtn = $("ledgerKey");
  let preview = null, press = null, selected = null, reserved = null, signature = null, declined = null;
  const gap = (s) => (s.lift || 0) * 0.19;
  const balance = (s) => `${s.b} slab${s.b === 1 ? "" : "s"}`;
  const visible = (s) => Math.min(s.b, s.cap);

  const fadeAt = (x, y) => {
    let a = clamp(1.18 - Math.hypot((x - ox) / (W * 0.62), (y - oy) / (H * 0.66)), 0, 1);
    if (y < top) a *= clamp((y - top + 50) / 50, 0, 1);
    for (const e of excl) {
      const dx = Math.max(e.l - x, 0, x - e.r);
      const dy = Math.max(e.t - y, 0, y - e.b);
      a *= clamp(Math.hypot(dx, dy) / 90, 0, 1);
    }
    return a;
  };

  const layout = () => {
    const r = hero.getBoundingClientRect();
    W = r.width;
    H = r.height;
    DPR = Math.min(devicePixelRatio || 1, 3);
    foldH = $("fold").offsetHeight;
    const rel = (el) => {
      const b = el.getBoundingClientRect();
      return { l: b.left - r.left, t: b.top - r.top, r: b.right - r.left, b: b.bottom - r.top };
    };
    if (!box0 || !document.documentElement.classList.contains("writing")) {
      box0 = { L: rel($("hleft")), ld: rel(document.querySelector(".lede")), tf: rel($("txform")) };
    }
    const view = JSON.stringify([W, H, DPR, S.compact, S.stacked, box0]);
    if (view === lastView) return;
    lastView = view;
    offset.x = offset.y = 0;
    first = declined = null;
    cancelLift();
    for (const f of flyers) if (!f.land) land(f);
    cv.width = Math.round(W * DPR);
    cv.height = Math.round(H * DPR);
    const L = { ...box0.L };
    L.l0 = L.l;
    if (!S.stacked) {
      L.l = 0;
      L.t -= Math.min(110, H * 0.11);
    }
    excl = [L];
    if (!S.stacked) {
      const ld = box0.ld;
      const tf = box0.tf;
      const l = L.l0 > 420 ? L.l0 - 40 : 0;
      excl = [
        { l, t: L.t, r: L.r, b: ld.t },
        { l, t: ld.t, r: Math.max(ld.r, tf.r), b: L.b },
      ];
    }
    top = S.compact ? $("nav").offsetHeight : Math.max(96, H * 0.1);
    if (S.stacked) {
      k = clamp(Math.min(W * 0.108, (L.t - top) / 7.6), 22, 84);
      ox = W * 0.5;
      oy = (top + L.t) * 0.5;
    } else if (S.compact) {
      k = clamp(Math.min(W * 0.055, H * 0.116), 22, 64);
      ox = (L.r + W) * 0.5;
      oy = (top + H) * 0.5;
    } else {
      k = clamp(Math.min(W * 0.046, H * 0.08), 40, 84);
      ox = Math.max(excl[1].r + W * 0.17, W * 0.645);
      oy = H * 0.5;
    }
    par.x = par.y = 0;
    setCam();
    R = Math.ceil((Math.hypot(W, H) / k) * 0.85);
    if (S.compact) R += R % 2;

    // Pre-filter visible floor lattice dots once per layout (10x faster floor draw at 6x CPU)
    floorPts = [];
    for (let i = -R; i <= R; i += 0.5) {
      for (let j = -R; j <= R; j += 0.5) {
        const q = P(i + 0.5, 0, j + 0.5);
        if (q[0] < -40 || q[0] > W + 40 || q[1] < -40 || q[1] > H + 40) continue;
        const fa = fadeAt(q[0], q[1]);
        if (fa < 0.015) continue;
        const major = i % 2 === 0 && j % 2 === 0;
        floorPts.push([i + 0.5, j + 0.5, major ? 1 : 0.55, major ? 1.9 : 1.3]);
      }
    }

    const pad = S.compact ? 12 : 22;
    const edge = S.compact ? pad : 70;
    const SP = 2;
    const cand = [];
    const RAD = S.stacked ? clamp(((L.t - top) / k) * 0.69, 6, 10) : R;
    const n2 = (i, j) => {
      const h = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453;
      return h - Math.floor(h);
    };
    for (let i = -R; i <= R; i += SP) {
      for (let j = -R; j <= R; j += SP) {
        const b = P(i, 0, j);
        const tp = P(i, 2 * T, j);
        const w = FOOT * k * 0.72;
        if (b[0] < pad + w || b[0] > W - edge - w || tp[1] < top + 24 || b[1] > (S.stacked ? L.t - 16 : H - 24)) continue;
        if (excl.some((e) => b[0] + w > e.l - pad * 1.5 && b[0] - w < e.r + pad * 1.5 && b[1] + 10 > e.t - pad * 2 && tp[1] < e.b + pad)) continue;
        const near =
          S.stacked || (S.compact && H < 430)
            ? 1
            : clamp(
                Math.min(...excl.map((e) => Math.hypot(Math.max(e.l - b[0], 0, b[0] - e.r), Math.max(e.t - b[1], 0, b[1] - e.b)))) / (W * 0.2),
                0,
                1
              );
        const dd = Math.hypot(i, j) / RAD;
        if (dd > 1 || n2(i * 3.1, j * 1.7) < 0.22 + (1 - near) * 0.38) continue;
        cand.push({ i, j, near });
      }
    }
    const HMAX = S.compact ? 12 : 20;
    const cx = cand.reduce((a, c) => a + c.i, 0) / Math.max(cand.length, 1);
    const cz = cand.reduce((a, c) => a + c.j, 0) / Math.max(cand.length, 1);
    const sig = Math.max(4, Math.sqrt(cand.length) * SP * 0.42);
    const reach = Math.max(...cand.map((c) => Math.hypot(c.i - cx, c.j - cz)), 1);
    const bh = BK.fp / 2;
    const fits = (c) => {
      const l = P(c.i - bh, 0, c.j + bh)[0];
      const rr = P(c.i + bh, 0, c.j - bh)[0];
      const t = P(c.i, BK.ridge, c.j)[1];
      const b = P(c.i + bh, 0, c.j + bh)[1];
      return l > pad && rr < W - edge && t > top + 30 && !excl.some((e) => rr > e.l - pad && l < e.r + pad && b > e.t - pad && t < e.b + pad);
    };
    const clear = cand.filter((c) => Math.hypot(c.i - cx, c.j - cz) <= reach * 0.8 && fits(c));
    const elig = [0.85, 0.6, 0.35].map((near) => clear.filter((c) => c.near >= near)).find((a) => a.length) || [];
    banks = [];
    const brand = rng(4821);
    if (elig.length) {
      let pick = elig.reduce((a, c) => (depth(c.i, c.j) < depth(a.i, a.j) ? c : a));
      while (pick && banks.length < (S.compact ? 2 : 3)) {
        banks.push({ i: pick.i, j: pick.j, x: pick.i, z: pick.j, bank: true, hot: 0, name: "Bank ••" + String(1000 + ((brand() * 9000) | 0)) });
        const far = elig.filter((c) => banks.every((b) => Math.hypot(c.i - b.i, c.j - b.j) >= (S.compact ? 5 : 7)));
        pick = far.length
          ? far.reduce((a, c) =>
              Math.min(...banks.map((b) => Math.hypot(c.i - b.i, c.j - b.j))) > Math.min(...banks.map((b) => Math.hypot(a.i - b.i, a.j - b.j))) ? c : a
            )
          : null;
      }
    }
    for (let n = cand.length - 1; n >= 0; n--) if (banks.some((b) => b.i === cand[n].i && b.j === cand[n].j)) cand.splice(n, 1);
    stacks = cand.map((c) => {
      const s = { i: c.i, j: c.j, x: c.i, z: c.j };
      let cap = 1;
      while (cap < HMAX) {
        const tp = P(c.i, (cap + 1) * T, c.j);
        if (tp[1] < top + 8 || excl.some((e) => tp[0] + FOOT * k > e.l - 8 && tp[0] - FOOT * k < e.r + 8 && tp[1] < e.b + 8 && P(c.i, 0, c.j)[1] > e.t - 8))
          break;
        cap++;
      }
      const d = Math.hypot(c.i - cx, c.j - cz) / sig;
      const shape = Math.pow(n2(c.i, c.j), 2.3) * (0.35 + 0.65 * Math.exp(-d * d));
      s.cap = Math.max(1, Math.min(cap, Math.round(2 + c.near * HMAX)));
      s.goal = clamp(Math.round(1 + shape * (HMAX - 1) * (0.25 + 0.75 * c.near)), 1, s.cap);
      return s;
    });
    stacks.forEach((s) => {
      if (banks.some((b) => Math.hypot(s.x - b.x, s.z - b.z) < 3 && depth(s.x, s.z) > depth(b.x, b.z))) {
        s.cap = Math.min(s.cap, 4);
        s.goal = Math.min(s.goal, s.cap);
      }
    });
    stacks = stacks.filter(
      (s) => !banks.some((b) => {
        const di = s.x - b.x;
        const dj = s.z - b.z;
        return Math.hypot(di, dj) < 2.9 && depth(s.x, s.z) < depth(b.x, b.z) && Math.abs(di * cs - dj * sn) < 1.5;
      })
    );
    const key = (i, j) => i + "," + j;
    const byKey = new Map(stacks.map((s) => [key(s.i, s.j), s]));
    const gone = new Set();
    stacks.forEach((s) => {
      const back = byKey.get(key(s.i - SP, s.j - SP));
      if (back && s.goal > 8 && !gone.has(s)) gone.add(back);
    });
    stacks = stacks.filter((s) => !gone.has(s));
    stacks.forEach((s) => {
      const back = byKey.get(key(s.i - SP, s.j - SP));
      if (back && !gone.has(back)) {
        s.cap = Math.min(s.cap, 8);
        s.goal = Math.min(s.goal, s.cap);
      }
    });
    const seats = stacks.map((s) => {
      const id = key(s.i, s.j);
      if (!book.has(id)) book.set(id, { id, addr: short4(rng(20261209 + s.i * 65536 + s.j)), b: s.goal });
      return book.get(id);
    });
    const keep = new Set();
    for (const a of [receipt?.d, receipt?.s]) {
      if (!a || a.bank) continue;
      if (!seats.includes(a)) {
        let best = -1;
        stacks.forEach((s, i) => {
          if (!keep.has(seats[i]) && (best < 0 || s.cap > stacks[best].cap)) best = i;
        });
        if (best >= 0) seats[best] = a;
      }
      keep.add(a);
    }
    stacks = stacks.map((s, i) => Object.assign(seats[i], s, { hot: 0, lift: 0, phase: 0 }));
    const all = [...stacks, ...banks];
    const md = Math.max(...all.map((s) => Math.hypot(s.x - cx, s.z - cz)), 1);
    all.forEach((s) => (s.dn = Math.hypot(s.x - cx, s.z - cz) / md));
    flyers = [];
    tags = [];
    hover = null;
    dirty = true;
    if (document.activeElement === keyBtn) choose(0);
    wake();
  };

  function prism(cx, cz, y0, y1, fT, fL, fR, stroke, lw, slabs, fp = FOOT, skip = 0) {
    const h = fp / 2;
    const x0 = cx - h, x1 = cx + h, z0 = cz - h, z1 = cz + h;
    const a = P(x0, y1, z0), b = P(x1, y1, z0), c = P(x1, y1, z1), d = P(x0, y1, z1);
    const e = P(x1, y0, z0), f = P(x1, y0, z1), g = P(x0, y0, z1);
    ctx.lineWidth = lw;
    ctx.strokeStyle = stroke;
    ctx.beginPath(); quad(ctx, g, f, c, d); ctx.fillStyle = fL; ctx.fill();
    ctx.beginPath(); quad(ctx, e, f, c, b); ctx.fillStyle = fR; ctx.fill();
    ctx.beginPath(); quad(ctx, a, b, c, d); ctx.fillStyle = fT; ctx.fill();
    ctx.beginPath();
    if (!skip) { quad(ctx, g, f, c, d); quad(ctx, e, f, c, b); quad(ctx, a, b, c, d); }
    else if (skip === 1) {
      ctx.moveTo(d[0], d[1]); ctx.lineTo(g[0], g[1]); ctx.lineTo(f[0], f[1]); ctx.lineTo(e[0], e[1]); ctx.lineTo(b[0], b[1]);
      ctx.moveTo(f[0], f[1]); ctx.lineTo(c[0], c[1]);
    } else {
      ctx.moveTo(g[0], g[1]); ctx.lineTo(d[0], d[1]); ctx.lineTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(e[0], e[1]);
      ctx.moveTo(d[0], d[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(b[0], b[1]);
      ctx.moveTo(c[0], c[1]); ctx.lineTo(f[0], f[1]);
    }
    ctx.stroke();
    if (slabs > 1) {
      ctx.beginPath();
      for (let n = 1; n < slabs; n++) {
        const y = y0 + ((y1 - y0) * n) / slabs;
        const p1 = P(x1, y, z0), p2 = P(x1, y, z1), p3 = P(x0, y, z1);
        ctx.moveTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.lineTo(p3[0], p3[1]);
      }
      ctx.lineWidth = lw * 0.75;
      ctx.globalAlpha = 0.32;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  function bank(b, g, lw) {
    const ink = rgb(col.ink), fT = rgb(col.top), fL = rgb(col.L), fR = rgb(col.R);
    const Y = (v) => v * g;
    const hc = b.hot;
    const warm = (c, t) => rgb(mix(c, col.ink, t));
    prism(b.x, b.z, 0, Y(BK.step), fT, fL, fR, ink, lw, 1, BK.fp + 0.12);
    prism(b.x, b.z, Y(BK.step), Y(BK.step * 2), fT, fL, fR, ink, lw, 1, BK.fp);
    const y0 = Y(BK.step * 2), y1 = Y(BK.eave), bw = BK.fp - 0.24, h = bw / 2, x1 = b.x + h, z1 = b.z + h;
    prism(b.x, b.z, y0, y1, fT, warm(col.L, 0.1), warm(col.R, 0.1), ink, lw, 1, bw);
    const N = 4, cw = (bw / N) * 0.42;
    ctx.lineWidth = lw * 0.8;
    ctx.strokeStyle = rgb(col.ink, 0.85);
    for (let n = 0; n < N; n++) {
      const u = ((n + 0.5) / N) * bw - h, a = u - cw / 2, c = u + cw / 2;
      ctx.beginPath(); quad(ctx, P(b.x + a, y0, z1), P(b.x + c, y0, z1), P(b.x + c, y1, z1), P(b.x + a, y1, z1)); ctx.fillStyle = fT; ctx.fill(); ctx.stroke();
      ctx.beginPath(); quad(ctx, P(x1, y0, b.z - a), P(x1, y0, b.z - c), P(x1, y1, b.z - c), P(x1, y1, b.z - a)); ctx.fillStyle = fT; ctx.fill(); ctx.stroke();
    }
    const e1 = Y(BK.eave + BK.ent), r1 = Y(BK.ridge), H2 = BK.fp / 2, X0 = b.x - H2, X1 = b.x + H2, Z0 = b.z - H2, Z1 = b.z + H2;
    prism(b.x, b.z, y1, e1, warm(col.top, hc), warm(col.L, hc), warm(col.R, hc), ink, lw, 1, BK.fp);
    ctx.lineWidth = lw;
    ctx.strokeStyle = ink;
    const face = (pts, c) => { ctx.beginPath(); quad(ctx, ...pts); ctx.fillStyle = c; ctx.fill(); ctx.stroke(); };
    face([P(X0, e1, Z0), P(X1, e1, Z0), P(X1, r1, b.z), P(X0, r1, b.z)], warm(col.top, hc));
    face([P(X0, e1, Z1), P(X1, e1, Z1), P(X1, r1, b.z), P(X0, r1, b.z)], warm(col.top, hc));
    const A = P(X1, e1, Z0), B = P(X1, e1, Z1), C = P(X1, r1, b.z);
    ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.lineTo(C[0], C[1]); ctx.closePath();
    ctx.fillStyle = warm(col.R, hc); ctx.fill(); ctx.stroke();
  }

  function floor(field) {
    const base = (col.dark ? 0.42 : 0.34) * field * (1 - p) * clamp(rise * 1.6, 0, 1);
    if (base <= 0) return;
    ctx.fillStyle = rgb(col.ink);
    for (let idx = 0; idx < floorPts.length; idx++) {
      const pt = floorPts[idx];
      const q = P(pt[0], 0, pt[1]);
      if (q[0] < -4 || q[0] > W + 4 || q[1] < -4 || q[1] > H + 4) continue;
      const a = fadeAt(q[0], q[1]) * base;
      if (a < 0.02) continue;
      ctx.globalAlpha = a * pt[2];
      const s = pt[3];
      ctx.fillRect(q[0] - s / 2, q[1] - s / 2, s, s);
    }
    ctx.globalAlpha = 1;
  }

  const pathAt = (f, u) => {
    const s = f.s, d = f.d, y0 = f.y0, y1 = f.y1;
    return [s.x + (d.x - s.x) * u, y0 + (y1 - y0) * u + f.peak * 4 * u * (1 - u) + f.lift * (1 - u) ** 3, s.z + (d.z - s.z) * u];
  };
  function trail(f) {
    const a = f.land ? io(clamp((clock - f.land) / 0.6, 0, 1)) : 0;
    const b = f.land ? 1 : f.u;
    if (b - a < 0.01) return;
    ctx.beginPath();
    for (let n = 0; n <= 28; n++) {
      const u = a + ((b - a) * n) / 28;
      const q = pathAt(f, io(u));
      const s = P(q[0], q[1] + T / 2, q[2]);
      n ? ctx.lineTo(s[0], s[1]) : ctx.moveTo(s[0], s[1]);
    }
    ctx.strokeStyle = rgb(col.ink, 0.5);
    ctx.lineWidth = 1;
    if (f.kind !== "chain") ctx.setLineDash([4, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  function ghost(f) {
    const a = f === first ? 1 - io(f.u) : 1 - clamp((clock - f.t0) / 0.9, 0, 1);
    if (a <= 0 || f.s.bank) return;
    const h = FOOT / 2, x0 = f.s.x - h, x1 = f.s.x + h, z0 = f.s.z - h, z1 = f.s.z + h, y0 = f.y0, y1 = f.y0 + T;
    const A = P(x0, y1, z0), B = P(x1, y1, z0), C = P(x1, y1, z1), D = P(x0, y1, z1);
    const E = P(x1, y0, z0), F = P(x1, y0, z1), G = P(x0, y0, z1);
    ctx.globalAlpha = a;
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = rgb(col.ink, 0.7);
    ctx.lineWidth = 1;
    ctx.beginPath();
    quad(ctx, A, B, C, D);
    ctx.moveTo(B[0], B[1]); ctx.lineTo(E[0], E[1]); ctx.lineTo(F[0], F[1]); ctx.lineTo(G[0], G[1]); ctx.lineTo(D[0], D[1]);
    ctx.moveTo(F[0], F[1]); ctx.lineTo(C[0], C[1]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }

  let placed = [];
  const roof = (x, y, z) => {
    const e = clamp(5.5 / k, 0.05, 0.12);
    return [P(x - e, y, z - e), P(x + e, y, z - e), P(x + e, y, z + e), P(x - e, y, z + e)];
  };
  function chip(x, y, c, t, o = null, mark = null, reach = 1) {
    if (t <= 0) return;
    const mob = S.compact;
    const M = mob ? CHIP.m : CHIP.d;
    const sz = chipSize(ctx, c, mob);
    const ax = chipAxes(P);
    const at = (si) => chipPlace(x, y, si, sz, ax, M.lead * reach, M.run);
    const free = (r) =>
      r.lx >= 8 &&
      r.lx + r.w <= W - (mob ? 10 : 64) &&
      r.ly >= (mob ? top : top - 16) &&
      r.ly + r.h <= H - 8 &&
      !placed.some((q) => r.lx < q.lx + q.w + 6 && r.lx + r.w + 6 > q.lx && r.ly < q.ly + q.h + 6 && r.ly + r.h + 6 > q.ly);
    let si = o && o.slot != null ? o.slot : -1;
    if (si < 0 || !free(at(si))) {
      const coversBank = (r) =>
        banks.some((b) => {
          const [bx, by] = P(b.x, BK.ridge, b.z);
          return r.lx < bx + k && r.lx + r.w > bx - k && r.ly < by + k && r.ly + r.h > by - k * 0.4;
        });
      si = CHIP_SLOTS.findIndex((_, i) => {
        const r = at(i);
        return free(r) && (!mob || !coversBank(r));
      });
      if (si < 0 && mob) si = CHIP_SLOTS.findIndex((_, i) => free(at(i)));
      if (si < 0) {
        if (o || mob) return;
        si = 0;
      }
      if (o) o.slot = si;
    }
    const r = at(si);
    placed.push(r);
    drawChip(ctx, { r, c, t, col, dpr: DPR, mob, mark });
  }
  function rim(s, y, lw, a = 1) {
    const h = FOOT / 2, x = s.x, z = s.z;
    ctx.beginPath();
    quad(ctx, P(x - h, y, z - h), P(x + h, y, z - h), P(x + h, y, z + h), P(x - h, y, z + h));
    ctx.strokeStyle = rgb(col.ink, a);
    ctx.lineWidth = lw;
    ctx.setLineDash([3, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  const topOf = (s) => (s.bank ? BK.ridge : visible(s) * T);
  const KILL = 0.32;

  function draw() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.lineJoin = "round";
    const field = first?.edge ? clamp(1 - Math.hypot(offset.x, offset.y) / (k * 2), 0, 1) : 1;
    if (field) floor(field);
    const items = stacks.map((s) => ({ d: depth(s.x, s.z), s }));
    banks.forEach((b) => items.push({ d: depth(b.x, b.z), b }));
    flyers.forEach((f) => {
      if (!f.land) {
        const q = pathAt(f, io(f.u));
        f.q = q;
        items.push({ d: depth(q[0], q[2]) + 0.3, f });
      }
    });
    items.sort((a, b) => a.d - b.d);
    const ink = rgb(col.ink), bg = rgb(col.bg), fT = rgb(col.top), fL = rgb(col.L), fR = rgb(col.R);
    for (const it of items) {
      if (!field && !it.f) continue;
      if (it.b) {
        const b = it.b;
        const m = field * clamp(rise * 1.7 - b.dn * 0.7, 0, 1);
        const c = clamp(p * 2.1 - (1 - b.dn) * 0.9, 0, 1);
        const g = o3(m) * (1 - io(c));
        if (g > 0.001) bank(b, g, b === hover ? 1.75 : 1);
      } else if (it.s) {
        const s = it.s;
        const m = first && (s === first.s || s === first.d) ? field : clamp(rise * 1.7 - s.dn * 0.7, 0, 1) * field;
        const c = clamp(p * 2.1 - (1 - s.dn) * 0.9, 0, 1);
        let g = o3(m) * (1 - io(c));
        if (g <= 0.001) continue;
        const n = visible(s);
        const lw = s === hover ? 1.75 : 1;
        if (!n) {
          rim(s, 0, lw, g);
          continue;
        }
        const q = m < 1 && c === 0 ? Math.ceil(n * o3(m)) / n : g;
        const hgt = n * T * q;
        g = q;
        if (s.lift > 0) {
          const base = hgt - T * g, y = base + gap(s) * g, inked = s.lift;
          if (n > 1) prism(s.x, s.z, 0, base, fT, fL, fR, ink, 1, n - 1);
          else rim(s, 0, 1, inked);
          prism(s.x, s.z, y, y + T * g, rgb(mix(col.top, col.ink, inked)), rgb(mix(col.L, col.ink, inked)), rgb(mix(col.R, col.ink, inked)), rgb(mix(col.ink, col.bg, inked * 0.75)), 1, 1);
        } else if (s.hot > 0 && n > 1) {
          prism(s.x, s.z, 0, hgt - T * g, fT, fL, fR, ink, lw, n - 1, FOOT, 1);
          const hc = s.hot, ym = hgt - T * g, h = FOOT / 2, sm = o3(1 - hc);
          prism(s.x, s.z, ym, hgt, rgb(mix(col.top, col.ink, hc)), rgb(mix(col.L, col.ink, hc)), rgb(mix(col.R, col.ink, hc)), rgb(mix(col.ink, col.bg, hc * 0.85)), lw, 1, FOOT, 2);
          const sa = P(s.x + h, ym, s.z - h), sb = P(s.x + h, ym, s.z + h), sc = P(s.x - h, ym, s.z + h);
          ctx.beginPath(); ctx.moveTo(sa[0], sa[1]); ctx.lineTo(sb[0], sb[1]); ctx.lineTo(sc[0], sc[1]);
          ctx.lineWidth = lw * (1 - 0.25 * sm);
          ctx.strokeStyle = rgb(col.ink, 1 - 0.68 * sm);
          ctx.stroke();
        } else {
          prism(s.x, s.z, 0, hgt, s.hot > 0 ? rgb(mix(col.top, col.ink, s.hot)) : fT, fL, fR, ink, lw, n);
        }
        if (receipt?.d === s && p < 0.5 && !flyers.some((f) => f.s === s && !f.land)) {
          ctx.beginPath();
          quad(ctx, ...roof(s.x, hgt + gap(s) * g, s.z));
          ctx.strokeStyle = Math.max(s.hot, s.lift) > 0.5 ? bg : ink;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      } else {
        const f = it.f, q = f.q, u = io(f.u);
        const solid = f.kind === "chain" ? 1 : f.kind === "mint" ? u : f.kind === "burn" ? 1 - u : 0;
        const a = (f.s.bank ? clamp(f.u / 0.12, 0, 1) : 1) * (f.d.bank ? clamp((1 - f.u) / 0.12, 0, 1) : 1);
        ctx.globalAlpha = a;
        const fill = rgb(mix(col.bg, col.ink, solid));
        prism(q[0], q[2], q[1], q[1] + T, fill, fill, fill, solid > 0.5 ? rgb(mix(col.bg, col.ink, 0.25)) : ink, 1, 1);
        if (solid < 0.5) {
          const c = P(q[0], q[1] + T, q[2]);
          ctx.globalAlpha = a * (1 - solid * 2);
          ctx.fillStyle = ink;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.font = `500 ${Math.round(clamp(k * 0.2, 9, 13))}px "Geist Mono",ui-monospace,monospace`;
          ctx.fillText("$", c[0], c[1] + 0.5);
          ctx.textAlign = "start";
        }
        ctx.globalAlpha = 1;
      }
    }
    flyers.forEach((f) => {
      trail(f);
      if (field) ghost(f);
      if (field && f === first && !f.land) rim(f.d, f.y1 + T, 1, 1 - io(f.u));
    });
    placed = excl.map((e) => ({ lx: e.l, ly: e.t, w: e.r - e.l, h: e.b - e.t }));
    if (!hover && selected && document.activeElement === keyBtn && p < 0.02) {
      const a = P(selected.x, topOf(selected), selected.z);
      ctx.beginPath(); ctx.arc(...a, k * (selected.bank ? 1.1 : 0.67), 0, Math.PI * 2); ctx.lineWidth = 2; ctx.strokeStyle = ink; ctx.stroke();
    }
    if (hover && p < 0.02) {
      const y = topOf(hover) + gap(hover);
      const a = P(hover.x, y, hover.z);
      const focus = document.activeElement === keyBtn;
      const u = REDUCED || focus ? 1 : o3(clamp((clock - hoverAt) / 0.21, 0, 1));
      ctx.beginPath(); ctx.arc(a[0], a[1], k * (hover.bank ? 1.1 : 0.67) + 5 * (1 - u), 0, Math.PI * 2);
      ctx.lineWidth = focus ? 2 : 1;
      ctx.strokeStyle = rgb(col.ink, u);
      ctx.stroke();
      const tag = preview && (hover.bank || hover.b) ? "send" : "";
      chip(
        ...a,
        hover.bank ? { head: hover.name, tag, sub: "USD · wires & ACH" } : { head: hover.addr, tag, sub: `${balance(hover)} · USDC` },
        REDUCED ? 1 : clamp((clock - hoverAt) / 0.3, 0, 1),
        null,
        hover.bank ? null : roof(hover.x, y, hover.z),
        hover.bank ? 1.7 : 1.28
      );
    }
    if (declined && p < 0.02) {
      const s = declined.s;
      rim(s, topOf(s) + gap(s), 2);
    }
    if (signature && reserved && p < 0.02) {
      const { s } = reserved;
      const { x, y, end } = signature;
      const q = P(s.x, topOf(s), s.z);
      const f = io(clamp(1 - (end - clock) / 0.17, 0, 1));
      if (!S.stacked && q[0] > x + 10) {
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (q[0] - x) * f, y + (q[1] - y) * f);
        ctx.strokeStyle = ink; ctx.lineWidth = 1.5; ctx.stroke();
      }
      rim(s, topOf(s), 1.9, f);
    }
    for (const t of tags) {
      const age = clock - t.t0;
      const a =
        (REDUCED ? 1 : Math.min(1, age / 0.42) * (1 - clamp((age - 1.6) / 0.45, 0, 1))) *
        (t.kill == null ? 1 : 1 - io(clamp((clock - t.kill) / KILL, 0, 1)));
      const yy = t.kill == null ? (t.yy = topOf(t.s)) : t.yy;
      const q = P(t.s.x, yy, t.s.z);
      chip(q[0], q[1], t.c, a * (1 - p * 3), t, t.s.bank ? null : roof(t.s.x, yy, t.s.z), t.s.bank ? 1.6 : 1);
    }
  }

  const AMT = () => {
    const r = Math.random();
    return r < 0.5 ? 25 + Math.random() * 975 : r < 0.85 ? 1000 + Math.random() * 9000 : 10000 + Math.random() * 90000;
  };
  const busy = (s) => flyers.some((f) => !f.land && (f.s === s || f.d === s));
  const weighted = (arr, w) => {
    const t = arr.reduce((a, x) => a + w(x), 0);
    let r = Math.random() * t;
    for (const x of arr) {
      r -= w(x);
      if (r <= 0) return x;
    }
    return arr[arr.length - 1];
  };
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const pickR = (a) => a[(Math.random() * a.length) | 0];
  const give = (x) => Math.pow(Math.max(0.25, x.b - x.goal + 1.5), 1.6);
  const need = (x) => Math.max(0.15, x.goal - x.b + 1.5);

  function pair(from, mine, force, preferred) {
    const lim = S.compact ? 8 : 11;
    const reach = S.compact ? 10 : 16;
    const r = Math.random();
    const free = (x) =>
      x !== reserved?.s &&
      x !== reserved?.d &&
      !busy(x) &&
      (!x.lift || x === from || x === preferred?.s) &&
      x !== preview?.s &&
      x !== preview?.d &&
      (mine || receipt?.d !== x);
    if (!stacks.length || (from && !free(from)) || (mine && flyers.some((f) => f.mine && !f.land))) return;
    if (from && !from.bank && !from.b) {
      const donors = stacks.filter((x) => x.b && free(x) && dist(x, from) <= lim);
      const s = donors.includes(preferred?.s) ? preferred.s : donors.includes(receipt?.d) ? receipt.d : pickR(donors);
      return s && { s, d: from, kind: "chain" };
    }
    let kind = force || (from ? (from.bank ? "mint" : "chain") : mine || !banks.length ? "chain" : r < 0.58 ? "chain" : r < 0.74 ? "mint" : r < 0.9 ? "burn" : "wire");
    const ready = banks.filter(free);
    if (kind === "wire" && ready.length < 2) kind = "mint";
    const sources = stacks.filter((x) => x.b >= 2 && free(x) && (!mine || x !== receipt?.d));
    const s = from || (["mint", "wire"].includes(kind) ? pickR(ready) : weighted(sources, give));
    if (!s) return;
    const fiat = kind === "burn" || kind === "wire";
    const dsts = fiat
      ? ready.filter((x) => x !== s && (kind === "wire" || dist(x, s) <= reach))
      : stacks.filter((x) => x !== s && x.b < x.cap && free(x) && dist(x, s) <= (s.bank ? reach : lim));
    if (mine && s === receipt?.d && dsts.length > 1) {
      const back = dsts.indexOf(receipt.s);
      if (back >= 0) dsts.splice(back, 1);
    }
    const d = dsts.includes(preferred?.d) ? preferred.d : fiat ? pickR(dsts) : weighted(dsts, need);
    return d && { s, d, kind };
  }
  function arc(s, d, ys, yd) {
    const mid = P((s.x + d.x) / 2, (ys + yd) / 2, (s.z + d.z) / 2);
    const room = (mid[1] - top - 26) / (cp * k);
    return clamp(Math.max(1.4, dist(s, d) * 0.3) + Math.max(0, yd - ys) * 0.6, 0.6, Math.max(0.6, room));
  }
  function send(from, mine, force, amt, route = pair(from, mine, force)) {
    if (!route) return;
    const { s, d, kind } = route;
    if (busy(s) || busy(d) || (!s.bank && !s.b) || (!d.bank && d.b >= d.cap)) return;
    const lift = gap(s);
    if (!s.bank) {
      s.b--;
      s.hot = s.phase = s.lift = 0;
    }
    const ys = topOf(s), yd = topOf(d), dd = dist(s, d);
    const f = {
      s, d, kind, lift, y0: ys, y1: yd,
      peak: arc(s, d, ys, yd),
      dur: REDUCED ? 0 : (kind === "chain" ? 0.8 : 1.15) + dd * 0.055,
      t0: clock, u: 0,
      amt: amt || (mine && s === receipt?.d ? receipt.amt : AMT()),
      mine,
    };
    if (REDUCED) {
      land(f);
      dirty = true;
      wake();
      return f;
    }
    flyers.push(f);
    wake();
    return f;
  }
  function land(f) {
    if (f.land) return;
    const { s, d } = f;
    f.u = 1;
    if (!d.bank) d.b++;
    d.hot = REDUCED ? 0 : 1;
    f.land = clock || Number.EPSILON;
    if (f.mine) receipt = { s, d, amt: f.amt };
    else if (reserved) return;
    const amt = f.amt.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const c =
      f.kind === "chain"
        ? { head: `+${amt}`, unit: "USDC", tag: f.mine ? "your tx" : "from", sub: f.mine ? "confirmed" : s.addr }
        : f.kind === "mint"
          ? { head: `+${amt}`, unit: "USDC", tag: f.mine ? "your tx" : "mint", sub: f.mine ? "minted from USD" : s.name }
          : f.kind === "burn"
            ? { head: `+${amt}`, unit: "USD", tag: "redeem", sub: s.addr }
            : { head: `+${amt}`, unit: "USD", tag: Math.random() < 0.5 ? "wire" : "ach", sub: s.name };
    const cap = S.compact ? 1 : 3;
    if (REDUCED) {
      tags = tags.filter((t) => t.s !== d && clock - t.t0 < 2);
      while (tags.length >= cap) tags.pop();
    } else {
      tags.forEach((t) => {
        if (t.kill == null && (t.s === d || clock - t.t0 >= 2)) t.kill = clock;
      });
      for (let l = tags.filter((t) => t.kill == null); l.length >= cap; l = tags.filter((t) => t.kill == null)) {
        const last = l.find((t) => !t.mine);
        if (!last && !f.mine) return;
        (last || l.at(-1)).kill = clock;
      }
    }
    if (f.mine) receipt.c = c;
    const tag = { s: d, t0: clock, c, mine: f.mine };
    if (f.mine) tags.unshift(tag);
    else tags.push(tag);
    if (f.mine && document.activeElement === keyBtn) {
      selected = d;
      describe(d);
    }
  }
  function step(dt) {
    for (const f of flyers) {
      if (!f.land) {
        f.u = clamp((clock - f.t0) / f.dur, 0, 1);
        if (f.u >= 1) land(f);
      }
    }
    flyers = flyers.filter((f) => !f.land || clock - f.land < 0.9);
    tags = tags.filter((t) => clock - t.t0 < 2.2 && (t.kill == null || clock - t.kill < KILL));
    stacks.forEach((s) => {
      if (s.hot > 0) s.hot = Math.max(0, s.hot - dt / 1.1);
    });
    banks.forEach((s) => {
      if (s.hot > 0) s.hot = Math.max(0, s.hot - dt / 1.1);
    });
    if (hover && !preview && !busy(hover)) preview = pair(hover, true);
    for (const s of stacks) {
      const up = declined?.s === s && s.b && clock - declined.at < 0.13;
      if (!up && !s.lift) continue;
      s.phase = clamp((s.phase || 0) + dt * (up ? 4.3 : -5.6), 0, 1);
      s.lift = io(s.phase);
    }
    if (S.paused || reserved || flyers.some((f) => f.mine && !f.land)) nextAt = clock + 0.5;
    else if (rise >= 1 && p < 0.02 && clock >= nextAt && flyers.filter((f) => !f.land).length < 3) {
      send();
      nextAt = clock + 0.5 + Math.random() * 0.9 * spread;
    }
  }

  function openAt(cx, cy, edge) {
    if (REDUCED || S.paused || !stacks.length) return;
    let best = Infinity, route;
    for (const s of stacks) {
      for (const d of stacks) {
        if (s === d || s.b < 2 || d.b >= d.cap || dist(s, d) > (S.compact ? 6 : 8)) continue;
        const a = P(s.x, topOf(s), s.z);
        const b = P(d.x, topOf(d) + T, d.z);
        const score = Math.hypot((a[0] + b[0]) / 2 - cx, (a[1] + b[1]) / 2 - k * 1.5 - cy) + Math.abs(a[1] - b[1]) * 0.6 + Math.abs(b[0] - a[0] - 4 * k) * 0.5;
        if (score < best) {
          best = score;
          route = { s, d, kind: "chain" };
        }
      }
    }
    if (!route) return;
    first = send(null, false, "chain", null, route);
    if (!first) return;
    first.dur = 1.9;
    first.t0 = clock - 0.36 * first.dur;
    Object.assign(first, { cx, cy, edge });
    const all = [...stacks, ...banks];
    const near = (s) => Math.min(dist(s, first.s), dist(s, first.d));
    const far = Math.max(...all.map(near), 1);
    for (const s of all) s.dn = near(s) / far;
    wake();
  }
  function project() {
    if (!first || first.land || !first.edge) {
      if (first) first.edge = null;
      offset.x = offset.y = 0;
      return;
    }
    offset.x = offset.y = 0;
    const q = pathAt(first, io(first.u));
    const a = P(q[0], q[1] + T, q[2]);
    const dx = first.cx - a[0], dy = first.cy - a[1];
    const t = clamp((first.edge.r - k * 0.45) / Math.max(1, Math.hypot(dx, dy) * 1.6), 0, 1);
    const hold = 1 - t * t * (3 - 2 * t);
    offset.x = dx * hold;
    offset.y = dy * hold;
    if (t === 1) first.edge = null;
  }

  const hit = (mx, my) => {
    let best = null, bd = -1e9;
    for (const s of stacks) {
      const h = FOOT / 2;
      const l = P(s.x - h, 0, s.z + h)[0], r = P(s.x + h, 0, s.z - h)[0];
      const t = P(s.x - h, topOf(s), s.z - h)[1], b = P(s.x + h, 0, s.z + h)[1];
      if (mx >= l - 4 && mx <= r + 4 && my >= t - 4 && my <= b + 4) {
        const d = depth(s.x, s.z);
        if (d > bd) { bd = d; best = s; }
      }
    }
    for (const s of banks) {
      const h = BK.fp / 2;
      const l = P(s.x - h, 0, s.z + h)[0], r = P(s.x + h, 0, s.z - h)[0];
      const t = P(s.x, BK.ridge, s.z)[1] - 4, b = P(s.x + h, 0, s.z + h)[1];
      if (mx >= l && mx <= r && my >= t && my <= b) {
        const d = depth(s.x, s.z);
        if (d > bd) { bd = d; best = s; }
      }
    }
    return best;
  };
  function aim(s) {
    if (hover === s) return;
    hover = s;
    hoverAt = clock;
    preview = null;
    dirty = true;
    if (s) preview = pair(s, true);
    cv.classList.toggle("over", !!s);
    document.documentElement.classList.toggle("over-cell", !!s);
    wake();
  }
  function cancelLift() {
    press = null;
    aim(null);
  }
  function release() {
    const account = hover, preferred = preview;
    cancelLift();
    if (!account) return;
    declined = null;
    dirty = true;
    const path = pair(account, true, null, preferred);
    const status = $("ledgerStatus");
    if (path && send(path.s, true, null, null, path)) {
      status.textContent = "";
      return;
    }
    status.replaceChildren("No free account nearby");
    const mark = (declined = { s: account, at: clock });
    wake();
    setTimeout(() => {
      if (declined === mark) {
        declined = null;
        dirty = true;
        wake();
      }
    }, 420);
  }
  const target = (e) => (p < 0.02 && !first?.edge ? hit(e.offsetX, e.offsetY) : null);
  const moved = (x, y) => press && Math.hypot(x - press.x, y - press.y) > 9;
  cv.addEventListener("pointermove", (e) => {
    if (press) {
      if (moved(e.clientX, e.clientY)) cancelLift();
      return;
    }
    if (e.pointerType !== "touch" && document.activeElement !== keyBtn) aim(target(e));
  });
  cv.addEventListener("pointerdown", (e) => {
    if (!e.isPrimary || e.button !== 0) { cancelLift(); return; }
    if (document.activeElement === keyBtn) keyBtn.blur();
    const s = target(e);
    aim(s);
    if (s) press = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  cv.addEventListener("pointerup", (e) => {
    if (!press || press.id !== e.pointerId) return;
    if (moved(e.clientX, e.clientY) || p >= 0.02) cancelLift();
    else release();
  });
  for (const type of ["pointerleave", "pointercancel", "lostpointercapture"]) {
    cv.addEventListener(type, () => document.activeElement !== keyBtn && cancelLift());
  }
  addEventListener("blur", cancelLift);
  addEventListener("touchstart", (e) => e.touches.length > 1 && cancelLift(), { passive: true });
  addEventListener("touchmove", (e) => {
    const t = e.touches[0];
    if (t && moved(t.clientX, t.clientY)) cancelLift();
  }, { passive: true });
  if (FINE && !REDUCED) {
    addEventListener("pointermove", (e) => {
      if (hover || S.paused) return;
      par.tx = (e.clientX / innerWidth - 0.5) * 2;
      par.ty = (e.clientY / innerHeight - 0.5) * 2;
    }, { passive: true });
  }

  function describe(s) {
    keyBtn.setAttribute("aria-label", s.bank ? `Send, ${s.name}, USD` : `${s.b ? "Send" : "Receive"}, ${s.addr}, ${balance(s)}, USDC`);
  }
  function choose(dir) {
    const cells = [...stacks, ...banks].sort((a, b) => P(a.x, 0, a.z)[0] - P(b.x, 0, b.z)[0]);
    if (!cells.length) return;
    const i = cells.indexOf(selected);
    selected = i < 0 ? (cells.includes(receipt?.d) ? receipt.d : cells.find((s) => s.b && !busy(s)) || cells[0]) : cells[(i + dir + cells.length) % cells.length];
    aim(selected);
    describe(selected);
  }
  keyBtn.addEventListener("focus", () => choose(0));
  keyBtn.addEventListener("blur", cancelLift);
  keyBtn.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      choose(e.key === "ArrowLeft" ? -1 : 1);
    }
    if (e.key === "Escape") cancelLift();
  });
  keyBtn.addEventListener("click", () => {
    if (p >= 0.02) return;
    choose(0);
    release();
  });

  function takeRoof() {
    for (const f of flyers) if (!f.land && (f.mine || f === first)) land(f);
    offset.x = offset.y = 0;
    const s = receipt?.d || first?.d || stacks.find((a) => a.b && !busy(a)) || stacks[0];
    if (!s || !stacks.includes(s)) return;
    const h = FOOT / 2, x = s.x, z = s.z, y = topOf(s);
    return [P(x - h, y, z - h), P(x + h, y, z - h), P(x + h, y, z + h), P(x - h, y, z + h)];
  }
  S.carry.take = takeRoof;
  let away = false;
  S.carry.home = (home) => {
    if (!home) { away = true; return; }
    if (!away) return;
    away = false;
    if (!receipt || !stacks.includes(receipt.d)) return;
    tags = tags.filter((t) => !t.mine).slice(0, S.compact ? 0 : 2);
    tags.unshift({ s: receipt.d, c: receipt.c, t0: clock, mine: true });
    dirty = true;
    wake();
  };

  const TXQ = [];
  anim.ticker.add((t, dtm) => {
    if (document.hidden) return false;
    const dt = Math.min(dtm / 1000, 0.05);
    clock += dt;
    if (signature && clock >= signature.end) post();
    const live = scrollY < foldH;
    if (!live) return false;
    if (!reserved && TXQ.length && rise >= 1 && p < 0.02) {
      const a = TXQ.shift();
      if (!send(null, true, null, a)) TXQ.unshift(a);
      dirty = true;
    }
    if (REDUCED) {
      if (dirty) {
        setCam();
        draw();
        dirty = false;
      }
      return false;
    }
    const animating =
      !S.paused ||
      flyers.length > 0 ||
      tags.length > 0 ||
      !!signature ||
      !!declined ||
      (hover && clock - hoverAt < 0.35) ||
      rise < 1 ||
      stacks.some((s) => s.hot > 0 || s.lift > 0) ||
      banks.some((b) => b.hot > 0) ||
      TXQ.length > 0;
    if (!animating && !dirty) return false;
    if (!S.paused && !reserved && !hover && !press && !p && !flyers.some((f) => f.mine && !f.land)) {
      par.x += (par.tx - par.x) * 0.05;
      par.y += (par.ty - par.y) * 0.05;
    }
    setCam();
    step(dt);
    project();
    draw();
    dirty = false;
    return animating;
  });

  ST.create({
    trigger: "#fold",
    start: "top top",
    end: "bottom top",
    onUpdate: (s) => {
      const was = p;
      p = s.progress;
      dirty = true;
      if (p >= 0.02 && hover) cancelLift();
      if ((was < 0.02) !== (p < 0.02)) keyBtn.tabIndex = p >= 0.02 ? -1 : 0;
      wake();
    },
  });
  if (!REDUCED) {
    anim.to("#hbot", { opacity: 0, y: -30, ease: "none", scrollTrigger: { trigger: "#fold", start: "top top", end: "45% top", scrub: true } });
  }

  // ---------- The Letter Composer ----------
  const msg = $("msg"), form = $("txform"), bar = form.querySelector(".txbar"), barBtn = bar.querySelector(".btn"), sendLabel = $("sendLabel"), root = document.documentElement;
  const hleft = $("hleft"), letter = $("letter"), lsub = $("ltSub"), lbody = $("ltBody"), lto = $("ltTo"), lx = $("ltX"), live = $("ltLive");
  const COPY = ".hleft>.hey,.hleft>.state,.hleft>.lede";
  const ADDR = "achaval.lucas@gmail.com";
  const SUBJ = `${GREET()} Lucas`;
  msg.placeholder = msg.placeholder.replace(/^gm\b/, GREET());
  lsub.placeholder = SUBJ;
  const PH = msg.placeholder;
  const MAC = /Mac|iPhone|iPad/.test(navigator.platform);
  const KEY = MAC ? "⌘↵" : "Ctrl ↵";
  const HINT = FINE ? `${KEY} opens your mail app` : "Opens in your mail app";
  const SIGNED = FINE ? "Signed ✓ · click to reopen it" : "Signed ✓ · tap to reopen it";
  // The page can't know that a mail was sent, only that it lost focus to something: [the bar, a narrow bar, a screen reader]
  const MAIL = {
    opening: ["Opening your mail app…", "Opening mail…", "Signed. Opening your mail app."],
    opened: ["Opened in your mail app", "Opened in mail", "Opened in your mail app. If it isn’t there, Gmail, Outlook and Copy are after the button."],
    stuck: ["Didn’t open? Use these ↓", "Use these ↓", "If your mail app didn’t open, Gmail, Outlook and Copy are after the button. Your letter is saved."],
  };
  const DOOR = "↵ to write to Lucas";
  if (!FINE) {
    lx.textContent = "close";
    lx.setAttribute("aria-label", "Close. The draft stays");
  }
  $("ltKeys").textContent = `${MAC ? "Command" : "Control"} Enter signs and opens it in your mail app. Escape closes it; the draft stays.`;
  const ls = {
    get: (k) => {
      try { return localStorage.getItem(k) || ""; } catch { return ""; }
    },
    set: (k, v) => {
      try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch {}
    },
  };
  let draft = ls.get("lt-draft");
  let subject = ls.get("lt-sub") || SUBJ;
  let signed = ls.get("lt-sent") === "1" && !!draft;
  let mail = "", watch = null;
  let isOpen = false, busyC = false, nudgeT = 0, openTl = null;
  const save = () => {
    draft = lbody.value;
    subject = lsub.value;
    ls.set("lt-draft", draft);
    ls.set("lt-sub", subject.trim() === SUBJ ? "" : subject);
  };
  const edited = () => {
    if (signed) { signed = false; ls.set("lt-sent", ""); }
  };
  const flatten = (t) => t.replace(/\s*\n\s*/g, " ↵ ");
  const encoder = new TextEncoder();
  const byte = (x) => x.toString(16).padStart(2, "0");

  function register(el, values, animate) {
    if (el.textContent === values.join("")) return;
    if (!el.children.length) el.textContent = "";
    values.forEach((v, i) => {
      const cell = el.children[i] || el.appendChild(document.createElement("i"));
      if (cell.textContent === v) return;
      cell.textContent = v;
      if (animate && !REDUCED && !S.paused) cell.animate([{ color: "var(--ink)" }, {}], { duration: 210 });
    });
    while (el.children.length > values.length) el.lastElementChild.remove();
  }
  const calldata = (typing = false) => {
    const b = encoder.encode(draft);
    const gas = num(21000 + b.reduce((a, x) => a + (x ? 16 : 4), 0));
    register($("calldata"), ["0x", ...[...b.slice(0, 12)].map(byte), b.length > 12 ? "…" : ""], typing);
    register($("gasEst"), [...gas], typing);
    form.classList.toggle("typing", (b.length > 0 && !signed) || isOpen);
  };
  const fitPrompt = () => {
    const columns = msg.clientWidth / (parseFloat(getComputedStyle(msg).fontSize) * 0.61);
    const fit = (full, short) => (full.length <= columns ? full : short);
    msg.placeholder = isOpen ? fit(HINT, fit("Opens mail", "")) : mail ? fit(...MAIL[mail]) : signed ? fit(SIGNED, "Signed ✓") : FINE && msg.matches(":focus-visible") ? fit(DOOR, "↵ to write") : fit(PH, SUBJ + "…");
  };
  const toBar = () => {
    msg.value = signed ? "" : flatten(draft);
    fitPrompt();
  };
  const setMail = (state) => {
    watch?.abort();
    mail = state;
    form.dataset.mail = state;
    live.textContent = state ? MAIL[state][2] : "";
  };
  msg.readOnly = true;
  if (window.ResizeObserver) new ResizeObserver(fitPrompt).observe(msg);
  const grow = (el) => {
    const prev = el.style.height;
    const end = el.selectionEnd === el.value.length;
    el.style.height = "auto";
    const next = el.scrollHeight + "px";
    el.style.height = next;
    if (end) el.scrollTop = el.scrollHeight;
    return prev !== next;
  };
  const mask = (on, hRect) => {
    const h = hRect || hero.getBoundingClientRect();
    if (!on) {
      cv.style.setProperty("--mx", "0px");
      cv.style.setProperty("--mt", h.height + 160 + "px");
      return;
    }
    const l = letter.getBoundingClientRect();
    cv.style.setProperty("--mx", S.stacked ? "100vw" : l.right - h.left + 40 + "px");
    cv.style.setProperty("--mt", l.top - h.top - 20 + "px");
  };
  const paper = $("hbot");
  let glide;
  function movePaper(change) {
    if (REDUCED || !paper.animate) return change();
    const y = bar.getBoundingClientRect().top;
    glide?.cancel();
    change();
    const dy = y - bar.getBoundingClientRect().top;
    if (Math.abs(dy) > 1) glide = paper.animate([{ translate: "0 " + dy + "px" }, { translate: "none" }], { duration: 280, easing: "cubic-bezier(.2,.8,.2,1)" });
  }
  const fitPaper = (preHero, prePadTop, prePadBot) => {
    const v = window.visualViewport;
    const r = preHero || hero.getBoundingClientRect();
    const pt = prePadTop ?? parseFloat(getComputedStyle(hero).paddingTop);
    const pb = prePadBot ?? parseFloat(getComputedStyle(hero).paddingBottom);
    const tp = v?.offsetTop || 0, bottom = tp + (v?.height || innerHeight);
    // Batch both height="auto" writes BEFORE reading both scrollHeights (1 layout instead of 3)
    const endSub = lsub.selectionEnd === lsub.value.length;
    const endBody = lbody.selectionEnd === lbody.value.length;
    paper.style.setProperty("--paper-top", Math.max(0, tp + 12 - r.top - pt) + "px");
    paper.style.setProperty("--paper-lift", Math.max(0, r.bottom - pb + 12 - bottom) + "px");
    lsub.style.height = "auto";
    lbody.style.height = "auto";
    const hSub = lsub.scrollHeight, hBody = lbody.scrollHeight;
    lsub.style.height = hSub + "px";
    lbody.style.height = hBody + "px";
    if (endSub) lsub.scrollTop = hSub;
    if (endBody) lbody.scrollTop = hBody;
    mask(true, r);
  };
  let resizedWhileComposing = false;
  const fit = () => {
    if (root.classList.contains("writing") && !busyC) {
      resizedWhileComposing = true;
      movePaper(fitPaper);
    }
  };
  ["resize", "scroll"].forEach((ev) => window.visualViewport?.addEventListener(ev, fit));
  addEventListener("resize", fit);
  const settled = () => {
    if (openTl && openTl.isActive()) openTl.progress(1);
  };
  function swap() {
    const r = hero.getBoundingClientRect();
    const css = getComputedStyle(hero);
    const pt = parseFloat(css.paddingTop), pb = parseFloat(css.paddingBottom), lw = form.offsetWidth;
    mask(false, r);
    cv.classList.add("masked");
    movePaper(() => {
      hleft.style.setProperty("--lw", lw + "px");
      root.classList.add("writing");
      fitPaper(r, pt, pb);
    });
  }
  let extLoaded = false;
  function openC(prefill = "") {
    if (isOpen || busyC) return;
    isOpen = true;
    did("letter");
    if (!extLoaded && typeof FontFace === "function" && typeof __EXT_FONTS__ !== "undefined") {
      extLoaded = true;
      setTimeout(() => {
        for (const [fam, url, desc] of __EXT_FONTS__) {
          document.fonts.add(new FontFace(fam, `url(${url}) format("woff2")`, desc));
        }
      }, 180);
    }
    resizedWhileComposing = false;
    setMail("");
    if (scrollY > 1 || Stepper.busy) Stepper.travel(0, { immediate: true });
    // Batch all layout reads BEFORE DOM mutations to avoid forced synchronous reflows
    const bw = barBtn.offsetWidth;
    const copy = REDUCED ? [] : [...document.querySelectorAll(COPY)];
    const rects = REDUCED ? [] : lineRects(copy);
    barBtn.style.minWidth = bw + "px";
    sendLabel.textContent = "Sign & send";
    endUndo();
    lsub.value = subject;
    if (!draft) draft = prefill;
    lbody.value = draft;
    clrState();
    root.classList.add("composing");
    lbody.focus({ preventScroll: true });
    lbody.setSelectionRange(draft.length, draft.length);
    msg.value = "";
    msg.tabIndex = -1;
    calldata();
    setTimeout(fitPrompt, 60);
    if (REDUCED) {
      swap();
      return;
    }
    busyC = true;
    const frag = document.createDocumentFragment();
    const sel = rects.map((r) => {
      const d = document.createElement("div");
      d.className = "lt-sel";
      d.style.width = r.right - r.left + 4 + "px";
      d.style.height = r.bottom - r.top + "px";
      anim.set(d, { x: r.left - 2, y: r.top, scaleX: 0 });
      frag.appendChild(d);
      return d;
    });
    document.body.appendChild(frag);
    openTl = anim
      .timeline({
        onComplete: () => {
          openTl = null;
          sel.forEach((d) => d.remove());
          swap();
          anim.set(copy, { clearProps: "opacity" });
          const kids = [letter.querySelector(".lt-to"), lsub, lbody];
          anim.fromTo(kids, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.5, stagger: 0.05, ease: "power3.out", clearProps: "transform,opacity" });
          scramble(lto, ADDR, 420);
          busyC = false;
        },
      })
      .to(sel, { scaleX: 1, duration: 0.07, ease: "none", stagger: 0.04 })
      .to([...sel, ...copy], { opacity: 0, duration: 0.14, ease: "power2.inOut" });
  }
  function restoreCopy() {
    if (REDUCED) return;
    Fx.rise(document.querySelectorAll(COPY), { stagger: 0.06, dur: 0.55 });
  }
  const lclr = $("ltClr");
  let undo = null, undoT = 0;
  function clrState() {
    if (!undo) lclr.classList.toggle("off", !lbody.value.trim() && [SUBJ, ""].includes(lsub.value.trim()));
  }
  function endUndo() {
    if (!undo) return;
    undo = null;
    clearTimeout(undoT);
    lclr.textContent = "clear";
    lclr.classList.remove("undo");
    lclr.setAttribute("aria-label", "Clear the letter");
    if (/^Letter cleared/.test(live.textContent)) live.textContent = "";
    clrState();
  }
  lclr.addEventListener("click", (e) => {
    const restoring = undo;
    if (undo) {
      const u = undo;
      undo = null;
      clearTimeout(undoT);
      lsub.value = u.s;
      lbody.value = u.d;
      save();
      signed = u.signed;
      ls.set("lt-sent", signed ? "1" : "");
      lclr.textContent = "clear";
      lclr.classList.remove("undo");
      lclr.setAttribute("aria-label", "Clear the letter");
      live.textContent = "Letter restored.";
    } else {
      undo = { s: lsub.value, d: lbody.value, signed, start: lbody.selectionStart, end: lbody.selectionEnd, dir: lbody.selectionDirection, scroll: lbody.scrollTop };
      lsub.value = SUBJ;
      lbody.value = "";
      save();
      edited();
      lclr.textContent = "undo";
      lclr.classList.add("undo");
      lclr.setAttribute("aria-label", "Undo clear");
      live.textContent = "Letter cleared. Undo is next to Close.";
      undoT = setTimeout(endUndo, 6000);
    }
    grow(lsub);
    grow(lbody);
    calldata();
    mask(true);
    clrState();
    if (e.detail) lbody.focus({ preventScroll: true });
    if (restoring) {
      const { start, end, dir, scroll } = restoring;
      lbody.setSelectionRange(start, end, dir);
      lbody.scrollTop = scroll;
    }
  });
  function settle(focus) {
    endUndo();
    isOpen = false;
    busyC = false;
    movePaper(() => {
      root.classList.remove("composing", "writing", "cursor-text");
      cv.classList.remove("masked");
      hleft.style.removeProperty("--lw");
      barBtn.style.minWidth = "";
      sendLabel.textContent = "Write to Lucas";
      paper.style.removeProperty("--paper-top");
      paper.style.removeProperty("--paper-lift");
      msg.tabIndex = 0;
      toBar();
      calldata();
      if (resizedWhileComposing) layout();
      dirty = true;
      wake();
    });
    focus && focus.focus({ preventScroll: true });
  }
  function closeC(focus) {
    settled();
    if (!isOpen || busyC) return;
    save();
    if (REDUCED) return settle(focus);
    busyC = true;
    mask(false);
    anim.to(letter, {
      opacity: 0,
      y: 8,
      duration: 0.22,
      ease: "power2.in",
      onComplete: () => {
        anim.set(letter, { clearProps: "all" });
        settle(focus);
        restoreCopy();
      },
    });
  }
  function nudge() {
    if (!isOpen) return;
    lx.classList.add("nudge");
    clearTimeout(nudgeT);
    nudgeT = setTimeout(() => lx.classList.remove("nudge"), 520);
  }
  function reserve() {
    const hb = hero.getBoundingClientRect(), bb = bar.getBoundingClientRect();
    const x = bb.right - hb.left, y = bb.top + bb.height / 2 - hb.top;
    if (reserved && (!stacks.includes(reserved.s) || !stacks.includes(reserved.d))) reserved = null;
    if (!reserved) {
      tags.forEach((t) => { if (!t.mine && t.kill == null) t.kill = clock; });
      const cost = (s) => {
        const q = P(s.x, topOf(s), s.z);
        return Math.hypot(q[0] - x, q[1] - y) + (q[0] < x + 10 && !S.stacked ? W : 0);
      };
      const accounts = stacks.filter((s) => s.b >= 2 && s !== receipt?.d && !s.lift && !busy(s)).sort((a, b) => cost(a) - cost(b));
      for (const s of accounts) {
        reserved = pair(s, true);
        if (reserved) break;
      }
    }
    return { x, y };
  }
  function post() {
    const route = reserved;
    signature = reserved = null;
    bar.classList.remove("signing");
    if (!route || !stacks.includes(route.s) || !stacks.includes(route.d) || !send(null, true, null, null, route)) TXQ.push(null);
    dirty = true;
    wake();
  }
  let feed = null;
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) return;
    feed?.progress(1);
    if (signature) post();
    for (const f of flyers) if (!f.land) land(f);
    flyers = [];
    dirty = true;
  });
  function fire() {
    const body = draft.trim(), subj = subject.trim() || SUBJ;
    const junction = reserve();
    signed = true;
    did("sent");
    ls.set("lt-sent", "1");
    via(subj, body);
    setMail("opening");
    toBar();
    calldata();
    if (REDUCED || document.hidden || !reserved) post();
    else {
      bar.classList.add("signing");
      signature = { ...junction, end: clock + 0.17 };
      wake();
    }
    const w = (watch = new AbortController());
    const settleMail = (state) => {
      if (w.signal.aborted) return;
      setMail(state);
      fitPrompt();
    };
    setTimeout(() => {
      addEventListener("blur", () => settleMail("opened"), { signal: w.signal });
      document.addEventListener("visibilitychange", () => document.hidden && settleMail("opened"), { signal: w.signal });
      setTimeout(settleMail, 2000, "stuck");
      location.href = `mailto:${ADDR}?subject=${encodeURIComponent(subj)}${body ? `&body=${encodeURIComponent(body)}` : ""}`;
    }, REDUCED ? 0 : 650);
  }
  const vCopy = $("viaCopy");
  let copied = "", cT = 0;
  function via(subj, body) {
    const e = encodeURIComponent;
    copied = `To: ${ADDR}\nSubject: ${subj}\n\n${body}`;
    $("viaGmail").href = `https://mail.google.com/mail/?view=cm&fs=1&to=${ADDR}&su=${e(subj)}&body=${e(body)}`;
    $("viaOutlook").href = `https://outlook.office.com/mail/deeplink/compose?to=${ADDR}&subject=${e(subj)}&body=${e(body)}`;
  }
  vCopy.onclick = async () => {
    let ok = false;
    try {
      await navigator.clipboard.writeText(copied);
      ok = true;
    } catch {
      const t = document.createElement("textarea");
      t.value = copied;
      t.setAttribute("readonly", "");
      t.style.cssText = "position:fixed;opacity:0";
      document.body.appendChild(t);
      t.select();
      try { ok = document.execCommand("copy"); } catch {}
      t.remove();
      vCopy.focus({ preventScroll: true });
    }
    vCopy.textContent = ok ? "Copied ✓" : "Copy failed";
    vCopy.classList.toggle("done", ok);
    live.textContent = ok ? "Copied the address and your letter." : "Couldn’t copy.";
    clearTimeout(cT);
    cT = setTimeout(() => {
      vCopy.textContent = "Copy";
      vCopy.classList.remove("done");
      live.textContent = "";
    }, 1800);
  };
  function mirror(ta) {
    const r = ta.getBoundingClientRect(), cs = getComputedStyle(ta), m = document.createElement("div");
    m.className = "lt-mir";
    ["fontFamily", "fontSize", "fontWeight", "lineHeight", "letterSpacing", "padding", "boxSizing", "textAlign"].forEach((k) => (m.style[k] = cs[k]));
    anim.set(m, { x: r.left, y: r.top, width: r.width, height: r.height });
    const inner = document.createElement("div");
    inner.style.transform = `translateY(${-ta.scrollTop}px)`;
    m.appendChild(inner);
    ta.value.split(/(\s+)/).forEach((part) => {
      if (!part) return;
      if (/^\s+$/.test(part)) inner.appendChild(document.createTextNode(part));
      else {
        const i = document.createElement("i");
        i.textContent = part;
        i.dataset.h = [...encoder.encode(part)].map(byte).join("");
        inner.appendChild(i);
      }
    });
    const probe = document.createElement("i");
    probe.className = "hx";
    probe.textContent = "00";
    probe.style.cssText = "position:absolute;font-size:100px";
    m.appendChild(probe);
    document.body.appendChild(m);
    const box = m.getBoundingClientRect(), fs = parseFloat(cs.fontSize);
    const range = document.createRange();
    range.selectNodeContents(probe);
    const glyphs = range.getBoundingClientRect(), unit = glyphs.width / 100 + 0.001;
    const gl = [...inner.querySelectorAll("i")].map((i) => ({ i, q: i.getBoundingClientRect() })).filter((o) => o.q.bottom > box.top && o.q.top < box.bottom);
    probe.remove();
    let size = Math.min(fs, ((parseFloat(cs.lineHeight) - 1) * 100) / glyphs.height);
    for (const o of gl) {
      o.width = Math.max(0, Math.min(o.q.width, box.right - o.q.left) - 0.1);
      const pairs = Math.min(o.i.dataset.h.length / 2, Math.max(1, Math.floor(o.width / (fs * 0.9))));
      size = Math.min(size, Math.max(11, o.width / (pairs * unit)));
    }
    m.style.setProperty("--hex-size", size + "px");
    const cell = size * unit;
    let edge = 0, prev;
    for (const o of gl) {
      const { i, q } = o;
      i.style.width = q.width + "px";
      if (!prev || prev.q.top !== q.top) edge = q.left;
      const x = Math.max(edge, q.left), room = box.right - x - 0.1;
      const pairs = q.top < box.top - 0.5 || q.bottom > box.bottom + 0.5 ? 0 : Math.floor(Math.min(room, Math.max(cell, o.width + q.left - x)) / cell + 1e-6);
      i.dataset.h = i.dataset.h.slice(0, 2 * Math.max(0, pairs));
      if (x > q.left) {
        o.nextTo = prev;
        i.style.setProperty("--shift", x - q.left + "px");
      }
      edge = x + (i.dataset.h.length / 2) * cell + cell * 0.22;
      prev = o;
    }
    return { m, gl, box };
  }
  function sendC() {
    settled();
    if (!isOpen || busyC) return;
    if (!lbody.value.trim()) {
      lbody.focus();
      lbody.classList.add("want");
      setTimeout(() => lbody.classList.remove("want"), 900);
      return;
    }
    save();
    reserve();
    const finish = () => {
      feed = null;
      settle(barBtn);
      restoreCopy();
      fire();
    };
    if (REDUCED) return finish();
    busyC = true;
    const ms = [mirror(lsub), mirror(lbody)];
    lsub.style.visibility = lbody.style.visibility = "hidden";
    const all = ms.flatMap((o) => o.gl);
    const tp = Math.min(...ms.map((o) => o.box.top)), bot = Math.max(...ms.map((o) => o.box.bottom));
    const lw = letter.getBoundingClientRect().width || 1;
    all.forEach((o) => (o.at = o.nextTo ? o.nextTo.at : ((o.q.top - tp) / Math.max(1, bot - tp)) * 260 + ((o.q.left - ms[0].box.left) / lw) * 240));
    const t0 = performance.now();
    (function wave(t) {
      const e = t - t0;
      let left = 0;
      for (const o of all) {
        if (o.done) continue;
        if (e < o.at) { left++; continue; }
        o.i.classList.add("hx");
        o.i.textContent = o.i.dataset.h;
        o.done = 1;
      }
      if (left) requestAnimationFrame(wave);
    })(t0);
    const bb = barBtn.getBoundingClientRect(), ty = bb.top + bb.height / 2;
    feed = anim
      .timeline({
        onComplete: () => {
          ms.forEach((o) => o.m.remove());
          lsub.style.visibility = lbody.style.visibility = "";
          anim.set(letter.querySelector(".lt-to"), { clearProps: "all" });
          finish();
        },
      })
      .to({}, { duration: 0.66 })
      .add(() => {
        bar.classList.add("signing");
        cv.style.setProperty("--mx", "0px");
        cv.style.setProperty("--mt", H + 160 + "px");
      })
      .to(letter.querySelector(".lt-to"), { opacity: 0, duration: 0.2 }, "<")
      .to(ms.map((o) => o.m), { y: (i) => ty - ms[i].box.height, scaleY: 0.02, opacity: 0, duration: 0.42, ease: "power3.in", stagger: -0.05 }, "<");
  }

  bar.addEventListener("pointerdown", (e) => {
    if (e.target.closest(".btn")) return;
    e.preventDefault();
    isOpen ? lbody.focus() : openC();
  });
  msg.addEventListener("keydown", (e) => {
    if (!isOpen && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      openC();
    }
  });
  msg.addEventListener("focus", () => {
    if (FINE && !isOpen && !msg.value && !signed && msg.matches(":focus-visible")) fitPrompt();
  });
  msg.addEventListener("blur", () => !isOpen && toBar());
  let inputRaf = 0;
  const bodyInput = (e) => {
    if (e.isComposing || draft === lbody.value) return;
    draft = lbody.value;
    if (inputRaf) return;
    inputRaf = requestAnimationFrame(() => {
      inputRaf = 0;
      endUndo(); clrState(); edited(); save(); calldata(true);
      if (grow(lbody)) mask(true);
    });
  };
  lbody.addEventListener("input", bodyInput);
  lbody.addEventListener("compositionend", (e) => draft !== lbody.value && bodyInput(e));
  lsub.addEventListener("input", () => {
    if (/\n/.test(lsub.value)) lsub.value = lsub.value.replace(/\s*\n\s*/g, " ");
    endUndo(); clrState(); edited(); save(); grow(lsub); mask(true);
  });
  let fresh = false;
  lsub.addEventListener("focus", () => {
    if (lsub.value === SUBJ) { lsub.select(); fresh = true; }
  });
  lsub.addEventListener("mouseup", (e) => {
    if (fresh) { e.preventDefault(); fresh = false; }
  });
  lsub.addEventListener("blur", () => (fresh = false));
  form.onsubmit = (e) => {
    e.preventDefault();
    if (signature) return;
    isOpen ? sendC() : openC();
  };
  lx.onclick = () => closeC(msg);
  hero.addEventListener("mousedown", (e) => {
    if (isOpen && !e.target.closest(".lt-f,button,a,input")) e.preventDefault();
  });
  letter.addEventListener("pointerover", (e) => e.target.closest(".lt-f") && root.classList.add("cursor-text"));
  letter.addEventListener("pointerout", (e) => e.target.closest(".lt-f") && !e.relatedTarget?.closest?.(".lt-f") && root.classList.remove("cursor-text"));
  document.addEventListener("keydown", (e) => {
    if (!isOpen) return;
    if (e.key === "Escape") { e.preventDefault(); closeC(msg); }
    else if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); sendC(); }
    else if (e.key === "Enter" && e.target === lsub) { e.preventDefault(); lbody.focus(); lbody.setSelectionRange(lbody.value.length, lbody.value.length); }
    else if (e.key === "Tab") {
      const f = [lclr, lx, lsub, lbody, barBtn].filter((x) => !x.classList.contains("off"));
      const idx = f.indexOf(document.activeElement);
      if (idx < 0) { e.preventDefault(); lbody.focus(); }
      else if (e.shiftKey && idx === 0) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && idx === f.length - 1) { e.preventDefault(); f[0].focus(); }
    }
  });
  addEventListener("storage", (e) => {
    if (isOpen || !/^lt-/.test(e.key || "")) return;
    setMail("");
    draft = ls.get("lt-draft");
    subject = ls.get("lt-sub") || SUBJ;
    signed = ls.get("lt-sent") === "1" && !!draft;
    toBar();
    calldata();
  });
  window.Composer = { close: () => closeC(null), nudge, get open() { return isOpen; } };
  toBar();
  calldata();

  return {
    tx: (a) => {
      TXQ.push(a);
      wake();
      return !document.hidden && scrollY < foldH * 0.5;
    },
    place: layout,
    openLetter: openC,
    openAt,
    rise: (still = false) => {
      if (REDUCED || S.paused || still) {
        rise = 1;
        dirty = true;
        wake();
        return;
      }
      anim.to({ v: 0 }, {
        v: 1,
        duration: 1.9,
        ease: "none",
        onUpdate: function () {
          rise = this.targets()[0].v;
        },
      });
      nextAt = clock + 2.15;
    },
  };
}
