import { clamp, num, glog, gsay } from "./shared.js";
import { keccak256, gh } from "./keccak.js";

export function setupNode(hero, pool, CHAIN) {
  const POOL = pool.pool;
  const n = CHAIN.length, HEAD = n - 1, SAFE = n - 2, FIN = n - 3;
  const hx = (v) => "0x" + Math.max(0, Math.floor(v)).toString(16);
  const d = new Date();
  const age = (d.getFullYear() - 2000) * 12 + d.getMonth() - 9;
  const VER = `${Math.floor(age / 12)}.${age % 12}.0`;
  const at = (s) => {
    if (s === "now") return Date.now();
    const [y, m] = s.split("-").map(Number);
    return m ? Date.UTC(y, m - 1, 15) : Date.UTC(y, 6, 1);
  };
  const status = (i) => (i === 0 ? "genesis" : i === HEAD ? "head" : i === SAFE ? "justified" : "finalized");
  const tx = (t, k, full, extra = {}) => {
    const h = "0x" + keccak256(t);
    return full ? { hash: h, transactionIndex: hx(k), ...extra, input: t } : h;
  };
  const block = (i, full) => {
    const m = pool.mine();
    return i === n && m
      ? {
          number: hx(n), hash: "0x" + m.hash, parentHash: "0x" + CHAIN[HEAD].hash,
          status: "finalized", proposer: "you", slot: hx(m.slot), attestations: `${m.att}/128`,
          title: "What I’m into",
          transactions: POOL.map((p, k) => tx(`${p[0]}: ${p[1]}`, k, full, { gas: hx(p[2]) })),
        }
      : i === n
        ? {
            number: hx(n), hash: null, parentHash: "0x" + CHAIN[HEAD].hash,
            status: "pending", title: "What I’m into",
            gasUsed: hx(POOL.reduce((a, p) => a + p[2], 0)),
            transactions: POOL.map((p, k) => tx(`${p[0]}: ${p[1]}`, k, full, { gas: hx(p[2]) })),
          }
        : {
            number: hx(i), hash: "0x" + CHAIN[i].hash, parentHash: "0x" + CHAIN[i].parent,
            timestamp: hx(at(CHAIN[i].date) / 1000), status: status(i), title: CHAIN[i].title,
            transactions: CHAIN[i].txs.map((t, k) => tx(t, k, full)),
          };
  };
  const which = (v) => {
    const m = pool.mine();
    if (v == null || v === "latest") return m ? n : HEAD;
    const tags = { safe: SAFE, finalized: m ? n : FIN, earliest: 0, pending: m ? -1 : n };
    if (v in tags) return tags[v];
    const k = typeof v === "number" ? v : /^0x/i.test(v) ? parseInt(v, 16) : parseInt(v, 10);
    return Number.isInteger(k) && k >= 0 && k <= n ? k : -1;
  };
  const gas = (data) => {
    if (!data) return 21000;
    const b = /^0x[0-9a-f]*$/i.test(data) ? (data.slice(2).match(/../g) || []).map((x) => parseInt(x, 16)) : [...new TextEncoder().encode(String(data))];
    return b.reduce((a, x) => a + (x ? 16 : 4), 21000);
  };
  const M = {
    web3_clientVersion: () => `Lucas/v${VER}-stable/buenos-aires/mate`,
    net_version: () => "2000",
    eth_chainId: () => "0x7d0",
    net_peerCount: () => "0x1",
    net_listening: () => true,
    eth_syncing: () => false,
    eth_accounts: () => [],
    eth_blockNumber: () => hx(pool.mine() ? n : HEAD),
    eth_getBlockByNumber: (t, full = true) => {
      const k = which(t);
      return k < 0 ? null : block(k, full);
    },
    eth_getBlockByHash: (h, full = true) => {
      const [a, b = ""] = String(h || "").toLowerCase().replace(/^0x/, "").split(/…|\.\./);
      if (!a) return null;
      const k = [...CHAIN.map((c) => c.hash), pool.mine()?.hash ?? ""].findIndex((x) => x && x.startsWith(a) && x.endsWith(b));
      return k < 0 ? null : block(k, full);
    },
    eth_getBalance: () => {
      gsay("curiosity, in wei. it doesn’t run out.");
      return "0x" + "f".repeat(64);
    },
    eth_estimateGas: (t = {}) => hx(gas(t.data || t.input)),
    eth_sendTransaction: (t = {}) => {
      if (String(t.to || "").toLowerCase() === "0x00000000219ab540356cbb839cbe05303d7705fa") {
        const v = Number(t.value), eth = v >= 1e12 ? v / 1e18 : v;
        const h = "0x" + keccak256(JSON.stringify(t) + Date.now());
        glog("INFO", "Submitted transaction", { hash: gh(h), from: "you", to: "deposit contract", value: `${isFinite(eth) ? eth : 0} ETH` });
        if (!(eth >= 32)) gsay("deposit received. a validator needs 32 ETH to activate, though.");
        else pool.propose("deposit contract");
        return h;
      }
      const v = Number(t.value), amt = v > 0 && isFinite(v) ? clamp(v >= 1e12 ? v / 1e18 : v, 0.01, 1e9) : null;
      const h = "0x" + keccak256(JSON.stringify(t) + Date.now() + Math.random());
      const seen = hero.tx(amt);
      glog("INFO", "Submitted transaction", { hash: gh(h), from: "you", to: "ledger", value: amt ? amt.toFixed(2) : "any" });
      gsay(seen ? "watch the ledger: it’s landing now." : "it’s headed for the ledger at the top of the page. scroll up to watch it land.");
      if (t.data || t.input) gsay(`that’s ${num(gas(t.data || t.input))} gas of words. for a reply, write them in the bar at the top: that one reaches my inbox.`);
      return h;
    },
  };
  const help = () => {
    console.log(
      [
        "lucas.request({ method, params })          EIP-1193, returns a promise",
        "lucas.eth_blockNumber()",
        'lucas.eth_getBlockByNumber(3)              or "latest", "safe", "finalized", "pending"',
        'lucas.eth_getBlockByHash("0x…")           the short hashes on the page work too',
        "lucas.eth_sendTransaction({ value: 250 })  lands in the ledger up top",
        'lucas.eth_estimateGas({ data: "gm" })',
        'lucas.eth_getBalance("lucas")',
        "lucas.web3_clientVersion()",
        "",
        "the career chain is linked with keccak-256, for real. edit one of its blocks in the Elements panel and see what the network thinks.",
        "validators wanted: the deposit contract is 0x00000000219ab540356cBB839Cbe05303d7705Fa, and 32 ETH gets you a slot.",
      ].join("\n")
    );
  };
  const api = {
    help,
    request: ({ method, params = [] } = {}) => {
      const f = M[method];
      if (!f) return Promise.reject(Object.assign(new Error(`the method ${method} does not exist/is not available`), { code: -32601 }));
      try { return Promise.resolve(f(...(Array.isArray(params) ? params : [params]))); } catch (e) { return Promise.reject(e); }
    },
    ...M,
  };
  const node = new Proxy(api, {
    get: (o, k) =>
      k in o || typeof k !== "string" || !/^[a-z0-9]+_[a-zA-Z]+$/.test(k)
        ? o[k]
        : () => { throw Object.assign(new Error(`the method ${k} does not exist/is not available`), { code: -32601 }); },
  });
  try { Object.defineProperty(window, "lucas", { value: node, configurable: true }); } catch {}

  const txs = CHAIN.reduce((a, b) => a + b.txs.length, 0);
  glog("INFO", "Starting Lucas node", { version: `${VER}-stable`, chainid: 2000 });
  glog("INFO", "Loaded genesis", { number: 0, hash: gh(CHAIN[0].hash), date: CHAIN[0].date });
  glog("INFO", "Imported new chain segment", { number: HEAD, hash: gh(CHAIN[HEAD].hash), blocks: n, txs });
  glog("INFO", "Forkchoice updated", { head: HEAD, safe: SAFE, finalized: FIN });
  glog("INFO", "Peer connected", { id: "you", peers: 1 });
  glog("INFO", "JSON-RPC endpoint opened", { url: "window.lucas" });
  console.log("%cwindow.lucas speaks JSON-RPC. try %clucas.help()", "", "font-weight:bold");
}
