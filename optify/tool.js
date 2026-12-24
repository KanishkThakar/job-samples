/* Dryer run monitor (demo). Every value is simulated; not Optify or OptiFeed data. */
(function(){const $=id=>document.getElementById(id);const esc=x=>String(x).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[c]);
const N=288,STEP=5;function rng(s){let x=s;return()=>((x=(x*16807)%2147483647)/2147483647)}const r=rng(2026);
/* feed moisture at the inlet: two wet batches arrive */
const feed=[...Array(N).keys()].map(i=>19+1.2*Math.sin(i/40)+(i>=70&&i<=95?3.2:0)+(i>=200&&i<=214?2.6:0)+r()*.4);
let T=[],M=[],S=[];{let t=76,m=13.5;for(let i=0;i<N;i++){const err=m-13.5;const lag=i>=72&&i<=84||i>=202&&i<=206;t+=lag?0:0.9*err;t=Math.max(68,Math.min(92,t));m=13.5+(feed[i]-19.5)*0.33-(t-76)*0.2+(r()-.5)*.12;if(i>=96&&i<=104)m-=(104-i)*0.07;if(i>=150&&i<=160)m-=0.75;T.push(+t.toFixed(1));M.push(+m.toFixed(2));S.push(+(310+(t-60)*14+r()*12).toFixed(0))}}
const hh=i=>{const m=i*STEP;return String(6+Math.floor(m/60)>23?Math.floor(m/60)+6-24:Math.floor(m/60)+6).padStart(2,"0")+":"+String(m%60).padStart(2,"0")};
function spans(f){const o=[];f.forEach((b,i)=>{if(!b)return;const l=o[o.length-1];if(l&&l[1]===i-1)l[1]=i;else o.push([i,i])});return o}
function draw(){const lo=+$("op-lo").value||13,hi=Math.max(lo+.1,+$("op-hi").value||14),fx=+$("op-fx").value||78;
 const out=M.map(m=>m<lo||m>hi),sp=spans(out),minOut=out.filter(Boolean).length*STEP;
 const steam=S.reduce((a,b)=>a+b,0)*STEP/60,base=S.map((s,i)=>310+(fx-60)*14+(feed[i]>21?(feed[i]-21)*40:0)).reduce((a,b)=>a+b,0)*STEP/60,save=base-steam;
 const W=640,l=44,rr=10,X=i=>l+i*(W-l-rr)/(N-1);let g="";
 const panel=(y0,h,data,mn,mx,col,lab,band)=>{const Y=v=>y0+h*(1-(v-mn)/(mx-mn));let s=`<text x="${l}" y="${y0-4}" style="font-weight:700;fill:#072136">${lab}</text>`;
  if(band){s+=`<rect x="${l}" y="${Y(band[1])}" width="${W-l-rr}" height="${Y(band[0])-Y(band[1])}" fill="rgba(33,175,141,.15)"/>`;sp.forEach(([a,z])=>{s+=`<rect x="${X(a)}" y="${y0}" width="${Math.max(2,X(z)-X(a))}" height="${h}" fill="rgba(240,138,36,.18)"/>`})}
  [mn,(mn+mx)/2,mx].forEach(v=>{s+=`<line x1="${l}" x2="${W-rr}" y1="${Y(v)}" y2="${Y(v)}" stroke="#eee"/><text x="${l-5}" y="${Y(v)+4}" text-anchor="end">${+v.toFixed(1)}</text>`});
  s+=`<polyline points="${data.map((v,i)=>X(i)+","+Y(Math.max(mn,Math.min(mx,v)))).join(" ")}" fill="none" stroke="${col}" stroke-width="1.8"/>`;return s};
 g+=panel(20,95,T,65,95,"#0c3c60","Inlet air temperature (°C)");g+=panel(150,110,M,11.5,16,"#072136","Outlet moisture (%) · green = target band, orange = out of band",[lo,hi]);g+=panel(295,85,S,500,800,"#21af8d","Steam use (kg/h)");
 for(let i=0;i<N;i+=48)g+=`<text x="${X(i)}" y="412" text-anchor="middle">${hh(i)}</text>`;$("op-c").innerHTML=g;
 const rows=[["Steam used",`${Math.round(steam).toLocaleString("en-IN")} kg`],["Minutes out of band",`${minOut} min (${(minOut/1440*100).toFixed(1)}%)`,minOut>60],["Average outlet moisture",`${(M.reduce((a,b)=>a+b,0)/N).toFixed(2)} %`],["Fixed setpoint (est.)",`${Math.round(base).toLocaleString("en-IN")} kg at ${fx} °C`],["Estimated saving",`${Math.round(save).toLocaleString("en-IN")} kg steam (${(save/base*100).toFixed(1)}%)`,0,1]];
 $("op-rep").innerHTML=rows.map(([k,v,b,s])=>`<div class="op-r ${b?"bad":""} ${s?"sv":""}"><span>${k}</span><b>${v}</b></div>`).join("")+`<div class="op-small">Run 06:00 to 06:00, logged every 5 minutes. The fixed-setpoint figure is a simple estimate from the same run; every number on this page is made up.</div>`;
 $("op-al").innerHTML=sp.map(([a,z])=>{const seg=M.slice(a,z+1),hiS=seg.some(m=>m>hi),pk=hiS?Math.max(...seg):Math.min(...seg);return `<div><b>${hiS?"Too wet":"Over-dried"}</b> ${hh(a)}–${hh(z+1)} (${(z-a+1)*STEP} min) · ${hiS?"peak":"low"} ${pk.toFixed(2)}% vs band ${lo}–${hi}%${hiS?(feed.slice(Math.max(0,a-6),z+1).some(f=>f>20.8)?" · wet feed batch arrived; controller raised inlet temperature":" · short drift, back in band without action"):" · grain loses weight and quality when over-dried"}</div>`}).join("")||'<div class="ok">Moisture stayed inside the band all day.</div>'}
["op-lo","op-hi","op-fx"].forEach(i=>$(i).addEventListener("input",draw));draw()})();