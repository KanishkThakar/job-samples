/* Release scorer: scores one release's outputs against a labelled test set, field by field,
   and lists what changed against another release. Runs in the browser; nothing is sent anywhere.
   Written by Kanishk Thakar for his job-sample pages. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const normText = (v) => String(v == null ? "" : v).toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9.%/+-]+/g, " ").replace(/\s+/g, " ").trim();
  const parseNum = (v) => {
    if (typeof v === "number") return v;
    if (v == null || v === "") return NaN;
    let s = String(v).trim().replace(/[$€£₹,\s]/g, "");
    let neg = /^\(.*\)$/.test(s); s = s.replace(/[()]/g, "");
    const n = parseFloat(s); return neg ? -n : n;
  };
  const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
  const pad = (n) => String(n).padStart(2, "0");
  const parseDate = (v) => {
    if (v == null) return "";
    const s = String(v).trim().toLowerCase();
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if (m) return `${m[1]}-${pad(m[2])}-${pad(m[3])}`;
    m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); if (m) return `${m[3]}-${pad(m[1])}-${pad(m[2])}`; // US m/d/yyyy
    m = s.match(/^(\d{1,2})\s+([a-z]+)\.?,?\s+(\d{4})$/); if (m && MONTHS[m[2].slice(0, 4)] || (m && MONTHS[m[2].slice(0, 3)])) return `${m[3]}-${pad(MONTHS[m[2].slice(0, 4)] || MONTHS[m[2].slice(0, 3)])}-${pad(m[1])}`;
    m = s.match(/^([a-z]+)\.?\s+(\d{1,2}),?\s+(\d{4})$/); if (m && (MONTHS[m[1].slice(0, 4)] || MONTHS[m[1].slice(0, 3)])) return `${m[3]}-${pad(MONTHS[m[1].slice(0, 4)] || MONTHS[m[1].slice(0, 3)])}-${pad(m[2])}`;
    return s;
  };
  const asSet = (v) => new Set((Array.isArray(v) ? v : String(v == null ? "" : v).split(/[;,|]/)).map(normText).filter(Boolean));

  function compare(field, exp, got) {
    if (got === undefined) return { ok: false, why: "missing" };
    switch (field.type) {
      case "num": {
        const a = parseNum(exp), b = parseNum(got); const tol = field.tol || 0;
        if (isNaN(a) && isNaN(b)) return { ok: true };
        const lim = field.tolPct ? Math.abs(a) * field.tolPct / 100 : tol; const ok = !isNaN(b) && Math.abs(a - b) <= lim + 1e-9; return { ok, why: ok ? "" : isNaN(b) ? "not a number" : `off by ${+(b - a).toFixed(4)}` };
      }
      case "date": { const ok = parseDate(exp) === parseDate(got); return { ok, why: ok ? "" : "different date" }; }
      case "set": {
        const A = asSet(exp), B = asSet(got); const miss = [...A].filter((x) => !B.has(x)), extra = [...B].filter((x) => !A.has(x));
        const ok = !miss.length && !extra.length; return { ok, why: ok ? "" : [miss.length ? "missing " + miss.join(", ") : "", extra.length ? "extra " + extra.join(", ") : ""].filter(Boolean).join("; ") };
      }
      case "auto": {
        if (typeof exp === "number") return compare({ ...field, type: "num" }, exp, got);
        if (Array.isArray(exp)) return compare({ ...field, type: "set" }, exp, got);
        return compare({ ...field, type: "text" }, exp, got);
      }
      case "ordered": {
        const want = (Array.isArray(exp) ? exp : [exp]).map(normText), have = (Array.isArray(got) ? got : String(got || "").split(/[;,|>]/)).map(normText);
        let i = 0; for (const h of have) if (i < want.length && h === want[i]) i++;
        return { ok: i === want.length, why: i === want.length ? "" : `missing or out of order from "${want[i]}"` };
      }
      case "none": {
        const bad = asSet(exp), used = [...asSet(got)];
        const hit = used.filter((x) => bad.has(x));
        return { ok: !hit.length, why: hit.length ? "used " + hit.join(", ") : "" };
      }
      case "superset": {
        const A = asSet(exp), B = asSet(got); const miss = [...A].filter((x) => !B.has(x));
        return { ok: !miss.length, why: miss.length ? "missing " + miss.join(", ") : "" };
      }
      case "bool": { const t = (x) => /^(true|yes|y|1)$/i.test(String(x).trim()); const ok = t(exp) === t(got); return { ok, why: ok ? "" : "flipped" }; }
      case "label": { const ok = normText(exp) === normText(got); return { ok, why: ok ? "" : "wrong label" }; }
      case "contains": { const ok = normText(got).includes(normText(exp)); return { ok, why: ok ? "" : "expected text not found" }; }
      default: { const ok = normText(exp) === normText(got); return { ok, why: ok ? "" : "text differs" }; }
    }
  }

  function score(cfg, out) {
    const rows = [];
    for (const c of cfg.cases) {
      const o = out[c.id] || {};
      const fields = cfg.fields.map((f) => ({ f, exp: c.expected[f.key], got: o[f.key], ...(c.expected[f.key] === undefined ? { ok: true, skip: true } : compare(f, c.expected[f.key], o[f.key])) }));
      const counted = fields.filter((x) => !x.skip);
      const critical = counted.filter((x) => x.f.critical);
      rows.push({ c, fields, pass: counted.every((x) => x.ok), criticalFail: critical.some((x) => !x.ok), outMissing: !out[c.id] });
    }
    const perField = cfg.fields.map((f) => { const xs = rows.map((r) => r.fields.find((x) => x.f === f)).filter((x) => !x.skip); return { f, n: xs.length, ok: xs.filter((x) => x.ok).length }; });
    const tags = {}; rows.forEach((r) => (r.c.tags || ["all"]).forEach((t) => { tags[t] = tags[t] || { n: 0, ok: 0 }; tags[t].n++; if (r.pass) tags[t].ok++; }));
    return { rows, perField, tags, pass: rows.filter((r) => r.pass).length, n: rows.length, critical: rows.filter((r) => r.criticalFail).length };
  }

  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);

  function mount(cfg) {
    const root = document.getElementById(cfg.mount);
    const names = Object.keys(cfg.releases);
    let current = names[names.length - 1];
    let baseline = names.length > 1 ? names[0] : null;
    root.innerHTML = `
      <div class="row" style="justify-content:space-between;margin-bottom:10px">
        <div class="tabs" data-r></div>
        <div class="row small"><button class="btn small ghost" data-dl-set>Download test set (JSON)</button><button class="btn small ghost" data-dl-csv>Download report (CSV)</button></div>
      </div>
      <details style="margin-bottom:12px"><summary>Look at the ${cfg.cases.length} test cases</summary><div data-cases style="margin-top:10px"></div></details>
      <div class="label">Release outputs being scored (edit them, or paste your own JSON keyed by case id)</div>
      <textarea data-ta spellcheck="false"></textarea>
      <div class="row" style="margin:10px 0 4px"><button class="btn" data-go>Score this release</button><span class="note" data-msg></span></div>
      <div data-out style="margin-top:14px"></div>`;
    const $ = (s) => root.querySelector(s);
    const tabs = $("[data-r]");
    const draw = () => {
      tabs.innerHTML = names.map((n) => `<button class="${n === current ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("") + `<button class="${current === "__own" ? "on" : ""}" data-n="__own">Paste my own</button>`;
      tabs.querySelectorAll("button").forEach((b) => b.onclick = () => { current = b.dataset.n; $("[data-ta]").value = current === "__own" ? JSON.stringify(Object.fromEntries(cfg.cases.map((c) => [c.id, Object.fromEntries(cfg.fields.map((f) => [f.key, ""]))])), null, 1) : JSON.stringify(cfg.releases[current], null, 1); draw(); run(); });
    };
    $("[data-cases]").innerHTML = cfg.cases.map((c) => `<div class="case"><div class="meta">${esc(c.id)} · ${(c.tags || []).map(esc).join(" · ")}</div>${cfg.renderInput ? cfg.renderInput(c) : esc(c.input)}<div class="meta" style="margin-top:6px">Expected: ${cfg.fields.filter((f) => c.expected[f.key] !== undefined).map((f) => `<b>${esc(f.label)}</b> ${esc(Array.isArray(c.expected[f.key]) ? c.expected[f.key].join(", ") : c.expected[f.key])}`).join(" · ")}</div></div>`).join("");
    $("[data-ta]").value = JSON.stringify(cfg.releases[current], null, 1);
    let last = null;
    const run = () => {
      let out; const msg = $("[data-msg]");
      try { out = JSON.parse($("[data-ta]").value); msg.textContent = ""; } catch (e) { msg.innerHTML = `<span class="err">That is not valid JSON: ${esc(e.message)}</span>`; return; }
      const s = score(cfg, out); last = s;
      const base = baseline && current !== baseline ? score(cfg, cfg.releases[baseline]) : null;
      let html = `<div class="grid3">
        <div class="card"><div class="label">Cases fully right</div><div class="stat">${s.pass}/${s.n} <small>${pct(s.pass, s.n)}%</small></div></div>
        <div class="card"><div class="label">${esc(cfg.criticalLabel || "Critical misses")}</div><div class="stat" style="color:${s.critical ? "var(--bad)" : "var(--good)"}">${s.critical}</div><div class="note">${esc(cfg.criticalNote || "Cases where a critical field is wrong.")}</div></div>
        <div class="card"><div class="label">${base ? "Against " + esc(baseline) : "Baseline"}</div>${base ? (() => { const reg = s.rows.filter((r, i) => !r.pass && base.rows[i].pass), fix = s.rows.filter((r, i) => r.pass && !base.rows[i].pass); return `<div class="stat">${reg.length ? `<span style="color:var(--bad)">${reg.length} worse</span>` : "0 worse"}</div><div class="note">${fix.length} fixed · ${reg.length} newly broken</div>`; })() : `<div class="note">Pick another release to compare.</div>`}</div>
      </div>`;
      html += `<div class="grid2" style="margin-top:14px"><div class="card"><div class="label">Accuracy by field</div>${s.perField.map((p) => `<div style="margin:8px 0"><div class="row" style="justify-content:space-between"><span>${esc(p.f.label)}${p.f.critical ? ' <span class="pill bad">critical</span>' : ""}</span><span class="mono">${p.ok}/${p.n}</span></div><div class="bar"><span style="width:${pct(p.ok, p.n)}%;background:${p.ok === p.n ? "var(--good)" : "var(--accent)"}"></span></div></div>`).join("")}</div>
        <div class="card"><div class="label">Pass rate by case type</div>${Object.entries(s.tags).map(([t, v]) => `<div style="margin:8px 0"><div class="row" style="justify-content:space-between"><span>${esc(t)}</span><span class="mono">${v.ok}/${v.n}</span></div><div class="bar"><span style="width:${pct(v.ok, v.n)}%;background:${v.ok === v.n ? "var(--good)" : "var(--warn)"}"></span></div></div>`).join("")}</div></div>`;
      if (cfg.confusion) {
        const f = cfg.fields.find((x) => x.key === cfg.confusion.field); const L = cfg.confusion.labels;
        const M = L.map(() => L.map(() => 0)); s.rows.forEach((r) => { const e = L.indexOf(normText(r.c.expected[f.key])); const g = L.indexOf(normText((out[r.c.id] || {})[f.key])); if (e >= 0 && g >= 0) M[e][g]++; });
        html += `<div class="card" style="margin-top:14px"><div class="label">${esc(f.label)}: expected (rows) vs release (columns)</div><div class="tablewrap" style="border:0"><table><tr><th></th>${L.map((l) => `<th>${esc(l)}</th>`).join("")}</tr>${L.map((l, i) => `<tr><th>${esc(l)}</th>${M[i].map((v, j) => `<td class="mono" style="${i === j ? "background:var(--good-soft)" : v ? "background:var(--bad-soft)" : ""}">${v}</td>`).join("")}</tr>`).join("")}</table></div>${cfg.confusion.note ? `<div class="note" style="margin-top:6px">${esc(cfg.confusion.note)}</div>` : ""}</div>`;
      }
      const fails = s.rows.filter((r) => !r.pass);
      html += `<div style="margin-top:16px"><div class="label">${fails.length ? "Cases this release gets wrong" : "Every case passes"}</div>${fails.map((r) => {
        const i = s.rows.indexOf(r); const wasOk = base && base.rows[i].pass;
        return `<div class="case fail"><div class="meta">${esc(r.c.id)} · ${(r.c.tags || []).map(esc).join(" · ")} ${wasOk ? '<span class="pill bad">newly broken</span>' : ""} ${r.criticalFail ? '<span class="pill bad">critical</span>' : ""}</div><div>${esc(r.c.title || "")}</div>${r.fields.filter((x) => !x.ok).map((x) => `<div class="small"><b>${esc(x.f.label)}</b>: expected <span class="diff-add">${esc(Array.isArray(x.exp) ? x.exp.join(", ") : x.exp)}</span> got <span class="diff-del">${esc(x.got === undefined ? "(nothing)" : Array.isArray(x.got) ? x.got.join(", ") : x.got)}</span> <span class="note">${esc(x.why)}</span></div>`).join("")}${r.c.why ? `<div class="note small" style="margin-top:4px">Why this case exists: ${esc(r.c.why)}</div>` : ""}</div>`;
      }).join("")}</div>`;
      $("[data-out]").innerHTML = html;
    };
    $("[data-go]").onclick = run;
    const dl = (name, text, type) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
    $("[data-dl-set]").onclick = () => dl(cfg.slug + "-test-set.json", JSON.stringify({ fields: cfg.fields, cases: cfg.cases }, null, 2), "application/json");
    $("[data-dl-csv]").onclick = () => { if (!last) run(); const q = (v) => `"${String(v == null ? "" : Array.isArray(v) ? v.join("; ") : v).replace(/"/g, '""')}"`; const lines = [["case", "tags", "field", "expected", "got", "ok", "why"].join(",")]; last.rows.forEach((r) => r.fields.filter((x) => !x.skip).forEach((x) => lines.push([r.c.id, (r.c.tags || []).join(" "), x.f.key, x.exp, x.got, x.ok, x.why || ""].map(q).join(",")))); dl(cfg.slug + "-report.csv", lines.join("\n"), "text/csv"); };
    draw(); run();
  }
  window.ReleaseScorer = { mount, score, compare, normText, parseNum, parseDate };
})();
