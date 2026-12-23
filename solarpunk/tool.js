/* Cost of uncertainty calculator (demo). Toy inventory model; every default is invented. */
(function(){const $=id=>document.getElementById(id);
const F=[["cost","Landed cost per kg (₹)",28],["daily","Average daily sales (kg)",900],["cv","Demand swing, day to day (%)",30],["lead","Lead time (days)",12],["vol","Price volatility, yearly (%)",45],["spoil","Spoilage per day in stock (%)",0.8],["svc","Service level wanted (%)",95]];
$("sp-in").innerHTML=F.map(([k,l,v])=>`<label class="sp-r"><span>${l}</span><input type="number" step="any" id="sp-${k}" value="${v}"></label>`).join("");
function z(p){p=Math.min(Math.max(p,0.5),0.999);const a=[-39.69683028665376,220.9460984245205,-275.9285104469687,138.357751867269,-30.66479806614716,2.506628277459239],b=[-54.47609879822406,161.5858368580409,-155.6989798598866,66.80131188771972,-13.28068155288572],q=p-0.5,r=q*q;return (((((a[0]*r+a[1])*r+a[2])*r+a[3])*r+a[4])*r+a[5])*q/(((((b[0]*r+b[1])*r+b[2])*r+b[3])*r+b[4])*r+1)}
function run(){const v={};F.forEach(([k])=>v[k]=Math.max(0,+$("sp-"+k).value||0));const Z=z(v.svc/100);
const buffer=Z*(v.cv/100)*v.daily*Math.sqrt(v.lead);const daysHeld=v.lead/2+(v.daily?buffer/v.daily:0);
const spoil=v.cost*(v.spoil/100)*daysHeld;const risk=v.cost*(v.vol/100)*Math.sqrt(v.lead/365);const add=spoil+risk;const shelf=v.cost+add;
const f=n=>n.toLocaleString("en-IN",{maximumFractionDigits:1});
$("sp-out").innerHTML=`<div class="small">Added to every kg</div><div class="sp-big">₹${f(add)}</div><div class="small">${f(100*add/shelf)}% of a ₹${f(shelf)} price before margin</div>
<div class="sp-k"><span>Buffer stock held</span><b>${f(buffer)} kg (${f(v.daily?buffer/v.daily:0)} days)</b></div><div class="sp-k"><span>Average days in stock</span><b>${f(daysHeld)}</b></div><div class="sp-k"><span>Spoilage cost / kg</span><b>₹${f(spoil)}</b></div><div class="sp-k"><span>Price-risk reserve / kg (1 swing over the lead time)</span><b>₹${f(risk)}</b></div>`;
$("sp-f").innerHTML=`Formulas: buffer = z(${v.svc}%) ${f(Z)} × swing × daily sales × √lead · days in stock = lead/2 + buffer/daily · spoilage = cost × rate × days · price reserve = cost × yearly volatility × √(lead/365).`}
F.forEach(([k])=>$("sp-"+k).oninput=run);run()})();