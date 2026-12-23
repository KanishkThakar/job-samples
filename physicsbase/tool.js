/* Units-consistency checker (demo). A checker, not a proof. The deck is invented with planted errors. */
(function(){const $=id=>document.getElementById(id);const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[c]);
// dims: [kg, m, s, K, A, mol]
const B={m:[[0,1,0,0,0,0],1],g:[[1,0,0,0,0,0],1e-3],kg:[[1,0,0,0,0,0],1],s:[[0,0,1,0,0,0],1],K:[[0,0,0,1,0,0],1],A:[[0,0,0,0,1,0],1],mol:[[0,0,0,0,0,1],1],
N:[[1,1,-2,0,0,0],1],J:[[1,2,-2,0,0,0],1],W:[[1,2,-3,0,0,0],1],Pa:[[1,-1,-2,0,0,0],1],Hz:[[0,0,-1,0,0,0],1],V:[[1,2,-3,0,-1,0],1],C:[[0,0,1,0,1,0],1],
min:[[0,0,1,0,0,0],60],h:[[0,0,1,0,0,0],3600],L:[[0,3,0,0,0,0],1e-3]};
const PRE={G:1e9,M:1e6,k:1e3,c:1e-2,m:1e-3,u:1e-6,"µ":1e-6,n:1e-9};
const Z=()=>[0,0,0,0,0,0];
function unit1(tok){if(B[tok])return {d:B[tok][0].slice(),f:B[tok][1],pre:tok==="kg"?"":(B[tok][1]!==1&&!["min","h","L"].includes(tok)?tok:"")};const p=tok[0],r=tok.slice(1);if(PRE[p]&&B[r])return {d:B[r][0].slice(),f:PRE[p]*B[r][1],pre:tok};throw new Error("unknown unit "+tok)}
function parseUnit(u){u=u.trim();if(!u||u==="1"||u==="-")return {d:Z(),f:1,pre:[]};let d=Z(),f=1,pre=[];
// supports a/b, a/(b c), powers, spaces or * as multiply
const toks=u.replace(/\*/g," ").replace(/\(/g," ( ").replace(/\)/g," ) ").replace(/\//g," / ").split(/\s+/).filter(Boolean);let sign=1,stack=[];
for(const t of toks){if(t==="/"){sign=-1;continue}if(t==="("){stack.push(sign);continue}if(t===")"){stack.pop();sign=1;continue}
const m=t.match(/^([A-Za-zµ]+)(?:\^(-?\d+))?$/);if(!m)throw new Error("can't read unit "+t);const e=(+(m[2]||1))*(stack.length?stack[stack.length-1]:sign);const x=unit1(m[1]);for(let i=0;i<6;i++)d[i]+=x.d[i]*e;f*=Math.pow(x.f,e);if(x.pre)pre.push(x.pre);if(!stack.length)sign=1}
return {d,f,pre}}
const fmtD=d=>{const n=["kg","m","s","K","A","mol"];const s=d.map((e,i)=>e?n[i]+(e!==1?"^"+e:""):"").filter(Boolean).join(" ");return s||"dimensionless"};
const eq=(a,b)=>a.every((x,i)=>Math.abs(x-b[i])<1e-9);
// expression parser: + - * / ^ ( ) numbers names
function parseExpr(src,Q){let i=0;const s=src.replace(/\s+/g,"");
function peek(){return s[i]}
function term(){let v=factor(),parts=[v];while(peek()==="*"||peek()==="/"){const op=s[i++];const r=factor();v={d:v.d.map((x,k)=>op==="*"?x+r.d[k]:x-r.d[k]),v:op==="*"?v.v*r.v:v.v/r.v,txt:v.txt+op+r.txt,pre:v.pre.concat(r.pre)}}return v}
function sum(){const terms=[term()];while(peek()==="+"||peek()==="-"){i++;terms.push(term())}if(terms.length>1){const t0=terms[0];terms.slice(1).forEach(t=>{if(!eq(t.d,t0.d))throw {term:t.txt,with:t0.txt,d1:t.d,d0:t0.d}})}const v=terms.reduce((a,t,k)=>k?{d:a.d,v:a.v+t.v,txt:a.txt+"+"+t.txt,pre:a.pre.concat(t.pre)}:t,null);v.terms=terms;return v}
function factor(){let b=atom();if(peek()==="^"){i++;let neg=1;if(peek()==="-"){neg=-1;i++}let n="";while(/[\d.]/.test(peek()))n+=s[i++];const e=neg*+n;b={d:b.d.map(x=>x*e),v:Math.pow(b.v,e),txt:b.txt+"^"+(neg<0?"-":"")+n,pre:b.pre}}return b}
function atom(){if(peek()==="("){i++;const v=sum();i++;return {d:v.d,v:v.v,txt:"("+v.txt+")",pre:v.pre}}let n="";if(/[\d.]/.test(peek())){while(/[\d.eE]/.test(peek())||((peek()==="-"||peek()==="+")&&/[eE]/.test(s[i-1])))n+=s[i++];return {d:Z(),v:+n,txt:n,pre:[]}}while(/[A-Za-z_0-9]/.test(peek()||""))n+=s[i++];if(!n)throw new Error("unexpected '"+(peek()||"end")+"'");if(!Q[n])throw new Error("unknown quantity "+n);return {d:Q[n].d,v:Q[n].si,txt:n,pre:Q[n].pre.length?[[n,Q[n].pre,Q[n].unit]]:[]}}
const v=sum();if(i<s.length)throw new Error("could not read past '"+s.slice(i)+"'");return v}
const DECK=`# steady 1-D conduction through a plate (sample)
k   = 30 W/(m K)
dT  = 50 K
L   = 25 mm
q   = 60 W/m^2
A   = 0.5 m^2
Q   = 30 W
m   = 2 kg
v   = 3 m/s
E   = 9 J
check: q = k * dT / L
check: Q = q * A
check: E = 0.5 * m * v`;
function run(){const Q={},out=[];const lines=$("pb-in").value.split("\n");const eqs=[];
lines.forEach((raw,n)=>{const l=raw.replace(/#.*/,"").trim();if(!l)return;if(/^check:/i.test(l)){eqs.push(l.replace(/^check:/i,"").trim());return}
const m=l.match(/^([A-Za-z_]\w*)\s*=\s*([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s*(.*)$/);if(!m){out.push(`<div class="pb-r"><span class="pb-warn">Skipped line ${n+1}</span>: ${esc(raw)}</div>`);return}
try{const u=parseUnit(m[3]);Q[m[1]]={d:u.d,si:+m[2]*u.f,val:+m[2],unit:m[3]||"1",pre:u.pre}}catch(e){out.push(`<div class="pb-r"><span class="pb-bad">Line ${n+1}</span>: ${esc(e.message)}</div>`)}});
const qrow=`<div class="pb-r"><h4>Quantities in SI</h4>${Object.entries(Q).map(([k,q])=>`<div class="pb-q"><code>${esc(k)}</code> = ${esc(q.val)} ${esc(q.unit)} → ${+q.si.toPrecision(4)} [${fmtD(q.d)}]</div>`).join("")}</div>`;
let bad=0;eqs.forEach(e=>{const [l,r]=e.split("=");let res;try{const L=parseExpr(l,Q),R=parseExpr(r,Q);
if(!eq(L.d,R.d)){bad++;res=`<span class="pb-bad">Dimension mismatch</span>: left side is [${fmtD(L.d)}], right side <code>${esc(R.txt)}</code> is [${fmtD(R.d)}]. ${hint(L.d,R.d)}`}
else{const ratio=L.v/R.v,lg=Math.log10(Math.abs(ratio));if(isFinite(lg)&&Math.abs(lg)>0.05){bad++;const p=Math.round(lg);const sus=[].concat(R.pre,L.pre).map(x=>x).filter(x=>x[1].some(u=>/^(mm|cm|km|g|ms|kPa|MPa|kW|kJ|h|min)$/.test(u)));res=`<span class="pb-bad">Magnitude mismatch</span>: dimensions agree [${fmtD(L.d)}], but the stated left side is ${+L.v.toPrecision(4)} and the right side computes to ${+R.v.toPrecision(4)} (off by about 10^${p}).`+(Math.abs(lg-p)<0.05&&sus.length?` Likely a unit-prefix slip in ${sus.map(x=>`<code>${esc(x[0])}</code> (given in ${esc(x[2])})`).join(", ")}: check whether it should be ${Math.abs(p)===3?"m, not mm (or kg, not g)":"a different prefix"}.`:"")}
else res=`<span class="pb-ok">Consistent</span>: both sides are [${fmtD(L.d)}] and the values agree.`}}catch(x){bad++;res=x.term?`<span class="pb-bad">Dimension mismatch inside a sum</span>: term <code>${esc(x.term)}</code> is [${fmtD(x.d1)}] but <code>${esc(x.with)}</code> is [${fmtD(x.d0)}].`:`<span class="pb-warn">Could not check</span>: ${esc(x.message)}`}
out.push(`<div class="pb-r"><h4>${esc(e)}</h4>${res}</div>`)});
$("pb-out").innerHTML=`<div class="pb-r"><h4>${eqs.length} equation(s) checked</h4>${bad?`<span class="pb-bad">${bad} flagged</span>`:'<span class="pb-ok">No units problems found</span>'} <span class="pb-q">· a checker, not a proof</span></div>`+out.join("")+qrow}
function hint(a,b){const diff=a.map((x,i)=>x-b[i]);const n=["kg","m","s","K","A","mol"];const miss=diff.map((e,i)=>e?n[i]+"^"+e:"").filter(Boolean).join(" ");return `The right side is missing [${miss}]; a term may be missing a power or a factor.`}
$("pb-in").value=DECK;$("pb-go").onclick=run;run()})();