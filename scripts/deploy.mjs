// usage: npm run deploy [-- --dry-run] ; builds the site and puts it on Cloudflare in two steps, in two to five minutes.
// Cloudflare's servers don't all change at once: for a minute or two a visitor can get the new page from one and ask
// another, still on the last version, for its stylesheet. That 404 carries the file's own Cache-Control, so the browser
// would keep it for a year. So the new files go first, under the page that is live. The page goes once they are
// everywhere, and the last version's files stay until the next deploy for whoever still has the last page.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SITE = "https://lucasachaval.com";
const WRANGLER = "wrangler@4.177.0";
const OUT = ".deploy";   // what wrangler.jsonc uploads

const PAGES = ["index.html", "index.md", "f.css"];   // they keep their name, and what they say or ask for changes with the build
const HASHED = /\.[0-9a-f]{8}\.\w+$/;
const LINKS = /\/((?:[\w-]+\/)*[\w-]+\.[0-9a-f]{8}\.\w+)/g;

export const links = (body) => [...new Set([...body.toString().matchAll(LINKS)].map(([, file]) => file))];
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

// A new connection every time, so that the answers come from different servers
export const get = (site, file, method = "GET") => new Promise((done, fail) => {
  const url = `${site}/${file === "index.html" ? "" : file}`;
  const req = (url.startsWith("https:") ? https : http).request(url, { method, agent: false, timeout: 10_000, headers: { accept: "text/html,*/*" } }, (res) => {
    const parts = [];
    res.on("data", (part) => parts.push(part)).on("error", fail).on("end", () => done({ status: res.statusCode, body: Buffer.concat(parts) }));
  });
  req.on("timeout", () => req.destroy(new Error(`no answer from ${url}`))).on("error", fail).end();
});

// The page that is live and every file it leads to
export async function readLive(site) {
  const same = await Promise.all(Array.from({ length: 10 }, () => get(site, "index.html")));
  if (same.some(({ body }) => !body.equals(same[0].body))) throw new Error("Another deploy is still spreading. Try again in a minute.");
  const live = new Map();
  const queue = [...PAGES];
  for (const file of queue) {   // it grows as files name others
    const { status, body } = await get(site, file);
    if (status !== 200) {
      console.warn(`  the live site answers ${status} for /${file}`);
      continue;
    }
    live.set(file, body);
    if (/\.(html|css|js)$/.test(file)) queue.push(...links(body).filter((name) => !queue.includes(name)));
  }
  return live;
}

export function steps(live, built) {
  const lastFiles = [...live].filter(([file]) => HASHED.test(file));
  const lastPages = [...live].filter(([file]) => PAGES.includes(file));
  return [new Map([...lastFiles, ...built, ...lastPages]), new Map([...lastFiles, ...built])];
}

// Waits until every answer has been right for `hold` ms in a row
export async function settled(site, want, { hold, every = 5000, giveUp = 300_000, times = 10 }) {
  const started = Date.now();
  const right = async ([file, body]) => {
    const named = HASHED.test(file);   // the name says what is inside, so the status is enough
    const got = await get(site, file, named ? "HEAD" : "GET").catch(() => null);
    return got?.status === 200 && (named || got.body.equals(body));
  };
  for (let since = null; ; await sleep(every)) {
    const asked = Date.now();
    const answers = await Promise.all(want.flatMap((file) => Array.from({ length: times }, () => right(file))));
    since = answers.every(Boolean) ? since ?? asked : null;
    if (since !== null && Date.now() - since >= hold) return;
    if (Date.now() - started > giveUp) throw new Error(`${answers.filter((ok) => !ok).length} of ${answers.length} answers are still wrong after ${Math.round(giveUp / 1000)}s`);
  }
}

export async function deploy({ site, built, publish, holds = [60_000, 15_000], ...pace }) {
  const [files, page] = steps(await readLive(site), built);
  await publish(files, "1 of 2: the new files, under the page that is live");
  await settled(site, [...built].filter(([file]) => HASHED.test(file)), { hold: holds[0], ...pace });
  await publish(page, "2 of 2: the new page");
  await settled(site, [...built].filter(([file]) => PAGES.includes(file)), { hold: holds[1], ...pace });
}

export const readDir = (dir) => new Map(fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => {
  const at = path.join(f.parentPath, f.name);
  return [path.relative(dir, at), fs.readFileSync(at)];
}));

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.chdir(path.join(path.dirname(fileURLToPath(import.meta.url)), ".."));
  const dry = process.argv.includes("--dry-run");
  const started = Date.now();
  const say = (text) => console.log(`${String(Math.round((Date.now() - started) / 1000)).padStart(4)}s  ${text}`);
  const publish = async (files, message) => {
    fs.rmSync(OUT, { recursive: true, force: true });
    for (const [file, body] of files) {
      fs.mkdirSync(path.dirname(path.join(OUT, file)), { recursive: true });
      fs.writeFileSync(path.join(OUT, file), body);
    }
    say(`Step ${message} (${files.size} files)`);
    try {
      const out = execFileSync("npx", ["--yes", WRANGLER, "deploy", "--message", message, ...(dry ? ["--dry-run"] : [])], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, WRANGLER_SEND_METRICS: "false" } });
      say(dry ? "Not uploaded, this is a dry run" : `On Cloudflare, version ${out.match(/Version ID: (\S+)/)?.[1]}. Waiting until every server has it`);
    } catch (e) {
      throw new Error(`wrangler stopped:\n${e.stdout}${e.stderr}`);
    }
  };
  try {
    execFileSync("npm", ["run", "build"], { stdio: ["ignore", "ignore", "inherit"] });
    const built = readDir("dist");
    say(`Built ${built.size} files`);
    if (dry) for (const [i, files] of steps(await readLive(SITE), built).entries()) await publish(files, `${i + 1} of 2`);
    else await deploy({ site: SITE, built, publish });
    say(dry ? "Nothing changed on the site" : `${SITE} has the new version`);
  } catch (e) {
    console.error(`\n${e.message}\nThe deploy did not finish. Whatever step it reached, the live page has all its files. Run it again.`);
    process.exitCode = 1;
  }
}
