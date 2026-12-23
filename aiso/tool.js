/* AI answer claim comparer (demo). Brand and answers are invented. */
(function(){const $=id=>document.getElementById(id);const esc=x=>String(x).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[c]);
const A="Lumora Bikes is a Dutch e-bike brand founded in 2018 by Ilse Varga. It is headquartered in Utrecht, Netherlands. Its city model starts at €1,899. Popular features include a belt drive, removable battery and built-in GPS tracking.";
const B="Lumora Bikes, founded in 2019, makes electric bikes for commuters. The company is based in Amsterdam. Prices start from €1,899 for the base model. Key features: belt drive, app lock and removable battery.";
const FIELDS=[
 ["Founded",t=>(t.match(/\b(?:founded|established|started|launched)\b[^.]*?\b(19\d\d|20\d\d)\b/i)||[])[1]],
 ["Founder",t=>(t.match(/\bfounded[^.]*?\bby ([A-Z][\w'-]+(?: [A-Z][\w'-]+)?)/)||[])[1]],
 ["Headquarters",t=>(t.match(/\b(?:headquartered|based|located)\s+in\s+([A-Z][\w-]+(?:,\s*[A-Z][\w-]+)?)/)||[])[1]],
 ["Starting price",t=>{const m=t.match(/(?:start(?:s|ing)?\s+(?:at|from)|from|costs?)\s+([€$£₹]\s?[\d,]+(?:\.\d+)?|[\d,]+(?:\.\d+)?\s?(?:EUR|USD|INR))/i);return m&&m[1].replace(/\s/g,"")}],
 ["Brand name",t=>(t.match(/^\s*([A-Z][\w&]*(?: [A-Z][\w&]*){0,3})/)||[])[1]]];
const norm=v=>v==null?null:String(v).toLowerCase().replace(/[,\s]+/g," ").trim();
function feats(t){const m=t.match(/features?(?: include)?[:\s]+([^.]+)/i);if(!m)return[];return m[1].replace(/\bincludes?\b/i,"").split(/,| and /).map(x=>x.trim().toLowerCase().replace(/^(a|an|the)\s+/,"").replace(/^built-in\s+/,"")).filter(Boolean)}
function run(){const a=$("ai-a").value,b=$("ai-b").value;let ok=0,diff=0,miss=0;
 const rows=FIELDS.map(([k,f])=>{const va=f(a),vb=f(b);let st;
  if(va==null&&vb==null)return"";
  if(va==null||vb==null){st="miss";miss++}else if(norm(va)===norm(vb)||norm(va).startsWith(norm(vb))||norm(vb).startsWith(norm(va))){st="ok";ok++}else{st="diff";diff++}
  const lab={ok:"Match",diff:"Differs",miss:"Missing in "+(va==null?"A":"B")}[st];
  return `<tr><td><b>${k}</b></td><td class="${va==null?"no":""}">${va==null?"not stated":esc(va)}</td><td class="${vb==null?"no":""}">${vb==null?"not stated":esc(vb)}</td><td><span class="ai-pill ${st}">${lab}</span></td></tr>`}).join("");
 const fa=feats(a),fb=feats(b),all=[...new Set([...fa,...fb])];
 const chips=all.map(x=>{const w=fa.includes(x)&&fb.includes(x)?"both":fa.includes(x)?"a":"b";if(w==="both")ok++;else miss++;return `<span class="ai-chip ${w}" title="${w==="both"?"In both answers":"Only in engine "+w.toUpperCase()}">${esc(x)}${w==="both"?"":" · only "+w.toUpperCase()}</span>`}).join("");
 $("ai-rows").innerHTML=rows||'<tr><td colspan="4" class="no">No claims found. Try sentences like “founded in 2018”, “based in Utrecht”, “starts at €1,899”.</td></tr>';
 $("ai-feat").innerHTML=all.length?`<h6>Features mentioned</h6>${chips}`:"";
 $("ai-brand").textContent=FIELDS[4][1](a)||FIELDS[4][1](b)||"unknown";
 $("ai-kpis").innerHTML=`<div class="ai-k ok"><b>${ok}</b><span>match</span></div><div class="ai-k diff"><b>${diff}</b><span>differ</span></div><div class="ai-k miss"><b>${miss}</b><span>one side only</span></div>`}
$("ai-a").value=A;$("ai-b").value=B;["ai-a","ai-b"].forEach(i=>$(i).addEventListener("input",run));run()})();