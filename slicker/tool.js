/* Failed payment test set (demo). Twelve synthetic subscription payment logs across two providers (one with string
   decline codes, one with ISO 8583 numeric response codes), with card updates, closed cards, retries and a duplicate
   webhook. A small retry policy works out the correct reason and next action for each, and two synthetic releases
   are scored field by field with the shared scorer. Customers, cards, dates and the policy are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // Decline codes -> reason category. Provider A: string codes; Provider B: ISO 8583 response codes.
  const CODES = {
    A: { insufficient_funds: "insufficient funds", lost_card: "card lost or stolen", stolen_card: "card lost or stolen", expired_card: "card expired", do_not_honor: "generic decline", generic_decline: "generic decline", processing_error: "issuer unavailable", authentication_required: "authentication needed" },
    B: { "51": "insufficient funds", "41": "card lost or stolen", "43": "card lost or stolen", "54": "card expired", "05": "generic decline", "14": "invalid card number", "91": "issuer unavailable", "96": "issuer unavailable" },
  };
  const MAX_FAILS = 4;
  const day = (s, n) => { const d = new Date(s + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const E = (id, date, type, extra) => ({ id, date, type, ...(extra || {}) });
  const F = (id, date, prov, code) => E(id, date, "charge_failed", { provider: prov, code });
  // ---- the logs ----
  const LOGS = [
    { id: "S01", title: "One failed renewal, low balance", tags: ["Provider A", "soft decline"], events: [F("ev_9101", "2027-02-01", "A", "insufficient_funds")] },
    { id: "S02", title: "Fourth failure in a row", tags: ["Provider B", "retry limit"], events: [F("ev_9201", "2027-02-01", "B", "51"), F("ev_9202", "2027-02-04", "B", "51"), F("ev_9203", "2027-02-07", "B", "51"), F("ev_9204", "2027-02-10", "B", "51")], why: "After four failures the policy stops retrying and tells the customer." },
    { id: "S03", title: "Low balance first, then reported lost", tags: ["Provider A", "code changed"], events: [F("ev_9301", "2027-02-02", "A", "insufficient_funds"), F("ev_9302", "2027-02-05", "A", "lost_card")], why: "The latest decline explains the current state, not the first one." },
    { id: "S04", title: "Expired card, then the updater sends a new expiry", tags: ["Provider B", "card update"], events: [F("ev_9401", "2027-02-03", "B", "54"), E("ev_9402", "2027-02-04", "card_updated", { detail: "new expiry 08/30" })] },
    { id: "S05", title: "Expired card, no update", tags: ["Provider A", "hard decline"], events: [F("ev_9501", "2027-02-03", "A", "expired_card")] },
    { id: "S06", title: "Do not honor, first time", tags: ["Provider B", "soft decline"], events: [F("ev_9601", "2027-02-06", "B", "05")] },
    { id: "S07", title: "Do not honor again after one retry", tags: ["Provider B", "retry limit"], events: [F("ev_9701", "2027-02-02", "B", "05"), F("ev_9702", "2027-02-03", "B", "05")], why: "A generic decline gets one retry; a second one means asking for another card." },
    { id: "S08", title: "Processor error", tags: ["Provider A", "soft decline"], events: [F("ev_9801", "2027-02-08", "A", "processing_error")] },
    { id: "S09", title: "Bank wants the customer to authenticate", tags: ["Provider A", "authentication"], events: [F("ev_9901", "2027-02-08", "A", "authentication_required")] },
    { id: "S10", title: "Low balance, then the card is closed", tags: ["Provider B", "card update"], events: [F("ev_9a01", "2027-02-04", "B", "51"), E("ev_9a02", "2027-02-05", "card_closed", { detail: "account updater: card closed" })], why: "A retry here goes to a card that no longer exists." },
    { id: "S11", title: "Same webhook delivered twice", tags: ["Provider A", "duplicate event"], events: [F("ev_9b01", "2027-02-01", "A", "insufficient_funds"), F("ev_9b02", "2027-02-04", "A", "insufficient_funds"), F("ev_9b03", "2027-02-07", "A", "insufficient_funds"), F("ev_9b03", "2027-02-07", "A", "insufficient_funds")], why: "Counting the duplicate turns three failures into four, which hits the retry limit." },
    { id: "S12", title: "Issuer switch down", tags: ["Provider B", "soft decline"], events: [F("ev_9c01", "2027-02-09", "B", "91")] },
  ];
  // ---- the retry policy (synthetic); bugs make it stand in for a faulty release ----
  function decide(log, bugs) {
    bugs = bugs || {};
    const seen = new Set(), evs = log.events.filter((e) => bugs.noDedupe || (!seen.has(e.id) && seen.add(e.id)));
    const fails = evs.filter((e) => e.type === "charge_failed"), last = fails[fails.length - 1], basis = bugs.firstCode ? fails[0] : last;
    const after = evs.filter((e) => e.date >= last.date && e.type !== "charge_failed");
    const upd = bugs.noUpdater ? null : after.find((e) => e.type === "card_updated"), closed = bugs.noUpdater ? null : after.find((e) => e.type === "card_closed");
    let category = CODES[basis.provider][basis.code], action, retry_on;
    if (bugs.hard05 && basis.provider === "B" && basis.code === "05") category = "card closed or invalid";
    const sameCode = fails.filter((e) => e.code === basis.code).length;
    if (closed) { category = "card closed"; action = "ask_for_new_card"; }
    else if (fails.length >= MAX_FAILS) action = "stop_and_notify";
    else if (upd && /expired/.test(category)) { action = "retry_new_card"; retry_on = upd.date; }
    else switch (category) {
      case "insufficient funds": action = "retry_later"; retry_on = day(last.date, 3); break;
      case "generic decline": if (sameCode >= 2) action = "ask_for_new_card"; else { action = "retry_later"; retry_on = day(last.date, 1); } break;
      case "issuer unavailable": action = "retry_soon"; retry_on = last.date; break;
      case "authentication needed": action = "send_auth_link"; break;
      default: action = "ask_for_new_card";
    }
    return { reason_code: basis.code, category, action, ...(retry_on ? { retry_on } : {}) };
  }
  const CASES = LOGS.map((l) => ({ ...l, expected: decide(l) }));
  const FIELDS = [
    { key: "reason_code", label: "Decline code cited", type: "label" },
    { key: "category", label: "Reason given", type: "label" },
    { key: "action", label: "Next action", type: "label", critical: true },
    { key: "retry_on", label: "Retry date", type: "date" },
  ];
  const rel = (bugs) => Object.fromEntries(LOGS.map((l) => [l.id, decide(l, bugs)]));
  const RELEASES = {
    "Payments agent v1 (synthetic)": rel({ firstCode: true, noUpdater: true, noDedupe: true }),
    "Payments agent v2 (synthetic)": rel({ noDedupe: true, hard05: true }),
  };
  const ACTIONS = ["retry_later", "retry_soon", "retry_new_card", "ask_for_new_card", "send_auth_link", "stop_and_notify"];
  const renderInput = (c) => `<b>${esc(c.id)}</b> · ${esc(c.title)}<div class="tablewrap" style="margin-top:6px"><table><tr><th>Event</th><th>Date</th><th>Type</th><th>Provider</th><th>Code / detail</th></tr>${c.events.map((e) => `<tr><td class="mono small">${e.id}</td><td class="mono small">${e.date}</td><td class="small">${e.type}</td><td class="small">${e.provider ? "Provider " + e.provider : ""}</td><td class="mono small">${esc(e.code || e.detail || "")}</td></tr>`).join("")}</table></div>`;
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("sl-policy").innerHTML = `<div class="grid2"><div><div class="label">Codes</div><div class="tablewrap"><table><tr><th>Provider A</th><th>Provider B</th><th>Reason</th></tr>${[...new Set([...Object.values(CODES.A), ...Object.values(CODES.B)])].map((r) => `<tr><td class="mono small">${Object.keys(CODES.A).filter((k) => CODES.A[k] === r).join(", ")}</td><td class="mono small">${Object.keys(CODES.B).filter((k) => CODES.B[k] === r).join(", ")}</td><td class="small">${r}</td></tr>`).join("")}</table></div></div>
      <div><div class="label">Policy used for the expected answers</div><ul class="small" style="margin:0;padding-left:18px"><li>Explain the latest decline, not the first.</li><li>Count each event id once; providers can deliver a webhook twice.</li><li>A card closed after the last decline: ask for a new card, never retry.</li><li>${MAX_FAILS} failures: stop retrying and notify the customer.</li><li>Expired card with an updater event: retry on the new card that day; without one, ask for a new card.</li><li>Insufficient funds: retry 3 days later. Generic decline: retry once, 1 day later; a second one means asking for a new card. Issuer unavailable: retry the same day.</li><li>Authentication needed: send the customer an authentication link. Lost, stolen or invalid card: ask for a new card.</li></ul></div></div>`;
    ReleaseScorer.mount({ mount: "sl-scorer", slug: "slicker-failed-payments", cases: CASES, fields: FIELDS, releases: RELEASES, renderInput,
      criticalLabel: "Wrong next action", criticalNote: "A retry on a dead card, or no retry where the policy expects one.",
      confusion: { field: "action", labels: ACTIONS.map((a) => a.replace(/_/g, " ")), note: "Off-diagonal cells are next actions the release got wrong." } });
  });
})();
