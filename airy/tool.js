/* Agent memory continuity checker (demo). The memory log is invented. */
(function(){const $=id=>document.getElementById(id);const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[c]);
const LOG=`2026-10-02 user.name = Meera
2026-10-02 user.city = Pune
2026-10-05 user.diet = vegetarian
2026-10-11 user.wake_time = 06:30
2026-10-19 user.diet = eats fish
2026-11-03 user.city = Bengaluru (moved for a new job)
2026-11-08 user.partner = Arjun
2026-11-21 user.partner = Rohan
2026-12-01 user.wake_time = 07:00 (changed after new job)`;
const REASON=/\((?:[^)]*\b(moved|changed|updated?|now|switched|new)\b[^)]*)\)/i;
function run(){const rows=[],bad=[];$("ai-in").value.split("\n").forEach((l,i)=>{const m=l.trim().match(/^(\d{4}-\d{2}-\d{2})\s+([\w.]+)\s*=\s*(.+)$/);if(!m){if(l.trim())bad.push(i+1);return}let v=m[3].trim(),why="";const r=v.match(/\(([^)]*)\)\s*$/);if(r){why=r[1];v=v.slice(0,r.index).trim()}rows.push({d:m[1],k:m[2],v,why,ok:REASON.test("("+why+")")})});
rows.sort((a,b)=>a.d<b.d?-1:a.d>b.d?1:0);const cur={},con=[];
rows.forEach(r=>{const p=cur[r.k];r.kind="new";if(p&&p.v.toLowerCase()!==r.v.toLowerCase()){if(r.ok)r.kind="upd";else{r.kind="con";con.push({p,r})}}cur[r.k]=r});
$("ai-tl").innerHTML=(rows.length?"":"<p class=\"small\">No dated facts yet.</p>")+rows.map(r=>`<div class="ai-r"><span>${esc(r.d)}</span><span><code>${esc(r.k)}</code> = ${esc(r.v)} ${r.kind==="con"?'<span class="ai-x">contradicts an earlier fact</span>':r.kind==="upd"?'<span class="ai-u">update: '+esc(r.why)+"</span>":""}</span></div>`).join("");
$("ai-carry").innerHTML=(rows.length?"":"<p class=\"small\">Nothing to carry yet.</p>")+Object.values(cur).map(r=>{const c=con.some(x=>x.r.k===r.k);return `<div class="ai-r"><span><code>${esc(r.k)}</code></span><span>${c?'<span class="ai-x">Unclear: ask the user</span> ('+esc(con.filter(x=>x.r.k===r.k).map(x=>x.p.v+" or "+x.r.v).join("; "))+")":esc(r.v)+' <span class="small">since '+esc(r.d)+"</span>"}</span></div>`}).join("");
$("ai-out").innerHTML=`<div class="card"><div class="label">Contradictions</div><h3 style="margin:4px 0">${con.length} contradiction(s) found</h3>${con.map(({p,r})=>`<div class="ai-c"><code>${esc(r.k)}</code> was “${esc(p.v)}” on ${esc(p.d)} and “${esc(r.v)}” on ${esc(r.d)}, with no reason given.</div>`).join("")}${bad.length?'<p class="small">Skipped lines that are not in the format: '+bad.join(", ")+"</p>":""}</div>`}
$("ai-in").value=LOG;$("ai-go").onclick=run;run()})();