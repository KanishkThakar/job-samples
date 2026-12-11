// Checks every outbound link on a set of guide pages: DNS first, then HTTP status.
// Only NXDOMAIN, no address record, 404 and 410 count as broken; timeouts and 403s are listed as "could not check".
// Usage: node check-guide-links.mjs https://arctic.health/credentialing/   (Node 18+, no dependencies)
import { promises as dns } from "node:dns";
const index = process.argv[2] || "https://arctic.health/credentialing/";
const UA = { "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36" }; // some state sites answer 404 to unknown clients
const html = await (await fetch(index, { headers: UA })).text();
const pages = [...new Set([...html.matchAll(/href="(\/credentialing\/[a-z-]+)"/g)].map((m) => new URL(m[1], index).href))];
const links = new Map();
for (const p of pages) {
  const h = await (await fetch(p, { headers: UA })).text();
  for (const m of h.matchAll(/<a\b[^>]*href="(https?:\/\/[^"#]+)"/g)) {
    const u = m[1], host = new URL(u).host;
    if (host.endsWith(new URL(index).host) || /linkedin|twitter|x\.com|calendly|cal\.com/.test(host)) continue;
    if (!links.has(u)) links.set(u, new Set());
    links.get(u).add(new URL(p).pathname.split("/").pop());
  }
}
async function hostOk(host) {
  try { await dns.lookup(host); return "ok"; } catch (e) { return e.code === "ENOTFOUND" ? "NXDOMAIN" : e.code === "ENODATA" ? "no address" : "ok?"; }
}
const broken = [], unknown = [];
for (const [u, from] of links) {
  const d = await hostOk(new URL(u).host);
  if (d !== "ok" && d !== "ok?") { broken.push([d, u, from]); continue; }
  try {
    const r = await fetch(u, { headers: UA, redirect: "follow", signal: AbortSignal.timeout(20000) });
    if (r.status === 404 || r.status === 410) broken.push([r.status, u, from]); else if (r.status >= 400) unknown.push([r.status, u]);
  } catch (e) { unknown.push(["timeout/TLS", u]); }
}
console.log(`${pages.length} guide pages, ${links.size} outbound links`);
for (const [s, u, from] of broken) console.log(`BROKEN ${s}  ${u}  (on: ${[...from].join(", ")})`);
console.log(`${broken.length} broken · ${unknown.length} could not be checked (timeouts, TLS errors, 403s) and are not counted`);
process.exitCode = broken.length ? 1 : 0;
