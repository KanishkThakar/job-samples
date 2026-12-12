/* Walkthrough to task test set (demo). Two synthetic screen walkthroughs of an invented invoicing app, each a list
   of frames (mock screenshots) and timed narration, with the ten tasks the speaker intended and the frame each
   refers to. A checker matches any release's task list to them and reports missed, merged and invented tasks and
   tasks tied to the wrong screenshot, including a request made about an earlier screen while a later one is
   showing. App, screens and narration are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const WALKS = {
    W1: { title: "Invoices area", frames: {
        F1: { at: "00:00", screen: "Invoice list", parts: ["Status filter: Overdue ▾", "Amount ↓ 1,000 · 200 · 75", "Row: INV-9012"] },
        F2: { at: "00:28", screen: "Invoice detail", parts: ["Customer: (no email)", "Issue date · ... · Due date", "[Send]"] },
        F3: { at: "00:49", screen: "Settings · Branding", parts: ["Logo: logo.png (2.6 MB)", "[Upload] (nothing happens)"] } },
      say: [["00:04", "On the invoice list, the status filter resets every time I go back from an invoice. It should remember what I picked."],
        ["00:15", "Also the amount column is sorted as text, so 1,000 comes before 200."],
        ["00:31", "In the invoice detail, the Send button should be disabled until a customer email is set."],
        ["00:40", "And move the due date next to the issue date."],
        ["00:52", "Here in settings, the logo upload fails silently for PNG files over 2 MB; show an error."],
        ["01:05", "That's it for now."]] },
    W2: { title: "Onboarding", frames: {
        G1: { at: "00:00", screen: "Sign up", parts: ["Password ••••", "(rules shown only after an error)", "☐ I agree to the terms and cond…"] },
        G2: { at: "00:11", screen: "Company details", parts: ["VAT number: GB 999 9999 73", "Country: Afghanistan ▾"] },
        G3: { at: "00:30", screen: "Invite your team", parts: ["Email 1 · Email 2 · Email 3", "(Skip is below the fold)"] } },
      say: [["00:03", "The password rule text only appears after you fail. Show it under the field from the start."],
        ["00:14", "The VAT number field should accept spaces and strip them."],
        ["00:20", "And the country dropdown should default to the browser's country."],
        ["00:33", "Let me skip inviting the team; right now Skip is hidden below the fold. Move it up."],
        ["00:41", "Oh, and back on the sign-up screen, the terms checkbox label is cut off on mobile."]] },
  };
  const T = (id, w, text, frame, kw, note) => ({ id, w, text, frame, kw, note });
  const GOLD = [
    T("T1", "W1", "Keep the status filter when returning to the invoice list", "F1", ["status", "filter", "remember", "keep", "return"]),
    T("T2", "W1", "Sort the amount column numerically", "F1", ["amount", "column", "sort", "numeric"]),
    T("T3", "W1", "Disable Send until the customer email is set", "F2", ["send", "disable", "email", "customer"]),
    T("T4", "W1", "Move the due date next to the issue date", "F2", ["due date", "issue date", "move"]),
    T("T5", "W1", "Show an error when a logo upload over 2 MB fails", "F3", ["logo", "upload", "error", "2 mb"]),
    T("T6", "W2", "Show the password rules under the field from the start", "G1", ["password", "rule", "start"]),
    T("T7", "W2", "Accept spaces in the VAT number and strip them", "G2", ["vat", "space", "strip"]),
    T("T8", "W2", "Default the country dropdown to the browser's country", "G2", ["country", "dropdown", "default"]),
    T("T9", "W2", "Move Skip above the fold on the invite step", "G3", ["skip", "invit", "fold", "hidden"]),
    T("T10", "W2", "Fix the cut-off terms checkbox label on mobile", "G1", ["terms", "checkbox", "label", "mobile"], "Said while the invite screen was showing, but it is about the sign-up screen."),
  ];
  const X = (walkthrough, task, frame) => ({ walkthrough, task, frame });
  const RELEASES = {
    "Task extractor v1 (synthetic)": [
      X("W1", "Remember the status filter and sort amounts numerically", "F1"),
      X("W1", "Disable Send until customer email is set", "F2"),
      X("W1", "Move due date next to issue date", "F3"),
      X("W1", "Show an error for logo uploads over 2 MB", "F3"),
      X("W1", "Add an export to CSV button to the invoice list", "F1"),
      X("W2", "Show password rules under the field from the start", "G1"),
      X("W2", "VAT field should accept and strip spaces", "G2"),
      X("W2", "Move the Skip button on the invite step above the fold", "G3"),
      X("W2", "Fix cut-off terms checkbox label on mobile", "G3"),
    ],
    "Task extractor v2 (synthetic)": [
      X("W1", "Remember the status filter when going back to the list", "F1"),
      X("W1", "Sort the amount column as numbers", "F1"),
      X("W1", "Disable Send until customer email is set", "F2"),
      X("W1", "Move due date next to issue date", "F2"),
      X("W1", "Show an error for logo uploads over 2 MB", "F3"),
      X("W2", "Show password rules under the field from the start", "G1"),
      X("W2", "Strip spaces from the VAT number and default the country dropdown", "G2"),
      X("W2", "Move the Skip button on the invite step above the fold", "G3"),
      X("W2", "Fix cut-off terms checkbox label on mobile", "G3"),
    ],
  };
  const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ");
  const hits = (text, g) => g.kw.filter((k) => norm(text).includes(k)).length;
  function score(rel) {
    const items = rel.map((x, i) => ({ x, i, m: GOLD.filter((g) => g.w === x.walkthrough && hits(x.task, g) >= 2) }));
    const owner = {}, out = [];
    items.forEach((it) => {
      if (!it.m.length) { out.push({ ...it, kind: "invented" }); return; }
      if (it.m.length > 1) { it.m.forEach((g) => (owner[g.id] = owner[g.id] || it)); out.push({ ...it, kind: "merged" }); return; }
      const g = it.m[0]; if (owner[g.id]) { out.push({ ...it, kind: "duplicate", g }); return; }
      owner[g.id] = it; out.push({ ...it, kind: it.x.frame === g.frame ? "right" : "wrong frame", g });
    });
    const missed = GOLD.filter((g) => !owner[g.id]);
    const c = (k) => out.filter((o) => o.kind === k);
    return { out, missed, right: c("right"), merged: c("merged"), invented: c("invented"), wrongFrame: c("wrong frame"), dup: c("duplicate"), mergedGold: c("merged").reduce((s, o) => s + o.m.length, 0) };
  }
  const shot = (w, f, cls) => { const F = WALKS[w] && WALKS[w].frames[f]; if (!F) return `<div class="mo-shot ${cls || ""}"><div class="mo-bar">${esc(f)} · no such frame</div></div>`;
    return `<div class="mo-shot ${cls || ""}"><div class="mo-bar"><b>${f}</b> ${F.at} · ${esc(F.screen)}</div>${F.parts.map((p) => `<div class="mo-part">${esc(p)}</div>`).join("")}</div>`; };
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("mo-walks").innerHTML = Object.entries(WALKS).map(([w, W]) => `<div class="card" style="margin-bottom:12px"><div class="label">${w} · ${esc(W.title)}</div>
      <div class="mo-strip">${Object.keys(W.frames).map((f) => shot(w, f)).join("")}</div>
      <div style="margin-top:8px">${W.say.map(([t, s]) => `<div class="small"><span class="mono note">${t}</span> ${esc(s)}</div>`).join("")}</div>
      <details style="margin-top:8px"><summary class="small">Intended tasks (gold)</summary>${GOLD.filter((g) => g.w === w).map((g) => `<div class="small"><span class="mono">${g.id}</span> ${esc(g.text)} · <span class="pill info">${g.frame}</span>${g.note ? ` <span class="note">${esc(g.note)}</span>` : ""}</div>`).join("")}</details></div>`).join("");
    const tabs = document.getElementById("mo-tabs"), ta = document.getElementById("mo-ta"), out = document.getElementById("mo-out");
    const names = Object.keys(RELEASES); let cur = names[0];
    const draw = () => { tabs.innerHTML = names.map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
      tabs.querySelectorAll("button").forEach((b) => (b.onclick = () => { cur = b.dataset.n; ta.value = JSON.stringify(RELEASES[cur], null, 1); draw(); run(); })); };
    const run = () => {
      let rel; try { rel = JSON.parse(ta.value); if (!Array.isArray(rel)) throw new Error("expected a JSON array of {walkthrough, task, frame}"); } catch (e) { out.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
      const s = score(rel); const card = (l, v, n, bad) => `<div class="card"><div class="label">${l}</div><div class="stat" style="color:${bad ? (v ? "var(--bad)" : "var(--good)") : "inherit"}">${v}${n !== undefined ? `<small>/${n}</small>` : ""}</div></div>`;
      out.innerHTML = `<div class="row" style="margin-top:14px;align-items:stretch">${card("Tasks right, with the right frame", s.right.length, GOLD.length)}${card("Missed", s.missed.length, undefined, 1)}${card("Merged", s.merged.length, undefined, 1)}${card("Invented", s.invented.length, undefined, 1)}${card("Wrong screenshot", s.wrongFrame.length, undefined, 1)}</div>
        <div style="margin-top:14px">${s.out.filter((o) => o.kind !== "right").map((o) => `<div class="case fail"><div class="meta">${esc(o.x.walkthrough)} · release task ${o.i + 1} <span class="pill ${o.kind === "wrong frame" ? "warn" : "bad"}">${o.kind}</span></div><div><b>${esc(o.x.task)}</b> · frame ${esc(o.x.frame)}</div>
          ${o.kind === "merged" ? `<div class="small">Covers ${o.m.length} intended tasks: ${o.m.map((g) => `${g.id} “${esc(g.text)}”`).join("; ")}. A coding agent gets one ticket for two changes.</div>` : ""}
          ${o.kind === "invented" ? `<div class="small">Nothing in the narration asks for this.</div>` : ""}
          ${o.kind === "duplicate" ? `<div class="small">Second task for ${o.g.id}.</div>` : ""}
          ${o.kind === "wrong frame" ? `<div class="small">Should point at ${o.g.frame}.${o.g.note ? " " + esc(o.g.note) : ""}</div><div class="mo-strip" style="margin-top:6px">${shot(o.x.walkthrough, o.x.frame, "bad")}${shot(o.g.w, o.g.frame, "good")}</div>` : ""}</div>`).join("")}
        ${s.missed.map((g) => `<div class="case fail"><div class="meta">${g.w} · ${g.id} <span class="pill bad">missed</span></div><div>${esc(g.text)} · frame ${g.frame}</div></div>`).join("")}
        ${s.right.length ? `<div class="small" style="margin-top:8px">${s.right.map((o) => `<span class="pill good">${o.g.id}</span>`).join(" ")} right</div>` : ""}</div>`;
    };
    ta.value = JSON.stringify(RELEASES[cur], null, 1); draw(); run(); document.getElementById("mo-go").onclick = run;
  });
})();
