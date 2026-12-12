/* Docs self-update test set (demo). Two small synthetic repos (a CLI and an SDK) with their docs pages, seven code
   changes such as a renamed flag, a new parameter or a deprecated method, the pages each change should update and
   why, a grep baseline computed from the docs text, and a scorer for missed and wrong updates per release.
   Repos, symbols and docs are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const DOCS = {
    tidepool: {
      "cli/sync.md": "## tidepool sync\nCopies changed files to the remote.\n\n    tidepool sync ./site --dry\n\n- `--dry` shows what would change without copying\n- `--workers N` parallel uploads (default 4)",
      "cli/push.md": "## tidepool push\nUploads one file.\n\n    tidepool push report.csv --dry\n\n- `--dry` validates the file without uploading",
      "cli/config.md": "## Config file\nKeys in tidepool.toml:\n- `workers` parallel uploads, default 4\n- `token_env` variable that holds your token, default `TIDEPOOL_TOKEN`",
      "cli/install.md": "## Install\n    pipx install tidepool\n    export TIDEPOOL_TOKEN=tp_test_9xxxx",
      "guides/quickstart.md": "## Quickstart\n1. Install and set your token.\n2. Preview: `tidepool sync ./site --dry`\n3. Publish: `tidepool sync ./site`",
      "changelog.md": "## 2.3.0\n- Added `--dry` to `sync` and `push`.\n- `TIDEPOOL_TOKEN` replaces `TP_TOKEN`.",
    },
    ledgerkit: {
      "sdk/client.md": "## Client\n    client = Client(api_key, base_url=None)\n\n| Param | Default |\n| api_key | required |\n| base_url | https://api.ledgerkit.example |",
      "sdk/invoices.md": "## Invoices\n    for inv in client.invoices.list_all(status=\"open\"):\n        print(inv.id)",
      "sdk/webhooks.md": "## Webhooks\nVerify each event with the `X-Ledger-Sig` header:\n\n    verify(body, headers[\"X-Ledger-Sig\"], secret)",
      "reference/errors.md": "## Errors\n| signature_mismatch | The `X-Ledger-Sig` header did not match the body. |\n| rate_limited | Too many requests. Retry after the `Retry-After` header. |",
      "guides/sdk-quickstart.md": "## SDK quickstart\n    client = Client(\"sk_test_9xxxx\")\n    open_invoices = client.invoices.list_all(status=\"open\")",
      "guides/retries.md": "## Retries\nThe client retries 429 and 5xx responses up to 3 times with backoff.",
    },
  };
  const C = (id, repo, type, title, diff, grep, gold) => ({ id, repo, type, title, diff, grep, gold });
  const CHANGES = [
    C("C1", "tidepool", "renamed flag", "sync: --dry becomes --dry-run", "-    p.add_flag(\"--dry\", help=\"preview only\")\n+    p.add_flag(\"--dry-run\", help=\"preview only\")   # sync only; push keeps --dry", "--dry",
      { "cli/sync.md": "documents the flag and shows it in the example", "guides/quickstart.md": "step 2 uses it" }),
    C("C2", "ledgerkit", "new parameter", "Client gains timeout=30", "-    def __init__(self, api_key, base_url=None):\n+    def __init__(self, api_key, base_url=None, timeout=30):", "Client(",
      { "sdk/client.md": "the parameter table lists every constructor argument" }),
    C("C3", "ledgerkit", "deprecated method", "invoices.list_all() deprecated, use invoices.iterate()", "+    @deprecated(\"use iterate()\")\n     def list_all(self, **filters):", "list_all",
      { "sdk/invoices.md": "the main example uses it", "guides/sdk-quickstart.md": "new users copy this example" }),
    C("C4", "tidepool", "changed default", "sync: default workers 4 becomes 8", "-WORKERS_DEFAULT = 4\n+WORKERS_DEFAULT = 8", "--workers",
      { "cli/sync.md": "states default 4", "cli/config.md": "the workers key states default 4 too" }),
    C("C5", "tidepool", "renamed env var", "TIDEPOOL_TOKEN becomes TIDEPOOL_API_KEY", "-TOKEN_ENV = \"TIDEPOOL_TOKEN\"\n+TOKEN_ENV = \"TIDEPOOL_API_KEY\"", "TIDEPOOL_TOKEN",
      { "cli/install.md": "the export line", "cli/config.md": "the token_env default" }),
    C("C6", "ledgerkit", "renamed header", "Webhook header X-Ledger-Sig becomes Ledger-Signature", "-SIG_HEADER = \"X-Ledger-Sig\"\n+SIG_HEADER = \"Ledger-Signature\"", "X-Ledger-Sig",
      { "sdk/webhooks.md": "the verify example reads the header", "reference/errors.md": "the signature_mismatch message names it" }),
    C("C7", "ledgerkit", "internal refactor", "Private _retry_loop renamed to _retry", "-    def _retry_loop(self, req):\n+    def _retry(self, req):", "_retry_loop", {}),
  ];
  const DONT = { C1: { "cli/push.md": "push keeps --dry", "changelog.md": "history stays as it was" }, C2: { "guides/sdk-quickstart.md": "the new argument is optional; the example still works" }, C5: { "changelog.md": "history stays as it was" }, C7: { "guides/retries.md": "behaviour is unchanged" } };

  // Grep baseline: every page in the repo that contains the old symbol, not followed by more of an identifier or flag.
  function grep(ch) {
    const re = new RegExp(ch.grep.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + (/[\w-]$/.test(ch.grep) ? "(?![\\w-])" : ""));
    return Object.keys(DOCS[ch.repo]).filter((p) => re.test(DOCS[ch.repo][p]));
  }
  const gold = (ch) => Object.keys(ch.gold);
  const R = (o) => Object.fromEntries(CHANGES.map((c) => [c.id, o[c.id] || gold(c)]));
  const RELEASES = {
    "Updater v1 (synthetic)": R({ C1: ["cli/sync.md"], C2: ["sdk/client.md", "guides/sdk-quickstart.md"], C4: ["cli/sync.md"], C5: ["cli/install.md", "cli/config.md", "changelog.md"] }),
    "Updater v2 (synthetic)": R({ C6: ["sdk/webhooks.md"] }),
    "Grep baseline (computed)": Object.fromEntries(CHANGES.map((c) => [c.id, grep(c)])),
  };

  function score(out) {
    const rows = CHANGES.map((c) => {
      const want = new Set(gold(c)), got = new Set((Array.isArray(out[c.id]) ? out[c.id] : String(out[c.id] || "").split(/[,\s]+/)).map((x) => String(x).trim()).filter(Boolean));
      const miss = [...want].filter((p) => !got.has(p)), wrong = [...got].filter((p) => !want.has(p));
      return { c, got: [...got], miss, wrong, ok: !miss.length && !wrong.length };
    });
    const sum = (k) => rows.reduce((s, r) => s + r[k].length, 0), need = CHANGES.reduce((s, c) => s + gold(c).length, 0);
    return { rows, ok: rows.filter((r) => r.ok).length, miss: sum("miss"), wrong: sum("wrong"), need, hit: need - sum("miss") };
  }

  let current = "Updater v2 (synthetic)";
  const FIRST = "Updater v1 (synthetic)";
  function render() {
    const $ = (id) => document.getElementById(id); let out;
    try { out = JSON.parse($("mnt-ta").value); $("mnt-msg").textContent = ""; } catch (e) { $("mnt-msg").innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; return; }
    const s = score(out), base = current !== FIRST ? score(RELEASES[FIRST]) : null;
    $("mnt-stats").innerHTML = `<div class="card"><div class="label">Changes handled exactly</div><div class="stat">${s.ok}/${CHANGES.length}</div>${base ? `<div class="note">${s.rows.filter((r, i) => r.ok && !base.rows[i].ok).length} fixed, ${s.rows.filter((r, i) => !r.ok && base.rows[i].ok).length} newly broken against v1</div>` : ""}</div>
      <div class="card"><div class="label">Missed updates</div><div class="stat" style="color:${s.miss ? "var(--bad)" : "var(--good)"}">${s.miss}</div><div class="note">${s.hit} of ${s.need} pages that needed an edit got one</div></div>
      <div class="card"><div class="label">Wrong updates</div><div class="stat" style="color:${s.wrong ? "var(--bad)" : "var(--good)"}">${s.wrong}</div><div class="note">Pages edited that should have been left alone</div></div>`;
    $("mnt-rows").innerHTML = `<table><tr><th>Change</th><th>Should update</th><th>Release updated</th><th></th></tr>${s.rows.map((r, i) => `<tr style="${r.ok ? "" : "background:#fffafa"}"><td><span class="mono">${r.c.id}</span> ${esc(r.c.title)}<div class="note small">${esc(r.c.repo)} · ${esc(r.c.type)}</div></td><td class="small mono">${gold(r.c).map(esc).join("<br>") || '<span class="note">nothing</span>'}</td><td class="small mono">${r.got.map((p) => r.wrong.includes(p) ? `<span class="diff-del">${esc(p)}</span>` : esc(p)).join("<br>") || '<span class="note">nothing</span>'}${r.miss.map((p) => `<br><span class="diff-add">${esc(p)}</span> <span class="note">missed</span>`).join("")}</td><td>${r.ok ? '<span class="pill good">exact</span>' : `${r.miss.length ? `<span class="pill bad">${r.miss.length} missed</span> ` : ""}${r.wrong.length ? `<span class="pill warn">${r.wrong.length} wrong</span>` : ""}`}${base && !r.ok && base.rows[i].ok ? ' <span class="pill bad">newly broken</span>' : ""}</td></tr>`).join("")}</table>`;
  }
  function tabs() {
    const names = Object.keys(RELEASES).concat("Paste my own");
    document.getElementById("mnt-tabs").innerHTML = names.map((n) => `<button class="${n === current ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
    document.getElementById("mnt-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { current = b.dataset.n; document.getElementById("mnt-ta").value = JSON.stringify(RELEASES[current] || Object.fromEntries(CHANGES.map((c) => [c.id, []])), null, 1); tabs(); render(); }));
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("mnt-set").innerHTML = CHANGES.map((c) => `<div class="case"><div class="meta">${c.id} · ${esc(c.repo)} · ${esc(c.type)} · grep looks for <span class="mono">${esc(c.grep)}</span></div><b>${esc(c.title)}</b><pre style="margin:6px 0">${esc(c.diff)}</pre><div class="small">${Object.entries(c.gold).map(([p, w]) => `<span class="pill good">update</span> <span class="mono">${esc(p)}</span> ${esc(w)}`).join("<br>") || '<span class="pill info">no docs change</span>'}${Object.entries(DONT[c.id] || {}).map(([p, w]) => `<br><span class="pill warn">leave</span> <span class="mono">${esc(p)}</span> ${esc(w)}`).join("")}</div></div>`).join("");
    document.getElementById("mnt-docs").innerHTML = Object.entries(DOCS).map(([repo, pages]) => `<div><div class="label">${esc(repo)} docs</div>${Object.entries(pages).map(([p, t]) => `<div class="mono small" style="margin-top:8px"><b>${esc(p)}</b></div><pre style="margin:4px 0;white-space:pre-wrap">${esc(t)}</pre>`).join("")}</div>`).join("");
    document.getElementById("mnt-ta").value = JSON.stringify(RELEASES[current], null, 1);
    document.getElementById("mnt-go").onclick = render;
    tabs(); render();
  });
})();
