/* Perio charting test set (demo). Three synthetic perio exams with the correct depth and bleeding value for every
   site, the dictation a clinician would give, synthetic speech-model transcripts with noise (homophones, dropped
   words), and two charting parsers that turn a transcript into a chart. Every release is scored per site.
   Patients, exams and values are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const WORD = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
  const SIDE = ["F", "L"]; // facial pass, then lingual (palatal on the upper arch)

  // Site order used in this test set: the facial pass sweeps along the arch, the lingual pass comes back.
  // Moving toward the midline a tooth is read distal, middle, mesial; moving away from it, mesial, middle, distal.
  function passOrder(arch, side) {
    const teeth = arch === "upper" ? [...Array(16)].map((_, i) => i + 1) : [...Array(16)].map((_, i) => i + 17);
    const seq = side === "F" ? teeth : teeth.slice().reverse();
    return seq.map((t, k) => { const towardMid = k < 8; return { tooth: t, sites: (towardMid ? ["D", "", "M"] : ["M", "", "D"]).map((p) => p + side) }; });
  }
  const siteKey = (t, s) => `${t} ${s}`;

  // ---- Exams: gold values, then the words the clinician says ----
  const EXAMS = [
    { id: "E1", name: "Upper arch · quiet room · slow, says each tooth", arch: "upper", missing: [1, 16], anchors: true, noise: 0, corr: 0, seed: 31 },
    { id: "E2", name: "Upper arch · suction and handpiece noise · fast", arch: "upper", missing: [1, 16], anchors: false, noise: 1, corr: 0, seed: 32 },
    { id: "E3", name: "Lower arch · fast, with self-corrections", arch: "lower", missing: [17, 19, 32], anchors: false, noise: 0.5, corr: 0.07, seed: 33 },
  ].map((ex) => {
    const r = rng(ex.seed), gold = {};
    for (const side of SIDE) for (const { tooth, sites } of passOrder(ex.arch, side)) {
      if (ex.missing.includes(tooth)) continue;
      const molar = [1, 2, 3, 14, 15, 16, 17, 18, 19, 30, 31, 32].includes(tooth), hot = r() < 0.22;
      sites.forEach((s, i) => { let d = 2 + (r() < 0.45 ? 1 : 0) + (molar && r() < 0.3 ? 1 : 0); if (hot && i !== 1) d += 1 + Math.floor(r() * 3); gold[siteKey(tooth, s)] = { d, b: r() < (d >= 4 ? 0.65 : 0.08) }; });
    }
    const words = [];
    for (const side of SIDE) {
      if (side === "L") words.push(ex.arch === "upper" ? "palatal" : "lingual");
      for (const { tooth, sites } of passOrder(ex.arch, side)) {
        if (ex.missing.includes(tooth)) { if (side === "F") words.push("tooth", String(tooth), "missing"); continue; }
        if (ex.anchors) words.push("tooth", String(tooth));
        let any = false;
        sites.forEach((s) => { const g = gold[siteKey(tooth, s)]; if (r() < ex.corr) words.push(WORD[g.d + (g.d > 2 ? -1 : 1)], "no"); words.push(WORD[g.d]); if (g.b) { words.push("bleeding"); any = true; } });
        if (ex.anchors && !any && r() < 0.5) words.push("no", "bleeding");
      }
    }
    return { ...ex, gold, words };
  });

  // ---- Synthetic speech models: homophones and dropped words, more of both under noise ----
  const HOMO = { two: ["to", "too"], four: ["for"], three: ["tree"], eight: ["ate"], one: ["won"] };
  const SPEECH = {
    v1: { homo: [0.03, 0.08], drop: [0, 0.012], seed: 7 },
    v2: { homo: [0.03, 0.08], drop: [0, 0.015], seed: 9 },
  };
  function transcribe(ex, sp) {
    const r = rng(sp.seed * 97 + ex.seed), h = sp.homo[0] + (sp.homo[1] - sp.homo[0]) * ex.noise, dr = sp.drop[0] + (sp.drop[1] - sp.drop[0]) * ex.noise;
    const out = [];
    ex.words.forEach((w, i) => { const isNum = WORD.includes(w); if (isNum && ex.words[i - 1] !== "tooth" && r() < dr) return; if (HOMO[w] && r() < h) { const a = HOMO[w]; out.push(a[Math.floor(r() * a.length)]); } else out.push(w); });
    return out.join(" ");
  }

  // ---- Charting parsers: transcript to chart ----
  const PARSERS = {
    v1: { homophones: false, corrections: false },   // number words only; ignores "no" unless it is "no bleeding"
    v2: { homophones: true, corrections: true },     // maps homophones; "no" removes the last value (checked before "no bleeding")
  };
  function chart(text, arch, P) {
    const num = (w) => { const i = WORD.indexOf(w); if (i >= 0) return i; if (/^\d+$/.test(w)) return +w; if (P.homophones) { const m = { to: 2, too: 2, for: 4, tree: 3, ate: 8, won: 1 }; if (m[w] !== undefined) return m[w]; } return null; };
    const toks = text.toLowerCase().replace(/[.,;]/g, " ").split(/\s+/).filter(Boolean);
    const missing = new Set(), out = {}; let side = "F", slots = [], ptr = 0, last = [];
    const build = () => { slots = passOrder(arch, side).filter((x) => !missing.has(x.tooth)).flatMap((x) => x.sites.map((s) => siteKey(x.tooth, s))); };
    build();
    for (let i = 0; i < toks.length; i++) {
      const w = toks[i];
      if (w === "palatal" || w === "lingual") { side = "L"; build(); ptr = 0; continue; }
      if (w === "tooth" && i + 1 < toks.length && num(toks[i + 1]) !== null && num(toks[i + 1]) > 0) {
        const t = num(toks[i + 1]); i++;
        if (toks[i + 1] === "missing") { i++; const next = slots.slice(ptr).find((s) => !s.startsWith(t + " ")); missing.add(t); build(); ptr = next ? slots.indexOf(next) : slots.length; continue; }
        const k = slots.findIndex((s) => s.startsWith(t + " ")); if (k >= 0) ptr = k; continue;
      }
      if (w === "no" || w === "correction") {
        if (P.corrections) { if (last.length) { const k = last.pop(); delete out[k]; ptr = slots.indexOf(k); } continue; }
        if (toks[i + 1] === "bleeding") { i++; continue; } // v1 reads "no bleeding" as a phrase
        continue;
      }
      if (w === "bleeding") { const k = last[last.length - 1]; if (k && out[k]) out[k].b = true; continue; }
      const n = num(w);
      if (n !== null && n <= 15 && ptr < slots.length) { out[slots[ptr]] = { d: n, b: false }; last.push(slots[ptr]); ptr++; }
    }
    return out;
  }
  const RELEASES = [
    { name: "Release 1 · speech v1 + charting v1 (synthetic)", sp: "v1", p: "v1" },
    { name: "Release 2 · speech v2 + charting v2 (synthetic)", sp: "v2", p: "v2" },
  ];
  RELEASES.forEach((R) => { R.text = EXAMS.map((ex) => transcribe(ex, SPEECH[R.sp])); R.charts = EXAMS.map((ex, i) => chart(R.text[i], ex.arch, PARSERS[R.p])); });

  // ---- Per-site scoring ----
  function score(ex, got) {
    const keys = Object.keys(ex.gold); const s = { n: keys.length, depth: 0, bleed: 0, both: 0, empty: 0, off2: 0, missedPocket: 0, pockets: 0, falsePocket: 0, extra: 0 };
    for (const k of keys) {
      const g = ex.gold[k], o = got[k];
      if (g.d >= 4) s.pockets++;
      if (!o) { s.empty++; if (g.d >= 4) s.missedPocket++; continue; }
      if (o.d === g.d) s.depth++; if (!!o.b === g.b) s.bleed++; if (o.d === g.d && !!o.b === g.b) s.both++;
      if (Math.abs(o.d - g.d) >= 2) s.off2++;
      if (g.d >= 4 && o.d < 4) s.missedPocket++; if (g.d < 4 && o.d >= 4) s.falsePocket++;
    }
    s.extra = Object.keys(got).filter((k) => !ex.gold[k]).length;
    return s;
  }
  const add = (a, b) => { const o = { ...a }; for (const k in b) o[k] = (o[k] || 0) + b[k]; return o; };
  const pc = (a, b) => (b ? ((100 * a) / b).toFixed(1) + "%" : "–");

  function grid(ex, got) {
    const row = (side) => passOrder(ex.arch, "F").map(({ tooth }) => {
      const sites = passOrder(ex.arch, side).find((x) => x.tooth === tooth).sites;
      if (ex.missing.includes(tooth)) return `<td class="av-miss">–</td>`;
      return `<td>${sites.map((s) => { const k = siteKey(tooth, s), g = ex.gold[k], o = got[k]; const cls = !o ? "empty" : o.d !== g.d ? "bad" : !!o.b !== g.b ? "warn" : "ok";
        return `<span class="av-s ${cls}${o && o.b ? " bl" : ""}" title="${k}: correct ${g.d}${g.b ? " bleeding" : ""}, charted ${o ? o.d + (o.b ? " bleeding" : "") : "nothing"}">${o ? o.d : "·"}</span>`; }).join("")}</td>`;
    }).join("");
    const head = passOrder(ex.arch, "F").map(({ tooth }) => `<th>${tooth}</th>`).join("");
    return `<div class="tablewrap"><table class="av-grid"><tr><th></th>${head}</tr><tr><th>Facial</th>${row("F")}</tr><tr><th>${ex.arch === "upper" ? "Palatal" : "Lingual"}</th>${row("L")}</tr></table></div>
      <div class="row small" style="gap:12px;margin-top:6px"><span><span class="av-s ok">3</span> right</span><span><span class="av-s bad">3</span> wrong depth</span><span><span class="av-s warn">3</span> right depth, wrong bleeding</span><span><span class="av-s empty">·</span> not charted</span><span><span class="av-s ok bl">3</span> underline = charted as bleeding</span></div>`;
  }

  window.addEventListener("DOMContentLoaded", () => {
    const tabs = document.getElementById("av-tabs"), sel = document.getElementById("av-exam"), ta = document.getElementById("av-ta");
    sel.innerHTML = EXAMS.map((e, i) => `<option value="${i}">${e.id} · ${esc(e.name)}</option>`).join(""); sel.value = "0";
    let cur = RELEASES.length - 1, custom = null;
    const summary = () => {
      const rows = RELEASES.map((R) => { const per = EXAMS.map((ex, i) => score(ex, R.charts[i])); return [R, per, per.reduce(add, {})]; });
      document.getElementById("av-sum").innerHTML = `<div class="tablewrap"><table><tr><th>Release</th><th>Sites fully right</th><th>Depth right</th><th>Bleeding right</th><th>Pockets ≥4 mm charted below 4</th><th>Off by 2 mm or more</th><th>Not charted</th></tr>${rows.map(([R, per, t]) => `<tr><td>${esc(R.name)}</td><td class="mono">${t.both}/${t.n} <span class="note">(${pc(t.both, t.n)})</span></td><td class="mono">${pc(t.depth, t.n)}</td><td class="mono">${pc(t.bleed, t.n)}</td><td class="mono"><span class="pill ${t.missedPocket ? "bad" : "good"}">${t.missedPocket}/${t.pockets}</span></td><td class="mono">${t.off2}</td><td class="mono">${t.empty}</td></tr>`).join("")}</table></div>
        <div class="tablewrap" style="margin-top:10px"><table><tr><th>Sites fully right, by exam</th>${EXAMS.map((e) => `<th>${e.id} (${e.anchors ? "says each tooth" : "fast"})</th>`).join("")}</tr>${rows.map(([R, per]) => `<tr><td>${esc(R.name.split(" · ")[0])}</td>${per.map((s) => `<td class="mono">${s.both}/${s.n} <span class="note">${pc(s.both, s.n)}</span></td>`).join("")}</tr>`).join("")}</table></div>`;
    };
    const render = () => {
      const ei = +sel.value || 0, ex = EXAMS[ei], R = RELEASES[cur];
      tabs.innerHTML = RELEASES.map((x, i) => `<button class="${i === cur ? "on" : ""}" data-i="${i}">${esc(x.name.split(" · ")[0])}</button>`).join("");
      [...tabs.querySelectorAll("button")].forEach((b) => (b.onclick = () => { cur = +b.dataset.i; custom = null; ta.value = RELEASES[cur].text[+sel.value || 0]; render(); }));
      const got = custom || R.charts[ei], s = score(ex, got);
      document.getElementById("av-said").textContent = ex.words.join(" ");
      document.getElementById("av-out").innerHTML = `<div class="grid3" style="margin:12px 0"><div class="card"><div class="label">Sites fully right</div><div class="stat">${s.both}/${s.n} <small>${pc(s.both, s.n)}</small></div><div class="note">${custom ? "your edited transcript, " : ""}charting ${R.p}</div></div>
        <div class="card"><div class="label">Pockets ≥4 mm charted below 4</div><div class="stat" style="color:${s.missedPocket ? "var(--bad)" : "var(--good)"}">${s.missedPocket}<small> of ${s.pockets}</small></div><div class="note">${s.falsePocket} shallow sites charted as pockets</div></div>
        <div class="card"><div class="label">Depth off by 2 mm or more</div><div class="stat" style="color:${s.off2 ? "var(--bad)" : "var(--good)"}">${s.off2}</div><div class="note">${s.empty} sites not charted</div></div></div>${grid(ex, got)}`;
    };
    sel.onchange = () => { custom = null; ta.value = RELEASES[cur].text[+sel.value || 0]; render(); };
    document.getElementById("av-go").onclick = () => { const ex = EXAMS[+sel.value || 0]; custom = chart(ta.value, ex.arch, PARSERS[RELEASES[cur].p]); render(); };
    ta.value = RELEASES[cur].text[0];
    summary(); render();
  });
})();
