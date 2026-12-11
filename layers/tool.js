/* Capture quality test set (demo). Synthetic skin and scalp images are drawn pixel by pixel in the browser with known
   blur, glare, shadow, camera angle, exposure and skin tone, so the correct accept-or-retake decision is known for
   each. Two capture-check releases measure every image (sharpness, clipping, lighting, a reference sticker for angle
   and exposure) and are scored, including false retakes by skin tone. You can also check a photo of your own: it is
   read with FileReader and measured on a canvas, nothing is uploaded. All images are synthetic. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const S = 128;
  // Six synthetic skin tones, light to deep (sRGB values chosen for this demo, not a clinical scale).
  const TONES = [[236, 200, 178], [222, 178, 148], [198, 150, 112], [160, 112, 78], [118, 80, 54], [78, 52, 38]];
  const TONE_NAME = ["tone 1", "tone 2", "tone 3", "tone 4", "tone 5", "tone 6"];
  // Capture protocol used for the gold labels (synthetic): retake if any limit is broken. Skin tone is never a reason.
  const LIMITS = { blur: 1.5, glare: 0.5, shadow: 0.35, angle: 30, gainLo: 0.7, gainHi: 1.4 };
  const C = (id, body, tone, p = {}) => ({ id, body, tone, p: { blur: 0, glare: 0, shadow: 0, angle: 0, gain: 1, sticker: true, ...p } });
  const CASES = [
    C("L01", "skin", 0), C("L02", "skin", 2), C("L03", "skin", 5), C("L04", "scalp", 4), C("L05", "scalp", 1),
    C("L06", "skin", 1, { blur: 2.2 }), C("L07", "skin", 5, { blur: 2.2 }), C("L08", "scalp", 3, { blur: 1.8, glare: 0.25 }),
    C("L09", "skin", 3, { glare: 1.0 }), C("L10", "skin", 0, { glare: 0.25 }),
    C("L11", "skin", 2, { shadow: 0.55 }), C("L12", "skin", 4, { shadow: 0.2 }),
    C("L13", "skin", 1, { angle: 42 }), C("L14", "scalp", 3, { angle: 15 }),
    C("L15", "skin", 2, { gain: 0.55 }), C("L16", "skin", 5, { gain: 1.25 }), C("L17", "skin", 0, { gain: 1.6 }),
    C("L18", "skin", 4, { sticker: false }),
  ];
  function gold(c) {
    const p = c.p, why = [];
    if (p.blur >= LIMITS.blur) why.push("blurred"); if (p.glare >= LIMITS.glare) why.push("glare"); if (p.shadow >= LIMITS.shadow) why.push("shadow");
    if (p.angle >= LIMITS.angle) why.push("off-angle"); if (p.gain < LIMITS.gainLo || p.gain > LIMITS.gainHi) why.push("exposure"); if (!p.sticker) why.push("no reference sticker");
    return { decision: why.length ? "retake" : "accept", why };
  }

  // ---------- drawing a synthetic capture into an RGBA array ----------
  function blurChannel(a, w, h, sigma) {
    const rad = Math.ceil(sigma * 3), k = []; let sum = 0; for (let i = -rad; i <= rad; i++) { const v = Math.exp(-(i * i) / (2 * sigma * sigma)); k.push(v); sum += v; } k.forEach((v, i) => (k[i] = v / sum));
    const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let i = -rad; i <= rad; i++) s += a[y * w + Math.min(w - 1, Math.max(0, x + i))] * k[i + rad]; tmp[y * w + x] = s; }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let i = -rad; i <= rad; i++) s += tmp[Math.min(h - 1, Math.max(0, y + i)) * w + x] * k[i + rad]; out[y * w + x] = s; }
    return out;
  }
  function render(c, seed) {
    const r = rng(seed), p = c.p, tone = TONES[c.tone], ch = [0, 1, 2].map(() => new Float32Array(S * S));
    const G = 9, lf = Array.from({ length: G * G }, () => 0.07 * gauss(r)); // low-frequency mottling
    const lfAt = (x, y) => { const gx = (x / S) * (G - 1), gy = (y / S) * (G - 1), i = Math.floor(gx), j = Math.floor(gy), fx = gx - i, fy = gy - j, v = (a, b) => lf[Math.min(G - 1, b) * G + Math.min(G - 1, a)]; return v(i, j) * (1 - fx) * (1 - fy) + v(i + 1, j) * fx * (1 - fy) + v(i, j + 1) * (1 - fx) * fy + v(i + 1, j + 1) * fx * fy; };
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const m = 1 + lfAt(x, y) + 0.06 * gauss(r); for (let k = 0; k < 3; k++) ch[k][y * S + x] = tone[k] * m; }
    if (c.body === "scalp") for (let n = 0; n < 70; n++) { // hair strands
      let x = r() * S, y = r() * S; const ang = 0.6 + 0.5 * gauss(r), len = 20 + 40 * r();
      for (let s = 0; s < len; s++) { const xi = Math.round(x), yi = Math.round(y); if (xi >= 0 && yi >= 0 && xi < S && yi < S) for (let k = 0; k < 3; k++) ch[k][yi * S + xi] = ch[k][yi * S + xi] * 0.25 + [38, 28, 22][k] * 0.75; x += Math.cos(ang); y += Math.sin(ang); }
    }
    if (p.sticker) { const cx = 102, cy = 26, sx = Math.cos((p.angle * Math.PI) / 180); // round sticker: cyan ring, mid-grey centre, foreshortened by the camera angle
      for (let y = 8; y < 46; y++) for (let x = 82; x < 124; x++) { const d = Math.hypot((x - cx) / sx, y - cy); if (d < 14) { const col = d < 8 ? [128, 128, 128] : [20, 170, 200]; for (let k = 0; k < 3; k++) ch[k][y * S + x] = col[k]; } }
    }
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x, m = p.gain * (1 - p.shadow * (x / S)), gl = p.glare ? 255 * p.glare * 1.6 * Math.exp(-((x - 50) ** 2 + (y - 72) ** 2) / (2 * (4 + 6 * p.glare) ** 2)) : 0; for (let k = 0; k < 3; k++) ch[k][i] = ch[k][i] * m + gl; }
    const fin = p.blur ? ch.map((a) => blurChannel(a, S, S, p.blur)) : ch, out = new Uint8ClampedArray(S * S * 4);
    for (let i = 0; i < S * S; i++) { for (let k = 0; k < 3; k++) out[i * 4 + k] = Math.round(fin[k][i] + 2 * gauss(r)); out[i * 4 + 3] = 255; }
    return out;
  }

  // ---------- measuring any RGBA image ----------
  function measure(d, w, h) {
    const lum = new Float32Array(w * h); for (let i = 0; i < w * h; i++) lum[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
    // Reference sticker: strongly cyan pixels (blue and green well above red). Skin never looks like this.
    let n = 0, mx = 0, my = 0; const pts = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if (d[i + 2] - d[i] > 60 && d[i + 1] - d[i] > 40) { pts.push([x, y]); n++; mx += x; my += y; } }
    let sticker = { found: false }, box = null;
    if (n >= 30) {
      mx /= n; my /= n; let sxx = 0, syy = 0, sxy = 0; pts.forEach(([x, y]) => { sxx += (x - mx) ** 2; syy += (y - my) ** 2; sxy += (x - mx) * (y - my); });
      const tr = (sxx + syy) / n, det = (sxx * syy - sxy * sxy) / (n * n), l1 = tr / 2 + Math.sqrt(Math.max(0, (tr * tr) / 4 - det)), l2 = tr / 2 - Math.sqrt(Math.max(0, (tr * tr) / 4 - det));
      const aspect = Math.sqrt(Math.max(0, l2) / l1), rad = 0.3 * Math.sqrt(n / Math.PI); let g = 0, gn = 0;
      for (let y = Math.floor(my - rad); y <= my + rad; y++) for (let x = Math.floor(mx - rad); x <= mx + rad; x++) if (x >= 0 && y >= 0 && x < w && y < h && Math.hypot(x - mx, y - my) <= rad) { g += lum[y * w + x]; gn++; }
      sticker = { found: true, angle: (Math.acos(Math.min(1, aspect)) * 180) / Math.PI, exposure: gn ? g / gn / 128 : NaN };
      const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]); box = [Math.min(...xs) - 4, Math.min(...ys) - 4, Math.max(...xs) + 4, Math.max(...ys) + 4];
    }
    const inBox = (x, y) => box && x >= box[0] && x <= box[2] && y >= box[1] && y <= box[3];
    let sum = 0, cnt = 0, clip = 0, lap = [], left = 0, ln = 0, right = 0, rn = 0;
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      if (inBox(x, y)) continue; const i = y * w + x, v = lum[i]; sum += v; cnt++;
      if (d[i * 4] >= 250 && d[i * 4 + 1] >= 250 && d[i * 4 + 2] >= 250) clip++;
      lap.push(4 * v - lum[i - 1] - lum[i + 1] - lum[i - w] - lum[i + w]);
      if (x < w / 3) { left += v; ln++; } else if (x >= (2 * w) / 3) { right += v; rn++; }
    }
    const mean = sum / cnt, lm = lap.reduce((a, b) => a + b, 0) / lap.length, varLap = lap.reduce((a, b) => a + (b - lm) ** 2, 0) / lap.length;
    const L = left / ln, R = right / rn;
    return { mean, varLap, relSharp: varLap / (mean * mean), clipped: clip / cnt, uneven: 1 - Math.min(L, R) / Math.max(L, R), sticker };
  }

  // ---------- two capture-check releases ----------
  const RELEASES = {
    "Capture check v1 (synthetic)": (m) => { const why = [];
      if (m.varLap < 300) why.push("blurred (sharpness " + m.varLap.toFixed(0) + ")");
      if (m.mean < 80 || m.mean > 215) why.push("exposure (mean brightness " + m.mean.toFixed(0) + ")");
      if (m.clipped > 0.01) why.push("glare (" + (100 * m.clipped).toFixed(1) + "% clipped)");
      return why; },
    "Capture check v2 (synthetic)": (m) => { const why = [];
      if (m.relSharp < 0.01) why.push("blurred (relative sharpness " + m.relSharp.toFixed(3) + ")");
      if (!m.sticker.found) why.push("no reference sticker");
      else { if (m.sticker.exposure < 0.7 || m.sticker.exposure > 1.4) why.push("exposure (grey patch at " + m.sticker.exposure.toFixed(2) + "x)"); if (m.sticker.angle > 27) why.push("off-angle (about " + m.sticker.angle.toFixed(0) + "°)"); }
      if (m.clipped > 0.01) why.push("glare (" + (100 * m.clipped).toFixed(1) + "% clipped)");
      if (m.uneven > 0.3) why.push("uneven light (" + (100 * m.uneven).toFixed(0) + "% left-right difference)");
      return why; },
  };

  function evaluate(images) {
    const out = {};
    for (const [name, f] of Object.entries(RELEASES)) {
      const rows = CASES.map((c, i) => { const g = gold(c), why = f(images[i].m), dec = why.length ? "retake" : "accept"; return { c, g, why, dec, ok: dec === g.decision }; });
      const byTone = TONES.map((_, t) => { const acc = rows.filter((r) => r.c.tone === t && r.g.decision === "accept"); return { n: acc.length, falseRetake: acc.filter((r) => r.dec === "retake").length }; });
      out[name] = { rows, right: rows.filter((r) => r.ok).length, missed: rows.filter((r) => r.g.decision === "retake" && r.dec === "accept").length, falseRetake: rows.filter((r) => r.g.decision === "accept" && r.dec === "retake").length, byTone };
    }
    return out;
  }
  const IMAGES = () => CASES.map((c, i) => { const d = render(c, 500 + i); return { d, m: measure(d, S, S) }; });

  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id), imgs = IMAGES(), res = evaluate(imgs), names = Object.keys(RELEASES); let cur = names[1];
    const toCanvas = (d, w, h, cls) => { const cv = document.createElement("canvas"); cv.width = w; cv.height = h; cv.className = cls || ""; cv.getContext("2d").putImageData(new ImageData(d, w, h), 0, 0); return cv; };
    const tabs = () => { $("ly-tabs").innerHTML = names.map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join(""); $("ly-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { cur = b.dataset.n; tabs(); show(); })); };
    function show() {
      const s = res[cur], base = res[names[0]];
      $("ly-stats").innerHTML = `<div class="grid3"><div class="card"><div class="label">Right decision</div><div class="stat">${s.right}/${CASES.length}</div>${cur !== names[0] ? `<div class="note">v1: ${base.right}/${CASES.length}</div>` : ""}</div>
        <div class="card"><div class="label">Bad images accepted</div><div class="stat" style="color:${s.missed ? "var(--bad)" : "var(--good)"}">${s.missed}</div><div class="note">These would reach the report.</div></div>
        <div class="card"><div class="label">Good images sent back</div><div class="stat">${s.falseRetake}</div><div class="note">By tone (false retakes / good images): ${s.byTone.map((t, i) => `${i + 1}: ${t.falseRetake}/${t.n}`).join(" · ")}</div></div></div>`;
      const g = $("ly-grid"); g.innerHTML = "";
      s.rows.forEach((r, i) => { const el = document.createElement("div"); el.className = "case " + (r.ok ? "pass" : "fail"); el.appendChild(toCanvas(imgs[i].d, S, S, "ly-img"));
        el.insertAdjacentHTML("beforeend", `<div class="meta">${r.c.id} · ${r.c.body} · ${TONE_NAME[r.c.tone]}</div><div class="small">Should: <span class="pill ${r.g.decision === "accept" ? "good" : "warn"}">${r.g.decision}</span>${r.g.why.length ? " " + esc(r.g.why.join(", ")) : ""}</div><div class="small">Release: <span class="pill ${r.ok ? "good" : "bad"}">${r.dec}</span>${cur !== names[0] && !r.ok && base.rows[i].ok ? ' <span class="pill bad">newly wrong</span>' : ""}</div>${r.why.length ? `<div class="note small">${esc(r.why.join("; "))}</div>` : ""}`);
        g.appendChild(el); });
    }
    tabs(); show();
    $("ly-file").onchange = (e) => {
      const f = e.target.files && e.target.files[0]; if (!f) return; const fr = new FileReader();
      fr.onload = () => { const im = new Image(); im.onload = () => {
        const k = Math.min(1, 256 / Math.max(im.width, im.height)), w = Math.max(8, Math.round(im.width * k)), h = Math.max(8, Math.round(im.height * k)), cv = document.createElement("canvas"); cv.width = w; cv.height = h;
        const ctx = cv.getContext("2d"); ctx.drawImage(im, 0, 0, w, h); const d = ctx.getImageData(0, 0, w, h).data, m = measure(d, w, h);
        $("ly-own").innerHTML = ""; cv.className = "ly-own-img"; $("ly-own").appendChild(cv);
        $("ly-own").insertAdjacentHTML("beforeend", `<div><div class="small mono">sharpness ${m.varLap.toFixed(0)} · relative ${m.relSharp.toFixed(3)} · mean brightness ${m.mean.toFixed(0)} · clipped ${(100 * m.clipped).toFixed(2)}% · left-right difference ${(100 * m.uneven).toFixed(0)}% · sticker ${m.sticker.found ? `found, angle about ${m.sticker.angle.toFixed(0)}°, grey patch ${m.sticker.exposure.toFixed(2)}x` : "not found"}</div>${names.map((n) => { const why = RELEASES[n](m); return `<div class="small" style="margin-top:6px"><b>${esc(n)}</b>: <span class="pill ${why.length ? "warn" : "good"}">${why.length ? "retake" : "accept"}</span> ${esc(why.join("; "))}</div>`; }).join("")}<div class="note small" style="margin-top:6px">Measured at ${w}x${h} px in this tab. Thresholds were set on the synthetic set, so treat this as a demonstration on your photo, not a verdict.</div></div>`);
      }; im.src = fr.result; }; fr.readAsDataURL(f);
    };
  });
})();
