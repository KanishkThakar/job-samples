/* Import regression check for API collections (demo). Three invented exports (two in a Postman-like shape, one in an
   Insomnia-like shape) with hard cases planted on purpose: auth inherited through two folder levels, a test script that
   sets a variable later requests read, an environment and a collection variable with the same name, a multipart body
   with a file part, folders and requests whose run order is not alphabetical, and a plain collection. Each export is
   paired with the exact requests it should send, written by hand. Each importer release turns the export into
   requests, runs them in order against an in-browser echo server, and the tool reports which header, body, URL or
   order changed after the move. All collections, hosts and keys are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const json = { "Content-Type": "application/json" };

  const EXPORTS = [
    { id: "E1", name: "Shop catalogue", format: "Postman", tags: ["plain"], env: {}, data: {
      info: { name: "Shop catalogue" }, auth: { type: "bearer", bearer: [{ key: "token", value: "{{token}}" }] },
      variable: [{ key: "baseUrl", value: "https://api.shop.example" }, { key: "token", value: "tok-9f31" }],
      item: [
        { name: "List products", request: { method: "GET", url: { raw: "{{baseUrl}}/products" } } },
        { name: "Get product", request: { method: "GET", url: { raw: "{{baseUrl}}/products/9001" }, header: [{ key: "Accept", value: "application/json" }] } }
      ] } },
    { id: "E2", name: "Orders", format: "Postman", tags: ["inherited folder auth", "script variables", "env vs collection shadowing", "folder order"],
      env: { baseUrl: "https://staging.shop.example", adminKey: "key-staging-77" }, data: {
      info: { name: "Orders" }, auth: { type: "bearer", bearer: [{ key: "token", value: "tok-9f31" }] },
      variable: [{ key: "baseUrl", value: "https://api.shop.example" }, { key: "adminKey", value: "key-collection-01" }],
      item: [
        { name: "Checkout", item: [
          { name: "Create cart", request: { method: "POST", url: { raw: "{{baseUrl}}/carts" }, header: [{ key: "Content-Type", value: "application/json" }], body: { mode: "raw", raw: "{\"ref\":\"cart-9001\"}" } },
            event: [{ listen: "test", script: { exec: ["pm.environment.set(\"cartId\", pm.response.json().ref);"] } }] },
          { name: "Add item", request: { method: "POST", url: { raw: "{{baseUrl}}/carts/{{cartId}}/items" }, header: [{ key: "Content-Type", value: "application/json" }], body: { mode: "raw", raw: "{\"sku\":\"SKU-9042\",\"qty\":2}" } } },
          { name: "Pay", request: { method: "POST", url: { raw: "{{baseUrl}}/carts/{{cartId}}/pay" }, header: [{ key: "Content-Type", value: "application/json" }], body: { mode: "raw", raw: "{\"method\":\"invoice\"}" } } }
        ] },
        { name: "Admin", auth: { type: "apikey", apikey: [{ key: "key", value: "X-Api-Key" }, { key: "value", value: "{{adminKey}}" }, { key: "in", value: "header" }] }, item: [
          { name: "Reports", item: [{ name: "Daily report", request: { method: "GET", url: { raw: "{{baseUrl}}/admin/reports/daily" } } }] }
        ] }
      ] } },
    { id: "E3", name: "Uploads", format: "Insomnia", tags: ["multipart file body", "inherited folder auth", "folder order"], env: null, data: { resources: [
      { _id: "wrk_9001", _type: "workspace", name: "Uploads" },
      { _id: "env_9001", _type: "environment", parentId: "wrk_9001", data: { baseUrl: "https://files.shop.example" } },
      { _id: "fld_9001", _type: "request_group", parentId: "wrk_9001", name: "Avatars", metaSortKey: -100, authentication: { type: "bearer", token: "tok-upl-55" } },
      { _id: "req_9002", _type: "request", parentId: "fld_9001", name: "Delete avatar", metaSortKey: -100, method: "DELETE", url: "{{ _.baseUrl }}/avatars/9007", headers: [], authentication: {} },
      { _id: "req_9001", _type: "request", parentId: "fld_9001", name: "Upload avatar", metaSortKey: -200, method: "POST", url: "{{ _.baseUrl }}/avatars", headers: [{ name: "Content-Type", value: "multipart/form-data" }], authentication: {},
        body: { mimeType: "multipart/form-data", params: [{ name: "file", type: "file", fileName: "./fixtures/avatar.png" }, { name: "caption", value: "Profile picture" }] } }
    ] } }
  ];

  // Hand-written: the exact requests each export should send, in run order.
  const EXPECTED = {
    E1: [
      { name: "List products", method: "GET", url: "https://api.shop.example/products", headers: { Authorization: "Bearer tok-9f31" }, body: "" },
      { name: "Get product", method: "GET", url: "https://api.shop.example/products/9001", headers: { Accept: "application/json", Authorization: "Bearer tok-9f31" }, body: "" }
    ],
    E2: [
      { name: "Create cart", method: "POST", url: "https://staging.shop.example/carts", headers: { ...json, Authorization: "Bearer tok-9f31" }, body: "{\"ref\":\"cart-9001\"}" },
      { name: "Add item", method: "POST", url: "https://staging.shop.example/carts/cart-9001/items", headers: { ...json, Authorization: "Bearer tok-9f31" }, body: "{\"sku\":\"SKU-9042\",\"qty\":2}" },
      { name: "Pay", method: "POST", url: "https://staging.shop.example/carts/cart-9001/pay", headers: { ...json, Authorization: "Bearer tok-9f31" }, body: "{\"method\":\"invoice\"}" },
      { name: "Daily report", method: "GET", url: "https://staging.shop.example/admin/reports/daily", headers: { "X-Api-Key": "key-staging-77" }, body: "" }
    ],
    E3: [
      { name: "Upload avatar", method: "POST", url: "https://files.shop.example/avatars", headers: { "Content-Type": "multipart/form-data", Authorization: "Bearer tok-upl-55" }, body: "file=<file ./fixtures/avatar.png>; caption=Profile picture" },
      { name: "Delete avatar", method: "DELETE", url: "https://files.shop.example/avatars/9007", headers: { Authorization: "Bearer tok-upl-55" }, body: "" }
    ]
  };

  // ---- Importer: export -> neutral tree {name, auth, script, children | request} ----
  function authHeaders(a) {
    if (!a) return null;
    if (a.type === "noauth") return {};
    if (a.type === "bearer") return { Authorization: "Bearer " + (a.token != null ? a.token : (a.bearer || []).find((p) => p.key === "token").value) };
    if (a.type === "apikey") { const g = (k) => (a.apikey.find((p) => p.key === k) || {}).value; return { [g("key")]: g("value") }; }
    return null;
  }
  function fromPostman(d) {
    const node = (it) => it.item
      ? { name: it.name, auth: it.auth || null, children: it.item.map(node) }
      : { name: it.name, auth: it.request.auth || null, script: ((it.event || []).find((e) => e.listen === "test") || { script: { exec: [] } }).script.exec.join("\n"),
          request: { method: it.request.method, url: it.request.url.raw, headers: Object.fromEntries((it.request.header || []).map((h) => [h.key, h.value])),
            body: !it.request.body ? null : it.request.body.mode === "raw" ? { raw: it.request.body.raw } : { parts: it.request.body.formdata.map((p) => ({ name: p.key, file: p.type === "file" ? p.src : null, value: p.value })) } } };
    return { root: { name: d.info.name, auth: d.auth || null, children: d.item.map(node) }, vars: Object.fromEntries((d.variable || []).map((v) => [v.key, v.value])), envFromFile: null };
  }
  function fromInsomnia(d) {
    const R = d.resources, ws = R.find((r) => r._type === "workspace"), env = R.find((r) => r._type === "environment");
    const fix = (s) => s.replace(/\{\{\s*_\.(\w+)\s*\}\}/g, "{{$1}}");
    const auth = (a) => (a && a.type ? a : null);
    const node = (r) => r._type === "request_group"
      ? { name: r.name, auth: auth(r.authentication), sortKey: r.metaSortKey, children: R.filter((c) => c.parentId === r._id).map(node) }
      : { name: r.name, auth: auth(r.authentication), sortKey: r.metaSortKey, script: "",
          request: { method: r.method, url: fix(r.url), headers: Object.fromEntries((r.headers || []).map((h) => [h.name, h.value])),
            body: !r.body ? null : { parts: r.body.params.map((p) => ({ name: p.name, file: p.type === "file" ? p.fileName : null, value: p.value })) } } };
    return { root: { name: ws.name, auth: null, children: R.filter((c) => c.parentId === ws._id && c._type !== "environment").map(node) }, vars: {}, envFromFile: env ? env.data : null };
  }

  // Options: auth "parent-only" | "nearest"; scripts "drop" | "run"; shadow "collection-wins" | "env-wins";
  // multipart "text" | "file"; order "alpha" | "as-listed" (Insomnia: by sort key).
  function flatten(tree, o) {
    const out = [];
    const walk = (n, chain) => {
      let kids = n.children.slice();
      if (o.order === "alpha") kids.sort((a, b) => a.name.localeCompare(b.name));
      else if (kids.some((k) => k.sortKey != null)) kids.sort((a, b) => a.sortKey - b.sortKey);
      kids.forEach((k) => (k.children ? walk(k, chain.concat([k])) : out.push({ item: k, chain })));
    };
    walk(tree, [tree]);
    return out.map(({ item, chain }) => {
      let auth = item.auth;
      if (!auth) {
        const ups = chain.slice().reverse();
        auth = o.auth === "nearest" ? (ups.find((c) => c.auth) || {}).auth || null : ups[0].auth;
      }
      return { item, auth };
    });
  }
  const subst = (s, vars) => s.replace(/\{\{(\w+)\}\}/g, (m, k) => (k in vars ? vars[k] : m));
  function echo(req) { let j = {}; try { j = req.body ? JSON.parse(req.body) : {}; } catch (e) { j = {}; } return { status: 200, json: j, echoed: req }; }
  function runScript(src, res, vars) {
    (src || "").split("\n").forEach((line) => {
      const m = line.match(/pm\.(environment|collectionVariables|variables)\.set\(\s*"(\w+)"\s*,\s*(?:"([^"]*)"|pm\.response\.json\(\)\.(\w+))\s*\)/);
      if (m) vars[m[2]] = m[3] != null ? m[3] : res.json[m[4]] != null ? String(res.json[m[4]]) : "";
    });
  }
  function importAndRun(ex, o) {
    const imp = ex.format === "Postman" ? fromPostman(ex.data) : fromInsomnia(ex.data);
    const env = Object.assign({}, imp.envFromFile || {}, ex.env || {});
    const vars = o.shadow === "env-wins" ? Object.assign({}, imp.vars, env) : Object.assign({}, env, imp.vars);
    return flatten(imp.root, o).map(({ item, auth }) => {
      const r = item.request, headers = {};
      Object.entries(r.headers).forEach(([k, v]) => (headers[k] = subst(v, vars)));
      Object.entries(authHeaders(auth) || {}).forEach(([k, v]) => (headers[k] = subst(v, vars)));
      let body = "";
      if (r.body && r.body.raw != null) body = subst(r.body.raw, vars);
      if (r.body && r.body.parts) body = r.body.parts.map((p) => p.name + "=" + (p.file ? (o.multipart === "file" ? `<file ${p.file}>` : p.file) : subst(p.value, vars))).join("; ");
      const req = { name: item.name, method: r.method, url: subst(r.url, vars), headers, body };
      const res = echo(req);
      if (o.scripts === "run") runScript(item.script, res, vars);
      return res.echoed;
    });
  }
  const WHOLE = "(whole export)";
  function diff(exp, got) {
    const out = [];
    exp.forEach((e, i) => {
      const gi = got.findIndex((g) => g.name === e.name);
      if (gi < 0) { out.push({ req: e.name, field: "request", exp: "sent", got: "missing" }); return; }
      const g = got[gi];
      if (g.method !== e.method) out.push({ req: e.name, field: "method", exp: e.method, got: g.method });
      if (g.url !== e.url) out.push({ req: e.name, field: "url", exp: e.url, got: g.url });
      new Set([...Object.keys(e.headers), ...Object.keys(g.headers)]).forEach((h) => {
        if (e.headers[h] !== g.headers[h]) out.push({ req: e.name, field: "header " + h, exp: e.headers[h] == null ? "none" : e.headers[h], got: g.headers[h] == null ? "none" : g.headers[h] });
      });
      if (g.body !== e.body) out.push({ req: e.name, field: "body", exp: e.body || "none", got: g.body || "none" });
    });
    const eo = exp.map((e) => e.name).join(" > "), go = got.map((g) => g.name).join(" > ");
    if (eo !== go) out.push({ req: WHOLE, field: "run order", exp: eo, got: go });
    return out;
  }

  const OPTIONS = {
    auth: [["parent-only", "inherit auth from the direct parent only"], ["nearest", "walk up folders to the nearest auth"]],
    scripts: [["drop", "skip test scripts"], ["run", "run test scripts after each request"]],
    shadow: [["collection-wins", "collection variable wins a name clash"], ["env-wins", "environment variable wins a name clash"]],
    multipart: [["text", "send file parts as their path text"], ["file", "send file parts as files"]],
    order: [["alpha", "sort folders and requests by name"], ["as-listed", "keep export order (sort key for Insomnia)"]]
  };
  const LABEL = { auth: "Auth", scripts: "Scripts", shadow: "Variables", multipart: "Multipart", order: "Order" };
  const RELEASES = {
    "Release A": { auth: "parent-only", scripts: "run", shadow: "collection-wins", multipart: "text", order: "as-listed" },
    "Release B": { auth: "nearest", scripts: "run", shadow: "env-wins", multipart: "file", order: "alpha" }
  };
  const custom = { auth: "nearest", scripts: "run", shadow: "env-wins", multipart: "file", order: "as-listed" };
  const optsFor = (v) => (v === "Custom" ? custom : RELEASES[v]);
  function runAll(o) {
    return EXPORTS.map((ex) => { const got = importAndRun(ex, o), d = diff(EXPECTED[ex.id], got); return { ex, got, d, badReqs: new Set(d.filter((x) => x.req !== WHOLE).map((x) => x.req)).size }; });
  }
  const API = { EXPORTS, EXPECTED, importAndRun, diff, runAll, RELEASES, custom };

  let ver = "Release A", sel = "E2";
  function render() {
    $("tfz-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("tfz-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(optsFor(ver)), A = runAll(RELEASES["Release A"]);
    const total = R.reduce((s, r) => s + EXPECTED[r.ex.id].length, 0), bad = R.reduce((s, r) => s + r.badReqs, 0), diffs = R.reduce((s, r) => s + r.d.length, 0);
    const st = (label, val, cls, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${cls}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    $("tfz-stats").innerHTML = st("Requests sent as expected", total - bad, bad ? "warn" : "good", "of " + total) + st("Changes after import", diffs, diffs ? "bad" : "good", "headers, bodies, URLs, order");
    const now = (r) => new Set(r.d.map((x) => x.req + "|" + x.field)), was = new Set(A.flatMap((r) => r.d.map((x) => x.req + "|" + x.field)));
    const cur = new Set(R.flatMap((r) => [...now(r)]));
    $("tfz-reg").textContent = ver === "Release A" ? "Release A is the baseline." : `Against Release A: ${[...was].filter((k) => !cur.has(k)).length} changes fixed, ${[...cur].filter((k) => !was.has(k)).length} new changes.`;
    $("tfz-list").innerHTML = R.map((r) => `<button class="case ${r.d.length ? "fail" : "pass"}" data-e="${r.ex.id}" style="display:block;width:100%;text-align:left;cursor:pointer${r.ex.id === sel ? ";outline:2px solid #15171d" : ""}"><b>${r.ex.id} ${esc(r.ex.name)}</b> <span class="pill info">${r.ex.format}</span><div class="meta">${esc(r.ex.tags.join(", "))}</div><span class="pill ${r.d.length ? "bad" : "good"}">${r.d.length ? r.d.length + " changed" : "identical"}</span></button>`).join("");
    const r = R.find((x) => x.ex.id === sel);
    $("tfz-diff").innerHTML = `<div class="label">${r.ex.id} ${esc(r.ex.name)}: what changed after the move</div>${r.d.length ? `<div class="tablewrap"><table style="min-width:560px"><thead><tr><th>Request</th><th>Field</th><th>Expected</th><th>Sent after import</th></tr></thead><tbody>${r.d.map((x) => `<tr><td>${esc(x.req)}</td><td>${esc(x.field)}</td><td class="mono small">${esc(x.exp)}</td><td class="mono small"><span class="pill bad">${esc(x.got)}</span></td></tr>`).join("")}</tbody></table></div>` : '<p class="note">Every request matches the hand-written expectation.</p>'}
      <details style="margin-top:10px"><summary>Requests the echo server received, in run order</summary><pre class="mono small" style="white-space:pre-wrap">${esc(r.got.map((g, i) => `#${i + 1} ${g.method} ${g.url}\n${Object.entries(g.headers).map(([k, v]) => `   ${k}: ${v}`).join("\n")}${g.body ? "\n   body: " + g.body : ""}`).join("\n\n"))}</pre></details>
      <details><summary>The export file</summary><pre class="mono small" style="white-space:pre-wrap">${esc(JSON.stringify(r.ex.data, null, 1))}${r.ex.env && Object.keys(r.ex.env).length ? "\n\nSelected environment:\n" + esc(JSON.stringify(r.ex.env, null, 1)) : ""}</pre></details>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("tfz-custom").innerHTML = `<div class="label">Build your own importer</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="tfz-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("tfz-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("tfz-list").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-e]"); if (b) { sel = b.getAttribute("data-e"); render(); } };
    Object.keys(OPTIONS).forEach((k) => ($("tfz-c-" + k).onchange = () => { custom[k] = $("tfz-c-" + k).value; render(); }));
    render();
  });
})();
