import { REDUCED } from "./shared.js";

export const CHIP = {
  d: { px: 10, h: 40, b1: 17, b2: 31, head: 13, unit: 9.5, tag: 9, sub: 11, gap: 6, lead: 32, run: 8 },
  m: { px: 8, h: 36, b1: 15, b2: 28, head: 12, unit: 9, tag: 9, sub: 10.5, gap: 5, lead: 24, run: 4 },
};
export const CHIP_SLOTS = [
  [1, -1],
  [-1, -1],
  [1, 1],
  [-1, 1],
];
export const chipFont = (w, s) => `${w} ${s}px "Geist Mono",ui-monospace,monospace`;

export const chipAxes = (P) => {
  const o = P(0, 0, 0);
  return [
    [0, -1],
    [-1, 0],
    [1, 0],
    [0, 1],
  ].map(([x, z]) => {
    const q = P(x, 0, z);
    const l = Math.hypot(q[0] - o[0], q[1] - o[1]);
    return [(q[0] - o[0]) / l, (q[1] - o[1]) / l];
  });
};

function chipText(ctx, s, x, y, base, hi, lo, draw) {
  const parts = s.split(/(0x(?=[0-9a-f]+…)|…|••)/).filter(Boolean);
  const mask = (p) => p === "0x" || p === "…" || p === "••";
  let w = 0;
  const seg = (str, c) => {
    if (!str) return;
    if (draw) {
      ctx.fillStyle = c;
      ctx.fillText(str, x + w, y);
    }
    w += ctx.measureText(str).width;
  };
  parts.forEach((p, i) => {
    if (mask(p)) return seg(p, lo);
    const pre = i > 0 && mask(parts[i - 1]);
    const post = i < parts.length - 1 && mask(parts[i + 1]);
    if (pre && post) return seg(p, hi);
    if (pre) {
      const m = p.match(/^(\S*)([\s\S]*)$/);
      seg(m[1], hi);
      return seg(m[2], base);
    }
    if (post) {
      const m = p.match(/^([\s\S]*?)(\S*)$/);
      seg(m[1], base);
      return seg(m[2], hi);
    }
    seg(p, base);
  });
  return w;
}

const chipSizes = new Map();
document.fonts?.addEventListener?.("loadingdone", () => {
  chipInks.clear();
  chipSizes.clear();
});

export function chipSize(ctx, c, mob) {
  const key = `${c.head}|${c.unit || ""}|${c.tag || ""}|${c.sub || ""}|${mob ? 1 : 0}`;
  const hit = chipSizes.get(key);
  if (hit) return hit;
  const M = mob ? CHIP.m : CHIP.d;
  ctx.save();
  ctx.font = chipFont(500, M.head);
  let r1 = chipText(ctx, c.head, 0, 0, 0, 0, 0, false);
  if (c.unit) {
    ctx.font = chipFont(500, M.unit);
    ctx.letterSpacing = ".8px";
    r1 += M.gap + ctx.measureText(c.unit).width;
  }
  let r2 = 0;
  if (c.tag) {
    ctx.font = chipFont(500, M.tag);
    ctx.letterSpacing = "1px";
    r2 = ctx.measureText(c.tag.toUpperCase()).width + M.gap;
  }
  ctx.letterSpacing = "0px";
  ctx.font = chipFont(400, M.sub);
  r2 += chipText(ctx, c.sub || "", 0, 0, 0, 0, 0, false);
  ctx.restore();
  const res = { w: Math.ceil(Math.max(r1, r2)) + M.px * 2, h: M.h };
  if (chipSizes.size > 96) chipSizes.clear();
  chipSizes.set(key, res);
  return res;
}

export function chipPlace(x, y, si, { w, h }, axes, lead, run) {
  const [sx, sy] = CHIP_SLOTS[si];
  const d = axes[si];
  const K = [x + d[0] * lead, y + d[1] * lead];
  const C = [K[0] + sx * run, K[1]];
  return { lx: sx > 0 ? C[0] : C[0] - w, ly: sy < 0 ? C[1] - h : C[1], w, h, sx, sy, K, C, x, y };
}

const chipInks = new Map();
const chipScratch = document.createElement("canvas");
const chipRest = new WeakMap();

