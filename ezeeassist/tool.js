/* Scoped answers (demo). Brand, locations, people and documents are invented; simple keyword retriever. */
(function(){const $=id=>document.getElementById(id);const esc=x=>String(x).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[c]);
const LOC=["Andheri","Koramangala","Indiranagar"];
const D=[
 {id:"OPS-7.2",t:"Ops manual §7.2 Refunds",acl:"all",x:"A store manager may approve a refund of up to ₹500 per order without calling HQ. Refunds above ₹500 need approval from the area manager in the EZ app, with the bill photo attached."},
 {id:"OPS-3.1",t:"Ops manual §3.1 Opening checklist",acl:"all",x:"Before opening: espresso machine flushed, fridge temperature logged (must be 1 to 4 °C), floor dry, cash float counted at ₹3,000."},
 {id:"OPS-4.4",t:"Ops manual §4.4 Food safety",acl:"all",x:"Fridge temperature must be logged every 4 hours while the store is open. Two missed logs in a week count as a failed checklist item on audit."},
 {id:"AUD-AND",t:"Audit, Andheri, Dec 2026",acl:"Andheri",x:"Andheri scored 92 out of 100 in the December audit. All fridge temperature logs were complete. Action: replace one cracked display shelf."},
 {id:"AUD-KOR",t:"Audit, Koramangala, Dec 2026",acl:"Koramangala",x:"Koramangala scored 78 out of 100 in the December audit. Fridge temperature log had 3 gaps in the audit week. Action: retrain evening shift on logging."},
 {id:"AUD-IND",t:"Audit, Indiranagar, Dec 2026",acl:"Indiranagar",x:"Indiranagar scored 84 out of 100 in the December audit. Fridge temperature log had 2 gaps. Action: move the log sheet next to the fridge."},
 {id:"SAL-Q3",t:"Q3 sales by location (HQ only)",acl:"hq",x:"Q3 sales: Andheri ₹38.2 lakh, Koramangala ₹41.5 lakh, Indiranagar ₹29.8 lakh. Indiranagar is 18% below plan."},
 {id:"FA-9",t:"Franchise agreement §9 Royalty (HQ only)",acl:"hq",x:"Each franchisee pays a royalty of 6% of monthly net sales plus a 2% marketing fund contribution, due by the 10th of the following month."},
 {id:"HQ-IR",t:"Incident note, Koramangala (HQ only)",acl:"hq",x:"A customer complaint about a cold-brew allergen label at Koramangala is under review. Do not discuss outside HQ until closed."}];
const STOP=new Set("a an the of to in on for and or is are be can do does what how my our we i which did store manager last".split(" "));
const toks=t=>t.toLowerCase().replace(/[^a-z0-9₹\s]/g," ").split(/\s+/).filter(w=>w&&!STOP.has(w)).map(w=>w.replace(/s$/,""));
const can=(d,role)=>d.acl==="all"||role==="hq"||d.acl===role;
const PRE=["What is the refund limit for a store manager?","How did my store do in the last audit?","What royalty do franchisees pay?","Which stores missed fridge temperature logs?","What were Q3 sales?"];
function retrieve(q,role){const qt=toks(q);let my=role!=="hq"&&/\b(my|our)\b/i.test(q);
 const score=d=>{const dt=new Set(toks(d.t+" "+d.x));let s=qt.filter(w=>dt.has(w)).length;if(d.id.startsWith("AUD")&&/audit|miss|gap|fail|which stores/i.test(q))s+=2;return s};
 const all=D.map(d=>({d,s:score(d)})).filter(r=>r.s>0).sort((a,b)=>b.s-a.s);
 let vis=all.filter(r=>can(r.d,role));if(my)vis=vis.filter(r=>!r.d.id.startsWith("AUD")||r.d.acl===role);
 const hidden=all.filter(r=>!can(r.d,role)).length;return{vis,hidden,top:all[0]}}
function answer(q,role){const {vis,hidden,top}=retrieve(q,role);const label=role==="hq"?"HQ operations":`Store manager · ${role}`;
 if(!vis.length||(top&&!can(top.d,role)&&(!vis[0]||vis[0].s<top.s))){return `<div class="ez-ans none">I can't answer that from the documents available to you. ${top&&!can(top.d,role)?"The answer is in a document outside your access. Ask your area manager or HQ.":"No document matches."}</div><div class="ez-scope">scope: ${esc(label)} · searched ${D.filter(d=>can(d,role)).length} of ${D.length} docs · <i>${hidden} matching doc${hidden!==1?"s":""} filtered out before retrieval</i></div>`}
 const best=vis.filter(r=>r.s===vis[0].s).slice(0,role==="hq"?3:1);
 const body=best.map(r=>r.d.x.split(/(?<=\.)\s/).slice(0,r.d.id.startsWith("AUD")?2:1).join(" ")).join(" ");
 return `<div class="ez-ans">${esc(body)}</div>${best.map(r=>`<div class="ez-cite"><b>${esc(r.d.id)} · ${esc(r.d.t)}</b>“${esc(r.d.x)}”</div>`).join("")}<div class="ez-scope">scope: ${esc(label)} · searched ${D.filter(d=>can(d,role)).length} of ${D.length} docs${hidden?` · <i>${hidden} matching doc${hidden!==1?"s":""} filtered out before retrieval</i>`:""}</div>`}
const COMP={item:"Fridge temperature logged every 4 hours (Ops manual §4.4)",rows:{Andheri:[true,"0 gaps"],Koramangala:[false,"3 gaps in audit week"],Indiranagar:[false,"2 gaps in audit week"]}};
function comp(role){$("ez-item").textContent=COMP.item;const rows=Object.entries(COMP.rows);
 const show=r=>`<div class="ez-row"><span>${r[0]}</span><span>${r[1][1]}</span><span class="st ${r[1][0]?"p":"f"}">${r[1][0]?"PASS":"FAIL"}</span></div>`;
 return `<div style="font-size:12px;color:#93a0b5;margin-bottom:4px">As HQ: ${rows.filter(r=>!r[1][0]).length} of ${rows.length} locations fail this item.</div>`+rows.map(show).join("")+`<div class="ez-hid">As the ${role} manager you would see only your own row: ${COMP.rows[role][0]?"PASS":"FAIL"}, ${COMP.rows[role][1]}.</div>`}
function run(){const q=$("ez-q").value.trim()||PRE[0],loc=$("ez-loc").value;$("ez-a1").innerHTML=answer(q,loc);$("ez-a2").innerHTML=answer(q,"hq");$("ez-comp").innerHTML=comp(loc)}
$("ez-loc").innerHTML=LOC.map(l=>`<option${l==="Koramangala"?" selected":""}>${l}</option>`).join("").replace(/<option/g,'<option').replace(/>(\w+)</g,(m,l)=>`>Store manager · ${l}<`);[...$("ez-loc").options].forEach((o,i)=>o.value=LOC[i]);
$("ez-pre").innerHTML=PRE.map(p=>`<button>${esc(p)}</button>`).join("");$("ez-pre").querySelectorAll("button").forEach(b=>b.onclick=()=>{$("ez-q").value=b.textContent;run()});
$("ez-docs").innerHTML=D.map(d=>`<div class="d"><code>${d.id}</code> <b>${esc(d.t)}</b> · visible to: ${d.acl==="all"?"everyone":d.acl==="hq"?"HQ only":`HQ and ${d.acl} manager`}<br>${esc(d.x)}</div>`).join("");
$("ez-go").onclick=run;$("ez-q").addEventListener("keydown",e=>{if(e.key==="Enter")run()});$("ez-loc").onchange=run;run()})();