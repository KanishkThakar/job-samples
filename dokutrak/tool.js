/* Wrong-file flagging test set (demo). Invented client document requests with twelve sample uploads and hard cases
   planted on purpose: the right document for the wrong period, a cropped ID, a missing page, rotated scans, two files
   merged into one, and correct files with useless names. Each upload is described by the fields read from it
   (synthetic, no real files) and marked by hand as accept or flag with the reason. Each checker release applies its
   own rules; the tool reports missed problems, false flags and wrong reasons by document type. All clients, firms,
   accounts and files are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);

  // req: what the firm asked for. got: what was read from the upload. gold: hand-marked decision and reason code.
  const UPLOADS = [
    { id: "U1", client: "Marlo Fenwick", file: "statement_oct_2026.pdf", req: { type: "bank statement", account: "9012", period: "2026-10", pages: 2 },
      got: { types: ["bank statement"], account: "9012", period: "2026-10", pages: 2, rotation: 0, corners: 4 }, gold: { d: "accept" }, tag: "plain" },
    { id: "U2", client: "Marlo Fenwick", file: "statement_2026.pdf", req: { type: "bank statement", account: "9012", period: "2026-10", pages: 2 },
      got: { types: ["bank statement"], account: "9012", period: "2026-09", pages: 2, rotation: 0, corners: 4 }, gold: { d: "flag", why: "period" }, tag: "right document, wrong period" },
    { id: "U3", client: "Ysolde Parrow", file: "bank.pdf", req: { type: "bank statement", account: "3307", period: "2026-11", pages: 1 },
      got: { types: ["bank statement"], account: "4471", period: "2026-11", pages: 1, rotation: 0, corners: 4 }, gold: { d: "flag", why: "account" }, tag: "right document, wrong account" },
    { id: "U4", client: "Ysolde Parrow", file: "passport.jpg", req: { type: "passport", pages: 1 },
      got: { types: ["passport"], pages: 1, rotation: 0, corners: 3 }, gold: { d: "flag", why: "cropped" }, tag: "cropped ID" },
    { id: "U5", client: "Teodor Brisk", file: "IMG_4032.jpg", req: { type: "passport", pages: 1 },
      got: { types: ["passport"], pages: 1, rotation: 0, corners: 4 }, gold: { d: "accept" }, tag: "useless file name" },
    { id: "U6", client: "Teodor Brisk", file: "tax_return_2025.pdf", req: { type: "tax form", period: "2025", pages: 2 },
      got: { types: ["tax form"], period: "2025", pages: 1, rotation: 0, corners: 4 }, gold: { d: "flag", why: "pages" }, tag: "missing page" },
    { id: "U7", client: "Hanne Ostrow", file: "taxform_2025.pdf", req: { type: "tax form", period: "2025", pages: 2 },
      got: { types: ["tax form"], period: "2025", pages: 2, rotation: 90, corners: 4 }, gold: { d: "accept" }, tag: "rotated scan" },
    { id: "U8", client: "Hanne Ostrow", file: "payslip_nov.pdf", req: { type: "payslip", period: "2026-11", pages: 1 },
      got: { types: ["payslip", "bank statement"], period: "2026-11", pages: 3, rotation: 0, corners: 4 }, gold: { d: "flag", why: "merged" }, tag: "two files merged into one" },
    { id: "U9", client: "Quill Amberley", file: "scan (1).jpg", req: { type: "utility bill", period: "2026-11", pages: 1 },
      got: { types: ["utility bill"], period: "2026-11", pages: 1, rotation: 0, corners: 4 }, gold: { d: "accept" }, tag: "useless file name" },
    { id: "U10", client: "Quill Amberley", file: "tax_return.pdf", req: { type: "tax form", period: "2025", pages: 2 },
      got: { types: ["tax form"], period: "2024", pages: 2, rotation: 0, corners: 4 }, gold: { d: "flag", why: "period" }, tag: "right document, wrong period" },
    { id: "U11", client: "Ines Corvall", file: "passport_ines.png", req: { type: "passport", pages: 1 },
      got: { types: ["passport"], pages: 1, rotation: 0, corners: 4 }, gold: { d: "accept" }, tag: "plain" },
    { id: "U12", client: "Ines Corvall", file: "Fwd scan statement.pdf", req: { type: "bank statement", account: "5520", period: "2026-11", pages: 3 },
      got: { types: ["bank statement"], account: "5520", period: "2026-11", pages: 3, rotation: 180, corners: 4 }, gold: { d: "accept" }, tag: "rotated scan" }
  ];
  const TYPES = ["bank statement", "passport", "tax form", "payslip", "utility bill"];
  const REASON = { type: "wrong document type", account: "wrong account", period: "wrong period", cropped: "ID cropped, corner missing", pages: "page missing",
    merged: "two documents merged into one file", rotated: "scan is rotated", name: "file name does not say what it is" };
  const OPTIONS = {
    period: [["on", "check the period"], ["off", "skip the period check"]],
    account: [["on", "check the account number"], ["off", "skip the account check"]],
    crop: [["on", "flag IDs with a corner missing"], ["off", "skip the crop check"]],
    pages: [["on", "count pages against the request"], ["off", "skip the page count"]],
    merged: [["on", "flag files holding two documents"], ["off", "skip the merge check"]],
    rotation: [["fix", "turn rotated scans upright"], ["flag", "flag rotated scans"]],
    name: [["ignore", "ignore the file name"], ["flag", "flag unclear file names"]]
  };
  const LABEL = { period: "Period", account: "Account", crop: "Cropped ID", pages: "Pages", merged: "Merged files", rotation: "Rotation", name: "File name" };
  const RELEASES = {
    "Release A": { period: "off", account: "on", crop: "on", pages: "on", merged: "on", rotation: "flag", name: "flag" },
    "Release B": { period: "on", account: "on", crop: "off", pages: "on", merged: "off", rotation: "fix", name: "ignore" }
  };
  const custom = { period: "on", account: "on", crop: "on", pages: "on", merged: "on", rotation: "fix", name: "ignore" };
  const optsFor = (v) => (v === "Custom" ? custom : RELEASES[v]);

  function decide(u, o) {
    const r = u.req, g = u.got, why = [];
    if (!g.types.includes(r.type)) why.push("type");
    if (o.merged === "on" && g.types.length > 1) why.push("merged");
    if (o.account === "on" && r.account && g.account !== r.account) why.push("account");
    if (o.period === "on" && r.period && g.period !== r.period) why.push("period");
    if (o.crop === "on" && g.corners < 4) why.push("cropped");
    if (o.pages === "on" && g.pages < r.pages) why.push("pages");
    if (o.rotation === "flag" && g.rotation % 360 !== 0) why.push("rotated");
    if (o.name === "flag" && /^(img[_-]?\d+|scan|fwd|image|document|untitled)/i.test(u.file)) why.push("name");
    return { d: why.length ? "flag" : "accept", why };
  }
  function grade(u, out) {
    if (u.gold.d === "flag" && out.d === "accept") return "missed";
    if (u.gold.d === "accept" && out.d === "flag") return "false flag";
    if (u.gold.d === "flag" && !out.why.includes(u.gold.why)) return "wrong reason";
    return "right";
  }
  const runAll = (o) => UPLOADS.map((u) => { const out = decide(u, o); return { u, out, g: grade(u, out) }; });
  const API = { UPLOADS, RELEASES, custom, decide, grade, runAll, optsFor };
  if (typeof module === "object" && module) module.exports = API;

  let ver = "Release A", sel = "U2";
  const pill = (g) => (g === "right" ? "good" : g === "wrong reason" ? "warn" : "bad");
  function render() {
    $("dkx-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("dkx-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(optsFor(ver)), A = runAll(RELEASES["Release A"]);
    const c = (G, k) => G.filter((r) => r.g === k).length;
    const st = (label, val, cls, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${cls}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    const nFlag = UPLOADS.filter((u) => u.gold.d === "flag").length;
    $("dkx-stats").innerHTML = st("Uploads handled right", c(R, "right"), c(R, "right") === R.length ? "good" : "warn", "of " + R.length)
      + st("Missed problems", c(R, "missed"), c(R, "missed") ? "bad" : "good", "of " + nFlag + " uploads that need a flag")
      + st("False flags", c(R, "false flag"), c(R, "false flag") ? "bad" : "good", "of " + (R.length - nFlag) + " good uploads; wrong reason: " + c(R, "wrong reason"));
    const fixed = R.filter((r, i) => r.g === "right" && A[i].g !== "right").length, broke = R.filter((r, i) => r.g !== "right" && A[i].g === "right").length;
    $("dkx-reg").textContent = ver === "Release A" ? "Release A is the baseline." : `Against Release A: ${fixed} uploads fixed, ${broke} newly wrong.`;
    $("dkx-bytype").innerHTML = `<table style="min-width:560px"><thead><tr><th>Document type</th><th>Uploads</th><th>Should flag</th><th>Missed</th><th>False flags</th><th>Wrong reason</th></tr></thead><tbody>${TYPES.map((t) => {
      const G = R.filter((r) => r.u.req.type === t), b = (x) => (x ? `<span class="pill bad">${x}</span>` : "0");
      return `<tr><td>${t}</td><td>${G.length}</td><td>${G.filter((r) => r.u.gold.d === "flag").length}</td><td>${b(c(G, "missed"))}</td><td>${b(c(G, "false flag"))}</td><td>${b(c(G, "wrong reason"))}</td></tr>`;
    }).join("")}</tbody></table>`;
    $("dkx-list").innerHTML = R.map((r) => `<button class="case ${r.g === "right" ? "pass" : "fail"}" data-u="${r.u.id}" style="display:block;width:100%;text-align:left;cursor:pointer;font:inherit;color:#15171d${r.u.id === sel ? ";outline:2px solid #15171d" : ""}"><b>${r.u.id} ${esc(r.u.file)}</b><div class="meta">${esc(r.u.client)}: ${esc(r.u.req.type)}; ${esc(r.u.tag)}</div><span class="pill ${pill(r.g)}">${r.out.d}${r.g === "right" ? "" : ": " + r.g}</span></button>`).join("");
    const r = R.find((x) => x.u.id === sel), q = r.u.req, g = r.u.got, v = (x) => (x == null ? "none" : x);
    const rows = [["Document type", q.type, g.types.join(" + ")], ["Account", v(q.account), v(g.account)], ["Period", v(q.period), v(g.period)], ["Pages", q.pages, g.pages], ["Rotation", "upright", g.rotation + " degrees"], ["ID corners visible", q.type === "passport" ? "4" : "none", q.type === "passport" ? g.corners : "none"]];
    $("dkx-detail").innerHTML = `<div class="label">${r.u.id} ${esc(r.u.file)} from ${esc(r.u.client)}</div>
      <div class="tablewrap" style="min-width:0;overflow-x:auto"><table style="min-width:360px"><thead><tr><th>Field</th><th>Requested</th><th>Read from upload</th></tr></thead><tbody>${rows.map(([a, b, d]) => `<tr><td>${a}</td><td class="mono small">${esc(b)}</td><td class="mono small">${esc(d)}</td></tr>`).join("")}</tbody></table></div>
      <p class="small"><b>Marked by hand:</b> <span class="pill info">${r.u.gold.d}${r.u.gold.why ? ": " + REASON[r.u.gold.why] : ""}</span></p>
      <p class="small"><b>This release:</b> <span class="pill ${pill(r.g)}">${r.out.d}</span> ${r.out.why.length ? esc(r.out.why.map((w) => REASON[w]).join("; ")) : "no reason given"}</p>
      <p class="note">${r.g === "missed" ? "The problem went through: the client would not be asked for a new file." : r.g === "false flag" ? "A good file was flagged: the client would be asked again for something they already sent." : r.g === "wrong reason" ? "Flagged, but the request to the client would name the wrong problem." : "Matches the hand-marked decision."}</p>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("dkx-custom").innerHTML = `<div class="label">Build your own checker</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="dkx-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("dkx-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("dkx-list").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-u]"); if (b) { sel = b.getAttribute("data-u"); render(); } };
    Object.keys(OPTIONS).forEach((k) => ($("dkx-c-" + k).onchange = () => { custom[k] = $("dkx-c-" + k).value; render(); }));
    render();
  });
})();
