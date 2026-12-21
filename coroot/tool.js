/* Root cause analysis incident replay set (demo). Nine invented incidents on an invented shop's service map, each
   simulated minute by minute: request samples per service give real p50/p95/p99 and error rates, plus node CPU,
   CPU delay, retries, DNS and TLS errors, restarts, Postgres lock waits and disk latency, Redis evictions and
   deployments. A frontend SLO (availability and latency, multiwindow burn rate) decides when each incident is
   detected. Two root cause analysis versions are replayed in time order on the data seen so far and scored against
   the hand-marked true causes: right causes, wrong blames, evidence cited and time to answer.
   All services, incidents and numbers are synthetic. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // ---------- maths ----------
  function quantile(sorted, p) {                       // linear interpolation between order statistics (R type 7)
    if (!sorted.length) return NaN;
    const h = (sorted.length - 1) * p, lo = Math.floor(h), hi = Math.min(lo + 1, sorted.length - 1);
    return sorted[lo] + (h - lo) * (sorted[hi] - sorted[lo]);
  }
  const median = (xs) => quantile(xs.slice().sort((a, b) => a - b), 0.5);
  function erf(x) { const s = Math.sign(x); x = Math.abs(x); const t = 1 / (1 + 0.3275911 * x); return s * (1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x)); }
  const Phi = (z) => 0.5 * (1 + erf(z / Math.SQRT2));
  const SIGMA = 0.5;                                   // log-normal spread of request latency
  const pOver = (mean, thr) => (mean <= 0 ? 0 : 1 - Phi((Math.log(thr) - (Math.log(mean) - SIGMA * SIGMA / 2)) / SIGMA));

  // ---------- invented service map ----------
  const CALLS = { frontend: [["api-gateway", 1]], "api-gateway": [["auth", 1], ["checkout", 0.3], ["catalog", 0.7]], auth: [["idp", 0.4]], checkout: [["payments", 1], ["inventory", 2]],
    catalog: [["postgres", 2]], payments: [["postgres", 3]], inventory: [["redis", 1]] };
  const SVC = ["frontend", "api-gateway", "auth", "checkout", "catalog", "idp", "payments", "inventory", "postgres", "redis"];   // parents before children
  const DEPTH = { frontend: 0, "api-gateway": 1, auth: 2, checkout: 2, catalog: 2, idp: 3, payments: 3, inventory: 3, postgres: 4, redis: 4 };
  const NODE = { frontend: "node-a", "api-gateway": "node-a", auth: "node-a", catalog: "node-a", idp: "external", payments: "node-b", postgres: "node-b", "report-export": "node-b", checkout: "node-c", inventory: "node-c", redis: "node-c", coredns: "node-c" };
  const OWN = { frontend: 12, "api-gateway": 6, auth: 8, idp: 25, checkout: 20, catalog: 15, payments: 30, inventory: 8, postgres: 4, redis: 0.8 };
  const CPU_PER = { frontend: 0.004, "api-gateway": 0.002, auth: 0.003, idp: 0, checkout: 0.006, catalog: 0.004, payments: 0.008, inventory: 0.002, postgres: 0.0035, redis: 0.0005 };
  const CALLERS = {}; Object.entries(CALLS).forEach(([a, cs]) => cs.forEach(([b]) => (CALLERS[b] = CALLERS[b] || []).push(a)));
  const PAY_CAP = 150, TIMEOUT = 500, RETRIES = 3, N = 120, MIN = 60, BASE = 15;      // rps, ms, attempts after the first, samples per service-minute, minutes, baseline minutes
  const SLO = { avail: 0.995, latMs: 250, lat: 0.99, burn: 14.4, w1: 1, w2: 5 }      // short and long windows in minutes;

  // ---------- nine invented incidents ----------
  const INC = [
    { id: "I1", title: "Postgres lock contention; a scheduled report job starts 7 minutes later", tags: ["plain single cause", "bystander"], seed: 9101,
      faults: [{ k: "lock", from: 20, add: 140, wait: 420 }, { k: "batch", from: 27, cpu: 1.6, delay: 32 }],
      gold: { causes: ["postgres"], evidence: ["postgres.lock_wait"], trap: "report-export", why: "Lock waits on postgres rise at minute 20. The report job starts at 27, after the latency rise, and only adds a little CPU delay." } },
    { id: "I2", title: "Slow database that is really a noisy neighbour on node-b", tags: ["noisy neighbour"], seed: 9102,
      faults: [{ k: "neighbour", from: 18, cpu: 3.4, delay: 190, mult: 15 }],
      gold: { causes: ["report-export"], evidence: ["report-export.cpu", "postgres.cpu_delay", "node-b.cpu_util"], trap: "postgres", why: "report-export takes most of node-b's CPU at minute 18; postgres waits for CPU (CPU delay) and slows down without a matching rise in its own traffic." } },
    { id: "I3", title: "Catalog deploy lines up with a Redis memory limit", tags: ["coincident deploy"], seed: 9103,
      faults: [{ k: "deploy", svc: "catalog", at: 19, ver: "v3.2.0", err: 0 }, { k: "evict", from: 19, add: 210, ev: 850 }],
      gold: { causes: ["redis"], evidence: ["redis.evictions"], trap: "catalog", why: "Redis starts evicting keys at minute 19, inventory misses its cache and slows checkout. The catalog deploy in the same minute changes nothing on the failing path." } },
    { id: "I4", title: "Retry storm makes payments look broken", tags: ["retry storm"], seed: 9104,
      faults: [{ k: "blip", svc: "payments", from: 20, to: 22, add: 900 }],
      gold: { causes: ["checkout"], evidence: ["checkout.retries", "payments.rps"], trap: "payments", why: "A two-minute payments pause trips checkout's timeout; checkout retries 3 times with no backoff, payments load roughly quadruples while frontend traffic is flat, and payments stays overloaded after the pause ends." } },
    { id: "I5", title: "Expired certificate hidden behind generic 5xx errors", tags: ["hidden certificate fault"], seed: 9105,
      faults: [{ k: "cert", from: 30 }],
      gold: { causes: ["idp"], evidence: ["auth.tls_err"], trap: "auth", why: "The identity provider's certificate expires at minute 30. TLS handshakes from auth fail, so idp itself receives no requests and shows no errors, while auth and the gateway return 5xx." } },
    { id: "I6", title: "DNS failures look like an inventory bug", tags: ["hidden DNS fault"], seed: 9106,
      faults: [{ k: "dns", from: 24, fail: 0.3 }],
      gold: { causes: ["coredns"], evidence: ["inventory.dns_err", "coredns.restarts"], trap: "inventory", why: "coredns starts crash-looping at minute 24. 30% of inventory's lookups for the Redis host fail, so inventory errors while Redis sees fewer requests and looks healthy." } },
    { id: "I7", title: "Two faults at once: Postgres disk latency and a bad checkout deploy", tags: ["two faults"], seed: 9107,
      faults: [{ k: "disk", from: 20, ms: 42, add: 70 }, { k: "deploy", svc: "checkout", at: 23, ver: "v5.1.0", err: 0.25 }],
      gold: { causes: ["postgres", "checkout"], evidence: ["postgres.disk_ms", "deploy:checkout"], trap: "", why: "Postgres disk latency rises at minute 20 and checkout v5.1.0 adds errors at 23. Fixing either one leaves the SLO burning." } },
    { id: "I8", title: "Payments crash-loops (out of memory)", tags: ["plain single cause"], seed: 9108,
      faults: [{ k: "oom", svc: "payments", from: 25, err: 0.35 }],
      gold: { causes: ["payments"], evidence: ["payments.restarts"], trap: "", why: "Payments pods are OOM-killed and restart every minute from 25; about a third of its requests fail." } },
    { id: "I9", title: "Bad payments deploy", tags: ["plain single cause", "deploy"], seed: 9109,
      faults: [{ k: "deploy", svc: "payments", at: 21, ver: "v2.4.1", err: 0.3 }],
      gold: { causes: ["payments"], evidence: ["deploy:payments", "payments.err"], trap: "", why: "Payments v2.4.1 rolls out at minute 21 and 30% of its requests fail from then on." } },
  ];

  // ---------- simulator ----------
  function simulate(inc) {
    const R = rng(inc.seed); let spare = null;
    const gauss = () => { if (spare !== null) { const v = spare; spare = null; return v; } let u = 0; while (!u) u = R(); const v = R(), r = Math.sqrt(-2 * Math.log(u)); spare = r * Math.sin(2 * Math.PI * v); return r * Math.cos(2 * Math.PI * v); };
    const S = {}, put = (k, m, v) => { (S[k] = S[k] || new Array(MIN).fill(NaN))[m] = v; };
    const nz = (v, rel) => Math.max(0, v * (1 + rel * gauss()));
    const deploys = inc.faults.filter((f) => f.k === "deploy").map((f) => ({ min: f.at, svc: f.svc, ver: f.ver }));
    const slo = [];
    let f = 0;                                         // share of checkout -> payments calls that timed out last minute
    for (let m = 0; m < MIN; m++) {
      const on = (k) => inc.faults.filter((x) => x.k === k && m >= (x.from != null ? x.from : x.at) && (x.to == null || m < x.to));
      const st = { add: {}, mult: {}, err: {}, delay: { postgres: 0, payments: 0 }, lockWait: 0, diskMs: 0, evict: 0, reportCpu: 0.25, cert: false, dns: 0, crash: 0, payRestarts: 0 };
      const add = (s, v) => (st.add[s] = (st.add[s] || 0) + v), mul = (s, v) => (st.mult[s] = (st.mult[s] || 1) * v), err = (s, v) => (st.err[s] = 1 - (1 - (st.err[s] || 0)) * (1 - v));
      on("lock").forEach((x) => { const ramp = Math.min(1, (m - x.from + 1) / 3); add("postgres", x.add * ramp); st.lockWait += x.wait * ramp; });
      on("batch").forEach((x) => { st.reportCpu += x.cpu; st.delay.postgres += x.delay; st.delay.payments += x.delay * 0.4; add("postgres", 1.5); });
      on("neighbour").forEach((x) => { st.reportCpu += x.cpu; st.delay.postgres += x.delay; st.delay.payments += x.delay * 0.35; mul("postgres", x.mult); mul("payments", 1.4); });
      on("evict").forEach((x) => { st.evict += x.ev; add("inventory", x.add); err("inventory", 0.02); });
      on("blip").forEach((x) => add(x.svc, x.add));
      on("cert").forEach(() => (st.cert = true));
      on("dns").forEach((x) => { st.dns = x.fail; st.crash = 1; });
      on("disk").forEach((x) => { st.diskMs += x.ms; add("postgres", x.add); });
      on("deploy").forEach((x) => { if (x.err) err(x.svc, x.err); });
      on("oom").forEach((x) => { err(x.svc, x.err); st.payRestarts = 1; });
      // requests per second, top down; checkout retries payments calls that time out (no backoff)
      const rps = { frontend: 200 * (1 + 0.03 * gauss()) }, retryMult = 1 + f + f * f + f * f * f;
      for (const s of SVC) for (const [c, ratio] of CALLS[s] || []) rps[c] = (rps[c] || 0) + rps[s] * ratio * (s === "checkout" && c === "payments" ? retryMult : 1);
      if (st.cert) rps.idp = 0;                         // handshakes fail before any request reaches idp
      rps.redis *= 1 - st.dns;                          // lookups that fail never reach redis
      // latency (ms, mean) and error probability, bottom up
      const lat = {}, pe = {}; let shed = 0;
      for (const s of SVC.slice().reverse()) {
        let own = OWN[s] * (st.mult[s] || 1) + (st.add[s] || 0), e = 0.002;
        if (s === "payments") { const util = rps.payments / PAY_CAP; if (util >= 1) { own = 1500 + (st.add[s] || 0); shed = 1 - 1 / util; } else own = own / Math.max(0.04, 1 - util) + 0; e = 1 - (1 - e) * (1 - shed); }
        if (st.err[s]) e = 1 - (1 - e) * (1 - st.err[s]);
        let l = own, ok = 1 - e;
        for (const [c, ratio] of CALLS[s] || []) {
          let ce = pe[c];
          if (s === "auth" && c === "idp" && st.cert) ce = 1;
          if (s === "inventory" && c === "redis") ce = 1 - (1 - ce) * (1 - st.dns);
          if (s === "checkout" && c === "payments") ce = Math.max(ce, Math.pow(pOver(lat.payments, TIMEOUT), RETRIES + 1));
          l += ratio * (c === "idp" && st.cert ? 3 : lat[c]);
          ok *= ratio <= 1 ? 1 - ratio * ce : Math.pow(1 - ce, ratio);
        }
        lat[s] = l; pe[s] = 1 - ok;
      }
      f = pOver(lat.payments, TIMEOUT);
      // sampled requests -> percentiles and error rate per service
      for (const s of SVC) {
        if (rps[s] < 0.5) { ["p50", "p95", "p99", "err"].forEach((k) => put(s + "." + k, m, NaN)); put(s + ".rps", m, nz(rps[s], 0.02)); continue; }
        const xs = new Array(N); let errs = 0, slow = 0;
        for (let i = 0; i < N; i++) { xs[i] = lat[s] * Math.exp(SIGMA * gauss() - SIGMA * SIGMA / 2); if (R() < pe[s]) errs++; if (xs[i] > SLO.latMs) slow++; }
        xs.sort((a, b) => a - b);
        put(s + ".p50", m, quantile(xs, 0.5)); put(s + ".p95", m, quantile(xs, 0.95)); put(s + ".p99", m, quantile(xs, 0.99)); put(s + ".err", m, errs / N); put(s + ".rps", m, nz(rps[s], 0.02));
        if (s === "frontend") slo.push({ n: N, errs, slow });
        put(s + ".cpu", m, nz(rps[s] * CPU_PER[s], 0.04));
        put(s + ".restarts", m, s === "payments" ? st.payRestarts : 0);
        put(s + ".dns_err", m, s === "inventory" ? rps.inventory * st.dns : 0);
        put(s + ".tls_err", m, s === "auth" && st.cert ? rps.auth * 0.4 : 0);
        put(s + ".retries", m, s === "checkout" ? rps.checkout * (retryMult - 1) : 0);
        put(s + ".cpu_delay", m, Math.max(0, 4 + 0.8 * gauss() + (st.delay[s] || 0)));
      }
      put("postgres.lock_wait", m, Math.max(0, 3 + gauss() + st.lockWait)); put("postgres.disk_ms", m, Math.max(0.1, 2 + 0.3 * gauss() + st.diskMs));
      put("redis.evictions", m, Math.max(0, st.evict * (1 + 0.05 * gauss()))); put("report-export.cpu", m, nz(st.reportCpu, 0.05)); put("coredns.restarts", m, st.crash);
      ["node-a", "node-b", "node-c"].forEach((n) => {
        const used = Object.keys(NODE).filter((s) => NODE[s] === n).reduce((a, s) => a + (s === "report-export" ? S["report-export.cpu"][m] : S[s + ".cpu"] ? S[s + ".cpu"][m] || 0 : 0.05), 0);
        put(n + ".cpu_util", m, Math.min(1, used / 4));
      });
    }
    // anomaly z-scores against the first BASE minutes (median and MAD), computed once; onsets are confirmed one minute later
    const FLOOR = { err: 0.01, cpu_delay: 2, restarts: 0.2, retries: 1, dns_err: 0.5, tls_err: 0.5, lock_wait: 5, disk_ms: 1, evictions: 5, cpu_util: 0.03, cpu: 0.05 };
    const Z = {}, ON = {};
    for (const [k, xs] of Object.entries(S)) {
      const base = xs.slice(0, BASE).filter((v) => !isNaN(v)), med = median(base), mad = median(base.map((v) => Math.abs(v - med)));
      const scale = Math.max(1.4826 * mad, FLOOR[k.split(".")[1]] || 0, 0.05 * Math.abs(med));
      Z[k] = xs.map((v) => (isNaN(v) || isNaN(med) ? 0 : (v - med) / scale));
      ON[k] = null;
      for (let t = BASE; t < MIN - 1; t++) if (Math.abs(Z[k][t]) > 4 && Math.abs(Z[k][t + 1]) > 4 && Math.sign(Z[k][t]) === Math.sign(Z[k][t + 1])) { ON[k] = { t, dir: Math.sign(Z[k][t]) }; break; }
    }
    // SLO burn rates for the frontend
    const burn = (key, budget, w, m) => { let bad = 0, n = 0; for (let t = Math.max(0, m - w + 1); t <= m; t++) { bad += slo[t][key]; n += slo[t].n; } return bad / n / budget; };
    const B = { as: [], al: [], ls: [], ll: [] }; let detect = null;
    for (let m = 0; m < MIN; m++) {
      B.as.push(burn("errs", 1 - SLO.avail, SLO.w1, m)); B.al.push(burn("errs", 1 - SLO.avail, SLO.w2, m)); B.ls.push(burn("slow", 1 - SLO.lat, SLO.w1, m)); B.ll.push(burn("slow", 1 - SLO.lat, SLO.w2, m));
      if (detect === null && ((B.as[m] > SLO.burn && B.al[m] > SLO.burn) || (B.ls[m] > SLO.burn && B.ll[m] > SLO.burn))) detect = m;
    }
    return { S, Z, ON, B, detect, deploys, slo };
  }

  // ---------- two analysis versions, each sees only data up to minute m ----------
  const seen = (D, k, m, dir) => { const o = D.ON[k]; return o && o.t + 1 <= m && (!dir || o.dir === dir) ? o : null; };
  const SIGNALS = ["p95", "err"];
  function analyseV1(D, m) {                           // earliest anomaly wins; a deploy shortly before the first anomaly is blamed first
    let best = null;
    for (const s of SVC) { if (s === "frontend") continue; for (const k of SIGNALS) { const o = seen(D, s + "." + k, m, 1); if (o && (!best || o.t < best.t || (o.t === best.t && DEPTH[s] > DEPTH[best.s]))) best = { s, k, t: o.t }; } }
    if (!best) return { causes: [], evidence: [], note: "no anomaly yet" };
    const dep = D.deploys.find((d) => d.min <= m && best.t >= d.min && best.t <= d.min + 5);
    if (dep) return { causes: [dep.svc], evidence: ["deploy:" + dep.svc], note: `deploy ${dep.svc} ${dep.ver} at minute ${dep.min}, first anomaly at ${best.t}` };
    return { causes: [best.s], evidence: [best.s + "." + best.k], note: `earliest anomaly: ${best.s} ${best.k} at minute ${best.t}` };
  }
  const RESOURCE = ["p95", "err", "lock_wait", "disk_ms", "evictions", "restarts", "cpu_delay"];
  const anyUp = (D, s, m) => RESOURCE.map((k) => ({ k, o: seen(D, s + "." + k, m, 1) })).filter((x) => x.o).map((x) => ({ ...x, z: Math.abs(D.Z[s + "." + x.k][m]) }));
  function analyseV2(D, m) {                           // walk the service map from the SLO down, then check infrastructure hints on the suspect
    if (!anyUp(D, "frontend", m).length && !seen(D, "frontend.p95", m, 1)) return { causes: [], evidence: [], note: "no anomaly yet" };
    let s = "frontend"; const path = [s];
    for (;;) {
      const kids = (CALLS[s] || []).map(([c]) => ({ c, a: anyUp(D, c, m) })).filter((x) => x.a.length);
      if (!kids.length) break;
      kids.sort((x, y) => Math.max(...y.a.map((q) => q.z)) - Math.max(...x.a.map((q) => q.z)));
      s = kids[0].c; path.push(s);
    }
    const first = Math.min(...anyUp(D, s, m).map((x) => x.o.t).concat([99]));
    const dep = D.deploys.find((d) => d.svc === s && d.min <= m && first >= d.min && first <= d.min + 5);
    const via = "path " + path.join(" → ");
    if (dep) return { causes: [s], evidence: ["deploy:" + s, s + ".err"], note: `${via}; deploy ${dep.ver} at minute ${dep.min}` };
    if (seen(D, s + ".tls_err", m, 1)) { const c = (CALLS[s] || []).map(([x]) => x)[0]; return { causes: [c], evidence: [s + ".tls_err"], note: `${via}; TLS handshake errors from ${s} to ${c}` }; }
    if (seen(D, s + ".dns_err", m, 1)) return { causes: ["coredns"], evidence: [s + ".dns_err"].concat(seen(D, "coredns.restarts", m, 1) ? ["coredns.restarts"] : []), note: `${via}; DNS errors in ${s}` };
    if (seen(D, s + ".rps", m, 1) && !seen(D, "frontend.rps", m)) {
      const r = (CALLERS[s] || []).find((c) => seen(D, c + ".retries", m, 1));
      if (r) return { causes: [r], evidence: [r + ".retries", s + ".rps"], note: `${via}; ${s} load up while frontend traffic is flat, ${r} is retrying` };
    }
    if (seen(D, s + ".cpu_delay", m, 1)) {               // known flaw: does not check that the neighbour's CPU rose before the suspect slowed down
      const nb = Object.keys(NODE).filter((x) => NODE[x] === NODE[s] && x !== s && seen(D, x + ".cpu", m, 1)).sort((x, y) => D.Z[y + ".cpu"][m] - D.Z[x + ".cpu"][m])[0];
      if (nb) return { causes: [nb], evidence: [nb + ".cpu", s + ".cpu_delay"], note: `${via}; ${s} waits for CPU and ${nb} on ${NODE[s]} uses more CPU` };
    }
    const own = anyUp(D, s, m).filter((x) => x.k !== "p95" && x.k !== "err").map((x) => s + "." + x.k);
    return { causes: [s], evidence: own.length ? own : [s + ".p95"], note: `${via}; no infrastructure hint, blaming ${s}` };
  }
  const VERSIONS = { "analysis v1": analyseV1, "analysis v2": analyseV2 };

  // ---------- replay and score ----------
  const SIMS = {}; INC.forEach((i) => (SIMS[i.id] = simulate(i)));
  function replay(fn) {
    const out = {};
    for (const inc of INC) {
      const D = SIMS[inc.id], steps = [];
      for (let m = D.detect; m < MIN; m++) steps.push({ m, ...fn(D, m) });
      out[inc.id] = steps;
    }
    return out;
  }
  function scoreInc(inc, final, steps, detect) {
    const g = inc.gold, named = final.causes || [];
    const right = g.causes.filter((c) => named.includes(c)), wrong = named.filter((c) => !g.causes.includes(c));
    const ev = (final.evidence || []).some((e) => g.evidence.includes(e)) && right.length > 0;
    let tta = null;
    if (right.length === g.causes.length && !wrong.length && steps) {
      let t = null;
      for (const st of steps) { const ok = g.causes.every((c) => (st.causes || []).includes(c)) && (st.causes || []).every((c) => g.causes.includes(c)); if (ok && t === null) t = st.m; if (!ok) t = null; }
      if (t !== null) tta = t - detect;
    }
    return { right, wrong, ev, tta, full: right.length === g.causes.length && !wrong.length };
  }
  const RUNS = {}; Object.entries(VERSIONS).forEach(([k, fn]) => (RUNS[k] = replay(fn)));
  function scoreRun(name) {
    return INC.map((inc) => {
      const D = SIMS[inc.id];
      if (name === "Pasted") { const p = (PASTED || {})[inc.id] || {}; const fin = { causes: Array.isArray(p.causes) ? p.causes : [], evidence: Array.isArray(p.evidence) ? p.evidence : [] };
        const sc = scoreInc(inc, fin, null, D.detect); if (sc.full && Number.isFinite(p.answeredAt)) sc.tta = Math.max(0, p.answeredAt - D.detect); return { inc, final: fin, ...sc }; }
      const steps = RUNS[name][inc.id], fin = steps[steps.length - 1];
      return { inc, final: fin, ...scoreInc(inc, fin, steps, D.detect) };
    });
  }
  let PASTED = null;
  const totalCauses = INC.reduce((a, i) => a + i.gold.causes.length, 0);
  function summary(rows) {
    const tt = rows.filter((r) => r.tta !== null).map((r) => r.tta);
    return { right: rows.reduce((a, r) => a + r.right.length, 0), wrong: rows.reduce((a, r) => a + r.wrong.length, 0), ev: rows.filter((r) => r.ev).length, full: rows.filter((r) => r.full).length, tta: tt.length ? median(tt) : null };
  }

  // ---------- rendering ----------
  let cur = "analysis v1", sel = "I2", minute = null;
  const POS = { frontend: [60, 120], "api-gateway": [170, 120], auth: [290, 40], checkout: [290, 130], catalog: [290, 215], idp: [420, 25], payments: [420, 110], inventory: [420, 175], postgres: [545, 175], redis: [545, 95], "report-export": [545, 250], coredns: [420, 250] };
  function mapSvg(inc, D, m, answer) {
    const lines = [];
    Object.entries(CALLS).forEach(([a, cs]) => cs.forEach(([b]) => lines.push(`<line x1="${POS[a][0]}" y1="${POS[a][1]}" x2="${POS[b][0]}" y2="${POS[b][1]}" class="crt-edge"/>`)));
    const nodes = Object.keys(POS).map((s) => {
      const keys = Object.keys(D.ON).filter((k) => k.startsWith(s + "."));
      const hot = keys.some((k) => seen(D, k, m, 1)), cold = keys.some((k) => seen(D, k, m, -1));
      const gold = inc.gold.causes.includes(s), blamed = (answer.causes || []).includes(s);
      return `<g><rect x="${POS[s][0] - 48}" y="${POS[s][1] - 13}" width="96" height="26" rx="7" class="crt-n ${hot ? "crt-hot" : cold ? "crt-cold" : ""}"/>${gold ? `<rect x="${POS[s][0] - 52}" y="${POS[s][1] - 17}" width="104" height="34" rx="9" class="crt-gold"/>` : ""}<text x="${POS[s][0]}" y="${POS[s][1] + 4}" text-anchor="middle" class="crt-t">${esc(s)}</text>${blamed ? `<text x="${POS[s][0] + 44}" y="${POS[s][1] - 15}" class="crt-blame ${gold ? "crt-bok" : ""}">${gold ? "✓" : "✗"} blamed</text>` : ""}</g>`;
    }).join("");
    return `<svg viewBox="0 0 600 275" width="100%" role="img" aria-label="service map">${lines.join("")}<text x="545" y="228" text-anchor="middle" class="crt-sub">node-b batch job</text><text x="420" y="228" text-anchor="middle" class="crt-sub">cluster DNS</text>${nodes}</svg>`;
  }
  function burnSvg(D, inc, m) {
    const W = 600, H = 170, x = (t) => 34 + t * (W - 44) / (MIN - 1), maxB = Math.max(20, ...D.B.al, ...D.B.ll), y = (v) => H - 22 - Math.min(v, maxB) / maxB * (H - 36);
    const line = (arr, cls) => `<polyline class="${cls}" points="${arr.map((v, t) => x(t).toFixed(1) + "," + y(v).toFixed(1)).join(" ")}"/>`;
    const start = Math.min(...inc.faults.map((f) => (f.from != null ? f.from : f.at)));
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="SLO burn rate">
      <line x1="34" x2="${W - 10}" y1="${y(SLO.burn)}" y2="${y(SLO.burn)}" class="crt-thr"/><text x="${W - 12}" y="${y(SLO.burn) - 4}" text-anchor="end" class="crt-sub">burn ${SLO.burn}</text>
      <line x1="${x(start)}" x2="${x(start)}" y1="8" y2="${H - 22}" class="crt-fault"/><text x="${x(start) + 3}" y="16" class="crt-sub">fault</text>
      ${D.detect !== null ? `<line x1="${x(D.detect)}" x2="${x(D.detect)}" y1="8" y2="${H - 22}" class="crt-det"/><text x="${x(D.detect) + 3}" y="28" class="crt-sub">SLO alert</text>` : ""}
      <line x1="${x(m)}" x2="${x(m)}" y1="8" y2="${H - 22}" class="crt-now"/>
      ${line(D.B.al, "crt-al")}${line(D.B.ll, "crt-ll")}
      <text x="30" y="${y(0) + 4}" text-anchor="end" class="crt-sub">0</text><text x="30" y="${y(maxB) + 8}" text-anchor="end" class="crt-sub">${Math.round(maxB)}</text>
      ${[0, 15, 30, 45, 59].map((t) => `<text x="${x(t)}" y="${H - 6}" text-anchor="middle" class="crt-sub">${t}</text>`).join("")}</svg>`;
  }
  const fmt = (v, d) => (v == null || isNaN(v) ? "n/a" : (+v).toFixed(d));
  function render() {
    const rows = scoreRun(cur), sm = summary(rows), base = scoreRun("analysis v1");
    $("crt-ver").innerHTML = Object.keys(RUNS).concat(PASTED ? ["Pasted"] : []).map((k) => `<button class="${k === cur ? "on" : ""}" data-v="${esc(k)}">${esc(k)}</button>`).join("");
    $("crt-ver").querySelectorAll("button").forEach((b) => (b.onclick = () => { cur = b.dataset.v; render(); }));
    $("crt-stats").innerHTML = [["True causes named", `${sm.right}<small> / ${totalCauses}</small>`], ["Wrong blames", `${sm.wrong}<small> components</small>`], ["Incidents fully right", `${sm.full}<small> / ${INC.length}</small>`], ["Evidence cited", `${sm.ev}<small> incidents</small>`], ["Median time to answer", sm.tta === null ? "n/a" : `${fmt(sm.tta, 0)}<small> min after alert</small>`]].map(([l, v]) => `<div class="card"><div class="label">${l}</div><div class="stat">${v}</div></div>`).join("");
    const reg = rows.filter((r, i) => !r.full && base[i].full).map((r) => r.inc.id);
    $("crt-reg").innerHTML = cur === "analysis v1" ? "analysis v1 is the baseline." : reg.length ? `<span class="pill bad">regression</span> right in v1, wrong here: ${reg.join(", ")}` : '<span class="pill good">no regressions</span> against v1';
    $("crt-table").innerHTML = `<table><tr><th>Incident</th><th>Hard case</th><th>True cause</th><th>${esc(cur)} final answer</th><th>Time to answer</th></tr>${rows.map((r) => `<tr data-id="${r.inc.id}" style="cursor:pointer${r.inc.id === sel ? ";background:#f3f5fd" : ""}"><td class="mono">${r.inc.id}</td><td>${esc(r.inc.title)}</td><td class="mono small">${r.inc.gold.causes.map(esc).join(" + ")}</td><td><span class="pill ${r.full ? "good" : r.right.length ? "warn" : "bad"}">${r.full ? "right" : r.right.length ? "partly right" : "wrong"}</span> <span class="mono small">${esc((r.final.causes || []).join(" + ") || "none")}</span></td><td>${r.tta === null ? "n/a" : r.tta + " min"}</td></tr>`).join("")}</table>`;
    $("crt-table").querySelectorAll("tr[data-id]").forEach((tr) => (tr.onclick = () => { sel = tr.dataset.id; minute = null; render(); }));
    const inc = INC.find((i) => i.id === sel), D = SIMS[inc.id];
    const sl = $("crt-min"); sl.min = D.detect; sl.max = MIN - 1; if (minute === null) minute = MIN - 1; sl.value = minute;
    $("crt-min-v").textContent = `${minute} (alert at ${D.detect})`;
    const ans = (name) => { if (name === "Pasted") return rows.find((r) => r.inc.id === sel).final; return RUNS[name][sel].find((s) => s.m === minute) || { causes: [], evidence: [], note: "" }; };
    const a = ans(cur);
    $("crt-map").innerHTML = `<div class="label">Service map at minute ${minute} · red: anomaly up · grey-blue: anomaly down · gold ring: true cause</div>${mapSvg(inc, D, minute, a)}`;
    $("crt-says").innerHTML = Object.keys(RUNS).map((k) => { const x = ans(k), ok = inc.gold.causes.length === (x.causes || []).length && (x.causes || []).every((c) => inc.gold.causes.includes(c));
      return `<div class="small" style="margin:4px 0"><b>${esc(k)}</b> at minute ${minute}: <span class="pill ${ok ? "good" : (x.causes || []).some((c) => inc.gold.causes.includes(c)) ? "warn" : "bad"}">${esc((x.causes || []).join(" + ") || "no answer")}</span> <span class="note">${esc(x.note || "")}; evidence ${esc((x.evidence || []).join(", ") || "none")}</span></div>`; }).join("") +
      `<div class="small note" style="margin-top:6px"><b>Hand-marked:</b> ${esc(inc.gold.why)} Proof: <span class="mono">${inc.gold.evidence.map(esc).join(", ")}</span>.</div>`;
    $("crt-burn").innerHTML = `<div class="label">Frontend SLO burn rate (synthetic) · <span class="crt-k crt-kal"></span>availability <span class="crt-k crt-kll"></span>latency, ${SLO.w2}-minute window; the alert also needs the ${SLO.w1}-minute burn above ${SLO.burn}</div>${burnSvg(D, inc, minute)}`;
    const show = ["frontend", "api-gateway", "auth", "checkout", "catalog", "payments", "inventory", "postgres", "redis", "idp"];
    $("crt-pct").innerHTML = `<table><tr><th>Service</th><th>rps</th><th>p50 ms</th><th>p95 ms</th><th>p99 ms</th><th>errors</th><th>p95 z</th></tr>${show.map((s) => { const g = (k) => D.S[s + "." + k][minute]; const z = D.Z[s + ".p95"][minute];
      return `<tr><td class="mono">${s}</td><td>${fmt(g("rps"), 0)}</td><td>${fmt(g("p50"), 0)}</td><td>${fmt(g("p95"), 0)}</td><td>${fmt(g("p99"), 0)}</td><td>${isNaN(g("err")) ? "n/a" : (g("err") * 100).toFixed(1) + "%"}</td><td>${Math.abs(z) > 4 ? `<b>${fmt(z, 1)}</b>` : fmt(z, 1)}</td></tr>`; }).join("")}</table>
      <div class="label" style="margin-top:12px">Proof signals at minute ${minute}</div><table><tr><th>Signal</th><th>Value</th><th>Baseline median</th><th>z</th><th>Anomaly from</th></tr>${inc.gold.evidence.filter((e) => !e.startsWith("deploy:")).map((k) => { const xs = D.S[k]; const b = median(xs.slice(0, BASE)); const o = D.ON[k];
      return `<tr><td class="mono">${esc(k)}</td><td>${fmt(xs[minute], 2)}</td><td>${fmt(b, 2)}</td><td>${fmt(D.Z[k][minute], 1)}</td><td>${o ? "minute " + o.t : "none"}</td></tr>`; }).join("")}${D.deploys.map((d) => `<tr><td class="mono">deploy:${esc(d.svc)}</td><td colspan="4">${esc(d.ver)} at minute ${d.min}</td></tr>`).join("")}</table>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    if (!$("crt-ver")) return;
    $("crt-min").oninput = () => { minute = +$("crt-min").value; render(); };
    const ex = {}; scoreRun("analysis v2").forEach((r) => { ex[r.inc.id] = { causes: r.final.causes, evidence: r.final.evidence, answeredAt: r.tta === null ? null : SIMS[r.inc.id].detect + r.tta }; });
    $("crt-paste").value = JSON.stringify(ex, null, 1);
    $("crt-score").onclick = () => {
      try { const o = JSON.parse($("crt-paste").value); if (!o || typeof o !== "object" || Array.isArray(o)) throw new Error("expected an object keyed by incident id (I1 to I9)"); PASTED = o; cur = "Pasted"; $("crt-msg").textContent = ""; render(); }
      catch (e) { $("crt-msg").innerHTML = `<span class="err">${esc(e.message)}</span>`; }
    };
    render();
  });
})();
