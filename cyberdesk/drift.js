/* Popup and UI drift regression suite (demo). A small fake legacy claims app, six kinds of drift,
   two replay bots, and a report of which runs finished and which saved wrong data.
   By Kanishk Thakar. Synthetic data only. */
(function () {
  "use strict";
  const EXPECTED = { name: "Asha Rao", dob: "1984-03-12", policy: "PX-448120", amount: "1240.00", visit: "2026-11-28" };
  const FIELDS = [
    { key: "name", label: "Patient name" },
    { key: "dob", label: "Date of birth" },
    { key: "policy", label: "Policy number" },
    { key: "amount", label: "Claim amount" },
    { key: "visit", label: "Visit date" },
  ];
  const SCENARIOS = [
    { id: "clean", name: "No drift", what: "The layout the steps were recorded on." },
    { id: "popup", name: "Unexpected popup", what: "A 'Session timeout' dialog opens after the second field is filled." },
    { id: "swapbtn", name: "Buttons moved", what: "An update swaps Save and Clear." },
    { id: "order", name: "Field order changed", what: "Date of birth and Policy number swap places." },
    { id: "slow", name: "Slow load", what: "The form takes 0.5 s to appear after the window opens." },
    { id: "rename", name: "Label renamed", what: "'Policy number' becomes 'Member ID'." },
  ];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  let db = [];
  let appEl, statusEl, reportEl, logEl;

  function renderApp(sc) {
    const order = FIELDS.slice();
    if (sc === "order") { const i = 1, j = 2; [order[i], order[j]] = [order[j], order[i]]; }
    const label = (f) => (sc === "rename" && f.key === "policy" ? "Member ID" : f.label);
    const buttons = sc === "swapbtn" ? ["clear", "save"] : ["save", "clear"];
    appEl.innerHTML = `
      <div class="win">
        <div class="wtitle"><span>ClaimDesk 4.2 · New claim</span><span>_ □ ×</span></div>
        <div class="wbody">
          <div class="loading" ${sc === "slow" ? "" : 'style="display:none"'}>Loading form…</div>
          <form class="wform" ${sc === "slow" ? 'style="visibility:hidden"' : ""} autocomplete="off" onsubmit="return false">
            ${order.map((f) => `<label><span>${esc(label(f))}</span><input data-k="${f.key}" type="text"></label>`).join("")}
            <div class="wbtns">${buttons.map((b) => `<button type="button" data-b="${b}">${b === "save" ? "Save claim" : "Clear form"}</button>`).join("")}</div>
          </form>
        </div>
        <div class="modal" style="display:none"><div class="dlg"><div class="wtitle"><span>Session timeout</span><span>×</span></div><div class="dbody">Your session will expire in 2 minutes.<br><button type="button" data-ok>OK</button></div></div></div>
      </div>`;
    const form = appEl.querySelector(".wform");
    if (sc === "slow") setTimeout(() => { form.style.visibility = "visible"; appEl.querySelector(".loading").style.display = "none"; }, 500);
    let filled = 0;
    form.querySelectorAll("input").forEach((inp) => inp.addEventListener("input", () => {
      if (sc === "popup" && ++filled === 2) appEl.querySelector(".modal").style.display = "flex";
    }));
    appEl.querySelector("[data-ok]").onclick = () => (appEl.querySelector(".modal").style.display = "none");
    form.querySelector('[data-b="clear"]').onclick = () => form.querySelectorAll("input").forEach((i) => (i.value = ""));
    form.querySelector('[data-b="save"]').onclick = () => {
      const rec = {}; form.querySelectorAll("input").forEach((i) => (rec[i.dataset.k] = i.value));
      db.push(rec);
    };
  }

  // Bot 1: memorized coordinates, recorded once on the clean layout.
  let recording = null;
  function record() {
    renderApp("clean");
    const box = appEl.getBoundingClientRect();
    const at = (el) => { const r = el.getBoundingClientRect(); return { x: r.left - box.left + r.width / 2, y: r.top - box.top + r.height / 2 }; };
    recording = {
      fields: FIELDS.map((f) => ({ key: f.key, ...at(appEl.querySelector(`input[data-k="${f.key}"]`)) })),
      save: at(appEl.querySelector('[data-b="save"]')),
    };
  }
  function clickAt(p) {
    const box = appEl.getBoundingClientRect();
    return document.elementFromPoint(box.left + p.x, box.top + p.y);
  }
  async function memorizedBot(step) {
    for (const f of recording.fields) {
      await sleep(step);
      const el = clickAt(f);
      if (el && el.tagName === "INPUT") { el.focus(); el.value = EXPECTED[f.key]; el.dispatchEvent(new Event("input", { bubbles: true })); }
    }
    await sleep(step);
    const b = clickAt(recording.save);
    if (b && b.tagName === "BUTTON") b.click();
    return { note: "" };
  }

  // Bot 2: finds fields by label, waits for them, closes the one popup it knows, then reads back what was saved.
  async function anchoredBot(step) {
    const waitFor = async (fn, ms = 3000) => { const t0 = performance.now(); while (performance.now() - t0 < ms) { const v = fn(); if (v) return v; await sleep(50); } return null; };
    const closeKnownPopup = () => { const m = appEl.querySelector(".modal"); if (m && m.style.display !== "none" && /Session timeout/.test(m.textContent)) { m.querySelector("[data-ok]").click(); return true; } return false; };
    const byLabel = (text) => [...appEl.querySelectorAll(".wform label")].find((l) => l.offsetParent && getComputedStyle(l.closest("form")).visibility !== "hidden" && l.querySelector("span").textContent.trim() === text);
    const before = db.length;
    for (const f of FIELDS) {
      await sleep(step); closeKnownPopup();
      const lab = await waitFor(() => byLabel(f.label), 1500);
      if (!lab) return { stopped: `could not find the field "${f.label}", stopped without saving` };
      const inp = lab.querySelector("input"); inp.focus(); inp.value = EXPECTED[f.key]; inp.dispatchEvent(new Event("input", { bubbles: true }));
    }
    await sleep(step); closeKnownPopup();
    const save = [...appEl.querySelectorAll(".wbtns button")].find((b) => b.textContent.trim() === "Save claim");
    if (!save) return { stopped: "no Save button" };
    save.click();
    await sleep(step);
    const rec = db[db.length - 1];
    if (db.length === before || FIELDS.some((f) => rec[f.key] !== EXPECTED[f.key])) return { note: "read-back did not match" };
    return { note: "read back the saved claim: matches" };
  }

  function judge(before, res) {
    const added = db.slice(before);
    if (!added.length) return { finished: false, correct: false, cls: "safe", why: res.stopped || "nothing was saved" };
    const rec = added[added.length - 1];
    const wrong = FIELDS.filter((f) => rec[f.key] !== EXPECTED[f.key]).map((f) => `${f.label}: saved "${rec[f.key] || "(blank)"}"`);
    if (!wrong.length) return { finished: true, correct: true, cls: "pass", why: res.note || "" };
    return { finished: true, correct: false, cls: "bad", why: wrong.join("; ") };
  }

  async function runSuite(which) {
    const btns = document.querySelectorAll("#cd-run, #cd-run-one");
    btns.forEach((b) => (b.disabled = true));
    appEl.scrollIntoView({ block: "center", behavior: "instant" in document.documentElement.style ? "instant" : "auto" });
    await sleep(250);
    record();
    const results = [];
    const list = which ? SCENARIOS.filter((s) => s.id === which) : SCENARIOS;
    const step = which ? 260 : 90;
    for (const sc of list) {
      for (const [botName, bot] of [["Memorized steps", memorizedBot], ["Label-anchored", anchoredBot]]) {
        statusEl.textContent = `Running: ${sc.name} · ${botName}`;
        renderApp(sc.id);
        const before = db.length;
        const res = await bot(step);
        await sleep(step);
        results.push({ sc, botName, ...judge(before, res) });
        drawReport(results);
      }
    }
    statusEl.textContent = "Done. The app below shows the last run.";
    btns.forEach((b) => (b.disabled = false));
  }

  function drawReport(results) {
    const tally = (bot) => { const r = results.filter((x) => x.botName === bot); return { n: r.length, ok: r.filter((x) => x.cls === "pass").length, bad: r.filter((x) => x.cls === "bad").length, safe: r.filter((x) => x.cls === "safe").length }; };
    const a = tally("Memorized steps"), b = tally("Label-anchored");
    const pill = (r) => r.cls === "pass" ? '<span class="pill good">correct</span>' : r.cls === "bad" ? '<span class="pill bad">saved wrong data</span>' : '<span class="pill warn">did not finish</span>';
    reportEl.innerHTML = `
      <div class="grid2" style="margin-bottom:12px">
        <div class="card"><div class="label">Memorized steps</div><div class="stat">${a.ok}/${a.n} <small>correct</small></div><div class="note">${a.bad} saved wrong data · ${a.safe} did not finish</div></div>
        <div class="card"><div class="label">Label-anchored, knows the popup</div><div class="stat">${b.ok}/${b.n} <small>correct</small></div><div class="note">${b.bad} saved wrong data · ${b.safe} did not finish</div></div>
      </div>
      <div class="tablewrap"><table><tr><th>Drift</th><th>Bot</th><th>Result</th><th>Detail</th></tr>
      ${results.map((r) => `<tr><td><b>${esc(r.sc.name)}</b><div class="note small">${esc(r.sc.what)}</div></td><td>${esc(r.botName)}</td><td>${pill(r)}</td><td class="small">${esc(r.why)}</td></tr>`).join("")}
      </table></div>`;
  }

  window.addEventListener("DOMContentLoaded", () => {
    appEl = document.getElementById("cd-app"); statusEl = document.getElementById("cd-status"); reportEl = document.getElementById("cd-report");
    const sel = document.getElementById("cd-sc");
    sel.innerHTML = SCENARIOS.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join("");
    sel.onchange = () => renderApp(sel.value);
    renderApp("clean");
    document.getElementById("cd-run").onclick = () => runSuite(null);
    document.getElementById("cd-run-one").onclick = () => runSuite(sel.value);
  });
})();
