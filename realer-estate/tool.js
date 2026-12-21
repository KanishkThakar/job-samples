/* Undervalued listing scoring test set (demo). Thirteen invented NYC-style listings for sale and rent with hard cases
   planted on purpose: a unit that needs a gut renovation, a co-op with high monthly maintenance, a listing whose square
   footage is wrong against its floor plan, a rent-stabilized unit with a preferential rent that can rise at renewal, the
   same apartment listed twice by two brokers, two units in one building, and plain fair-priced units. Each listing has a
   hand-marked fair range, verdict and reason. Each model release is a set of pricing behaviours; every release is run
   through the set and scored for false deals, missed deals and duplicate alerts. Streets, areas, brokers and prices are
   invented. Not investment advice. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Invented comparables per invented area: sale price per square foot (USD) and yearly rent per square foot (USD).
  const AREAS = { "Brennick Heights": { sale: 1400, rent: 72 }, Ashwick: { sale: 1100, rent: 60 }, Lindenmoor: { sale: 900, rent: 50 } };
  const NORM_CHARGES = 1.5; // USD per square foot per month, invented norm for common charges or maintenance
  const HORIZON = 120; // months of excess maintenance added to the price (simplified placeholder)
  const DEAL = 0.10; // a deal needs an effective cost at least 10% below fair value
  const BAND = 0.05; // hand-marked fair range is fair value plus or minus 5%

  // Listings. sqftListed: what the listing says; sqftPlan: from the floor plan. rent listings: rent is the current
  // (possibly preferential) rent, legal is the registered rent that renewal can move to. Hand-marked verdict and reason.
  const L = [
    { id: "L01", kind: "sale", type: "condo", area: "Brennick Heights", addr: "12 Pellam Street, Apt 4B", broker: "Tamsel Realty", beds: 2, sqftListed: 1000, sqftPlan: 1000, ask: 1200000, charges: 1500, reno: 0,
      trap: "plain deal", hand: "deal", why: "Move-in ready, charges at the norm, priced 14% under comparables." },
    { id: "L02", kind: "sale", type: "co-op", area: "Ashwick", addr: "88 Venmore Avenue, Apt 2C", broker: "Corvid Lane Homes", beds: 1, sqftListed: 700, sqftPlan: 700, ask: 640000, charges: 2650, reno: 0,
      trap: "high-maintenance co-op", hand: "not", why: "Maintenance of 2,650 a month is 1,600 over the norm; over ten years that outweighs the low price." },
    { id: "L03", kind: "sale", type: "condo", area: "Lindenmoor", addr: "301 Ostlin Street, Apt 6F", broker: "Tamsel Realty", beds: 2, sqftListed: 1100, sqftPlan: 1100, ask: 690000, charges: 1650, reno: 260000,
      trap: "gut renovation", hand: "not", why: "Needs a gut renovation estimated at 260,000; ask plus work is near fair value." },
    { id: "L04", kind: "sale", type: "condo", area: "Brennick Heights", addr: "45 Darrowgate Place, Apt 9A", broker: "Hollin Key Brokerage", beds: 2, sqftListed: 1300, sqftPlan: 950, ask: 1260000, charges: 1425, reno: 0,
      trap: "wrong square footage", hand: "not", why: "Listing says 1,300 sq ft; the floor plan measures 950. Priced at the 950 sq ft fair value." },
    { id: "L05", kind: "rent", type: "rent-stabilized", area: "Ashwick", addr: "17 Harkell Street, Apt 3D", broker: "Corvid Lane Homes", beds: 1, sqftListed: 650, sqftPlan: 650, rent: 2600, legal: 3700,
      trap: "preferential rent", hand: "not", why: "Preferential rent of 2,600 can move to the 3,700 registered rent at renewal; two-year average is near fair rent." },
    { id: "L06", kind: "rent", type: "market rent", area: "Lindenmoor", addr: "260 Ostlin Street, Apt 1A", broker: "Hollin Key Brokerage", beds: 2, sqftListed: 900, sqftPlan: 900, rent: 3300, legal: 3300,
      trap: "plain deal", hand: "deal", why: "Market-rate rent 12% under comparables, no renewal jump." },
    { id: "L07", kind: "sale", type: "condo", area: "Brennick Heights", addr: "12 Pellam St #4B", broker: "Hollin Key Brokerage", beds: 2, sqftListed: 1000, sqftPlan: 1000, ask: 1195000, charges: 1500, reno: 0,
      trap: "duplicate listing", hand: "dup", dupOf: "L01", why: "Same apartment as L01, listed by a second broker. One alert only." },
    { id: "L08", kind: "sale", type: "co-op", area: "Ashwick", addr: "5 Quillmere Avenue, Apt 7E", broker: "Tamsel Realty", beds: 2, sqftListed: 950, sqftPlan: 950, ask: 1020000, charges: 1400, reno: 0,
      trap: "fair-priced", hand: "not", why: "Priced 2% under comparables with normal maintenance: fair, not a deal." },
    { id: "L09", kind: "sale", type: "condo", area: "Brennick Heights", addr: "230 Venmore Avenue, Apt 5A", broker: "Tamsel Realty", beds: 1, sqftListed: 800, sqftPlan: 800, ask: 1090000, charges: 1200, reno: 0,
      trap: "same building, different unit", hand: "not", why: "Fair-priced unit; shares a building and bedroom count with L10." },
    { id: "L10", kind: "sale", type: "condo", area: "Brennick Heights", addr: "230 Venmore Ave, Apt 3A", broker: "Corvid Lane Homes", beds: 1, sqftListed: 800, sqftPlan: 800, ask: 980000, charges: 1200, reno: 0,
      trap: "same building, different unit", hand: "deal", why: "A different unit from L09 in the same building, 12.5% under comparables. Not a duplicate." },
    { id: "L11", kind: "rent", type: "rent-stabilized", area: "Lindenmoor", addr: "74 Harkell Street, Apt 2B", broker: "Hollin Key Brokerage", beds: 1, sqftListed: 800, sqftPlan: 800, rent: 2700, legal: 2800,
      trap: "preferential rent", hand: "deal", why: "Preferential rent sits only 100 under the registered rent; still well under fair rent after renewal." },
    { id: "L12", kind: "sale", type: "condo", area: "Ashwick", addr: "9 Darrowgate Place, Apt 11C", broker: "Corvid Lane Homes", beds: 1, sqftListed: 720, sqftPlan: 720, ask: 790000, charges: 1080, reno: 0,
      trap: "fair-priced", hand: "not", why: "Priced at comparables: fair, not a deal." },
    { id: "L13", kind: "rent", type: "rent-stabilized", area: "Ashwick", addr: "17 Harkell St., #3D", broker: "Tamsel Realty", beds: 1, sqftListed: 650, sqftPlan: 650, rent: 2600, legal: 3700,
      trap: "duplicate listing", hand: "dup", dupOf: "L05", why: "Same apartment as L05, listed by a second broker." },
  ];

  // Pricing behaviours. GOLD is the hand rule the verdicts follow; releases are invented model versions.
  const GOLD = { sqft: "plan", reno: "add", maint: "excess", rent: "blend", dedupe: "unit" };
  const RELEASES = {
    "Release A": { sqft: "listed", reno: "ignore", maint: "ignore", rent: "current", dedupe: "none" },
    "Release B": { sqft: "plan", reno: "add", maint: "ignore", rent: "current", dedupe: "building_beds" },
  };
  const OPTIONS = {
    sqft: [["listed", "square footage from the listing text"], ["plan", "square footage from the floor plan"]],
    reno: [["ignore", "ignore renovation needs"], ["add", "add estimated renovation cost"]],
    maint: [["ignore", "ignore monthly charges"], ["excess", "add 120 months of charges above the norm"]],
    rent: [["current", "use the current rent"], ["blend", "average current and renewal rent over 2 years"]],
    dedupe: [["none", "no duplicate check"], ["building_beds", "same building and bedroom count"], ["unit", "same building and unit"]],
  };
  const LABEL = { sqft: "Square footage", reno: "Renovation", maint: "Co-op and condo charges", rent: "Rent used", dedupe: "Duplicate check" };
  let custom = Object.assign({}, RELEASES["Release B"]);

  // Address normalisation: "12 Pellam Street, Apt 4B" and "12 Pellam St #4B" give building "12 pellam st", unit "4b".
  function parseAddr(a) {
    const t = a.toLowerCase().replace(/[.,#]/g, " ").replace(/\bstreet\b/g, "st").replace(/\bavenue\b/g, "ave").replace(/\bplace\b/g, "pl")
      .replace(/\b(apt|apartment|unit)\b/g, " ").split(/\s+/).filter(Boolean);
    return { building: t.slice(0, -1).join(" "), unit: t[t.length - 1] };
  }
  const dupKey = (x, mode) => { const p = parseAddr(x.addr); return mode === "unit" ? p.building + "|" + p.unit : p.building + "|" + x.beds + "bd"; };

  // Prices one listing under a behaviour set. Money stays exact: every input is a whole dollar amount.
  function price(x, cfg) {
    const sqft = cfg.sqft === "plan" ? x.sqftPlan : x.sqftListed, A = AREAS[x.area];
    if (x.kind === "sale") {
      const fair = A.sale * sqft, excess = Math.max(0, x.charges - NORM_CHARGES * sqft);
      const eff = x.ask + (cfg.reno === "add" ? x.reno : 0) + (cfg.maint === "excess" ? excess * HORIZON : 0);
      return { sqft, fair, eff, disc: 1 - eff / fair };
    }
    const fair = (A.rent * sqft) / 12, eff = cfg.rent === "blend" ? (x.rent + x.legal) / 2 : x.rent;
    return { sqft, fair, eff, disc: 1 - eff / fair };
  }
  function runRelease(cfg) {
    const seen = {};
    return L.map((x) => {
      const p = price(x, cfg), flagged = p.disc >= DEAL - 1e-12;
      let suppressedBy = null;
      if (cfg.dedupe !== "none") { const k = dupKey(x, cfg.dedupe); if (seen[k]) suppressedBy = seen[k]; else seen[k] = x.id; }
      return { x, p, flagged, suppressedBy, alert: flagged && !suppressedBy };
    });
  }
  // Scoring against the hand-marked verdicts.
  function score(cfg) {
    const res = runRelease(cfg).map((r) => {
      const h = r.x.hand;
      const outcome = h === "dup" ? (r.alert ? "duplicate alert" : "right") : h === "deal" ? (r.alert ? "right" : "missed deal") : r.alert ? "false deal" : "right";
      return Object.assign(r, { outcome, ok: outcome === "right" });
    });
    const n = (o) => res.filter((r) => r.outcome === o).length;
    return { res, falseDeals: n("false deal"), missed: n("missed deal"), dupAlerts: n("duplicate alert"), right: n("right"), alerts: res.filter((r) => r.alert).length };
  }

  // Rendering.
  const $ = (id) => document.getElementById(id);
  const money = (v) => "$" + Math.round(v).toLocaleString("en-US");
  const pct = (v) => (Math.abs(v) * 100).toFixed(1) + "%" + (v < 0 ? " over" : " under");
  let rel = "Release A", onlyBad = false;
  const cfgOf = (v) => (v === "Custom" ? custom : RELEASES[v]);
  function render() {
    $("rqv-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="${v === rel ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("rqv-custom").style.display = rel === "Custom" ? "" : "none";
    const S = score(cfgOf(rel)), base = score(RELEASES["Release A"]);
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("rqv-stats").innerHTML = stat(S.falseDeals, S.falseDeals === 1 ? "false deal alerted" : "false deals alerted", S.falseDeals) + stat(S.missed, S.missed === 1 ? "missed deal" : "missed deals", S.missed)
      + stat(S.dupAlerts, S.dupAlerts === 1 ? "duplicate alert" : "duplicate alerts", S.dupAlerts)
      + `<div class="card"><div class="stat" style="color:var(--${S.right === L.length ? "good" : "warn"})">${S.right}<small> / ${L.length}</small></div><div class="small note">listings handled right (${S.alerts} alerts sent)</div></div>`;
    if (rel === "Release A") $("rqv-reg").textContent = "Release A is the baseline. A deal needs an effective cost at least 10% under the fair value from invented comparables.";
    else {
      const fixed = S.res.filter((r, i) => r.ok && !base.res[i].ok).map((r) => r.x.id), broke = S.res.filter((r, i) => !r.ok && base.res[i].ok).map((r) => r.x.id);
      $("rqv-reg").innerHTML = `Against Release A: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    const traps = [...new Set(L.map((x) => x.trap))];
    $("rqv-traps").innerHTML = `<div class="label">Listings handled right, by planted case</div>` + traps.map((t) => {
      const xs = S.res.filter((r) => r.x.trap === t), p = xs.filter((r) => r.ok).length;
      return `<div class="rqv-trap small"><span>${esc(t)}</span><div class="bar"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    const rows = S.res.filter((r) => !onlyBad || !r.ok).map((r) => {
      const x = r.x, g = price(x, GOLD), unit = x.kind === "rent" ? "/mo" : "";
      const pill = r.ok ? '<span class="pill good">right</span>' : `<span class="pill bad">${r.outcome}</span>`;
      const alert = r.suppressedBy ? `merged into ${r.suppressedBy}` : r.alert ? "alert sent" : "no alert";
      const hand = x.hand === "dup" ? `duplicate of ${x.dupOf}` : x.hand === "deal" ? "deal" : "not a deal";
      const facts = x.kind === "sale" ? `${x.type}, ${x.beds} bd, ${x.sqftListed.toLocaleString("en-US")} sq ft listed${x.sqftPlan !== x.sqftListed ? `, ${x.sqftPlan.toLocaleString("en-US")} on plan` : ""}, ask ${money(x.ask)}, charges ${money(x.charges)}/mo${x.reno ? `, needs work est. ${money(x.reno)}` : ""}`
        : `${x.type}, ${x.beds} bd, ${x.sqftPlan} sq ft, rent ${money(x.rent)}/mo${x.legal !== x.rent ? `, registered ${money(x.legal)}/mo` : ""}`;
      return `<tr class="${r.ok ? "" : "rqv-bad"}"><td class="mono">${x.id}</td><td><b>${esc(x.addr)}</b><div class="small note">${esc(x.area)} · ${esc(x.broker)}</div><div class="small">${esc(facts)}</div></td>
        <td class="small">${esc(x.trap)}</td><td class="mono small">${money(r.p.eff)}${unit}<br>fair ${money(r.p.fair)}${unit}<br>${pct(r.p.disc)}</td><td class="small">${alert}</td>
        <td class="small">${hand}<br><span class="mono">${money(g.fair * (1 - BAND))} to ${money(g.fair * (1 + BAND))}${unit}</span><div class="note">${esc(x.why)}</div></td><td>${pill}</td></tr>`;
    }).join("");
    $("rqv-list").innerHTML = rows ? `<div class="tablewrap rqv-scroll"><table><thead><tr><th>ID</th><th>Listing (invented)</th><th>Planted case</th><th>${esc(rel)} estimate</th><th>${esc(rel)} action</th><th>Hand-marked fair range and verdict</th><th>Result</th></tr></thead><tbody>${rows}</tbody></table></div>`
      : '<p class="note">Every listing is handled right by this release.</p>';
  }
  function renderStatic() {
    $("rqv-custom").innerHTML = `<div class="label">Build your own release</div><div class="rqv-split">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="rqv-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("rqv-rules").innerHTML = `<div class="label">Hand-marking rule (invented, simplified)</div><ul class="small" style="margin:4px 0 0;padding-left:18px">
      <li>Fair value: invented comparable price per sq ft for the area times floor-plan sq ft (rent: yearly rent per sq ft times sq ft, divided by 12).</li>
      <li>Effective cost: ask plus estimated renovation plus 120 months of charges above ${NORM_CHARGES.toFixed(2)} per sq ft a month; rent: average of current and registered rent over a two-year horizon.</li>
      <li>Deal: effective cost at least 10% under fair value. Fair range shown is fair value plus or minus 5%.</li>
      <li>One alert per apartment: same building and same unit is a duplicate.</li></ul>
      <div class="small note" style="margin-top:6px">Comparables per sq ft: ${Object.entries(AREAS).map(([a, v]) => `${esc(a)} sale ${money(v.sale)}, rent ${money(v.rent)} a year`).join("; ")}.</div>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("rqv-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { rel = v; render(); } };
    $("rqv-filter").onchange = () => { onlyBad = $("rqv-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("rqv-c-" + k).onchange = () => { custom[k] = $("rqv-c-" + k).value; render(); }));
    render();
  });
  if (typeof module !== "undefined") module.exports = { L, GOLD, RELEASES, price, score, parseAddr }; // Node test hook
})();
