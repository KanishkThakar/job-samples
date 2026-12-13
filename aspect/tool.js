/* Model comparison test set (demo). Five creative briefs (product pages, room staging, campaign variants) with
   reference assets: brand colour, exact label text and logo placement. For each of three synthetic models, every
   version of every brief comes with what a measurement step would read from the image: the pixels of the product
   region, the OCR text of the label and the detected logo box. The scorer converts pixels to CIELAB (sRGB, D65),
   measures colour error with CIEDE2000, label error as character error rate, logo placement as IoU, and consistency
   as the largest colour difference between versions of the same brief. Brands, briefs, models and measurements are
   invented and generated with a seeded generator. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  // ---- colour science: sRGB (D65) <-> CIELAB, and CIEDE2000 ----
  const lin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)), gam = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
  const WN = [0.95047, 1, 1.08883], E = 6 / 29;
  const f = (t) => (t > E * E * E ? Math.cbrt(t) : t / (3 * E * E) + 4 / 29), finv = (t) => (t > E ? t * t * t : 3 * E * E * (t - 4 / 29));
  function rgb2lab([R, G, B]) {
    const [r, g, b] = [R, G, B].map((v) => lin(v / 255));
    const X = 0.4124564 * r + 0.3575761 * g + 0.1804375 * b, Y = 0.2126729 * r + 0.7151522 * g + 0.072175 * b, Z = 0.0193339 * r + 0.119192 * g + 0.9503041 * b;
    const [fx, fy, fz] = [X / WN[0], Y / WN[1], Z / WN[2]].map(f);
    return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
  }
  function lab2rgb([L, a, b]) {
    const fy = (L + 16) / 116, X = WN[0] * finv(fy + a / 500), Y = WN[1] * finv(fy), Z = WN[2] * finv(fy - b / 200);
    const r = 3.2404542 * X - 1.5371385 * Y - 0.4985314 * Z, g = -0.969266 * X + 1.8760108 * Y + 0.041556 * Z, bb = 0.0556434 * X - 0.2040259 * Y + 1.0572252 * Z;
    return [r, g, bb].map((c) => Math.max(0, Math.min(255, Math.round(255 * gam(Math.max(0, Math.min(1, c)))))));
  }
  function de2000([L1, a1, b1], [L2, a2, b2]) {
    const rad = Math.PI / 180, C1 = Math.hypot(a1, b1), C2 = Math.hypot(a2, b2), Cb = (C1 + C2) / 2, G = 0.5 * (1 - Math.sqrt(Math.pow(Cb, 7) / (Math.pow(Cb, 7) + Math.pow(25, 7))));
    const ap1 = (1 + G) * a1, ap2 = (1 + G) * a2, Cp1 = Math.hypot(ap1, b1), Cp2 = Math.hypot(ap2, b2);
    const hp = (b, ap) => (b === 0 && ap === 0 ? 0 : (Math.atan2(b, ap) / rad + 360) % 360), h1 = hp(b1, ap1), h2 = hp(b2, ap2);
    const dL = L2 - L1, dC = Cp2 - Cp1; let dh = 0;
    if (Cp1 * Cp2 !== 0) { dh = h2 - h1; if (dh > 180) dh -= 360; else if (dh < -180) dh += 360; }
    const dH = 2 * Math.sqrt(Cp1 * Cp2) * Math.sin((dh / 2) * rad), Lb = (L1 + L2) / 2, Cpb = (Cp1 + Cp2) / 2;
    let hb = h1 + h2; if (Cp1 * Cp2 !== 0) { if (Math.abs(h1 - h2) <= 180) hb = (h1 + h2) / 2; else hb = h1 + h2 < 360 ? (h1 + h2 + 360) / 2 : (h1 + h2 - 360) / 2; }
    const T = 1 - 0.17 * Math.cos((hb - 30) * rad) + 0.24 * Math.cos(2 * hb * rad) + 0.32 * Math.cos((3 * hb + 6) * rad) - 0.2 * Math.cos((4 * hb - 63) * rad);
    const SL = 1 + (0.015 * (Lb - 50) * (Lb - 50)) / Math.sqrt(20 + (Lb - 50) * (Lb - 50)), SC = 1 + 0.045 * Cpb, SH = 1 + 0.015 * Cpb * T;
    const RT = -2 * Math.sqrt(Math.pow(Cpb, 7) / (Math.pow(Cpb, 7) + Math.pow(25, 7))) * Math.sin(60 * Math.exp(-Math.pow((hb - 275) / 25, 2)) * rad);
    return Math.sqrt(Math.pow(dL / SL, 2) + Math.pow(dC / SC, 2) + Math.pow(dH / SH, 2) + RT * (dC / SC) * (dH / SH));
  }
  const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), rgbCss = (c) => `rgb(${c.map(Math.round).join(",")})`;
  // ---- text and boxes ----
  function lev(a, b) { const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; }
  const iou = (p, q) => { if (!p || !q) return 0; const x = Math.max(0, Math.min(p[0] + p[2], q[0] + q[2]) - Math.max(p[0], q[0])), y = Math.max(0, Math.min(p[1] + p[3], q[1] + q[3]) - Math.max(p[1], q[1])); const i = x * y; return i / (p[2] * p[3] + q[2] * q[3] - i); };
  // ---- briefs and reference assets (invented brands) ----
  const BRIEFS = [
    { id: "B1", kind: "product page", title: "Night serum bottle on travertine, three angles", colour: "#a8571f", part: "amber glass", label: "QUORREL NIGHT SERUM 30 ml", logo: [0.42, 0.3, 0.16, 0.08], versions: 3 },
    { id: "B2", kind: "product page", title: "Runner shoe on a white sweep, three angles", colour: "#c8102e", part: "upper", label: "TAMSOR RUNNER 9", logo: [0.55, 0.42, 0.12, 0.06], versions: 3 },
    { id: "B3", kind: "room staging", title: "Sage sofa staged in three living rooms", colour: "#6b8f71", part: "sofa fabric", label: null, logo: null, versions: 3 },
    { id: "B4", kind: "campaign variants", title: "Mustard rain jacket across four campaign scenes", colour: "#d9a521", part: "jacket shell", label: null, logo: [0.46, 0.34, 0.07, 0.05], versions: 4 },
    { id: "B5", kind: "campaign variants", title: "Canvas tote with printed slogan, three scenes", colour: "#e9dcc0", part: "canvas", label: "CARRY MORE, WASTE LESS", logo: [0.4, 0.62, 0.2, 0.06], versions: 3 },
  ];
  // ---- three synthetic models: how each one tends to go wrong ----
  const MODELS = [
    { name: "Model K", seed: 11, colour: { off: [0.4, 0.3, -0.4], sd: 0.6, campaignDrift: [0, 0, 0] }, textErr: 0.5, logoMiss: 0, boxSd: 0.01 },
    { name: "Model L", seed: 22, colour: { off: [0.3, -0.2, 0.4], sd: 0.5, campaignDrift: [-0.8, 1.4, 2.6] }, textErr: 0, logoMiss: 0.3, boxSd: 0.012 },
    { name: "Model M", seed: 33, colour: { off: [1.6, 1.6, 2.4], sd: 0.25, campaignDrift: [0, 0, 0] }, textErr: 0.15, logoMiss: 0, boxSd: 0.02 },
  ];
  const LOOK = { O: "0", I: "1", S: "5", E: "F", R: "P", M: "N", A: "4", L: "I", N: "M", U: "V", C: "G", "0": "O", "9": "g", m: "rn", l: "I" };
  function corrupt(s, r) { const a = s.split(""), n = 1 + (r() < 0.4 ? 1 : 0);
    for (let k = 0; k < n; k++) { const i = Math.floor(r() * a.length); if (a[i] === " " || a[i] === ",") continue; const u = r(); a[i] = u < 0.75 && LOOK[a[i]] ? LOOK[a[i]] : u < 0.9 ? "" : a[i] + a[i]; }
    return a.join(""); }
  function generate() {
    return MODELS.map((m) => { const r = rng(m.seed);
      return { m, briefs: BRIEFS.map((b) => { const ref = rgb2lab(hexRgb(b.colour));
        return Array.from({ length: b.versions }, (_, v) => {
          const drift = b.kind === "campaign variants" ? m.colour.campaignDrift.map((d) => d * v) : [0, 0, 0];
          const centre = ref.map((x, i) => x + m.colour.off[i] + drift[i] + gauss(r) * m.colour.sd);
          const pixels = Array.from({ length: 36 }, () => lab2rgb(centre.map((x) => x + gauss(r) * 0.8)));
          const ocr = b.label ? (r() < m.textErr ? corrupt(b.label, r) : b.label) : null;
          const box = b.logo ? (r() < m.logoMiss ? null : b.logo.map((x, i) => Math.max(0, x + gauss(r) * m.boxSd * (i < 2 ? 1 : 0.6)))) : null;
          return { v: v + 1, pixels, ocr, box };
        }); }) }; });
  }
  const DATA = generate();
  // ---- scoring ----
  function score(thr) {
    return DATA.map(({ m, briefs }) => {
      const rows = briefs.map((vs, bi) => { const b = BRIEFS[bi], ref = rgb2lab(hexRgb(b.colour));
        const outs = vs.map((o) => { const labs = o.pixels.map(rgb2lab), mean = [0, 1, 2].map((i) => labs.reduce((s, x) => s + x[i], 0) / labs.length);
          return { ...o, mean, de: de2000(ref, mean), cer: b.label ? lev(b.label, o.ocr) / b.label.length : null, iou: b.logo ? iou(b.logo, o.box) : null }; });
        let spread = 0; for (let i = 0; i < outs.length; i++) for (let j = i + 1; j < outs.length; j++) spread = Math.max(spread, de2000(outs[i].mean, outs[j].mean));
        const sameText = !b.label || outs.every((o) => o.ocr === outs[0].ocr), sameLogo = !b.logo || outs.every((o) => !!o.box === !!outs[0].box);
        return { b, outs, spread, consistent: spread <= thr && sameText && sameLogo, sameText, sameLogo };
      });
      const all = rows.flatMap((r) => r.outs.map((o) => ({ ...o, b: r.b })));
      const lab = all.filter((o) => o.b.label), logo = all.filter((o) => o.b.logo);
      return { m, rows, n: all.length, labelOk: lab.filter((o) => o.cer === 0).length, labelN: lab.length, cer: lab.reduce((s, o) => s + o.cer, 0) / lab.length,
        logoOk: logo.filter((o) => o.iou >= 0.5).length, logoN: logo.length, colourOk: all.filter((o) => o.de <= thr).length, de: all.reduce((s, o) => s + o.de, 0) / all.length,
        consOk: rows.filter((r) => r.consistent).length };
    });
  }
  // ---- rendering ----
  const diffText = (want, got) => { if (got === want) return `<span class="mono">${esc(got)}</span>`; let i = 0; while (i < want.length && want[i] === got[i]) i++; let j = 0; while (j < want.length - i && j < got.length - i && want[want.length - 1 - j] === got[got.length - 1 - j]) j++;
    return `<span class="mono">${esc(got.slice(0, i))}<span class="diff-del">${esc(got.slice(i, got.length - j) || "∅")}</span>${esc(got.slice(got.length - j))}</span>`; };
  const pct = (a, b) => `${a}/${b}`;
  window.addEventListener("DOMContentLoaded", () => {
    const thrEl = document.getElementById("ap-thr"), thrV = document.getElementById("ap-thr-v"), briefEl = document.getElementById("ap-brief");
    briefEl.innerHTML = BRIEFS.map((b, i) => `<option value="${i}">${b.id} · ${esc(b.kind)} · ${esc(b.title)}</option>`).join("");
    const run = () => {
      const thr = +thrEl.value; thrV.textContent = thr.toFixed(1); const S = score(thr);
      const best = (k, hi) => { const vals = S.map((s) => s[k]); return hi ? Math.max(...vals) : Math.min(...vals); };
      const td = (s, k, txt, hi) => `<td class="mono"${s[k] === best(k, hi) ? ' style="background:var(--good-soft);font-weight:650"' : ""}>${txt}</td>`;
      document.getElementById("ap-board").innerHTML = `<div class="tablewrap"><table><tr><th>Model</th><th>Label text exact</th><th>Mean character error</th><th>Logo placed (IoU ≥ 0.5)</th><th>Colour within ΔE00 ${thr.toFixed(1)}</th><th>Mean ΔE00</th><th>Briefs consistent across versions</th></tr>${S.map((s) => `<tr><td><b>${esc(s.m.name)}</b> <span class="note">synthetic</span></td>${td(s, "labelOk", pct(s.labelOk, s.labelN), true)}${td(s, "cer", (100 * s.cer).toFixed(1) + "%", false)}${td(s, "logoOk", pct(s.logoOk, s.logoN), true)}${td(s, "colourOk", pct(s.colourOk, s.n), true)}${td(s, "de", s.de.toFixed(2), false)}${td(s, "consOk", pct(s.consOk, BRIEFS.length), true)}</tr>`).join("")}</table></div><p class="note small">Green marks the best model on each column. ${S.length} models × ${S[0].n} outputs each.</p>`;
      const bi = +briefEl.value, b = BRIEFS[bi];
      document.getElementById("ap-detail").innerHTML = `<div class="row small" style="margin:6px 0 10px"><span style="display:inline-block;width:26px;height:26px;border-radius:6px;background:${b.colour};border:1px solid var(--line)"></span> Reference ${esc(b.part)} <span class="mono">${b.colour}</span>${b.label ? ` · label <span class="mono">${esc(b.label)}</span>` : ""}${b.logo ? ` · logo box <span class="mono">[${b.logo.join(", ")}]</span>` : ""}</div>
        <div class="tablewrap"><table><tr><th>Model</th>${Array.from({ length: b.versions }, (_, v) => `<th>Version ${v + 1}</th>`).join("")}<th>Spread</th></tr>${S.map((s) => { const r = s.rows[bi];
          return `<tr><td><b>${esc(s.m.name)}</b></td>${r.outs.map((o) => `<td><div class="row" style="gap:6px"><span style="display:inline-block;width:22px;height:22px;border-radius:5px;background:${rgbCss(lab2rgb(o.mean))};border:1px solid var(--line)"></span><span class="pill ${o.de <= thr ? "good" : "bad"}">ΔE ${o.de.toFixed(2)}</span></div>${b.label ? `<div class="small" style="margin-top:4px">${diffText(b.label, o.ocr)}</div>` : ""}${b.logo ? `<div class="small">${o.box ? `logo IoU <span class="${o.iou >= 0.5 ? "" : "err"}">${o.iou.toFixed(2)}</span>` : '<span class="err">logo missing</span>'}</div>` : ""}</td>`).join("")}<td><span class="pill ${r.consistent ? "good" : "bad"}">${r.spread.toFixed(2)}</span>${!r.sameText ? '<div class="small err">label changes</div>' : ""}${!r.sameLogo ? '<div class="small err">logo comes and goes</div>' : ""}</td></tr>`; }).join("")}</table></div>
        <p class="note small">Swatches are the mean colour measured in each version's ${esc(b.part)} region (36 pixels). Spread is the largest ΔE00 between any two versions of the brief; the brief counts as consistent when spread is within the tolerance and the label and logo do not change between versions.</p>`;
    };
    thrEl.oninput = run; briefEl.onchange = run; run();
  });
})();
