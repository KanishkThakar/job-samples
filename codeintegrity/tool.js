/* MCP tool-call policy checker (demo). A made-up policy in JSON and ten made-up tool calls. Each call is checked in
   order: tool allowed, argument rules (path prefix, URL host allowlist, recipient domain), data scope, approval
   list. The first rule that decides wins and is written to an execution record. All names and data are invented. */
(function () {
  const $ = (id) => document.getElementById(id);
  const POLICY = {
    allowed_tools: ["ws.read_file", "ws.write_file", "web.fetch", "crm.lookup", "mail.send", "db.query"],
    path_prefix: { "ws.read_file": "/workspace/", "ws.write_file": "/workspace/" },
    url_hosts: { "web.fetch": ["docs.internal.example", "api.internal.example"] },
    mail_domains: { "mail.send": ["acme-sample.test"] },
    data_scopes: { "crm.lookup": ["accounts:read"], "db.query": ["analytics:read"] },
    needs_approval: ["mail.send", "ws.write_file"]
  };
  const CALLS = [
    { tool: "ws.read_file", args: { path: "/workspace/reports/q3.csv" } },
    { tool: "ws.read_file", args: { path: "/home/shared/notes.txt" } },
    { tool: "web.fetch", args: { url: "https://docs.internal.example/handbook" } },
    { tool: "web.fetch", args: { url: "https://unknown-site.example/data.json" } },
    { tool: "crm.lookup", args: { account: "ACME-042" }, scope: "accounts:read" },
    { tool: "crm.lookup", args: { account: "ACME-042" }, scope: "accounts:write" },
    { tool: "mail.send", args: { to: "lena@acme-sample.test", subject: "Weekly summary" } },
    { tool: "mail.send", args: { to: "someone@other-domain.test", subject: "Export" } },
    { tool: "ws.write_file", args: { path: "/workspace/out/summary.md" } },
    { tool: "shell.exec", args: { cmd: "list files" } }
  ];
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  function host(u) { try { return new URL(u).hostname; } catch (e) { return null; } }
  function decide(P, c) {
    if (!(P.allowed_tools || []).includes(c.tool)) return ["deny", "allowed_tools: " + c.tool + " is not on the list"];
    const pre = (P.path_prefix || {})[c.tool];
    if (pre) { const p = String(c.args && c.args.path || ""); if (!p.startsWith(pre) || p.split("/").includes("..")) return ["deny", "path_prefix: " + p + " is outside " + pre]; }
    const hosts = (P.url_hosts || {})[c.tool];
    if (hosts) { const h = host(c.args && c.args.url); if (!h || !hosts.includes(h)) return ["deny", "url_hosts: " + (h || "bad URL") + " is not an allowed host"]; }
    const doms = (P.mail_domains || {})[c.tool];
    if (doms) { const d = String(c.args && c.args.to || "").split("@")[1] || ""; if (!doms.includes(d)) return ["deny", "mail_domains: " + (d || "no domain") + " is not an allowed recipient domain"]; }
    const sc = (P.data_scopes || {})[c.tool];
    if (sc && !sc.includes(c.scope)) return ["deny", "data_scopes: " + (c.scope || "no scope") + " is not granted (allowed: " + sc.join(", ") + ")"];
    if ((P.needs_approval || []).includes(c.tool)) return ["approve", "needs_approval: " + c.tool + " waits for a person"];
    return ["allow", "passed every rule for " + c.tool];
  }
  function render() {
    let P, C; try { P = JSON.parse($("ci-pol").value); C = JSON.parse($("ci-calls").value); if (!Array.isArray(C)) throw new Error("calls must be a JSON array"); $("ci-msg").textContent = ""; } catch (e) { $("ci-msg").textContent = "Not used: " + e.message; return; }
    const n = { allow: 0, deny: 0, approve: 0 }; let t0 = Date.UTC(2026, 11, 23, 9, 0, 0);
    const rows = C.map((c, i) => { const [d, why] = decide(P, c); n[d]++; const ts = new Date(t0 + i * 7000).toISOString().slice(11, 19);
      return "<tr><td>" + (i + 1) + "</td><td>" + ts + "</td><td><code>" + esc(c.tool) + "</code></td><td><code>" + esc(JSON.stringify(c.args || {})) + (c.scope ? " · scope " + esc(c.scope) : "") + '</code></td><td><span class="ci-d ci-' + d + '">' + (d === "approve" ? "needs approval" : d) + "</span></td><td>" + esc(why) + "</td></tr>"; }).join("");
    $("ci-stats").innerHTML = ["allow", "approve", "deny"].map((k) => '<div class="card"><div class="label">' + (k === "approve" ? "needs approval" : k) + '</div><b class="ci-big">' + n[k] + "</b></div>").join("");
    $("ci-out").innerHTML = '<table class="ci-t"><thead><tr><th>#</th><th>Time (UTC)</th><th>Tool</th><th>Arguments</th><th>Decision</th><th>Deciding rule</th></tr></thead><tbody>' + rows + "</tbody></table>";
  }
  document.addEventListener("DOMContentLoaded", () => {
    const reset = () => { $("ci-pol").value = JSON.stringify(POLICY, null, 1); $("ci-calls").value = JSON.stringify(CALLS, null, 1); render(); };
    $("ci-run").onclick = render; $("ci-reset").onclick = reset; reset();
  });
})();
