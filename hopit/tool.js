/* Forgetting checker (demo). Scores are invented, with one planted big drop. */
(function(){const $=id=>document.getElementById(id);const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[c]);
const S=`contract_qa, new, 41.0, 78.5, 400
invoice_extraction, old, 88.0, 87.0, 500
email_triage, old, 82.5, 81.0, 400
sql_generation, old, 74.0, 60.0, 300
summarization, old, 79.0, 79.5, 250
policy_lookup, old, 91.0, 89.5, 200`;
function phi(z){const t=1/(1+0.2316419*Math.abs(z)),d=0.3989423*Math.exp(-z*z/2);const p=d*t*(0.3193815+t*(-0.3565638+t*(1.781478+t*(-1.821256+t*1.330274))));return z>0?1-p:p}
function ztest(p1,p2,n){if(!n)return null;const a=p1/100,b=p2/100,pp=(a+b)/2,se=Math.sqrt(pp*(1-pp)*2/n);if(!se)return null;const z=(a-b)/se;return 2*(1-phi(Math.abs(z)))}
function run(){const th=Math.max(0,+$("hp-th").value||0);const rows=$("hp-in").value.split("\n").map(l=>l.trim()).filter(Boolean).map(l=>{const p=l.split(",").map(x=>x.trim());return {task:p[0],kind:(p[1]||"").toLowerCase(),b:+p[2],a:+p[3],n:+p[4]||0}}).filter(r=>r.task&&isFinite(r.b)&&isFinite(r.a));
const old=rows.filter(r=>r.kind!=="new"),neu=rows.filter(r=>r.kind==="new");if(!old.length){$("hp-out").innerHTML="<p>Add at least one old task.</p>";return}
const ret=100*old.reduce((s,r)=>s+(r.b?r.a/r.b:1),0)/old.length,bwt=old.reduce((s,r)=>s+(r.a-r.b),0)/old.length,gain=neu.length?neu.reduce((s,r)=>s+(r.a-r.b),0)/neu.length:null;
let flagged=0;const tr=rows.map(r=>{const d=r.a-r.b,p=ztest(r.b,r.a,r.n),isOld=r.kind!=="new",fl=isOld&&-d>th,noise=p!==null&&p>0.05;if(fl&&!noise)flagged++;
 const w=Math.min(50,Math.abs(d)*2);return `<tr><td>${esc(r.task)}${isOld?"":" <span class=\"up\">(new)</span>"}</td><td>${r.b.toFixed(1)}</td><td>${r.a.toFixed(1)}</td><td class="${d>=0?"up":"dn"}">${d>=0?"+":""}${d.toFixed(1)}</td><td><div class="hp-bar"><i style="${d>=0?"left:50%":"right:50%"};width:${w}%;background:${d>=0?"#2b3bd6":"#b42318"}"></i></div></td><td>${p===null?"–":p<0.001?"&lt;0.001":p.toFixed(3)}</td><td>${fl?(noise?'<span class="hp-ns">past threshold, within noise</span>':'<span class="hp-fl">forgot</span>'):isOld?(noise||p===null?"ok":"ok"):"learned"}</td></tr>`}).join("");
$("hp-out").innerHTML=`<div class="hp-k"><div><b>${gain===null?"–":(gain>=0?"+":"")+gain.toFixed(1)}</b><span>gain on new task (pts)</span></div><div><b>${ret.toFixed(1)}%</b><span>retention on old tasks</span></div><div><b>${bwt>=0?"+":""}${bwt.toFixed(2)}</b><span>backward transfer (pts)</span></div></div>
<table class="hp-t"><tr><th>task</th><th>before</th><th>after</th><th>Δ</th><th></th><th>p</th><th>verdict</th></tr>${tr}</table>
<p class="hp-sum">${flagged?`<b>${flagged}</b> old task${flagged>1?"s":""} dropped more than ${th} points by more than eval noise. `:`No old task dropped past ${th} points beyond eval noise. `}Retention is the mean of after ÷ before across old tasks; backward transfer is the mean change in points.</p>`}
$("hp-in").value=S;$("hp-go").onclick=run;$("hp-th").oninput=run;run()})();