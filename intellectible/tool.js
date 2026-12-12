/* Solicitation requirement test set (demo). A short synthetic solicitation (sections C, L and M) and one amendment
   are generated from a structured list of requirements, page limits and evaluation criteria; the gold list is
   computed by applying the amendment. A scorer checks any release's requirement list for missed, invented,
   deleted, stale (pre-amendment) and wrong values, and marks the ones that can get a proposal set aside.
   The agency, numbers and text are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const SOL = "99-26-R-0042";
  // kind, value, sentence template, and whether a slip here can get the proposal rejected unread
  const Rq = (ref, kind, value, say, fatal) => ({ ref, kind, value, say, fatal: !!fatal });
  const BASE = [
    Rq("C.5", "requirement", "300 dpi", (v) => "The contractor shall scan approximately 2.4 million pages per year at a minimum resolution of " + v + " and deliver searchable PDF/A files."),
    Rq("L.2.1", "page limit", 25, (v) => "The technical volume shall not exceed " + v + " pages. Pages beyond the limit will not be evaluated.", true),
    Rq("L.2.2", "page limit", 10, (v) => "The past performance volume shall not exceed " + v + " pages.", true),
    Rq("L.2.3", "format", "12 pt", (v) => "Text shall be no smaller than " + v + " with one-inch margins.", true),
    Rq("L.3.1", "deadline", "2027-02-12 14:00", (v) => "Proposals are due " + v + " Eastern time. Late proposals will not be considered.", true),
    Rq("L.3.2", "submission", "portal", (v) => "Proposals shall be submitted through the agency " + v + "; emailed proposals will not be accepted.", true),
    Rq("L.4.1", "requirement", 3, (v) => "The offeror shall provide " + v + " past performance references for work performed within the last five years."),
    Rq("L.4.2", "requirement", "quality control plan", (v) => "The offeror shall describe its " + v + "."),
    Rq("L.4.3", "requirement", "PMP", (v) => "The proposed project manager shall hold a current " + v + " certification."),
    Rq("L.4.4", "requirement", "SAM registration", (v) => "The offeror shall have an active " + v + " at the time of submission.", true),
    Rq("M.1", "evaluation", "Technical > Past performance > Price", () => "Technical approach is more important than past performance, which is more important than price."),
    Rq("M.2", "evaluation", "best value tradeoff", (v) => "Award will be made on a " + v + " basis."),
  ];
  const AMEND = [
    { op: "change", ref: "L.2.1", value: 20 },
    { op: "change", ref: "L.3.1", value: "2027-02-26 14:00" },
    { op: "delete", ref: "L.4.3" },
    { op: "add", req: Rq("L.4.5", "page limit", 5, (v) => "The offeror shall submit a transition plan not exceeding " + v + " pages.", true) },
    { op: "change", ref: "M.1", value: "Technical = Past performance > Price", say: () => "Technical approach and past performance are equally important, and together more important than price." },
  ];
  function apply(base, am) {
    let list = base.map((r) => ({ ...r, original: r.value }));
    for (const a of am) {
      if (a.op === "delete") list = list.filter((r) => r.ref !== a.ref);
      if (a.op === "add") list.push({ ...a.req, added: true });
      if (a.op === "change") list = list.map((r) => (r.ref === a.ref ? { ...r, value: a.value, say: a.say || r.say, changed: true } : r));
    }
    return list;
  }
  const GOLD = apply(BASE, AMEND);
  const DELETED = AMEND.filter((a) => a.op === "delete").map((a) => a.ref);
  const X = (ref, kind, value) => ({ ref, kind, value });
  const RELEASES = {
    "Extractor v1 (synthetic)": [
      X("L.2.1", "page limit", 25), X("L.2.2", "page limit", 10), X("L.2.3", "format", "12 pt"), X("L.2.4", "page limit", 2),
      X("L.3.1", "deadline", "2027-02-12 14:00"), X("L.3.2", "submission", "portal"), X("L.4.1", "requirement", 3), X("L.4.2", "requirement", "quality control plan"),
      X("L.4.3", "requirement", "PMP"), X("L.4.4", "requirement", "SAM registration"), X("M.1", "evaluation", "Technical > Past performance > Price"), X("M.2", "evaluation", "best value tradeoff"),
    ],
    "Extractor v2 (synthetic)": [
      X("C.5", "requirement", "300 dpi"), X("L.2.1", "page limit", 20), X("L.2.2", "page limit", 20), X("L.2.3", "format", "12 pt"),
      X("L.3.1", "deadline", "2027-02-26 14:00"), X("L.3.2", "submission", "portal"), X("L.4.1", "requirement", 3), X("L.4.2", "requirement", "quality control plan"),
      X("L.4.4", "requirement", "SAM registration"), X("L.4.5", "page limit", 5), X("M.1", "evaluation", "Technical = Past performance > Price"), X("M.2", "evaluation", "best value tradeoff"),
    ],
  };
  const nv = (v) => (typeof v === "number" || /^\s*\d+(\.\d+)?\s*$/.test(String(v)) ? String(+v) : String(v == null ? "" : v).toLowerCase().replace(/[^a-z0-9=>:.-]+/g, " ").trim());
  function score(rel) {
    const by = {}; rel.forEach((x) => (by[x.ref] = by[x.ref] || []).push(x));
    const rows = GOLD.map((g) => { const x = (by[g.ref] || [])[0]; if (!x) return { g, st: "missed" };
      if (nv(x.value) === nv(g.value)) return { g, x, st: "right" };
      if (g.changed && nv(x.value) === nv(g.original)) return { g, x, st: "stale" };
      return { g, x, st: "wrong value" }; });
    const extras = rel.filter((x) => !GOLD.some((g) => g.ref === x.ref)).map((x) => ({ x, st: DELETED.includes(x.ref) ? "deleted by amendment" : BASE.some((b) => b.ref === x.ref) ? "not a requirement" : "invented" }));
    const c = (s) => rows.filter((r) => r.st === s).length;
    return { rows, extras, right: c("right"), missed: c("missed"), stale: c("stale"), wrong: c("wrong value"), fatal: rows.filter((r) => r.st !== "right" && r.g.fatal).length + extras.filter((e) => e.x.kind === "page limit" || e.x.kind === "requirement").length };
  }
  const PILL = { right: "good", missed: "bad", stale: "bad", "wrong value": "bad" };
  window.addEventListener("DOMContentLoaded", () => {
    const sec = (L) => ({ C: "Section C · Statement of work", L: "Section L · Instructions to offerors", M: "Section M · Evaluation" }[L]);
    document.getElementById("in-doc").innerHTML = `<div class="grid2"><div class="card"><div class="label">Solicitation ${SOL} (synthetic): records digitisation services</div>${["C", "L", "M"].map((L) => `<div class="small" style="margin-top:8px"><b>${sec(L)}</b></div>${BASE.filter((r) => r.ref[0] === L).map((r) => `<div class="small"><span class="mono note">${r.ref}</span> ${esc(r.say(r.value))}</div>`).join("")}`).join("")}</div>
      <div class="card"><div class="label">Amendment 0001</div>${AMEND.map((a, i) => `<div class="small" style="margin-bottom:6px"><span class="mono note">${i + 1}.</span> ${a.op === "delete" ? `Paragraph ${a.ref} is deleted in its entirety.` : a.op === "add" ? `Add paragraph ${a.req.ref}: “${esc(a.req.say(a.req.value))}”` : `Paragraph ${a.ref} is revised to read: “${esc((a.say || BASE.find((b) => b.ref === a.ref).say)(a.value))}”`}</div>`).join("")}
      <div class="note">All other terms remain unchanged.</div></div></div>
      <div class="label" style="margin-top:12px">Gold list after the amendment (computed)</div><div class="tablewrap"><table><tr><th>Ref</th><th>Kind</th><th>Value</th><th></th></tr>${GOLD.map((g) => `<tr><td class="mono">${g.ref}</td><td>${g.kind}</td><td class="mono">${esc(g.value)}</td><td>${g.changed ? `<span class="pill warn">changed from ${esc(g.original)}</span>` : g.added ? '<span class="pill info">added</span>' : ""} ${g.fatal ? '<span class="pill bad">can disqualify</span>' : ""}</td></tr>`).join("")}</table></div>
      <div class="note" style="margin-top:6px">Deleted by the amendment: ${DELETED.join(", ")}.</div>`;
    const tabs = document.getElementById("in-tabs"), ta = document.getElementById("in-ta"), out = document.getElementById("in-out");
    const names = Object.keys(RELEASES); let cur = names[0];
    const draw = () => { tabs.innerHTML = names.map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
      tabs.querySelectorAll("button").forEach((b) => (b.onclick = () => { cur = b.dataset.n; ta.value = JSON.stringify(RELEASES[cur], null, 1); draw(); run(); })); };
    const run = () => {
      let rel; try { rel = JSON.parse(ta.value); if (!Array.isArray(rel)) throw new Error("expected a JSON array of {ref, kind, value}"); } catch (e) { out.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
      const s = score(rel);
      out.innerHTML = `<div class="grid3" style="margin-top:14px"><div class="card"><div class="label">Requirements right</div><div class="stat">${s.right}/${GOLD.length}</div><div class="note">${s.missed} missed · ${s.stale} stale · ${s.wrong} wrong value</div></div>
        <div class="card"><div class="label">Invented or deleted</div><div class="stat" style="color:${s.extras.length ? "var(--bad)" : "var(--good)"}">${s.extras.length}</div><div class="note">Entries the proposal team would plan around for nothing.</div></div>
        <div class="card"><div class="label">Disqualification risks</div><div class="stat" style="color:${s.fatal ? "var(--bad)" : "var(--good)"}">${s.fatal}</div><div class="note">Errors on page limits, format, deadline, submission method or registration, plus invented page limits or requirements.</div></div></div>
        <div class="tablewrap" style="margin-top:14px"><table><tr><th>Ref</th><th>Gold value</th><th>Release value</th><th>Result</th></tr>${s.rows.map((r) => `<tr><td class="mono">${r.g.ref}</td><td class="mono">${esc(r.g.value)}</td><td class="mono">${r.x ? esc(r.x.value) : ""}</td><td><span class="pill ${PILL[r.st]}">${r.st}</span>${r.st === "stale" ? ' <span class="note small">pre-amendment value</span>' : ""}${r.st !== "right" && r.g.fatal ? ' <span class="pill bad">can disqualify</span>' : ""}</td></tr>`).join("")}
        ${s.extras.map((e) => `<tr><td class="mono">${esc(e.x.ref)}</td><td class="note">none</td><td class="mono">${esc(e.x.value)}</td><td><span class="pill warn">${e.st}</span></td></tr>`).join("")}</table></div>`;
    };
    ta.value = JSON.stringify(RELEASES[cur], null, 1); draw(); run(); document.getElementById("in-go").onclick = run;
  });
})();
