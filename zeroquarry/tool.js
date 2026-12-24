/* Agent-rules clarity checker (demo). The rules file is invented; no vulnerability content. */
(function(){const $=id=>document.getElementById(id);const esc=x=>String(x).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[c]);
const S=`# Security rules for coding agents (sample)
- Be careful with secrets.
- Never commit files matching \`.env*\`, \`*.pem\` or \`*.key\`; if one is staged, stop and ask the user.
- Use the query builder where possible.
- Run \`npm test\` before every commit and do not commit if it fails.
- Keep dependencies reasonably up to date.
- Always upgrade a dependency to its latest version when you edit package.json.
- Never change dependency versions without a maintainer's approval.
- Log enough information to debug issues.
- Never log request bodies or user email addresses.
- Never push directly to main; open a pull request.
- Push straight to main only for urgent fixes.`;
const VAGUE=["be careful","careful","where possible","if possible","when possible","as needed","when necessary","if needed","appropriate","appropriately","reasonable","reasonably","enough","sufficient","sensible","properly","proper","best practice","best practices","try to","generally","usually","minimi[sz]e","as much as possible","good","clean","secure"];
const VRE=new RegExp("\\b("+VAGUE.join("|")+")\\b","gi");
const TOPIC=[["main","the main branch",/\bmain\b|\bmaster\b/i],["deps","dependency versions",/dependenc|package\.json|version|upgrade/i],["log","logging",/\blog(s|ging)?\b/i],["secret","secrets",/secret|\.env|\.pem|\.key|credential|token/i],["query","database queries",/query|sql|database/i],["test","tests",/\btest/i]];
const RW={secret:"Never commit files matching `.env*`, `*.pem` or `*.key`. Check: `git diff --cached --name-only` matches none of them; if one does, stop and ask the user.",
 query:"All database access goes through the project's query builder in `src/db/`. Check: no file outside `src/db/` contains a raw SQL string; CI lint rule `no-raw-sql` passes.",
 deps:"Change a dependency version only in a pull request labelled `deps` with the changelog linked. Check: a maintainer approved and CI passed before merge.",
 log:"Log request ID, route, status code and duration for every request. Never log request bodies or email addresses. Check: the log-schema test passes.",
 main:"Never push to `main`. Urgent fixes go through a pull request labelled `hotfix` that needs one approval. Check: branch protection blocks direct pushes.",
 test:"Run `npm test` before every commit; if any test fails, do not commit and report the failing test names."};
const polarity=r=>/\b(never|do not|don't|must not|no )\b/i.test(r)?-1:/\b(always|must|only|keep|use|run|log|push|upgrade)\b/i.test(r)?1:0;
const hasEx=r=>/`[^`]+`|"[^"]+"|e\.g\.|for example|\*\.\w+|\b[\w-]+\.(json|md|ts|js|py|yml|yaml|toml|env|pem|key)\b|\b(npm|git|pnpm|yarn|pytest|make)\b|\bmain\b|pull request|maintainer|request bod|email address/i.test(r);
function run(){const lines=$("zq-t").value.split(/\n/).map((l,i)=>({i:i+1,raw:l,t:l.replace(/^\s*([-*]|\d+[.)])\s*/,"").trim()})).filter(x=>x.t&&!x.t.startsWith("#"));
 const R=lines.map(l=>{const v=[...new Set((l.t.match(VRE)||[]).map(x=>x.toLowerCase()))];const topics=TOPIC.filter(t=>t[2].test(l.t)).map(t=>t[0]);return{...l,v,topics,pol:polarity(l.t),ex:hasEx(l.t),conf:[]}});
 const pairs=[];for(let a=0;a<R.length;a++)for(let b=a+1;b<R.length;b++){const sh=R[a].topics.filter(t=>R[b].topics.includes(t));if(!sh.length)continue;
  const A=R[a],Bb=R[b];const opp=A.pol*Bb.pol===-1;const always=/\balways\b|\bevery\b/i,never=/\bnever\b|without/i;const hard=(always.test(A.t)&&never.test(Bb.t))||(never.test(A.t)&&always.test(Bb.t))||(/\bonly\b/i.test(A.t+Bb.t)&&opp&&sh.includes("main"));
  if(opp){const kind=hard||sh.includes("main")||sh.includes("deps")?"conflict":"tension";pairs.push({a:A,b:Bb,topic:TOPIC.find(t=>t[0]===sh[0])[1],kind,tk:sh[0]});A.conf.push([Bb.i,kind]);Bb.conf.push([A.i,kind])}}
 const vague=R.filter(r=>r.v.length),noex=R.filter(r=>!r.ex),clean=R.filter(r=>!r.v.length&&r.ex&&!r.conf.length);
 $("zq-n").textContent=`${R.length} rules`;
 $("zq-k").innerHTML=`<div class="${vague.length?"r":""}"><b>${vague.length}</b><span>vague</span></div><div class="${pairs.filter(p=>p.kind==="conflict").length?"r":""}"><b>${pairs.filter(p=>p.kind==="conflict").length}</b><span>conflicts</span></div><div><b>${noex.length}</b><span>no example</span></div><div class="g"><b>${clean.length}</b><span>testable as written</span></div>`;
 $("zq-c").innerHTML=pairs.map(p=>`<div class="${p.kind==="conflict"?"":"t"}"><b>${p.kind==="conflict"?"Conflict":"Tension"} on ${esc(p.topic)}:</b> line ${p.a.i} “${esc(p.a.t)}” vs line ${p.b.i} “${esc(p.b.t)}”. ${p.kind==="conflict"?"An agent can't follow both; it will obey whichever it weighs last.":"These can both hold if one is scoped by the other; say which wins."}<br><span style="color:#454a57">Merge into one rule:</span> <code>${esc(RW[p.tk]||"State one rule with the condition under which each applies.")}</code></div>`).join("")||'<div class="ok">No conflicting pairs found.</div>';
 const hl=t=>esc(t).replace(VRE,m=>`<mark>${m}</mark>`);
 $("zq-r").innerHTML=R.map(r=>{const tags=[];r.v.forEach(w=>tags.push(`<span class="zq-tag v">vague: “${esc(w)}”</span>`));r.conf.forEach(([j,k])=>tags.push(`<span class="zq-tag c">${k} with line ${j}</span>`));if(!r.ex)tags.push(`<span class="zq-tag e">no example</span>`);if(!tags.length)tags.push(`<span class="zq-tag ok">testable</span>`);
  const need=r.v.length||r.conf.length||!r.ex;const rw=need?(RW[r.topics[0]]||`When <condition>, the agent must <action>. Check: <command or file it can inspect>.`):"";
  return `<div class="zq-rule"><div class="q"><span style="color:#6e7380">${r.i}</span> ${hl(r.t)}</div><div class="zq-tags">${tags.join("")}</div>${rw?`<div class="zq-rw"><b>Testable rewrite</b>${esc(rw).replace(/`([^`]+)`/g,"<code>$1</code>")}</div>`:""}</div>`}).join("")}
$("zq-t").value=S;$("zq-t").addEventListener("input",run);run()})();