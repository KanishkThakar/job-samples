/* JSON Schema form builder (demo). The onboarding schema is invented; nothing is sent. */
(function(){const $=id=>document.getElementById(id);const esc=x=>String(x).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[c]);
const S={title:"Client onboarding",type:"object",required:["company","contact_email","service","budget_inr","agree"],properties:{
 company:{type:"string",title:"Company name",minLength:2,maxLength:80},
 contact_name:{type:"string",title:"Contact person"},
 contact_email:{type:"string",title:"Work email",format:"email"},
 phone:{type:"string",title:"Phone (10 digits)",pattern:"^[6-9][0-9]{9}$"},
 service:{type:"string",title:"Service needed",enum:["Web app","Mobile app","AI/ML consulting","UI/UX design"]},
 team_size:{type:"integer",title:"Team size",minimum:1,maximum:5000,default:10},
 budget_inr:{type:"number",title:"Budget (INR)",minimum:50000,description:"Minimum ₹50,000 in this sample"},
 start_date:{type:"string",title:"Preferred start",format:"date"},
 agree:{type:"boolean",title:"I agree to be contacted about this request"}}};
let sch,touched=new Set();
function field(k,p,req){const id="f_"+k,t=p.title||k,star=req?' <span class="rq">*</span>':"";
 if(p.type==="boolean")return `<label class="ck"><input type="checkbox" id="${id}" data-k="${k}"${p.default?" checked":""}>${esc(t)}${star}</label><div class="ef-m" id="m_${k}"></div>`;
 let inp;if(p.enum)inp=`<select id="${id}" data-k="${k}"><option value="">Choose…</option>${p.enum.map(o=>`<option${p.default===o?" selected":""}>${esc(o)}</option>`).join("")}</select>`;
 else{const ty=p.type==="number"||p.type==="integer"?"number":p.format==="email"?"email":p.format==="date"?"date":"text";inp=`<input type="${ty}" id="${id}" data-k="${k}"${p.default!=null?` value="${esc(p.default)}"`:""}${p.type==="integer"?' step="1"':""}>`}
 return `<label><span>${esc(t)}${star}</span>${inp}${p.description?`<span class="ef-d">${esc(p.description)}</span>`:""}<span class="ef-m" id="m_${k}"></span></label>`}
function val(k,p){const e=$("f_"+k);if(p.type==="boolean")return e.checked;const v=e.value.trim();if(v==="")return undefined;if(p.type==="number"||p.type==="integer")return Number(v);return v}
function check(k,p,v,req){if(v===undefined||v===false&&p.type==="boolean")return req?(p.type==="boolean"?"Please tick this box.":"This field is required."):"";
 if((p.type==="number"||p.type==="integer")&&isNaN(v))return"Enter a number.";if(p.type==="integer"&&!Number.isInteger(v))return"Enter a whole number.";
 if(p.minimum!=null&&v<p.minimum)return`Must be at least ${p.minimum.toLocaleString("en-IN")}.`;if(p.maximum!=null&&v>p.maximum)return`Must be at most ${p.maximum.toLocaleString("en-IN")}.`;
 if(typeof v==="string"){if(p.minLength&&v.length<p.minLength)return`At least ${p.minLength} characters.`;if(p.maxLength&&v.length>p.maxLength)return`At most ${p.maxLength} characters.`;if(p.format==="email"&&!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v))return"Enter a valid email address.";if(p.pattern&&!new RegExp(p.pattern).test(v))return"Doesn't match the expected format.";if(p.enum&&!p.enum.includes(v))return"Pick one of the options."}return""}
function update(all){const out={},req=new Set(sch.required||[]);let bad=0;Object.entries(sch.properties).forEach(([k,p])=>{const v=val(k,p),m=check(k,p,v,req.has(k)),show=all||touched.has(k);if(m)bad++;$("m_"+k).textContent=show?m:"";$("f_"+k).classList.toggle("bad",!!(show&&m));if(v!==undefined)out[k]=v});
 $("ef-o").textContent=JSON.stringify(out,null,2);const st=$("ef-st");st.className="ef-st "+(bad?"no":"ok");st.textContent=bad?`${bad} field${bad>1?"s":""} still need attention.`:"All checks pass. This JSON is ready to send."}
function build(){$("ef-se").textContent="";try{sch=JSON.parse($("ef-s").value);if(!sch||typeof sch.properties!=="object")throw Error('needs an object with "properties"')}catch(e){$("ef-se").textContent="Schema error: "+e.message;return}
 touched=new Set();const req=new Set(sch.required||[]);$("ef-t").textContent=sch.title||"Form";
 $("ef-f").innerHTML=Object.entries(sch.properties).map(([k,p])=>field(k,p,req.has(k))).join("")+'<button class="ef-btn" type="submit">Check form</button>';
 $("ef-f").querySelectorAll("[data-k]").forEach(e=>{e.addEventListener("input",()=>{touched.add(e.dataset.k);update()});e.addEventListener("change",()=>{touched.add(e.dataset.k);update()})});update()}
$("ef-f").addEventListener("submit",e=>{e.preventDefault();update(true)});
$("ef-s").value=JSON.stringify(S,null,2);$("ef-s").addEventListener("input",build);build()})();