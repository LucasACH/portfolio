import { anim, wake } from "./engine.js";
import { $, clamp, REDUCED, FINE, S, watch, theme, onThemeChange, scramble, glog, gsay, drawingPress } from "./shared.js";
import { blockHash, shortHash, gh } from "./keccak.js";
import { Fx } from "./fx.js";
import { stepped, Stepper } from "./stepper.js";
import { chipFont } from "./chip.js";

function careerModels(cv, BLOCKS) {
  const ctx = cv.getContext("2d");
  const stage = cv.parentElement;
  const tau = Math.PI * 2;
  const { sin, cos, exp, PI } = Math;
  const unit = (t) => clamp(t, 0, 1);
  const part = (v, a, b) => unit((v - a) / (b - a));
  const smooth = (t) => t * t * (3 - 2 * t);
  const open = (v, a = 0, b = 1) => smooth(part(v, a, b));
  const between = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const sample = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));

  let W, H, k, dpr, ox, oy, pen, dirty = true, last = -1, invalid = false;
  let ink, bg, top, left, right, mute, dim, live, sans, facetTint;

  function applyColors(th) {
    ({ ink, bg, top, left, right, mute, dim, live, sans } = th.css);
    const dark = th.css.dark;
    facetTint = (t) => `color-mix(in srgb, ${dark ? right : ink}, ${dark ? ink : top} ${Math.round(100 * unit(t))}%)`;
    dirty = true;
  }
  applyColors(theme);
  onThemeChange(applyColors);

  function fit() {
    const r = stage.getBoundingClientRect();
    const hd = $("chain").querySelector(".hd");
    const progress = $("progLabel").parentElement;
    W = r.width;
    H = r.height;
    dpr = Math.min(devicePixelRatio || 1, 3);
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    const a = S.compact ? 0 : Math.max(0, hd.getBoundingClientRect().bottom - r.top + 8);
    const b = S.compact ? H : Math.min(H, progress.getBoundingClientRect().top - r.top - 8);
    const room = W - (FINE && !S.compact ? clamp(r.right + 139 - innerWidth, 0, W * 0.2) : 0);
    k = Math.max(0.01, Math.min(room / 550, (b - a) / 410, 1.22));
    pen = clamp(1 / k, 0.88, 1.7);
    ox = Math.min(W / 2, room - 270 * k);
    oy = (a + b) / 2 + 38 * k;
    dirty = true;
    wake();
  }

  function view(yaw, pitch, x = 0, y = -38, withDepth = false) {
    const a = (yaw * PI) / 180;
    const b = (pitch * PI) / 180;
    const c = cos(a), s = sin(a), h = sin(b), v = cos(b);
    return (u, w, z) => {
      const d = w * c - u * s;
      const point = [x + u * c + w * s, y + d * h - z * v];
      if (withDepth) point.push(d * v + z * h);
      return point;
    };
  }
  function path(points, closed = false) {
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i]);
    if (closed) ctx.closePath();
  }
  function line(points, alpha = 1, width = 1, color = ink, dashed = false) {
    if (alpha <= 0) return;
    const old = ctx.globalAlpha;
    ctx.globalAlpha *= alpha;
    ctx.lineWidth = pen * width;
    ctx.strokeStyle = color;
    if (dashed) ctx.setLineDash([3.4 * pen, 4 * pen]);
    path(points);
    ctx.stroke();
    if (dashed) ctx.setLineDash([]);
    ctx.globalAlpha = old;
  }
  const faces = [];
  let trace = null;
  function face(points, fill = top, weight = 1, edge = ink) {
    if (!invalid && Number.isInteger(last)) faces.push(points);
    path(points, true);
    ctx.fillStyle = fill;
    ctx.fill();
    if (weight) {
      ctx.lineWidth = pen * weight;
      ctx.strokeStyle = edge;
      ctx.stroke();
    }
  }
  function dot(p, r, fill = ink, edge = null) {
    ctx.beginPath();
    ctx.arc(...p, r, 0, tau);
    ctx.fillStyle = fill;
    ctx.fill();
    if (edge) {
      ctx.lineWidth = pen;
      ctx.strokeStyle = edge;
      ctx.stroke();
    }
  }
  function plane(p, u, v, draw) {
    ctx.save();
    ctx.transform(u[0] - p[0], u[1] - p[1], v[0] - p[0], v[1] - p[1], ...p);
    draw();
    ctx.restore();
  }
  function type(str, x, y, size, color = ink, mono = false) {
    ctx.fillStyle = color;
    ctx.font = mono ? chipFont(500, size) : "600 " + size + "px " + sans;
    ctx.fillText(str, x, y);
  }
  function box(P, x, y, z, w, d, h, cap, front, side, lw) {
    const a = x - w / 2, b = x + w / 2, c = y - d / 2, e = y + d / 2;
    const A = P(a, c, z), B = P(b, c, z), C = P(b, e, z), D = P(a, e, z);
    const E = P(a, c, z - h), F = P(b, e, z - h), G = P(a, e, z - h);
    face([A, D, G, E], side, lw);
    face([D, C, F, G], front, lw);
    face([A, B, C, D], cap, lw);
  }
  const cube = (P, x, y, z, s) => box(P, x, y, z + s / 2, s, s, s, ink, mute, dim, 0.75);

  // Precompute static career floor grid points once
  const gridPts = (() => {
    const P = view(36, 26, 0, 45);
    const out = [];
    for (let i = -13; i <= 13; i++) {
      for (let j = -13; j <= 13; j++) {
        const [x, y] = P(i * 21, j * 21, 0);
        const a = 1 - (x / 270) ** 2 - ((y - 45) / 129) ** 2;
        if (a <= 0) continue;
        out.push([x, y, a * 0.26, i % 2 || j % 2 ? 1.25 : 1.9]);
      }
    }
    return out;
  })();
  function grid(t) {
    ctx.fillStyle = ink;
    for (let i = 0; i < gridPts.length; i++) {
      const g = gridPts[i];
      const s = g[3] * pen;
      ctx.globalAlpha = t * g[2];
      ctx.fillRect(g[0] - s / 2, g[1] - s / 2, s, s);
    }
    ctx.globalAlpha = 1;
  }

  function hydrofoil(p, clock) {
    const seat = open(p, 0.06, 0.79), spread = open(p, 0.18, 0.85), draft = open(p, 0.55, 1);
    const P = view(34 + 14 * (1 - seat), 42 + 9 * (1 - seat), -2, -24);
    const gap = 52 * (1 - seat), tailY = -222 - gap * 0.52, frontY = 121 + gap * 0.48, root = frontY - 57.5;
    function wing(span, y, chord, sweep, tip, z) {
      return (u, v, lower = false) => {
        const s = 2 * u - 1, w = Math.sqrt(Math.max(0, 1 - s * s)), c = chord * w * (1 - 0.36 * s * s);
        const h = c * Math.sqrt(v) * (1 - v) * (lower ? -0.09 : 0.24);
        return P(s * span, y - sweep * s * s + (v - 0.5) * c, z + tip * s ** 4 + h);
      };
    }
    const main = wing(256 * (0.54 + 0.46 * spread), frontY, 115, 88, -30, 0);
    const tail = wing(114 * open(p, 0, 0.59), tailY, 53, 39, 14, 0);
    const alt = wing(289, frontY, 83, 99, -21, 78);
    const outline = (W) => [...sample(72, (u) => W(u, 0)), ...sample(72, (u) => W(1 - u, 1))];
    const edge = (W, v) => sample(72, (u) => W(u, v));
    function skin(W, n, rim = outline(W)) {
      face([...edge(W, 1), ...sample(72, (u) => W(1 - u, 0.67, true))], right);
      face(rim, top, 1.2);
      for (let j = 1; j < n; j++) {
        if (j === n / 2) continue;
        const u = (1 - cos((PI * j) / n)) / 2;
        line(sample(18, (v) => W(u, v)), 0.48, 0.82);
      }
      line(edge(W, 0.8), 0.56, 0.9);
      for (const side of [-1, 1]) {
        const u = 0.5 + side * 0.386;
        for (const [a, b] of [[0, 0.02], [0.032, 0.039]]) {
          face([...sample(16, (v) => W(u + a * side, v)), ...sample(16, (v) => W(u + b * side, 1 - v))], ink, 0);
        }
      }
    }
    ctx.save();
    ctx.globalAlpha *= draft;
    line(outline(alt), 0.59, 0.95, ink, true);
    for (const u of [0, 0.25, 0.75, 1]) line([main(u, 0.5), alt(u, 0.5)], 0.42, 0.9, ink, true);
    for (let j = 1; j < 16; j++) line([alt(j / 16, 0), alt(j / 16, 1)], 0.24, 0.8);
    const A = alt(0, 0.5), B = alt(1, 0.5);
    const bar = (u) => { const [x, y] = between(A, B, u); return [x - 20, y - 20]; };
    for (const u of [0, 1]) {
      const [x, y] = bar(u);
      line([u ? B : A, [x - 6, y - 6]], 0.55, 0.95);
      line([[x - 3, y + 7], [x + 3, y - 7]], 0.9);
    }
    line([bar(0), bar(1)], 0.68, 0.9);
    ctx.restore();
    const joint = -108, collar = joint + gap * 0.48;
    const shaft = (y, side) => P(side * (5 + 5 * open(y, tailY, collar)), y, 0);
    const rail = (side) => sample(24, (u) => shaft(tailY + (joint - gap * 0.52 - tailY) * u, side));
    ctx.save();
    ctx.globalAlpha *= open(p, 0.02, 0.39);
    face([...rail(-1), ...rail(1).reverse()], left);
    skin(tail, 10);
    for (const v of [0.34, 0.68]) dot(tail(0.5, v), 2.35);
    ctx.restore();
    const half = (side) => {
      const u = 0.5 + side * 0.06, a = shaft(root - 28, side), b = shaft(root - 10, side), d = main(u, 0);
      const c = between(d, main(u + 0.001 * side, 0), -30);
      const fillet = sample(18, (t) => {
        const l = between(a, b, t), m = between(b, c, t), r = between(c, d, t);
        return between(between(l, m, t), between(m, r, t), t);
      });
      return [shaft(collar, side), ...fillet, ...sample(44, (t) => main(u + side * 0.44 * t, 0))];
    };
    skin(main, 16, [...half(-1).reverse(), ...half(1), ...edge(main, 1).reverse()]);
    const slot = (x, y) => P(x, collar + 67 + y, 0);
    const end = (sign) => sample(12, (u) => slot(sign * 5 * cos(PI * u), sign * (38 + 5 * sin(PI * u))));
    face([...end(-1), ...end(1)], ink, 0);
    for (const y of [-27, 27]) dot(slot(0, y), 1.95, bg);
    const s = 0.5 + 0.44 * sin(clock * 0.72 - 0.85);
    const alpha = draft * open(Math.abs(s - 0.5), 0.065, 0.15);
    if (alpha > 0) {
      line(sample(20, (v) => main(s, v)), alpha, 1.45);
      line(sample(20, (v) => alt(s, v)), alpha * 0.77, 1.1);
      line([main(s, 0.5), alt(s, 0.5)], alpha * 0.52, 0.8, ink, true);
      dot(main(s, 0.5), 2.1 * alpha);
    }
    return (u) => main(u, 1);
  }

  function radio(p, clock) {
    const lift = open(p, 0, 0.78), f = open(p, 0.24, 0.98);
    const P = view(27 + 28 * (1 - lift), 21 + 30 * (1 - lift), 0, -40);
    const glass = (u, v, d = 0) => P(u, d - v * 0.21, -v);
    const rim = (w, h, r, d) =>
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([a, b], j) =>
        sample(9, (t) => glass((w / 2 - r) * a + r * cos(((j + t + 2) * PI) / 2), (h / 2 - r) * b + r * sin(((j + t + 2) * PI) / 2), d))
      );
    face(rim(174, 317, 23, -15), right, 1.2);
    face(rim(174, 317, 23, -10), left);
    for (const [a, b] of [[-76, -47], [-34, -5]]) {
      face([glass(-88, a, -11), glass(-88, b, -11), glass(-88, b, -4), glass(-88, a, -4)], ink);
    }
    face(rim(174, 317, 23, 0), right, 1.2);
    face(rim(163, 306, 19, 0), top, 1.15);
    const wave = (u, d = 0) => {
      const x = u * 500 - 250, phase = clock * 3.3;
      const a = (0.28 + 0.72 * sin(x * 0.025 + phase * 0.34) ** 2) * Math.pow(sin(u * PI), 0.65);
      return [x, 0.035 * x + f * a * (40 * sin(x * 0.152 + phase + d) + 13 * sin(x * 0.283 - phase + d))];
    };
    plane(glass(0, 0), glass(1, 0), glass(0, 1), () => {
      ctx.fillStyle = ink;
      ctx.beginPath(); ctx.roundRect(-19, -142, 38, 6, 3); ctx.fill();
      ctx.textAlign = "center";
      type("DE   /   RADIO", 0, -101, 12, ink, true);
      type("Hallo.", 0, -57, 36);
      for (let j = -12; j <= 12; j++) {
        ctx.fillStyle = j % 4 ? dim : ink;
        ctx.fillRect(j * 5, 57, 1, j % 4 ? 6 : 11);
      }
      ctx.fillStyle = ink;
      ctx.fillRect(-2 + 18 * sin(clock * 0.6), 53, 3, 16);
      dot([0, 103], 19, ink);
      ctx.fillStyle = bg;
      for (const a of [-1, 1]) {
        ctx.fillRect(a * 4 - 1.8, 96, 3.6, 14);
        const x = a * 44;
        face([[x - 5 * a, 97], [x + 4 * a, 103], [x - 5 * a, 109]], ink, 0);
        ctx.fillStyle = ink;
        ctx.fillRect(x + 6 * a - 1, 97, 2, 12);
        ctx.fillStyle = bg;
      }
      ctx.fillStyle = ink;
      ctx.fillRect(-22, 140, 44, 2);
    });
    const signal = (u, d = 0) => glass(...wave(u, d));
    for (const d of [-2, -1, 1, 2]) line(sample(185, (u) => signal(u, d * 0.52)), f * (0.36 - 0.1 * Math.abs(d)), 0.92);
    for (let j = 0; j <= 50; j++) {
      const x = j * 10 - 250;
      if (Math.abs(x) > 100) line([glass(x, -4), glass(x, 4)], 0.44 * f, 0.85);
    }
    return (u) => signal(u);
  }

  function swap(p, clock) {
    const P = view(0, 14, 0, 79);
    const lane = (u, r = 1) => P(-205 * cos(u * PI) * r, 205 * sin(u * PI) * r, 0);
    function route(back) {
      const start = back ? 1 : 0;
      if (back) line(sample(80, (u) => lane(start + u)), 0.54, 1.4);
      for (const r of [1.15, 0.85]) line(sample(80, (u) => lane(start + u, r)), 0.38, 0.9, ink, r < 1);
      for (let j = 0; j < 2; j++) {
        const t = (0.23 + clock * 0.175 + j) % 2;
        if ((t >= 1) !== back) continue;
        for (let i = 2; i <= 6; i++) dot(lane(t - i * 0.024, 1.15), 3 - i * 0.32);
        cube(view(36, 26, ...lane(t, 1.15)), 0, 0, 0, 25);
      }
      for (const u of [0.11, 0.9]) {
        const a = lane(start + u, 0.85), b = lane(start + u + 0.045, 0.85);
        const dx = b[0] - a[0], dy = b[1] - a[1], h = 4 / Math.hypot(dx, dy);
        face([b, [a[0] - dy * h, a[1] + dx * h], [a[0] + dy * h, a[1] - dx * h]], ink, 0);
      }
    }
    route(true);
    const lift = open(p, 0, 0.82), size = 0.32 + 0.68 * lift;
    const turn = sin(clock * 0.7 + 0.64 - 1.6 * (1 - lift));
    const Q = view(19 * turn, 11 + 3.5 * turn * turn, 0, -55 + 3 * sin(clock * 1.55), true);
    const radius = 94, waist = 10, shoulder = -17, cut = -78, keel = -158;
    const vertex = (x, y, z) => Q(x * size, y * size, keel + (z - keel) * size);
    function facet(a, b, c) {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if (nz <= 0) return;
      const n = Math.hypot(nx, ny, nz);
      const key = Math.max(0, (-0.8 * nx - 0.36 * ny + 0.48 * nz) / n);
      const bounce = Math.max(0, (-0.8 * nx + 0.58 * ny + 0.2 * nz) / n);
      const light = 0.1 + 0.67 * key + (0.14 * nz) / n + 0.29 * Math.max(0, -ny / n) ** 2 + 0.28 * bounce ** 5;
      face([a, b, c], facetTint(light));
    }
    const crown = vertex(0, 0, 168), base = vertex(0, 0, -43);
    const rim = [vertex(radius, 0, waist), vertex(0, radius, waist), vertex(-radius, 0, waist), vertex(0, -radius, waist)];
    for (let j = 0; j < 4; j++) {
      const a = rim[j], b = rim[(j + 1) % 4];
      facet(crown, a, b);
      facet(base, b, a);
    }
    const depth = (radius * (cut - keel)) / (shoulder - keel);
    const r = vertex(radius, 0, shoulder), l = vertex(-radius, 0, shoulder);
    const near = vertex(0, depth, cut), far = vertex(0, -depth, cut), tip = vertex(0, 0, keel);
    facet(r, near, far); facet(l, far, near);
    facet(tip, near, r); facet(tip, l, near); facet(tip, far, l); facet(tip, r, far);
    return { curve: lane, foreground: () => route(false) };
  }

  function surface(p, clock, hash) {
    const P = view(32 + 10 * (1 - p), 29, 0, 26), f = open(p, 0.08, 0.84);
    const height = (x, y) => 15 + 172 * exp(-((x - 50) ** 2 / 5900 + (y + 17) ** 2 / 3900)) + 96 * exp(-((x + 98) ** 2 / 3800 + (y - 27) ** 2 / 2300));
    const point = (x, y) => P(x, y, height(x, y) * f);
    const width = 181, depth = 139;
    const corners = (z) => [P(-width, -depth, z), P(width, -depth, z), P(width, depth, z), P(-width, depth, z)];
    const base = corners(0);
    line([...base, base[0]], 0.6, 0.95);
    for (let j = 0; j < 3; j++) line(corners(45 * (j + 1)).slice(0, 3), 0.42, 0.85, ink, true);
    for (let j = 0; j < 3; j++) line([base[j], corners(162)[j]], 0.62, 0.9);
    for (let j = 0; j <= 16; j++) {
      const x = width * (j / 8 - 1), y = depth * (j / 8 - 1);
      line([P(x, -depth, 0), P(x, depth, 0)], 0.2, 0.8);
      line([P(-width, y, 0), P(width, y, 0)], 0.2, 0.8);
    }
    const cut = 20 + 77 * sin(clock * 0.62);
    const row = (y, n = 32) => sample(n, (u) => point((u * 2 - 1) * width, y));
    const rows = 24;
    let back = row(-depth);
    for (let j = 1; j <= rows; j++) {
      const y = depth * ((2 * j) / rows - 1), front = row(y);
      face([...back, ...front.slice().reverse()], top, 0);
      line(back, 0.68, 0.85);
      ctx.save();
      ctx.globalAlpha *= 0.69;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 0.84 * pen;
      ctx.beginPath();
      for (let i = 0; i < back.length; i++) {
        ctx.moveTo(...back[i]);
        ctx.lineTo(...front[i]);
      }
      ctx.stroke();
      ctx.restore();
      back = front;
    }
    line(back);
    for (let j = 0; j < 27; j++) {
      const a = parseInt(hash.slice(2 * j, 2 * j + 2), 16);
      const x = (((j * 11) % 27) - 13) * 12, y = a - 128, h = height(x, y) * f;
      const q = point(x, y), r = P(x, y, h + f * (14 + (a % 41)));
      line([q, r], 0.7, 0.92, ink, true);
      dot(r, 2.7);
    }
    const trace = (u) => point((u * 2 - 1) * width, cut);
    for (const u of [0, 0.5, 1]) dot(trace(u), 3.6, ink);
    return trace;
  }

  function merge(p, clock) {
    const P = view(32, 30, 0, -43), head = P(204, 0, 0), phase = clock * 0.22;
    const split = -200, join = 113;
    const main = (u) => P(-274 + 419 * u, 0, 0);
    const branch = (u, j) => {
      const f = open(p, 0.065, 0.6), bend = open(u, 0, 0.29) * (1 - open(u, 0.71, 1));
      return P(split + (join - split) * u, 0, j * 135 * f * bend);
    };
    for (const j of [-1, 1]) {
      const end = open(p, 0, 0.74);
      line(sample(90, (u) => branch(u * end, j)), 0.88, 1.2);
    }
    function foreground() {
      const run = (phase + 0.94) % 1, s = 82 * open(p, 0.38, 0.89);
      const node = (pt) => { dot(pt, 7, top, ink); dot(pt, 3); };
      for (const x of [-274, split, join]) node(P(x, 0, 0));
      for (const j of [1, 0, -1]) {
        const t = part(run, 0.055 * (1 - j), 0.73 + 0.055 * (1 - j));
        const q = branch(0.38, j), k = branch(0.68, j);
        const f = open(p, 0.12 + (1 - j) * 0.065, 0.56 + (1 - j) * 0.065);
        ctx.save();
        ctx.globalAlpha *= f;
        const A = view(32, 30, q[0], q[1] - 26 * (1 - f));
        const w = (38 + 7 * Math.sin(PI * open(t, 0.22, 0.58))) * f;
        if (t > 0 && t < 1) dot(branch(t, j), 4.5, ink, bg);
        cube(A, 0, 0, 0, w);
        const checked = part(t, 0.65, 0.75);
        dot(k, 13, checked ? ink : top, ink);
        if (checked) line([[k[0] - 5, k[1]], [k[0] - 1, k[1] + 4], [k[0] + 6, k[1] - 4]], checked, 2, bg);
        ctx.restore();
      }
      if (!s) return;
      const H = view(32, 30, head[0], head[1] + 12 * (1 - p));
      const h = s / 2;
      box(H, 0, 0, h, s, s, s, top, left, right, 1.25);
      for (let m = 1; m <= 3; m++) {
        const z = h - (s * m) / 4;
        line([H(-h, -h, z), H(-h, h, z)], 0.65, 0.9);
      }
      const light = H(0, 0, h), wave = (phase + 0.07) % 1;
      dot(light, 5, live);
      if (wave < 0.34) {
        ctx.globalAlpha *= 1 - wave / 0.34;
        line(sample(42, (u) => H((8 + wave * 72) * cos(u * tau), (8 + wave * 72) * sin(u * tau), h)), 1, 1.5, live);
      }
    }
    return { curve: main, foreground };
  }

  // One drawing per panel, newest first
  const models = [merge, surface, swap, radio, hydrofoil];
  const elapsed = models.map(() => 0);

  function paint(t, dt, bad) {
    if (!dirty && last === t && bad === invalid && (!dt || bad || !t)) return;
    dirty = false;
    last = t;
    invalid = bad;
    faces.length = 0;
    trace = null;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (t <= 0 || !H || !W) return;
    ctx.translate(ox, oy);
    ctx.scale(k, k);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    grid(open(t, 0, 0.6));
    const i = Math.ceil(t) - 1, q = t - i, prev = i - 1;
    const front = [];
    const render = (j, p, alpha) => {
      // Keep both clocks running through the crossfade, even when scrolling backwards.
      if (!bad) elapsed[j] += dt;
      ctx.save();
      ctx.globalAlpha = alpha * (bad ? 0.2 : 1);
      const model = models[j](p, elapsed[j], BLOCKS[j].hash);
      if (model.foreground) front.push({ draw: model.foreground, opacity: ctx.globalAlpha });
      ctx.restore();
      return model.curve || model;
    };
    // Start both models together. The shared stroke reaches its new path as the fade ends.
    const fade = open(q, 0, 0.5);
    const from = prev >= 0 && fade < 1 ? render(prev, 1 - fade, 1 - open(q, 0, 0.38)) : null;
    const to = render(i, q, fade);
    const points = sample(256, (u) => {
      const p = to(u);
      return from ? between(from(u), p, open(q, 0.14 * u, 0.36 + 0.14 * u)) : p;
    });
    if (i === 0 && q < 0.6) points.length = 1 + Math.floor(256 * open(q, 0, 0.6));
    if (!bad && q === 1) trace = points;
    line(points, bad ? 0.45 : 1, 1.65, ink, bad);
    for (const layer of front) {
      ctx.save();
      ctx.globalAlpha = layer.opacity;
      layer.draw();
      ctx.restore();
    }
  }
  function hit(e) {
    if (!trace) return false;
    const x = e.offsetX * dpr, y = e.offsetY * dpr;
    path(trace);
    ctx.lineWidth = 12 / k;
    if (ctx.isPointInStroke(x, y)) return true;
    return faces.some((points) => {
      path(points, true);
      return ctx.isPointInPath(x, y);
    });
  }
  return { fit, paint, hit };
}

