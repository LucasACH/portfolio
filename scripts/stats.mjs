// usage: npm run stats [-- <days>] [-- --local] ; what visitors did in the last days (30 unless told), from the site's own counter
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { CHAIN, SHIELD, POOL } from "../src/data.js";

const WRANGLER = "wrangler@4.177.0";
const SECTIONS = [["top", "Home"], ["shield", "Shield"], ["career", "Career"], ["interests", "Interests"], ["contact", "Contact"]];
const STEPS = {
  shield: SHIELD.map((s) => s.step),
  career: CHAIN.map((b) => b.title).reverse(),   // the page starts at the newest
  interests: ["Intro", ...POOL.map(([title]) => title), "Included"],
};
const ACTS = {
  letter: "Opened the letter", sent: "Sent the letter to their mail app", gmail: "…through Gmail", outlook: "…through Outlook", copy: "…copied it",
  email: "Pressed the email address", github: "GitHub", linkedin: "LinkedIn", shield: "Shield's site", nav: "Used the menu", theme: "Changed the theme", motion: "Paused or resumed motion",
};
const CONTACT = ["sent", "email", "gmail", "outlook", "copy", "linkedin"];

const median = (list) => {
  const s = [...list].sort((a, b) => a - b), m = s.length >> 1;
  return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : 0;
};
const span = (s) => (!s ? "" : s < 60 ? `${Math.round(s)}s` : `${Math.floor(s / 60)}m ${String(Math.round(s % 60)).padStart(2, "0")}s`);

export function report(rows, days) {
  const visits = rows.map((r) => ({ ...r, time: JSON.parse(r.time), acts: JSON.parse(r.acts) }));
  const all = visits.length, out = [];
  if (!all) return `No visits in the last ${days} days.`;
  const share = (n) => `${String(n).padStart(5)}  ${String(Math.round((100 * n) / all)).padStart(3)}%`;
  const line = (name, n, more = "") => out.push(`  ${name.padEnd(36).slice(0, 36)}${share(n)}${more && "  " + more}`);
  const head = (name) => out.push("", name);
  const top = (name, key, none) => {
    head(name);
    const n = Map.groupBy(visits, (v) => v[key] || none);
    [...n].sort((a, b) => b[1].length - a[1].length).slice(0, 10).forEach(([k, list]) => line(k, list.length));
  };
  out.push(`${all} visits in the last ${days} days`);
  out.push(`  Median time reading ${span(median(visits.map((v) => v.seconds)))}`);
  line("Left within 10 seconds", visits.filter((v) => v.seconds < 10).length);
  line("Got in touch, or tried to", visits.filter((v) => CONTACT.some((a) => v.acts[a])).length);

  head("Sections: who read them, and the median time of those who did");
  for (const [key, name] of SECTIONS) {
    const each = visits.map((v) => Object.entries(v.time).reduce((a, [k, s]) => a + (k.startsWith(key + "/") ? s : 0), 0)).filter(Boolean);
    line(name, each.length, span(median(each)));
    (STEPS[key] || []).forEach((step, i) => {
      const on = visits.map((v) => v.time[`${key}/${i}`]).filter(Boolean);
      line("  " + step, on.length, span(median(on)));
    });
  }
  head("What they did");
  for (const [key, name] of Object.entries(ACTS)) line(name, visits.filter((v) => v.acts[key]).length);
  top("Where they came from", "source", "direct or unknown");
  top("Country", "country", "unknown");
  top("Screen", "screen", "unknown");
  return out.join("\n");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const days = Number(args.find((a) => /^\d+$/.test(a)) ?? 30);
  const where = args.includes("--local") ? "--local" : "--remote";
  try {
    const out = execFileSync("npx", ["--yes", WRANGLER, "d1", "execute", "lucasachaval-visits", where, "--json", "--command", `SELECT * FROM visits WHERE at > unixepoch() - ${days * 86400}`],
      { encoding: "utf8", maxBuffer: 2 ** 28, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, WRANGLER_SEND_METRICS: "false" } });
    console.log(report(JSON.parse(out)[0].results, days));
  } catch (e) {
    console.error(`Could not read the visits:\n${e.stdout ?? ""}${e.stderr ?? e.message}`);
    process.exitCode = 1;
  }
}
