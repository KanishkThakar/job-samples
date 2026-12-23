/* x402 payment flow checker (demo). Shape checks for the "exact" scheme on EVM; every address, nonce and signature is invented. */
(function(){const $=id=>document.getElementById(id);const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[c]);
const USDC={"base-sepolia":"0x036CbD53842c5426634e7929541eC2318f3dCF7e","base":"0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"};
const PAYTO="0x1111111111111111111111111111111111111111",FROM="0x2222222222222222222222222222222222222222";
const now=()=>Math.floor(Date.now()/1000);const hex=(n,ch)=>"0x"+ch.repeat(n);
function samples(){const t=now();const req={x402Version:1,error:"X-PAYMENT header is required",accepts:[{scheme:"exact",network:"base-sepolia",maxAmountRequired:"10000",resource:"https://api.example.test/report",description:"One sample report",mimeType:"application/json",payTo:PAYTO,maxTimeoutSeconds:60,asset:USDC["base-sepolia"],extra:{name:"USDC",version:"2"}}]};
const ok={x402Version:1,scheme:"exact",network:"base-sepolia",payload:{signature:hex(65,"ab"),authorization:{from:FROM,to:PAYTO,value:"10000",validAfter:String(t-10),validBefore:String(t+50),nonce:hex(32,"cd")}}};
const bad={x402Version:1,scheme:"exact",network:"base",payload:{signature:"0x1234",authorization:{from:FROM,to:"0x3333333333333333333333333333333333333333",value:"9000",validAfter:String(t+120),validBefore:String(t-5),nonce:"0x01"}}};
return {req,ok,bad}}
function decode(s){s=s.trim();if(s.startsWith("{"))return JSON.parse(s);return JSON.parse(atob(s))}
const isAddr=a=>/^0x[0-9a-fA-F]{40}$/.test(a||"");const isInt=v=>/^\d+$/.test(String(v));
function check(R,P){const out=[];const add=(l,m)=>out.push([l,m]);
if(R.x402Version!==P.x402Version)add("rej","x402Version differs: requirements "+esc(R.x402Version)+", payment "+esc(P.x402Version));
const acc=Array.isArray(R.accepts)?R.accepts:[];if(!acc.length){add("rej","Requirements have no <code>accepts</code> entries");return out}
const same=acc.filter(a=>a.scheme===P.scheme&&a.network===P.network);
if(!same.length){add("rej","No accepted option for scheme <code>"+esc(P.scheme)+"</code> on network <code>"+esc(P.network)+"</code> (accepted: "+acc.map(a=>esc(a.scheme+"/"+a.network)).join(", ")+")");}
const A=same[0]||acc[0];if(!same.length)add("warn","Checking the rest against the first accepted option ("+esc(A.scheme+"/"+A.network)+")");
if(A.scheme!=="exact"){add("warn","Only the <code>exact</code> scheme is checked here");return out}
["payTo","asset","maxAmountRequired","maxTimeoutSeconds","resource"].forEach(k=>{if(A[k]===undefined)add("rej","Accepted option is missing <code>"+k+"</code>")});
if(A.payTo&&!isAddr(A.payTo))add("rej","<code>payTo</code> is not a 20-byte hex address");
if(A.asset&&USDC[A.network]&&A.asset.toLowerCase()!==USDC[A.network].toLowerCase())add("warn","<code>asset</code> is not the USDC contract this checker knows for "+esc(A.network)+"; make sure the client signs for the same token");
if(A.asset&&A.extra&&(!A.extra.name||!A.extra.version))add("warn","<code>extra.name</code> and <code>extra.version</code> are needed to build the token's EIP-712 domain");
const pl=P.payload||{},au=pl.authorization||{};
if(!/^0x[0-9a-fA-F]{130}$/.test(pl.signature||""))add("rej","<code>signature</code> should be 65 bytes of hex (0x + 130 characters), got "+String(pl.signature||"").length+" characters");
["from","to","value","validAfter","validBefore","nonce"].forEach(k=>{if(au[k]===undefined)add("rej","<code>authorization."+k+"</code> is missing")});
if(au.from&&!isAddr(au.from))add("rej","<code>authorization.from</code> is not a valid address");
if(au.to&&A.payTo&&au.to.toLowerCase()!==A.payTo.toLowerCase())add("rej","Paying <code>"+esc(au.to)+"</code> but the server asked for <code>"+esc(A.payTo)+"</code>");
if(au.value!==undefined){if(!isInt(au.value))add("rej","<code>value</code> must be an integer string in the token's smallest unit");else if(isInt(A.maxAmountRequired)&&BigInt(au.value)<BigInt(A.maxAmountRequired))add("rej","Value "+esc(au.value)+" is below the required "+esc(A.maxAmountRequired)+" (USDC has 6 decimals, so 10000 = 0.01)");else if(isInt(A.maxAmountRequired)&&BigInt(au.value)>BigInt(A.maxAmountRequired))add("warn","Value is above the required amount; the payer is sending more than asked")}
if(au.nonce!==undefined&&!/^0x[0-9a-fA-F]{64}$/.test(au.nonce))add("rej","<code>nonce</code> should be 32 bytes of hex");
const t=now(),va=+au.validAfter,vb=+au.validBefore;
if(isInt(au.validAfter)&&va>t)add("rej","Not valid yet: <code>validAfter</code> is "+(va-t)+" s in the future");
if(isInt(au.validBefore)&&vb<=t)add("rej","Expired: <code>validBefore</code> passed "+(t-vb)+" s ago");
else if(isInt(au.validBefore)&&vb<t+6)add("rej","Expires in under 6 s, too soon to settle");
if(isInt(au.validBefore)&&isInt(A.maxTimeoutSeconds)&&vb-t>A.maxTimeoutSeconds+30)add("warn","<code>validBefore</code> is much later than the server's maxTimeoutSeconds ("+A.maxTimeoutSeconds+" s)");
if(isInt(au.validAfter)&&isInt(au.validBefore)&&vb<=va)add("rej","<code>validBefore</code> is not after <code>validAfter</code>");
return out}
function run(){let R,P;try{R=JSON.parse($("x4-req").value)}catch(e){return show([["rej","Requirements are not valid JSON: "+esc(e.message)]])}try{P=decode($("x4-pay").value)}catch(e){return show([["rej","X-PAYMENT is neither JSON nor base64 JSON: "+esc(e.message)]])}show(check(R,P))}
function show(o){const r=o.filter(x=>x[0]==="rej").length,w=o.length-r;$("x4-out").innerHTML=`<div class="card"><div class="label">Result</div><h3 style="margin:4px 0">${r?r+" reason(s) a facilitator would reject this":"Shape checks pass; ready for signature verify"}${w?" · "+w+" warning(s)":""}</h3>${o.length?o.map(([l,m])=>`<div class="x4-i"><span class="x4-b x4-${l}">${l==="rej"?"Reject":"Warn"}</span><span>${m}</span></div>`).join(""):'<div class="x4-i"><span class="x4-b x4-ok">Pass</span><span>Version, scheme, network, payee, amount, time window, nonce and signature shape all agree.</span></div>'}</div>`}
function load(which){const S=samples();$("x4-req").value=JSON.stringify(S.req,null,2);$("x4-pay").value=which==="ok"?btoa(JSON.stringify(S.ok)):JSON.stringify(S[which],null,2);run()}
$("x4-ok").onclick=()=>load("ok");$("x4-bad").onclick=()=>load("bad");$("x4-go").onclick=run;load("ok")})();