import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".json": "application/json; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
};

const COMPRESSIBLE = new Set([".html", ".js", ".mjs", ".css", ".svg", ".json", ".xml", ".txt", ".md", ".ico"]);

export function startServer({ dir, port = 0, compress = true } = {}) {
  const root = path.resolve(dir);
  const cache = new Map();

  function loadFile(filePath, enc) {
    const key = `${filePath}|${enc}`;
    const stat = fs.statSync(filePath);
    const cached = cache.get(key);
    if (cached && cached.mtimeMs === stat.mtimeMs) return cached.buf;
    const raw = fs.readFileSync(filePath);
    let buf = raw;
    if (enc === "br") {
      buf = zlib.brotliCompressSync(raw, {
        params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 },
      });
    } else if (enc === "gzip") {
      buf = zlib.gzipSync(raw, { level: 9 });
    }
    cache.set(key, { mtimeMs: stat.mtimeMs, buf });
    return buf;
  }

  const server = http.createServer((req, res) => {
    const urlPath = new URL(req.url, "http://localhost").pathname;
    let rel = decodeURIComponent(urlPath);
    // As the rule in wrangler.jsonc does: an agent that asks for Markdown gets the page in Markdown
    const home = rel === "/";
    if (home) rel = /text\/markdown/.test(req.headers.accept) ? "/index.md" : "/index.html";
    const filePath = path.join(root, rel);
    if (!filePath.startsWith(root) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.writeHead(404, { "Content-Type": "text/plain" });
      res.end("Not Found");
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const ct = MIME[ext] || "application/octet-stream";
    const ae = req.headers["accept-encoding"] || "";
    const headers = {
      "Content-Type": ct,
      "Vary": home ? "Accept, Accept-Encoding" : "Accept-Encoding",
      "X-Content-Type-Options": "nosniff",
    };
    if (ext === ".woff2" || /\.[a-f0-9]{8}\.(js|css)$/.test(rel)) {
      headers["Cache-Control"] = "public, max-age=31536000, immutable";
    } else if (ext === ".html") {
      headers["Cache-Control"] = "public, max-age=0, must-revalidate";
    } else {
      headers["Cache-Control"] = "public, max-age=86400";
    }
    let enc = "identity";
    if (compress && COMPRESSIBLE.has(ext)) {
      if (ae.includes("br")) enc = "br";
      else if (ae.includes("gzip")) enc = "gzip";
    }
    const body = loadFile(filePath, enc);
    if (enc !== "identity") headers["Content-Encoding"] = enc;
    headers["Content-Length"] = String(body.length);
    res.writeHead(200, headers);
    res.end(body);
  });

  return new Promise((resolve, reject) => {
    server.on("error", reject);
    server.listen(port, "127.0.0.1", () => {
      const addr = server.address();
      resolve({
        server,
        port: addr.port,
        url: `http://127.0.0.1:${addr.port}`,
        close: () => new Promise((r) => server.close(r)),
      });
    });
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const dirIdx = args.indexOf("--dir");
  const portIdx = args.indexOf("--port");
  const dir = dirIdx >= 0 ? args[dirIdx + 1] : "dist";
  const port = portIdx >= 0 ? Number(args[portIdx + 1]) : 4173;
  const s = await startServer({ dir, port });
  console.log(`Serving ${path.resolve(dir)} at ${s.url}`);
}
