/* Spec review checker (demo). Phrase matching against notes; spec and notes are invented. */
(function(){const $=id=>document.getElementById(id);const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[c]);
const SPEC=`Feature: order export v2
1. Export jobs run on a single Redis instance as the job queue.
2. Each export writes a CSV to the shared bucket with public-read access so customers can download it.
3. Retries: failed jobs retry immediately, up to 10 times.
4. Exports older than 30 days are deleted by a nightly job.
5. Large exports are split into 50k-row files.`;
const NOTES=`N1 | 2025-08-14 | avoid: single redis; single instance | require: replica | Queue outage: one Redis node failed and 6 hours of jobs were lost.
N2 | 2025-11-02 | avoid: public-read; public bucket | require: signed url | Decision: customer files are only served through signed URLs that expire in 24 hours.
N3 | 2026-02-20 | avoid: retry immediately; retries immediately | require: backoff | Incident: instant retries hammered the billing API; use exponential backoff with jitter.
N4 | 2026-05-09 | avoid: | require: row | Decision: any bulk job states its row limit so on-call can size it.`;
function parse(t){return t.split("\n").map(l=>l.trim()).filter(Boolean).map(l=>{const p=l.split("|").map(x=>x.trim());const get=k=>{const f=p.find(x=>x.toLowerCase().startsWith(k+":"));return f?f.slice(k.length+1).split(";").map(x=>x.trim().toLowerCase()).filter(Boolean):[]};return {id:p[0],date:p[1]||"",avoid:get("avoid"),req:get("require"),why:p.filter(x=>!/^(avoid|require):/i.test(x)).slice(2).join(" | ")}})}
function run(){const lines=$("ca-spec").value.split("\n");const low=$("ca-spec").value.toLowerCase();const N=parse($("ca-notes").value);const hits=[],warns=[],touched=new Set();
N.forEach(n=>{lines.forEach((l,i)=>{const L=l.toLowerCase();const a=n.avoid.find(x=>L.includes(x));if(a){hits.push({n,line:l.trim(),i:i+1,a});touched.add(n.id)}});
const topical=n.avoid.some(x=>low.includes(x.split(" ").pop()))||n.req.some(x=>low.includes(x.split(" ")[0]));
if(topical){touched.add(n.id);if(!hits.some(h=>h.n===n))n.req.forEach(r=>{if(!low.includes(r))warns.push({n,r})})}});
const check=N.filter(n=>touched.has(n.id));
$("ca-out").innerHTML=`<div class="card"><div class="label">Conflicts</div><h3 style="margin:4px 0">${hits.length} conflict(s) with past notes${warns.length?" · "+warns.length+" missing requirement(s)":""}</h3>
${hits.map(h=>`<div class="ca-i"><b>Spec line ${h.i}:</b> <q>${esc(h.line)}</q><br>Clashes with <b>${esc(h.n.id)}</b> (${esc(h.n.date)}): avoid “${esc(h.a)}”. ${esc(h.n.why)}</div>`).join("")}
${warns.map(w=>`<div class="ca-i ca-w">The spec does not mention “${esc(w.r)}”, which <b>${esc(w.n.id)}</b> requires for this area.</div>`).join("")}
${hits.length||warns.length?"":"<p>No conflicts found.</p>"}</div>
<div class="card" style="margin-top:12px"><div class="label">Review checklist</div><ol class="ca-c">${check.map(n=>`<li>[ ] ${esc(n.why)} <span class="small">(${esc(n.id)}, ${esc(n.date)})</span></li>`).join("")||"<li>No notes touch this spec.</li>"}</ol></div>`}
$("ca-spec").value=SPEC;$("ca-notes").value=NOTES;$("ca-go").onclick=run;run()})();