import { anim, ST, wake } from "./engine.js";
import { $, clamp, num, REDUCED, S, watch, scramble, cuboid, glog, gsay } from "./shared.js";
import { keccak256, rnd, gh } from "./keccak.js";
import { Fx } from "./fx.js";
import { stepped, Stepper } from "./stepper.js";

export function setupPool(CHAIN, openLetter) {
  // Hydrate POOL directly from the pre-rendered <ul class="sr"> inside #pool (zero text duplication!)
  const poolEl = $("pool");
  const POOL = [...poolEl.querySelectorAll("ul.sr li")].map((li) => {
    const idx = li.textContent.indexOf(": ");
    return [li.textContent.slice(0, idx), li.textContent.slice(idx + 2), Number(li.dataset.g)];
  });
  const number = CHAIN.length;
  const parent = CHAIN[number - 1].hash;
  const foot = (count) => {
    $("foot").textContent = `${count} blocks · keccak-256 · linked from genesis`;
  };

  const river = $("river");
  const R = 4;
  // Precomputed 4-byte EVM selectors (exact keccak256(sig).slice(0,8)) to save 6 BigInt keccak runs on startup
  const sel = [
    "0xa9059cbb transfer()",
    "0x095ea7b3 approve()",
    "0x23b872dd transferFrom()",
    "0xac9650d8 multicall()",
    "0xd0e30db0 deposit()",
    "0x2e1a7d4d withdraw()",
  ];
  const rows = [...Array(R)].map((_, r) => {
    let s = "";
    for (let k = 0; k < 10; k++) {
      s += (k + r) % 3 === 1 ? `<span data-tx="${sel[(k + r * 2) % sel.length]}"></span>` : `<span data-tx="0x${rnd(4)}…${rnd(4)} · ${(Math.random() * 2).toFixed(3)} ETH"></span>`;
      const i = k === 3 ? r : k === 8 ? r + R : -1;
      if (i >= 0 && i < POOL.length) s += `<b data-i="${i}">${POOL[i][0]}</b>`;
    }
    const el = document.createElement("div");
    el.className = "row";
    el.innerHTML = s + s;
    river.appendChild(el);
    return { el, x: -Math.random() * 500, sp: (0.32 + r * 0.1) * (r % 2 ? 1 : -1), W: 0 };
  });
  const measure = () =>
    rows.forEach((r) => {
      const c = r.el.children;
      r.W = c[c.length / 2].offsetLeft - c[0].offsetLeft;
    });
  measure();
  ST.addEventListener("refresh", measure);

  const onScreen = watch(poolEl);
  const poolVisible = () => onScreen.on && scrollY < sec.st.end + innerHeight - 2;
  const chips = [...river.querySelectorAll("b")];
  anim.ticker.add((t, dt) => {
    if (REDUCED || S.paused || !poolVisible() || document.hidden) return false;
    const boost = 1 + Math.min(Math.abs(S.velocity), 40) * 0.12;
    rows.forEach((r) => {
      if (!r.W) return;
      r.x += r.sp * boost * (dt / 16.7);
      if (r.x <= -r.W) r.x += r.W;
      if (r.x > 0) r.x -= r.W;
      r.el.style.transform = `translate3d(${r.x}px,0,0)`;
    });
    return true;
  });

  const scene = $("poolScene");
  const world = $("poolWorld");
  const dims = () => Math.max(1, S.compact ? Math.min(scene.clientWidth * 0.19, scene.clientHeight * 0.158) : Math.min(scene.clientWidth * 0.075, scene.clientHeight * 0.105));
  const Sz = dims(), B = 3 * Sz, T = B / POOL.length, fs = clamp(T * 0.3, 8.5, 11.5), H = scene.clientHeight;
  const lifted = () => (S.compact ? 0 : scene.clientHeight * -0.045);
  let fit = 1, lift = lifted();
  const ghost = cuboid(B, B, B, { cls: "ghost" });
  world.appendChild(ghost);
  anim.set(ghost, { "--o": 1 });
  const slabs = POOL.map((p, i) => {
    const last = i === POOL.length - 1;
    const lab = `${String(i).padStart(2, "0")} · ${p[0].replace(/(\d)s\b/, '$1<span style="text-transform:none">s</span>')}`;
    const el = cuboid(B * 0.98, T * 0.84, B * 0.98, { fs, front: lab, side: lab, top: last ? `<span class="lid" style="font-size:${B * 0.34}px">#${number}</span>` : "" });
    world.appendChild(el);
    const y = (POOL.length / 2 - i - 0.5) * T;
    anim.set(el, { x: 0, y: y - H * 0.8, z: 0, rotationY: (i % 2 ? 1 : -1) * 50, "--o": 0 });
    return { el, y };
  });

  const cam = { ry: 35, sway: 0 };
  let sw = 0, lastRy = NaN, lastFit = NaN, lastLift = NaN, lastTf = "", lastTs = "";
  const face = (v) => clamp((v - 0.45) / 0.27, 0, 1);
  anim.ticker.add((t, dtm) => {
    if (!poolVisible() || document.hidden) return false;
    const ambient = !REDUCED && !S.paused;
    if (ambient) {
      sw += Math.min(dtm / 1000, 0.05);
      cam.sway = Math.sin(sw * 0.4) * 6;
    }
    const ry = cam.ry + cam.sway;
    if (ry !== lastRy || fit !== lastFit || lift !== lastLift) {
      lastRy = ry;
      lastFit = fit;
      lastLift = lift;
      const a = (ry * Math.PI) / 180;
      world.style.transform = `translateY(${lift}px) scale3d(${fit},${fit},${fit}) rotateX(-24deg) rotateY(${ry}deg)`;
      const tf = face(Math.abs(Math.cos(a))).toFixed(3);
      const ts = face(Math.abs(Math.sin(a))).toFixed(3);
      if (tf !== lastTf) { lastTf = tf; world.style.setProperty("--tf", tf); }
      if (ts !== lastTs) { lastTs = ts; world.style.setProperty("--ts", ts); }
    }
    return ambient;
  });

  const MAXGAS = POOL.reduce((a, p) => a + p[2], 0) * 1.1;
  const L = POOL.length;
  const pk = $("pk"), pt = $("pt"), pd = $("pd");
  const hello = $("eggHello");
  hello.onclick = () => {
    Stepper.travel(0, { immediate: true });
    openLetter("Hey Lucas, I found your Easter egg. Do I get a prize, or just a good excuse to say hi?");
  };
  const COMMITTEE = 128, SUPER = Math.ceil((COMMITTEE * 2) / 3);
  let capI = -1, proposal = null, reveal = false;
  try { localStorage.removeItem("p8"); } catch {}

  // The caption of every step: the empty block, each interest, the block
  const words = (i) =>
    i < 0
      ? ["Six txs, six interests.", `Scroll to include them in block #${number}.`]
      : i < L
        ? POOL[i]
        : [`Block #${number}, proposed.`, "Into any of these? Always up for a good conversation."];
  const setCap = (i, inst) => {
    capI = i;
    const k = clamp(i + 1, 0, L);
    const gas = POOL.slice(0, k).reduce((a, p) => a + p[2], 0);
    const pct = (gas / MAXGAS) * 100;
    slabs.forEach((s, j) => {
      const want = j === i;
      if (s._cur !== want) {
        s._cur = want;
        s.el.classList.toggle("cur", want);
      }
    });
    chips.forEach((b) => {
      const want = +b.dataset.i < k;
      if (b._in !== want) {
        b._in = want;
        b.classList.toggle("in", want);
      }
    });
    $("gasLabel").textContent = `${k} / ${L} included`;
    anim.to("#gasBar", { scaleX: pct / 100, duration: REDUCED ? 0 : 0.5, ease: "power3.out" });
    world.classList.toggle("proposed", i >= L);
    if (i < L && !hello.hidden) {
      hello.hidden = true;
      pd.hidden = false;
      $("pcap").classList.remove("egg");
      $("pcap").setAttribute("aria-hidden", "true");
    }
    if (i < L || !proposal) [pt.textContent, pd.textContent] = words(i);
    if (i < 0) {
      pk.textContent = `PENDING · ${L} TXS`;
    } else if (i < L) {
      pk.textContent = `TX ${String(i).padStart(2, "0")} · ${num(POOL[i][2])} GAS`;
    } else if (proposal) {
      paintProposal(true);
      return;
    } else {
      scramble(pk, `SLOT ${num(Math.floor((Date.now() / 1000 - 1606824023) / 12))} · 0x${rnd(8)}…${rnd(4)}${S.compact ? "" : " · AWAITING ATTESTATIONS"}`);
    }
    if (!REDUCED && !inst) {
      const pace = clamp(S.pace, 0.35, 1);
      anim.fromTo(pk, { opacity: 0 }, { opacity: 1, duration: 0.2, ease: "none", overwrite: true });
      if (i < L) Fx.decode(pk, { dur: 0.45 });
      Fx.rise([pt, pd], { ...Fx.QUICK, delay: 0.04 * pace, pace });
    }
    wake();
  };

  const tl = anim.timeline({ paused: true });
  const times = [0];
  const U = 0.9;
  POOL.forEach((p, i) => {
    tl.to(slabs[i].el, { "--o": 1, duration: 0.22, ease: "none" }, i * U + 0.04);
    tl.to(slabs[i].el, { rotationY: 0, duration: 0.3, ease: "power2.out" }, i * U + 0.04);
    tl.to(slabs[i].el, { y: slabs[i].y, duration: 0.72, ease: "power3.out" }, i * U + 0.04);
    tl.to(cam, { ry: 35 + (i + 1) * 16, duration: U, ease: "power1.inOut" }, i * U);
    times.push((i + 1) * U);
  });
  const tS = L * U;
  tl.to(slabs.map((s) => s.el), { y: (k) => slabs[k].y * 0.86, duration: 0.5, ease: "power3.inOut" }, tS);
  tl.to(ghost, { "--o": 0, duration: 0.3 }, tS);
  tl.to(cam, { ry: "+=74", duration: 1, ease: "power2.inOut" }, tS);
  times.push(tS + 1);

  const sec = stepped({ trigger: "#pool", tl, times, onState: (i, prev, inst) => setCap(i < 0 ? -1 : i - 1, inst) });
  sec.fit = () => {
    fit = dims() / Sz;
    lift = lifted();
    world.style.setProperty("--face-size", Math.min(B * 0.055, clamp(T * fit * 0.3, 8.5, 11.5) / fit) + "px");
    wake();
  };
  sec.pool = POOL;
  sec.about = (k) => words(k - 1);

  // Proposer easter egg (type "stake" or deposit 32 ETH via console)
  function celebrate(delay = 0) {
    if (REDUCED || S.paused || document.hidden || capI < L || !scene.animate) return;
    // Fan the slabs out and snap them back without replacing the scroll timeline's transforms.
    slabs.forEach(({ el, y }, i) => {
      el.animate([
        { translate: "0 0", rotate: "y 0deg" },
        { translate: `0 ${y * 0.54}px`, rotate: `y ${(i - (L - 1) / 2) * 14}deg`, offset: 0.4 },
        { translate: "0 0", rotate: "y 0deg" },
      ], { delay: delay + i * 35, duration: 860, easing: "ease-in-out" });
    });
    const size = B * fit;
    const rx = Math.min(size * 1.6, scene.clientWidth * 0.48);
    const ry = Math.min(size * 1.1, scene.clientHeight * (S.compact ? 0.42 : 0.29));
    const shapes = ["star", "square", "dash"];
    const count = 36;
    for (let i = 0; i < count; i++) {
      const spark = document.createElement("i");
      const shape = shapes[i % shapes.length];
      spark.className = "egg-spark " + shape;
      spark.style.fontSize = (shape === "star" ? 20 : 7) + Math.random() * 8 + "px";
      const angle = (i + Math.random() * 0.5) * 2 * Math.PI / count;
      const radius = 0.8 + Math.random() * 0.2;
      const x = Math.cos(angle) * rx * radius, y = Math.sin(angle) * ry * radius;
      const spin = Math.random() * 360 - 180;
      const pose = (r, drop, scale) => `translate(${x * r}px,${lift + y * r + drop}px) rotate(${spin * r}deg) scale(${scale})`;
      scene.prepend(spark);
      const a = spark.animate([
        { transform: pose(0.25, 0, 0), easing: "cubic-bezier(.15,.8,.3,1)" },
        { transform: pose(0.95, -20, 1), offset: 0.48, easing: "ease-in" },
        { transform: pose(1.1, 45, 0) },
      ], { delay: delay + 220 + Math.random() * 180, duration: 950 + Math.random() * 550, fill: "backwards" });
      a.onfinish = a.oncancel = () => spark.remove();
    }
  }
  function paintProposal(scr) {
    if (!proposal || capI < L) return;
    const ph = proposal.phase;
    if (hello.hidden) {
      pt.textContent = "Easter egg unlocked.";
      pd.hidden = true;
      $("pcap").removeAttribute("aria-hidden");
      hello.hidden = false;
      $("pcap").classList.add("egg");
    }
    if (reveal) {
      reveal = false;
      hello.focus({ preventScroll: true });
      if (!REDUCED && !S.paused) {
        Fx.rise([pt], Fx.QUICK);
        hello.animate?.([
          { transform: "translateY(14px) scale(.8)", opacity: 0 },
          { transform: "translateY(-3px) scale(1.05)", opacity: 1, offset: 0.7 },
          { transform: "none" },
        ], { delay: 170, duration: 460, fill: "backwards", easing: "ease-out" });
        celebrate(Stepper.busy ? 510 : 0);
      }
    }
    if (scr || ph === "waiting") {
      const status = ph === "waiting"
        ? `SIGNING IN ${Math.max(0, Math.ceil((proposal.t - Date.now()) / 1000))}S`
        : { signing: "SIGNED BY YOU", attesting: "COUNTING VOTES", justified: "VOTE PASSED", finalized: "FINALIZED" }[ph];
      const k = `BLOCK #${number} · ${status}`;
      if (scr) scramble(pk, k);
      else if (pk.textContent !== k) {
        pk._s = 0;
        pk.textContent = k;
      }
    }
    if (ph !== "waiting" && ph !== "signing") {
      $("gasLabel").textContent = `${proposal.att} / ${COMMITTEE} attested`;
      anim.to("#gasBar", { scaleX: proposal.att / COMMITTEE, duration: REDUCED ? 0 : 0.25, ease: "power2.out", overwrite: true });
    }
  }
  const flash = () => {
    if (REDUCED || S.paused || capI < L) return;
    slabs.forEach((s, j) =>
      setTimeout(() => {
        s.el.classList.add("cur");
        setTimeout(() => s.el.classList.toggle("cur", capI === j), 280);
      }, (L - 1 - j) * 70)
    );
  };
  const goToProposal = () => {
    reveal = true;
    const s = sec.stops();
    Stepper.travel(s[s.length - 1]);
    if (reveal) paintProposal(true);
  };
  function propose(via) {
    if (proposal) {
      if (proposal.phase === "finalized") {
        glog("INFO", "Duty already done", { number, slot: proposal.slot, hash: gh(proposal.hash) });
        gsay(`you already proposed block #${number}. one block per guest.`);
      }
      goToProposal();
      return false;
    }
    const G = 1606824023e3, now = Date.now();
    let slot = Math.floor((now - G) / 12000) + 1;
    let t = G + slot * 12000;
    if (t - now < 3000) { slot++; t += 12000; }
    proposal = { phase: "waiting", slot, t, att: 0, hash: "" };
    glog("INFO", "Deposit processed", { pubkey: `0x${rnd(6)}..${rnd(6)}`, amount: "32 ETH", via });
    glog("INFO", "Validator activated", { index: 1e6 + ((Math.random() * 9e5) | 0), queue: "skipped, you’re a guest" });
    glog("INFO", "Proposer duty assigned", { slot, in: `${Math.round((t - now) / 1000)}s`, by: "RANDAO" });
    goToProposal();
    const tk = setInterval(() => {
      if (Date.now() < proposal.t) return paintProposal(false);
      clearInterval(tk);
      sign();
    }, 250);
    return true;
  }
  function sign() {
    proposal.date = new Date().toISOString().slice(0, 7);
    proposal.hash = keccak256(JSON.stringify([number, proposal.date, "What I’m into", POOL.map((p) => p[0]), parent, proposal.slot, "you"]));
    proposal.phase = "signing";
    paintProposal(true);
    flash();
    glog("INFO", "Proposed block", { number, slot: proposal.slot, hash: gh(proposal.hash), parent: gh(parent), txs: L, proposer: "you" });
    const final = COMMITTEE - ((Math.random() * 5) | 0);
    setTimeout(() => {
      proposal.phase = "attesting";
      paintProposal(true);
      const iv = setInterval(() => {
        proposal.att = Math.min(final, proposal.att + 3 + ((Math.random() * 9) | 0));
        if (proposal.phase === "attesting" && proposal.att >= SUPER) {
          proposal.phase = "justified";
          paintProposal(true);
          glog("INFO", "Block justified", { number, attestations: `${proposal.att}/${COMMITTEE}`, threshold: "2/3" });
        } else paintProposal(false);
        if (proposal.att >= final) {
          clearInterval(iv);
          setTimeout(finalize, 1400);
        }
      }, 110);
    }, 900);
  }
  function finalize() {
    proposal.phase = "finalized";
    paintProposal(true);
    flash();
    celebrate();
    foot(number + 1);
    glog("INFO", "Block finalized", { number, epoch: Math.floor(proposal.slot / 32), hash: gh(proposal.hash) });
    gsay(`you proposed block #${number}, and it’s final. it’s yours until you close the tab.`);
  }
  let typed = "";
  addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.key.length !== 1) return;
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    typed = (typed + e.key.toLowerCase()).slice(-5);
    if (typed === "stake") {
      typed = "";
      propose("keyboard");
    }
  });
  sec.propose = propose;
  sec.mine = () => (proposal && proposal.phase === "finalized" ? proposal : null);
  return sec;
}
