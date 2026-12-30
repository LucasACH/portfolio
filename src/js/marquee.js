import { anim, ST } from "./engine.js";
import { $, clamp, smooth, REDUCED, S, theme, onThemeChange } from "./shared.js";

export function setupMarquee() {
  const tr = $("track");
  const fold = $("fold");
  const band = tr.parentElement;
  // Pre-rendered track has 1 copy of items; clone twice for seamless infinite scroll
  const singleCount = tr.children.length;
  if (singleCount && !REDUCED) {
    const one = tr.innerHTML;
    tr.innerHTML = one + one + one;
  }
  if (REDUCED) return () => false;

  const sheet = document.createElement("div");
  const tile = document.createElement("canvas");
  const pen = tile.getContext("2d");
  const rule = document.createElement("i");
  const size = 384;
  sheet.setAttribute("aria-hidden", "true");
  sheet.style.cssText = "position:absolute;top:0;left:0;width:100%;height:200dvh;overflow:clip;pointer-events:none;z-index:1;opacity:0";
  rule.style.cssText = "position:absolute;top:0;left:0;width:2px;margin-left:-1px;border-block:1px solid var(--ink);opacity:.7";
  tile.style.cssText = `display:block;width:${size}px;height:${size}px`;
  sheet.append(rule, tile);
  document.body.appendChild(sheet);

  let scale = 1;
  let ink = theme.css.ink;
  let bg = theme.css.bg;
  onThemeChange((th) => {
    ink = th.css.ink;
    bg = th.css.bg;
  });

  let x = 0, base = 0, dir = -1, W = 0, H = 0, Y = 0, lane = 0, icons = [], icon = null, roof = null, top = 0;
  let narrow = false, gutter = 0, margin = 0, copy = 0;

  const measure = () => {
    const row = tr.getBoundingClientRect(), bar = band.getBoundingClientRect(), hd = $("shieldHd");
    ink = theme.css.ink;
    bg = theme.css.bg;
    scale = Math.min(devicePixelRatio || 1, 3);
    tile.width = tile.height = Math.round(size * scale);
    rule.style.height = bar.height + "px";
    const label = hd.querySelector(".label").getBoundingClientRect();
    const link = hd.querySelector(".verify").getBoundingClientRect();
    narrow = S.compact;
    margin = innerWidth - 29;
    copy = $("hleft").getBoundingClientRect().top - fold.getBoundingClientRect().top;
    lane = link.left > label.right ? (link.left + label.right) / 2 : margin;
    gutter = link.left > label.right ? link.left - label.right : 0;
    W = tr.children[singleCount].getBoundingClientRect().left - tr.children[0].getBoundingClientRect().left;
    H = fold.offsetHeight;
    top = H - bar.height;
    icons = [...tr.querySelectorAll("svg")].map((el) => {
      const r = el.getBoundingClientRect();
      Y = top + r.top - bar.top + r.height / 2;
      return { x: r.left - row.left + r.width / 2, u: r.width / 24 };
    });
    icon = roof = null;
    if (!W) {
      sheet.style.opacity = 0;
      S.carry.active = false;
    }
  };
  ST.addEventListener("refresh", measure);

  const mixN = (a, b, t) => a + (b - a) * t;
  const clear = () => {
    sheet.style.opacity = 0;
  };

  anim.ticker.add((t, dt) => {
    if (!W || REDUCED || document.hidden) return false;
    const p = clamp(scrollY / H, 0, 1);
    if (p < 1 && !S.carry.skip && !S.paused && Math.abs(S.velocity) > 0.5) dir = S.velocity > 0 ? -1 : 1;
    if (!p || p === 1 || S.carry.skip) {
      if (S.carry.active) {
        clear();
        S.carry.active = false;
      }
      if (p === 1 || S.carry.skip) return false;
      icon = roof = null;
      if (S.paused) return false;
      x += (dir * Math.min(dt, 50)) / 16.7;
      if (x <= -W) x += W;
      if (x > 0) x -= W;
      tr.style.transform = `translate3d(${x}px,0,0)`;
      return true;
    }
    if (!icon) {
      base = x;
      const aim = narrow ? margin : lane + Math.min(innerWidth * 0.23, 260);
      icon = icons.reduce((a, b) => (Math.abs(b.x + base - aim) < Math.abs(a.x + base - aim) ? b : a));
      roof = S.carry.take();
    }
    const q = p < 0.5 ? Math.cbrt(p / 4) : 1 - Math.cbrt((1 - p) / 4);
    if (!S.carry.active) sheet.style.opacity = 1;
    S.carry.phase = q;
    S.carry.active = true;
    if (!S.paused) {
      x = narrow
        ? mixN(mixN(base, margin - icon.x, smooth(0, 0.37, q)), lane - icon.x, smooth(0.455, 0.604, q))
        : mixN(base, lane - icon.x, smooth(0.04, 0.576, q));
    }
    const h = 1 - smooth(0.14, 0.46, Math.abs(q - 0.5));
    const X = icon.x + x;
    const len = h * Math.min(innerWidth * 0.23, 310);
    rule.style.opacity = 0.7 * smooth(96, 170, H - scrollY);
    rule.style.transform = `translate3d(${X}px,${top}px,0) scaleX(${len})`;
    tr.style.transform = `translate3d(${x}px,0,0)`;
    return !S.paused;
  });

  return () => {
    if (!S.carry.active || !icon) return false;
    if (!roof || !S.carry.seat || S.paused || gutter < 17 || S.carry.phase > 0.82) {
      tile.style.opacity = 0;
      return false;
    }
    const q = S.carry.phase;
    const X = icon.x + x;
    const u = icon.u;
    const down = q > (narrow ? 0.54 : 0.505);
    const target = down ? S.carry.seat : roof;
    const cx = (target[0][0] + target[2][0]) / 2;
    const cy = (target[0][1] + target[2][1]) / 2;
    const a = down ? smooth(narrow ? 0.56 : 0.525, 0.798, q) : 1 - smooth(0.055, narrow ? 0.523 : 0.466, q);
    const opening = smooth(0, narrow ? 0.47 : 0.56, a);
    const height = 10 * u * (1 - opening) + a * (1 - a) * (narrow ? 30 : 53);
    let centre = mixN(X, cx, down ? smooth(0.29, 0.98, a) : smooth(0, 0.87, a));
    let y = mixN(Y - 5 * u, cy, a);
    if (narrow && !down) {
      centre = mixN(cx, X, smooth(0.08, 0.322, q));
      const above = copy - 38;
      const below = top - 153;
      y = mixN(cy, above, smooth(0.07, 0.325, q)) + (below - above) * smooth(0.317, 0.474, q) + (Y - 5 * u - below) * smooth(0.481, 0.523, q);
    }
    const corners = [
      [0, -5],
      [9, 0],
      [0, 5],
      [-9, 0],
    ].map(([vx, vy], i) => [centre + mixN(vx * u, target[i][0] - cx, opening), y + mixN(vy * u, target[i][1] - cy, opening)]);
    const [A, B, C, D] = corners;
    const E = [B[0], B[1] + height];
    const F = [C[0], C[1] + height];
    const G = [D[0], D[1] + height];
    const leg = down ? A : F;
    const joint = [X, Y + (down ? 10 : -10) * u];
    const length = Math.hypot(leg[0] - X, leg[1] - joint[1]);
    const wire = (1 - smooth(86, 154, length)) * smooth(90, 148, joint[1] - scrollY) * smooth(2, 13, length);
    const l = Math.round(centre - size / 2);
    const tp = Math.round(y - size / 2);
    tile.style.transform = `translate3d(${l}px,${tp}px,0)`;
    tile.style.opacity = 1 - smooth(0.79, 0.82, q);
    pen.setTransform(scale, 0, 0, scale, -scale * l, -scale * tp);
    pen.clearRect(l, tp, size, size);
    pen.lineJoin = "round";
    pen.strokeStyle = ink;
    pen.fillStyle = bg;
    if (wire > 0) {
      pen.globalAlpha = wire;
      pen.lineWidth = 1.2;
      pen.beginPath();
      pen.moveTo(...leg);
      pen.lineTo(...joint);
      pen.stroke();
      pen.globalAlpha = 1;
    }
    pen.lineWidth = 1.9;
    pen.beginPath();
    pen.moveTo(...A);
    for (const v of [B, E, F, G, D]) pen.lineTo(...v);
    pen.closePath();
    pen.fill();
    pen.stroke();
    if (height > 0.01) {
      pen.lineWidth = 1.55;
      pen.beginPath();
      pen.moveTo(...D);
      pen.lineTo(...C);
      pen.lineTo(...B);
      pen.moveTo(...C);
      pen.lineTo(...F);
      pen.stroke();
    }
    return false;
  };
}
