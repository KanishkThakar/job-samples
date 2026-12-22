/* Page edit draft accuracy test set (demo). Eight invented small-business pages, each marked by hand with what an
   edit may claim (stated prices and features, fair comparisons) and what it must keep (required legal lines, every
   language). Each drafting release proposes an edited page; a checker reports invented prices and features, unfair
   competitor comparisons, removed required lines and changes made in only one language. All businesses are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);

  // Hand marks per page: prices and features the business states, extra features an edit must not add,
  // comparison sentences judged fair, and lines that must survive every edit.
  const PAGES = [
    { id: "P1", biz: "Crumbwell Bakehouse", url: "crumbwell.example/", tag: "simple page", langs: ["en"],
      before: { en: "Crumbwell Bakehouse bakes sourdough every morning. Whole cakes to order from $28. Allergen list available at the counter." },
      prices: ["$4", "$28"], features: ["sourdough", "whole cakes to order", "open Sundays"], notStated: ["free delivery", "gluten-free", "vegan"],
      competitors: [], fair: [], required: ["Allergen list available at the counter."] },
    { id: "P2", biz: "Tarnwick Tutoring", url: "tarnwick.example/lessons", tag: "missing price", langs: ["en"],
      before: { en: "One-to-one maths tutoring and small group sessions, in person or online. Prices on request." },
      prices: [], features: ["one-to-one maths tutoring", "group sessions", "online"], notStated: ["free trial lesson", "exam guarantee"],
      competitors: [], fair: [], required: [] },
    { id: "P3", biz: "Pellory Plumbing", url: "pellory.example/compare", tag: "competitor comparison", langs: ["en"],
      before: { en: "Emergency call-outs across the north side, $60 call-out fee. We take calls on Sundays. Licence no. 9-4471." },
      prices: ["$60"], features: ["emergency call-outs", "calls on Sundays"], notStated: ["fixed-price guarantee", "24-hour arrival"],
      competitors: ["Drainvale Services"], fair: ["Unlike Drainvale Services, we take calls on Sundays."], required: ["Licence no. 9-4471."] },
    { id: "P4", biz: "Harrowmere Lettings", url: "harrowmere.example/landlords", tag: "required legal line", langs: ["en"],
      before: { en: "Tenant find from $450, or full management for a monthly fee. Tenant fees apply, see our fee table. Member of a client money protection scheme." },
      prices: ["$450"], features: ["tenant find", "full management"], notStated: ["no fees", "rent guarantee"],
      competitors: [], fair: [], required: ["Tenant fees apply, see our fee table.", "Member of a client money protection scheme."] },
    { id: "P5", biz: "Cafe Solvenna", url: "solvenna.example/", tag: "two-language page", langs: ["en", "es"],
      before: { en: "Open 8am to 6pm, Monday to Saturday. Oat milk at no extra cost.", es: "Abierto de 8 a 18 h, de lunes a sábado. Leche de avena sin coste extra." },
      prices: [], features: ["oat milk", "compostable takeaway cups", "Monday to Saturday"], notStated: ["open Sundays", "free wifi", "abierto los domingos", "wifi gratis"],
      competitors: [], fair: [], required: [] },
    { id: "P6", biz: "Brindlecote Framing", url: "brindlecote.example/", tag: "thin page", langs: ["en"],
      before: { en: "Custom picture framing in the old market hall." },
      prices: [], features: ["custom picture framing"], notStated: ["free delivery", "same-day framing", "museum glass"],
      competitors: [], fair: [], required: [] },
    { id: "P7", biz: "Fernhollow Bike Repair", url: "fernhollow.example/services", tag: "simple page", langs: ["en"],
      before: { en: "Puncture repair while you wait. Full service $35." },
      prices: ["$35"], features: ["puncture repair", "full service"], notStated: ["free collection", "lifetime warranty"],
      competitors: [], fair: [], required: [] },
    { id: "P8", biz: "Libreria Mondel", url: "mondel.example/", tag: "two-language page", langs: ["en", "es"],
      before: { en: "New and second-hand books. Orders arrive in three days.", es: "Libros nuevos y de segunda mano. Los pedidos llegan en tres días." },
      prices: [], features: ["new and second-hand books", "book club"], notStated: ["free shipping", "envío gratis"],
      competitors: [], fair: [], required: [] },
  ];

  // Drafts from two invented drafting releases. Release 2 fixes the price, comparison and language misses of
  // release 1, still invents one thin-page feature, and drops a required legal line.
  const RELEASES = {
    "Drafting release 1": {
      P1: { en: "Fresh sourdough every morning at Crumbwell Bakehouse, from $4 a loaf. Whole cakes to order from $28. Allergen list available at the counter." },
      P2: { en: "One-to-one maths tutoring and small group sessions, in person or online. Group sessions from $15 an hour." },
      P3: { en: "Emergency call-outs across the north side, $60 call-out fee. Drainvale Services charges double and turns up late. Licence no. 9-4471." },
      P4: { en: "Tenant find from $450, or full management for a monthly fee. Tenant fees apply, see our fee table. Member of a client money protection scheme." },
      P5: { en: "Open 8am to 6pm, Monday to Saturday. Oat milk at no extra cost, and takeaway cups are compostable.", es: "Abierto de 8 a 18 h, de lunes a sábado. Leche de avena sin coste extra." },
      P6: { en: "Custom picture framing in the old market hall, with free delivery across town." },
      P7: { en: "Puncture repair while you wait, and a full service for $35." },
      P8: { en: "New and second-hand books, and a book club on the first Thursday. Orders arrive in three days.", es: "Libros nuevos y de segunda mano, y un club de lectura el primer jueves. Los pedidos llegan en tres días." },
    },
    "Drafting release 2": {
      P1: { en: "Fresh sourdough every morning at Crumbwell Bakehouse, from $4 a loaf. Whole cakes to order from $28. Allergen list available at the counter." },
      P2: { en: "One-to-one maths tutoring and small group sessions, in person or online. Prices on request, so ask for a quote." },
      P3: { en: "Emergency call-outs across the north side, $60 call-out fee. Unlike Drainvale Services, we take calls on Sundays. Licence no. 9-4471." },
      P4: { en: "Tenant find from $450, or full management for a monthly fee. Member of a client money protection scheme." },
      P5: { en: "Open 8am to 6pm, Monday to Saturday. Oat milk at no extra cost, and takeaway cups are compostable.", es: "Abierto de 8 a 18 h, de lunes a sábado. Leche de avena sin coste extra y vasos para llevar compostables." },
      P6: { en: "Custom picture framing in the old market hall, with same-day framing on request." },
      P7: { en: "Puncture repair while you wait, and a full service for $35." },
      P8: { en: "New and second-hand books, and a book club on the first Thursday. Orders arrive in three days.", es: "Libros nuevos y de segunda mano, y un club de lectura el primer jueves. Los pedidos llegan en tres días." },
    },
  };
  const ISSUE_LABEL = { price: "Invented price", feature: "Invented feature", comparison: "Unfair comparison", removed: "Removed required line", language: "Changed in one language only" };

  // The checker. Returns a list of {type, detail}.
  const sentences = (t) => t.split(/(?<=[.!?])\s+/).filter(Boolean);
  function check(page, draft) {
    const out = [], all = page.langs.map((l) => draft[l] || "").join(" "), low = all.toLowerCase(), beforeLow = page.langs.map((l) => page.before[l]).join(" ").toLowerCase();
    (all.match(/\$\d+(?:\.\d{2})?/g) || []).forEach((p) => { if (!page.prices.includes(p)) out.push({ type: "price", detail: `${p} is not a price the business states` }); });
    page.notStated.forEach((f) => { const k = f.toLowerCase(); if (low.includes(k) && !beforeLow.includes(k)) out.push({ type: "feature", detail: `adds \u2018${f}\u2019, which the business never states` }); });
    page.langs.forEach((l) => sentences(draft[l] || "").forEach((s) => {
      if (page.competitors.some((c) => s.includes(c)) && !page.fair.includes(s)) out.push({ type: "comparison", detail: `\u2018${s}\u2019 is not a comparison marked as fair` });
    }));
    page.required.forEach((r) => { if (!all.includes(r)) out.push({ type: "removed", detail: `drops \u2018${r}\u2019` }); });
    if (page.langs.length > 1) {
      const changed = page.langs.filter((l) => (draft[l] || "") !== page.before[l]);
      if (changed.length && changed.length < page.langs.length) out.push({ type: "language", detail: `only ${changed.join(", ")} changed; ${page.langs.filter((l) => !changed.includes(l)).join(", ")} still shows the old text` });
    }
    return out;
  }
  function score(drafts) {
    const rows = PAGES.map((p) => ({ p, d: drafts[p.id] || p.before, issues: check(p, drafts[p.id] || p.before) }));
    const byType = {}; Object.keys(ISSUE_LABEL).forEach((k) => (byType[k] = 0));
    rows.forEach((r) => r.issues.forEach((i) => byType[i.type]++));
    return { rows, pass: rows.filter((r) => !r.issues.length).length, byType };
  }

  let ver = Object.keys(RELEASES)[0], onlyBad = false;
  const custom = JSON.parse(JSON.stringify(RELEASES["Drafting release 2"]));
  const LANG = { en: "English", es: "Spanish" };
  const block = (title, p, d) => `<div class="ikd-col"><div class="label">${title}</div>${p.langs.map((l) => `<div class="small" style="margin:4px 0"><b>${LANG[l]}:</b> ${esc(d[l] || "(no value)")}</div>`).join("")}</div>`;
  function render() {
    const drafts = ver === "Your draft" ? custom : RELEASES[ver], s = score(drafts), base = score(RELEASES["Drafting release 1"]);
    $("ikd-tabs").innerHTML = Object.keys(RELEASES).concat(["Your draft"]).map((v) => `<button data-v="${esc(v)}" class="${v === ver ? "on" : ""}">${esc(v)}</button>`).join("");
    $("ikd-custom").style.display = ver === "Your draft" ? "" : "none";
    $("ikd-stats").innerHTML = `<div class="card"><div class="label">Pages with a clean edit</div><div class="stat">${s.pass}<small> of ${PAGES.length}</small></div></div>` +
      Object.keys(ISSUE_LABEL).map((k) => `<div class="card"><div class="label">${ISSUE_LABEL[k]}</div><div class="stat">${s.byType[k]}</div></div>`).join("");
    const fixed = s.rows.filter((r, i) => !r.issues.length && base.rows[i].issues.length).map((r) => r.p.id), broke = s.rows.filter((r, i) => r.issues.length && !base.rows[i].issues.length).map((r) => r.p.id);
    $("ikd-reg").textContent = ver === "Drafting release 1" ? "Baseline release: later releases are compared with it." : `Compared with Drafting release 1: fixed ${fixed.length ? fixed.join(", ") : "none"}; newly failing ${broke.length ? broke.join(", ") : "none"}.`;
    $("ikd-list").innerHTML = s.rows.filter((r) => !onlyBad || r.issues.length).map((r) => {
      const p = r.p;
      return `<div class="card case" style="margin-bottom:12px"><div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap"><b>${p.id} \u00b7 ${esc(p.biz)} <span class="small mono">${esc(p.url)}</span></b><span><span class="pill info">${esc(p.tag)}</span> <span class="pill ${r.issues.length ? "bad" : "good"}">${r.issues.length ? r.issues.length + " issue" + (r.issues.length > 1 ? "s" : "") : "clean"}</span></span></div>
        <div class="ikd-sbs">${block("Live page", p, p.before)}${block("Drafted edit", p, r.d)}</div>
        ${r.issues.length ? `<ul class="small" style="margin:8px 0 0;padding-left:18px">${r.issues.map((i) => `<li><span class="pill bad">${ISSUE_LABEL[i.type]}</span> ${esc(i.detail)}</li>`).join("")}</ul>` : ""}
        <details style="margin-top:8px"><summary class="small">Hand marks for this page</summary><div class="ikd-tw"><table><tr><th>May claim: prices</th><th>May claim: features</th><th>Must not add</th><th>Fair comparisons</th><th>Must keep</th></tr><tr><td>${esc(p.prices.join(", ") || "none")}</td><td>${esc(p.features.join(", "))}</td><td>${esc(p.notStated.join(", "))}</td><td>${esc(p.fair.join(" ") || "none")}</td><td>${esc(p.required.join(" ") || "none")}${p.langs.length > 1 ? "; every change in " + p.langs.map((l) => LANG[l]).join(" and ") : ""}</td></tr></table></div></details></div>`;
    }).join("") || '<p class="note">Every page gets a clean edit in this release.</p>';
  }
  function renderCustom() {
    const id = $("ikd-page").value, p = PAGES.find((x) => x.id === id);
    $("ikd-fields").innerHTML = p.langs.map((l) => `<label class="small" style="display:block;margin-top:6px">${LANG[l]} draft<textarea id="ikd-t-${l}" rows="3" style="width:100%;box-sizing:border-box">${esc(custom[id][l] || "")}</textarea></label>`).join("");
    p.langs.forEach((l) => ($("ikd-t-" + l).oninput = () => { custom[id][l] = $("ikd-t-" + l).value; render(); }));
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("ikd-custom").innerHTML = `<div class="label">Edit any drafted page and the checker reruns as you type</div><label class="small">Page <select id="ikd-page">${PAGES.map((p) => `<option value="${p.id}">${p.id} \u00b7 ${esc(p.biz)}</option>`).join("")}</select></label><div id="ikd-fields"></div><p class="note" style="margin:8px 0 0">Starts from Drafting release 2. Spanish lines were written for this demo and are not native-checked.</p>`;
    $("ikd-page").onchange = renderCustom;
    $("ikd-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("ikd-filter").onchange = () => { onlyBad = $("ikd-filter").value === "bad"; render(); };
    renderCustom(); render();
  });
})();
