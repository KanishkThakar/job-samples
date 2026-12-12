/* Badge scan test set (demo). Ten synthetic event badges drawn in the browser with different layouts and the
   problems a booth photo has (glare, a tilted badge, a skewed angle, low contrast, a speaker ribbon, a sponsor
   footer, the event name in a header). The correct name, company and title for each, two synthetic scanner
   releases scored per field, and a character error rate per field. People, firms and events are invented, and the
   square pattern is decoration, not a real QR code. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const EVENT = "Northline Expo 2026";
  const B = (id, layout, name, company, title, o) => ({ id, layout, name, company, title, ...(o || {}) });
  const BADGES = [
    B("P1", "classic", "Ayla Brennick", "Corvane Systems", "VP Revenue Operations", { tags: ["clean"] }),
    B("P2", "classic", "Tobias Wrenfield", "Hollowmere Analytics", "Solutions Architect", { glare: [110, 199, 22], tags: ["glare"], why: "Glare covers the end of the company name." }),
    B("P3", "classic", "Mireille Okonkwo-Hart", "Saltbridge Health", "Head of Partnerships", { angle: -14, tags: ["tilted"], why: "A tilted badge and a hyphenated surname." }),
    B("P4", "company-first", "Devraj Talbot", "Lumenway", "Founder & CEO", { tags: ["layout", "event header"], why: "The company is the big word at the top; the event name is in the footer." }),
    B("P5", "split-name", "Katrin Oyelaran-Voss", "Tessaly Bio", "Clinical Ops Manager", { tags: ["layout"], why: "The first name is printed huge and the surname small on the next line." }),
    B("P6", "classic", "Rafe Lindqvist", "Marrow & Finch", "Staff Engineer", { ribbon: "SPEAKER", tags: ["ribbon"], why: "The ribbon is a role at the event, not the person's title." }),
    B("P7", "classic", "Nadia Corrigan", "Pemberly Foods", "Category Manager", { sponsor: "Presented by Vellum Cloud", tags: ["sponsor footer"], why: "A sponsor name printed on every badge is not the attendee's company." }),
    B("P8", "classic", "Quinn Halvorsen", "Ostrel Freight", "Data Engineer", { skew: -18, faint: true, tags: ["skewed", "low contrast"], why: "Shot at an angle in poor light: O and 0 are easy to confuse." }),
    B("P9", "classic", "Ines Marchetti", "Brightwater Mills", "Director of Procurement", { glare: [168, 175, 20], tags: ["glare"], why: "Glare covers the end of the title." }),
    B("P10", "qr", "Leo Fairbanks", "Kestrel Ledger", "Account Executive", { tags: ["layout"], why: "Company printed small under the code." }),
  ];
  // Draw one badge as a booth photo: a dark table, the badge (maybe tilted or skewed), glare on top.
  function svg(b) {
    const W = 260, H = 300, bw = 190, bh = 250, x0 = (W - bw) / 2, y0 = (H - bh) / 2, cx = W / 2, cy = H / 2;
    const ink = b.faint ? "#8d8a82" : "#1b1d24", sub = b.faint ? "#a29f97" : "#4a4e5c";
    const T = (y, s, size, w, fill, extra) => `<text x="${cx}" y="${y0 + y}" font-size="${size}" font-weight="${w}" fill="${fill || ink}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif"${extra || ""}>${esc(s)}</text>`;
    let body = `<rect x="${x0}" y="${y0}" width="${bw}" height="${bh}" rx="10" fill="${b.faint ? "#e9e6dd" : "#fffdf8"}"/><rect x="${cx - 14}" y="${y0 + 8}" width="28" height="6" rx="3" fill="#bdb9ad"/>`;
    const [first, ...rest] = b.name.split(" ");
    if (b.layout === "company-first") {
      body += `<rect x="${x0}" y="${y0 + 22}" width="${bw}" height="46" fill="#2f5bea"/>` + T(56, b.company.toUpperCase(), 24, 800, "#fff");
      body += T(112, b.name, 19, 700) + T(136, b.title, 13, 400, sub) + T(bh - 16, EVENT, 11, 600, sub);
    } else if (b.layout === "split-name") {
      body += `<rect x="${x0}" y="${y0 + 22}" width="${bw}" height="30" fill="#5a9b78"/>` + T(42, EVENT, 13, 700, "#fff");
      body += T(108, first.toUpperCase(), 38, 800) + T(132, rest.join(" "), 13, 500, sub) + T(176, b.title, 13, 400, sub) + T(198, b.company, 15, 700);
    } else if (b.layout === "qr") {
      body += `<rect x="${x0}" y="${y0 + 22}" width="${bw}" height="30" fill="#a15fb0"/>` + T(42, EVENT, 13, 700, "#fff") + T(82, b.name, 19, 700) + T(102, b.title, 12, 400, sub);
      const r = rng(b.id.length * 97 + 7), n = 15, cell = 6, qx = cx - (n * cell) / 2, qy = y0 + 116;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const corner = (i < 4 && j < 4) || (i < 4 && j > n - 5) || (i > n - 5 && j < 4); if (corner ? (i % 3 === 0 || j % 3 === 0 || (i % 4 === 1 && j % 4 === 1)) : r() < 0.5) body += `<rect x="${qx + j * cell}" y="${qy + i * cell}" width="${cell}" height="${cell}" fill="${ink}"/>`; }
      body += T(226, b.company, 10, 500, sub);
    } else {
      body += `<rect x="${x0}" y="${y0 + 22}" width="${bw}" height="30" fill="#2f5bea"/>` + T(42, EVENT, 13, 700, "#fff");
      body += T(96, first, 26, 800) + T(122, rest.join(" "), 20, 700) + T(156, b.title, 12.5, 400, sub) + T(180, b.company, 15, 700);
      if (b.ribbon) body += `<rect x="${x0}" y="${y0 + bh - 46}" width="${bw}" height="26" fill="#b3261e"/>` + T(bh - 28, b.ribbon, 14, 800, "#fff", ' letter-spacing="3"');
      if (b.sponsor) body += T(bh - 14, b.sponsor, 10, 600, "#7a5a1c");
    }
    const tf = `${b.angle ? `rotate(${b.angle} ${cx} ${cy}) ` : ""}${b.skew ? `translate(${cx} ${cy}) skewX(${b.skew}) translate(${-cx} ${-cy})` : ""}`;
    const glare = b.glare ? `<defs><radialGradient id="pp-g-${b.id}"><stop offset="0" stop-color="#fff" stop-opacity="1"/><stop offset=".55" stop-color="#fff" stop-opacity=".93"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><ellipse cx="${b.glare[0]}" cy="${b.glare[1]}" rx="${b.glare[2] * 1.5}" ry="${b.glare[2]}" fill="url(#pp-g-${b.id})"/>` : "";
    return `<svg viewBox="0 0 ${W} ${H}" width="220" role="img" aria-label="Synthetic badge photo ${b.id}"><rect width="${W}" height="${H}" fill="${b.faint ? "#3b3a37" : "#55534d"}"/><g transform="${tf}">${body}</g>${glare}</svg>`;
  }
  const CASES = BADGES.map((b) => ({ id: b.id, title: `${b.layout} layout`, tags: b.tags, why: b.why, b, expected: { name: b.name, company: b.company, title: b.title } }));
  const FIELDS = [
    { key: "name", label: "Name", type: "text", critical: true },
    { key: "company", label: "Company", type: "text", critical: true },
    { key: "title", label: "Title", type: "text" },
  ];
  const E = () => Object.fromEntries(CASES.map((c) => [c.id, { ...c.expected }]));
  const R1 = E();
  R1.P2.company = "Hollow Analytics"; R1.P3.name = "Mireille Okonkwo"; R1.P4.company = EVENT; R1.P5.name = "Katrin";
  R1.P6.title = "Speaker"; R1.P7.company = "Vellum Cloud"; R1.P8.company = "0strel Freight"; R1.P9.title = "Director of";
  const R2 = E();
  R2.P2.company = "Hollow Analytics"; R2.P1.title = "Corvane Systems"; R2.P1.company = "VP Revenue Operations";
  const RELEASES = { "Scanner v1 (synthetic)": R1, "Scanner v2 (synthetic)": R2 };

  // Character error rate per field: edit distance to the correct text, divided by the correct text's length.
  function lev(a, b) { const d = Array.from({ length: b.length + 1 }, (_, j) => j); for (let i = 1; i <= a.length; i++) { let prev = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = t; } } return d[b.length]; }
  function cer(rel, key) { let e = 0, n = 0; CASES.forEach((c) => { const g = c.expected[key].toLowerCase(), o = String((rel[c.id] || {})[key] || "").toLowerCase(); e += lev(g, o); n += g.length; }); return e / n; }

  window.addEventListener("DOMContentLoaded", () => {
    const keys = FIELDS.map((f) => f.key), max = Math.max(...Object.values(RELEASES).flatMap((r) => keys.map((k) => cer(r, k))), 0.01);
    document.getElementById("pp-cer").innerHTML = `<div class="label">Character error rate per field (lower is better)</div>${Object.entries(RELEASES).map(([n, r]) => `<div style="margin:10px 0 4px"><b class="small">${esc(n)}</b></div>${FIELDS.map((f) => { const v = cer(r, f.key); return `<div class="row small" style="gap:8px"><span style="width:70px">${f.label}</span><div class="bar" style="flex:1"><span style="width:${(100 * v) / max}%;background:${v ? "var(--warn)" : "var(--good)"}"></span></div><span class="mono" style="width:52px;text-align:right">${(100 * v).toFixed(1)}%</span></div>`; }).join("")}`).join("")}<div class="note" style="margin-top:8px">The scorer below counts a field as right only on an exact match, ignoring case and punctuation, so a one-character 0 for O and a sponsor read as the company both fail. The error rate shows how far off each miss is.</div>`;
    ReleaseScorer.mount({
      mount: "pp-scorer", slug: "popl-badges", cases: CASES, fields: FIELDS, releases: RELEASES,
      renderInput: (c) => `<div class="row" style="align-items:flex-start;gap:14px"><div>${svg(c.b)}</div><div class="small"><b>${esc(c.title)}</b><br>${(c.tags || []).map((t) => `<span class="pill info">${esc(t)}</span>`).join(" ")}</div></div>`,
      criticalLabel: "Wrong name or company", criticalNote: "Either one sends the follow-up to the wrong person or the wrong firm.",
    });
  });
})();
