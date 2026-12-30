// The map at the right edge, the kind chats use: a line for every step of the page, longer near the pointer, and a card that
// says what a step is before you go there. It is one control, a scroll bar with named places, and not a button a line: 18
// buttons 8px tall are too small to press. The page's own keys move it
import { $, REDUCED } from "./shared.js";

export function setupRail(about, go) {
  const host = $("steps");
  const card = $("peek");
  const [label, title, text] = card.children;
  let ticks = [];
  let key = "";
  let mid = [];
  let over = -1;

  const swell = (y) => ticks.forEach((t, j) => {
    const d = (y - mid[j]) / 11;
    t.style.setProperty("--f", y == null || (REDUCED && j !== over) ? 0 : Math.exp(-d * d).toFixed(3));
  });
  const measure = () => (mid = ticks.map((t) => {
    const r = t.getBoundingClientRect();
    return r.top + r.height / 2;
  }));
  const show = (j) => {
    if (j === over) return;
    const first = over < 0;
    over = j;
    if (j < 0) return card.classList.remove("on");
    const a = about(j);
    label.textContent = a.of > 1 ? `${a.name} · ${a.step} / ${a.of}` : a.name;
    title.textContent = a.title;
    text.textContent = a.text;
    const h = card.offsetHeight;
    // The first card appears where it belongs. After that it follows the pointer
    if (first) card.style.transitionProperty = "opacity";
    card.style.translate = `0 ${Math.round(Math.min(Math.max(mid[j] - h / 2, 12), innerHeight - h - 12))}px`;
    if (first) {
      card.offsetWidth;
      card.style.transitionProperty = "";
    }
    card.classList.add("on");
  };
  const rest = () => {
    show(-1);
    swell();
  };
  // The line nearest the pointer
  const find = (e) => mid.reduce((a, y, j) => (Math.abs(y - e.clientY) < Math.abs(mid[a] - e.clientY) ? j : a), 0);
  const name = (j) => {
    const { name, step, of, title } = about(j);
    return of > 1 ? `${name}, ${step} of ${of}: ${title}` : name;
  };

  host.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    if (over < 0) measure();
    show(find(e));
    swell(e.clientY);
  });
  host.addEventListener("pointerleave", rest);
  host.addEventListener("click", (e) => {
    if (!e.detail) return;   // a click with no pointer has no place on the map
    measure();
    card.classList.remove("on");   // you are going to see it: the next card waits for another line
    go(find(e));
  });

  return {
    // One line a step
    set(keys) {
      if (key === (key = keys.join())) return;
      rest();
      ticks = keys.map(() => document.createElement("i"));
      host.replaceChildren(...ticks);
      host.style.setProperty("--rows", ticks.length);
      host.ariaValueMax = ticks.length;
    },
    at(i) {
      ticks.forEach((t, j) => t.classList.toggle("at", j === i));
      host.ariaValueNow = i + 1;
      host.ariaValueText = name(i);
    },
  };
}
