/* App estimate calculator (demo). All hours and rates are made-up examples, not a quote. */
(function(){const $=id=>document.getElementById(id);const esc=x=>String(x).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[c]);
const PL=[["web","Web app",1],["android","Android",1],["ios","iOS",1]],PERS=12;
const FT=[["login","Login and sign-up",40],["social","Social login",16],["payments","Payments (UPI, cards)",60],["admin","Admin panel",90],["push","Push notifications",24],["chat","In-app chat",80],["maps","Maps and location",40],["upload","File and photo upload",24],["reports","Reports and charts",50],["multi","Multi-language",30]];
const PH=[["Discovery",.08],["UI/UX design",.17],["Development",.5],["Testing",.17],["Launch",.08]];
$("jg-pl").innerHTML=PL.map(([k,n],i)=>`<label><input type="checkbox" value="${k}"${i<2?" checked":""}>${n}</label>`).join("");
$("jg-ft").innerHTML=FT.map(([k,n,h],i)=>`<label><input type="checkbox" value="${k}"${["login","payments","admin"].includes(k)?" checked":""}>${n}</label>`).join("");
const inr=v=>"₹"+(v>=1e5?(v/1e5).toFixed(1)+" L":Math.round(v).toLocaleString("en-IN"));
function run(){const pl=[...$("jg-pl").querySelectorAll("input:checked")].map(x=>x.value),ft=[...$("jg-ft").querySelectorAll("input:checked")].map(x=>x.value),sc=+$("jg-s").value,rate=+$("jg-r").value||0;$("jg-sv").textContent=sc;
 if(!pl.length){$("jg-hrs").textContent="Pick a platform";$("jg-wk").textContent="";$("jg-ph").innerHTML="";$("jg-cost").innerHTML="";$("jg-why").textContent="";return}
 const mobile=pl.filter(p=>p!=="web").length,web=pl.includes("web");
 const screenH=sc*PERS*((web?1:0)+(mobile?1:0)+(mobile===2?0.55:0)),featH=FT.filter(f=>ft.includes(f[0])).reduce((a,f)=>a+f[2]*(f[0]==="admin"?1:1+(pl.length-1)*0.35),0),backend=60+ft.length*8;
 const mid=screenH+featH+backend,lo=Math.round(mid*.85/10)*10,hi=Math.round(mid*1.25/10)*10;
 $("jg-hrs").textContent=`${lo.toLocaleString("en-IN")} – ${hi.toLocaleString("en-IN")} hours`;$("jg-wk").textContent=`about ${Math.ceil(lo/(2*35))}–${Math.ceil(hi/(2*35))} weeks with 2 developers at 35 h/week`;
 $("jg-ph").innerHTML=PH.map(([n,f])=>`<div class="jg-row"><span>${n}</span><div class="jg-bar"><i style="width:${f*100/.5}%"></i></div><span>${Math.round(lo*f)}–${Math.round(hi*f)} h</span></div>`).join("");
 $("jg-cost").innerHTML=`Example cost at ${inr(rate)}/hour: <b>${inr(lo*rate)} – ${inr(hi*rate)}</b>`;
 $("jg-why").innerHTML=`Where the hours go: ${sc} screens × ${PERS} h for ${web?"web":""}${web&&mobile?" + ":""}${mobile===2?"Android and iOS (the second native app reuses about half)":mobile?"one mobile app":""} = ${Math.round(screenH)} h; ${ft.length} features = ${Math.round(featH)} h (shared features take longer on more platforms); backend and API setup ${backend} h. The range is −15% to +25% because estimates run over more often than under. Example numbers only, not a quote.`}
document.querySelectorAll(".jg input").forEach(i=>{i.addEventListener("input",run);i.addEventListener("change",run)});run()})();