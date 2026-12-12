/* Message evidence test set (demo). Sixteen synthetic co-parenting messages from three export formats (a plain-text
   log with day-first local dates, a phone backup with seconds since 2001-01-01 UTC, and a JSON export with ISO UTC
   times, edit history and a deleted thread). A reference parser works out the correct UK local time, status and
   inclusion of each message; tone is hand-labelled. Two synthetic pipeline releases (each a real parser and tone
   classifier with its own bugs) are run on the same raw exports and scored message by message.
   People, messages and identifiers are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const APPLE_EPOCH = 978307200; // 2001-01-01T00:00:00Z in Unix seconds
  const apple = (iso) => Date.parse(iso) / 1000 - APPLE_EPOCH;
  // ---- raw exports (what the user uploads) ----
  const A = [ // plain-text log, day/month/year, phone local time (UK)
    { id: "A1", line: "03/02/2026, 18:04 - Parent A: Can you confirm pickup at 5 on Friday?", tone: "neutral" },
    { id: "A2", line: "03/02/2026, 18:31 - Parent B: OK SEE YOU AT 5", tone: "neutral", why: "All capitals is not hostility here." },
    { id: "A3", line: "12/04/2026, 23:58 - Parent B: You said 5. You always do this and you never care who waits.", tone: "hostile" },
    { id: "A4", line: "12/04/2026, 23:59 - Parent A: This message was deleted", tone: "none", why: "A deleted message stays in the record as a deletion, with its time." },
    { id: "A5", line: "13/04/2026, 00:02 - Parent A: Sorry, traffic. I can take her on Sunday to make up for it.", tone: "cooperative" },
  ];
  const B = [ // phone backup: seconds since 2001-01-01 UTC, optional edit time, message guid
    { id: "B1", guid: "9a01", date: apple("2026-03-28T22:15:00Z"), text: "Are we still on for swimming tomorrow morning?", from: "Parent A", tone: "neutral" },
    { id: "B2", guid: "9a02", date: apple("2026-03-29T08:40:00Z"), text: "Great, another weekend you've cancelled. Really great.", from: "Parent B", tone: "hostile", why: "Sarcasm: the positive words carry a hostile message. Also the first message after the clocks go forward." },
    { id: "B3", guid: "9a03", date: apple("2026-07-18T16:05:00Z"), edited: apple("2026-07-18T16:20:00Z"), text: "Pickup moved to 6", original: "Pickup moved to 7", from: "Parent B", tone: "neutral", why: "The evidence time is when it was sent; the edit is a separate fact." },
    { id: "B4", guid: "9a04", date: apple("2026-10-24T23:30:00Z"), text: "Please confirm by noon or my solicitor will deal with it from here.", from: "Parent A", tone: "hostile", why: "Polite words, a threat in substance. Sent at 23:30 UTC, which is already 25 October in UK summer time." },
    { id: "B5", guid: "9a05", date: apple("2026-10-25T09:00:00Z"), text: "Thanks for dropping her off early.", from: "Parent B", tone: "cooperative" },
    { id: "B6", guid: "9a06", date: apple("2026-07-18T16:30:00Z"), text: "You wrote 'you will never see them again'. Please don't say that in front of the kids.", from: "Parent A", tone: "neutral", why: "The hostile words are a quotation of the other parent." },
  ];
  const C = { // JSON export from a messaging service: ISO UTC times, edit history, deleted threads kept with a flag
    threads: [
      { thread: "t-91", deleted: false, messages: [
        { id: "C1", guid: "9a05", sent: "2026-10-25T09:00:00Z", text: "Thanks for dropping her off early.", from: "Parent B", why: "Same message as B5 (same guid) in a second export. It must appear once." },
        { id: "C2", guid: "9c02", sent: "2026-06-01T07:45:00Z", text: "Can we swap Wednesday for Thursday this week?", from: "Parent A", tone: "neutral" },
        { id: "C3", guid: "9c05", sent: "2026-11-02T12:00:00Z", edits: [{ at: "2026-11-05T19:10:00Z", text: "I'll pay half the trip, it matters to her." }], text: "I'll pay half the trip, it matters to her.", from: "Parent B", tone: "cooperative", why: "Edited three days later. The message date is still 2 November." } ] },
      { thread: "t-92", deleted: true, messages: [
        { id: "C4", guid: "9c03", sent: "2026-05-10T20:10:00Z", text: "If you move without telling me you'll regret it.", from: "Parent B", tone: "hostile", why: "The thread was deleted on the phone. Deleted is not the same as never sent." },
        { id: "C5", guid: "9c04", sent: "2026-05-10T20:12:00Z", text: "Noted. Let's keep this to email.", from: "Parent A", tone: "neutral" } ] },
    ],
  };
  // ---- time helpers: UK local time from UTC (BST from 01:00 UTC on the last Sunday of March to 01:00 UTC on the last Sunday of October) ----
  const lastSunday = (y, m) => { const d = new Date(Date.UTC(y, m + 1, 0)); return Date.UTC(y, m, d.getUTCDate() - d.getUTCDay(), 1); };
  const ukOffsetH = (ms) => { const y = new Date(ms).getUTCFullYear(); return ms >= lastSunday(y, 2) && ms < lastSunday(y, 9) ? 1 : 0; };
  const fmt = (ms) => new Date(ms).toISOString().slice(0, 16).replace("T", " ");
  const toUK = (ms) => fmt(ms + ukOffsetH(ms) * 3600e3);
  const lineRe = /^(\d{2})\/(\d{2})\/(\d{4}), (\d{2}:\d{2}) - ([^:]+): (.*)$/;

  // ---- a pipeline = parser options + tone classifier ----
  function pipeline(opt, tone) {
    const out = {}, seen = new Set();
    for (const m of A) {
      const [, a, b, y, hm, , text] = m.line.match(lineRe); const deleted = text === "This message was deleted";
      if (deleted && opt.dropDeleted) continue;
      const [mo, d] = opt.monthFirst && +a <= 12 ? [a, b] : [b, a];   // a naive parser reads 03/02 as 2 March
      out[m.id] = { included: true, sent_local: `${y}-${mo}-${d} ${hm}`, status: deleted ? "deleted" : "sent", tone: deleted ? "none" : tone(text) };
    }
    for (const m of B) {
      const sec = opt.useEditTime && m.edited ? m.edited : m.date, ms = (sec + APPLE_EPOCH) * 1000;
      seen.add(m.guid);
      out[m.id] = { included: true, sent_local: opt.backupFixedOffset ? fmt(ms) : toUK(ms), status: m.edited ? "edited" : "sent", tone: tone(m.text) };
    }
    for (const t of C.threads) {
      if (t.deleted && opt.dropDeleted) continue;
      for (const m of t.messages) {
        if (!opt.keepDuplicates && seen.has(m.guid)) { out[m.id] = { included: false }; continue; }
        seen.add(m.guid);
        const ms = Date.parse(opt.useEditTime && m.edits ? m.edits[m.edits.length - 1].at : m.sent);
        out[m.id] = { included: true, sent_local: toUK(ms), status: t.deleted ? "thread deleted" : m.edits ? "edited" : "sent", tone: tone(m.text) };
      }
    }
    return out;
  }
  const toneV1 = (t) => { const letters = t.replace(/[^A-Za-z]/g, ""); if (letters.length > 3 && letters === letters.toUpperCase()) return "hostile";
    if (/\b(never|always|regret|solicitor|lawyer)\b/i.test(t)) return "hostile"; if (/\b(sorry|thanks|thank|great|happy to)\b/i.test(t)) return "cooperative"; return "neutral"; };
  const toneV2 = (t) => { const s = t.replace(/'[^']*'(?=[\s.,!?]|$)/g, " "); // ignore quoted words
    if (/\bplease\b/i.test(s)) return "neutral";                                      // "polite means not hostile"
    if (/\b(never|always|regret|solicitor|lawyer)\b/i.test(s)) return "hostile"; if (/\b(sorry|thanks|thank|great|happy to|i'll)\b/i.test(s)) return "cooperative"; return "neutral"; };
  const GOLD_OPT = { monthFirst: false, dropDeleted: false, useEditTime: false, backupFixedOffset: false, keepDuplicates: false };
  const gold = pipeline(GOLD_OPT, () => "");
  const all = [...A.map((m) => ({ src: "A", m })), ...B.map((m) => ({ src: "B", m })), ...C.threads.flatMap((t) => t.messages.map((m) => ({ src: "C", m, t })))];
  const TAGS = { A1: ["day-first date"], A2: ["day-first date", "tone trap"], A3: ["day-first date"], A4: ["deleted message"], A5: ["crosses midnight"], B1: ["winter time"], B2: ["clock change", "tone trap"], B3: ["edited", "summer time"], B4: ["summer time", "crosses midnight", "tone trap"], B5: ["winter time"], B6: ["summer time", "tone trap"], C1: ["duplicate"], C2: ["summer time"], C3: ["edited"], C4: ["deleted thread"], C5: ["deleted thread"] };
  const CASES = all.map(({ src, m, t }) => {
    const g = gold[m.id]; const exp = g.included ? { included: true, sent_local: g.sent_local, status: g.status, tone: m.tone } : { included: false };
    const raw = src === "A" ? m.line : src === "B" ? `{"guid":"${m.guid}","date":${m.date}${m.edited ? `,"edited":${m.edited}` : ""},"from":"${m.from}","text":"${m.text}"${m.original ? `,"original":"${m.original}"` : ""}}` : `{"thread":"${t.thread}","thread_deleted":${t.deleted},"guid":"${m.guid}","sent":"${m.sent}"${m.edits ? `,"edits":${JSON.stringify(m.edits)}` : ""},"from":"${m.from}","text":"${m.text}"}`;
    return { id: m.id, title: { A: "Export A · plain-text log, day/month/year, UK local time", B: "Export B · phone backup, seconds since 2001-01-01 UTC", C: "Export C · JSON, ISO time in UTC" }[src], tags: TAGS[m.id], raw, why: m.why, expected: exp };
  });
  const FIELDS = [
    { key: "included", label: "Included once in the export", type: "bool", critical: true },
    { key: "sent_local", label: "Sent (UK local time)", type: "text", critical: true },
    { key: "status", label: "Status (sent, edited, deleted, thread deleted)", type: "label" },
    { key: "tone", label: "Tone", type: "label" },
  ];
  const R1 = pipeline({ ...GOLD_OPT, monthFirst: true, dropDeleted: true, useEditTime: true, keepDuplicates: true }, toneV1);
  const R2 = pipeline({ ...GOLD_OPT, backupFixedOffset: true }, toneV2);
  window.addEventListener("DOMContentLoaded", () => ReleaseScorer.mount({
    mount: "db-scorer", slug: "dispute-buddy-messages", cases: CASES, fields: FIELDS,
    releases: { "Export pipeline v1 (synthetic)": R1, "Export pipeline v2 (synthetic)": R2 },
    renderInput: (c) => `<b>${esc(c.title)}</b><div class="mono small" style="white-space:pre-wrap;word-break:break-word;margin-top:4px">${esc(c.raw)}</div>`,
    criticalLabel: "Missing message or wrong time", criticalNote: "A message left out, counted twice, or placed at the wrong time is what the other side checks first.",
    confusion: { field: "tone", labels: ["neutral", "hostile", "cooperative", "none"], note: "Hand labels are rows; the release's tone is columns. Missing messages are not counted here." },
  }));
})();
