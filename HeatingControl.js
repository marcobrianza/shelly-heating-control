// Heating Control / Shelly Pro 3 / firmware 2.2.x. Owns O1 and O2 including during setup.
let cfg={names:["Zone 1","Zone 2"],mac:["",""],target:[180,200],band:2,delay:10,timeout:15,run:60,rest:60};
let ready=false, fault="", revision=0, retry=0;
function seconds(){return Math.floor(Shelly.getUptimeMs()/1000);}
function range(x,a,b){return typeof x==="number" && x>=a && x<=b && x===Math.floor(x);}
function macOK(s){
if(typeof s!=="string" || s.length!==17 || s==="00:00:00:00:00:00" || s==="ff:ff:ff:ff:ff:ff")return false;
for(let i=0;i<17;i++){
let c=s.slice(i,i+1);
if(i%3===2 ? c!==":" : "0123456789abcdef".indexOf(c)<0)return false;
}
return true;
}
function valid(c){
if(!c || !c.mac || !c.target)return false;
if(c.names){
for(let i=0;i<2;i++){
let n=c.names[i];
if(typeof n!=="string" || n.length<1 || n.length>96)return false;
}
}
return (c.mac[0]==="" || macOK(c.mac[0])) && (c.mac[1]==="" || macOK(c.mac[1])) && (c.mac[0]==="" || c.mac[0]!==c.mac[1]) &&
range(c.target[0],50,300) && range(c.target[1],50,300) &&
range(c.band,1,20) && range(c.delay,0,60) && range(c.timeout,1,120) &&
range(c.run,1,240) && range(c.rest,1,240);
}
function zone(){return {temp:null,rx:-1,age:null,source:-3,since:-1,mode:"auto",until:0,left:0,total:0,action:"Setup",output:false,want:false,busy:false,error:"",next:0};}
let zones=[zone(),zone()], boot=seconds();
let seen=["",""];
function load(){
try{
let raw=Script.storage.getItem("heating1");
if(!raw)return;
let c=JSON.parse(raw);
if(!c.names)c.names=cfg.names;
if(valid(c)){cfg=c;ready=true;
for(let i=0;i<2;i++)seen[i]=Script.storage.getItem("seen"+i);
return;}
}catch(e){}
fault="Invalid storage. Save both sensors again.";
}
function save(c){
let raw=JSON.stringify(c);
Script.storage.setItem("heating1",raw);
if(Script.storage.getItem("heating1")!==raw)return false;
for(let i=0;i<2;i++){
let z=zones[i];
if(cfg.mac[i]!==c.mac[i]){z.rx=-1;z.temp=null;boot=seconds();}
if(cfg.target[i]!==c.target[i] || cfg.band!==c.band || cfg.delay!==c.delay)z.since=-1;
}
cfg=c;ready=true;revision++;fault="";
return true;
}
function receive(ev,r){
if(ev!==BLE.Scanner.SCAN_RESULT || !ready || !r || !r.addr || !r.service_data)return;
let m=r.addr.toLowerCase(), i=m===cfg.mac[0]?0:(m===cfg.mac[1]?1:-1);
if(i<0)return;
let data=r.service_data["fcd2"];
if(typeof data!=="string" || data.length<2 || (data.charCodeAt(0)&1)!==0)return;
try{
let vals=BTHome.parseData(data);
if(!vals)return;
for(let k=0;k<vals.length;k++){
let v=vals[k];
if((v.objID===2 || v.objID===69) && typeof v.val==="number" && v.val>=-40 && v.val<=65){
zones[i].temp=Math.round(v.val*100);
zones[i].rx=seconds();
if(seen[i]!==m){
seen[i]=m;
try{Script.storage.setItem("seen"+i,m);}catch(err){fault="Sensor confirmation not saved";}
}
return;
}
}
}catch(e){}
}
function done(res,code,msg,i){
let z=zones[i];z.busy=false;
z.error=code===0?"":"Relay command failed";
z.next=seconds()+(code===0?1:5);
}
function setRelay(i,on,t){
let z=zones[i];z.want=on;
if(z.busy || t<z.next)return;
if(z.output===on){z.error="";return;}
z.busy=true;
Shelly.call("Switch.Set",{id:i,on:on},done,i);
}
function control(i,t){
let z=zones[i], other=zones[1-i];
let s=(!ready || !cfg.mac[i])?-3:seen[i]!==cfg.mac[i]?-4:(z.rx>=0 && z.age<cfg.timeout*60)?i:
(other.rx>=0 && other.age<cfg.timeout*60)?1-i:(t-boot<cfg.timeout*60?-2:-1);
if(s!==z.source){z.since=-1;z.source=s;z.phase=t;}
z.output=Shelly.getComponentStatus("switch:"+i).output;
z.left=0;z.total=0;z.want=z.output;
if(z.mode!=="auto" && t>=z.until){z.mode="auto";z.since=-1;}
if(z.mode!=="auto"){
z.action="Auto resumes in";z.left=z.until-t;z.total=z.duration;
setRelay(i,z.mode==="on",t);return;
}
if(s===-3 || s===-4){z.action=s===-3?"Setup required":"Waiting for first reading";setRelay(i,false,t);return;}
if(s===-2){
z.action="Waiting for BLE";z.total=cfg.timeout*60;z.left=z.total-(t-boot);
setRelay(i,false,t);return;
}
if(s===-1){
let pos=(t-z.phase)%((cfg.run+cfg.rest)*60);
let on=pos<cfg.run*60;
z.total=(on?cfg.run:cfg.rest)*60;
z.left=z.total-(on?pos:pos-cfg.run*60);
z.action=on?"Switching off in":"Switching on in";
setRelay(i,on,t);return;
}
let diff=zones[s].temp-cfg.target[i]*10;
if(z.output?diff>=cfg.band*10:diff<=-cfg.band*10){
if(z.since<0 || z.previous!==z.output){z.since=t;z.previous=z.output;}
z.action=z.output?"Switching off in":"Switching on in";
z.total=cfg.delay*60;z.left=z.total-(t-z.since);
if(z.left<=0){z.left=0;setRelay(i,!z.output,t);}
}else{z.since=-1;z.action="Automatic control";z.error="";}
}
function tick(){
let t=seconds();
for(let i=0;i<2;i++){
let z=zones[i];z.age=z.rx<0?null:t-z.rx;
}
control(0,t);control(1,t);
if(t>=retry){
retry=t+30;
if(!BLE.Scanner.isRunning())BLE.Scanner.start({duration_ms:-1,active:false});
}
}
function reply(r,n,x){
r.code=n;r.headers=[["Content-Type","application/json"],["Cache-Control","no-store"]];
r.body=JSON.stringify(x);r.send();
}
function status(req,r){
reply(r,200,{cfg:cfg,rev:revision,ready:ready,fault:fault,ble:BLE.Scanner.isRunning(),zones:zones});
}
function change(req,r){
let ok=false;
for(let j=0;j<req.headers.length;j++){
if(req.headers[j][0].toLowerCase()==="x-heating" && req.headers[j][1]==="1")ok=true;
}
if(req.method!=="POST" || !ok){reply(r,403,"POST with X-Heating: 1 required");return;}
try{
let x=JSON.parse(req.body);
if(x && x.cfg && valid(x.cfg)){
if(x.rev!==revision){reply(r,409,"Settings changed. Reload first.");return;}
let a=x.cfg;
let c={names:a.names?[a.names[0],a.names[1]]:cfg.names,mac:[a.mac[0],a.mac[1]],target:[a.target[0],a.target[1]],band:a.band,delay:a.delay,timeout:a.timeout,run:a.run,rest:a.rest};
if(!ready || JSON.stringify(c)!==JSON.stringify(cfg)){
if(!save(c)){reply(r,500,"Storage failure");return;}
}
}else if(x && range(x.zone,0,1) && (x.mode==="auto" || ((x.mode==="on" || x.mode==="off") && range(x.duration,1,86400)))){
let z=zones[x.zone];z.mode=x.mode;z.since=-1;z.next=0;
if(x.mode!=="auto"){z.duration=x.duration;z.until=seconds()+x.duration;}

}else{reply(r,400,"Invalid settings or command");return;}
}catch(e){reply(r,400,"Check JSON and storage");return;}
tick();status(req,r);
}

