/* Design direction check suite (demo). Two small sample projects (a Next.js storefront and a React Router booking app),
   three design requests and eight generated directions with planted problems. A checker parses each direction's
   source and reports build errors (missing packages, unknown components, unclosed tags), links to routes the project
   does not have, layout breaks at 320, 375, 768 and 1280 px (Tailwind breakpoints and widths resolved per viewport),
   and basic accessibility issues (missing alt text, unlabelled fields, unnamed buttons, WCAG contrast under 4.5:1).
   It also prints the Playwright test the real suite would run. Projects, requests and directions are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const WIDTHS = [320, 375, 768, 1280], BP = { sm: 640, md: 768, lg: 1024, xl: 1280 };
  // ---- the sample projects ----
  const PROJECTS = {
    store: { name: "storefront-demo (Next.js, app router, Tailwind)", port: 3000, routes: ["/", "/products", "/products/[id]", "/cart", "/account/login"], packages: ["next", "react", "react-dom", "clsx"],
      files: ["components/ProductCard", "components/Button", "lib/format"], comps: { ProductCard: { minW: 240 }, Button: { as: "button" } } },
    clinic: { name: "clinic-booking (Vite, React Router, Tailwind)", port: 5173, routes: ["/", "/doctors", "/book", "/book/confirm"], packages: ["react", "react-dom", "react-router-dom", "date-fns"],
      files: ["src/components/Field", "src/components/Header", "src/api/slots"], comps: { Field: { as: "field" }, Header: {} } },
  };
  const REQUESTS = { R1: ["store", "/products", "Make the product grid feel more premium"], R2: ["store", "/account/login", "Redesign the login page"], R3: ["clinic", "/book", "Simplify the booking form"] };
  const page = (imports, body) => `${imports.join("\n")}\n\nexport default function Page() {\n  return (\n${body.map((l) => "    " + l).join("\n")}\n  );\n}\n`;
  const DIRS = [
    { id: "D1", req: "R1", name: "Editorial grid", planted: ["layout@320", "layout@375", "layout@768"], src: page(['import Link from "next/link";', 'import { ProductCard } from "@/components/ProductCard";'], ['<main className="px-4 bg-white">', '  <h1 className="text-[#111827]">New this season</h1>', '  <section className="grid grid-cols-3 gap-8">', "    <ProductCard />", "    <ProductCard />", "    <ProductCard />", "  </section>", '  <Link href="/cart" className="text-[#1d4ed8]">View cart</Link>', "</main>"]) },
    { id: "D2", req: "R1", name: "Soft cards with a save button", planted: ["build:import", "a11y:name"], src: page(['import Link from "next/link";', 'import { Heart } from "lucide-react";', 'import { ProductCard } from "@/components/ProductCard";'], ['<main className="px-4 bg-[#faf7f2]">', '  <h1 className="text-[#1f2937]">Picked for you</h1>', '  <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">', "    <ProductCard />", "    <ProductCard />", "    <ProductCard />", "  </section>", '  <button className="bg-white"><Heart /></button>', '  <Link href="/products/42">Featured</Link>', "</main>"]) },
    { id: "D3", req: "R1", name: "Big hero over the grid", planted: ["a11y:alt", "a11y:contrast", "route"], src: page(['import Link from "next/link";', 'import { ProductCard } from "@/components/ProductCard";'], ['<main className="px-4 bg-white">', '  <img src="/hero.jpg" className="w-full" />', '  <p className="text-[#9ca3af]">Crafted in small batches</p>', '  <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">', "    <ProductCard />", "    <ProductCard />", "    <ProductCard />", "  </section>", '  <Link href="/collections">Shop collections</Link>', "</main>"]) },
    { id: "D4", req: "R2", name: "Split screen", planted: ["layout@320", "layout@375", "layout@768", "route"], src: page(['import Link from "next/link";', 'import { Button } from "@/components/Button";'], ['<main className="px-4 flex gap-8 bg-white">', '  <aside className="w-[480px] bg-[#0f172a]">', '    <p className="text-white">Welcome back</p>', "  </aside>", '  <form className="min-w-[360px]">', '    <label htmlFor="email">Email</label>', '    <input id="email" type="email" />', '    <label htmlFor="pw">Password</label>', '    <input id="pw" type="password" />', "    <Button>Sign in</Button>", '    <Link href="/account/forgot">Forgot password?</Link>', "  </form>", "</main>"]) },
    { id: "D5", req: "R2", name: "Minimal card", planted: ["build:tag", "a11y:label"], src: page(['import Link from "next/link";', 'import { Button } from "@/components/Button";'], ['<main className="px-4 bg-[#f3f4f6]">', '  <div className="bg-white p-6">', "    <h1>Sign in</h1>", '    <input type="email" placeholder="Email" />', '    <label htmlFor="pw">Password</label>', '    <input id="pw" type="password" />', "    <Button>Continue</Button>", '    <Link href="/">Back to shop</Link>', "</main>"]) },
    { id: "D6", req: "R3", name: "One column", planted: [], src: page(['import { Link } from "react-router-dom";', 'import { Field } from "../components/Field";'], ['<main className="px-4 bg-white">', '  <h1 className="text-[#111827]">Book a visit</h1>', '  <form className="flex flex-col gap-4">', '    <Field label="Full name" name="name" />', '    <Field label="Phone" name="phone" />', '    <label htmlFor="slot">Time</label>', '    <select id="slot"></select>', '    <button className="bg-[#1d4ed8] text-white">Continue</button>', "  </form>", '  <Link to="/book/confirm">Skip to review</Link>', "</main>"]) },
    { id: "D7", req: "R3", name: "Stepper", planted: ["build:undefined", "route", "a11y:label"], src: page(['import { Link } from "react-router-dom";', 'import { Field } from "../components/Field";'], ['<main className="px-4 bg-white">', "  <StepDots current={1} />", '  <form className="flex flex-col gap-4">', '    <Field label="Full name" name="name" />', '    <Field name="phone" placeholder="Phone" />', '    <Link to="/book/details">Next</Link>', "  </form>", "</main>"]) },
    { id: "D8", req: "R3", name: "Form with a summary column", planted: ["layout@768", "a11y:contrast"], src: page(['import { Link } from "react-router-dom";', 'import { Field } from "../components/Field";', 'import { format } from "date-fns";'], ['<main className="px-4 bg-white">', '  <div className="grid grid-cols-1 md:grid-cols-2 gap-8">', '    <form className="md:min-w-[400px]">', '      <Field label="Full name" name="name" />', '      <Field label="Phone" name="phone" />', "    </form>", '    <aside className="md:min-w-[400px] bg-[#f8fafc]">', '      <p className="text-[#111827]">Your visit</p>', '      <Link to="/doctors">Change doctor</Link>', "    </aside>", "  </div>", '  <button className="bg-[#38bdf8] text-white">Confirm booking</button>', "</main>"]) },
  ];
  // ---- parsing ----
  function parse(src) {
    const imports = [], errs = [];
    src.replace(/^import\s+(?:(\w+)|\{([^}]*)\})\s+from\s+"([^"]+)";?/gm, (_, def, named, from) => { (def ? [def] : named.split(",").map((s) => s.trim()).filter(Boolean)).forEach((n) => imports.push({ name: n, from })); return ""; });
    const m = src.match(/return \(([\s\S]*)\);\s*\}\s*$/), jsx = m ? m[1] : "";
    const root = { tag: "#root", attrs: {}, kids: [] }, stack = [root];
    const re = /<\/([A-Za-z][\w.]*)\s*>|<([A-Za-z][\w.]*)((?:\s+[\w:-]+(?:=(?:"[^"]*"|\{[^}]*\}))?)*)\s*(\/?)>|([^<]+)/g; let t;
    while ((t = re.exec(jsx))) {
      if (t[5] !== undefined) { const s = t[5].trim(); if (s) stack[stack.length - 1].kids.push({ text: s }); continue; }
      if (t[1]) { const i = stack.map((n) => n.tag).lastIndexOf(t[1]); if (i < 1) { errs.push({ key: "build:tag", msg: `closing </${t[1]}> has no matching opening tag` }); continue; }
        while (stack.length - 1 > i) { const n = stack.pop(); errs.push({ key: "build:tag", msg: `<${n.tag}> is never closed (found </${t[1]}> first)` }); } stack.pop(); continue; }
      const attrs = {}; (t[3] || "").replace(/([\w:-]+)(?:=(?:"([^"]*)"|\{([^}]*)\}))?/g, (_, k, a, b) => { attrs[k] = a !== undefined ? a : b !== undefined ? b : true; return ""; });
      const node = { tag: t[2], attrs, kids: [] }; stack[stack.length - 1].kids.push(node); if (!t[4]) stack.push(node);
    }
    while (stack.length > 1) { const n = stack.pop(); errs.push({ key: "build:tag", msg: `<${n.tag}> is never closed` }); }
    return { imports, root, errs };
  }
  const walk = (n, f, up = []) => { if (n.tag) { f(n, up); n.kids.forEach((k) => walk(k, f, [...up, n])); } };
  const textOf = (n) => n.text != null ? n.text : n.kids.map(textOf).join(" ").trim();
  // ---- layout: resolve Tailwind classes at a viewport width, compute the minimum width each element needs ----
  function props(n, vw) {
    const p = { display: "block", cols: 1, gap: 0, w: 0, minW: 0, px: 0, col: false, wrap: false };
    const cls = String(n.attrs.className || "").split(/\s+/).filter(Boolean).map((c) => { const m = c.match(/^(sm|md|lg|xl):(.+)$/); return m ? [BP[m[1]], m[2]] : [0, c]; }).filter(([bp]) => vw >= bp).sort((a, b) => a[0] - b[0]);
    for (const [, c] of cls) { let m;
      if (["grid", "flex", "block", "hidden"].includes(c)) p.display = c;
      else if ((m = c.match(/^grid-cols-(\d+)$/))) p.cols = +m[1];
      else if ((m = c.match(/^gap-(\d+)$/))) p.gap = 4 * m[1];
      else if ((m = c.match(/^w-\[(\d+)px\]$/))) p.w = +m[1];
      else if ((m = c.match(/^min-w-\[(\d+)px\]$/))) p.minW = +m[1];
      else if ((m = c.match(/^px-(\d+)$/))) p.px = 4 * m[1];
      else if ((m = c.match(/^p-(\d+)$/))) p.px = 4 * m[1];
      else if (c === "flex-col") p.col = true; else if (c === "flex-wrap") p.wrap = true; }
    return p;
  }
  function need(n, vw, proj, culprit) {
    if (!n.tag) return 0;
    const p = props(n, vw); if (p.display === "hidden") return 0;
    const kids = n.kids.filter((k) => k.tag).map((k) => need(k, vw, proj, culprit));
    const own = Math.max(p.w, p.minW, (proj.comps[n.tag] || {}).minW || 0);
    let content = kids.length ? Math.max(...kids) : 0;
    if (p.display === "grid" && p.cols > 1) content = p.cols * (kids.length ? Math.max(...kids) : 0) + (p.cols - 1) * p.gap;
    if (p.display === "flex" && !p.col && !p.wrap) content = kids.reduce((a, b) => a + b, 0) + Math.max(0, kids.length - 1) * p.gap;
    const total = Math.max(own, content + 2 * p.px);
    if (total > vw && n.tag !== "#root" && !culprit.n) { culprit.n = n; culprit.w = total; } // children are measured first, so this is the innermost element that does not fit
    return total;
  }
  // ---- WCAG 2 contrast ratio ----
  const NAMED = { white: "#ffffff", black: "#000000" };
  const hex = (h) => { const s = h.replace("#", ""); return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16) / 255); };
  const lum = (h) => { const [r, g, b] = hex(h).map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const color = (n, kind) => { const m = String(n.attrs.className || "").match(new RegExp(`(?:^|\\s)${kind}-(?:\\[(#[0-9a-fA-F]{6})\\]|(white|black))(?:\\s|$)`)); return m ? m[1] || NAMED[m[2]] : null; };
  // ---- the checks ----
  function check(d, src) {
    const proj = PROJECTS[REQUESTS[d.req][0]], { imports, root, errs } = parse(src), out = errs.slice();
    const has = new Set(imports.map((i) => i.name));
    imports.forEach((i) => {
      const local = /^(@\/|\.\.?\/)/.test(i.from); const path = i.from.replace(/^@\//, "").replace(/^(\.\.?\/)+/, "");
      const ok = local ? proj.files.some((f) => f === path || f.endsWith("/" + path)) : proj.packages.includes(i.from.startsWith("@") ? i.from.split("/").slice(0, 2).join("/") : i.from.split("/")[0]);
      if (!ok) out.push({ key: "build:import", msg: local ? `cannot resolve "${i.from}" in the project` : `package "${i.from}" is not in package.json` });
    });
    const labels = new Set();
    walk(root, (n) => { if (n.tag === "label" && n.attrs.htmlFor) labels.add(n.attrs.htmlFor); });
    walk(root, (n, up) => {
      if (n.tag === "#root") return;
      if (/^[A-Z]/.test(n.tag) && !has.has(n.tag)) out.push({ key: "build:undefined", msg: `<${n.tag}> is used but never imported or defined` });
      const href = n.tag === "Link" || n.tag === "a" ? n.attrs.href || n.attrs.to : null;
      if (typeof href === "string" && href.startsWith("/")) { const segs = href.split("/").filter(Boolean);
        const ok = proj.routes.some((r) => { const rs = r.split("/").filter(Boolean); return rs.length === segs.length && rs.every((s, i) => /^(\[.+\]|:.+)$/.test(s) || s === segs[i]); });
        if (!ok) out.push({ key: "route", msg: `links to ${href}, which is not a route in ${proj.name.split(" ")[0]}` }); }
      if (n.tag === "img" && n.attrs.alt === undefined) out.push({ key: "a11y:alt", msg: `<img src="${n.attrs.src || ""}"> has no alt text` });
      if ((n.tag === "input" || n.tag === "select") && n.attrs.type !== "hidden" && !n.attrs["aria-label"] && !(n.attrs.id && labels.has(n.attrs.id)) && !up.some((a) => a.tag === "label"))
        out.push({ key: "a11y:label", msg: `<${n.tag}${n.attrs.type ? ` type="${n.attrs.type}"` : ""}${n.attrs.placeholder ? ` placeholder="${n.attrs.placeholder}"` : ""}> has no label (a placeholder is not a label)` });
      if ((proj.comps[n.tag] || {}).as === "field" && !n.attrs.label && !n.attrs["aria-label"]) out.push({ key: "a11y:label", msg: `<${n.tag} name="${n.attrs.name || ""}"> is rendered without a label prop` });
      if ((n.tag === "button" || (proj.comps[n.tag] || {}).as === "button") && !textOf(n) && !n.attrs["aria-label"]) out.push({ key: "a11y:name", msg: `<${n.tag}> has no text and no aria-label, so a screen reader announces just "button"` });
      if (n.kids.some((k) => k.text)) { const fg = [n, ...up.slice().reverse()].map((a) => color(a, "text")).find(Boolean) || "#000000", bg = [n, ...up.slice().reverse()].map((a) => color(a, "bg")).find(Boolean) || "#ffffff";
        const r = ratio(fg, bg); if (r < 4.5) out.push({ key: "a11y:contrast", msg: `"${textOf(n).slice(0, 30)}" is ${fg} on ${bg}: contrast ${r.toFixed(2)}:1, WCAG AA needs 4.5:1` }); }
    });
    const layout = WIDTHS.map((vw) => { const c = {}; const w = need(root, vw, proj, c); return { vw, w, ok: w <= vw, culprit: c.n }; });
    layout.filter((l) => !l.ok).forEach((l) => out.push({ key: "layout@" + l.vw, msg: `needs ${l.w}px at ${l.vw}px wide; the innermost element that does not fit is <${l.culprit.tag}${l.culprit.attrs.className ? ` className="${l.culprit.attrs.className}"` : ""}>` }));
    return { issues: out, layout };
  }
  const group = (k) => k.split(/[:@]/)[0];
  function playwright(d) {
    const [pk, route] = REQUESTS[d.req], proj = PROJECTS[pk];
    return `import { test, expect } from "@playwright/test";\nimport AxeBuilder from "@axe-core/playwright";\n\n// ${d.id}: ${d.name} (${proj.name.split(" ")[0]}), built in its own copy of the project\nconst url = "http://localhost:${proj.port}${route}";\n\nfor (const width of [${WIDTHS.join(", ")}]) {\n  test(\`${d.id} has no horizontal overflow at \${width}px\`, async ({ page }) => {\n    await page.setViewportSize({ width, height: 900 });\n    await page.goto(url);\n    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);\n    expect(overflow).toBeLessThanOrEqual(0);\n  });\n}\n\ntest("${d.id} links resolve", async ({ page, request }) => {\n  await page.goto(url);\n  const hrefs = await page.locator("a[href^='/']").evaluateAll((as) => as.map((a) => a.getAttribute("href")));\n  for (const h of hrefs) expect((await request.get(new URL(h, url).href)).status(), h).toBeLessThan(400);\n});\n\ntest("${d.id} passes basic accessibility checks", async ({ page }) => {\n  await page.goto(url);\n  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();\n  expect(results.violations).toEqual([]);\n});\n`;
  }
  // ---- rendering ----
  const COLS = [["build", "Build"], ["route", "Routes"], ...WIDTHS.map((w) => ["layout@" + w, w + " px"]), ["a11y", "Accessibility"]];
  const cellKeys = (issues, col) => issues.filter((i) => (col.startsWith("layout@") ? i.key === col : group(i.key) === col));
  window.addEventListener("DOMContentLoaded", () => {
    const sel = document.getElementById("rv-dir"), ta = document.getElementById("rv-src"), out = document.getElementById("rv-out"), mat = document.getElementById("rv-matrix");
    const edited = {};
    const results = () => DIRS.map((d) => ({ d, r: check(d, edited[d.id] != null ? edited[d.id] : d.src) }));
    const drawMatrix = () => {
      const all = results(); let found = 0, planted = 0, extra = 0;
      all.forEach(({ d, r }) => { if (edited[d.id] != null) return; const keys = new Set(r.issues.map((i) => i.key)); planted += d.planted.length; found += d.planted.filter((k) => keys.has(k)).length; extra += [...keys].filter((k) => !d.planted.includes(k)).length; });
      const pass = all.filter(({ r }) => !r.issues.length).length;
      mat.innerHTML = `<div class="grid3" style="margin-bottom:14px"><div class="card"><div class="label">Directions safe to build in</div><div class="stat">${pass}/${DIRS.length}</div></div><div class="card"><div class="label">Planted problems found</div><div class="stat">${found}/${planted}</div><div class="note">Unedited directions only.</div></div><div class="card"><div class="label">Unexpected findings</div><div class="stat" style="color:${extra ? "var(--warn)" : "var(--good)"}">${extra}</div><div class="note">Findings that were not planted.</div></div></div>
        <div class="tablewrap"><table><tr><th>Direction</th>${COLS.map(([, l]) => `<th>${l}</th>`).join("")}</tr>${all.map(({ d, r }) => `<tr><td><b>${d.id}</b> ${esc(d.name)}${edited[d.id] != null ? ' <span class="pill info">edited</span>' : ""}<div class="note">${esc(REQUESTS[d.req][2])}</div></td>${COLS.map(([k]) => { const n = cellKeys(r.issues, k).length; return `<td>${n ? `<span class="pill bad">${k.startsWith("layout@") ? "breaks" : n + " issue" + (n > 1 ? "s" : "")}</span>` : '<span class="pill good">ok</span>'}</td>`; }).join("")}</tr>`).join("")}</table></div>`;
    };
    const show = () => {
      const d = DIRS.find((x) => x.id === sel.value), r = check(d, ta.value), proj = PROJECTS[REQUESTS[d.req][0]];
      out.innerHTML = `<div class="grid2" style="margin-top:12px"><div class="card"><div class="label">Findings for ${d.id}</div>${r.issues.length ? r.issues.map((i) => `<div class="small" style="margin:4px 0"><span class="pill ${i.key.startsWith("a11y") ? "warn" : "bad"}">${esc(i.key)}</span> ${esc(i.msg)}</div>`).join("") : '<span class="pill good">no findings</span>'}
        <div class="label" style="margin-top:12px">Minimum width needed vs viewport</div>${r.layout.map((l) => `<div class="small mono">${l.vw}px: needs ${l.w}px <span class="pill ${l.ok ? "good" : "bad"}">${l.ok ? "fits" : "overflows by " + (l.w - l.vw) + "px"}</span></div>`).join("")}
        <div class="note" style="margin-top:8px">Project routes: ${proj.routes.join(", ")} · packages: ${proj.packages.join(", ")}</div></div>
        <div><div class="label">The Playwright test the real suite would run</div><pre style="max-height:380px;margin:0;font-size:12px">${esc(playwright(d))}</pre></div></div>`;
    };
    sel.innerHTML = DIRS.map((d) => `<option value="${d.id}">${d.id} · ${esc(REQUESTS[d.req][2])} · ${esc(d.name)}</option>`).join("");
    sel.onchange = () => { const d = DIRS.find((x) => x.id === sel.value); ta.value = edited[d.id] != null ? edited[d.id] : d.src; show(); };
    document.getElementById("rv-run").onclick = () => { const d = DIRS.find((x) => x.id === sel.value); edited[d.id] = ta.value === d.src ? null : ta.value; if (edited[d.id] == null) delete edited[d.id]; drawMatrix(); show(); };
    document.getElementById("rv-reset").onclick = () => { const d = DIRS.find((x) => x.id === sel.value); delete edited[d.id]; ta.value = d.src; drawMatrix(); show(); };
    sel.value = "D1"; ta.value = DIRS[0].src; drawMatrix(); show();
  });
})();
