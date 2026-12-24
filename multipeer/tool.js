/* Agent-session timeline merger (demo). The three sessions are invented, with one planted file clash. */
(function(){const $=id=>document.getElementById(id);const esc=x=>String(x).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[c]);
const S=`10:00:05 | alpha | start | refactor auth module
10:00:40 | beta  | start | add tests for sessions
10:01:10 | gamma | start | update API docs
10:01:30 | alpha | read  | src/auth/session.ts
10:02:15 | gamma | read  | docs/api/auth.md
10:03:02 | beta  | read  | src/auth/session.ts
10:04:20 | gamma | edit  | docs/api/auth.md
10:05:48 | alpha | edit  | src/auth/session.ts
10:06:30 | beta  | edit  | tests/session.test.ts
10:07:55 | beta  | edit  | src/auth/session.ts
10:08:40 | alpha | run   | npm test
10:09:10 | gamma | wait-human | Which auth flow should the docs show first, password or SSO?
10:10:02 | alpha | edit  | src/auth/tokens.ts
10:11:30 | beta  | run   | npm test -- session
10:12:05 | alpha | run   | npm test
10:15:40 | alpha | edit  | src/auth/index.ts
10:19:50 | alpha | done  | opened pull request`;
const COL=["#e8a87c","#8fb8de","#b5d99c","#d6a2e8"];
const toS=t=>{const p=t.split(":").map(Number);return p[0]*3600+p[1]*60+(p[2]||0)},fmt=s=>`${String(Math.floor(s/3600)).padStart(2,"0")}:${String(Math.floor(s%3600/60)).padStart(2,"0")}:${String(s%60).padStart(2,"0")}`,mins=s=>`${Math.floor(s/60)} min${s%60?` ${s%60} s`:""}`;
function run(){const W=(+$("mp-w").value||5)*60,IDLE=(+$("mp-i").value||4)*60;
 const E=$("mp-t").value.split(/\n/).map(l=>l.split("|").map(x=>x.trim())).filter(p=>p.length>=3&&/^\d{1,2}:\d{2}/.test(p[0])).map(p=>({t:toS(p[0]),ts:p[0],s:p[1],a:p[2].toLowerCase(),f:p.slice(3).join(" | ")})).sort((a,b)=>a.t-b.t);
 if(!E.length){$("mp-s").innerHTML="";$("mp-f").innerHTML='<div class="w">No lines in “time | session | action | file” form.</div>';$("mp-svg").innerHTML="";$("mp-rows").innerHTML="";return}
 const sess=[...new Set(E.map(e=>e.s))],col=Object.fromEntries(sess.map((s,i)=>[s,COL[i%COL.length]])),t0=E[0].t,now=E[E.length-1].t;
 /* clashes */const clashes=[];const edits=E.filter(e=>e.a==="edit");edits.forEach((a,i)=>edits.slice(i+1).forEach(b=>{if(a.s!==b.s&&a.f===b.f&&b.t-a.t<=W)clashes.push({a,b})}));const cl=new Set(clashes.flatMap(c=>[c.a,c.b]));
 /* state */const st=sess.map(s=>{const ev=E.filter(e=>e.s===s),last=ev[ev.length-1];let state,why;
  if(last.a==="done"){state="done";why=`finished at ${last.ts}: ${last.f}`}else if(last.a==="wait-human"){state="wait";why=`since ${last.ts} (${mins(now-last.t)}): “${last.f}”`}else if(now-last.t>=IDLE){state="idle";why=`no action for ${mins(now-last.t)}, last: ${last.a} ${last.f}`}else{state="work";why=`last: ${last.a} ${last.f} at ${last.ts}`}
  let gap=0;for(let i=1;i<ev.length;i++)if(ev[i].t-ev[i-1].t>=IDLE&&ev[i-1].a!=="wait-human")gap+=ev[i].t-ev[i-1].t;return{s,state,why,n:ev.length,edits:ev.filter(e=>e.a==="edit").length,gap}});
 const lab={work:"working",idle:"idle",wait:"waiting for a human",done:"done"};
 $("mp-now").textContent=`(as of ${fmt(now)}, the last log line)`;
 $("mp-s").innerHTML=st.map(x=>`<div class="mp-sc"><i style="background:${col[x.s]}"></i><div><b>${esc(x.s)}</b> · ${x.n} actions, ${x.edits} edit${x.edits!==1?"s":""}<small>${esc(x.why)}</small></div><span class="mp-pill ${x.state}">${lab[x.state]}</span></div>`).join("");
 const F=[];clashes.forEach(c=>F.push(["",`<b>File clash:</b> <code>${esc(c.a.s)}</code> edited <code>${esc(c.a.f)}</code> at ${c.a.ts} and <code>${esc(c.b.s)}</code> edited it at ${c.b.ts}, ${mins(c.b.t-c.a.t)} apart. ${esc(c.b.s)} may have overwritten or built on stale code; pause one session and rebase.`]));
 st.filter(x=>x.state==="wait").forEach(x=>F.push(["w",`<b>${esc(x.s)} is blocked on you</b> ${esc(x.why)}`]));st.filter(x=>x.state==="idle").forEach(x=>F.push(["w",`<b>${esc(x.s)} is idle:</b> ${esc(x.why)}.`]));
 if(!F.length)F.push(["ok","No clashes in the window, and no session is idle or waiting."]);$("mp-f").innerHTML=F.map(([c,t])=>`<div class="${c}">${t}</div>`).join("");
 /* timeline */const VW=900,L=80,R=20,lane=52,H=30+sess.length*lane+26,span=Math.max(60,now-t0),X=t=>L+(t-t0)/span*(VW-L-R);let g="";
 for(let m=Math.ceil(t0/60)*60;m<=now;m+=60){const x=X(m);const major=(m/60)%5===0;g+=`<line x1="${x}" x2="${x}" y1="20" y2="${H-22}" stroke="${major?"#2c2826":"#1f1c1a"}"/>${major?`<text x="${x}" y="${H-8}" text-anchor="middle">${fmt(m).slice(0,5)}</text>`:""}`}
 sess.forEach((s,i)=>{const y=30+i*lane+lane/2;g+=`<text x="8" y="${y+4}" style="fill:${col[s]};font-weight:700">${esc(s)}</text><line x1="${L}" x2="${VW-R}" y1="${y}" y2="${y}" stroke="#2c2826"/>`;
  const ev=E.filter(e=>e.s===s);ev.forEach((e,j)=>{if(e.a==="wait-human"){const end=j<ev.length-1?ev[j+1].t:now;g+=`<rect x="${X(e.t)}" y="${y-5}" width="${Math.max(3,X(end)-X(e.t))}" height="10" rx="3" fill="#ffb547" opacity=".85"><title>${esc(e.ts)} waiting: ${esc(e.f)}</title></rect>`}
   const prev=ev[j-1];if(prev&&e.t-prev.t>=IDLE&&prev.a!=="wait-human")g+=`<line x1="${X(prev.t)}" x2="${X(e.t)}" y1="${y}" y2="${y}" stroke="#6b6b70" stroke-dasharray="2 4" stroke-width="2"/><text x="${(X(prev.t)+X(e.t))/2}" y="${y-9}" text-anchor="middle">idle ${mins(e.t-prev.t)}</text>`});
  const lst=ev[ev.length-1];if(lst.a!=="done"&&lst.a!=="wait-human"&&now-lst.t>=IDLE)g+=`<line x1="${X(lst.t)}" x2="${X(now)}" y1="${y}" y2="${y}" stroke="#d6c9b8" stroke-dasharray="2 4" stroke-width="2.5"/><text x="${(X(lst.t)+X(now))/2}" y="${y-9}" text-anchor="middle" style="fill:#d6c9b8;font-weight:700">idle ${mins(now-lst.t)} · now</text>`;
  ev.forEach(e=>{const x=X(e.t);if(e.a==="wait-human")return;const filled=e.a==="edit"||e.a==="done";g+=`<circle cx="${x}" cy="${y}" r="${e.a==="start"||e.a==="done"?6:5}" fill="${filled?col[s]:"#171413"}" stroke="${cl.has(e)?"#ff6b5e":col[s]}" stroke-width="${cl.has(e)?3:2}"><title>${esc(e.ts)} ${esc(e.a)} ${esc(e.f)}</title></circle>`})});
 clashes.forEach(c=>{const ya=30+sess.indexOf(c.a.s)*lane+lane/2,yb=30+sess.indexOf(c.b.s)*lane+lane/2;g+=`<path d="M${X(c.a.t)},${ya} L${X(c.b.t)},${yb}" stroke="#ff6b5e" stroke-width="2" stroke-dasharray="4 3"/><text x="${(X(c.a.t)+X(c.b.t))/2+6}" y="${(ya+yb)/2}" style="fill:#ff8a80;font-weight:700">${esc(c.a.f.split("/").pop())}</text>`});
 $("mp-svg").setAttribute("viewBox",`0 0 ${VW} ${H}`);$("mp-svg").innerHTML=g;
 $("mp-rows").innerHTML=E.map(e=>`<tr class="${cl.has(e)?"clash":e.a==="wait-human"?"wait":""}"><td>${e.ts}</td><td class="s" style="color:${col[e.s]}">${esc(e.s)}</td><td>${esc(e.a)}</td><td>${esc(e.f)}</td></tr>`).join("")}
$("mp-t").value=S;["mp-t","mp-w","mp-i"].forEach(i=>$(i).addEventListener("input",run));run()})();