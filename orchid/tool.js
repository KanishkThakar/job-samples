/* Approve-before-send (demo). People, emails and calendar are invented; nothing is sent. */
(function(){const $=id=>document.getElementById(id);const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[c]);
let cal=[{id:"e1",start:"10:00",end:"10:30",title:"Standup"},{id:"e2",start:"15:00",end:"15:45",title:"Design review with Sam"},{id:"e3",start:"16:30",end:"17:00",title:"Gym"}];
const inbox={maya:{from:"maya@example.test",subject:"Coffee this week?",body:"Would Thursday afternoon work for a coffee?"}};
const actions=[],log=[];let seq=0;
const toMin=t=>{const [h,m]=t.split(":").map(Number);return h*60+m},fmt=m=>String(Math.floor(m/60)).padStart(2,"0")+":"+String(m%60).padStart(2,"0");
function clash(id,s,e){return cal.find(x=>x.id!==id&&toMin(x.start)<e&&s<toMin(x.end))}
function bubble(cls,html){const d=document.createElement("div");d.className="oc-b "+cls;d.innerHTML=html;$("oc-th").appendChild(d);$("oc-th").scrollTop=1e6}
function plan(msg){const m=msg.toLowerCase(),out=[];
 const r=m.match(/reply to (\w+)(?: that| saying)? (.+?)(?: and |$)/);if(r&&inbox[r[1]]){const mail=inbox[r[1]];out.push({kind:"email",to:mail.from,subject:"Re: "+mail.subject,body:`Hi ${r[1][0].toUpperCase()+r[1].slice(1)},\n\n${r[2].replace(/^./,c=>c.toUpperCase())}. See you then!\n\nBest`})}
 const mv=m.match(/move (?:my )?(\d{1,2})(?::(\d\d))?\s*(am|pm)?(?: meeting)? to (\d{1,2})(?::(\d\d))?\s*(am|pm)?/);
 if(mv){const h=(+mv[1]%12)+((mv[3]||"pm")==="pm"?12:0),s=h*60+(+mv[2]||0);const ev=cal.find(x=>toMin(x.start)===s);const nh=(+mv[4]%12)+((mv[6]||"pm")==="pm"?12:0),ns=nh*60+(+mv[5]||0);if(ev){const dur=toMin(ev.end)-toMin(ev.start);out.push({kind:"move",ev:ev.id,title:ev.title,from:ev.start,to:fmt(ns),dur})}}
 return out}
function card(a){const d=document.createElement("div");d.className="oc-card";d.id="card"+a.n;$("oc-th").appendChild(d);draw(a);$("oc-th").scrollTop=1e6}
function draw(a){const d=$("card"+a.n);const st=a.state==="pending"?'<span class="oc-st wait">waiting for you</span>':a.state==="done"?'<span class="oc-st done">done</span>':'<span class="oc-st off">cancelled</span>';
 if(a.kind==="email"){d.innerHTML=`<h5>Email reply</h5>${st}<div class="small">To ${esc(a.to)} · ${esc(a.subject)}</div>${a.state==="pending"&&a.editing?`<textarea rows="5" id="ed${a.n}">${esc(a.body)}</textarea>`:`<p style="white-space:pre-wrap;margin:6px 0">${esc(a.body)}</p>`}${btns(a)}`}
 else{const c=clash(a.ev,toMin(a.to),toMin(a.to)+a.dur);d.innerHTML=`<h5>Move event</h5>${st}<div>${esc(a.title)}: ${a.from} → ${a.state==="pending"&&a.editing?`<input id="ed${a.n}" value="${a.to}" style="width:80px">`:a.to}</div>${c&&a.state==="pending"?`<div class="oc-warn">Clashes with ${esc(c.title)} (${c.start}-${c.end}). Approve anyway, or edit the time.</div>`:""}${btns(a)}`}
 d.querySelectorAll("button").forEach(b=>b.onclick=()=>act(a,b.dataset.a))}
function btns(a){if(a.state!=="pending")return"";return `<div class="oc-btns"><button class="ok" data-a="ok">${a.editing?"Save and approve":"Approve"}</button><button data-a="edit">${a.editing?"Stop editing":"Edit"}</button><button data-a="no">Cancel</button></div>`}
function act(a,w){if(a.state!=="pending")return;
 if(w==="edit"){if(a.editing)take(a);a.editing=!a.editing;return draw(a)}
 if(w==="no"){a.state="off";rec(`${stamp()} CANCELLED ${a.kind} #${a.n}: nothing sent or changed`);bubble("as","Okay, cancelled. Nothing was sent.");return draw(a)}
 if(a.editing){take(a);a.editing=false}
 a.state="done";a.key="act-"+a.n+"-"+Math.random().toString(36).slice(2,8);
 if(a.kind==="email"){const ed=a.body!==a.draft;rec(`${stamp()} SENT email #${a.n} key=${a.key}\n  to: ${a.to}\n  subject: ${a.subject}\n  body: ${JSON.stringify(a.body)}${ed?`\n  edited by you (draft was ${JSON.stringify(a.draft)})`:"\n  sent as drafted"}`);bubble("as","Sent ✉️")}
 else{const ev=cal.find(x=>x.id===a.ev);const before=ev.start+"-"+ev.end;ev.start=a.to;ev.end=fmt(toMin(a.to)+a.dur);ev.moved=true;rec(`${stamp()} CHANGED calendar #${a.n} key=${a.key}\n  ${ev.title}: ${before} → ${ev.start}-${ev.end}${a.to!==a.proposed?`\n  edited by you (proposed ${a.proposed})`:""}${clash(ev.id,toMin(ev.start),toMin(ev.end))?"\n  approved despite a clash":""}`);bubble("as",`Moved ${esc(ev.title)} to ${ev.start} 📅`);drawCal()}
 draw(a)}
function take(a){const e=$("ed"+a.n);if(!e)return;if(a.kind==="email")a.body=e.value;else if(/^\d{1,2}:\d\d$/.test(e.value.trim()))a.to=e.value.trim().padStart(5,"0")}
const stamp=()=>new Date().toLocaleTimeString([], {hour:"2-digit",minute:"2-digit",second:"2-digit"});
function rec(s){log.unshift(s);$("oc-log").textContent=log.join("\n\n")}
function drawCal(){$("oc-cal").innerHTML=cal.slice().sort((a,b)=>toMin(a.start)-toMin(b.start)).map(e=>`<div class="oc-ev${e.moved?" moved":""}"><b>${e.start}-${e.end}</b><span>${esc(e.title)}</span></div>`).join("")}
function send(){const msg=$("oc-msg").value.trim();if(!msg)return;bubble("me",esc(msg));const p=plan(msg);
 if(!p.length){bubble("as","I couldn't find an email or event for that. Try “reply to maya that … and move my 3pm to 4”.");return}
 bubble("as",`Here ${p.length>1?"are "+p.length+" things":"is what"} I'll do. Nothing goes out until you approve.`);
 p.forEach(a=>{a.n=++seq;a.state="pending";if(a.kind==="email")a.draft=a.body;else a.proposed=a.to;actions.push(a);card(a)})}
$("oc-send").onclick=send;$("oc-msg").addEventListener("keydown",e=>{if(e.key==="Enter")send()});
drawCal();$("oc-log").textContent="Nothing yet. Approved and cancelled actions appear here.";send()})();