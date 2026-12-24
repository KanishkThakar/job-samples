/* RAG answer grounding checker (demo). Company, passages and answer are invented. */
(function(){const $=id=>document.getElementById(id);const esc=x=>String(x).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[c]);
const Q="How much annual leave do Northwind Labs employees get, and can unused leave be carried over?";
const P=["Northwind Labs gives every full-time employee 24 days of paid annual leave per calendar year.","Up to 10 unused leave days can be carried over into the next year, and carried days must be used by 31 March.","Part-time employees receive annual leave in proportion to their contracted hours.","Leave requests of more than 5 consecutive days need approval from a manager two weeks in advance."];
const A="Full-time employees at Northwind Labs get 24 days of paid annual leave per year. Up to 10 unused days can be carried over to the next year. Carried-over days never expire. Part-time staff get leave in proportion to their contracted hours.";
const STOP=new Set("a an the of to in on for and or is are be can do does at by with per into from that this it its as their they get gets got receive receives every each up must".split(" "));
const toks=t=>t.toLowerCase().replace(/[^a-z0-9\s-]/g," ").split(/[\s-]+/).filter(w=>w&&!STOP.has(w)).map(w=>w.replace(/(ies)$/,"y").replace(/(?<=\w\w)s$/,""));
const nums=t=>(t.match(/\d+(?:\.\d+)?/g)||[]);
const NEG=/\b(never|not|no|none|cannot|can't|won't)\b/i;
function check(){const ps=$("gd-p").value.split(/\n+/).map(x=>x.trim()).filter(Boolean).slice(0,5);
 const claims=$("gd-a").value.split(/(?<=[.!?])\s+/).map(x=>x.trim()).filter(x=>toks(x).length);
 const used=new Set();let good=0;
 const rows=claims.map(c=>{const ct=toks(c),cn=nums(c);let best=-1,bs=0;
  ps.forEach((p,i)=>{const pt=new Set(toks(p));const sc=ct.filter(w=>pt.has(w)).length/ct.length;if(sc>bs){bs=sc;best=i}});
  let ok=bs>=0.6,why="";const p=ps[best]||"";
  const miss=cn.filter(n=>!nums(p).includes(n));
  if(ok&&miss.length){ok=false;why=`Number ${miss.join(", ")} is not in passage ${best+1}.`}
  else if(ok&&NEG.test(c)&&!NEG.test(p)){ok=false;why=`Says “${c.match(NEG)[0]}”, but passage ${best+1} has no such statement.`}
  else if(!ok)why=best<0?"No passage shares its key words.":`Closest is passage ${best+1}, but only ${Math.round(bs*100)}% of its key words appear there.`;
  else why=`${Math.round(bs*100)}% of its key words appear in passage ${best+1}${cn.length?", and the numbers match":""}.`;
  if(ok){good++;used.add(best)}
  return `<li class="${ok?"":"bad"}"><span class="gd-tag">${ok?"Supported · P"+(best+1):"Unsupported"}</span>${esc(c)}<span class="gd-why">${esc(why)}</span></li>`});
 const pct=claims.length?Math.round(good/claims.length*100):0;
 $("gd-claims").innerHTML=rows.join("")||'<li class="bad">No claims found in the answer.</li>';
 $("gd-ring").style.background=`conic-gradient(${pct>=80?"#00afea":"#dd4a00"} ${pct*3.6}deg,#e0e0e0 0) border-box`;$("gd-ring").innerHTML=`<div style="background:#fff;width:72px;height:72px;border-radius:50%;display:grid;place-content:center"><b>${pct}%</b><span>grounded</span></div>`;
 $("gd-sum").innerHTML=`<b>${good} of ${claims.length}</b> claims are supported by the ${ps.length} passages.${claims.length-good?` <b style="color:#dd4a00">${claims.length-good} unsupported</b>: check before showing this answer.`:" Safe to show."}${ps.length<3||ps.length>5?"<br><small>Tip: the checker expects 3 to 5 passages.</small>":""}`;
 $("gd-ps").innerHTML=ps.map((p,i)=>`<div class="${used.has(i)?"":"unused"}"><b>P${i+1}</b> ${esc(p)}${used.has(i)?"":" <i>(not cited)</i>"}</div>`).join("")}
$("gd-q").value=Q;$("gd-p").value=P.join("\n");$("gd-a").value=A;["gd-q","gd-p","gd-a"].forEach(i=>$(i).addEventListener("input",check));check()})();