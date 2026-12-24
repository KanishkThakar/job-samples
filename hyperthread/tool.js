/* Agent trace viewer (demo). The sample trace is invented, with one planted loop. */
(function(){const $=id=>document.getElementById(id);const esc=x=>String(x).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[c]);
const S=[
{node:"router",tool:null,input:"How do I reset my 2FA on the Acme app?",output:"route: support_kb",tokens:410},
{node:"retrieve",tool:"kb_search",input:"reset 2FA Acme app",output:"3 docs (scores 0.41, 0.38, 0.35)",tokens:620},
{node:"grade",tool:null,input:"3 docs for: reset 2FA Acme app",output:"not relevant enough, retry retrieve",tokens:1180},
{node:"retrieve",tool:"kb_search",input:"reset 2FA Acme app",output:"3 docs (scores 0.41, 0.38, 0.35)",tokens:620},
{node:"grade",tool:null,input:"3 docs for: reset 2FA Acme app",output:"not relevant enough, retry retrieve",tokens:1180},
{node:"retrieve",tool:"kb_search",input:"reset 2FA Acme app",output:"3 docs (scores 0.41, 0.38, 0.35)",tokens:620},
{node:"web",tool:"web_search",input:"Acme app reset two factor",output:"",tokens:90,error:"HTTP 429 rate limited"},
{node:"rewrite",tool:null,input:"reset 2FA Acme app",output:"query: recover two-factor authentication lost phone",tokens:540},
{node:"answer",tool:null,input:"question + 2 docs on two-factor recovery",output:"Open Settings > Security > Lost device, then verify by email.",tokens:2350}];
const key=s=>s.node+"\u0000"+JSON.stringify(s.input);
function run(){let t;$("tv-err").textContent="";try{t=JSON.parse($("tv-j").value);if(!Array.isArray(t)||!t.length)throw Error("Expected a non-empty JSON list of steps.");t.forEach((s,i)=>{if(!s||typeof s.node!=="string")throw Error(`Step ${i+1} has no "node" string.`)})}catch(e){$("tv-err").textContent="Can't read the trace: "+e.message;return}
 const seen={},loops=new Set(),loopGroups={};t.forEach((s,i)=>{const k=key(s);if(k in seen){loops.add(i);(loopGroups[k]=loopGroups[k]||[seen[k]]).push(i)}else seen[k]=i});
 const errs=t.map((s,i)=>s.error||/^(error|exception)/i.test(String(s.output||""))?i:-1).filter(i=>i>=0);
 const tok=t.map(s=>+s.tokens||0),total=tok.reduce((a,b)=>a+b,0),top=tok.indexOf(Math.max(...tok));
 const wasted=[...loops].reduce((a,i)=>a+tok[i],0);
 $("tv-k").innerHTML=`<div class="tv-k"><b>${t.length}</b><span>steps</span></div><div class="tv-k"><b>${total.toLocaleString("en-IN")}</b><span>tokens</span></div><div class="tv-k ${loops.size?"bad":""}"><b>${loops.size}</b><span>repeat steps</span></div><div class="tv-k ${errs.length?"bad":""}"><b>${errs.length}</b><span>tool errors</span></div>`;
 /* graph: unique nodes in first-seen order */
 const nodes=[...new Set(t.map(s=>s.node))],n=nodes.length,W=560,H=230,pos={};nodes.forEach((d,i)=>{const cols=Math.min(n,4),r=Math.floor(i/cols),c=i%cols,row=r%2?cols-1-c:c;pos[d]={x:60+row*(W-120)/Math.max(1,cols-1),y:62+r*120}});
 const edges={};for(let i=1;i<t.length;i++){const k=t[i-1].node+">"+t[i].node;edges[k]=edges[k]||{a:t[i-1].node,b:t[i].node,c:0,loop:false};edges[k].c++;if(loops.has(i))edges[k].loop=true}
 let g='<defs><marker id="ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0L10,5L0,10z" fill="#777"/></marker><marker id="arl" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0L10,5L0,10z" fill="#e67e22"/></marker></defs>';
 Object.values(edges).forEach(e=>{const A=pos[e.a],Bp=pos[e.b];if(!A||!Bp)return;const col=e.loop?"#e67e22":"#999",mk=e.loop?"arl":"ar";
  if(e.a===e.b){g+=`<path d="M${A.x-10},${A.y-24} C${A.x-40},${A.y-70} ${A.x+40},${A.y-70} ${A.x+10},${A.y-24}" fill="none" stroke="${col}" stroke-width="2" marker-end="url(#${mk})"/>`;return}
  if(edges[e.b+">"+e.a]&&nodes.indexOf(e.b)<nodes.indexOf(e.a)&&A.y===Bp.y){const mx=(A.x+Bp.x)/2,cy=A.y+62;g+=`<path d="M${A.x-14},${A.y+22} Q${mx},${cy} ${Bp.x+14},${Bp.y+24}" fill="none" stroke="${col}" stroke-width="${e.loop?2.5:1.6}" marker-end="url(#${mk})"/>`;if(e.c>1)g+=`<text x="${mx}" y="${A.y+52}" font-size="11" text-anchor="middle" fill="${col}" font-weight="700">×${e.c} back</text>`;return}if(A.y===Bp.y&&Math.abs(A.x-Bp.x)>200&&!(edges[e.b+">"+e.a])){const mx=(A.x+Bp.x)/2,cy=A.y-58;g+=`<path d="M${A.x+10},${A.y-22} Q${mx},${cy} ${Bp.x-10},${Bp.y-24}" fill="none" stroke="${col}" stroke-width="1.6" marker-end="url(#${mk})"/>`;return}const back=false,dx=Bp.x-A.x,dy=Bp.y-A.y,L=Math.hypot(dx,dy)||1,ux=dx/L,uy=dy/L,off=0,nx=-uy*off,ny=ux*off;
  const ex=Math.min(48/Math.max(Math.abs(ux),1e-6),24/Math.max(Math.abs(uy),1e-6)),x1=A.x+ux*ex+nx,y1=A.y+uy*ex+ny,x2=Bp.x-ux*(ex+3)+nx,y2=Bp.y-uy*(ex+3)+ny;g+=`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${col}" stroke-width="${e.loop?2.5:1.6}" marker-end="url(#${mk})"/>`;
  if(e.c>1)g+=`<text x="${(x1+x2)/2+nx*.6}" y="${(y1+y2)/2+ny*.6-4}" font-size="11" text-anchor="middle" fill="${col}" font-weight="700">×${e.c}</text>`});
 nodes.forEach(d=>{const p=pos[d],idx=t.map((s,i)=>s.node===d?i:-1).filter(i=>i>=0),bad=idx.some(i=>errs.includes(i)),lp=idx.some(i=>loops.has(i)),hot=idx.includes(top);
  g+=`<g><rect x="${p.x-46}" y="${p.y-22}" width="92" height="44" rx="8" fill="${bad?"#fdeeee":lp?"#fef5ec":"#fff"}" stroke="${bad?"#c0392b":lp?"#e67e22":hot?"#35c4f4":"#4d71da"}" stroke-width="${hot?3:1.6}"/><text x="${p.x}" y="${p.y-2}" font-size="12" font-weight="700" text-anchor="middle" fill="#2f363d">${esc(d.slice(0,12))}</text><text x="${p.x}" y="${p.y+13}" font-size="10" text-anchor="middle" fill="#777">${idx.length} run${idx.length>1?"s":""}</text></g>`});
 const rows=Math.ceil(n/Math.min(n,4));$("tv-g").setAttribute("viewBox",`0 0 ${W} ${Math.max(140,rows*120+42)}`);$("tv-g").innerHTML=g;
 const f=[];Object.values(loopGroups).forEach(gp=>{const s=t[gp[0]];f.push(`<div class="loop"><b>Loop:</b> <code>${esc(s.node)}</code> ran ${gp.length} times with the same input (steps ${gp.map(i=>i+1).join(", ")}): ${esc(String(s.input).slice(0,60))}. The repeats cost ${gp.slice(1).reduce((a,i)=>a+tok[i],0).toLocaleString("en-IN")} tokens and returned the same output.</div>`)});
 errs.forEach(i=>f.push(`<div class="err"><b>Tool error:</b> step ${i+1}, <code>${esc(t[i].tool||t[i].node)}</code>: ${esc(t[i].error||t[i].output)}</div>`));
 f.push(`<div class="tok"><b>Most tokens:</b> step ${top+1}, <code>${esc(t[top].node)}</code>, ${tok[top].toLocaleString("en-IN")} tokens (${total?Math.round(tok[top]/total*100):0}% of the run).</div>`);
 if(wasted)f.push(`<div><b>Fix first:</b> the repeated steps used ${wasted.toLocaleString("en-IN")} tokens (${Math.round(wasted/total*100)}%). A rewrite of the query after the first failed grade, or a cap on retries, would have skipped them.</div>`);
 $("tv-f").innerHTML=f.join("");
 $("tv-s").innerHTML=t.map((s,i)=>{const c=[loops.has(i)?"loop":"",errs.includes(i)?"err":"",i===top?"tok":""].filter(Boolean);return `<li class="${c.join(" ")}"><b>${esc(s.node)}</b>${s.tool?` <code>${esc(s.tool)}</code>`:""} · ${tok[i]} tok${c.includes("loop")?'<span class="tv-tag loop">repeat</span>':""}${c.includes("err")?'<span class="tv-tag err">error</span>':""}${c.includes("tok")?'<span class="tv-tag tok">most tokens</span>':""}<br><span style="color:#777">in: ${esc(String(s.input).slice(0,70))}</span></li>`}).join("")}
$("tv-j").value=JSON.stringify(S,null,1);$("tv-j").addEventListener("input",run);run()})();