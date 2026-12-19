/* User migration test set (demo). Three synthetic exports (a JSON export, a CSV directory export and a SQL dump from
   an in-house app) for three invented tenant organizations, with traps planted on purpose. Each user is marked by hand
   with the right outcome after import and the logins that must work. Three invented import tools parse the raw
   exports and build the target organizations; a checker then tries every required login (salted SHA-256 is computed
   for real, bcrypt and scrypt are simulated) and scores users migrated correctly, lockouts and cross-tenant leaks.
   Every tenant, user, hash and secret is a placeholder. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // ---------- SHA-256 (plain implementation, used for the salted SHA scheme) ----------
  function sha256hex(str) {
    const K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
    const bytes = Array.from(unescape(encodeURIComponent(str)), (c) => c.charCodeAt(0)), L = bytes.length * 8;
    bytes.push(0x80); while (bytes.length % 64 !== 56) bytes.push(0);
    for (let i = 7; i >= 0; i--) bytes.push(i > 3 ? 0 : (L >>> (i * 8)) & 0xff);
    let H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    const r = (x, n) => (x >>> n) | (x << (32 - n));
    for (let o = 0; o < bytes.length; o += 64) {
      const w = new Array(64);
      for (let i = 0; i < 16; i++) w[i] = (bytes[o + 4 * i] << 24) | (bytes[o + 4 * i + 1] << 16) | (bytes[o + 4 * i + 2] << 8) | bytes[o + 4 * i + 3];
      for (let i = 16; i < 64; i++) { const s0 = r(w[i - 15], 7) ^ r(w[i - 15], 18) ^ (w[i - 15] >>> 3), s1 = r(w[i - 2], 17) ^ r(w[i - 2], 19) ^ (w[i - 2] >>> 10); w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0; }
      let [a, b, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) { const t1 = (h + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0, t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0; h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0; }
      H = H.map((x, i) => (x + [a, b, c, d, e, f, g, h][i]) | 0);
    }
    return H.map((x) => (x >>> 0).toString(16).padStart(8, "0")).join("");
  }

  // ---------- Target instance: three tenant organizations and the IdP connections each one has today ----------
  const ORGS = {
    vexmoor: { name: "Vexmoor Freight", source: "kestrel", idps: ["vexmoor-oidc"] },
    quillon: { name: "Quillon Studio", source: "ostra", idps: ["quillon-oidc"] },
    brasswick: { name: "Brasswick Retail", source: "sql", idps: [] },
  };
  const SRC = { kestrel: "vexmoor", ostra: "quillon", sql: "brasswick" };
  const SRCNAME = { kestrel: "Kestrel IAM export (JSON)", ostra: "Ostra Directory export (CSV)", sql: "In-house app database (SQL dump)" };

  // ---------- Source users, marked by hand ----------
  // pw is a throwaway test password used only to try the login. bcrypt and scrypt values are placeholders.
  const fakeHash = (alg, id) => alg === "bcrypt2b" ? `$2b$10$PLACEHOLDERsalt${id}xxxxxPLACEHOLDERhash${id}xxxxxxxxx` : alg === "bcrypt2y" ? `$2y$10$PLACEHOLDERsalt${id}xxxxxPLACEHOLDERhash${id}xxxxxxxxx` : `scrypt$N=16384,r=8,p=1$PLACEHOLDERsalt${id}$PLACEHOLDERhash${id}`;
  const U = (id, src, srcId, email, name, verified, alg, extra, expect, trap) => {
    const u = Object.assign({ id, src, srcId, email, name, verified, alg, pw: "test-pw-" + id.toLowerCase(), totp: false, rc: 0, idp: null, meta: {}, machine: false, trap }, extra || {});
    if (alg === "sha256salt") { u.salt = "s" + (9100 + +id.slice(1)); u.hash = sha256hex(u.salt + u.pw); } else if (alg) u.hash = fakeHash(alg, id);
    u.expect = Object.assign({ logins: alg ? ["password"] : [], verified, meta: [] }, expect || {});
    return u;
  };
  const USERS = [
    U("U01", "kestrel", "kst_9001", "ilva.marrin@vexmoor.example", "Ilva Marrin", true, "bcrypt2b", { meta: { employee_no: "90412" } }, { meta: ["90412"] }, "control"),
    U("U02", "kestrel", "kst_9002", "joss.pendleby@vexmoor.example", "Joss Pendleby", true, "bcrypt2b", { totp: true, rc: 10 }, { logins: ["password", "totp"] }, "control (TOTP + codes)"),
    U("U03", "kestrel", "kst_9003", "rafe.okundi@vexmoor.example", "Rafe Okundi", false, "bcrypt2b", {}, {}, "unverified email"),
    U("U04", "kestrel", "kst_9004", "nadia.brecht@vexmoor.example", "Nadia Brecht", true, "bcrypt2b", { totp: true, rc: 0 }, { logins: ["password", "totp"] }, "TOTP, no recovery codes"),
    U("U05", "kestrel", "kst_9005", "ops+billing@vexmoor.example", "Billing desk", true, "bcrypt2b", {}, {}, "odd but valid: plus address"),
    U("U06", "kestrel", "kst_9006", null, "svc-route-planner", false, null, { machine: true }, { logins: ["machine"] }, "odd but valid: service user"),
    U("U07", "kestrel", "kst_9007", "tamsin.reul@vexmoor.example", "Tamsin Reul", true, null, { idp: { conn: "Vexmoor-OIDC", sub: "9-ext-551" } }, { logins: ["idp:vexmoor-oidc"] }, "IdP link (connection exists)"),
    U("U08", "ostra", "ost-2201", "Ilva.Marrin@Vexmoor.example", "Ilva Marrin", true, "scrypt", { meta: { team: "post-production" } }, { meta: ["post-production"] }, "case-variant duplicate across tenants"),
    U("U09", "ostra", "ost-2202", "bo.feyling@quillon.example", "Bo Feyling", true, "bcrypt2y", {}, {}, "bcrypt $2y$ variant"),
    U("U10", "ostra", "ost-2203", "ada.quist@quillon.example", "Ada Quist", true, "scrypt", { meta: { Role: "editor", role: "billing-admin" } }, { meta: ["editor", "billing-admin"] }, "clashing metadata names"),
    U("U11", "ostra", "ost-2204", "zoe.angstrom@quillon.example", "Zoë Ångström-Kiri", true, "scrypt", {}, {}, "odd but valid: non-ASCII name"),
    U("U12", "ostra", "ost-2205", "len.harrow@quillon.example", "Len Harrow", true, null, { idp: { conn: "Quillon-SAML-2019", sub: "9-saml-7781" } }, { logins: ["invite"] }, "IdP link to a deleted connection"),
    U("U13", "ostra", "ost-2206", "ops@quillon.example", "Render ops", true, "scrypt", {}, {}, "control"),
    U("U14", "ostra", "ost-2207", "ops+render@quillon.example", "Render queue", true, "scrypt", {}, {}, "odd but valid: plus address"),
    U("U15", "sql", "1001", "kai.drummel@brasswick.example", "Kai Drummel", true, "sha256salt", { meta: { store: "BR-09" } }, { meta: ["BR-09"] }, "custom salted SHA"),
    U("U16", "sql", "1002", "pia.vorne@brasswick.example", "Pia Vorne", false, "sha256salt", {}, {}, "custom salted SHA, unverified"),
    U("U17", "sql", "1003", "ILVA.MARRIN@vexmoor.example", "Ilva Marrin", true, "sha256salt", {}, {}, "case-variant duplicate across tenants"),
    U("U18", "sql", "1004", "o'brien-hale@brasswick.example", "Rowan O'Brien-Hale", true, "sha256salt", {}, {}, "odd but valid: apostrophe"),
  ];
  const byId = Object.fromEntries(USERS.map((u) => [u.id, u]));

  // ---------- Raw exports, as the import tools receive them ----------
  const q = (s) => (s == null ? "NULL" : "'" + String(s).replace(/'/g, "''") + "'");
  const csvq = (s) => (s == null ? "" : /[",\n]/.test(String(s)) ? '"' + String(s).replace(/"/g, '""') + '"' : String(s));
  const EXPORTS = {
    kestrel: JSON.stringify(USERS.filter((u) => u.src === "kestrel").map((u) => u.machine ? { user_id: u.srcId, type: "m2m", client_name: u.name, email: null } : Object.assign({ user_id: u.srcId, email: u.email, email_verified: u.verified, name: u.name }, u.hash ? { password_hash: u.hash } : {}, u.totp ? { mfa: { totp: true, totp_secret: "PLACEHOLDER-TOTP-SECRET", recovery_codes: u.rc } } : {}, u.idp ? { identities: [{ connection: u.idp.conn, user_id: u.idp.sub }] } : {}, Object.keys(u.meta).length ? { app_metadata: u.meta } : {})), null, 1),
    ostra: ["id,email,email_verified,display_name,hash_alg,hash,idp,idp_subject,meta_json"].concat(USERS.filter((u) => u.src === "ostra").map((u) => [u.srcId, u.email, u.verified ? "1" : "0", u.name, u.alg ? (u.alg === "scrypt" ? "scrypt" : "bcrypt") : "", u.hash || "", u.idp ? u.idp.conn : "", u.idp ? u.idp.sub : "", Object.keys(u.meta).length ? JSON.stringify(u.meta) : ""].map(csvq).join(","))).join("\n"),
    sql: USERS.filter((u) => u.src === "sql").map((u) => `INSERT INTO app_users (id, email, verified, full_name, pw_salt, pw_sha256, extra) VALUES (${u.srcId}, ${q(u.email)}, ${u.verified ? 1 : 0}, ${q(u.name)}, ${q(u.salt)}, ${q(u.hash)}, ${Object.keys(u.meta).length ? q(JSON.stringify(u.meta)) : "NULL"});`).join("\n"),
  };

  // ---------- Parsers (shared by every tool) ----------
  function parseCSV(text) {
    const rows = []; let row = [], f = "", inq = false;
    for (let i = 0; i < text.length; i++) { const ch = text[i];
      if (inq) { if (ch === '"' && text[i + 1] === '"') { f += '"'; i++; } else if (ch === '"') inq = false; else f += ch; }
      else if (ch === '"') inq = true; else if (ch === ",") { row.push(f); f = ""; } else if (ch === "\n") { row.push(f); rows.push(row); row = []; f = ""; } else f += ch; }
    row.push(f); rows.push(row); const head = rows.shift(); return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
  }
  function parseSQL(text) {
    return text.split("\n").filter(Boolean).map((line) => { const m = line.match(/\(([^)]*)\)\s*VALUES\s*\((.*)\);$/); const cols = m[1].split(",").map((s) => s.trim()); const vals = []; let s = m[2], i = 0;
      while (i < s.length) { while (s[i] === " " || s[i] === ",") i++; if (s[i] === "'") { let v = ""; i++; for (; i < s.length; i++) { if (s[i] === "'" && s[i + 1] === "'") { v += "'"; i++; } else if (s[i] === "'") { i++; break; } else v += s[i]; } vals.push(v); } else { let j = i; while (j < s.length && s[j] !== ",") j++; const t = s.slice(i, j).trim(); vals.push(t === "NULL" ? null : t); i = j; } }
      return Object.fromEntries(cols.map((c, k) => [c, vals[k]])); });
  }
  // One common record shape: tenant, srcId, email, verified, name, alg, hash, salt, totp, rc, idpConn, idpSub, meta, machine
  function readExports() {
    const out = [];
    JSON.parse(EXPORTS.kestrel).forEach((r) => out.push({ src: "kestrel", srcId: r.user_id, email: r.email, verified: !!r.email_verified, name: r.name || r.client_name, machine: r.type === "m2m", alg: r.password_hash ? (r.password_hash.startsWith("$2") ? "bcrypt" : "unknown") : null, hash: r.password_hash || null, totp: !!(r.mfa && r.mfa.totp), rc: r.mfa ? r.mfa.recovery_codes : 0, idpConn: r.identities ? r.identities[0].connection : null, idpSub: r.identities ? r.identities[0].user_id : null, meta: r.app_metadata || {} }));
    parseCSV(EXPORTS.ostra).forEach((r) => out.push({ src: "ostra", srcId: r.id, email: r.email || null, verified: r.email_verified === "1", name: r.display_name, machine: false, alg: r.hash_alg || null, hash: r.hash || null, totp: false, rc: 0, idpConn: r.idp || null, idpSub: r.idp_subject || null, meta: r.meta_json ? JSON.parse(r.meta_json) : {} }));
    parseSQL(EXPORTS.sql).forEach((r) => out.push({ src: "sql", srcId: r.id, email: r.email, verified: r.verified === "1", name: r.full_name, machine: false, alg: "sha256salt", hash: r.pw_sha256, salt: r.pw_salt, totp: false, rc: 0, idpConn: null, idpSub: null, meta: r.extra ? JSON.parse(r.extra) : {} }));
    return out;
  }

  // ---------- Three invented import tools ----------
  const STRICT = /^[a-z0-9._-]+@[a-z0-9.-]+\.[a-z]+$/i, LOOSE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  function newAcc(r, org) { return { org, email: r.email, name: r.name, verified: r.verified, kind: r.machine ? "machine" : "human", state: "active", pw: null, totp: false, idp: [], meta: {}, src: [r.src + ":" + r.srcId], notes: [] }; }
  const TOOLS = {
    "Import tool 1.4": { note: "Strict email check, one global de-duplication by lower-cased email, marks every email verified, reads bcrypt $2a$/$2b$ only, hashes the SHA scheme as password+salt, drops TOTP when there are no recovery codes, links every IdP identity, lower-cases metadata keys.",
      run(recs) { const accs = [], byEmail = {};
        for (const r of recs) { const org = SRC[r.src];
          if (!r.email || !STRICT.test(r.email)) { accs.push(Object.assign(newAcc(r, org), { state: "rejected", notes: ["rejected: email failed validation"] })); continue; }
          const k = r.email.toLowerCase(); let a = byEmail[k];
          if (a) { a.src.push(r.src + ":" + r.srcId); a.notes.push("merged " + r.src + ":" + r.srcId + " into this account"); }
          else { a = byEmail[k] = newAcc(r, org); accs.push(a);
            if (r.alg === "bcrypt" && /^\$2[ab]\$/.test(r.hash)) a.pw = { alg: "bcrypt", value: r.hash };
            else if (r.alg === "sha256salt") a.pw = { alg: "sha256salt", value: r.hash, salt: r.salt, order: "pw+salt" };
            else if (r.hash) a.notes.push("hash format not recognised: imported without a password");
            if (r.totp && r.rc > 0) a.totp = true; else if (r.totp) a.notes.push("TOTP dropped: no recovery codes");
            if (r.idpConn) a.idp.push(r.idpConn.toLowerCase()); }
          a.verified = true;
          Object.entries(r.meta).forEach(([key, v]) => { a.meta[key.toLowerCase()] = v; }); }
        return accs; } },
    "Import tool 1.5": { note: "Fixes 1.4: RFC-style email check, service users, de-duplication per organization, keeps the verified flag, reads $2y$ and scrypt, salt+password order, keeps TOTP, renames clashing metadata keys. New: an IdP link is created only when the connection exists in the organization, else the user is invited.",
      run(recs) { const accs = [], seen = {};
        for (const r of recs) { const org = SRC[r.src];
          if (!r.machine && (!r.email || !LOOSE.test(r.email))) { accs.push(Object.assign(newAcc(r, org), { state: "rejected", notes: ["rejected: email failed validation"] })); continue; }
          const k = org + "|" + (r.machine ? "m:" + r.name : r.email.toLowerCase());
          if (seen[k]) { seen[k].src.push(r.src + ":" + r.srcId); seen[k].notes.push("merged duplicate in the same organization"); continue; }
          const a = seen[k] = newAcc(r, org); accs.push(a);
          if (r.alg === "bcrypt" && /^\$2[aby]\$/.test(r.hash)) a.pw = { alg: "bcrypt", value: r.hash };
          else if (r.alg === "scrypt") a.pw = { alg: "scrypt", value: r.hash };
          else if (r.alg === "sha256salt") a.pw = { alg: "sha256salt", value: r.hash, salt: r.salt, order: "salt+pw" };
          a.totp = r.totp;
          if (r.idpConn) { if (ORGS[org].idps.includes(r.idpConn)) a.idp.push(r.idpConn); else { a.state = "invite"; a.notes.push(`connection "${r.idpConn}" not found: user invited`); } }
          Object.entries(r.meta).forEach(([key, v]) => { let kk = key; while (Object.keys(a.meta).some((x) => x.toLowerCase() === kk.toLowerCase())) kk += "_2"; a.meta[kk] = v; }); }
        return accs; } },
    "SDK script 0.3": { note: "A batch script on the SDK: RFC-style email check, per-organization de-duplication, keeps verified flags and TOTP, matches IdP connections case-insensitively and invites when one is missing. It creates service users as humans, maps the SHA column without its salt and does not map metadata.",
      run(recs) { const accs = [], seen = {};
        for (const r of recs) { const org = SRC[r.src];
          const k = org + "|" + (r.email ? r.email.toLowerCase() : "n:" + r.name);
          if (r.email && !LOOSE.test(r.email)) { accs.push(Object.assign(newAcc(r, org), { state: "rejected", notes: ["rejected: email failed validation"] })); continue; }
          if (seen[k]) { seen[k].src.push(r.src + ":" + r.srcId); continue; }
          const a = seen[k] = newAcc(r, org); a.kind = "human"; accs.push(a);
          if (r.machine) a.notes.push("service user created as a human without credentials");
          if (r.alg === "bcrypt" || r.alg === "scrypt") a.pw = { alg: r.alg, value: r.hash };
          else if (r.alg === "sha256salt") { a.pw = { alg: "sha256", value: r.hash }; a.notes.push("salt column not mapped"); }
          a.totp = r.totp;
          if (r.idpConn) { const hit = ORGS[org].idps.find((x) => x.toLowerCase() === r.idpConn.toLowerCase()); if (hit) a.idp.push(hit); else { a.state = "invite"; a.notes.push(`connection "${r.idpConn}" not found: user invited`); } } }
        return accs; } },
  };

  // ---------- Login checker and scorer ----------
  // bcrypt and scrypt are simulated: the login works when the stored value is the user's own hash, unchanged.
  function pwOk(pw, u) {
    if (!pw || !u.alg) return false;
    if (pw.alg === "bcrypt" || pw.alg === "scrypt") return pw.value === u.hash;
    if (pw.alg === "sha256salt") return sha256hex(pw.order === "salt+pw" ? pw.salt + u.pw : u.pw + pw.salt) === pw.value;
    if (pw.alg === "sha256") return sha256hex(u.pw) === pw.value;
    return false;
  }
  function check(accs) {
    const live = accs.filter((a) => a.state !== "rejected");
    return USERS.map((u) => {
      const org = SRC[u.src], tag = u.src + ":" + u.srcId;
      const own = accs.find((a) => a.src.includes(tag));
      const probs = [], logins = [];
      if (!own || own.state === "rejected") { u.expect.logins.forEach((l) => logins.push({ l, ok: false })); probs.push({ k: "lockout", t: own ? own.notes[0] : "not imported" }); return { u, acc: own, logins, probs, verdict: "lockout" }; }
      // the account a login would reach: same organization, same login name (lower-cased email or service user name)
      const reach = live.find((a) => a.org === org && (u.machine ? a.name === u.name : a.email && a.email.toLowerCase() === u.email.toLowerCase()));
      for (const l of u.expect.logins) {
        let ok = false;
        if (!reach) ok = false;
        else if (l === "password") ok = pwOk(reach.pw, u);
        else if (l === "totp") ok = reach.totp;
        else if (l === "machine") ok = reach.kind === "machine";
        else if (l === "invite") ok = reach.state === "invite";
        else if (l.startsWith("idp:")) ok = reach.idp.includes(l.slice(4)) && ORGS[org].idps.includes(l.slice(4));
        logins.push({ l, ok });
      }
      const tenants = new Set(own.src.map((s) => SRC[s.split(":")[0]]));
      if (own.org !== org || tenants.size > 1) probs.push({ k: "leak", t: `account in ${ORGS[own.org].name} also holds ${[...tenants].filter((x) => x !== own.org).map((x) => ORGS[x].name).join(", ") || ORGS[org].name} users` });
      if (logins.some((x) => !x.ok && x.l !== "totp")) probs.push({ k: "lockout", t: "a login that must work fails: " + logins.filter((x) => !x.ok && x.l !== "totp").map((x) => x.l).join(", ") });
      if (logins.some((x) => !x.ok && x.l === "totp")) probs.push({ k: "downgrade", t: "TOTP missing: signs in with the password alone" });
      if (own.verified && !u.expect.verified) probs.push({ k: "downgrade", t: "unverified email imported as verified" });
      if (own.src.length > 1 && tenants.size === 1) probs.push({ k: "data", t: "merged with another user of the same organization" });
      const vals = Object.values(own.meta);
      const lost = u.expect.meta.filter((v) => !vals.includes(v)); if (lost.length) probs.push({ k: "data", t: "metadata lost: " + lost.join(", ") });
      const order = ["leak", "lockout", "downgrade", "data"];
      return { u, acc: own, logins, probs, verdict: probs.length ? order.find((k) => probs.some((p) => p.k === k)) : "correct" };
    });
  }
  function score(name) {
    const accs = TOOLS[name].run(readExports()), rows = check(accs);
    const n = (k) => rows.filter((r) => r.probs.some((p) => p.k === k)).length;
    return { accs, rows, correct: rows.filter((r) => r.verdict === "correct").length, lockout: n("lockout"), leak: n("leak"), downgrade: n("downgrade"), data: n("data") };
  }

  // ---------- Rendering ----------
  const PILL = { correct: "good", lockout: "bad", leak: "bad", downgrade: "warn", data: "warn" };
  const LBL = { correct: "migrated correctly", lockout: "lockout", leak: "cross-tenant leak", downgrade: "silent downgrade", data: "data lost or merged" };
  let curTool = "Import tool 1.4", curSrc = "kestrel";
  function drawSrc() {
    document.getElementById("ztd-srctabs").innerHTML = Object.keys(EXPORTS).map((k) => `<button class="${k === curSrc ? "on" : ""}" data-k="${k}">${esc(SRCNAME[k])} → ${esc(ORGS[SRC[k]].name)}</button>`).join("");
    document.querySelectorAll("#ztd-srctabs button").forEach((b) => { b.onclick = () => { curSrc = b.dataset.k; drawSrc(); }; });
    document.getElementById("ztd-raw").textContent = EXPORTS[curSrc];
  }
  function drawTool() {
    document.getElementById("ztd-tabs").innerHTML = Object.keys(TOOLS).map((k) => `<button class="${k === curTool ? "on" : ""}" data-k="${esc(k)}">${esc(k)}</button>`).join("");
    document.querySelectorAll("#ztd-tabs button").forEach((b) => { b.onclick = () => { curTool = b.dataset.k; drawTool(); }; });
    const s = score(curTool), N = USERS.length;
    document.getElementById("ztd-note").textContent = TOOLS[curTool].note;
    document.getElementById("ztd-stats").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Users migrated correctly</div><div class="stat">${s.correct}/${N}</div><div class="note">every required login works and nothing was downgraded or lost</div></div>
      <div class="card"><div class="label">Lockouts</div><div class="stat" style="color:${s.lockout ? "var(--bad)" : "var(--good)"}">${s.lockout}</div><div class="note">users with a login that must work and fails on day one</div></div>
      <div class="card"><div class="label">Cross-tenant leaks</div><div class="stat" style="color:${s.leak ? "var(--bad)" : "var(--good)"}">${s.leak}</div><div class="note">users whose account mixes organizations · ${s.downgrade} silent downgrades · ${s.data} with data lost or merged</div></div></div>`;
    document.getElementById("ztd-orgs").innerHTML = `<div class="grid3">${Object.entries(ORGS).map(([k, o]) => { const as = s.accs.filter((a) => a.org === k && a.state !== "rejected"); return `<div class="card" style="padding:12px 14px"><div class="label">${esc(o.name)}</div><div class="small note">IdP connections: ${o.idps.length ? o.idps.map(esc).join(", ") : "none"}</div>${as.map((a) => { const mix = new Set(a.src.map((x) => SRC[x.split(":")[0]])).size > 1 || a.src.some((x) => SRC[x.split(":")[0]] !== k); return `<div class="small mono" style="margin-top:3px">${mix ? '<span class="pill bad">mixed</span> ' : ""}${esc(a.kind === "machine" ? a.name + " (service)" : a.email)}${a.state === "invite" ? ' <span class="pill info">invite</span>' : ""}${a.src.length > 1 ? ` <span class="note">(${a.src.length} records)</span>` : ""}</div>`; }).join("")}</div>`; }).join("")}</div>`;
    document.getElementById("ztd-rows").innerHTML = `<div class="tablewrap"><table><tr><th>Source user</th><th>Marked by hand</th><th>Logins tried</th><th>Verdict</th></tr>${s.rows.map((r) => { const u = r.u;
      const exp = `${esc(ORGS[SRC[u.src]].name)} · ${u.expect.logins.map(esc).join(" + ")}${u.expect.verified ? "" : " · stays unverified"}${u.expect.meta.length ? " · keeps " + u.expect.meta.map(esc).join(", ") : ""}`;
      return `<tr><td><span class="mono note">${u.id}</span> <span class="mono small">${esc(u.email || u.name)}</span><div class="note small">${esc(SRCNAME[u.src].split(" (")[0])} · ${esc(u.alg ? u.alg.replace("bcrypt2b", "bcrypt $2b$").replace("bcrypt2y", "bcrypt $2y$").replace("sha256salt", "salted SHA-256") : u.machine ? "service user" : "no password")}</div><span class="pill info">${esc(u.trap)}</span></td><td class="small">${exp}</td><td class="small">${r.logins.map((x) => `<span class="pill ${x.ok ? "good" : x.l === "totp" ? "warn" : "bad"}">${esc(x.l)} ${x.ok ? "works" : "fails"}</span>`).join(" ")}</td><td class="small"><span class="pill ${PILL[r.verdict]}">${LBL[r.verdict]}</span>${r.probs.map((p) => `<div class="note small">${esc(p.t)}</div>`).join("")}</td></tr>`; }).join("")}</table></div>`;
  }

  window.addEventListener("DOMContentLoaded", () => {
    if (!document.getElementById("ztd-raw")) return;
    drawSrc(); drawTool();
  });
})();
