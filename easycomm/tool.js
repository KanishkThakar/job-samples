/* Image quality gate (demo). Sample images are drawn in the page; dropped photos stay in the browser. */
(function(){const $=id=>document.getElementById(id);const c=$("qg-c"),x=c.getContext("2d",{willReadFrequently:true});
function scene(g,w,h){g.fillStyle="#e9edf3";g.fillRect(0,0,w,h);g.fillStyle="#cfd6e0";g.fillRect(0,h*.72,w,h*.28);
 const cols=["#337cfa","#c2703d","#2e8b6f","#7a4ecb","#F5B400","#1f2b39"];
 for(let r=0;r<2;r++){g.fillStyle="#8b93a3";g.fillRect(20,60+r*120+90,w-40,8);
  for(let i=0;i<7;i++){const bx=30+i*62,bw=50,bh=60+((i*37+r*13)%30),by=60+r*120+90-bh;g.fillStyle=cols[(i+r*2)%6];g.fillRect(bx,by,bw,bh);g.fillStyle="#fff";g.fillRect(bx+6,by+10,bw-12,14);g.fillStyle="#1f2b39";g.font="bold 9px sans-serif";g.fillText("SKU-"+(100+i+r*7),bx+8,by+21);for(let k=0;k<6;k++)g.fillRect(bx+8+k*6,by+bh-16,k%2?2:3,10)}}
 g.fillStyle="#1f2b39";g.font="bold 15px sans-serif";g.fillText("AISLE 4 · SAMPLE SHELF",24,32)}
function sample(kind){const t=document.createElement("canvas");t.width=480;t.height=320;scene(t.getContext("2d"),480,320);
 x.save();x.clearRect(0,0,480,320);x.filter=kind==="blur"?"blur(3.2px)":kind==="dark"?"brightness(0.15)":"none";x.drawImage(t,0,0);x.restore();
 if(kind==="blur"&&x.filter===undefined){}measure(kind+" sample")}
function measure(label){const w=c.width,h=c.height,d=x.getImageData(0,0,w,h).data,n=w*h,gr=new Float32Array(n);let s=0,s2=0;
 for(let i=0;i<n;i++){const v=.299*d[i*4]+.587*d[i*4+1]+.114*d[i*4+2];gr[i]=v;s+=v;s2+=v*v}
 const mean=s/n,std=Math.sqrt(Math.max(0,s2/n-mean*mean));let ls=0,ls2=0,m=0;
 for(let y=1;y<h-1;y++)for(let q=1;q<w-1;q++){const i=y*w+q,L=gr[i-1]+gr[i+1]+gr[i-w]+gr[i+w]-4*gr[i];ls+=L;ls2+=L*L;m++}
 const lap=ls2/m-(ls/m)**2,tb=Math.max(1,+$("qg-tb").value||30);
 const fails=[];if(lap<tb)fails.push(`too blurry (Laplacian variance ${lap.toFixed(0)}, needs ${tb}+)`);if(mean<60)fails.push(`too dark (brightness ${mean.toFixed(0)}, needs 60+)`);if(mean>200)fails.push(`too bright (brightness ${mean.toFixed(0)}, needs 200 or less)`);if(std<35)fails.push(`low contrast (${std.toFixed(0)}, needs 35+)`);
 const ok=!fails.length;$("qg-v").className="qg-v "+(ok?"pass":"retake");
 $("qg-v").innerHTML=`<b>${ok?"PASS":"RETAKE"}</b>${ok?"Sharp, well lit and clear enough. Send it to the detector.":"Ask for a new photo: "+fails.join("; ")+"."}<div style="font-size:12px;opacity:.85;margin-top:4px">${label}</div>`;
 const row=(k,v,max,bad,f)=>`<div class="qg-row"><span>${k}</span><div class="qg-bar"><i class="${bad?"bad":""}" style="width:${Math.min(100,v/max*100).toFixed(1)}%"></i></div><span>${f}</span></div>`;
 $("qg-m").innerHTML=row("Blur score",Math.sqrt(lap),Math.sqrt(tb*8),lap<tb,lap.toFixed(0))+row("Brightness",mean,255,mean<60||mean>200,mean.toFixed(0))+row("Contrast",std,100,std<35,std.toFixed(0))}
function load(file){if(!file||!/^image\//.test(file.type))return;const u=URL.createObjectURL(file),im=new Image();im.onload=()=>{const sc=480/im.width;c.width=480;c.height=Math.max(1,Math.round(im.height*sc));x.drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(u);document.querySelectorAll(".qg-btns button").forEach(b=>b.classList.remove("on"));measure("Your photo (not uploaded)")};im.src=u}
let cur="sharp";document.querySelectorAll(".qg-btns button").forEach(b=>b.onclick=()=>{document.querySelectorAll(".qg-btns button").forEach(z=>z.classList.toggle("on",z===b));cur=b.dataset.s;c.width=480;c.height=320;sample(cur)});
$("qg-file").onchange=e=>load(e.target.files[0]);const dr=$("qg-drop");
["dragover","dragenter"].forEach(ev=>dr.addEventListener(ev,e=>{e.preventDefault();dr.classList.add("hov")}));["dragleave","drop"].forEach(ev=>dr.addEventListener(ev,e=>{e.preventDefault();dr.classList.remove("hov")}));dr.addEventListener("drop",e=>load(e.dataTransfer.files[0]));
$("qg-tb").addEventListener("input",()=>measure("Same image, new threshold"));sample("sharp")})();