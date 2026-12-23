/* Loyalty ledger with idempotent webhooks (demo). All data invented; runs in memory. */
(function(){const $=id=>document.getElementById(id);const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[c]);
const RATE=1/100; // 1 point per ₹100, rounded down
const seen=new Set(),ledger=[],log=[],pays={};let n=0,last=null,dups=0,rej=0;
const bal=()=>ledger.reduce((a,r)=>a+r.pts,0);
function handle(ev){if(seen.has(ev.id)){dups++;log.unshift(`<span class="no">ignored</span> ${esc(ev.id)} ${ev.type}: already processed`);return render()}
if(ev.type==="payment.captured"){const pts=Math.floor(ev.amount*RATE);pays[ev.pay]={amount:ev.amount,pts,refunded:false};ledger.push({ev:ev.id,what:"earn",ref:ev.pay,amt:ev.amount,pts});seen.add(ev.id);log.unshift(`<span class="ok">ok</span> ${esc(ev.id)} captured ₹${ev.amount} → +${pts} pts`)}
else if(ev.type==="payment.refunded"){const p=pays[ev.pay];if(!p){rej++;log.unshift(`<span class="no">held</span> ${esc(ev.id)} refund for unknown ${esc(ev.pay)}: not applied, queued for retry`);return render()}if(p.refunded){rej++;log.unshift(`<span class="no">rejected</span> ${esc(ev.id)} ${esc(ev.pay)} already refunded`);seen.add(ev.id);return render()}p.refunded=true;ledger.push({ev:ev.id,what:"reverse",ref:ev.pay,amt:-p.amount,pts:-p.pts});seen.add(ev.id);log.unshift(`<span class="ok">ok</span> ${esc(ev.id)} refund ${esc(ev.pay)} → −${p.pts} pts${bal()<0?" (balance below zero: points were already spent)":""}`)}
else if(ev.type==="points.redeem"){if(ev.pts>bal()){rej++;log.unshift(`<span class="no">rejected</span> redeem ${ev.pts} pts: balance is ${bal()}`);return render()}ledger.push({ev:ev.id,what:"redeem",ref:"—",amt:0,pts:-ev.pts});seen.add(ev.id);log.unshift(`<span class="ok">ok</span> ${esc(ev.id)} redeem → −${ev.pts} pts`)}
render()}
function render(){$("ap-stats").innerHTML=[["Points balance",bal()],["Ledger rows",ledger.length],["Duplicates ignored",dups],["Rejected or held",rej]].map(([l,v])=>`<div class="ap-s"><b>${v}</b><span>${l}</span></div>`).join("");
$("ap-led").innerHTML="<tr><th>Event</th><th>Entry</th><th>Payment</th><th>₹</th><th>Points</th></tr>"+ledger.map(r=>`<tr><td>${esc(r.ev)}</td><td>${r.what}</td><td>${esc(r.ref)}</td><td>${r.amt||""}</td><td>${r.pts>0?"+":""}${r.pts}</td></tr>`).join("")+`<tr><td colspan="4"><b>Sum = balance</b></td><td><b>${bal()}</b></td></tr>`;
$("ap-log").innerHTML=log.slice(0,40).map(x=>`<div>${x}</div>`).join("")||"<div>No events yet.</div>"}
$("ap-pay").onclick=()=>{const a=Math.max(1,Math.round(+$("ap-amt").value||0));n++;const pay="pay_"+String(n).padStart(3,"0");last={id:"evt_"+n+"_cap",type:"payment.captured",pay,amount:a};handle(last)};
$("ap-dup").onclick=()=>{if(last)handle(last)};
$("ap-ref").onclick=()=>{const k=Object.keys(pays).filter(p=>!pays[p].refunded).pop();if(!k){log.unshift("No payment left to refund");return render()}last={id:"evt_"+k+"_ref",type:"payment.refunded",pay:k};handle(last)};
$("ap-red").onclick=()=>{n++;last={id:"evt_"+n+"_red",type:"points.redeem",pts:Math.max(1,Math.round(+$("ap-pts").value||0))};handle(last)};
$("ap-ooo").onclick=()=>{n++;const pay="pay_"+String(n).padStart(3,"0");handle({id:"evt_"+pay+"_ref",type:"payment.refunded",pay});last={id:"evt_"+n+"_cap",type:"payment.captured",pay,amount:800};handle(last);log.unshift(`retry: refund for ${pay} re-sent after its payment`);seen.delete("evt_"+pay+"_ref");handle({id:"evt_"+pay+"_ref",type:"payment.refunded",pay})};
[1250,499,2300].forEach(a=>{$("ap-amt").value=a;$("ap-pay").click()});$("ap-dup").click();$("ap-amt").value=1250;})();