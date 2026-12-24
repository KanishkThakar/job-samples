/* Agent skill-file checker (demo). The finance-close skill is invented; the pick score is a simple word-match model. */
(function(){const $=id=>document.getElementById(id);const esc=x=>String(x).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[c]);
const S=`---
name: weekly-finance-close
description: Helps with finance stuff.
---

## Steps
1. Export last week's ledger entries. tool: \`ledger_export\` check: row count matches the bank feed total
2. Match each transaction to an invoice.
3. Flag unmatched items above ₹10,000. tool: \`sheets_write\`
4. Draft the weekly summary for the CFO. tool: \`email_draft\` check: CFO approves the draft before it is sent

## Tools
- ledger_export
- sheets_write
- email_draft
- slack_post`;
const REQ=`Can you close last week's books?
Reconcile this week's transactions against our invoices
Prepare the weekly finance summary for the CFO
Write a blog post about our new pricing`;
const SUG="Runs the weekly finance close: exports last week's ledger, reconciles transactions against invoices, flags unmatched items and drafts the weekly summary for the CFO. Use when the user asks to close the week or the books, reconcile transactions, or prepare the weekly finance summary.";
const SYN={books:"ledger",book:"ledger",reconcile:"match",reconciles:"match",reconciliation:"match",matching:"match",closing:"close",summary:"summary",report:"summary",weekly:"week",invoice:"invoice",invoices:"invoice",transactions:"transaction",entries:"transaction",finance:"finance",financial:"finance"};
const STOP=new Set("a an the of to for and or our my this that last can you please with into each is are be it its on in at as by from use when user asks run runs".split(" "));
const toks=t=>t.toLowerCase().replace(/[^a-z0-9\s-]/g," ").split(/[\s-]+/).filter(w=>w&&!STOP.has(w)).map(w=>SYN[w]||w.replace(/(es|s)$/,"")).map(w=>SYN[w]||w);
function parse(t){const fm=t.match(/^---\s*\n([\s\S]*?)\n---/);const g=k=>fm&&(fm[1].match(new RegExp("^"+k+":\\s*(.*)$","m"))||[])[1]||"";
 const sec=n=>{const m=t.match(new RegExp("##\\s*"+n+"\\s*\\n([\\s\\S]*?)(\\n##|$)","i"));return m?m[1]:""};
 const steps=sec("Steps").split(/\n/).map(l=>l.trim()).filter(l=>/^\d+[.)]/.test(l)).map(l=>{const tool=(l.match(/tool:\s*`?([\w.-]+)`?/i)||[])[1]||"";const check=(l.match(/check:\s*(.+)$/i)||[])[1]||"";return{raw:l.replace(/^\d+[.)]\s*/,""),text:l.replace(/^\d+[.)]\s*/,"").replace(/tool:.*$/i,"").trim(),tool,check:check.trim()}});
 const tools=sec("Tools").split(/\n/).map(l=>l.replace(/^[-*]\s*/,"").replace(/`/g,"").trim()).filter(Boolean);return{name:g("name"),desc:g("description"),steps,tools}}
function score(req,name,desc){const r=toks(req),d=new Set(toks(name.replace(/-/g," ")+" "+desc));if(!r.length)return 0;const hit=r.filter(w=>d.has(w)).length;return Math.min(100,Math.round(hit/r.length*100*1.25))}
function run(){const P=parse($("kx-t").value),C=[];
 const when=/\b(use when|use this when|when the user|triggers? (on|when)|for requests like|use for)\b/i.test(P.desc),vague=/\b(stuff|things|helps with|various|misc)\b/i.test(P.desc)||P.desc.split(/\s+/).length<8;
 C.push(P.name?[1,`Has a name: ${P.name}`]:[0,"No name in the front matter"]);
 C.push(when?[1,"Description says when to use it"]:[0,`Description doesn't say when to use it${P.desc?`: “${P.desc}”`:""}`]);
 if(vague)C.push([0,"Description is too short or vague for an agent to match requests"]);
 const noTool=P.steps.filter(s=>!s.tool),noCheck=P.steps.filter(s=>!s.check),used=new Set(P.steps.map(s=>s.tool).filter(Boolean));
 const undeclared=[...used].filter(t=>!P.tools.includes(t)),unused=P.tools.filter(t=>!used.has(t));
 C.push(noTool.length?[0,`${noTool.length} step${noTool.length>1?"s name":" names"} no tool, so the agent has to improvise`]:[1,"Every step names a tool"]);
 C.push(noCheck.length?[0,`${noCheck.length} step${noCheck.length>1?"s have":" has"} no success check`]:[1,"Every step has a success check"]);
 if(undeclared.length)C.push([0,`Used but not declared in Tools: ${undeclared.join(", ")}`]);
 C.push(unused.length?[0,`Declared but never used: ${unused.join(", ")} (an unused tool widens what the agent may call)`]:[1,"Every declared tool is used"]);
 const nbad=C.filter(c=>!c[0]).length;
 $("kx-c").innerHTML=C.map(([o,t])=>`<div class="${o?"ok":"bad"}"><b>${o?"✓":"✗"}</b>${esc(t)}</div>`).join("");
 $("kx-s").innerHTML=P.steps.map((s,i)=>`<div class="kx-st"><b>${i+1}.</b> ${esc(s.text)}<br><span class="tg ${s.tool?"":"no"}">${s.tool?"tool: "+esc(s.tool):"no tool"}</span><span class="tg ${s.check?"":"no"}">${s.check?"check: "+esc(s.check):"no success check"}</span></div>`).join("")||'<div class="kx-st">No numbered steps under “## Steps”.</div>';
 const reqs=$("kx-r").value.split(/\n/).map(s=>s.trim()).filter(Boolean);const rows=reqs.map(r=>({r,a:score(r,P.name,P.desc),b:score(r,P.name,SUG)}));
 const avgA=rows.length?Math.round(rows.reduce((x,y)=>x+y.a,0)/rows.length):0;
 $("kx-k").innerHTML=`<div class="${nbad?"bad":"ok"}"><b>${nbad}</b><span>problems</span></div><div><b>${P.steps.length}</b><span>steps</span></div><div class="${avgA<50?"bad":"ok"}"><b>${avgA}%</b><span>avg pick score</span></div>`;
 $("kx-p").innerHTML=`<div class="kx-ph"><span>Request</span><span>Now</span><span>Suggested</span></div>`+rows.map(x=>`<div class="kx-pr"><span>${esc(x.r)}</span><span><div class="kx-bar"><i style="width:${x.a}%"></i></div>${x.a}%</span><span><div class="kx-bar n"><i style="width:${x.b}%"></i></div>${x.b}%</span></div>`).join("");
 $("kx-sug").innerHTML=when&&!vague?"The description already says when to use the skill.":`<b>Suggested description:</b> <code>${esc(SUG)}</code><br><span style="color:#666">With it, matching requests score higher, and the unrelated one (blog post) stays low, so the agent won't pick this skill for it.</span>`}
$("kx-t").value=S;$("kx-r").value=REQ;["kx-t","kx-r"].forEach(i=>$(i).addEventListener("input",run));run()})();