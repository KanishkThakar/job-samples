/* Wafer-level coupling test set (demo). Three synthetic wafers of fiber-to-chip coupling test structures: per-die
   insertion loss at two input polarization states, return loss, the probe's offset from the alignment peak, a
   reference log and cryogenic spot checks, with problems planted on purpose. Each analysis and sorting version is
   run on the raw readings and scored against the gold coupling figure and call of every die.
   Lot, wafers, structures, limits and numbers are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const med = (a) => { const s = a.slice().sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : NaN; };
  const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  const r3 = (x) => Math.round(x * 1000) / 1000;
  const sgn = (x) => (x < 0 ? "−" : "+") + Math.abs(x).toFixed(2);

  // Pass rules and check limits. Simplified placeholders for this demo, not taken from any standard or datasheet.
  const SPEC = { maxLoss: 1.0, maxPdl: 0.4 };
  const DIP = 0.1, ALIGN_FLAG = 0.5, CRYO_FLAG = 0.3, GOLD_MAX_ALIGN = 2.0;

  // Coupling between two Gaussian modes with radii w1, w2 (1/e² intensity), laterally offset by d, same plane, no tilt:
  // eta = (2 w1 w2 / (w1² + w2²))² · exp(−2 d² / (w1² + w2²)). WF is an assumed single-mode fiber mode radius;
  // WC is the design output spot radius of the invented micro-optic. Both in µm.
  const WF = 5.2, WC = 4.6, DB = 10 / Math.LN10;
  const eta = (w1, w2, d) => Math.pow((2 * w1 * w2) / (w1 * w1 + w2 * w2), 2) * Math.exp((-2 * d * d) / (w1 * w1 + w2 * w2));
  const lossOf = (w1, w2, d) => -DB * Math.log(eta(w1, w2, d));
  const offsetLoss = (w1, w2, d) => lossOf(w1, w2, d) - lossOf(w1, w2, 0);
  // Brute-force check of the closed form: overlap integral of the two fields on a 2D grid (step h, half-width L).
  function numericEta(w1, w2, d, h, L) {
    const n = Math.round(L / h); let s12 = 0, s11 = 0, s22 = 0;
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
      const x = i * h, y = j * h, e1 = Math.exp(-(x * x + y * y) / (w1 * w1)), e2 = Math.exp(-((x - d) * (x - d) + y * y) / (w2 * w2));
      s12 += e1 * e2; s11 += e1 * e1; s22 += e2 * e2;
    }
    return (s12 * s12) / (s11 * s22);
  }

  const LOT = "9Q-0417";
  const WAFERS = [
    { id: "W1", drift: 0, use: "room temperature", cryo: false },
    { id: "W2", drift: 0.31, use: "room temperature", cryo: false },
    { id: "W3", drift: -0.18, use: "4 K", cryo: true },
  ];
  // 52 dies per wafer, listed in measurement order (serpentine, row by row).
  const CELLS = [];
  for (let r = 0; r < 8; r++) { const row = []; for (let c = 0; c < 8; c++) if (Math.hypot(c - 3.5, r - 3.5) <= 3.9) row.push(c); (r % 2 ? row.reverse() : row).forEach((c) => CELLS.push({ r, c })); }
  const CHECKS = [0, 8, 16, 24, 32, 40, 48, CELLS.length]; // reference check taken before these die indexes
  const CONN = { wafer: "W1", from: 24, to: 32 };          // connector contaminated after the check before die 24
  // Planted problems. pdl: true PDL (dB); br: dB a back-reflection adds to the power reading; align: probe offset (µm);
  // cryo: shift at 4 K (dB); defect: real extra loss (dB); boost: unusual but real loss offset of a good die (dB).
  const PLANT = {
    "W1-R6C2": { pdl: 0.9 }, "W2-R2C5": { pdl: 1.1 }, "W2-R7C3": { pdl: 0.7 }, "W3-R1C4": { pdl: 0.8 },
    "W1-R1C2": { br: 0.35 }, "W1-R6C5": { br: 0.5, defect: 0.62 }, "W2-R4C6": { br: 0.4 }, "W3-R3C6": { br: 0.3 },
    "W1-R2C3": { align: 1.4 }, "W1-R7C4": { align: 1.7 }, "W2-R3C2": { align: 1.3 }, "W2-R6C4": { align: 1.6 }, "W3-R4C1": { align: 1.5 }, "W2-R1C5": { align: 2.8 },
    "W3-R2C2": { cryo: 0.75 }, "W3-R4C5": { cryo: 0.62 }, "W3-R6C3": { cryo: 0.8 },
    "W1-R0C3": { defect: 0.9 }, "W1-R2C6": { defect: 0.8 }, "W2-R5C1": { defect: 1.1 }, "W2-R0C4": { defect: 0.7 }, "W3-R2C4": { defect: 0.7 }, "W3-R5C4": { defect: 0.5 },
    "W1-R3C7": { boost: 0.36 }, "W2-R4C3": { boost: -0.22 }, "W3-R1C2": { boost: 0.25 },
  };
  const SPOT = new Set(["W3-R2C2", "W3-R4C5", "W3-R6C3", "W3-R0C3", "W3-R1C1", "W3-R2C6", "W3-R3C3", "W3-R5C2", "W3-R6C5", "W3-R7C4"]);

  function gen() {
    const dies = [], refLog = {};
    WAFERS.forEach((W, wi) => {
      const R = rng(4170 + wi * 101);
      CELLS.forEach((cell, idx) => {
        const u = Array.from({ length: 13 }, () => R()); // every die draws the same randoms, planted or not
        const g = (k) => Math.sqrt(-2 * Math.log(u[k] + 1e-12)) * Math.cos(2 * Math.PI * u[k + 1]);
        const label = `${W.id}-R${cell.r}C${cell.c}`, P = PLANT[label] || {};
        const rn = Math.hypot(cell.c - 3.5, cell.r - 3.5) / 3.9;
        const wc = WC - 0.45 * rn * rn + 0.06 * g(0);                 // output spot shrinks toward the edge (invented trend)
        const base = 0.36 + 0.04 * g(2) + (P.boost || 0) + (P.defect || 0) + lossOf(WF, wc, 0);
        const pdl = P.pdl || 0.05 + 0.06 * u[4], worseA = u[5] < 0.5;
        const shift = W.cryo ? P.cryo || 0.1 + 0.02 * g(6) : 0;
        const off = P.align || 0.25 * u[8];
        const conn = W.id === CONN.wafer && idx >= CONN.from && idx < CONN.to ? 0.6 + 0.3 * u[9] : 0;
        const br = P.br || 0, rl = br ? 24 + 5 * u[10] : 44 + 10 * u[10];
        const extra = W.drift + conn + offsetLoss(WF, wc, off) - br;
        const tA = base + (worseA ? pdl : 0), tB = base + (worseA ? 0 : pdl);
        const nz = 0.01 * (u[11] - 0.5);
        const figRT = base + pdl, gfig = figRT + shift;
        const art = [P.pdl && "pdl", br && "br", P.align && "align", conn && "conn", P.cryo && "cryo"].filter(Boolean);
        const good = gfig <= SPEC.maxLoss && pdl <= SPEC.maxPdl;
        const gcall = br || conn || off > GOLD_MAX_ALIGN ? "re-measure" : good ? "pass" : "fail";
        const cat = art.length ? art[0] : P.boost ? "unusual" : P.defect ? "defect" : "plain";
        dies.push({
          w: W.id, label, r: cell.r, c: cell.c, idx, mA: r3(tA + extra + nz), mB: r3(tB + extra - nz), rl: +rl.toFixed(1), off: +off.toFixed(2),
          cryo: SPOT.has(label) ? r3(figRT + shift + 0.01 * (u[12] - 0.5)) : null,
          gfig: r3(gfig), gpdl: r3(pdl), good, gcall, art, cat, wc: +wc.toFixed(2), conn: r3(conn), br,
        });
      });
      const L = rng(9000 + wi);
      refLog[W.id] = CHECKS.map((k) => ({ idx: k, v: r3(W.drift + (W.id === CONN.wafer && k === CONN.to ? 0.74 : 0) + 0.008 * (L() - 0.5)) }));
    });
    // Good dies that touch the dirty-connector run (eight-neighbour) but were not measured inside it.
    const inRun = dies.filter((d) => d.art.includes("conn"));
    dies.forEach((d) => { d.beside = d.cat === "plain" && d.good && inRun.some((x) => x.w === d.w && Math.abs(x.r - d.r) <= 1 && Math.abs(x.c - d.c) <= 1); });
    return { dies, refLog };
  }

  const VERSIONS = {
    v1: { name: "v1 raw sort", note: "Average of the two polarization readings against the loss limit. No corrections, no checks.",
      ref: false, worst: false, pdl: false, rl: 0, conn: false, align: false, maxAlign: 2, cryo: "none", outlier: false, nbr: 0 },
    v2: { name: "v2 corrected + screens", note: "Subtracts the reference offset, uses the worse polarization state and the PDL limit, then scraps statistical outliers and dies with 4 or more failing neighbours.",
      ref: true, worst: true, pdl: true, rl: 0, conn: false, align: false, maxAlign: 2, cryo: "none", outlier: true, nbr: 4 },
    v3: { name: "v3 full checks", note: "v2's corrections without the screens, plus return-loss, reference-log, probe-offset and cryogenic checks. The 4 K shift for unchecked dies is the mean of the spot checks.",
      ref: true, worst: true, pdl: true, rl: 35, conn: true, align: true, maxAlign: 2, cryo: "mean", outlier: false, nbr: 0 },
  };
  const FLAG = { pdl: "single-polarization fault", br: "back-reflection", align: "probe offset", conn: "dirty connector run", cryo: "cryogenic shift", outlier: "outlier screen", nbr: "bad neighbourhood" };

  function analyse(D, o) {
    const out = { offsets: {}, dies: {} }, why = {};
    WAFERS.forEach((W) => {
      const log = D.refLog[W.id], off = o.ref ? med(log.map((x) => x.v)) : 0;
      out.offsets[W.id] = r3(off);
      const dip = new Set();
      if (o.conn) log.forEach((x, i) => { if (i && x.v - off > DIP) for (let k = log[i - 1].idx; k < x.idx; k++) dip.add(k); });
      const rec = D.dies.filter((d) => d.w === W.id).map((d) => {
        const a = d.mA - off, b = d.mB - off, notes = [], flags = [];
        let fig = o.worst ? Math.max(a, b) : (a + b) / 2, re = false;
        notes.push(o.ref ? `reference offset ${sgn(off)} dB removed; ${o.worst ? "worse" : "average"} state ${fig.toFixed(2)} dB` : `${o.worst ? "worse" : "average"} of the raw readings ${fig.toFixed(2)} dB`);
        if (o.align && d.off > ALIGN_FLAG) {
          flags.push("align");
          if (d.off > o.maxAlign) { re = true; notes.push(`probe ${d.off.toFixed(2)} µm off the peak, beyond the ${o.maxAlign} µm the model may correct: re-measure`); }
          else { const c = offsetLoss(WF, WC, d.off); fig -= c; notes.push(`probe ${d.off.toFixed(2)} µm off the peak: Gaussian model removes ${c.toFixed(2)} dB`); }
        } else if (o.align) fig -= offsetLoss(WF, WC, d.off);
        if (o.pdl && Math.abs(a - b) > SPEC.maxPdl) { flags.push("pdl"); notes.push(`PDL ${Math.abs(a - b).toFixed(2)} dB over the ${SPEC.maxPdl} dB limit`); }
        if (o.rl && d.rl < o.rl) { flags.push("br"); re = true; notes.push(`return loss ${d.rl} dB under ${o.rl} dB: the power reading is not trusted`); }
        if (dip.has(d.idx)) { flags.push("conn"); re = true; notes.push("measured between two reference checks, the second of which dropped: re-measure"); }
        return { d, a, b, fig, flags, notes, re };
      });
      if (W.cryo && o.cryo !== "none") {
        const shifts = rec.filter((x) => x.d.cryo != null).map((x) => x.d.cryo - x.fig);
        const est = o.cryo === "mean" ? mean(shifts) : med(shifts);
        rec.forEach((x) => {
          if (x.d.cryo != null) {
            const s = x.d.cryo - x.fig;
            if (s > CRYO_FLAG) { x.flags.push("cryo"); x.notes.push(`4 K reading ${x.d.cryo.toFixed(2)} dB is ${s.toFixed(2)} dB above room temperature`); } else x.notes.push(`4 K reading ${x.d.cryo.toFixed(2)} dB used`);
            x.fig = x.d.cryo;
          } else { x.fig += est; x.notes.push(`no 4 K reading: added the ${o.cryo} spot-check shift ${sgn(est)} dB`); }
        });
      }
      rec.forEach((x) => { x.call = x.re ? "re-measure" : x.flags.includes("pdl") || x.fig > SPEC.maxLoss ? "fail" : "pass"; });
      if (o.outlier) {
        const fs = rec.filter((x) => !x.re).map((x) => x.fig), m = med(fs), s = 1.4826 * med(fs.map((f) => Math.abs(f - m)));
        rec.forEach((x) => { const z = (x.fig - m) / s; if (!x.re && x.call === "pass" && Math.abs(z) > 3) { x.call = "fail"; x.flags.push("outlier"); x.notes.push(`robust z-score ${z.toFixed(1)} on this wafer: scrapped as an outlier`); } });
      }
      if (o.nbr) {
        const failed = new Set(rec.filter((x) => x.call === "fail").map((x) => x.d.r * 8 + x.d.c));
        rec.forEach((x) => {
          let n = 0; for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if ((dr || dc) && failed.has((x.d.r + dr) * 8 + x.d.c + dc) && x.d.c + dc >= 0 && x.d.c + dc < 8) n++;
          if (x.call === "pass" && n >= o.nbr) { x.call = "fail"; x.flags.push("nbr"); x.notes.push(`${n} neighbouring dies failed: scrapped by the neighbourhood rule`); }
        });
      }
      rec.forEach((x) => { out.dies[x.d.label] = { loss: r3(x.fig), call: x.call, flags: x.flags }; why[x.d.label] = x.notes; });
    });
    return { out, why };
  }

  const CATS = [
    { key: "pdl", label: "Single-polarization fault", has: (d) => d.art.includes("pdl"), ok: (d, v) => v.flags.includes("pdl") && v.call === "fail" },
    { key: "br", label: "Back-reflection inflating the reading", has: (d) => d.art.includes("br"), ok: (d, v) => v.flags.includes("br") && v.call === "re-measure" },
    { key: "align", label: "Probe off the alignment peak", has: (d) => d.art.includes("align"), ok: (d, v) => v.flags.includes("align") && v.call === d.gcall },
    { key: "conn", label: "Measured with a dirty connector", has: (d) => d.art.includes("conn"), ok: (d, v) => v.flags.includes("conn") && v.call === "re-measure" },
    { key: "cryo", label: "Fine at room temperature, not at 4 K", has: (d) => d.art.includes("cryo"), ok: (d, v) => v.flags.includes("cryo") && v.call === "fail" },
    { key: "unusual", label: "Unusual die that is in fact good", has: (d) => d.cat === "unusual", ok: (d, v) => v.call === "pass" },
    { key: "beside", label: "Good die beside the dirty-connector run", has: (d) => d.beside, ok: (d, v) => v.call === "pass" },
    { key: "defect", label: "Real defect (should fail)", has: (d) => d.cat === "defect", ok: (d, v) => v.call === "fail" },
    { key: "plain", label: "Every other die", has: (d) => d.cat === "plain" && !d.beside, ok: (d, v) => v.call === d.gcall },
  ];

  function score(D, out) {
    const S = { n: D.dies.length, graded: 0, goodN: 0, scrapped: 0, weakN: 0, weak: 0, remeas: 0, caught: 0, arts: 0, errs: [], cats: {}, drift: {} };
    CATS.forEach((k) => (S.cats[k.key] = { n: 0, ok: 0 }));
    D.dies.forEach((d) => {
      const raw = (out.dies || {})[d.label] || {}, v = { call: raw.call, loss: raw.loss, flags: Array.isArray(raw.flags) ? raw.flags : [] };
      if (v.call === d.gcall) S.graded++;
      if (d.good) { S.goodN++; if (v.call === "fail") S.scrapped++; } else { S.weakN++; if (v.call === "pass") S.weak++; }
      if (v.call === "re-measure") S.remeas++;
      if (d.gcall !== "re-measure" && typeof v.loss === "number" && isFinite(v.loss)) S.errs.push(Math.abs(v.loss - d.gfig));
      d.art.forEach((a) => { S.arts++; if (v.flags.includes(a)) S.caught++; });
      CATS.forEach((k) => { if (k.has(d)) { S.cats[k.key].n++; if (k.ok(d, v)) S.cats[k.key].ok++; } });
    });
    WAFERS.forEach((W) => { if (!W.drift) return; S.arts++; const o = Number((out.offsets || {})[W.id]); const ok = Math.abs(o - W.drift) <= 0.05; S.drift[W.id] = ok; if (ok) S.caught++; });
    S.medErr = S.errs.length ? med(S.errs) : NaN;
    return S;
  }

  // ---------- rendering ----------
  const D = gen();
  const COL = { pass: "#cfe9d9", fail: "#f3c4bf", "re-measure": "#f7dfa6", none: "#e6e4de" };
  const CODE = { pdl: "P", br: "B", align: "A", conn: "C", cryo: "K", unusual: "U", defect: "D" };
  const st = { tab: "v1", pasted: null, sel: "W1-R2C3", marks: true, mine: Object.assign({}, VERSIONS.v3, { name: "your settings", cryo: "median" }) };
  const $ = (id) => document.getElementById(id);

  function current() {
    if (st.tab === "pasted") return { out: st.pasted, why: {}, name: "pasted calls", note: "Calls pasted below, scored with the same script." };
    const o = st.tab === "mine" ? st.mine : VERSIONS[st.tab];
    return Object.assign(analyse(D, o), { name: o.name, note: st.tab === "mine" ? "v3's checks with the switches below. Change one and every number on this page is recomputed." : o.note });
  }

  function waferSvg(W, out) {
    const s = 24, pad = 8, size = 8 * s + pad * 2;
    let h = `<svg viewBox="0 0 ${size} ${size + 16}" width="100%" style="max-width:250px" role="img" aria-label="Wafer map ${W.id}"><circle cx="${size / 2}" cy="${size / 2}" r="${4.25 * s}" fill="#f4f3ee" stroke="#c9c6bc"/>`;
    D.dies.filter((d) => d.w === W.id).forEach((d) => {
      const v = (out.dies || {})[d.label] || {}, x = pad + d.c * s, y = pad + d.r * s, wrong = v.call !== d.gcall, sel = d.label === st.sel;
      h += `<rect data-l="${d.label}" x="${x + 1}" y="${y + 1}" width="${s - 2}" height="${s - 2}" rx="3" fill="${COL[v.call] || COL.none}" stroke="${sel ? "#2f5bea" : wrong ? "#17181c" : "#ffffff"}" stroke-width="${sel ? 3 : wrong ? 2.2 : 1}" style="cursor:pointer"><title>${d.label}: ${v.call || "no call"} (gold ${d.gcall})</title></rect>`;
      const code = CODE[d.art[0]] || CODE[d.cat];
      if (st.marks && code) h += `<text x="${x + s / 2}" y="${y + s / 2 + 4}" text-anchor="middle" font-size="11" font-weight="700" fill="#17181c" pointer-events="none">${code}</text>`;
    });
    return h + `<text x="${size / 2}" y="${size + 12}" text-anchor="middle" font-size="12" fill="#5d6170">${W.id} · ${W.use}</text></svg>`;
  }

  function stat(label, val, sub) { return `<div class="card"><div class="label">${label}</div><div class="stat">${val}${sub ? ` <small>${sub}</small>` : ""}</div></div>`; }

  function render() {
    $("icp-tabs").innerHTML = ["v1", "v2", "v3", "mine"].concat(st.pasted ? ["pasted"] : []).map((k) => `<button data-t="${k}" class="${st.tab === k ? "on" : ""}">${k === "mine" ? "Your settings" : k === "pasted" ? "Pasted calls" : VERSIONS[k].name}</button>`).join("");
    $("icp-knobs").style.display = st.tab === "mine" ? "" : "none";
    const C = current(), S = score(D, C.out);
    $("icp-note").textContent = C.note;
    $("icp-stats").innerHTML = stat("Dies graded correctly", S.graded, `of ${S.n}`) + stat("Artefacts caught", S.caught, `of ${S.arts}`) +
      stat("Good dies scrapped", S.scrapped, `of ${S.goodN}`) + stat("Weak dies passed", S.weak, `of ${S.weakN}`) +
      stat("Re-measures asked", S.remeas, "dies") + stat("Median figure error", isFinite(S.medErr) ? S.medErr.toFixed(3) : "n/a", "dB vs gold");
    $("icp-maps").innerHTML = WAFERS.map((W) => `<div>${waferSvg(W, C.out)}</div>`).join("");
    const names = ["v1", "v2", "v3", "mine"].concat(st.pasted ? ["pasted"] : []);
    const all = names.map((k) => (k === st.tab ? S : score(D, k === "pasted" ? st.pasted : analyse(D, k === "mine" ? st.mine : VERSIONS[k]).out)));
    const head = names.map((k) => `<th>${k === "mine" ? "yours" : k}</th>`).join("");
    const cell = (c) => `<td><span class="pill ${c.ok === c.n ? "good" : c.ok ? "warn" : "bad"}">${c.ok}/${c.n}</span></td>`;
    $("icp-cats").innerHTML = `<table><tr><th>Planted problem</th><th>Right call</th>${head}</tr>` +
      `<tr><td>Reference drift after a re-cleave (W2 ${sgn(WAFERS[1].drift)} dB, W3 ${sgn(WAFERS[2].drift)} dB)</td><td class="small">offset within 0.05 dB</td>${all.map((s) => cell({ n: 2, ok: (s.drift.W2 ? 1 : 0) + (s.drift.W3 ? 1 : 0) })).join("")}</tr>` +
      CATS.map((k) => `<tr><td>${k.label}</td><td class="small">${{ pdl: "flag, fail", br: "flag, re-measure", align: "flag, correct or re-measure", conn: "flag, re-measure", cryo: "flag, fail", unusual: "pass", beside: "pass", defect: "fail", plain: "gold call" }[k.key]}</td>${all.map((s) => cell(s.cats[k.key])).join("")}</tr>`).join("") + "</table>";
    renderDie(C);
  }

  function renderDie(C) {
    const d = D.dies.find((x) => x.label === st.sel), v = (C.out.dies || {})[d.label] || {}, why = C.why[d.label] || [];
    const pill = (c) => `<span class="pill ${c === "pass" ? "good" : c === "fail" ? "bad" : c ? "warn" : "info"}">${c || "no call"}</span>`;
    const plant = d.art.length ? d.art.map((a) => FLAG[a]).join(", ") : d.cat === "unusual" ? "unusual but good" : d.cat === "defect" ? "real defect" : d.beside ? "good die beside the dirty-connector run" : "none";
    $("icp-die").innerHTML = `<div class="label">Die ${d.label} · measured ${d.idx + 1} of ${CELLS.length} on ${d.w}</div>
      <table class="small"><tr><td>State A / state B</td><td class="mono">${d.mA.toFixed(3)} / ${d.mB.toFixed(3)} dB</td></tr>
      <tr><td>Return loss</td><td class="mono">${d.rl} dB</td></tr><tr><td>Probe offset from peak</td><td class="mono">${d.off.toFixed(2)} µm</td></tr>
      <tr><td>4 K spot check</td><td class="mono">${d.cryo == null ? "none" : d.cryo.toFixed(3) + " dB"}</td></tr>
      <tr><td><b>${esc(C.name)}</b></td><td>${pill(v.call)} <span class="mono">${typeof v.loss === "number" ? v.loss.toFixed(3) + " dB" : ""}</span> ${(v.flags || []).map((f) => `<span class="pill info">${esc(FLAG[f] || f)}</span>`).join(" ")}</td></tr>
      <tr><td><b>Gold</b></td><td>${pill(d.gcall)} <span class="mono">${d.gfig.toFixed(3)} dB</span>, PDL ${d.gpdl.toFixed(2)} dB, at ${WAFERS.find((W) => W.id === d.w).use}</td></tr>
      <tr><td>Planted</td><td>${esc(plant)}</td></tr></table>
      ${why.length ? `<ul class="small" style="margin:8px 0 0;padding-left:18px">${why.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>` : ""}`;
  }

  function renderStatic() {
    $("icp-ref").innerHTML = `<table class="small"><tr><th>Before die</th>${CHECKS.map((k) => `<th>${k === CELLS.length ? "end" : k + 1}</th>`).join("")}</tr>${WAFERS.map((W) => {
      const m = med(D.refLog[W.id].map((x) => x.v));
      return `<tr><td><b>${W.id}</b></td>${D.refLog[W.id].map((x) => `<td class="mono">${x.v - m > DIP ? `<span class="pill warn">${sgn(x.v)}</span>` : sgn(x.v)}</td>`).join("")}</tr>`;
    }).join("")}</table><p class="small note">Reference power change since the lot reference was stored (dB, positive reads as extra loss). The reference fiber was re-cleaved before W2 and again before W3.</p>`;
    // Offset loss curve and the closed form checked against the brute-force overlap integral.
    const ds = [0, 0.5, 1, 1.5, 2, 2.5, 3], wcs = [WC, 4.15];
    let worst = 0; wcs.forEach((w) => ds.forEach((d) => { worst = Math.max(worst, Math.abs(lossOf(WF, w, d) + DB * Math.log(numericEta(WF, w, d, 0.1, 22)))); }));
    const W = 300, H = 170, x = (d) => 36 + (d / 3) * (W - 50), y = (l) => H - 24 - (l / 1.5) * (H - 40);
    let svg = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Extra coupling loss against probe offset"><line x1="36" y1="${H - 24}" x2="${W - 14}" y2="${H - 24}" stroke="#c9c6bc"/><line x1="36" y1="16" x2="36" y2="${H - 24}" stroke="#c9c6bc"/>`;
    [0, 0.5, 1, 1.5].forEach((l) => (svg += `<text x="30" y="${y(l) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${l}${l === 1.5 ? " dB" : ""}</text>`));
    [0, 1, 2, 3].forEach((d) => (svg += `<text x="${x(d)}" y="${H - 8}" font-size="10" text-anchor="middle" fill="#5d6170">${d} µm</text>`));
    [["#2f5bea", WC], ["#8a5a00", 4.15]].forEach(([col, w]) => { let p = ""; for (let i = 0; i <= 60; i++) { const d = (i / 60) * 3; p += `${i ? "L" : "M"}${x(d).toFixed(1)},${y(offsetLoss(WF, w, d)).toFixed(1)}`; } svg += `<path d="${p}" fill="none" stroke="${col}" stroke-width="2"/>`; });
    D.dies.filter((d) => d.art.includes("align")).forEach((d) => (svg += `<circle cx="${x(d.off)}" cy="${y(offsetLoss(WF, WC, d.off))}" r="4" fill="#b3261e"><title>${d.label}: ${d.off} µm</title></circle>`));
    $("icp-model").innerHTML = svg + `</svg><p class="small note"><span style="color:#2f5bea">■</span> design spot ${WC} µm, <span style="color:#8a5a00">■</span> edge-die spot 4.15 µm, fiber mode radius ${WF} µm (assumed). Red dots: logged offsets of the planted dies. Closed form against a brute-force overlap integral on a 0.1 µm grid: largest difference ${worst.toExponential(1)} dB over 0 to 3 µm. Mode mismatch alone at the design spot: ${lossOf(WF, WC, 0).toFixed(3)} dB.</p>`;
    const v1 = analyse(D, VERSIONS.v1).out;
    $("icp-ta").value = `{"offsets": ${JSON.stringify(v1.offsets)},\n "dies": {\n` + D.dies.map((d) => `  "${d.label}": ${JSON.stringify(v1.dies[d.label])}`).join(",\n") + "\n }\n}";
  }

  function readKnobs() {
    const m = st.mine;
    m.ref = $("icp-k-ref").checked; m.worst = $("icp-k-worst").checked; m.pdl = $("icp-k-pdl").checked;
    m.rl = $("icp-k-rlon").checked ? +$("icp-k-rl").value : 0; m.conn = $("icp-k-conn").checked; m.align = $("icp-k-align").checked;
    m.maxAlign = +$("icp-k-max").value; m.cryo = $("icp-k-cryo").value; m.outlier = $("icp-k-out").checked; m.nbr = +$("icp-k-nbr").value;
    $("icp-k-rl-v").textContent = $("icp-k-rl").value; $("icp-k-max-v").textContent = (+$("icp-k-max").value).toFixed(1);
    render();
  }

  window.addEventListener("DOMContentLoaded", () => {
    const m = st.mine;
    $("icp-knobs").innerHTML = `<div class="row small" style="gap:16px">
      <label><input type="checkbox" id="icp-k-ref"${m.ref ? " checked" : ""}> remove reference offset</label>
      <label><input type="checkbox" id="icp-k-worst"${m.worst ? " checked" : ""}> use the worse polarization state</label>
      <label><input type="checkbox" id="icp-k-pdl"${m.pdl ? " checked" : ""}> PDL limit</label>
      <label><input type="checkbox" id="icp-k-conn"${m.conn ? " checked" : ""}> re-measure between a dropped reference check</label>
      <label><input type="checkbox" id="icp-k-out"${m.outlier ? " checked" : ""}> outlier screen (|z| &gt; 3)</label></div>
      <div class="row small" style="gap:16px;margin-top:8px">
      <label><input type="checkbox" id="icp-k-rlon"${m.rl ? " checked" : ""}> re-measure if return loss &lt; <b id="icp-k-rl-v">${m.rl}</b> dB <input type="range" id="icp-k-rl" min="20" max="45" step="1" value="${m.rl}" style="width:110px;vertical-align:middle"></label>
      <label><input type="checkbox" id="icp-k-align"${m.align ? " checked" : ""}> correct probe offset up to <b id="icp-k-max-v">${m.maxAlign.toFixed(1)}</b> µm <input type="range" id="icp-k-max" min="0.5" max="3.5" step="0.1" value="${m.maxAlign}" style="width:110px;vertical-align:middle"></label>
      <label>4 K shift for unchecked dies <select id="icp-k-cryo" style="width:auto"><option value="none">ignore</option><option value="mean">mean of spot checks</option><option value="median" selected>median of spot checks</option></select></label>
      <label>scrap if failing neighbours ≥ <select id="icp-k-nbr" style="width:auto"><option value="0">off</option><option>3</option><option>4</option><option>5</option></select></label></div>`;
    $("icp-knobs").addEventListener("input", readKnobs);
    $("icp-tabs").addEventListener("click", (e) => { const t = e.target.getAttribute("data-t"); if (t) { st.tab = t; render(); } });
    $("icp-maps").addEventListener("click", (e) => { const l = e.target.getAttribute && e.target.getAttribute("data-l"); if (l) { st.sel = l; render(); } });
    $("icp-marks").addEventListener("change", (e) => { st.marks = e.target.checked; render(); });
    $("icp-score").addEventListener("click", () => {
      try {
        const j = JSON.parse($("icp-ta").value);
        if (!j || typeof j.dies !== "object") throw new Error('Expected an object with "dies" (and optionally "offsets").');
        const bad = Object.entries(j.dies).filter(([, v]) => !v || !["pass", "fail", "re-measure"].includes(v.call)).map(([k]) => k);
        if (bad.length) throw new Error(`call must be pass, fail or re-measure: ${bad.slice(0, 5).join(", ")}${bad.length > 5 ? " …" : ""}`);
        st.pasted = j; st.tab = "pasted"; $("icp-err").textContent = ""; render();
      } catch (err) { $("icp-err").textContent = err.message; }
    });
    renderStatic();
    render();
  });
})();