function page(req,r){
  r.code=200;
  r.headers=[["Content-Type","text/html; charset=utf-8"],["Cache-Control","no-store"],["X-Frame-Options","DENY"]];
  let h="<!doctype html><meta charset=utf-8><title>Shelly Heating Control</title><p id=msg>Loading heating control...</p><script>\nasync function loadPanel(){\ntry{\nlet h='';\nfor(let i=0;i<7;i++){\nlet r=await fetch('heat?p='+i,{cache:'no-store'});\nif(!r.ok||r.headers.get('Content-Type').includes('text/html'))throw Error();\nh+=await r.text();\n}\ndocument.open();document.write(h);document.close()\n}catch(e){document.getElementById('msg').textContent='Loading failed. Reload to reconnect.'}}\nloadPanel()</script>";
  if(req.query==="p=0")h="<!doctype html><html lang=\"en\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>Shelly Heating Control</title>\n<style>\n*{box-sizing:border-box}body{background:#edf2f5;color:#18364a;font:15px system-ui;margin:1em auto;padding:0 12px;max-width:970px;font-variant-numeric:tabular-nums}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,370px),1fr));gap:16px}article,details{background:white;border-radius:18px;padding:20px;margin-top:12px}header,label,nav{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap}h1,h2{margin:5px 0}small{color:#516978}strong{font-size:48px;display:block;letter-spacing:-2px}button,input,select{font:inherit;color:inherit;padding:9px;border:0;border-radius:9px;background:#edf2f5}button,summary,select{cursor:pointer}button{font-weight:600;flex:1}button:hover{outline:2px solid #6c8999}nav button{padding:12px 2px;font-size:14px}nav [aria-pressed=true]{background:#0067ce;color:white;box-shadow:0 2px 7px #0067ce44}nav [aria-pressed=true]:before{content:\"\\2713\\a0\"}button:disabled{opacity:.5}label,nav,footer{margin-top:14px}input{width:90px}input[type=text]{width:190px;font:15px monospace}b{background:#edf2f5;border-radius:20px;padding:5px 10px;font-size:14px}.on{background:#ffe5cf;color:#924206}.ok{color:#087553}.wa";
  if(req.query==="p=1")h="rn{color:#925300}.bad,#error{color:#a12930}aside{background:#f0f5f8;padding:12px;margin:12px 0;border-radius:10px}progress{width:100%;height:6px;accent-color:#286595}summary{font-weight:bold}footer{position:sticky;bottom:0;padding:12px;background:#edf2f5}#error{font-weight:bold}p{margin:6px 0}\n.pair{display:flex;gap:5px;margin-left:auto}.pair button{background:#086bc1;color:white;padding:8px 13px}.pair button:disabled{background:#e8edf0;color:#72808d;opacity:1;outline:none}.pair input{width:78px}.pair input[type=text]{width:178px;font-size:14px}article header label{flex:1;min-width:150px;max-width:175px;margin:0}article header label .pair{margin:0}button:disabled{cursor:default}#error{color:#334c60}h1{font-size:24px}.sensor{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,390px),1fr));gap:0 20px;border-bottom:1px solid #e4edf1;padding-bottom:12px}h2{overflow-wrap:anywhere;max-width:100%}nav{display:grid;grid-template-columns:repeat(3,1fr)}nav label{grid-column:2/4;margin:0;font-size:13px}nav select{padding:7px;flex:auto}</style>\n<main><header><h1>Shelly Heating Control</h1><b id=\"link\">Connecting</b></header><div id=\"info\"></div><section></section><details><summary>Settings</summary><div class=\"sensor\"><label>Zone 1 name<input type=\"text\" id=\"n0\" maxlength=\"24\" placeholder=\"Zone 1\"></label><label>BLE MAC 1<inpu";
  if(req.query==="p=2")h="t type=\"text\" required id=\"m0\" placeholder=\"AA:BB:CC:DD:EE:FF\"></label></div><div class=\"sensor\"><label>Zone 2 name<input type=\"text\" id=\"n1\" maxlength=\"24\" placeholder=\"Zone 2\"></label><label>BLE MAC 2<input type=\"text\" required id=\"m1\" placeholder=\"AA:BB:CC:DD:EE:FF\"></label></div></details></main>\n<footer><div id=\"error\" role=\"alert\"></div></footer>\n<script>let $=e=>document.querySelector(e),names=[\"Zone 1\",\"Zone 2\"],modes=[\"auto\",\"on\",\"off\"],fields={band:[\"Temperature hysteresis (+/- \\u00b0C)\",.1,2,.1],delay:[\"Time beyond threshold (min)\",0,60],timeout:[\"BLE timeout (min)\",1,120],run:[\"Emergency run time (min)\",1,240],rest:[\"Emergency off time (min)\",1,240]},base,rev=null,busy=!1,online=!1;function clock(e){return[Math.floor(e/3600),Math.floor(e/60)%60,e%60].map(e=>String(e).padStart(2,\"0\")).join(\":\")}function age(e){return null==e?\"never\":clock(e)+\" ago\"}function num(e,t,n,a,o=1){return\"<label>\"+t+'<input required type=number id=\"'+e+'\" min=\"'+n+'\" max=\"'+a+'\" step=\"'+o+'\"></label>'}for(let e in fields)$(\"details\").insertAdjacentHTML(\"beforeend\",num(e,...fields[e]));names.forEach((e,n)=>{let a=document.createElement(\"article\");$(\"section\").append(a),a.innerHTML=`<header><h2>${e}</h2><b></b></header><small>Relay ${n} \\u00b7 O${n+1}</small>\n<header><div><strong></strong><div class=\"source\"></div></div>${num(\"t\"+n,\"Target \\u00";
  if(req.query==="p=3")h="b0C\",5,30,.1)}</header>\n<p class=\"notice\"></p><small class=\"age\"></small><aside><header><span></span><time></time></header><progress max=\"1\"></progress></aside><small class=\"limits\"></small>\n<nav><button>Auto</button><button>Force ON</button><button>Force OFF</button><label>Override duration<select>${[15,30,60,120,240,480,720,1440].map(e=>\"<option \"+(120===e?\"selected\":\"\")+' value=\"'+60*e+'\">'+(e<60?e+\" min\":e/60+\" h\")+\"</option>\").join(\"\")}</select></label></nav>\n`,a.querySelectorAll(\"nav button\").forEach((e,t)=>e.onclick=()=>sync({zone:n,mode:modes[t],duration:+a.querySelector(\"select\").value}))});let items=[];for(let c of[\"t0\",\"t1\",\"m0\",\"m1\",\"n0\",\"n1\",...Object.keys(fields)]){let n=$(\"#\"+c),e=document.createElement(\"button\"),t=document.createElement(\"span\"),a=(t.className=\"pair\",n.after(t),t.append(n,e),e.textContent=\"Save\",e.disabled=!0,\"0\"===c[1]||\"1\"===c[1]?\"m\"===c[0]?\"mac\":\"n\"===c[0]?\"names\":\"target\":c),o=+c[1],r=\"target\"===a||\"band\"===a?10:1,s=e=>a===c?e[a]:e[a][o],l=()=>\"names\"===a?n.value.trim()||names[o]:\"mac\"===a?n.value.trim().toLowerCase().replaceAll(\"-\",\":\").replace(/^([a-f0-9]{2})([a-f0-9]{2})([a-f0-9]{2})([a-f0-9]{2})([a-f0-9]{2})([a-f0-9]{2})$/,\"$1:$2:$3:$4:$5:$6\"):\"\"===n.value?null:+n.value*r,i=()=>base&&l()!==s(base);n.oninput=()=>{$(\"#error\").textContent=\"\",controls()},e.setAttribute(\"aria-label\",\"Save \"+(\"t";
  if(req.query==="p=4")h="arget\"===a?names[o]+\" target\":\"names\"===a?names[o]+\" name\":\"mac\"===a?\"BLE MAC \"+(o+1):fields[a][0])),e.onclick=()=>{var e,t;n.reportValidity()&&i()&&(e=JSON.parse(JSON.stringify(base)),t=l(),\"mac\"!==a||/^([a-f0-9]{2}:){5}[a-f0-9]{2}$/.test(t)&&t!==e.mac[1-o]?(a===c?e[a]=t:e[a][o]=t,sync({cfg:e,rev:rev},c)):$(\"#error\").textContent=\"Use a valid, distinct MAC\")},items.push({id:c,e:n,b:e,read:s,f:r,changed:i})}function render(l,e){let i=l.cfg;for(var t of items){var n;t.id!==e&&base&&(t.changed()||document.activeElement===t.e)||(n=t.read(i),t.e.value=10===t.f?(n/10).toFixed(1):n)}rev=l.rev,base=i,$(\"#link\").textContent=l.ble?\"BLE scanning\":\"BLE unavailable\",$(\"#info\").textContent=l.fault||(l.ready?\"\":\"Enter both MAC addresses and save. Overrides operate real relays.\"),document.querySelectorAll(\"article\").forEach((t,e)=>{let n=e=>t.querySelector(e),a=l.zones[e],o=a.source,r=l.zones[o],s=o===e?\"ok\":0<=o?\"warn\":\"bad\";n(\"h2\").textContent=i.names[e],n(\"small\").textContent=(i.names[e]===names[e]?\"\":names[e]+\" \\u00b7 \")+\"Relay \"+e+\" \\u00b7 O\"+(e+1),n(\"b\").textContent=a.output?\"Pump on\":\"Pump off\",n(\"b\").className=a.output?\"on\":\"\",n(\"strong\").textContent=r?(r.temp/100).toFixed(1)+\" \\u00b0C\":\"\\u2014\",n(\"strong\").className=s,n(\".source\").textContent=o===e?\"\\u25cf Local sensor\":r?\"Backup \\u00b7 \"+i.names[o]:\"No reading\",n(\".notice\").className=";
  if(req.query==="p=5")h="\"notice \"+s,n(\".notice\").textContent=a.error||(o===e?\"\":r?\"Local sensor offline. Using \"+i.names[o]+\" \\u00b7 \"+age(r.age):-1===o?\"Emergency \\u00b7 \"+(\"auto\"===a.mode?i.run+\" min ON / \"+i.rest+\" min OFF\":\"Manual override active\"):-4===o?\"Unconfirmed MAC \\u00b7 Check sensor and address\":-2===o?\"Waiting for fresh data\":\"Sensor not configured\"),n(\".age\").textContent=\"Last local reading \\u00b7 \"+age(a.age),n(\"aside span\").textContent=a.action,n(\"time\").textContent=a.left?clock(a.left):\"\",n(\"progress\").value=a.total?1-a.left/a.total:0,n(\".limits\").textContent=\"On \\u2264 \"+((i.target[e]-i.band)/10).toFixed(1)+\" \\u00b0C \\u00b7 Off \\u2265 \"+((i.target[e]+i.band)/10).toFixed(1)+\" \\u00b0C \\u00b7 \"+i.delay+\" min\",t.querySelectorAll(\"nav button\").forEach((e,t)=>e.setAttribute(\"aria-pressed\",String(a.mode===modes[t])))})}function controls(){for(var e of items)e.b.disabled=!online||busy||!e.changed();document.querySelectorAll(\"nav button\").forEach(e=>e.disabled=!online||busy)}async function sync(t,e){if(busy)t&&($(\"#error\").textContent=\"Please retry\");else{busy=!0,t&&(document.querySelectorAll(\"input\").forEach(e=>e.disabled=!0),controls(),$(\"#error\").textContent=\"\");try{var n=await fetch(t?\"control\":\"status\",t?{method:\"POST\",headers:{\"X-Heating\":\"1\",\"Content-Type\":\"application/json\"},body:JSON.stringify(t),signal:AbortSignal.timeout(6e3)}:{cache";
  if(req.query==="p=6")h=":\"no-store\",signal:AbortSignal.timeout(6e3)}),a=await n.json();n.ok?(online=!0,t?.cfg&&($(\"#error\").textContent=\"Saved\"),render(a,e)):$(\"#error\").textContent=String(a)}catch(e){online=!1,$(\"#link\").textContent=\"OFFLINE \\u00b7 stale data\",t&&($(\"#error\").textContent=\"Command not confirmed. Check status.\")}finally{document.querySelectorAll(\"input\").forEach(e=>e.disabled=!1),busy=!1,controls()}}}controls(),sync(),setInterval(()=>sync(),2e3);\n</script></html>";
  if(req.query && req.query.slice(0,2)==="p=")r.headers[0][1]="text/plain; charset=utf-8";
  r.body=h;
  r.send();
}
load();
HTTPServer.registerEndpoint("heat",page);
HTTPServer.registerEndpoint("status",status);
HTTPServer.registerEndpoint("control",change);
BLE.Scanner.subscribe(receive);
Timer.set(1000,true,tick);
tick();
print("Heating: /script/"+Script.id+"/heat");
