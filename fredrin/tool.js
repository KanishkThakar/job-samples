/* Agent ticket-plan checker (demo). The SSO plan is invented, with a planted cycle and file clash. */
(function(){const $=id=>document.getElementById(id);const esc=x=>String(x).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[c]);
const S=`T1 | Add SAML config model | deps: - | files: db/schema.prisma, src/auth/config.ts | check: migration runs; config row saved
T2 | Parse IdP metadata XML | deps: T1 | files: src/auth/saml.ts | check: parses sample IdP XML in unit test
T3 | SSO login and callback routes | deps: T2, T5 | files: src/auth/routes.ts, src/middleware/session.ts | check: e2e login with mock IdP
T4 | Session middleware: SSO claims | deps: T1 | files: src/middleware/session.ts | check: session carries org and email claims
T5 | Admin toggle "Require SSO" | deps: T3 | files: src/admin/settings.tsx | check: toggle persists per org
T6 | Demo seed: test org with SSO on | deps: T3 | files: scripts/seed-demo.ts | check:`;
function parse(txt){const T=[],bad=[];txt.split(/\n/).forEach((l,i)=>{if(!l.trim())return;const p=l.split("|").map(x=>x.trim());if(p.length<2||!p[0]){bad.push(i+1);return}
 const get=k=>{const f=p.find(x=>x.toLowerCase().startsWith(k+":"));return f?f.slice(k.length+1).trim():""};
 T.push({id:p[0],title:p[1]||"",deps:get("deps").split(/[,\s]+/).filter(x=>x&&x!=="-"&&x.toLowerCase()!=="none"),files:get("files").split(/,/).map(x=>x.trim()).filter(Boolean),check:get("check")})});return{T,bad}}
function run(){const {T,bad}=parse($("fr-t").value),ids=new Set(T.map(t=>t.id)),by=Object.fromEntries(T.map(t=>[t.id,t]));const probs=[];
 const unknown=[];T.forEach(t=>t.deps.forEach(d=>{if(!ids.has(d))unknown.push([t.id,d])}));
 /* Kahn waves */const indeg={},waves=[];T.forEach(t=>indeg[t.id]=t.deps.filter(d=>ids.has(d)).length);let left=new Set(T.map(t=>t.id));
 while(true){const w=[...left].filter(id=>indeg[id]===0);if(!w.length)break;waves.push(w);w.forEach(id=>{left.delete(id);T.forEach(t=>{if(t.deps.includes(id))indeg[t.id]--})})}
 /* find cycles among remaining */const cycles=[];const inCyc=new Set();
 [...left].forEach(start=>{if(inCyc.has(start))return;const path=[],seen=new Set();(function dfs(n){if(path.includes(n)){const c=path.slice(path.indexOf(n));if(!cycles.some(x=>x.length===c.length&&c.every(y=>x.includes(y)))){cycles.push(c);c.forEach(x=>inCyc.add(x))}return true}if(seen.has(n)||!left.has(n))return false;seen.add(n);path.push(n);for(const d of by[n].deps)if(ids.has(d)&&dfs(d))return path.pop(),true;path.pop();return false})(start)});
 const blocked=[...left].filter(x=>!inCyc.has(x));
 /* ancestry for parallel check */const anc={};const A=id=>{if(anc[id])return anc[id];anc[id]=new Set();const st=[...by[id].deps];while(st.length){const d=st.pop();if(!ids.has(d)||anc[id].has(d))continue;anc[id].add(d);st.push(...by[d].deps)}return anc[id]};T.forEach(t=>A(t.id));
 const clashes=[];for(let i=0;i<T.length;i++)for(let j=i+1;j<T.length;j++){const a=T[i],b=T[j];if(anc[a.id].has(b.id)||anc[b.id].has(a.id))continue;const sh=a.files.filter(f=>b.files.includes(f));if(sh.length)clashes.push([a.id,b.id,sh])}
 const nocheck=T.filter(t=>!t.check);
 cycles.forEach(c=>probs.push(["cyc",`<b>Cycle:</b> ${c.concat(c[0]).map(x=>`<code>${esc(x)}</code>`).join(" → ")}. ${c.map(x=>esc(by[x].title)).join(" and ")} each wait for the other, so neither can start. Fix: drop one edge, e.g. make <code>${esc(c[c.length-1])}</code> not depend on <code>${esc(c[0])}</code>, or split the toggle out after login works.`]));
 if(blocked.length)probs.push(["cyc",`<b>Blocked by the cycle:</b> ${blocked.map(x=>`<code>${esc(x)}</code> ${esc(by[x].title)}`).join(", ")} ${blocked.length>1?"depend":"depends"} on a ticket inside it, so ${blocked.length>1?"they":"it"} can't start either.`]);
 clashes.forEach(([a,b,f])=>probs.push(["clash",`<b>File clash:</b> <code>${esc(a)}</code> and <code>${esc(b)}</code> both edit <code>${f.map(esc).join("</code>, <code>")}</code> with no dependency between them, so two workers could change ${f.length>1?"these files":"it"} at once. Fix: make one depend on the other, or merge them into one ticket.`]));
 nocheck.forEach(t=>probs.push(["chk",`<b>No acceptance check:</b> <code>${esc(t.id)}</code> ${esc(t.title)}. A reviewer can't tell when it is done. Add a test or a visible result.`]));
 unknown.forEach(([a,d])=>probs.push(["chk",`<b>Unknown dependency:</b> <code>${esc(a)}</code> depends on <code>${esc(d)}</code>, which isn't in the plan.`]));
 bad.length&&probs.push(["chk",`Couldn't read line${bad.length>1?"s":""} ${bad.join(", ")}.`]);
 if(!probs.length)probs.push(["ok",`<b>Plan is runnable:</b> ${waves.length} wave${waves.length!==1?"s":""}, no cycles, no parallel file clashes, every ticket has a check.`]);
 $("fr-p").innerHTML=probs.map(([c,t])=>`<div class="${c}">${t}</div>`).join("");
 $("fr-k").innerHTML=`<div><b>${T.length}</b><span>tickets</span></div><div><b>${waves.length}</b><span>runnable waves</span></div><div class="${cycles.length?"bad":""}"><b>${inCyc.size+blocked.length}</b><span>can't start</span></div><div class="${clashes.length||nocheck.length?"bad":""}"><b>${clashes.length+nocheck.length}</b><span>clashes + missing checks</span></div>`;
 /* draw */const cols=[...waves];if(left.size)cols.push([...left]);const W=640,colW=Math.max(150,(W-60)/Math.max(1,cols.length)),bw=Math.min(118,colW-22),bh=46,pos={};let H=60;
 cols.forEach((c,ci)=>c.forEach((id,ri)=>{pos[id]={x:40+ci*colW,y:34+ri*(bh+20)};H=Math.max(H,34+(ri+1)*(bh+20))}));
 let g=`<defs><marker id="fa" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0L10,5L0,10z" fill="#16171a"/></marker><marker id="fc" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0L10,5L0,10z" fill="#d0365c"/></marker></defs>`;
 cols.forEach((c,ci)=>{const lab=ci<waves.length?`Wave ${ci+1}${c.length>1?" · parallel":""}`:"Can't start";g+=`<text x="${40+ci*colW}" y="18" style="font-weight:700;fill:${ci<waves.length?"#16171a":"#d0365c"}">${lab}</text>`});
 T.forEach(t=>t.deps.forEach(d=>{if(!pos[d]||!pos[t.id])return;const a=pos[d],b=pos[t.id],cyc=inCyc.has(d)&&inCyc.has(t.id);const x1=a.x+bw,y1=a.y+bh/2,x2=b.x,y2=b.y+bh/2;const back=x2<=x1;
  const same=Math.abs(a.x-b.x)<1,down=b.y>a.y;const path=same?(down?`M${a.x+bw},${a.y+bh*.35} C${a.x+bw+38},${a.y+bh*.35} ${b.x+bw+38},${b.y+bh*.35} ${b.x+bw+2},${b.y+bh*.35}`:`M${a.x},${a.y+bh*.65} C${a.x-34},${a.y+bh*.65} ${b.x-34},${b.y+bh*.65} ${b.x-2},${b.y+bh*.65}`):back?`M${a.x+bw/2},${a.y+bh} C${a.x+bw/2},${a.y+bh+40} ${b.x+bw/2},${b.y+bh+40} ${b.x+bw/2},${b.y+bh}`:`M${x1},${y1} C${x1+30},${y1} ${x2-30},${y2} ${x2-2},${y2}`;
  g+=`<path d="${path}" fill="none" stroke="${cyc?"#d0365c":"#16171a"}" stroke-width="${cyc?2.2:1.3}" ${cyc?'stroke-dasharray="5 3"':""} marker-end="url(#${cyc?"fc":"fa"})"/>`}));
 const clashIds=new Set(clashes.flatMap(c=>[c[0],c[1]]));
 T.forEach(t=>{const p=pos[t.id];if(!p)return;const cyc=inCyc.has(t.id)||blocked.includes(t.id);g+=`<g><rect x="${p.x}" y="${p.y}" width="${bw}" height="${bh}" rx="8" fill="${cyc?"#fde8ee":"#fff"}" stroke="${cyc?"#d0365c":clashIds.has(t.id)?"#e08a00":"#16171a"}" stroke-width="${clashIds.has(t.id)||cyc?2:1}"/><text x="${p.x+8}" y="${p.y+17}" style="font-weight:700">${esc(t.id)}${!t.check?' <tspan fill="#d0365c">· no check</tspan>':""}</text><text x="${p.x+8}" y="${p.y+33}" style="fill:rgba(0,0,0,.6)">${esc(t.title.length>17?t.title.slice(0,16)+"…":t.title)}</text></g>`});
 $("fr-svg").setAttribute("viewBox",`0 0 ${W} ${H+44}`);$("fr-svg").innerHTML=g}
$("fr-t").value=S;$("fr-t").addEventListener("input",run);run()})();