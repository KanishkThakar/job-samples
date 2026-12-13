/* Label reading test set (demo). Seventeen drawn parcel labels grouped by creases, glare, handwriting, double labels
   and ambiguous suburbs. The correct match is computed by resolving what a careful reader can see against a small
   address list; a sort plan turns any match into a run. Two synthetic model releases are scored for wrong runs,
   unreadable labels and time per item. Suburbs, streets, postcodes, location ids and carriers are invented; the
   state postcode ranges follow the real Australian pattern. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const BUDGET_MS = 700;
  const G = (id, num, street, suburb, state, pc) => ({ id, num, street, suburb, state, pc });
  const GAZ = [
    G("LOC90001", 12, "Harrow St", "Quellan Park", "NSW", 2145), G("LOC90002", 7, "Mill Rd", "Oxlorne", "NSW", 2210),
    G("LOC90003", 88, "Dunmore Ave", "Tarrowick", "NSW", 2671), G("LOC90004", 3, "Pine Ct", "Tarrowick", "VIC", 3714),
    G("LOC90005", 14, "Kestrel Rd", "Brindlemoor", "NSW", 2580), G("LOC90006", 21, "Ash Lane", "Brindlemoor", "NSW", 2340),
    G("LOC90007", 5, "Kestrel Rd", "Brindlemoor", "NSW", 2340), G("LOC90008", 40, "Wren St", "Vossbury", "VIC", 3127),
    G("LOC90009", 9, "Banksia Dr", "Meriquin", "QLD", 4078), G("LOC90010", 102, "Ridge Rd", "Dellbrae", "QLD", 4350),
    G("LOC90011", 6, "Gull Pde", "Pindaroo Flats", "NSW", 2481), G("LOC90012", 31, "Lyre Cres", "Vossbury", "VIC", 3127),
    G("LOC90013", 55, "Fern Way", "Oxlorne", "NSW", 2210), G("LOC90014", 18, "Coral St", "Vossbury", "QLD", 4127),
    G("LOC90015", 27, "Heron St", "Brindlemoor", "NSW", 2580),
  ];
  const CARRIERS = { Zippcoil: "C1", Parcelwoq: "C2" };
  // Sort plan: postcode range to run, carrier to its own run, anything unreadable to the manual station.
  const PLAN = [[2000, 2499, "R1"], [2500, 2999, "R2"], [3000, 3999, "R3"], [4000, 4999, "R4"]];
  function runOf(match) {
    if (match === "UNREADABLE") return "MANUAL";
    if (/^CARRIER:/.test(match)) return CARRIERS[match.slice(8)] || "invalid";
    const g = GAZ.find((x) => x.id === match); if (!g) return "invalid";
    const p = PLAN.find(([a, b]) => g.pc >= a && g.pc <= b); return p ? p[2] : "invalid";
  }
  // Resolve what is legible (null = can't be read) to exactly one address, or send it to manual.
  function resolve(t) {
    if (t.carrier) return "CARRIER:" + t.carrier;
    const c = GAZ.filter((g) => ["num", "street", "suburb", "state", "pc"].every((k) => t[k] == null || g[k] === t[k]));
    return c.length === 1 ? c[0].id : "UNREADABLE";
  }
  // Label lines: [c]..[/c] hidden by a crease, [g]..[/g] hidden by glare. `t` is what a careful reader can see.
  const L = (id, group, kind, lines, t, extra) => ({ id, group, kind, lines, t, ...(extra || {}) });
  const T = (num, street, suburb, state, pc) => ({ num, street, suburb, state, pc });
  const LABELS = [
    L("L01", "clean", "print", ["12 Harrow St", "QUELLAN PARK NSW 2145"], T(12, "Harrow St", "Quellan Park", "NSW", 2145)),
    L("L02", "clean", "carrier", ["ZIPPCOIL FREIGHT", "ZPC 9 0000 4471 (synthetic)"], { carrier: "Zippcoil" }),
    L("L03", "crease", "print", ["40 Wren St", "VOSSBURY VIC 31[c]2[/c]7"], T(40, "Wren St", "Vossbury", "VIC", null)),
    L("L04", "crease", "print", ["9 Banksia Dr", "MERI[c]QUIN[/c] QLD 4078"], T(9, "Banksia Dr", null, "QLD", 4078)),
    L("L05", "crease", "print", ["[c]14[/c] Kestrel Rd", "BRINDLEMOOR NSW [c]2580[/c]"], T(null, "Kestrel Rd", "Brindlemoor", "NSW", null), { why: "Kestrel Rd exists in two Brindlemoor postcodes in two runs. Without the number or postcode it must go to manual." }),
    L("L06", "glare", "print", ["7 Mill Rd", "OXLORNE [g]NSW 2210[/g]"], T(7, "Mill Rd", "Oxlorne", null, null), { why: "State and postcode are washed out, but street and suburb give one address." }),
    L("L07", "glare", "print", ["6 Gull Pde", "[g]PINDAROO[/g] FLATS NSW 2481"], T(6, "Gull Pde", null, "NSW", 2481)),
    L("L08", "glare", "print", ["102 Ridge Rd", "DELLBRAE QLD 43[g]50[/g]"], T(102, "Ridge Rd", "Dellbrae", "QLD", null)),
    L("L09", "handwriting", "hand", ["55 Fern Way", "Oxlorne NSW 2210"], T(55, "Fern Way", "Oxlorne", "NSW", 2210)),
    L("L10", "handwriting", "hand", ["31 Lyre Cres", "Vossbury Vic 3127"], T(31, "Lyre Cres", "Vossbury", "VIC", 3127), { why: "The handwritten 3 looks like a 4, and Vossbury QLD 4127 exists, but Lyre Cres and 'Vic' do not fit it." }),
    L("L11", "handwriting", "hand", ["88 Dunmore Ave", "Tarrowick 2671"], T(88, "Dunmore Ave", "Tarrowick", null, 2671)),
    L("L12", "double label", "carrier", ["PARCELWOQ", "PQW 9 5521 0087 (synthetic)"], { carrier: "Parcelwoq" }, { under: ["21 Ash Lane", "BRINDLEMOOR NSW 2340"], why: "A carrier label stuck over an old address label." }),
    L("L13", "double label", "print", ["3 Pine Ct", "TARROWICK VIC 3714"], T(3, "Pine Ct", "Tarrowick", "VIC", 3714), { under: ["12 Harrow St", "QUELLAN PARK NSW 2145"], why: "The new label covers part of an old one; the old address is still legible." }),
    L("L14", "double label", "print", ["TO: 6 Gull Pde", "PINDAROO FLATS NSW 2481"], T(6, "Gull Pde", "Pindaroo Flats", "NSW", 2481), { under: ["FROM: 7 Mill Rd", "OXLORNE NSW 2210"], side: true, why: "The sender label is printed in the same font." }),
    L("L15", "ambiguous suburb", "print", ["3 Pine Ct", "TARROWICK VIC"], T(3, "Pine Ct", "Tarrowick", "VIC", null), { why: "Tarrowick exists in NSW and VIC." }),
    L("L16", "ambiguous suburb", "print", ["14 Kestrel Rd", "BRINDLEMOOR NSW"], T(14, "Kestrel Rd", "Brindlemoor", "NSW", null), { why: "Brindlemoor has two postcodes in two runs; only one has a 14 Kestrel Rd." }),
    L("L17", "ambiguous suburb", "print", ["27 Heron St", "BRINDLEMOOR"], T(27, "Heron St", "Brindlemoor", null, null)),
  ];
  const GOLD = Object.fromEntries(LABELS.map((l) => [l.id, resolve(l.t)]));
  const GROUPS = [...new Set(LABELS.map((l) => l.group))];
  // Two synthetic releases: their misreads, and time per item drawn from a seeded generator.
  const PEN = { clean: 0, crease: 150, glare: 120, handwriting: 480, "double label": 250, "ambiguous suburb": 200 };
  function release(seed, base, scale, wrong) {
    const r = rng(seed);
    return Object.fromEntries(LABELS.map((l) => [l.id, { match: wrong[l.id] || GOLD[l.id], ms: Math.round(base + PEN[l.group] * scale + (r() - 0.5) * 160) }]));
  }
  const RELEASES = {
    "Reader v1 (synthetic)": release(11, 420, 1, { L05: "LOC90007", L06: "UNREADABLE", L10: "LOC90014", L13: "LOC90001", L14: "LOC90002", L15: "LOC90003" }),
    "Reader v2 (synthetic)": release(23, 300, 0.75, { L10: "LOC90014", L14: "LOC90002", L16: "LOC90006" }),
  };
  function score(rel) {
    const rows = LABELS.map((l) => { const o = rel[l.id] || {}; const m = String(o.match || "missing"), gr = runOf(GOLD[l.id]), rr = runOf(m);
      const kind = rr === gr ? (m === GOLD[l.id] ? "right" : "rightRunWrongAddress") : rr === "MANUAL" ? "manual" : "wrongRun";
      return { l, m, gr, rr, kind, ms: +o.ms || 0 }; });
    const ms = rows.map((r) => r.ms).sort((a, b) => a - b);
    const q = (p) => ms[Math.min(ms.length - 1, Math.ceil(p * ms.length) - 1)];
    const per = GROUPS.map((g) => { const xs = rows.filter((r) => r.l.group === g); return { g, n: xs.length, right: xs.filter((r) => r.kind === "right" || r.kind === "rightRunWrongAddress").length, wrong: xs.filter((r) => r.kind === "wrongRun").length, manual: xs.filter((r) => r.kind === "manual").length, ms: xs.reduce((a, r) => a + r.ms, 0) / xs.length }; });
    return { rows, per, rightRun: rows.filter((r) => r.rr === r.gr).length, wrongRun: rows.filter((r) => r.kind === "wrongRun"), manual: rows.filter((r) => r.kind === "manual"),
      addr: rows.filter((r) => r.kind === "rightRunWrongAddress"), mean: ms.reduce((a, b) => a + b, 0) / ms.length, p95: q(0.95), over: ms.filter((x) => x > BUDGET_MS).length };
  }
  const fx = (s) => esc(s).replace(/\[c\](.*?)\[\/c\]/g, '<span class="nx-cr">$1</span>').replace(/\[g\](.*?)\[\/g\]/g, '<span class="nx-gl">$1</span>');
  const card = (lines, kind) => `<div class="nx-lab ${kind}">${kind === "carrier" ? '<div class="nx-bc"></div>' : ""}${lines.map((x) => `<div>${fx(x)}</div>`).join("")}</div>`;
  const labelHtml = (l) => `<div class="nx-wrap${l.group === "crease" ? " nx-crease" : ""}">${l.under ? `<div class="nx-under${l.side ? " side" : ""}">${card(l.under, "print")}</div>` : ""}<div class="nx-top${l.under && !l.side ? " over" : ""}">${card(l.lines, l.kind)}</div></div>`;
  const pill = (k) => ({ right: '<span class="pill good">right</span>', rightRunWrongAddress: '<span class="pill warn">right run, wrong address</span>', manual: '<span class="pill warn">sent to manual</span>', wrongRun: '<span class="pill bad">wrong run</span>' }[k]);
  function render(s) {
    const c = (v, bad) => `color:${v ? (bad ? "var(--bad)" : "var(--warn)") : "var(--good)"}`;
    return `<div class="grid3" style="margin-top:14px">
      <div class="card"><div class="label">Wrong runs (mis-sorts)</div><div class="stat" style="${c(s.wrongRun.length, 1)}">${s.wrongRun.length}</div><div class="note">${s.rightRun}/${LABELS.length} to the right run · ${s.addr.length} right run but wrong address</div></div>
      <div class="card"><div class="label">Sent to manual without need</div><div class="stat" style="${c(s.manual.length)}">${s.manual.length}</div><div class="note">Labels that a careful reader can resolve.</div></div>
      <div class="card"><div class="label">Time per item</div><div class="stat">${Math.round(s.mean)} <small>ms mean · p95 ${s.p95} ms</small></div><div class="note">${s.over} of ${LABELS.length} over ${BUDGET_MS} ms</div></div></div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Group</th><th>Right run</th><th>Wrong run</th><th>Manual</th><th>Mean ms</th><th style="width:30%"></th></tr>${s.per.map((p) => `<tr><td>${esc(p.g)}</td><td class="mono">${p.right}/${p.n}</td><td class="mono">${p.wrong}</td><td class="mono">${p.manual}</td><td class="mono">${Math.round(p.ms)}</td><td><div class="bar" style="display:flex"><span style="width:${(100 * p.right) / p.n}%;background:var(--good)"></span><span style="width:${(100 * p.manual) / p.n}%;background:var(--warn)"></span><span style="width:${(100 * p.wrong) / p.n}%;background:var(--bad)"></span></div></td></tr>`).join("")}</table></div>
      <div class="nx-grid" style="margin-top:14px">${s.rows.map((r) => `<div class="case${r.kind === "wrongRun" ? " fail" : ""}"><div class="meta">${r.l.id} · ${esc(r.l.group)} · ${r.ms} ms${r.ms > BUDGET_MS ? ' <span class="pill warn">slow</span>' : ""}</div>${labelHtml(r.l)}
        <div class="small" style="margin-top:6px">${pill(r.kind)} release <span class="mono">${esc(r.m)}</span> → ${esc(r.rr)}${r.kind === "right" ? "" : ` · correct <span class="mono">${GOLD[r.l.id]}</span> → ${r.gr}`}</div>${r.kind !== "right" && r.l.why ? `<div class="note small">${esc(r.l.why)}</div>` : ""}</div>`).join("")}</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("nx-ref").innerHTML = `<div class="grid2"><div class="tablewrap"><table><tr><th>Location id</th><th>Address (invented)</th></tr>${GAZ.map((g) => `<tr><td class="mono">${g.id}</td><td class="small">${g.num} ${esc(g.street)}, ${esc(g.suburb)} ${g.state} ${g.pc}</td></tr>`).join("")}</table></div>
      <div class="tablewrap"><table><tr><th>Run</th><th>Takes</th></tr>${PLAN.map(([a, b, r]) => `<tr><td class="mono">${r}</td><td class="small">postcodes ${a} to ${b}</td></tr>`).join("")}${Object.entries(CARRIERS).map(([k, v]) => `<tr><td class="mono">${v}</td><td class="small">carrier ${k} (invented)</td></tr>`).join("")}<tr><td class="mono">MANUAL</td><td class="small">match "UNREADABLE": no single address fits what is legible</td></tr></table></div></div>`;
    const tabs = document.getElementById("nx-tabs"), ta = document.getElementById("nx-ta"), out = document.getElementById("nx-out");
    const names = Object.keys(RELEASES); let cur = names[0];
    const run = () => { let rel; try { rel = JSON.parse(ta.value); if (!rel || typeof rel !== "object") throw new Error("expected a JSON object keyed by label id"); } catch (e) { out.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; } out.innerHTML = render(score(rel)); };
    const pick = (n) => { cur = n; tabs.innerHTML = names.map((x) => `<button class="${x === cur ? "on" : ""}" data-n="${esc(x)}">${esc(x)}</button>`).join(""); ta.value = JSON.stringify(RELEASES[n], null, 1); run(); };
    tabs.onclick = (e) => { const b = e.target.closest && e.target.closest("button"); if (b) pick(b.dataset.n); };
    document.getElementById("nx-go").onclick = run;
    pick(cur);
  });
})();
