// Checks that a site's robots.txt sitemap and every URL in it are on the site's own host.
// Usage: node check-sitemap.mjs https://www.cyberdesk.io   (Node 18+, no dependencies)
const site = new URL(process.argv[2] || "https://www.cyberdesk.io");
const robots = await (await fetch(new URL("/robots.txt", site))).text();
const sitemaps = [...robots.matchAll(/^sitemap:\s*(\S+)/gim)].map((m) => m[1]);
let bad = 0;
for (const sm of sitemaps.length ? sitemaps : [new URL("/sitemap.xml", site).href]) {
  const smHost = new URL(sm).host;
  console.log(`${smHost === site.host ? "ok  " : "FAIL"} robots.txt sitemap: ${sm}`);
  if (smHost !== site.host) bad++;
  const xml = await (await fetch(sm)).text();
  const locs = [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1]);
  const off = locs.filter((u) => new URL(u).host !== site.host);
  console.log(`${off.length ? "FAIL" : "ok  "} ${locs.length - off.length} of ${locs.length} sitemap URLs are on ${site.host}`);
  if (off.length) {
    bad++;
    const r = await fetch(off[0], { method: "HEAD" });
    console.log(`     e.g. ${off[0]} -> ${r.status}, x-robots-tag: ${r.headers.get("x-robots-tag") || "(none)"}`);
  }
}
process.exitCode = bad ? 1 : 0;
