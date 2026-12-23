/* OCPI 2.2.1 Session/CDR checker (demo). Checks a subset of the spec; both sample payloads are invented. */
(function(){const $=id=>document.getElementById(id);const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[c]);
const OK={country_code:"NL",party_id:"SMP",id:"CDR-2026-000123",start_date_time:"2026-12-20T08:00:00Z",end_date_time:"2026-12-20T09:10:00Z",cdr_token:{country_code:"DE",party_id:"EMP",uid:"0123ABCD",type:"RFID",contract_id:"DE-EMP-C12345678-X"},auth_method:"WHITELIST",cdr_location:{id:"LOC-01",name:"Sample Garage",address:"1 Example Street",city:"Sampletown",country:"NLD",coordinates:{latitude:"52.000000",longitude:"4.000000"},evse_uid:"EVSE-01",evse_id:"NL*SMP*E01",connector_id:"1",connector_standard:"IEC_62196_T2",connector_format:"SOCKET",connector_power_type:"AC_3_PHASE"},currency:"EUR",charging_periods:[{start_date_time:"2026-12-20T08:00:00Z",dimensions:[{type:"ENERGY",volume:9.5},{type:"TIME",volume:0.6}]},{start_date_time:"2026-12-20T08:36:00Z",dimensions:[{type:"ENERGY",volume:6.5},{type:"TIME",volume:0.5}]}],total_cost:{excl_vat:7.2,incl_vat:8.71},total_energy:16.0,total_time:1.1667,last_updated:"2026-12-20T09:11:00Z"};
const BAD={country_code:"NLD",party_id:"SMP",id:"SES-77",start_date_time:"2026-12-20T10:00:00Z",end_date_time:"2026-12-20T09:30:00Z",kwh:-2,cdr_token:{uid:"0123ABCD",type:"RFID"},auth_method:"APP",location_id:"LOC-01",evse_uid:"EVSE-01",currency:"euro",status:"FINISHED",last_updated:"2026-12-20T09:00:00Z"};
const REQ={session:["country_code","party_id","id","start_date_time","kwh","cdr_token","auth_method","location_id","evse_uid","connector_id","currency","status","last_updated"],cdr:["country_code","party_id","id","start_date_time","end_date_time","cdr_token","auth_method","cdr_location","currency","charging_periods","total_cost","total_energy","total_time","last_updated"]};
const AUTH=["AUTH_REQUEST","COMMAND","WHITELIST"],STAT=["ACTIVE","COMPLETED","INVALID","PENDING","RESERVATION"],TOK=["AD_HOC_USER","APP_USER","OTHER","RFID"];
const t=v=>{const d=Date.parse(v);return isNaN(d)?null:d};
function check(o){const R=[];const add=(lvl,m)=>R.push([lvl,m]);const kind=("cdr_location" in o||"total_energy" in o)?"cdr":"session";
REQ[kind].forEach(k=>{if(o[k]===undefined||o[k]===null||o[k]==="")add("rej","Missing required field <code>"+k+"</code>")});
if(o.country_code&&!/^[A-Z]{2}$/.test(o.country_code))add("rej","<code>country_code</code> must be 2 letters (ISO 3166-1 alpha-2), got "+esc(o.country_code));
if(o.party_id&&!/^[A-Z0-9]{3}$/.test(o.party_id))add("rej","<code>party_id</code> must be 3 characters");
if(o.id&&String(o.id).length>36)add("rej","<code>id</code> is longer than 36 characters");
if(o.currency&&!/^[A-Z]{3}$/.test(o.currency))add("rej","<code>currency</code> must be an ISO 4217 code like EUR, got "+esc(o.currency));
if(o.auth_method&&!AUTH.includes(o.auth_method))add("rej","<code>auth_method</code> "+esc(o.auth_method)+" is not one of "+AUTH.join(", "));
if(kind==="session"&&o.status&&!STAT.includes(o.status))add("rej","<code>status</code> "+esc(o.status)+" is not one of "+STAT.join(", "));
const tk=o.cdr_token;if(tk){["country_code","party_id","uid","type","contract_id"].forEach(k=>{if(!tk[k])add("rej","<code>cdr_token."+k+"</code> is missing")});if(tk.type&&!TOK.includes(tk.type))add("rej","<code>cdr_token.type</code> is not a known token type")}
["start_date_time","end_date_time","last_updated"].forEach(k=>{if(o[k]!==undefined&&t(o[k])===null)add("rej","<code>"+k+"</code> is not a valid timestamp")});
const s=t(o.start_date_time),e=t(o.end_date_time),u=t(o.last_updated);
if(s!==null&&e!==null&&e<s)add("rej","<code>end_date_time</code> is before <code>start_date_time</code>");
if(u!==null&&e!==null&&u<e)add("warn","<code>last_updated</code> is before the session ended");
if(kind==="session"&&o.status==="COMPLETED"&&!o.end_date_time)add("warn","COMPLETED session has no <code>end_date_time</code>");
if(typeof o.kwh==="number"&&o.kwh<0)add("rej","<code>kwh</code> is negative");
if(kind==="cdr"){const cp=o.charging_periods||[];let en=0;cp.forEach((p,i)=>{const ps=t(p.start_date_time);if(ps!==null&&s!==null&&(ps<s||(e!==null&&ps>e)))add("rej","charging period "+(i+1)+" starts outside the session");(p.dimensions||[]).forEach(d=>{if(d.type==="ENERGY")en+=+d.volume||0})});
if(cp.length&&typeof o.total_energy==="number"&&Math.abs(en-o.total_energy)>0.01)add("rej","ENERGY in charging periods adds to "+en.toFixed(3)+" kWh but <code>total_energy</code> is "+o.total_energy);
if(s!==null&&e!==null&&typeof o.total_time==="number"&&Math.abs((e-s)/36e5-o.total_time)>0.02)add("warn","<code>total_time</code> "+o.total_time+" h differs from end minus start ("+((e-s)/36e5).toFixed(3)+" h)");
const c=o.total_cost;if(c){if(typeof c.excl_vat!=="number")add("rej","<code>total_cost.excl_vat</code> is missing");if(typeof c.incl_vat==="number"&&c.incl_vat<c.excl_vat)add("rej","<code>total_cost.incl_vat</code> is lower than excl_vat")}}
return [kind,R]}
function run(){let o;try{o=JSON.parse($("oc-in").value)}catch(err){$("oc-out").innerHTML='<div class="card"><span class="oc-b oc-rej">JSON</span> Not valid JSON: '+esc(err.message)+"</div>";return}
const [k,R]=check(o);const rej=R.filter(r=>r[0]==="rej").length,w=R.length-rej;
$("oc-out").innerHTML=`<div class="card"><div class="label">Checked as ${k==="cdr"?"CDR":"Session"}</div><h3 style="margin:4px 0">${rej?rej+" problem(s) a partner would reject":"No blocking problems found"}${w?" · "+w+" warning(s)":""}</h3>${R.length?R.map(([l,m])=>`<div class="oc-i"><span class="oc-b oc-${l}">${l==="rej"?"Reject":"Warn"}</span><span>${m}</span></div>`).join(""):'<div class="oc-i"><span class="oc-b oc-pass">Pass</span><span>Required fields, enums, timestamp order and totals all check out.</span></div>'}</div>`}
const load=x=>{$("oc-in").value=JSON.stringify(x,null,2);run()};$("oc-ok").onclick=()=>load(OK);$("oc-bad").onclick=()=>load(BAD);$("oc-go").onclick=run;load(BAD)})();