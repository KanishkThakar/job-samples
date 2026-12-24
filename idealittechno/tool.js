/* Offline-first sync queue (demo). Shops, products and the server are invented and simulated. */
(function(){const $=id=>document.getElementById(id);const esc=x=>String(x).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[c]);
let online=false,q=[],seq=0,orders=[],keys=new Set(),stock={v:3,count:40,by:"seed"},localBase=3,sending=false,failedOnce=false,dupDone=false,otherDone=false;
const t0=Date.now(),ts=()=>"+"+((Date.now()-t0)/1000).toFixed(1).padStart(5)+"s";
const log=h=>{$("ol-log").innerHTML+=`${ts()} ${h}\n`;$("ol-log").scrollTop=1e6};
const kid=()=>Math.random().toString(36).slice(2,6)+"-"+(++seq);
function draw(){$("ol-q").innerHTML=q.length?q.map((e,i)=>`<li><span class="st ${e.st}">${e.st}${e.st==="retry"?" in "+e.wait+"s":""}</span><b>${e.kind==="order"?`${esc(e.body.qty)} × ${esc(e.body.product)}`:`Stock count → ${e.body.count}`}</b><br>${esc(e.kind==="order"?e.body.shop:"Sharma Kirana · Atta")}<span class="key">key ${e.key} · tries ${e.tries}</span>${e.st==="conflict"?`<div style="color:#991b1b;margin-top:4px">Server has ${stock.count} (v${stock.v}, by ${esc(stock.by)}); you based your edit on v${e.base}.</div><div class="ol-cf"><button class="m" data-i="${i}" data-r="mine">Keep mine</button><button data-i="${i}" data-r="server">Use server</button></div>`:""}</li>`).join(""):'<li style="color:#64748b">Empty. Saves made offline wait here.</li>';
 $("ol-q").querySelectorAll("[data-r]").forEach(b=>b.onclick=()=>resolve(+b.dataset.i,b.dataset.r));
 $("ol-db").innerHTML=(orders.map(o=>`<div>#${o.id} ${esc(o.qty)} × ${esc(o.product)} · ${esc(o.shop)}</div>`).join("")||'<div style="color:#64748b">No orders yet.</div>')+`<div>Stock record: Atta = <b>${stock.count}</b> (v${stock.v}, by ${esc(stock.by)})</div>`;
 const b=$("ol-net");b.className=online?"on":"off";b.textContent=online?"Online":"Offline"}
function server(e,attempt){/* returns [status, body] */
 if($("ol-flaky").checked&&!failedOnce){failedOnce=true;return[503,"Service Unavailable"]}
 if(e.kind==="order"){if(keys.has(e.key))return[200,"duplicate key, returning existing order (no new row)"];keys.add(e.key);const id=1000+orders.length+1;orders.push({id,...e.body});return[201,`order #${id} created`]}
 if(e.base!==stock.v&&!e.force)return[409,`version conflict: server v${stock.v}, client base v${e.base}`];
 stock={v:stock.v+1,count:e.body.count,by:"field app"};localBase=stock.v;return[200,`stock updated to ${e.body.count} (now v${stock.v})`]}
async function flush(){if(sending||!online)return;sending=true;
 if($("ol-other").checked&&!otherDone&&q.some(e=>e.kind==="stock")){otherDone=true;stock={v:stock.v+1,count:35,by:"manager (web)"};log(`<b>PATCH</b> /stock/atta  from manager web panel → <u>200</u> count=35 (v${stock.v})`)}
 for(const e of q){if(!online)break;if(e.st==="synced"||e.st==="conflict")continue;
  e.st="sending";e.tries++;draw();await new Promise(r=>setTimeout(r,450));
  const path=e.kind==="order"?"POST /orders":"PUT /stock/atta";const [code,msg]=server(e);
  log(`<b>${path}</b> Idempotency-Key: ${e.key}${e.kind==="stock"?` If-Match: v${e.base}`:""} → ${code>=400?`<i>${code}</i>`:`<u>${code}</u>`} ${esc(msg)}`);
  if(code===503){e.st="retry";e.wait=2**e.tries;draw();for(let s=e.wait;s>0;s--){e.wait=s;draw();await new Promise(r=>setTimeout(r,500))}e.st="queued";sending=false;return flush()}
  if(code===409){e.st="conflict";draw();continue}
  e.st="synced";draw();
  if(e.kind==="order"&&$("ol-dup").checked&&!dupDone){dupDone=true;await new Promise(r=>setTimeout(r,300));const [c2,m2]=server(e);log(`<b>POST /orders</b> Idempotency-Key: ${e.key} (resent after lost response) → <u>${c2}</u> ${esc(m2)}`)}}
 q=q.filter(e=>e.st!=="synced");sending=false;draw();if(!q.length)log("<u>queue empty</u> · all changes on the server")}
function add(kind,body){const e={kind,body,key:kid(),tries:0,st:"queued",base:localBase};q.push(e);log(`queued locally (${online?"online":"offline"}): ${kind} key ${e.key}`);draw();flush()}
function resolve(i,r){const e=q[i];if(r==="mine"){e.force=true;e.base=stock.v;e.st="queued";log(`user chose <b>keep mine</b> for key ${e.key}, resending with v${stock.v}`)}else{q.splice(i,1);localBase=stock.v;$("ol-sc").value=stock.count;log(`user chose <b>use server</b>: local edit dropped, count=${stock.count}`)}draw();flush()}
$("ol-save").onclick=()=>add("order",{shop:$("ol-shop").value,product:$("ol-prod").value,qty:Math.max(1,+$("ol-qty").value||1)});
$("ol-scs").onclick=()=>add("stock",{count:+$("ol-sc").value||0});
$("ol-net").onclick=()=>{online=!online;log(online?"<u>network back</u> · starting sync":"<i>network lost</i> · saving to queue");draw();flush()};
log("app started <i>offline</i>. Save an order, update the stock count, then tap Offline to go online.");
add("order",{shop:"Sharma Kirana, Vijay Nagar",product:"Atta 10 kg",qty:12});$("ol-sc").value=38;add("stock",{count:38});draw()})();