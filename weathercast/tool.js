/* 48-hour forecast dashboard with roles (demo). Sites, users and forecasts are invented. */
(function(){const $=id=>document.getElementById(id);const esc=x=>String(x).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[c]);
const SITES=[{id:"s1",name:"Sunfield Solar (sample)",place:"Ahmednagar, Maharashtra",kind:"Solar, 12 MW",region:"West",windy:1.25},{id:"s2",name:"Green Vine Farm (sample)",place:"Nashik, Maharashtra",kind:"Grapes, 40 acres",region:"West",windy:.8,rainy:1},{id:"s3",name:"Deccan Ridge Solar (sample)",place:"Satara, Maharashtra",kind:"Solar trackers, 8 MW",region:"South",windy:1.05}];
const USERS={admin:{name:"Asha (Admin)",sites:["s1","s2","s3"],rules:"edit"},sub:{name:"Rohan (Sub-Admin, West region)",sites:["s1","s2"],rules:"toggle"},user:{name:"Imran (User, Sunfield Solar)",sites:["s1"],rules:"read"}};
let rules=[{id:1,site:"s1",metric:"wind",op:">",val:40,on:true,label:"Stow trackers"},{id:2,site:"s2",metric:"rain",op:">",val:2,on:true,label:"Delay spraying"},{id:3,site:"s3",metric:"temp",op:">",val:36,on:true,label:"Panel heat watch"}];
let role="user",site="s1",metric="wind",nid=4;
const UNIT={wind:"km/h",temp:"°C",rain:"mm/h",ghi:"W/m²"},NAME={wind:"Wind",temp:"Temperature",rain:"Rain",ghi:"Solar irradiance"};
function rng(seed){let x=seed;return()=>((x=(x*16807)%2147483647)/2147483647)}
const DATA={};SITES.forEach((s,k)=>{const r=rng(11+k*97),h=[...Array(48).keys()];DATA[s.id]={
 wind:h.map(i=>Math.max(3,Math.round((14+10*Math.sin((i-4)/7.6)+(i>=24&&i<=31?26*Math.sin((i-24)/7*Math.PI):0))*s.windy+r()*5))),
 temp:h.map(i=>Math.round((27+7*Math.sin(((i%24)-9)/24*2*Math.PI)+(k===2?3:0)+r()*1.5)*10)/10),
 rain:h.map(i=>{const v=(s.rainy&&i>=15&&i<=21?Math.max(0,3.2*Math.sin((i-15)/6*Math.PI)):0)+(r()<.06?r()*.8:0);return Math.round(v*10)/10}),
 ghi:h.map(i=>{const t=i%24;return t<6||t>18?0:Math.round(Math.max(0,950*Math.sin((t-6)/12*Math.PI)*(1-(i>=15&&i<=21&&s.rainy?.6:0))*(.9+r()*.1)))})}});
const hourLabel=i=>{const d=i<24?"Today":"Tomorrow",h=i%24;return `${d} ${String(h).padStart(2,"0")}:00`};
const fires=(rl)=>{const d=DATA[rl.site][rl.metric];return d.map((v,i)=>rl.op===">"?v>rl.val:v<rl.val).map((f,i)=>f?i:-1).filter(i=>i>=0)};
function spans(idx){const out=[];idx.forEach(i=>{const l=out[out.length-1];if(l&&l[1]===i-1)l[1]=i;else out.push([i,i])});return out}
function draw(){const U=USERS[role];if(!U.sites.includes(site))site=U.sites[0];
 document.querySelectorAll("[data-r]").forEach(b=>b.classList.toggle("on",b.dataset.r===role));$("wd-who").textContent="Signed in as "+U.name+" (sample user)";
 $("wd-sites").innerHTML=SITES.filter(s=>U.sites.includes(s.id)).map(s=>`<button class="wd-s ${s.id===site?"on":""}" data-s="${s.id}">${esc(s.name)}<small>${esc(s.place)} · ${esc(s.kind)}</small></button>`).join("")+(role!=="admin"?`<div class="wd-lock">${role==="user"?"Users see only their own site.":"Sub-Admins see sites in their region (West)."} ${SITES.length-U.sites.length} other site${SITES.length-U.sites.length>1?"s are":" is"} hidden.</div>`:"");
 const vis=rules.filter(r=>U.sites.includes(r.site));
 $("wd-rules").innerHTML=vis.map(r=>{const s=SITES.find(x=>x.id===r.site),n=fires(r).length,ed=U.rules==="edit";
  return `<div class="wd-ru ${r.on?"":"off"}"><b>${esc(r.label)}</b> <span class="ro">· ${esc(s.name.replace(" (sample)",""))}</span>${ed?`<div class="row"><select data-k="metric" data-id="${r.id}">${Object.keys(NAME).map(m=>`<option value="${m}"${m===r.metric?" selected":""}>${NAME[m]}</option>`).join("")}</select><select data-k="op" data-id="${r.id}"><option${r.op===">"?" selected":""}>&gt;</option><option${r.op==="<"?" selected":""}>&lt;</option></select><input type="number" data-k="val" data-id="${r.id}" value="${r.val}"><span class="ro">${UNIT[r.metric]}</span></div>`:`<div class="row ro">${NAME[r.metric]} ${r.op} ${r.val} ${UNIT[r.metric]}</div>`}<div class="row">${U.rules!=="read"?`<label class="ro"><input type="checkbox" data-k="on" data-id="${r.id}"${r.on?" checked":""}> on</label>`:`<span class="ro">${r.on?"on":"off"} · read only</span>`}${r.on?`<span class="fire">${n?`fires ${n} h`:"no hours"}</span>`:""}${ed?` <button data-del="${r.id}" style="padding:1px 7px;font-size:11px">Delete</button>`:""}</div></div>`}).join("")||'<div class="ro">No rules for your sites.</div>';
 $("wd-new").innerHTML=U.rules==="edit"?`<button id="wd-add" style="width:100%">+ New rule for this site</button>`:`<div class="wd-lock">${U.rules==="toggle"?"Sub-Admins can switch rules on or off, but not create or edit them.":"Users can read rules and see alerts, but not change them."}</div>`;
 $("wd-rules").querySelectorAll("[data-k]").forEach(e=>e.addEventListener(e.type==="number"?"input":"change",()=>{const r=rules.find(x=>x.id===+e.dataset.id);const k=e.dataset.k;r[k]=k==="on"?e.checked:k==="val"?+e.value:e.value;chart();if(k!=="val")draw();else{const f=e.closest(".wd-ru").querySelector(".fire");if(f){const n=fires(r).length;f.textContent=n?`fires ${n} h`:"no hours"}}}));
 $("wd-rules").querySelectorAll("[data-del]").forEach(b=>b.onclick=()=>{rules=rules.filter(r=>r.id!==+b.dataset.del);draw()});
 const add=$("wd-add");if(add)add.onclick=()=>{rules.push({id:nid++,site,metric,op:">",val:metric==="wind"?30:metric==="temp"?34:metric==="rain"?1:800,on:true,label:"New rule"});draw()};
 $("wd-sites").querySelectorAll("[data-s]").forEach(b=>b.onclick=()=>{site=b.dataset.s;draw()});
 const S=SITES.find(x=>x.id===site);$("wd-site").textContent=S.name;$("wd-sub").textContent=`${S.place} · ${S.kind} · next 48 hours, hourly (made-up forecast)`;chart()}
function chart(){const U=USERS[role],d=DATA[site][metric],W=640,H=260,l=44,r=10,t=14,b=34,mx=Math.max(...d,1)*1.15,X=i=>l+i*(W-l-r)/47,Y=v=>t+(H-t-b)*(1-v/mx),bw=(W-l-r)/47;
 const act=rules.filter(x=>x.on&&x.site===site&&U.sites.includes(x.site));let g="";
 act.forEach(rl=>spans(fires(rl)).forEach(([a,z])=>{g+=`<rect x="${X(a)-bw/2}" y="${t}" width="${(z-a+1)*bw}" height="${H-t-b}" fill="${rl.metric===metric?"rgba(224,122,58,.22)":"rgba(224,122,58,.08)"}"/>`}));
 for(let k=0;k<=4;k++){const v=mx*k/4;g+=`<line x1="${l}" x2="${W-r}" y1="${Y(v)}" y2="${Y(v)}" stroke="#d5ecee"/><text x="${l-6}" y="${Y(v)+4}" text-anchor="end">${Math.round(v)}</text>`}
 g+=`<line x1="${X(24)}" x2="${X(24)}" y1="${t}" y2="${H-b}" stroke="#2d7580" stroke-dasharray="3 3"/><text x="${X(24)+4}" y="${t+10}">Tomorrow</text>`;
 for(let i=0;i<48;i+=6)g+=`<text x="${X(i)}" y="${H-16}" text-anchor="middle">${String(i%24).padStart(2,"0")}h</text>`;
 if(metric==="rain"||metric==="ghi")d.forEach((v,i)=>{g+=`<rect x="${X(i)-bw*.35}" y="${Y(v)}" width="${bw*.7}" height="${H-b-Y(v)}" fill="#2d7580" rx="1"/>`});
 else g+=`<polyline points="${d.map((v,i)=>X(i)+","+Y(v)).join(" ")}" fill="none" stroke="#003b49" stroke-width="2.5"/>`;
 act.filter(x=>x.metric===metric).forEach(rl=>{g+=`<line x1="${l}" x2="${W-r}" y1="${Y(rl.val)}" y2="${Y(rl.val)}" stroke="#e07a3a" stroke-width="1.5" stroke-dasharray="6 4"/><text x="${W-r-4}" y="${Y(rl.val)-5}" text-anchor="end" style="fill:#b5541b;font-weight:700">${esc(rl.label)}: ${rl.op} ${rl.val} ${UNIT[metric]}</text>`});
 g+=`<text x="${l}" y="${H-2}">${NAME[metric]} (${UNIT[metric]}) · shaded hours = an alert rule fires</text>`;$("wd-c").innerHTML=g;
 const al=act.map(rl=>{const sp=spans(fires(rl));if(!sp.length)return"";const pk=Math.max(...fires(rl).map(i=>DATA[site][rl.metric][i]));return `<div><b>${esc(rl.label)}</b>: ${NAME[rl.metric].toLowerCase()} ${rl.op} ${rl.val} ${UNIT[rl.metric]} for ${fires(rl).length} h, ${sp.map(([a,z])=>`${hourLabel(a)}–${String((z%24)+1).padStart(2,"0")}:00`).join(", ")} (peak ${pk} ${UNIT[rl.metric]}).${role==="user"?" You will be notified.":""}</div>`}).join("");
 $("wd-alerts").innerHTML=al||'<div class="ok">No active rule fires at this site in the next 48 hours.</div>'}
document.querySelectorAll("[data-r]").forEach(b=>b.onclick=()=>{role=b.dataset.r;draw()});$("wd-metric").onchange=e=>{metric=e.target.value;chart()};draw()})();