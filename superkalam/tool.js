/* Offline-first practice + answer sync (demo). Questions written for this demo; server simulated in memory. */
(function(){const $=id=>document.getElementById(id);const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[c]);
const Q=[{t:"Polity",q:"Fundamental Duties were added to the Constitution by which amendment?",o:["42nd Amendment","44th Amendment","73rd Amendment","86th Amendment"],a:0},
{t:"Polity",q:"Which Article makes free and compulsory education a Fundamental Right for children aged 6 to 14?",o:["Article 19","Article 21A","Article 32","Article 45"],a:1},
{t:"Geography",q:"Through how many Indian states does the Tropic of Cancer pass?",o:["6","7","8","9"],a:2},
{t:"Polity",q:"Constitutional status for Panchayati Raj institutions came with which amendment?",o:["61st","69th","73rd","74th"],a:2},
{t:"Economy",q:"Which body sets India's repo rate?",o:["Finance Commission","NITI Aayog","SEBI","RBI Monetary Policy Committee"],a:3}];
let net="online",i=0,picked=null,seq=0;const outbox=[],server=new Map(),box={},log=[];let dupBlocked=0,sending=false;
const L=m=>{log.unshift(`[${new Date().toLocaleTimeString()}] ${m}`);draw()};
function key(){seq++;return "dev7-"+Date.now().toString(36)+"-"+seq}
function answer(k){if(picked!==null)return;picked=k;const q=Q[i],ok=k===q.a;const item={key:key(),qid:i,choice:k,correct:ok,tries:0,next:0};outbox.push(item);
box[i]=ok?Math.min((box[i]||1)+1,3):1;L(`saved on device: Q${i+1} ${ok?"right":"wrong"} → outbox (${item.key})`);drawQ();tick()}
function post(it){/* server upserts on idempotency key */ if(server.has(it.key)){dupBlocked++;return "dup"}server.set(it.key,it);return "ok"}
function tick(){if(sending)return;const now=Date.now();const it=outbox.find(x=>x.next<=now);if(!it){const w=outbox.length?Math.min(...outbox.map(x=>x.next))-now:0;if(outbox.length)setTimeout(tick,Math.max(200,w));return}
if(net==="offline"){it.next=now+1500;L(`offline: ${it.key} stays in outbox`);return setTimeout(tick,1500)}
sending=true;it.tries++;setTimeout(()=>{sending=false;const lostReq=net==="flaky"&&Math.random()<0.6;if(lostReq){const d=Math.min(8000,500*2**it.tries);it.next=Date.now()+d;L(`send ${it.key} try ${it.tries}: timed out, retry in ${(d/1000).toFixed(1)} s`);return tick()}
const r=post(it);const lostAck=net==="flaky"&&Math.random()<0.3;if(lostAck){it.next=Date.now()+600;L(`send ${it.key}: server stored it but the reply was lost; will resend`);return tick()}
outbox.splice(outbox.indexOf(it),1);L(r==="dup"?`resend ${it.key}: server already had it, no double count`:`synced ${it.key} (try ${it.tries})`);tick()},350)}
function drawQ(){const q=Q[i];if(!q){$("sk-q").innerHTML=`<span class="sk-tag">Done for today</span><h4>All 5 answered.</h4><p style="font-size:14px;color:#4b5563">Answers sync in the background. Wrong ones are back in box 1 for tomorrow.</p><button class="sk-nx" id="sk-again">Practise again</button>`;$("sk-again").onclick=()=>{i=0;picked=null;drawQ()};return draw()}
$("sk-q").innerHTML=`<span class="sk-tag">${q.t} · sample</span><h4>${esc(q.q)}</h4>`+q.o.map((o,k)=>`<button class="sk-o${picked===null?"":k===q.a?" r":k===picked?" w":""}" data-k="${k}">${String.fromCharCode(65+k)}. ${esc(o)}</button>`).join("")+(picked===null?"":`<button class="sk-nx" id="sk-next">Next</button>`);
$("sk-q").querySelectorAll(".sk-o").forEach(b=>b.onclick=()=>answer(+b.dataset.k));const nx=$("sk-next");if(nx)nx.onclick=()=>{i++;picked=null;drawQ()};draw()}
function draw(){$("sk-prog").textContent=`Question ${Math.min(i+1,Q.length)} of ${Q.length}`;$("sk-ob").textContent=`Outbox: ${outbox.length}`;
const p=$("sk-net");p.textContent=net==="online"?"Online":net==="flaky"?"Weak signal":"Offline";p.className="sk-pill"+(net==="offline"?" off":net==="flaky"?" flaky":"");
$("sk-log").innerHTML=log.slice(0,30).map(esc).join("<br>")||"Answer a question to start.";
const v=[...server.values()];$("sk-srv").innerHTML=`Answers stored: <b>${v.length}</b> · correct: <b>${v.filter(x=>x.correct).length}</b> · duplicate sends blocked: <b>${dupBlocked}</b> · waiting on device: <b>${outbox.length}</b>`;
$("sk-rev").innerHTML=[1,2,3].map(b=>`<div><b>Box ${b}</b> (${b===1?"tomorrow":b===2?"in 3 days":"in 7 days"}): ${Object.keys(box).filter(k=>box[k]===b).map(k=>"Q"+(+k+1)).join(", ")||"empty"}</div>`).join("")}
$("sk-seg").querySelectorAll("button").forEach(b=>b.onclick=()=>{net=b.dataset.n;$("sk-seg").querySelectorAll("button").forEach(x=>x.classList.toggle("on",x===b));L(`network: ${net}`);tick()});
drawQ()})();