export function setupChain() {
  const panels = $("panels");
  const ticks = $("ticks");
  const P = [...panels.children];
  const T = [...ticks.children];
  // The page reads newest first: panel i holds block n - 1 - i, and its parent is panel i + 1.
  // Hydrated from the pre-rendered semantic HTML (zero text duplication in JS!)
  const BLOCKS = P.map((p) => ({
    n: +p.dataset.n,
    date: p.dataset.date,
    hash: p.dataset.hash,
    parent: p.dataset.parent,
    title: p.querySelector("h3").textContent,
    txs: [...p.querySelectorAll("li>span:last-child")].map((s) => s.textContent),
  }));
  // Screen readers get every block as one list. In the panels they only find the rows that hold a link, and the panels
  // out of view are visibility:hidden, so Tab reaches the link of the block in view and no other.
  const say = (p, i) => `<li><h3>${BLOCKS[i].title}</h3><p>${p.querySelector(".d").textContent}. ${[...p.querySelectorAll("li>span:last-child")].map((s) => s.innerHTML.replaceAll("<a", '<a tabindex="-1"')).join(". ")}.</p></li>`;
  panels.insertAdjacentHTML("beforebegin", `<ol class="sr">${P.map(say).join("")}</ol>`);
  P.forEach((p) => {
    const mute = p.querySelector("a") ? [...p.querySelectorAll(".num,h3,.tid,li,.hashes")].filter((e) => !e.querySelector("a")) : [p];
    mute.forEach((e) => e.setAttribute("aria-hidden", "true"));
  });

  const art = careerModels($("careerCv"), BLOCKS);
  const onScreen = watch($("chain"));
  const n = BLOCKS.length;

  const tl = anim.timeline({ paused: true });
  // Fit each drawing to the panel's 0.46s handoff, including when playing backwards.
  const stepDuration = 0.5;
  const times = BLOCKS.map((_, i) => (i + 1) * stepDuration);
  tl.to({ v: 0 }, { v: 1, duration: n * stepDuration, ease: "none" }, 0);
  P.forEach((_, i) => Fx.swap(tl, P, i, i * stepDuration));

  const inherited = document.createElement("span");
  inherited.className = "inherited";
  inherited.hidden = true;
  panels.after(inherited);
  // The parent hash of the newer panel (a) is the hash of the older one (b): one copy slides from row to row
  let rows = [], handoff = null;
  function releaseHash() {
    if (!handoff) return;
    handoff.a.style.visibility = handoff.b.style.visibility = "";
    handoff = null;
    inherited.hidden = true;
  }
  function carryHash() {
    if (!handoff) return;
    const { k, forward, a, b } = handoff;
    const f = clamp((tl.time() - times[k - 1]) / 0.46, 0, 1);
    if (forward ? f === 1 : f === 0) { releaseHash(); return; }
    if (!forward && f === 1) return;
    a.style.visibility = b.style.visibility = "hidden";
    inherited.hidden = false;
    const q = f * f * (3 - 2 * f);
    const start = rows[k - 1], end = rows[k];
    inherited.style.transform = `translate3d(${start.x}px,${start.p + (end.h - start.p) * q}px,0)`;
    inherited.style.color = f < 0.28 ? "var(--faint)" : "var(--ink)";
  }
  tl.eventCallback("onUpdate", carryHash);

  const settled = (i) => Math.abs(tl.time() - times[i]) < 0.01;
  let nextAge = 0;
  let current = -1;
  let showAge = () => {};

  const sec = stepped({
    trigger: "#chain",
    tl,
    times,
    onProgress: (p) => anim.set("#rail", { scaleX: p }),
    onState: (i, prev, inst) => {
      releaseHash();
      current = i;
      if (!inst && !forged && Math.min(i, prev) >= 0 && Math.abs(i - prev) === 1 && rows[i] && rows[prev]) {
        const k = Math.max(i, prev);
        inherited.textContent = shortHash(BLOCKS[k].hash);
        handoff = { k, forward: i > prev, a: P[k - 1].querySelector(".p"), b: P[k].querySelector(".h") };
        carryHash();
      }
      if (!inst && P[i]) Fx.panel(P[i], i > prev);
      showAge(i);
      if (!inst && !forged && i > prev) {
        const from = BLOCKS[prev];
        Fx.decode(P[i].querySelector(from ? ".p" : ".h"), { old: from && shortHash(from.parent), dur: 0.47 });
      }
      wake();
    },
  });
  T.forEach((t, k) => (t.onclick = () => (k === current ? verify(k) : Stepper.glide(sec.stops()[k]))));
  sec.fit = () => {
    art.fit();
    releaseHash();
    rows = P.map((p) => {
      const h = p.querySelector(".h"), b = p.querySelector(".p");
      return h && b && h.offsetHeight ? { x: panels.offsetLeft + h.offsetLeft, h: panels.offsetTop + h.offsetTop, p: panels.offsetTop + b.offsetTop } : null;
    });
  };
  sec.chain = [...BLOCKS].reverse();

  const born = Date.UTC(2000, 9, 1, 3);
  const YR = 365.2425 * 864e5;
  const ageEl = $("age");
  const atDate = (d) => {
    if (d === "now") return Date.now();
    const [y, m] = d.split("-").map(Number);
    return m ? Date.UTC(y, m - 1, 15) : Date.UTC(y, 6, 1);
  };
  const ageOf = (i) => (atDate(BLOCKS[i].date) - born) / YR;
  // d: how much of the fraction shows. Only the head's age is exact, and at 1 it is live
  const age = { v: ageOf(0), d: 1, i: 0 };
  let shown = "";
  const paintAge = () => {
    const places = Math.round(age.d * 8);
    const s = places ? (age.d === 1 ? (Date.now() - born) / YR : age.v).toFixed(places) : String(Math.floor(age.v));
    if (s !== shown) ageEl.textContent = shown = s;
  };
  const sayAge = () => ($("ageSr").textContent = `${age.i ? "At this block" : "Now"}, age ${Math.floor(ageOf(age.i))}.`);
  showAge = (i) => {
    i = Math.max(i, 0);
    if (i === age.i) return;
    age.i = i;
    sayAge();
    const to = { v: ageOf(i), d: i ? 0 : 1 };
    anim.killTweensOf(age);
    if (REDUCED || S.paused) {
      Object.assign(age, to);
      paintAge();
      return;
    }
    anim.to(age, { ...to, duration: 0.5, ease: "power2.out", onUpdate: paintAge, onComplete: paintAge });
  };
  paintAge();
  sayAge();

  anim.ticker.add((t, dt) => {
    if (!onScreen.on || document.hidden) return false;
    const running = sec.ambient;
    art.paint(tl.time() / stepDuration, running ? Math.min(dt / 1000, 0.05) : 0, !!forged && current <= forged.at);
    if (running && age.d === 1 && t >= nextAge) {
      paintAge();
      nextAge = t + 1;
    }
    return running;
  });

  function verify(i) {
    if (i < 0 || forged || Stepper.busy || !settled(i)) return;
    const b = BLOCKS[i];
    const parent = BLOCKS[i + 1]?.hash ?? "0".repeat(64);
    if (b.parent !== parent || blockHash(b.n, { date: b.date, ...read(P[i]) }, parent) !== b.hash) return;
    T[i].setAttribute("aria-pressed", "true");
    const h = P[i].querySelector(".h");
    h.classList.remove("proof");
    requestAnimationFrame(() => !forged && current === i && h.classList.add("proof"));
  }
  drawingPress($("careerCv"), (e) => (current >= 0 && art.hit(e) ? current : null), verify);
  drawingPress(panels, (e) => (e.target.closest(".hashes .h") ? current : null), verify);

  // Tamper-evident chain easter egg
  const read = (p) =>
    p
      ? { title: p.querySelector("h3")?.textContent ?? "", txs: [...p.querySelectorAll("li>span:last-child")].map((s) => s.textContent) }
      : { title: "", txs: [] };
  const CANON = P.map((p) => p.innerHTML);
  const READ = P.map((p) => JSON.stringify(read(p)));
  const note = (s) => ($("progLabel").textContent = s);
  let forged = null, reorgT = 0, labT = 0;
  const mo = new MutationObserver((recs) => {
    if (
      recs.some((r) => {
        const e = r.target.nodeType === 1 ? r.target : r.target.parentElement;
        return !e || e === panels || !e.closest(".hashes,.num");
      })
    )
      check();
  });
  mo.observe(panels, { childList: true, characterData: true, subtree: true });

  // An edit breaks its own block and every newer one, whose hashes were built on it: panels 0 to `at`
  function check() {
    const live = BLOCKS.map((b) => panels.querySelector(`[data-n="${b.n}"]`));
    let at = n - 1;
    while (at >= 0 && JSON.stringify(read(live[at])) === READ[at]) at--;
    if (at < 0) {
      forged ? heal(false) : (panels.children.length !== n || live.some((p, k) => p !== P[k] || p !== panels.children[k])) && (panels.replaceChildren(...P), mo.takeRecords());
      return;
    }
    // Rehash from the edited block up to the head
    const hs = [];
    let par = BLOCKS[at].parent;
    for (let k = at; k >= 0; k--) {
      par = blockHash(BLOCKS[k].n, { date: BLOCKS[k].date, ...read(live[k]) }, par);
      hs.push(par);
    }
    const first = forged?.at !== at;
    releaseHash();
    live.forEach((p, k) => {
      const bad = k <= at;
      T[k].classList.toggle("bad", bad);
      if (!bad) {
        if (p.querySelector(".bad")) p.innerHTML = CANON[k];
        return;
      }
      T[k].removeAttribute("aria-pressed");
      if (!p) return;
      p.querySelector(".h")?.classList.remove("proof");
      if (k < at) p.querySelector(".p")?.classList.add("x");
      // The middle blocks have no pill of their own, so a forged one gets it here. Healing puts the panel's own HTML back
      let pill = p.querySelector(".num .pill");
      if (!pill) p.querySelector(".num .d")?.before((pill = document.createElement("span")));
      if (pill) {
        pill.className = "pill bad";
        pill.textContent = "invalid";
      }
    });
    forged = { at, hs };
    const hb = live[at]?.querySelector(".hashes .h");
    if (hb) {
      hb.classList.add("x");
      first ? scramble(hb, shortHash(hs[0]), 500) : ((hb._s = 0), (hb.textContent = shortHash(hs[0])));
      if (!live[at].querySelector("b.canon")) hb.insertAdjacentHTML("afterend", `<span>canon</span><b class="canon">${shortHash(BLOCKS[at].hash)}</b>`);
    }
    mo.takeRecords();
    wake();
    if (first) {
      clearTimeout(labT);
      note(`#${BLOCKS[at].n} forged · ${at ? `${at} unlinked` : "rejected"}`);
    }
    clearTimeout(reorgT);
    reorgT = setTimeout(() => heal(true), 2400);
  }

  function heal(loud) {
    const f = forged;
    if (!f) return;
    forged = null;
    clearTimeout(reorgT);
    panels.replaceChildren(...P);
    P.forEach((p, k) => { if (p.innerHTML !== CANON[k]) p.innerHTML = CANON[k]; });
    T.forEach((t) => t.classList.remove("bad"));
    mo.takeRecords();
    wake();
    if (!loud) {
      note("");
      return;
    }
    const pnl = P[f.at];
    const hb = pnl.querySelector(".hashes .h");
    if (hb) {
      hb.textContent = shortHash(f.hs[0]);
      scramble(hb, hb.dataset.h, 900);
    }
    if (!REDUCED) anim.fromTo(pnl.querySelectorAll("h3,li"), { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.45, stagger: 0.04, ease: "power3.out", clearProps: "opacity,transform" });
    const depth = f.at + 1;
    note(`Reorg · depth ${depth}`);
    clearTimeout(labT);
    labT = setTimeout(() => { if (!forged) note(""); }, 2600);
    const b = BLOCKS[f.at];
    const tag = b.n === 0 ? "genesis" : f.at === 0 ? "head" : f.at === 1 ? "justified" : "finalized";
    glog("WARN", "Invalid block: hash mismatch", { number: b.n, hash: gh(f.hs[0]), want: gh(b.hash), status: tag });
    console.table(BLOCKS.slice(0, depth).reverse().map((b, k) => ({ block: `#${b.n}`, title: b.title, canonical: shortHash(b.hash), yours: shortHash(f.hs[k]), link: k ? "✗ parent unknown" : "✓ parent ok, hash changed" })));
    glog("INFO", "Chain reorg", { drop: depth, add: depth, number: BLOCKS[0].n, hash: gh(BLOCKS[0].hash) });
    gsay(
      tag === "genesis"
        ? "nice try. that’s genesis: there’s nothing before it to argue with."
        : tag === "finalized"
          ? `nice try. block #${b.n} is finalized. reverting it would burn a third of all staked ETH.`
          : tag === "justified"
            ? `close. block #${b.n} is only justified, but it finalizes in an epoch, and you’re not a validator.`
            : "the head is the one block that can still reorg. just not by editing the HTML."
    );
  }
  return sec;
}
