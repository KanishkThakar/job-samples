/* Property investment calculator (demo). The Noida flat and all numbers are illustrative assumptions. */
(function(){const $=id=>document.getElementById(id);const esc=x=>String(x).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[c]);
const D={p:8500000,d:20,r:8.5,n:20,rent:25000,m:3000,a:6};
const inr=v=>{const s=v<0?"−":"",x=Math.abs(v);return s+"₹"+(x>=1e7?(x/1e7).toFixed(2)+" Cr":x>=1e5?(x/1e5).toFixed(2)+" L":Math.round(x).toLocaleString("en-IN"))};
const full=v=>(v<0?"−":"")+"₹"+Math.round(Math.abs(v)).toLocaleString("en-IN");
function calc(){const g=k=>Math.max(0,+$("ix-"+k).value||0),P=g("p"),dp=Math.min(100,g("d")),R=g("r")/1200,N=Math.max(1,Math.round(g("n")))*12,rent=g("rent"),m=g("m"),A=g("a")/100;
 const L=P*(1-dp/100),emi=L<=0?0:R===0?L/N:L*R*(1+R)**N/((1+R)**N-1),cf=rent-m-emi,gy=P?rent*12/P*100:0,ny=P?(rent-m)*12/P*100:0;
 const yrs=[...Array(11).keys()],val=yrs.map(y=>P*(1+A)**y),bal=yrs.map(y=>{const k=Math.min(N,y*12);return L<=0?0:R===0?Math.max(0,L-emi*k):L*(1+R)**k-emi*((1+R)**k-1)/R}).map(b=>Math.max(0,b));
 $("ix-k").innerHTML=`<div><b>${full(emi)}</b><span>EMI / month</span></div><div class="${cf<0?"neg":"pos"}"><b>${full(cf)}</b><span>Cash flow / month</span></div><div><b>${gy.toFixed(2)}%</b><span>Gross rental yield</span></div><div><b>${inr(val[10]-bal[10])}</b><span>Equity in year 10</span></div>`;
 const W=560,H=240,l=58,r=12,t=26,b=26,mx=Math.max(...val,...bal,1),X=i=>l+i*(W-l-r)/10,Y=v=>t+(H-t-b)*(1-v/mx);
 let s="";for(let k=0;k<=4;k++){const v=mx*k/4;s+=`<line x1="${l}" x2="${W-r}" y1="${Y(v)}" y2="${Y(v)}" stroke="#eef1f3"/><text x="${l-6}" y="${Y(v)+4}" text-anchor="end">${inr(v)}</text>`}
 yrs.forEach(i=>{if(i%2===0)s+=`<text x="${X(i)}" y="${H-8}" text-anchor="middle">Yr ${i}</text>`});
 const pv=val.map((v,i)=>`${X(i)},${Y(v)}`).join(" "),pb=bal.map((v,i)=>`${X(i)},${Y(v)}`).join(" ");
 s+=`<polygon points="${pv} ${bal.map((v,i)=>`${X(i)},${Y(v)}`).reverse().join(" ")}" fill="rgba(30,149,179,.18)"/><polyline points="${pv}" fill="none" stroke="#1e95b3" stroke-width="3"/><polyline points="${pb}" fill="none" stroke="#ff3768" stroke-width="3"/>`;
 s+=`<circle cx="${X(10)}" cy="${Y(val[10])}" r="4" fill="#1e95b3"/><text x="${X(10)-6}" y="${Y(val[10])-8}" text-anchor="end" style="fill:#082b34;font-weight:700">${inr(val[10])}</text>`;
 $("ix-g").innerHTML=s;
 $("ix-note").innerHTML=`Loan ${full(L)} over ${N/12} years at ${g("r")}%. Rent minus maintenance covers <b>${emi?Math.round((rent-m)/emi*100):100}%</b> of the EMI${cf<0?`, so you add <b>${full(-cf)}</b> a month (${inr(-cf*12)} a year) from your pocket`:`, leaving <b>${full(cf)}</b> a month`}. Net yield after maintenance is ${ny.toFixed(2)}%. At ${g("a")}% a year the flat would be worth about ${inr(val[10])} in year 10, with ${inr(bal[10])} of the loan still to pay. These are illustrations from your inputs, not advice.`}
Object.entries(D).forEach(([k,v])=>{$("ix-"+k).value=v;$("ix-"+k).addEventListener("input",calc)});calc()})();