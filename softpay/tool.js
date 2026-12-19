/* Tap failure triage test set (demo). One synthetic trading day of SoftPOS tap attempts across seven invented
   merchants, five invented device models, four countries and three invented acquirers. Traps are planted on purpose:
   issuer declines that look like faults, a handheld whose NFC antenna sits under the shop assistant's hand, duplicate
   taps, attestation failures after an OS update, phone wallets that ask the shopper to unlock, a store network drop,
   PIN timeouts on small screens and a 45-minute outage at one acquirer in one country. Every failed attempt carries a
   hand mark (true cause and owning team). Triage rule sets (v1.0, v2.0 and your own) only see the raw log and are
   scored on causes found, wrong blame, device models flagged by mistake and minutes to spot the acquirer outage.
   All merchants, devices, acquirers, cards and numbers are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const hm = (m) => { const h = Math.floor(m / 60), mm = Math.floor(m % 60); return String(h).padStart(2, "0") + ":" + String(mm).padStart(2, "0"); };
  const hms = (m) => hm(m) + ":" + String(Math.round((m % 1) * 60) % 60).padStart(2, "0");

  // ---------- The synthetic world ----------
  const ACQ = { TAR: "Tarnvik Acquiring", QUE: "Quellmark Payments", OST: "Ostrabel Merchant Services" }; // invented
  const MODELS = {
    "Corvane R5": { os: "Android 13", form: "rugged handheld", screen: "small" },
    "Lumiq P12": { os: "Android 14", form: "phone", screen: "small" },
    "Ostra Go 6": { os: "Android 14", form: "phone", screen: "small" },
    "Tessart Tab 10": { os: "Android 14", form: "tablet", screen: "large" },
    "Pellis Q7": { os: "iOS 18", form: "phone", screen: "small" },
  };
  const CUR = { DK: ["DKK", 7.46], SE: ["SEK", 11.2], DE: ["EUR", 1], NL: ["EUR", 1] };
  const CVM_EUR = 50; // simplified placeholder: above this amount the card asks for a PIN
  const MERCHANTS = [
    { id: "M1", name: "Lysdahl Mode (fitting rooms)", cc: "DK", use: "Assisted Sales", acq: "QUE", app: "SDK", open: [10, 19], perH: 8, terms: [["T-9101", "Corvane R5"], ["T-9102", "Corvane R5"], ["T-9103", "Corvane R5"]], amt: [40, 220] },
    { id: "M2", name: "Brennholt Outdoor", cc: "SE", use: "Assisted Sales", acq: "OST", app: "Tap to Pay app", open: [10, 19], perH: 7, terms: [["T-9201", "Lumiq P12"], ["T-9202", "Lumiq P12"], ["T-9203", "Lumiq P12"], ["T-9204", "Pellis Q7"]], amt: [25, 260] },
    { id: "M3", name: "Sommerlyd Festival bars", cc: "DK", use: "Pop-ups & Events", acq: "TAR", app: "Whitelabel app", open: [16, 22], perH: 30, terms: [["T-9301", "Ostra Go 6"], ["T-9302", "Ostra Go 6"], ["T-9303", "Ostra Go 6"], ["T-9304", "Ostra Go 6"], ["T-9305", "Ostra Go 6"], ["T-9306", "Ostra Go 6"]], amt: [6, 40] },
    { id: "M4", name: "Vindelsbro Café", cc: "SE", use: "Hospitality", acq: "TAR", app: "Tap to Pay app", open: [8, 21], perH: 6, terms: [["T-9401", "Lumiq P12"], ["T-9402", "Ostra Go 6"], ["T-9403", "Ostra Go 6"]], amt: [4, 35] },
    { id: "M5", name: "Kaltwerk Markt", cc: "DE", use: "Self-checkout", acq: "QUE", app: "SDK", open: [8, 20], perH: 10, terms: [["T-9501", "Tessart Tab 10"], ["T-9502", "Tessart Tab 10"], ["T-9503", "Tessart Tab 10"], ["T-9504", "Tessart Tab 10"]], amt: [5, 120] },
    { id: "M6", name: "Grachtwijk Fietsen", cc: "NL", use: "Assisted Sales", acq: "OST", app: "Tap to Pay app", open: [9, 18], perH: 5, terms: [["T-9601", "Pellis Q7"], ["T-9602", "Pellis Q7"], ["T-9603", "Lumiq P12"]], amt: [30, 900] },
    { id: "M7", name: "Rhenquai ferry kiosk", cc: "DE", use: "Transportation", acq: "OST", app: "Whitelabel app", open: [7, 21], perH: 5, terms: [["T-9701", "Ostra Go 6"], ["T-9702", "Ostra Go 6"]], amt: [3, 30] },
  ];
  // Planted episodes (local clock, minutes after midnight).
  const UPDATED = { "T-9201": 1, "T-9202": 1, "T-9603": 1 }; // Lumiq P12 units that took the vendor OS update overnight
  const ATTEST_FIX = 11 * 60 + 30;                          // the store swaps updated units out at 11:30
  const OUTAGE = { acq: "TAR", cc: "DK", start: 19 * 60 + 40, end: 20 * 60 + 25 };
  const NETDROP = { m: "M6", start: 13 * 60 + 45, end: 14 * 60 + 30 };

  const CAUSES = {
    ok: { label: "Approved", team: "" },
    issuer: { label: "Issuer decline", team: "Merchant support" },
    device_nfc: { label: "Device or NFC read problem", team: "Device & NFC" },
    duplicate: { label: "Duplicate tap (already paid)", team: "Payments core" },
    attestation: { label: "Attestation failed after OS update", team: "Security & attestation" },
    wallet_unlock: { label: "Wallet needs the shopper to unlock", team: "Checkout UX" },
    pin_timeout: { label: "PIN entry timed out", team: "Checkout UX" },
    acquirer: { label: "Acquirer connection problem", team: "Acquirer connections" },
    store_network: { label: "Store network down", team: "Merchant support" },
    unclear: { label: "Unclear: sent to review queue", team: "Review queue" },
  };
  const TRUE_CAUSES = ["issuer", "device_nfc", "duplicate", "attestation", "wallet_unlock", "pin_timeout", "acquirer", "store_network"];
  const TRUE_FLAGS = ["Corvane R5"]; // the only model with a real hardware or placement problem (hand mark)

  function generate() {
    const R = rng(20261220);
    const pick = (a) => a[Math.floor(R() * a.length)];
    const out = []; let seq = 0, tokSeq = 0;
    const newTok = () => "tok_9" + (++tokSeq).toString(16).padStart(4, "0");
    const SCHEMES = [["Visa", "4000 00•• •••• 00"], ["Mastercard", "5555 55•• •••• 44"], ["Amex", "3700 00•••• •99"]];
    for (const M of MERCHANTS) {
      let t = M.open[0] * 60;
      while (true) {
        t += -Math.log(1 - R()) * (60 / M.perH);
        if (t >= M.open[1] * 60) break;
        // one shopper: card or phone wallet, one token, an amount, up to 3 attempts
        const [termId, model] = pick(M.terms);
        const wallet = R() < 0.35;
        const sch = R() < 0.06 ? SCHEMES[2] : R() < 0.55 ? SCHEMES[0] : SCHEMES[1];
        const tok = newTok();
        const [cur, fx] = CUR[M.cc];
        const eur = M.amt[0] + (M.amt[1] - M.amt[0]) * Math.pow(R(), 1.7);
        const amount = Math.round(eur * fx * 100) / 100;
        const masked = sch[1] + String(10 + (tokSeq % 89)).slice(-2) + " (fake)";
        let at = t, attempts = 0, retryNote = null, issuerSticky = null;
        while (attempts < 3) {
          attempts++;
          const rec = { id: "TX-9" + String(++seq).padStart(4, "0"), t: at, cc: M.cc, merchant: M.name, mid: M.id, use: M.use, app: M.app, terminal: termId, model, os: MODELS[model].os + (UPDATED[termId] ? " (vendor update 15.0.3 overnight)" : ""), acq: ACQ[M.acq], acqKey: M.acq, scheme: sch[0], instrument: wallet ? "phone wallet" : "card", card: masked, token: tok, amount, cur,
            attest: "pass", nfc: { reads: 1, lost: 0, ms: Math.round(180 + R() * 260) }, kernel: "online_request", pin: { asked: false }, online: "not_reached", resp: null, resp_ms: null, shown: "" };
          let cause = "ok", why = "";
          const pinAsked = !wallet && eur > CVM_EUR;
          const inOutage = M.acq === OUTAGE.acq && M.cc === OUTAGE.cc && at >= OUTAGE.start && at < OUTAGE.end;
          const inNetDrop = M.id === NETDROP.m && at >= NETDROP.start && at < NETDROP.end;
          if (UPDATED[termId] && at < ATTEST_FIX) {
            rec.attest = "fail (integrity verdict changed)"; rec.kernel = "not_started"; rec.nfc = { reads: 0, lost: 0, ms: 0 };
            cause = "attestation"; why = "This unit took a vendor OS update overnight and now fails the device attestation check, so the app refuses to start a payment. The NFC reader and the card are fine.";
          } else if (model === "Corvane R5" && R() < (attempts === 1 ? 0.27 : 0.12)) {
            rec.nfc = { reads: 2 + Math.floor(R() * 3), lost: 2 + Math.floor(R() * 2), ms: Math.round(1500 + R() * 2500) }; rec.kernel = "read_error";
            cause = "device_nfc"; why = "On this handheld the NFC antenna sits where the shop assistant's hand rests in the fitting room. The card is seen, lost and seen again until the read gives up.";
          } else if (wallet && R() < 0.12 && attempts === 1) {
            rec.kernel = "see_phone"; cause = "wallet_unlock";
            why = "The phone wallet answered the tap with a request for the shopper to unlock or confirm on their own phone. Nothing is wrong with the terminal or the issuer; the shopper needs to look at their phone and tap again.";
          } else if (pinAsked && R() < (MODELS[model].screen === "small" ? 0.16 : 0.03) && attempts === 1) {
            rec.pin = { asked: true, digits: Math.floor(R() * 4), done: false, ms: 60000 }; rec.kernel = "pin_entry";
            cause = "pin_timeout"; why = "The card asked for a PIN and the 60-second on-screen PIN pad timed out before the shopper finished. On a small phone screen at a busy counter this is a checkout design question, not an issuer decline.";
          } else if (inNetDrop) {
            if (pinAsked) rec.pin = { asked: true, digits: 4, done: true, ms: Math.round(5000 + R() * 6000) };
            rec.online = "no_network"; rec.kernel = "online_request";
            cause = "store_network"; why = "The shop's Wi-Fi was down from 13:45 to 14:30, so the authorisation request never left the phone. The acquirer never saw it.";
          } else {
            if (pinAsked) rec.pin = { asked: true, digits: 4, done: true, ms: Math.round(4000 + R() * 9000) };
            rec.online = "sent";
            if (inOutage && R() < 0.85) {
              if (R() < 0.75) { rec.resp = "timeout"; rec.resp_ms = 30000; } else { rec.resp = "91"; rec.resp_ms = Math.round(800 + R() * 3000); }
              cause = "acquirer"; why = "Tarnvik Acquiring's link for Denmark was failing from 19:40 to 20:25. The same acquirer in Sweden and other acquirers in Denmark were fine, and the festival phones were fine.";
            } else if (issuerSticky || (!wallet && R() < 0.04 && attempts === 1)) {
              const code = issuerSticky || (pinAsked && R() < 0.3 ? "55" : (M.acq === "QUE" || R() < 0.45) ? "05" : "51");
              rec.resp = code; rec.resp_ms = Math.round(600 + R() * 900);
              cause = "issuer"; why = code === "05" ? "The issuer declined with 05 ‘do not honour’. The terminal shows the same generic error as a fault, but the device and the acquirer both worked." :
                code === "51" ? "The issuer declined with 51 (insufficient funds)." + (issuerSticky ? " The shopper tried the same card again within a minute and got the same decline: a real second decline, not a duplicate." : "") : "The issuer declined with 55 (wrong PIN).";
              issuerSticky = null;
              if (code === "51" && attempts === 1 && R() < 0.6) issuerSticky = "51";
            } else if (R() < 0.004) {
              rec.resp = "timeout"; rec.resp_ms = 30000; cause = "acquirer"; why = "A single authorisation timed out at the acquirer. One-off, not an outage.";
            } else { rec.resp = "00"; rec.resp_ms = Math.round(500 + R() * 800); }
          }
          rec.shown = cause === "ok" ? "Approved" : "E-100 Payment not completed";
          out.push({ rec, truth: { cause, team: CAUSES[cause].team, why } });
          if (cause === "ok") {
            // sometimes the assistant presses Charge again on a slow screen and the shopper taps the same card again
            if (R() < 0.035) {
              const d = { ...rec, id: "TX-9" + String(++seq).padStart(4, "0"), t: at + (4 + R() * 9) / 60, nfc: { reads: 1, lost: 0, ms: Math.round(180 + R() * 260) }, resp: M.acq === "QUE" ? "05" : "94", resp_ms: Math.round(400 + R() * 500), shown: "E-100 Payment not completed" };
              out.push({ rec: d, truth: { cause: "duplicate", team: CAUSES.duplicate.team, why: "The previous attempt with this card was approved seconds earlier. The second Charge was a repeat and the acquirer refused it as a duplicate" + (M.acq === "QUE" ? ", reported with the generic 05 code this acquirer uses." : " (94).") + " The shopper has already paid once; the fix is in how the app handles a second Charge." } });
            }
            break;
          }
          if (cause === "attestation" && attempts >= 2) break;
          if (cause === "issuer" && !issuerSticky) break; // shopper leaves or pays another way
          at += (wallet && cause === "wallet_unlock" ? 15 + R() * 25 : 20 + R() * 50) / 60;
        }
      }
    }
    out.sort((a, b) => a.rec.t - b.rec.t);
    return out;
  }
  const DATA = generate();

  // ---------- Triage rule sets ----------
  const DEFAULT_V1 = { name: "v1.0", attest: false, seePhone: false, nfc: false, nfcLost: 2, pin: false, pinMs: 60000, dup: "off", dupS: 60, c05: "device_nfc", c94: "issuer", timeoutTo: "device_nfc", noNet: "device_nfc", fallback: "device_nfc",
    monScope: "acquirer", monW: 30, monK: 12, monNoNet: false, flagMin: 10, flagRatio: 0 };
  const DEFAULT_V2 = { name: "v2.0", attest: true, seePhone: true, nfc: true, nfcLost: 2, pin: true, pinMs: 60000, dup: "answered", dupS: 60, c05: "issuer", c94: "duplicate", timeoutTo: "acquirer", noNet: "store_network", fallback: "unclear",
    monScope: "acqCountry", monW: 10, monK: 4, monNoNet: true, flagMin: 6, flagRatio: 2 };
  const RELEASE_TEXT = {
    "v1.0": "Reads the error screen and the response code. 51 and 55 go to Merchant support as issuer declines; 94 is read as an issuer decline too. Everything else (05, timeouts, 91, no network, or no response at all) is treated as a terminal fault for Device & NFC. Any device model with 10 or more device faults in the day is flagged. An outage monitor watches each acquirer across all countries and alerts when 12 of its last 30 authorisations time out or return 91 or 96.",
    "v2.0": "Checks the attestation verdict, the wallet ‘see phone’ outcome, NFC read losses and the PIN timer before looking at response codes. Reads 05 as an issuer decline, 94 as a duplicate, and calls any repeat of the same card within 60 seconds of an attempt the acquirer answered a duplicate. Timeouts, 91 and 96 go to Acquirer connections; no network goes to Merchant support. Anything left goes to a review queue. The outage monitor watches each acquirer per country and alerts when 4 of the last 10 attempts fail, counting no-network attempts as failures.",
  };

  function classify(r, cfg, hist) {
    if (r.shown === "Approved") return "ok";
    if (cfg.attest && r.attest !== "pass") return "attestation";
    if (cfg.seePhone && r.kernel === "see_phone") return "wallet_unlock";
    if (cfg.nfc && r.kernel === "read_error" && r.nfc.lost >= cfg.nfcLost) return "device_nfc";
    if (cfg.pin && r.pin.asked && !r.pin.done && r.pin.ms >= cfg.pinMs) return "pin_timeout";
    if (cfg.dup !== "off") {
      const prev = hist[r.token];
      const answered = prev && prev.resp && !["timeout", "91", "96"].includes(prev.resp);
      if (prev && (r.t - prev.t) * 60 <= cfg.dupS && (cfg.dup === "answered" ? answered : prev.shown === "Approved")) return "duplicate";
    }
    if (r.resp === "51" || r.resp === "55") return "issuer";
    if (r.resp === "05") return cfg.c05;
    if (r.resp === "94") return cfg.c94;
    if (r.resp === "timeout" || r.resp === "91" || r.resp === "96") return cfg.timeoutTo;
    if (r.online === "no_network") return cfg.noNet;
    return cfg.fallback;
  }

  function run(cfg) {
    const hist = {}, calls = [];
    const win = {}, alerts = [];
    for (const d of DATA) {
      const r = d.rec;
      const call = classify(r, cfg, hist);
      hist[r.token] = r;
      calls.push(call);
      // outage monitor over attempts that reached (or tried to reach) the acquirer
      const counted = r.online === "sent" || (cfg.monNoNet && r.online === "no_network");
      if (counted) {
        const key = cfg.monScope === "acqCountry" ? r.acqKey + "|" + r.cc : r.acqKey;
        const w = (win[key] = win[key] || []);
        const fail = r.online === "no_network" || r.resp === "timeout" || r.resp === "91" || r.resp === "96";
        w.push(fail ? 1 : 0); if (w.length > cfg.monW) w.shift();
        const k = w.reduce((a, b) => a + b, 0);
        const last = alerts.filter((a) => a.key === key).slice(-1)[0];
        if (fail && k >= cfg.monK && (!last || r.t - last.t > 60)) alerts.push({ key, t: r.t, k, n: w.length });
      }
    }
    // metrics
    const fails = DATA.map((d, i) => ({ d, call: calls[i] })).filter((x) => x.d.truth.cause !== "ok");
    let found = 0, wrongTeam = 0, unclear = 0;
    const perCause = {}, inbox = {};
    for (const c of TRUE_CAUSES) perCause[c] = { n: 0, found: 0, sentTo: {} };
    for (const x of fails) {
      const tc = x.d.truth.cause, pc = perCause[tc]; pc.n++;
      if (x.call === tc) { found++; pc.found++; }
      const team = CAUSES[x.call].team;
      (inbox[team] = inbox[team] || { got: 0, wrong: 0 }).got++;
      if (x.call === "unclear") unclear++;
      else if (team !== x.d.truth.team) { wrongTeam++; inbox[team].wrong++; pc.sentTo[team] = (pc.sentTo[team] || 0) + 1; }
    }
    // device model flags
    const taps = {}, devFails = {}, trueDev = {};
    DATA.forEach((d, i) => { const m = d.rec.model; taps[m] = (taps[m] || 0) + 1; if (calls[i] === "device_nfc") devFails[m] = (devFails[m] || 0) + 1; if (d.truth.cause === "device_nfc") trueDev[m] = (trueDev[m] || 0) + 1; });
    const fleetRate = Object.values(devFails).reduce((a, b) => a + b, 0) / DATA.length;
    const models = Object.keys(MODELS).map((m) => { const n = taps[m] || 0, f = devFails[m] || 0, rate = n ? f / n : 0;
      return { m, n, f, rate, trueF: trueDev[m] || 0, flagged: f >= cfg.flagMin && rate >= cfg.flagRatio * fleetRate, truth: TRUE_FLAGS.includes(m) }; });
    const wrongFlags = models.filter((x) => x.flagged && !x.truth).length, missedFlags = models.filter((x) => !x.flagged && x.truth).length;
    // outage detection
    const okKey = (k) => (cfg.monScope === "acqCountry" ? k === OUTAGE.acq + "|" + OUTAGE.cc : k === OUTAGE.acq);
    const hit = alerts.find((a) => okKey(a.key) && a.t >= OUTAGE.start && a.t < OUTAGE.end + 10);
    const falseAlerts = alerts.filter((a) => a !== hit && !(okKey(a.key) && a.t >= OUTAGE.start && a.t < OUTAGE.end + 10));
    const firstOutageFail = DATA.find((d) => d.truth.cause === "acquirer" && d.rec.t >= OUTAGE.start && d.rec.acqKey === OUTAGE.acq && d.rec.cc === OUTAGE.cc);
    return { cfg, calls, fails, found, wrongTeam, unclear, perCause, inbox, models, fleetRate, wrongFlags, missedFlags, alerts, hit, falseAlerts,
      detectMin: hit ? hit.t - OUTAGE.start : null, firstFailT: firstOutageFail ? firstOutageFail.rec.t : null };
  }

  // ---------- Rendering ----------
  const S = { tab: "v1.0", custom: { ...DEFAULT_V2, name: "Your rules" }, filter: "mistakes", sel: null };
  const $ = (id) => document.getElementById(id);
  const cfgNow = () => (S.tab === "v1.0" ? DEFAULT_V1 : S.tab === "v2.0" ? DEFAULT_V2 : S.custom);
  const keyName = (k) => { const [a, c] = k.split("|"); return ACQ[a] + (c ? " in " + c : " (all countries)"); };

  function rulesHtml() {
    if (S.tab !== "Your rules") return `<div class="label">What ${S.tab} does</div><p class="small" style="margin:0">${esc(RELEASE_TEXT[S.tab])}</p>`;
    const c = S.custom;
    const cb = (k, t) => `<label class="small" style="display:block"><input type="checkbox" data-k="${k}" ${c[k] ? "checked" : ""}> ${t}</label>`;
    const sel = (k, t, opts) => `<label class="small" style="display:block;margin:4px 0">${t} <select data-k="${k}" style="width:auto;padding:4px 8px">${opts.map(([v, l]) => `<option value="${v}" ${String(c[k]) === String(v) ? "selected" : ""}>${l}</option>`).join("")}</select></label>`;
    const num = (k, t, min, max) => `<label class="small" style="display:inline-block;margin:4px 12px 4px 0">${t} <input type="number" data-k="${k}" value="${c[k]}" min="${min}" max="${max}" style="width:78px;padding:4px 8px"></label>`;
    const to = [["issuer", "issuer decline"], ["device_nfc", "device fault"], ["acquirer", "acquirer problem"], ["duplicate", "duplicate"], ["store_network", "store network"], ["unclear", "review queue"]];
    return `<div class="label">Your rules (start from v2.0, change anything, the scores update)</div><div class="grid3">
      <div>${cb("attest", "Read the attestation verdict")}${cb("seePhone", "Read the wallet ‘see phone’ outcome")}${cb("nfc", "Read NFC read losses")}${num("nfcLost", "losses ≥", 1, 9)}${cb("pin", "Read the PIN timer")}${num("pinMs", "timeout ms ≥", 1000, 120000)}</div>
      <div>${sel("dup", "Same card again within", [["off", "off"], ["approved", "after an approval"], ["answered", "after any answered attempt"]])}${num("dupS", "seconds", 5, 600)}${sel("c05", "Code 05 means", to)}${sel("c94", "Code 94 means", to)}${sel("timeoutTo", "Timeout, 91, 96 mean", to)}${sel("noNet", "No network means", to)}${sel("fallback", "Anything else", to)}</div>
      <div>${sel("monScope", "Outage monitor per", [["acquirer", "acquirer"], ["acqCountry", "acquirer and country"]])}${num("monW", "window", 3, 100)}${num("monK", "failures ≥", 1, 100)}${cb("monNoNet", "Count no-network attempts as acquirer failures")}${num("flagMin", "Flag a model at device faults ≥", 1, 99)}${num("flagRatio", "and rate ≥ × fleet (0 = off)", 0, 10)}</div></div>`;
  }

  function stat(label, v, sub, tone) { return `<div class="card"><div class="label">${label}</div><div class="stat">${v}</div><div class="small note">${sub}</div>${tone ? `<span class="pill ${tone[0]}">${tone[1]}</span>` : ""}</div>`; }

  function chart(res) {
    // Festival (Tarnvik in DK) attempts per 5 minutes, 17:00 to 22:00, failed vs approved, with the true outage and the alert.
    const t0 = 17 * 60, t1 = 22 * 60, W = 860, H = 210, padL = 34, padB = 22, bw = (W - padL - 24) / ((t1 - t0) / 5);
    const bins = Array.from({ length: (t1 - t0) / 5 }, () => [0, 0]);
    for (const d of DATA) if (d.rec.acqKey === "TAR" && d.rec.cc === "DK" && d.rec.t >= t0 && d.rec.t < t1) bins[Math.floor((d.rec.t - t0) / 5)][d.rec.shown === "Approved" ? 0 : 1]++;
    const max = Math.max(4, ...bins.map((b) => b[0] + b[1]));
    const y = (v) => (H - padB) - (v / max) * (H - padB - 56), x = (t) => padL + ((t - t0) / 5) * bw;
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Festival attempts per 5 minutes">`;
    s += `<rect x="${x(OUTAGE.start)}" y="4" width="${x(OUTAGE.end) - x(OUTAGE.start)}" height="${H - padB - 4}" fill="#fbe7e5"/><text x="${x(OUTAGE.start) + 4}" y="16" font-size="11" fill="#b3261e">true outage ${hm(OUTAGE.start)} to ${hm(OUTAGE.end)}</text>`;
    bins.forEach((b, i) => { const xx = padL + i * bw + 1; s += `<rect x="${xx}" y="${y(b[0])}" width="${bw - 2}" height="${(H - padB) - y(b[0])}" fill="#c9e6d4"/><rect x="${xx}" y="${y(b[0] + b[1])}" width="${bw - 2}" height="${y(b[0]) - y(b[0] + b[1])}" fill="#b3261e"/>`; });
    for (let t = t0; t <= t1; t += 60) s += `<text x="${x(t)}" y="${H - 6}" font-size="11" fill="#5d6170" text-anchor="middle">${hm(t)}</text>`;
    s += `<text x="4" y="${y(max) + 4}" font-size="11" fill="#5d6170">${max}</text><text x="4" y="${H - padB}" font-size="11" fill="#5d6170">0</text>`;
    res.alerts.filter((a) => a.t >= t0 && a.t < t1).forEach((a) => { const good = a === res.hit; s += `<line x1="${x(a.t)}" x2="${x(a.t)}" y1="4" y2="${H - padB}" stroke="${good ? "#2f5bea" : "#8a5a00"}" stroke-width="2" stroke-dasharray="${good ? "" : "4 3"}"/><text x="${x(a.t) + 4}" y="${good ? 32 : 46}" font-size="11" fill="${good ? "#2f5bea" : "#8a5a00"}">alert ${hm(a.t)}: ${esc(keyName(a.key))}</text>`; });
    return s + "</svg>";
  }

  function render() {
    const cfg = cfgNow(), res = run(cfg), nF = res.fails.length;
    $("sfp-tabs").innerHTML = ["v1.0", "v2.0", "Your rules"].map((t) => `<button data-tab="${t}" class="${t === S.tab ? "on" : ""}">${t}</button>`).join("");
    $("sfp-rules").innerHTML = rulesHtml();
    const det = res.hit ? `${Math.round(res.detectMin)} min` : "missed";
    $("sfp-stats").innerHTML =
      stat("Causes found", `${res.found}<small> / ${nF}</small>`, `failed attempts whose true cause this release named (${Math.round((100 * res.found) / nF)}%)`) +
      stat("Wrong blame", `${res.wrongTeam}<small> tickets</small>`, `sent to a team that does not own the cause; ${res.unclear} more went to the review queue`) +
      stat("Device models flagged by mistake", `${res.wrongFlags}`, `${res.models.filter((m) => m.flagged).map((m) => m.m).join(", ") || "no models"} flagged; ${res.missedFlags ? "the real problem model was missed" : "the real problem model was caught"}`) +
      stat("Acquirer outage spotted after", det, res.hit ? `first alert ${hms(res.hit.t)} for ${esc(keyName(res.hit.key))}; outage began ${hm(OUTAGE.start)}` : `no alert for Tarnvik Acquiring during the ${hm(OUTAGE.start)} to ${hm(OUTAGE.end)} outage`, res.hit ? null : ["bad", "not detected"]) +
      stat("False outage alerts", `${res.falseAlerts.length}`, res.falseAlerts.length ? res.falseAlerts.map((a) => `${hm(a.t)} ${esc(keyName(a.key))}`).join("; ") : "no alert outside the real outage") +
      stat("Attempts in the log", `${DATA.length}`, `${nF} failed, ${DATA.length - nF} approved, all showing the same generic E-100 on failure`);
    $("sfp-chart").innerHTML = `<div class="label">Sommerlyd Festival bars (Tarnvik Acquiring, DK): attempts per 5 minutes, failed in red</div>${chart(res)}<div class="small note">Solid blue line: this release's first correct outage alert. Dashed: alerts on the wrong scope or outside the outage.</div>`;
    // per cause
    $("sfp-causes").innerHTML = `<tr><th>True cause (hand mark)</th><th>Owner</th><th>Failures</th><th>Named correctly</th><th>Sent to the wrong team</th></tr>` +
      TRUE_CAUSES.map((c) => { const p = res.perCause[c]; const wrong = Object.entries(p.sentTo).map(([t, n]) => `${esc(t)} ${n}`).join(", ");
        return `<tr><td>${CAUSES[c].label}</td><td class="small">${esc(CAUSES[c].team)}</td><td>${p.n}</td><td><span class="pill ${p.found === p.n ? "good" : p.found ? "warn" : "bad"}">${p.found}/${p.n}</span></td><td class="small">${wrong || "none"}</td></tr>`; }).join("");
    $("sfp-models").innerHTML = `<tr><th>Device model</th><th>Attempts</th><th>Called device faults</th><th>Real device faults</th><th>Flag</th></tr>` +
      res.models.map((m) => `<tr><td>${m.m} <span class="small note">${MODELS[m.m].os}, ${MODELS[m.m].form}</span></td><td>${m.n}</td><td>${m.f} <span class="small note">(${(100 * m.rate).toFixed(1)}%)</span></td><td>${m.trueF}</td><td>${m.flagged ? `<span class="pill ${m.truth ? "good" : "bad"}">${m.truth ? "flagged, right" : "flagged, wrong"}</span>` : m.truth ? '<span class="pill bad">missed</span>' : '<span class="pill good">not flagged</span>'}</td></tr>`).join("") +
      `<tr><td colspan="5" class="small note">Fleet rate of called device faults: ${(100 * res.fleetRate).toFixed(1)}% of attempts.</td></tr>`;
    // failures list
    const rows = res.fails.filter((x) => S.filter === "all" || (S.filter === "mistakes" ? x.call !== x.d.truth.cause : x.d.truth.cause === S.filter));
    $("sfp-filter").innerHTML = [["mistakes", "Mistakes only"], ["all", "All failures"]].concat(TRUE_CAUSES.map((c) => [c, CAUSES[c].label])).map(([v, l]) => `<option value="${v}" ${S.filter === v ? "selected" : ""}>${l}</option>`).join("");
    $("sfp-count").textContent = `${rows.length} attempt${rows.length === 1 ? "" : "s"}`;
    $("sfp-table").innerHTML = `<tr><th>Time</th><th>Attempt</th><th>Merchant</th><th>Device</th><th>Code</th><th>Hand mark</th><th>${esc(cfg.name)} said</th></tr>` +
      rows.map((x) => { const r = x.d.rec, ok = x.call === x.d.truth.cause, team = CAUSES[x.call].team;
        return `<tr data-id="${r.id}" style="cursor:pointer${S.sel === r.id ? ";background:#e8eefe" : ""}"><td class="mono small">${hms(r.t)}</td><td class="mono small">${r.id}</td><td class="small">${esc(r.merchant)} <span class="note">${r.cc}</span></td><td class="small">${esc(r.model)}</td><td class="mono small">${r.resp || "none"}</td><td class="small">${CAUSES[x.d.truth.cause].label}</td><td class="small"><span class="pill ${ok ? "good" : x.call === "unclear" ? "warn" : team === x.d.truth.team ? "warn" : "bad"}">${CAUSES[x.call].label}</span></td></tr>`; }).join("");
    renderSel(res);
  }

  function renderSel(res) {
    const i = DATA.findIndex((d) => d.rec.id === S.sel);
    if (i < 0) { $("sfp-why").innerHTML = '<div class="small note">Click a row to see the raw log line, the hand mark and this release\'s call.</div>'; $("sfp-log").textContent = "(no row selected)"; return; }
    const d = DATA[i], call = res.calls[i];
    $("sfp-why").innerHTML = `<div class="label">${d.rec.id} · ${hms(d.rec.t)} · ${esc(d.rec.merchant)}</div>
      <div class="small"><b>Hand mark:</b> ${CAUSES[d.truth.cause].label} → ${esc(d.truth.team)}</div><div class="small" style="margin:6px 0">${esc(d.truth.why)}</div>
      <div class="small"><b>${esc(res.cfg.name)}:</b> <span class="pill ${call === d.truth.cause ? "good" : "bad"}">${CAUSES[call].label}</span> → ${esc(CAUSES[call].team)}</div>`;
    $("sfp-log").textContent = JSON.stringify(d.rec, (k, v) => (k === "t" ? hms(v) : k === "acqKey" || k === "mid" ? undefined : v), 1);
  }

  window.addEventListener("DOMContentLoaded", () => {
    $("sfp-tabs").onclick = (e) => { const b = e.target.closest("button[data-tab]"); if (b) { S.tab = b.dataset.tab; render(); } };
    $("sfp-rules").onchange = (e) => { const el = e.target, k = el.dataset && el.dataset.k; if (!k) return;
      S.custom[k] = el.type === "checkbox" ? el.checked : el.type === "number" ? Math.max(+el.min || 0, Math.min(+el.max || 1e9, +el.value || 0)) : el.value; render(); };
    $("sfp-filter").onchange = (e) => { S.filter = e.target.value; render(); };
    $("sfp-table").onclick = (e) => { const tr = e.target.closest("tr[data-id]"); if (tr) { S.sel = tr.dataset.id; render(); } };
    render();
  });
})();
