/* UTM link builder and checker (demo). Examples use made-up brands and example.com. Nothing is sent. */
(function(){const $=id=>document.getElementById(id);const esc=x=>String(x).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[c]);
const EX=[["Clean example","https://shop.example.com/diwali-sale","instagram","social","diwali_sale_2026","reel_a",""],["Mixed case and spaces","https://www.example.com/products/","Facebook","Paid Social","Winter Sale 2026","",""],["Missing campaign, odd medium","https://example.com/landing?ref=partner#pricing","newsletter","e-mail","","",""],["Google Ads search","example.com/demo","google","cpc","demo_signup_q1","","crm software pune"]];
const MED=["organic","cpc","ppc","paid","paid_social","social","email","referral","display","affiliate","video","sms","push","qr"];
const F=["u","s","m","c","ct","t"],K={s:"utm_source",m:"utm_medium",c:"utm_campaign",ct:"utm_content",t:"utm_term"};
const clean=v=>v.trim().toLowerCase().replace(/\s+/g,"_").replace(/[^a-z0-9_\-.+]/g,"");
$("gp-ex").innerHTML=EX.map((e,i)=>`<button data-i="${i}">${esc(e[0])}<small>${esc(e[1])}</small></button>`).join("");
$("gp-ex").querySelectorAll("button").forEach(b=>b.onclick=()=>{const e=EX[+b.dataset.i];F.forEach((f,j)=>$("gp-"+f).value=e[j+1]);run()});
function run(){const w=[],fix=$("gp-fix").checked,raw={};F.forEach(f=>raw[f]=$("gp-"+f).value);
 let u=raw.u.trim();if(!u){$("gp-link").textContent="Enter a landing page URL.";$("gp-w").innerHTML="";return}
 if(!/^https?:\/\//i.test(u)){w.push(["warn",`No <code>https://</code> at the start, so it was added.`]);u="https://"+u}
 let url;try{url=new URL(u)}catch(e){$("gp-link").textContent="That URL can't be read.";$("gp-w").innerHTML=`<div class="err">Invalid URL: ${esc(e.message)}</div>`;return}
 if(url.protocol==="http:")w.push(["warn","The page uses <code>http://</code>. Use https so the link isn't redirected (redirects can drop UTM tags)."]);
 if(url.hash)w.push(["warn",`The URL has <code>${esc(url.hash)}</code>. It is kept at the very end, after the UTM tags, as it must be.`]);
 const old=[...url.searchParams.keys()];if(old.some(k=>k.startsWith("utm_")))w.push(["warn","The URL already had UTM tags. They were replaced."]);else if(old.length)w.push(["info",`Existing parameters kept: <code>${esc(old.join(", "))}</code>.`]);
 Object.entries(K).forEach(([f,k])=>{const v=raw[f];if(!v.trim()){if(["s","m","c"].includes(f))w.push(["err",`<code>${k}</code> is required and empty.`]);url.searchParams.delete(k);return}
  const c=clean(v);if(v!==v.trim())w.push(["warn",`<code>${k}</code> has spaces at the start or end.`]);const sp=/\s/.test(v.trim()),up=/[A-Z]/.test(v);if(sp||up){const what=[sp?"spaces (they become %20 or + and are easy to mistype)":"",up?`capital letters (analytics counts “${esc(v.trim())}” and “${esc(v.trim().toLowerCase())}” as different values)`:""].filter(Boolean).join(" and ");w.push(["warn",`<code>${k}</code> “${esc(v)}” has ${what}. Suggested: <code>${esc(c)}</code>${fix?" (applied)":`<button data-f="${f}" data-v="${esc(c)}">Use</button>`}`])}
  if(f==="m"&&!MED.includes(c))w.push(["warn",`<code>utm_medium</code> “${esc(c)}” is not a common medium, so GA4 may put this traffic under “Unassigned”. Usual values: ${MED.slice(0,8).join(", ")}…${c==="e-mail"?` Did you mean <code>email</code>?<button data-f="m" data-v="email">Use</button>`:""}`]);
  url.searchParams.set(k,fix?c:v.trim())});
 if(!w.some(x=>x[0]==="err"||x[0]==="warn"))w.push(["ok","All checks pass. This link is ready to share."]);
 const s=url.toString();$("gp-link").innerHTML=esc(s).replace(/([?&])(utm_[a-z]+)=([^&#]*)/g,'$1<span class="p">$2</span>=<span class="v">$3</span>');$("gp-link").dataset.v=s;
 $("gp-w").innerHTML=w.map(([c,t])=>`<div class="${c}">${t}</div>`).join("");$("gp-w").querySelectorAll("button").forEach(b=>b.onclick=()=>{$("gp-"+b.dataset.f).value=b.dataset.v;run()})}
$("gp-copy").onclick=()=>{const v=$("gp-link").dataset.v;if(v&&navigator.clipboard)navigator.clipboard.writeText(v).then(()=>{$("gp-copy").textContent="Copied";setTimeout(()=>$("gp-copy").textContent="Copy link",1200)},()=>{})};
F.forEach(f=>$("gp-"+f).addEventListener("input",run));$("gp-fix").addEventListener("change",run);F.forEach((f,j)=>$("gp-"+f).value=EX[1][j+1]);$("gp-fix").checked=false;run()})();