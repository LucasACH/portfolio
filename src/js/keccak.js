// Real EVM keccak-256 + shared helpers. Used both at build time (pre-rendering) and runtime.

export const HEX = "0123456789abcdef";
export const rnd = (n) => {
  let s = "";
  for (let i = 0; i < n; i++) s += HEX[(Math.random() * 16) | 0];
  return s;
};

const ENC = new TextEncoder();

export function keccak256(str) {
  const m = ENC.encode(str);
  const R = 136;
  const p = new Uint8Array(Math.ceil((m.length + 1) / R) * R);
  p.set(m);
  p[m.length] ^= 1;
  p[p.length - 1] ^= 128;
  const M = (1n << 64n) - 1n;
  const rol = (x, n) => ((x << BigInt(n)) | (x >> BigInt(64 - n))) & M;
  const s = Array(25).fill(0n);
  for (let o = 0; o < p.length; o += R) {
    for (let i = 0; i < R / 8; i++) {
      let v = 0n;
      for (let j = 7; j >= 0; j--) v = (v << 8n) | BigInt(p[o + i * 8 + j]);
      s[i] ^= v;
    }
    let r = 1;
    for (let rd = 0; rd < 24; rd++) {
      const C = [0, 1, 2, 3, 4].map((x) => s[x] ^ s[x + 5] ^ s[x + 10] ^ s[x + 15] ^ s[x + 20]);
      for (let x = 0; x < 5; x++) {
        const D = C[(x + 4) % 5] ^ rol(C[(x + 1) % 5], 1);
        for (let y = 0; y < 25; y += 5) s[x + y] ^= D;
      }
      let x = 1, y = 0, cur = s[1];
      for (let t = 0; t < 24; t++) {
        [x, y] = [y, (2 * x + 3 * y) % 5];
        const n = (((t + 1) * (t + 2)) / 2) % 64;
        const k = x + 5 * y;
        const tmp = s[k];
        s[k] = n ? rol(cur, n) : cur;
        cur = tmp;
      }
      for (let y = 0; y < 25; y += 5) {
        const T = s.slice(y, y + 5);
        for (let x = 0; x < 5; x++) s[y + x] = T[x] ^ (~T[(x + 1) % 5] & M & T[(x + 2) % 5]);
      }
      for (let j = 0; j < 7; j++) {
        r = ((r << 1) ^ ((r >> 7) * 0x71)) & 255;
        if (r & 2) s[0] ^= 1n << BigInt((1 << j) - 1);
      }
    }
  }
  let h = "";
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 8; j++) h += Number((s[i] >> BigInt(8 * j)) & 255n).toString(16).padStart(2, "0");
  }
  return h;
}

export const blockHash = (i, b, p) => keccak256(JSON.stringify([i, b.date, b.title, b.txs, p]));
export const shortHash = (h) => "0x" + h.slice(0, 8) + "…" + h.slice(-4);
export const fmtDate = (d) =>
  d === "now"
    ? "Now"
    : /^\d{4}$/.test(d)
      ? d
      : new Date(d + "-01T12:00").toLocaleDateString("en-US", { month: "short", year: "numeric" });
export const gh = (h) => h.replace(/^0x/, "").slice(0, 6) + ".." + h.slice(-6);
