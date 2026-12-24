/* Radiology report structure checker (demo). NOT a medical device. The sample report is invented. */
(function(){const $=id=>document.getElementById(id);const esc=x=>String(x).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[c]);
const S=`CHEST X-RAY PA VIEW (SAMPLE REPORT, MADE UP)

CLINICAL HISTORY: 58-year-old with fever and productive cough for 5 days.

TECHNIQUE: Single PA view of the chest, adequate inspiration.

FINDINGS:
Patchy consolidation is seen in the right lower zone with air bronchograms.
Blunting of the left costophrenic angle, suggesting a small left pleural effusion.
A 6 mm nodular opacity is noted in the left upper zone.
Heart size is normal. No pneumothorax.

IMPRESSION:
1. Left lower zone consolidation, likely infective.
2. Small left pleural effusion.`;
const SEC=[["Clinical history",/^\s*(clinical history|history|indication|clinical details)\s*:?/i],["Technique",/^\s*(technique|views?|protocol)\s*:?/i],["Findings",/^\s*(findings|observations)\s*:?/i],["Impression",/^\s*(impression|conclusion|opinion|summary)\s*:?/i]];
const TERMS=["consolidation","effusion","pneumothorax","nodule","nodular opacity","opacity","mass","atelectasis","collapse","cardiomegaly","fracture","infiltrate","cavity","hilar enlargement"];
const NEG=/\b(no|without|normal|unremarkable|clear|intact|not seen|absent)\b/i;
const side=t=>{const l=/\bleft\b|\blt\b/i.test(t),r=/\bright\b|\brt\b/i.test(t);return l&&r?"both":l?"left":r?"right":bilat(t)};const bilat=t=>/\bbilateral|both\b/i.test(t)?"both":"";
const norm=t=>t==="nodular opacity"?"nodule":t;
function split(txt){const lines=txt.split(/\n/),out={};let cur=null;lines.forEach(l=>{const h=SEC.find(([,re])=>re.test(l));if(h){cur=h[0];out[cur]=(out[cur]||"")+l.replace(h[1],"")+"\n"}else if(cur)out[cur]+=l+"\n"});return out}
const sents=t=>(t||"").replace(/^\s*\d+[.)]\s*/gm,"").split(/(?<=[.!?])\s+|\n+/).map(x=>x.trim()).filter(Boolean);
function term(s){const lo=s.toLowerCase();const t=TERMS.find(w=>lo.includes(w));return t?norm(t):null}
function run(){const txt=$("tr-t").value,sec=split(txt),missing=SEC.map(x=>x[0]).filter(k=>!(sec[k]||"").trim());
 const F=sents(sec.Findings).filter(s=>term(s)&&!(NEG.test(s)&&!/\b(suggest|seen|noted|present)\b/i.test(s))),I=sents(sec.Impression);
 const rows=[];const seenT=new Set();F.forEach(s=>{const t=term(s);if(seenT.has(t))return;seenT.add(t);const imp=I.find(x=>term(x)===t);rows.push({t,fs:side(s)||"not stated",is:imp?(side(imp)||"not stated"):null})});
 const mm=rows.filter(r=>r.is&&r.fs!==r.is&&r.fs!=="not stated"&&r.is!=="not stated"),notEcho=rows.filter(r=>!r.is);
 $("tr-k").innerHTML=`<div class="${missing.length?"bad":""}"><b>${4-missing.length}/4</b><span>sections</span></div><div class="${mm.length?"bad":""}"><b>${mm.length}</b><span>side mismatch</span></div><div class="${notEcho.length?"bad":""}"><b>${notEcho.length}</b><span>not in impression</span></div><div><b>${rows.length}</b><span>findings checked</span></div>`;
 const f=[];mm.forEach(r=>f.push(`<div><b>Side mismatch:</b> ${esc(r.t)} is <b>${r.fs}</b> in the findings but <b>${r.is}</b> in the impression. Check before sign-off.</div>`));
 notEcho.forEach(r=>f.push(`<div class="warn"><b>Not in impression:</b> ${esc(r.t)} (${r.fs}) is described in the findings but the impression does not mention it.</div>`));
 missing.forEach(k=>f.push(`<div class="warn"><b>Missing section:</b> no “${k}” heading found.</div>`));
 if(!f.length)f.push('<div class="ok">Structure looks complete, and every abnormal finding appears in the impression on the same side.</div>');$("tr-f").innerHTML=f.join("");
 $("tr-s").innerHTML=SEC.map(([k])=>`<span class="${missing.includes(k)?"miss":""}">${k}</span>`).join("");
 $("tr-l").innerHTML=rows.map(r=>`<tr class="${mm.includes(r)?"mm":""}"><td>${esc(r.t)}</td><td>${r.fs}</td><td>${r.is??"<i>not mentioned</i>"}</td><td>${mm.includes(r)?"mismatch":r.is?"✓":"–"}</td></tr>`).join("")||'<tr><td colspan="4">No abnormal findings detected.</td></tr>';
 const words=[];Object.entries(sec).forEach(([k,v])=>{const re=/\b(left|right|lt|rt|bilateral)\b/gi;let m;while((m=re.exec(v))){const a=Math.max(0,m.index-18),ctx=v.slice(a,m.index+m[0].length+22).replace(/\s+/g," ");const sd=/^l/i.test(m[1])?"L":/^r/i.test(m[1])?"R":"";words.push(`<span class="${sd}"><b>${esc(m[1])}</b> <small>${esc(k)}: …${esc(ctx.trim())}…</small></span>`)}});
 $("tr-w").innerHTML=words.join("")||"No left or right words found."}
$("tr-t").value=S;$("tr-t").addEventListener("input",run);run()})();