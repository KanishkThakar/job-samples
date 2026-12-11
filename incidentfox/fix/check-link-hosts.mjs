// Resolves every host that a page links to and follows each CNAME chain to the end.
// Flags links whose host no longer resolves (a dangling record after a load balancer was replaced, for example).
// Usage: node check-link-hosts.mjs https://www.incidentfox.ai/   (Node 18+, no dependencies)
import { promises as dns } from "node:dns";
const page = process.argv[2] || "https://www.incidentfox.ai/";
const html = await (await fetch(page)).text();
const links = [...html.matchAll(/<a\b[^>]*\bhref="(https?:\/\/[^"]+)"/gi)].map((m) => m[1]);
const byHost = new Map();
for (const l of links) { const h = new URL(l).host; byHost.set(h, (byHost.get(h) || []).concat(l)); }
let bad = 0;
async function chain(host, seen = []) {
  try { const c = await dns.resolveCname(host); return chain(c[0], seen.concat(host)); }
  catch (e) {
    if (e.code !== "ENODATA") return { path: seen.concat(host), err: e.code };
    try { await dns.resolve4(host); return { path: seen.concat(host) }; }
    catch (e2) { try { await dns.resolve6(host); return { path: seen.concat(host) }; } catch (e3) { return { path: seen.concat(host), err: e2.code }; } }
  }
}
for (const [host, urls] of byHost) {
  const r = await chain(host);
  if (r.err) bad++;
  console.log(`${r.err ? "FAIL" : "ok  "} ${host}  (${urls.length} link${urls.length > 1 ? "s" : ""})${r.err ? `\n     ${r.path.join(" -> ")} : ${r.err}\n     e.g. ${urls[0]}` : ""}`);
}
process.exitCode = bad ? 1 : 0;
