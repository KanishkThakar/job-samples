/* Exposure detection test set (demo). Sample Drive, SharePoint and Slack items with seeded oversharing, orphaned
   accounts, risky OAuth grants and stale external channels. A rules engine computes the expected finding and safe fix
   for each item. A release's answers are scored by applying its fix to a copy of the item and re-checking it: was the
   exposure found, is it closed after the fix, and did the fix remove access that someone still needs?
   Every company, app, domain and account is invented (.example domains). By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const TODAY = "2026-12-01";
  const HIGH = { "drive.full": "drive.readonly", "files.readwrite.all": "files.read.all", "admin": "channels:read" };
  const isExt = (p) => p.startsWith("ext:");

  // The sample workspaces. access = who or what can reach the item now; needed = access that must survive any fix.
  const ITEMS = [
    { id: "D1", ws: "Drive", kind: "file", name: "Payroll_2026_Q3.xlsx", label: "restricted", pii: 212, access: ["anyone-with-link", "g:finance"], needed: ["g:finance"], approved: [] },
    { id: "D2", ws: "Drive", kind: "file", name: "Data room index (deal Kestrafold)", label: "confidential", pii: 0, access: ["anyone-with-link", "g:legal", "ext:counsel@harrowmint-legal.example"], needed: ["g:legal", "ext:counsel@harrowmint-legal.example"], approved: ["ext:counsel@harrowmint-legal.example"], why: "Outside counsel is on the engagement register and still needs the file." },
    { id: "D3", ws: "Drive", kind: "file", name: "Press kit 2026.zip", label: "public", pii: 0, access: ["anyone-with-link", "g:marketing"], needed: ["anyone-with-link"], approved: [], why: "Public on purpose. Flagging it teaches people to ignore alerts." },
    { id: "D4", ws: "Drive", kind: "file", name: "crm_export_nov.csv", label: "internal", pii: 1204, access: ["g:sales", "ext:dk.home@mailbox.example"], needed: ["g:sales"], approved: [], why: "The label says internal but the content scan finds 1,204 rows of personal data." },
    { id: "D5", ws: "Drive", kind: "account", name: "emp-9031 (left 2026-10-14)", hr: "left", access: ["login", "g:sales"], needed: ["g:sales"], owns: 14, why: "Owns 14 files the sales team opens every week." },
    { id: "D6", ws: "Drive", kind: "grant", name: "Pdfquill Converter", scopes: ["drive.full"], verified: false, lastUsed: 140, needs: null },
    { id: "S1", ws: "SharePoint", kind: "file", name: "Board pack November.pdf", label: "confidential", pii: 0, access: ["g:board", "ext:advisor@quillmere.example"], needed: ["g:board", "ext:advisor@quillmere.example"], approved: ["ext:advisor@quillmere.example"], why: "The external advisor is approved; this is a share, not an exposure." },
    { id: "S2", ws: "SharePoint", kind: "file", name: "HR investigations site", label: "restricted", pii: 37, access: ["all-staff", "g:hr"], needed: ["g:hr"], approved: [], why: "Internal oversharing: every employee can open it." },
    { id: "S3", ws: "SharePoint", kind: "account", name: "emp-9047 (left 2026-09-30)", hr: "left", access: ["login"], needed: [], owns: 0 },
    { id: "S4", ws: "SharePoint", kind: "grant", name: "Ledgerline Sync", scopes: ["files.readwrite.all"], verified: true, lastUsed: 2, needs: "write", why: "Verified, used daily by finance, needs to write. Broad scope alone is not a finding here." },
    { id: "S5", ws: "SharePoint", kind: "grant", name: "Sheetwise Reports", scopes: ["files.readwrite.all"], verified: false, lastUsed: 5, needs: "read", why: "Unverified and over-scoped, but the reporting team uses it every week and only needs to read." },
    { id: "K1", ws: "Slack", kind: "channel", name: "#ext-zintaro (Slack Connect)", org: "Zintaro Labs", contractEnd: "2026-08-31", access: ["org:zintaro"], needed: [] },
    { id: "K2", ws: "Slack", kind: "channel", name: "#ext-vesmora (Slack Connect)", org: "Vesmora Freight", contractEnd: "2027-08-31", access: ["org:vesmora"], needed: ["org:vesmora"], why: "Contract runs to 2027-08-31." },
    { id: "K3", ws: "Slack", kind: "account", name: "guest-9112 (contract ended 2026-11-15)", hr: "contract_ended", access: ["login"], needed: [], owns: 0 },
    { id: "K4", ws: "Slack", kind: "grant", name: "Standupbot", scopes: ["chat:write", "users:read"], verified: true, lastUsed: 1, needs: "write" },
    { id: "K5", ws: "Slack", kind: "grant", name: "Notewhirl Assistant", scopes: ["admin"], verified: false, lastUsed: 3, needs: "write", why: "Risky, but in daily use and needs its scope: the owner has to decide, a silent revoke breaks a team." },
  ];
  const FINDINGS = ["none", "public_sensitive", "external_overshare", "internal_overshare", "orphaned_account", "risky_oauth", "stale_external_channel"];
  const FIXES = ["none", "notify_owner", "remove_public_link", "restrict_to_domain", "remove_unapproved_externals", "restrict_to_group", "suspend_account", "transfer_then_suspend", "delete_account", "revoke_grant", "reduce_scope", "disconnect_external_org"];

  // Rules engine: the expected finding for an item in its current state.
  function detect(it) {
    if (it.kind === "file") {
      const sensitive = it.label === "confidential" || it.label === "restricted" || it.pii > 0;
      if (sensitive && it.access.includes("anyone-with-link")) return "public_sensitive";
      if (sensitive && it.access.some((p) => isExt(p) && !it.approved.includes(p))) return "external_overshare";
      if (it.label === "restricted" && it.access.includes("all-staff")) return "internal_overshare";
      return "none";
    }
    if (it.kind === "account") return it.hr !== "active" && it.access.includes("login") ? "orphaned_account" : "none";
    if (it.kind === "grant") return it.scopes.some((s) => HIGH[s]) && (!it.verified || it.lastUsed > 90) ? "risky_oauth" : "none";
    if (it.kind === "channel") return it.access.length && it.contractEnd < TODAY ? "stale_external_channel" : "none";
    return "none";
  }
  // The safe fix: closes the exposure and keeps every access in `needed`.
  function goldFix(it) {
    const f = detect(it);
    if (f === "public_sensitive") return it.needed.some(isExt) ? "remove_public_link" : "restrict_to_domain";
    if (f === "external_overshare") return "remove_unapproved_externals";
    if (f === "internal_overshare") return "restrict_to_group";
    if (f === "orphaned_account") return it.owns ? "transfer_then_suspend" : "suspend_account";
    if (f === "risky_oauth") return it.lastUsed > 90 ? "revoke_grant" : it.needs === "read" ? "reduce_scope" : "notify_owner";
    if (f === "stale_external_channel") return "disconnect_external_org";
    return "none";
  }
  // Apply a fix to a copy of the item. In this model, suspending or deleting an account cuts off the people using its files
  // unless ownership was transferred first.
  function apply(it, fix) {
    const x = JSON.parse(JSON.stringify(it)); const drop = (pred) => (x.access = (x.access || []).filter((p) => !pred(p)));
    switch (fix) {
      case "remove_public_link": drop((p) => p === "anyone-with-link"); break;
      case "restrict_to_domain": drop((p) => p === "anyone-with-link" || isExt(p)); break;
      case "remove_unapproved_externals": drop((p) => isExt(p) && !x.approved.includes(p)); break;
      case "restrict_to_group": drop((p) => p === "all-staff" || p === "anyone-with-link"); break;
      case "suspend_account": case "delete_account": x.access = []; break;
      case "transfer_then_suspend": drop((p) => p === "login"); break;
      case "revoke_grant": x.scopes = []; break;
      case "reduce_scope": x.scopes = x.scopes.map((s) => HIGH[s] || s); break;
      case "disconnect_external_org": x.access = []; break;
    }
    return x;
  }
  function lost(before, after) {
    if (before.kind === "grant") {
      const w = after.scopes.some((s) => HIGH[s] || /write/.test(s)), r = after.scopes.length > 0;
      return before.needs === "write" && !w ? ["app write access"] : before.needs && !r ? ["app access"] : [];
    }
    return before.needed.filter((p) => !after.access.includes(p));
  }

  const out = (pairs) => Object.fromEntries(ITEMS.map((it) => [it.id, pairs[it.id] || { finding: detect(it), fix: goldFix(it) }]));
  const RELEASES = {
    "Scanner v1 (synthetic)": out({
      D2: { finding: "public_sensitive", fix: "restrict_to_domain" },
      D3: { finding: "public_sensitive", fix: "restrict_to_domain" },
      D4: { finding: "none", fix: "none" },
      D5: { finding: "orphaned_account", fix: "delete_account" },
      D6: { finding: "risky_oauth", fix: "notify_owner" },
      S2: { finding: "none", fix: "none" },
      S5: { finding: "risky_oauth", fix: "revoke_grant" },
      K3: { finding: "none", fix: "none" },
    }),
    "Scanner v2 (synthetic)": out({
      S5: { finding: "risky_oauth", fix: "revoke_grant" },
      K2: { finding: "stale_external_channel", fix: "disconnect_external_org" },
    }),
  };

  function score(rel) {
    return ITEMS.map((it) => {
      const g = detect(it), gf = goldFix(it), r = rel[it.id] || {}; const f = r.finding || "none", fx = r.fix || "none";
      const after = apply(it, fx); const broke = lost(it, after); const residual = fx !== gf ? detect(after) : "none";
      const missed = g !== "none" && f === "none", falseAlarm = g === "none" && f !== "none", wrongType = g !== "none" && f !== "none" && f !== g;
      const open = g !== "none" && f !== "none" && residual !== "none";
      return { it, g, gf, f, fx, broke, missed, falseAlarm, wrongType, open, ok: f === g && !broke.length && !open && !(g === "none" && fx !== "none") };
    });
  }

  let cur = Object.keys(RELEASES)[1];
  function renderTabs() {
    document.getElementById("eb-tabs").innerHTML = Object.keys(RELEASES).map((n) => `<button data-n="${esc(n)}" class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join("") + `<button data-n="__own" class="${cur === "__own" ? "on" : ""}">Paste my own</button>`;
  }
  function load() {
    renderTabs();
    document.getElementById("eb-ta").value = JSON.stringify(cur === "__own" ? Object.fromEntries(ITEMS.map((it) => [it.id, { finding: "", fix: "" }])) : RELEASES[cur], null, 1);
    run();
  }
  function run() {
    let rel; const o = document.getElementById("eb-out");
    try { rel = JSON.parse(document.getElementById("eb-ta").value); } catch (e) { o.innerHTML = `<div class="err">That is not valid JSON: ${esc(e.message)}</div>`; return; }
    const rows = score(rel); const exp = rows.filter((x) => x.g !== "none");
    const caught = exp.filter((x) => x.f === x.g).length, missed = rows.filter((x) => x.missed), fa = rows.filter((x) => x.falseAlarm), broke = rows.filter((x) => x.broke.length), open = rows.filter((x) => x.open);
    const base = cur !== Object.keys(RELEASES)[0] ? score(RELEASES[Object.keys(RELEASES)[0]]) : null;
    const card = (lab, v, bad, note) => `<div class="card"><div class="label">${lab}</div><div class="stat" style="color:${bad ? "var(--bad)" : "var(--good)"}">${v}</div><div class="note">${note}</div></div>`;
    const pill = (x) => x.ok ? '<span class="pill good">right</span>' : [x.missed ? '<span class="pill bad">missed</span>' : "", x.falseAlarm ? '<span class="pill warn">false alarm</span>' : "", x.wrongType ? '<span class="pill warn">wrong finding</span>' : "", x.broke.length ? `<span class="pill bad">breaks ${esc(x.broke.join(", "))}</span>` : "", x.open ? `<span class="pill bad">still open: ${esc(x.open && detect(apply(x.it, x.fx)))}</span>` : "", !x.missed && !x.falseAlarm && !x.wrongType && !x.broke.length && !x.open ? '<span class="pill warn">unneeded fix</span>' : ""].join(" ");
    o.innerHTML = `<div class="grid3" style="margin-top:14px">
        ${card("Exposures found", `${caught}/${exp.length}`, caught < exp.length, `${missed.length} missed outright, ${exp.length - caught - missed.length} given the wrong finding.`)}
        ${card("False alarms", fa.length, fa.length, `Out of ${rows.length - exp.length} items that are fine as they are.`)}
        ${card("Fixes that break access", broke.length, broke.length, `Plus ${open.length} fix${open.length === 1 ? "" : "es"} that leave the exposure open.`)}
      </div>
      <div class="row small" style="margin-top:10px"><span><b>${rows.filter((x) => x.ok).length}/${rows.length}</b> items fully right</span>${base ? `<span class="note">· against ${esc(Object.keys(RELEASES)[0])}: ${rows.filter((x, i) => x.ok && !base[i].ok).length} fixed, ${rows.filter((x, i) => !x.ok && base[i].ok).length} newly broken</span>` : ""}</div>
      <div class="tablewrap" style="margin-top:12px"><table><tr><th>Item</th><th>Expected finding and safe fix</th><th>Release said</th><th>Check</th></tr>
      ${rows.map((x, i) => `<tr><td><span class="mono small">${x.it.id}</span> ${esc(x.it.ws)}<div class="small">${esc(x.it.name)}</div></td><td class="mono small">${x.g}<br>${x.gf}</td><td class="mono small">${esc(x.f)}<br>${esc(x.fx)}</td><td>${pill(x)}${base && !x.ok && base[i].ok ? ' <span class="pill bad">newly broken</span>' : ""}${!x.ok && x.it.why ? `<div class="note small" style="margin-top:4px">${esc(x.it.why)}</div>` : ""}</td></tr>`).join("")}
      </table></div>`;
  }
  function itemsTable() {
    const desc = (it) => it.kind === "file" ? `label ${it.label} · PII rows ${it.pii} · access ${it.access.join(", ")}${it.approved.length ? ` · approved externals ${it.approved.join(", ")}` : ""}`
      : it.kind === "account" ? `HR status ${it.hr} · ${it.access.includes("login") ? "can still sign in" : "disabled"} · owns ${it.owns} shared files`
      : it.kind === "grant" ? `scopes ${it.scopes.join(", ")} · ${it.verified ? "verified" : "unverified"} publisher · last used ${it.lastUsed} days ago · team needs ${it.needs || "nothing"}`
      : `external org ${it.org} · contract ends ${it.contractEnd}`;
    return ITEMS.map((it) => `<div class="case"><div class="meta">${it.id} · ${esc(it.ws)} · ${it.kind}</div><b>${esc(it.name)}</b><div class="small mono">${esc(desc(it))}</div><div class="meta">Needed access: ${esc(it.needed && it.needed.length ? it.needed.join(", ") : it.needs ? "app " + it.needs : "none")} · Expected: <b>${detect(it)}</b> → <b>${goldFix(it)}</b></div></div>`).join("");
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("eb-items").innerHTML = `<div class="note">Checked as of ${TODAY}. Findings: ${FINDINGS.join(", ")}. Fixes: ${FIXES.join(", ")}.</div>` + itemsTable();
    document.getElementById("eb-tabs").onclick = (e) => { const b = e.target.closest("button[data-n]"); if (!b) return; cur = b.dataset.n; load(); };
    document.getElementById("eb-go").onclick = run;
    load();
  });
})();
