/* Scrape-result checker (demo). Rows are invented (example.com); nothing was scraped. */
(function(){const $=id=>document.getElementById(id);const esc=x=>String(x).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[c]);
const F="title:string, price:number, url:url, rating:number?";
const R=[{title:"Steel water bottle 1 L",price:449,url:"https://shop.example.com/p/bottle-1l",rating:4.5},{title:"Bamboo cutting board",price:"₹699",url:"https://shop.example.com/p/board",rating:4.2},{title:"Cotton tote bag",price:299,url:"https://shop.example.com/p/tote",rating:4.7},{title:"",price:899,url:"https://shop.example.com/p/lamp",rating:4.1},{title:"Steel water bottle 1 L",price:449,url:"https://shop.example.com/p/bottle-1l",rating:4.5},{title:"Ceramic mug set (4)",price:"1,099.00",url:"https://shop.example.com/p/mugs"},{title:"Sponsored",price:null,url:"https://ads.example.com/click?id=91"},{title:"Desk organiser",price:549,url:"",rating:3.9},{title:"Glass jar pack",price:399,url:"https://shop.example.com/p/jars",rating:"4.4 out of 5"},{title:"Linen napkins (6)",price:649,url:"https://shop.example.com/p/napkins",rating:4.6},{title:"Load more",url:"https://shop.example.com/c/kitchen?page=2"},{title:"Wooden spoon set",price:349,url:"https://shop.example.com/p/spoons",rating:4.3}];
const CHROME=/^(load more|show more|see more|next|previous|prev|sponsored|advertisement|ad|sign in|log in|accept cookies?|page \d+|view all|back to top)$/i;
const parseNum=v=>{if(typeof v==="number")return v;if(typeof v!=="string")return null;const m=v.replace(/,/g,"").match(/-?\d+(\.\d+)?/);return m?+m[0]:null};
function run(){$("mx-e").textContent="";let rows;try{rows=JSON.parse($("mx-t").value);if(!Array.isArray(rows))throw Error("expected a JSON array")}catch(e){$("mx-e").textContent="Can't read rows: "+e.message;return}
 const fields=$("mx-f").value.split(",").map(s=>s.trim()).filter(Boolean).map(s=>{const [n,t]=s.split(":").map(x=>x.trim());return{n:n.replace(/\?$/,""),t:(t||"string").replace(/\?$/,""),opt:/\?/.test(s)}});
 const seen=new Map();const out=[],clean=[];const fill={};fields.forEach(f=>fill[f.n]=0);
 rows.forEach((r,i)=>{const iss=[],bad=new Set();let drop=false;const o=r&&typeof r==="object"?r:{};
  const t=String(o.title??o.name??"").trim();if(CHROME.test(t)){iss.push(["r",`page chrome: “${t}”`]);drop=true}
  fields.forEach(f=>{const v=o[f.n];const empty=v==null||(typeof v==="string"&&!v.trim());if(!empty)fill[f.n]++;
   if(empty){if(!f.opt&&!drop){iss.push(["r",`${f.n} ${v==null?"missing":"empty"}`]);bad.add(f.n)}return}
   if(f.t==="number"&&typeof v!=="number"){const n=parseNum(v);iss.push(["r",`${f.n} is text “${v}”${n!=null?` → ${n}`:""}`]);bad.add(f.n)}
   if(f.t==="url"&&!/^https?:\/\/[^\s]+\.[^\s]+/.test(String(v))){iss.push(["r",`${f.n} not a URL`]);bad.add(f.n)}});
  const key=String(o.url||"")+"|"+t.toLowerCase();if(!drop&&(o.url||t)){if(seen.has(key)){iss.push(["r",`duplicate of row ${seen.get(key)+1}`]);drop=true}else seen.set(key,i)}
  if(!drop&&!fields.some(f=>!f.opt&&bad.has(f.n)&&!(f.t==="number"&&parseNum(o[f.n])!=null))){const c={};fields.forEach(f=>{let v=o[f.n];if(f.t==="number"&&v!=null&&typeof v!=="number")v=parseNum(v);if(v!=null&&v!=="")c[f.n]=v});clean.push(c)}
  out.push({o,iss,bad,drop,i})});
 const n=rows.length,good=out.filter(x=>!x.iss.length).length,score=n?Math.round(good/n*100):0;
 $("mx-ring").style.background=`conic-gradient(#ff00c3 ${score*3.6}deg,rgba(255,255,255,.12) 0)`;$("mx-ring").innerHTML=`<div><b>${score}</b><span>quality</span></div>`;
 const cnt=k=>out.filter(x=>x.iss.some(s=>s[1].includes(k))).length;
 $("mx-sum").innerHTML=`<b>${good} of ${n}</b> rows are clean.<br>${cnt("chrome")} page chrome · ${cnt("duplicate")} duplicate · ${cnt("is text")} type drift · ${out.filter(x=>x.iss.some(s=>/missing|empty|not a URL/.test(s[1]))).length} missing or bad field<br><b>${clean.length}</b> rows usable after cleaning (text prices converted, chrome and duplicates dropped).`;
 const realRows=out.filter(x=>!x.iss.some(s=>/chrome/.test(s[1]))),real=realRows.length;fields.forEach(f=>fill[f.n]=realRows.filter(x=>{const v=x.o[f.n];return !(v==null||(typeof v==="string"&&!v.trim()))}).length);
 $("mx-fill").innerHTML=fields.map(f=>{const p=real?Math.round(Math.min(fill[f.n],real)/real*100):0;return `<div class="mx-fr"><code>${esc(f.n)}${f.opt?"?":""}</code><div class="mx-b"><i style="width:${p}%"></i></div><span>${p}%</span></div>`}).join("");
 $("mx-th").innerHTML=`<tr><th>#</th>${fields.map(f=>`<th>${esc(f.n)}</th>`).join("")}<th>Issues</th></tr>`;
 $("mx-rows").innerHTML=out.map(x=>`<tr class="${x.drop?"drop":""}"><td>${x.i+1}</td>${fields.map(f=>{const v=x.o[f.n];return `<td class="${x.bad.has(f.n)?"bad":""}" title="${esc(v??"")}">${v==null?"<i>–</i>":esc(typeof v==="string"&&!v.trim()?"(empty)":v)}</td>`}).join("")}<td class="iss">${x.iss.length?x.iss.map(s=>`<span class="mx-tag ${s[0]}">${esc(s[1])}</span>`).join(""):'<span class="mx-tag ok">clean</span>'}</td></tr>`).join("");
 $("mx-out").textContent=JSON.stringify(clean,null,2)}
$("mx-f").value=F;$("mx-t").value=JSON.stringify(R,null,1);["mx-f","mx-t"].forEach(i=>$(i).addEventListener("input",run));run()})();