function chipInk(c, head, mob, dpr, col, keep) {
  const key = [head, c.unit, c.tag, c.sub, mob, dpr, col.ink, col.mute, col.dim].join("|");
  let g = keep && chipInks.get(key);
  if (g) return g;
  g = keep ? document.createElement("canvas") : chipScratch;
  const x = g.getContext("2d");
  const M = mob ? CHIP.m : CHIP.d;
  const { w, h } = chipSize(x, c, mob);
  const hue = (v) => `rgb(${v[0]},${v[1]},${v[2]})`;
  const ink = hue(col.ink), mute = hue(col.mute), dim = hue(col.dim);
  g.width = Math.ceil(w * dpr);
  g.height = Math.ceil(h * dpr);
  x.setTransform(dpr, 0, 0, dpr, 0, 0);
  x.clearRect(0, 0, w, h);
  x.textBaseline = "alphabetic";
  x.textAlign = "start";
  x.font = chipFont(500, M.head);
  const hw = chipText(x, head, M.px, M.b1, ink, ink, dim, true);
  if (c.unit) {
    x.font = chipFont(500, M.unit);
    x.letterSpacing = ".8px";
    x.fillStyle = mute;
    x.fillText(c.unit, M.px + hw + M.gap, M.b1);
  }
  let bx = M.px;
  if (c.tag) {
    const tg = c.tag.toUpperCase();
    x.font = chipFont(500, M.tag);
    x.letterSpacing = "1px";
    x.fillStyle = mute;
    x.fillText(tg, bx, M.b2);
    bx += x.measureText(tg).width + M.gap;
  }
  x.letterSpacing = "0px";
  x.font = chipFont(400, M.sub);
  chipText(x, c.sub || "", bx, M.b2, mute, ink, dim, true);
  if (keep) {
    if (chipInks.size > 48) chipInks.clear();
    chipInks.set(key, g);
  }
  return g;
}

export function drawChip(ctx, { r, c, t, col, dpr, mob, mark }) {
  if (!(t > 0)) return;
  const st = chipRest.get(ctx) || { n: 0, at: new Map() };
  const rk = c.head + "|" + c.sub;
  const was = st.at.get(rk);
  chipRest.set(ctx, st);
  if (st.at.size > 32) st.at.clear();
  if (was) st.n = Math.abs(was[0] - r.lx) < 1e-4 && Math.abs(was[1] - r.ly) < 1e-4 ? st.n + 1 : 0;
  st.at.set(rk, [r.lx, r.ly]);
  if (REDUCED || st.n >= 30) {
    const dx = Math.round(r.lx * dpr) / dpr - r.lx;
    const dy = Math.round(r.ly * dpr) / dpr - r.ly;
    r = { ...r, lx: r.lx + dx, ly: r.ly + dy, K: [r.K[0] + dx, r.K[1] + dy], C: [r.C[0] + dx, r.C[1] + dy] };
  }
  const ez = (v) => 1 - (1 - v) ** 3;
  const s = (a, b) => Math.max(0, Math.min(1, (t - a) / (b - a)));
  const hue = (v) => `rgb(${v[0]},${v[1]},${v[2]})`;
  const ink = hue(col.ink);
  const bg = hue(col.bg);
  const { x, y, K, C, lx, ly, w, h, sx, sy } = r;
  ctx.save();
  ctx.globalAlpha *= s(0, 0.06);
  ctx.lineWidth = Math.max(1, Math.round(dpr)) / dpr;
  ctx.strokeStyle = ink;
  ctx.lineCap = "butt";
  ctx.lineJoin = "miter";
  const l1 = Math.hypot(K[0] - x, K[1] - y);
  const l2 = Math.abs(C[0] - K[0]);
  const u = ez(s(0, 0.42)) * (l1 + l2);
  ctx.beginPath();
  ctx.moveTo(x, y);
  if (u < l1) ctx.lineTo(x + ((K[0] - x) * u) / l1, y + ((K[1] - y) * u) / l1);
  else {
    ctx.lineTo(K[0], K[1]);
    ctx.lineTo(K[0] + sx * (u - l1), K[1]);
  }
  ctx.stroke();
  if (mark) {
    const m = ez(s(0, 0.2));
    ctx.beginPath();
    mark.forEach((p, i) => ctx[i ? "lineTo" : "moveTo"](x + (p[0] - x) * m, y + (p[1] - y) * m));
    ctx.closePath();
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.stroke();
  }
  const pw = ez(s(0.3, 0.54));
  const ph = ez(s(0.44, 0.72));
  if (pw > 0) {
    const W = Math.max(1, w * pw);
    const X = sx > 0 ? lx : lx + w - W;
    const HH = h * ph;
    const Y = sy < 0 ? ly + h - HH : ly;
    if (HH < 1) {
      ctx.beginPath();
      ctx.moveTo(X, C[1]);
      ctx.lineTo(X + W, C[1]);
      ctx.stroke();
    } else {
      ctx.fillStyle = bg;
      ctx.fillRect(X, Y, W, HH);
      ctx.strokeRect(X, Y, W, HH);
      const ta = s(0.6, 1);
      if (ta > 0) {
        ctx.beginPath();
        ctx.rect(X, Y, W, HH);
        ctx.clip();
        ctx.globalAlpha *= ta;
        const q = s(0.6, 0.88);
        const head = q >= 1 ? c.head : c.head.replace(/\d/g, (d, i) => (i < q * c.head.length ? d : String((i * 7 + ((t * 64) | 0) * 3) % 10)));
        const g = chipInk(c, head, mob, dpr, col, q >= 1);
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(g, lx, ly, g.width / dpr, g.height / dpr);
      }
    }
  }
  ctx.restore();
}
