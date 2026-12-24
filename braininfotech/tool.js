/* API response diff (demo). The order responses are invented, with one planted type change. */
(function(){const $=id=>document.getElementById(id);const esc=x=>String(x).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[c]);
const A={order_id:"ORD-1042",status:"shipped",total:1499.0,currency:"INR",customer:{id:5531,name:"Asha Rao",phone:"+91 98xxxxxx10"},items:[{sku:"TS-RED-M",qty:2,price:499.5}],coupon:"NEWYEAR10",created_at:"2026-12-20T10:14:00Z"};
const Bv={order_id:"ORD-1042",status:"shipped",total:"1499.00",currency:"INR",customer:{id:5531,name:"Asha Rao",phone:"+91 98xxxxxx10",tier:"gold"},items:[{sku:"TS-RED-M",qty:2,price:499.5}],created_at:"2026-12-20T10:14:00Z",delivery_eta:"2026-12-23"};
const ty=v=>v===null?"null":Array.isArray(v)?"array":typeof v;const show=v=>v===undefined?"":JSON.stringify(v).slice(0,60);
function walk(a,b,p,out){const ta=ty(a),tb=ty(b);
 if(a===undefined){out.push({p,k:"add",b});return}if(b===undefined){out.push({p,k:"rem",a});return}
 if(ta!==tb){out.push({p,k:"typ",a,b,ta,tb});return}
 if(ta==="object"){new Set([...Object.keys(a),...Object.keys(b)]).forEach(k=>walk(a[k],b[k],p?p+"."+k:k,out));return}
 if(ta==="array"){const n=Math.max(a.length,b.length);for(let i=0;i<n;i++)walk(a[i],b[i],p+"["+i+"]",out);return}
 if(a!==b)out.push({p,k:"chg",a,b})}
function run(){let a,b;$("bd-e").textContent="";try{a=JSON.parse($("bd-a").value)}catch(e){$("bd-e").textContent="Before is not valid JSON: "+e.message;return}try{b=JSON.parse($("bd-b").value)}catch(e){$("bd-e").textContent="After is not valid JSON: "+e.message;return}
 const out=[];walk(a,b,"",out);const brk=out.filter(o=>o.k==="typ"||o.k==="rem");out.sort((x,y)=>(brk.includes(y)-brk.includes(x)));
 const c=k=>out.filter(o=>o.k===k).length;
 $("bd-k").innerHTML=`<div class="${brk.length?"br":""}"><b>${brk.length}</b>breaking</div><div><b>${c("typ")}</b>type changed</div><div><b>${c("rem")}</b>removed</div><div><b>${c("add")}</b>added</div><div><b>${c("chg")}</b>value changed</div>`;
 const lab={add:"Added",rem:"Removed",chg:"Value changed",typ:"Type changed"};
 $("bd-r").innerHTML=out.map(o=>{const why=o.k==="typ"?`${o.ta} → ${o.tb}: code like ${o.ta==="number"?"total.toFixed(2) or a sum":o.ta==="array"?".map()":o.ta==="object"?"field access":"string methods"} breaks.`:o.k==="rem"?"Any screen that reads this field now finds it missing.":"";return `<tr class="${why?"brk":""}"><td>${esc(o.p||"(root)")}</td><td><span class="bd-p ${o.k}">${lab[o.k]}</span>${why?`<span class="bd-why">${esc(why)}</span>`:""}</td><td>${esc(show(o.a))}</td><td>${esc(show(o.b))}</td></tr>`}).join("")||'<tr><td colspan="4">No differences.</td></tr>'}
$("bd-a").value=JSON.stringify(A,null,2);$("bd-b").value=JSON.stringify(Bv,null,2);["bd-a","bd-b"].forEach(i=>$(i).addEventListener("input",run));run()})();