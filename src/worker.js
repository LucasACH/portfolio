// Runs only for what is not a file of the site: Cloudflare serves the files itself, without calling this. It stores the
// report a page sends when its reader leaves (src/js/visits.js) as one row per page load, and answers 404 to the rest.
// No IP address, no user agent and nothing that lasts is kept, so two visits by one person cannot be linked.
const STEP = /^(top|shield|career|interests|contact)\/\d{1,2}$/;
const ACT = /^[a-z]{2,12}$/;
const BOT = /bot|crawl|spider|headless|lighthouse|preview/i;
const LIMIT = 4096;   // bytes. A full visit is under 1 KB

const text = (v) => (typeof v === "string" ? v.toLowerCase().replace(/[^\w.-]/g, "").slice(0, 60) : "");
const counts = (v, name, max) =>
  Object.fromEntries(Object.entries(v ?? {}).filter(([k, n]) => name.test(k) && Number.isInteger(n) && n > 0).slice(0, 40).map(([k, n]) => [k, Math.min(n, max)]));

export function parse(body) {
  let v;
  try { v = JSON.parse(body); } catch { return null; }
  if (!/^[0-9a-f-]{36}$/.test(v?.id)) return null;
  const time = counts(v.time, STEP, 86_400);
  const seconds = Object.values(time).reduce((a, b) => a + b, 0);
  if (!seconds) return null;
  return {
    id: v.id,
    source: text(v.tag) || text(v.from).replace(/^www\./, ""),
    screen: ["phone", "tablet", "desktop"].includes(v.screen) ? v.screen : "",
    seconds,
    time: JSON.stringify(time),
    acts: JSON.stringify(counts(v.acts, ACT, 999)),
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== "/visit" || request.method !== "POST") return new Response(null, { status: 404 });
    const done = new Response(null, { status: 204 });
    if (request.headers.get("origin") !== url.origin || BOT.test(request.headers.get("user-agent") ?? "bot")) return done;
    if (!(Number(request.headers.get("content-length")) <= LIMIT)) return done;
    const body = await request.text();
    const visit = body.length <= LIMIT && parse(body);
    if (!visit) return done;
    try {
      // The page may report more than once. The longest report is the last one
      await env.DB.prepare(
        `INSERT INTO visits (id, at, country, source, screen, seconds, time, acts) VALUES (?1, unixepoch(), ?2, ?3, ?4, ?5, ?6, ?7)
         ON CONFLICT (id) DO UPDATE SET seconds = excluded.seconds, time = excluded.time, acts = excluded.acts WHERE excluded.seconds >= visits.seconds`
      ).bind(visit.id, request.cf?.country ?? "", visit.source, visit.screen, visit.seconds, visit.time, visit.acts).run();
    } catch (e) {
      console.error(e);   // over the free limit, or the database is down. The reader never notices
    }
    return done;
  },
};
