/* QA agent run failure triage (demo). The checkout transcript is invented, with a planted agent mistake. */
(function(){const $=id=>document.getElementById(id);const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[c]);
const RUN=`1 | launch app | Home [Search, Cart, Profile] | ok | 600
2 | tap "Search" | Home [Search, Cart, Profile] | ok | 900
3 | type "running shoes" | Search [query field, Results] | ok | 1100
4 | tap "Add to cart" | Product page [Size 42, Add to cart, Back] | ok | 1300
5 | tap "Save address" | Checkout: address [Name, Pincode, Continue] | ok: address saved | 1500
6 | tap "Pay ₹2,499" | Checkout: address [Name, Pincode, Continue] | fail: element not found | 1800
7 | tap "Pay ₹2,499" | Checkout: address [Name, Pincode, Continue] | fail: element not found | 1900
8 | scroll down | Checkout: address [Name, Pincode, Continue] | ok | 1600
9 | tap "Pay ₹2,499" | Checkout: address [Name, Pincode, Continue] | fail: element not found, giving up | 2100`;
const ENV=/timeout|timed out|network|no connection|offline|device (lost|disconnected)|emulator|adb|5\d\d\b|server error|install failed/i;
const APP=/crash|something went wrong|error screen|wrong total|blank screen|anr|not responding|exception/i;
const NOTFOUND=/not found|not visible|stale|no such element|could not locate/i;
function parse(t){return t.split("\n").map(l=>l.trim()).filter(Boolean).map(l=>{const p=l.split("|").map(x=>x.trim());const tm=/^\s*(tap|click|press|long[- ]press|select)\b/i.test(p[1]||"")?(p[1]||"").match(/"([^"]+)"/):null;const sc=(p[2]||"").match(/^(.*?)\s*\[(.*)\]\s*$/);return {n:p[0],action:p[1]||"",target:tm?tm[1]:null,screen:sc?sc[1]:(p[2]||""),els:sc?sc[2].split(",").map(x=>x.trim().toLowerCase()):null,verdict:p[3]||"",tok:+(p[4]||0)||0,raw:l}})}
const has=(s,t)=>s.els&&s.els.some(e=>e===t.toLowerCase()||e.includes(t.toLowerCase()));
function triage(S){
 // 1. environment or app symptoms win if they appear first
 for(let i=0;i<S.length;i++){const s=S[i],v=s.verdict+" "+s.screen;
  if(ENV.test(v))return {label:"env",i,why:`Step ${s.n} reports “${esc(s.verdict)}”: the device or network failed, not the app or the agent.`};
  if(APP.test(v))return {label:"app",i,why:`Step ${s.n} shows an app failure (“${esc(s.verdict||s.screen)}”) right after a valid action.`};
  // 2. agent acted on something that was not on the screen it saw
  if(s.target&&s.els&&!has(s,s.target)&&!/^fail/i.test(s.verdict)){return {label:"agent",i,why:`At step ${s.n} the agent tapped “${esc(s.target)}”, which is not on the screen it saw (${esc(s.screen)}: ${esc(s.els.join(", "))}), yet logged “${esc(s.verdict)}”. Later steps fail because the flow never moved on.`}}
  if(/^fail/i.test(s.verdict)&&NOTFOUND.test(s.verdict)){
   // flaky if the same action succeeds on a later retry
   const later=S.slice(i+1).find(x=>x.action===s.action&&/^ok/i.test(x.verdict));
   if(later)return {label:"flaky",i,why:`Step ${s.n} could not find “${esc(s.target||s.action)}”, but the same action passed at step ${later.n} with no change in between: a flaky locator or timing issue.`};
   if(s.target&&s.els&&!has(s,s.target)){const prev=S.slice(0,i).reverse().find(x=>x.target&&x.els&&!has(x,x.target));if(!prev)return {label:"app",i,why:`Step ${s.n}: “${esc(s.target)}” is missing from ${esc(s.screen)}, and the steps before it were valid. The app likely did not show the expected screen.`}}
   return {label:"agent",i,why:`Step ${s.n} keeps looking for “${esc(s.target||s.action)}” on a screen that never had it.`}}
  if(/^fail/i.test(s.verdict))return {label:"app",i,why:`Step ${s.n} failed: “${esc(s.verdict)}”.`}}
 return null}
const NAMES={agent:"Agent mistake",app:"App bug",flaky:"Flaky locator",env:"Environment issue"};
function run(){const S=parse($("mt-in").value);if(!S.length){$("mt-out").innerHTML='<div class="mt-r">Paste a run first.</div>';return}
const r=triage(S),tot=S.reduce((a,s)=>a+s.tok,0);
if(!r){$("mt-out").innerHTML=`<div class="mt-r"><span class="mt-l l-pass">No failure found</span><p>${S.length} steps, ${tot.toLocaleString()} tokens.</p></div>`;return}
const after=S.slice(r.i+1).reduce((a,s)=>a+s.tok,0),fail=S.find(s=>/^fail/i.test(s.verdict));
$("mt-out").innerHTML=`<div class="mt-r"><span class="mt-l l-${r.label}">${NAMES[r.label]}</span><p>${r.why}</p><div style="display:flex;gap:24px;flex-wrap:wrap"><div><div class="mt-big">Step ${esc(S[r.i].n)}</div><div class="small">where it went wrong${fail&&fail!==S[r.i]?` (first visible failure: step ${esc(fail.n)})`:""}</div></div><div><div class="mt-big">${after.toLocaleString()}</div><div class="small">tokens spent after that step (${tot?Math.round(100*after/tot):0}% of ${tot.toLocaleString()})</div></div></div></div>
<div class="mt-r"><div class="mt-h">Steps</div>${S.map((s,k)=>`<div class="mt-s${k===r.i?" root":k>r.i?" after":""}"><span>${esc(s.n)}</span><span>${esc(s.action)} → ${esc(s.verdict)}</span><span style="text-align:right">${s.tok.toLocaleString()}</span></div>`).join("")}</div>`}
$("mt-in").value=RUN;$("mt-go").onclick=run;run()})();