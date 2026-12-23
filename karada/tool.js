/* MCP tool-schema linter (demo). The sample tool list is invented, with planted problems. */
(function(){const $=id=>document.getElementById(id);const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[c]);
const S={tools:[
{name:"search_invoices",description:"Search invoices by customer, status and date range. Returns up to `limit` invoices, newest first.",inputSchema:{type:"object",properties:{customer_id:{type:"string",description:"Customer ID, e.g. cus_123"},status:{type:"string",enum:["draft","open","paid","void"],description:"Invoice status"},from_date:{type:"string",format:"date",description:"Start date, YYYY-MM-DD"},limit:{type:"integer",minimum:1,maximum:100,description:"Max results (1-100)"}},required:["customer_id"]}},
{name:"update",description:"Update",inputSchema:{type:"object",properties:{id:{type:"string"},data:{type:"object"},mode:{type:"string",description:"How to apply the update"}}}},
{name:"createRefund",inputSchema:{type:"object",properties:{invoice:{type:"string",description:"Invoice ID"},amount:{description:"Amount to refund"},reason:{type:"string",description:"Reason code: duplicate, fraudulent or requested_by_customer"}},required:["invoice","amount_cents"]}},
{name:"get_report",description:"Download a report file in the chosen format.",inputSchema:{type:"object",properties:{report_type:{type:"string",description:"Which report"},format:{type:"string",enum:["csv","pdf"],description:"File format"},x:{type:"string",description:"value"}},required:["report_type","format"]}}]};
const VAGUE=/^(data|input|value|val|param|params|arg|args|obj|object|x|y|q|info|payload|body|item|thing|stuff)$/i;
const ENUMISH=/(mode|type|status|format|sort|order|unit|kind|level|reason|priority|direction)$/i;
function lint(t){const f=[];let s=100;const hit=(pts,msg)=>{s-=pts;f.push([pts,msg])};
if(!t.name)hit(30,"Tool has no <code>name</code>.");else{if(!/^[a-z][a-z0-9_-]*$/.test(t.name))hit(5,`Name <code>${esc(t.name)}</code> is not snake_case; mixed styles across tools confuse selection. Use <code>${esc(t.name.replace(/([a-z])([A-Z])/g,"$1_$2").toLowerCase())}</code>.`);if(t.name.length>64)hit(5,"Name is longer than 64 characters.");if(/^(update|get|run|do|call|execute|process|handle)$/i.test(t.name))hit(10,`Name <code>${esc(t.name)}</code> is a bare verb; say what it acts on (e.g. <code>update_customer</code>).`)}
const d=(t.description||"").trim();if(!d)hit(25,"No tool <code>description</code>: the model has only the name to decide when to call it.");else if(d.length<25)hit(12,`Description "${esc(d)}" is too short to say when to use the tool or what it returns.`);
const sc=t.inputSchema||t.input_schema;if(!sc){hit(15,"No <code>inputSchema</code>.");return [Math.max(0,s),f]}
const props=sc.properties||{},req=sc.required,names=Object.keys(props);
if(names.length&&(!Array.isArray(req)||!req.length))hit(10,"No <code>required</code> list: the model can't tell which arguments it must fill.");
(req||[]).forEach(r=>{if(!(r in props))hit(15,`<code>required</code> names <code>${esc(r)}</code>, which is not a property. Calls will fail validation or the field is silently dropped.`)});
names.forEach(n=>{const p=props[n]||{};
if(!p.type&&!p.enum&&!p.anyOf&&!p.oneOf)hit(8,`<code>${esc(n)}</code> has no <code>type</code>.`);
if(!p.description)hit(6,`<code>${esc(n)}</code> has no description.`);else if(p.description.trim().length<6)hit(4,`<code>${esc(n)}</code> description "${esc(p.description)}" says nothing.`);
if(VAGUE.test(n))hit(8,`Parameter name <code>${esc(n)}</code> is vague; name what it holds.`);
if(p.type==="object"&&!p.properties)hit(6,`<code>${esc(n)}</code> is a free-form object with no properties: the model has to guess its shape.`);
if(p.type==="string"&&!p.enum&&ENUMISH.test(n))hit(6,`<code>${esc(n)}</code> looks like a fixed set of values but has no <code>enum</code>${/[:,]|\bor\b/.test(p.description||"")?" (the description lists them; move them into enum)":""}.`)});
return [Math.max(0,s),f]}
function run(){let o;try{o=JSON.parse($("kl-in").value)}catch(e){$("kl-out").innerHTML=`<div class="kl-t">Not valid JSON: ${esc(e.message)}</div>`;return}
const tools=Array.isArray(o)?o:(o.tools||(o.result&&o.result.tools)||[]);if(!tools.length){$("kl-out").innerHTML='<div class="kl-t">No <code>tools</code> array found.</div>';return}
const r=tools.map(t=>[t,...lint(t)]);const avg=Math.round(r.reduce((a,x)=>a+x[1],0)/r.length);
$("kl-out").innerHTML=`<div class="kl-t"><h4><span>${r.length} tools</span><span class="kl-s ${avg>=80?"g":avg>=55?"m":"p"}">avg ${avg}/100</span></h4></div>`+r.map(([t,s,f])=>`<div class="kl-t"><h4><span>${esc(t.name||"(no name)")}</span><span class="kl-s ${s>=80?"g":s>=55?"m":"p"}">${s}/100</span></h4>${f.length?"<ul>"+f.map(([p,m])=>`<li>−${p}: ${m}</li>`).join("")+"</ul>":'<ul><li>No issues found.</li></ul>'}</div>`).join("")}
$("kl-in").value=JSON.stringify(S,null,2);$("kl-go").onclick=run;run()})();