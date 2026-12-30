import { anim, ST, wake } from "./engine.js";
import { $, clamp, REDUCED, FINE, S, GREET } from "./shared.js";
import { HEX } from "./keccak.js";
import { Stepper } from "./stepper.js";

export function setupFooter(openLetter) {
  const orb = $("orb");
  orb.onclick = (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    Stepper.travel(0, { immediate: true });
    openLetter();
  };
  orb.addEventListener("pointerdown", () => orb.classList.add("pressed"));
  for (const k of ["pointerup", "pointercancel", "pointerleave", "lostpointercapture"]) {
    orb.addEventListener(k, () => orb.classList.remove("pressed"));
  }
  if (REDUCED) return;
  const gm = anim.from("#footer .gm .mask>span", { yPercent: 110, duration: 1.1, stagger: 0.1, ease: "power3.out", scrollTrigger: { trigger: "#footer", start: "top 55%" } });
  const cta = anim.from(".fcta", { opacity: 0, y: 30, duration: 1, ease: "power3.out", scrollTrigger: { trigger: "#footer", start: "top 45%" } });
  const wm = $("bigwm"), dot = $("seal"), bar = $("footer").querySelector(".fbar");
  const place = (p) => {
    const u = clamp((p - 0.83) / 0.17, 0, 1);
    const f = clamp((p - 0.68) / 0.27, 0, 1);
    wm.style.transform = p < 1 ? `translate3d(0,${60 * (1 - p)}%,0)` : "";
    dot.style.opacity = clamp(3 * u, 0, 1);
    dot.style.transform = u < 1 ? `translateY(${-40 * (1 - u * u)}px)` : "";
    bar.style.setProperty("--close", f);
    bar.style.setProperty("--wet", 1 - u * u);
  };
  place(0);
  ST.create({ trigger: "#footer", start: "top bottom", end: "top top", onUpdate: (s) => place(s.progress) });
  window.FooterFx = { gm, cta, place };
}

export function setupMisc() {
  // Theme switch
  const d = document.documentElement, btn = $("themeBtn"), os = matchMedia("(prefers-color-scheme: dark)");
  const meta = document.querySelector('meta[name="theme-color"]');
  const isDark = () => (d.dataset.theme ? d.dataset.theme === "dark" : os.matches);
  const paint = () => {
    btn.setAttribute("aria-pressed", isDark());
    if (meta) meta.content = isDark() ? "#0B0B0B" : "#F4F4F2";
  };
  try {
    const t = localStorage.getItem("theme");
    if (t === "dark" || t === "light") d.dataset.theme = t;
  } catch {}
  const half = btn.querySelector("path");
  let flip = null, revision = 0;
  const change = (next) => {
    const ticket = ++revision;
    d.classList.add("changing-pen");
    if (next) {
      d.dataset.theme = next;
      try { localStorage.setItem("theme", next); } catch {}
    }
    paint();
    requestAnimationFrame(() => requestAnimationFrame(() => ticket === revision && d.classList.remove("changing-pen")));
  };
  paint();
  os.addEventListener?.("change", () => !d.dataset.theme && change());
  btn.onclick = () => {
    flip?.progress(1);
    const dark = isDark(), next = dark ? "light" : "dark";
    if (REDUCED || S.paused || document.hidden) return change(next);
    const turn = { x: dark ? -1 : 1 };
    const ink = () => (half.style.transform = `scaleX(${turn.x})`);
    flip = anim
      .timeline({
        onComplete: () => {
          half.style.transform = "";
          flip = null;
        },
      })
      .to(turn, { x: 0, duration: 0.105, ease: "power1.in", onUpdate: ink })
      .call(() => change(next))
      .to(turn, { x: dark ? 1 : -1, duration: 0.16, ease: "power2.out", onUpdate: ink });
  };
  document.addEventListener("visibilitychange", () => document.hidden && flip?.progress(1));

  // Motion switch (WCAG 2.2.2)
  const mBtn = $("motionBtn"), g = mBtn.querySelector(".g"), caret = document.querySelector(".caret");
  const paintMotion = () => {
    mBtn.setAttribute("aria-pressed", S.paused);
    g.textContent = S.paused ? "\u25B6\uFE0E" : "\u2016";
    caret?.classList.toggle("paused", S.paused);
    if (!S.paused) wake();
  };
  if (!REDUCED) {
    paintMotion();
    mBtn.hidden = false;
  }
  mBtn.onclick = () => {
    S.paused = !S.paused;
    paintMotion();
    try { S.paused ? sessionStorage.setItem("motion", "paused") : sessionStorage.removeItem("motion"); } catch {}
  };

  // Hover mono decode
  if (FINE && !REDUCED) {
    document.addEventListener("pointerover", (e) => {
      if (e.pointerType === "touch" || S.paused) return;
      const a = e.target.closest?.(".verify,nav .r a,.flinks a,.txvia a");
      if (!a || a.contains(e.relatedTarget)) return;
      const label = [...a.querySelectorAll(".full,.brief")].find((el) => el.offsetWidth) || a;
      const node = [...label.childNodes].find((n) => n.nodeType === 3 && n.nodeValue.trim());
      if (!node || node._run) return;
      const word = node.nodeValue, t0 = performance.now(), D = Math.min(460, 140 + word.length * 16);
      node._run = true;
      (function f(t) {
        const p = clamp((t - t0) / D, 0, 1), n = Math.floor(word.length * p);
        node.nodeValue = p < 1 ? word.slice(0, n) + [...word.slice(n)].map((c) => (/[a-z0-9]/i.test(c) ? HEX[(Math.random() * 16) | 0] : c)).join("") : word;
        if (p < 1) requestAnimationFrame(f);
        else node._run = false;
      })(t0);
    });
  }

  // gm. turns gn. after dark (19:00 to 05:00)
  const gmEl = document.querySelector("#footer .gm .dim");
  const setGreet = () => {
    if (document.hidden) return;
    const w = GREET() + ".";
    if (gmEl && gmEl.textContent !== w) gmEl.textContent = w;
  };
  setGreet();
  setInterval(setGreet, 6e4);
  document.addEventListener("visibilitychange", () => !document.hidden && setGreet());
}
