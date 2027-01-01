// Shelly Heating Control v1.2.1
let C={names:["Zone 1","Zone 2"],mac:["",""],target:[180,200],band:2,delay:10,timeout:15,run:60,rest:60};let ready=false,fault="",rev=0,
retry=0;function sec(){return Math.floor(Shelly.getUptimeMs()/1e3)}function rng(e,t,n){
return typeof e==="number"&&e>=t&&e<=n&&e===Math.floor(e)}function mac(n){if(
typeof n!=="string"||n.length!==17||n==="00:00:00:00:00:00"||n==="ff:ff:ff:ff:ff:ff")return false;for(let t=0;t<17;t++){let e=n.slice(t,t+1)
if(t%3===2?e!==":":"0123456789abcdef".indexOf(e)<0)return false}return true}function check(n){if(!n||!n.mac||!n.target)return false;if(
n.names){for(let t=0;t<2;t++){let e=n.names[t];if(typeof e!=="string"||e.length<1||e.length>96)return false}}return(n.mac[0]===""||mac(
n.mac[0]))&&(n.mac[1]===""||mac(n.mac[1]))&&(n.mac[0]===""||n.mac[0]!==n.mac[1])&&rng(n.target[0],50,300)&&rng(n.target[1],50,300)&&rng(
n.band,1,20)&&rng(n.delay,0,60)&&rng(n.timeout,1,120)&&rng(n.run,1,240)&&rng(n.rest,1,240)}function zone(){return{humidity:null,
battery:null,ht:0,bt:0,temp:null,rx:-1,age:null,source:-3,since:-1,mode:"auto",until:0,left:0,total:0,action:"Setup",output:false,
want:false,busy:false,error:"",next:0}}let Z=[zone(),zone()],boot=sec();let seen=["",""];function load(){try{let e=Script.storage.getItem(
"heating1");if(!e)return;let t=JSON.parse(e);if(!t.names)t.names=C.names;if(check(t)){C=t;ready=true;for(let e=0;e<2;e++)seen[e
]=Script.storage.getItem("seen"+e);return}}catch(e){}fault="Invalid storage. Save both sensors again."}function save(n){
let e=JSON.stringify(n);Script.storage.setItem("heating1",e);if(Script.storage.getItem("heating1")!==e)return false;for(let t=0;t<2;t++){
let e=Z[t];if(C.mac[t]!==n.mac[t]){e.rx=-1;e.temp=null;e.humidity=null;e.battery=null;boot=sec()}if(C.target[t]!==n.target[t
]||C.band!==n.band||C.delay!==n.delay)e.since=-1}C=n;ready=true;rev++;fault="";return true}function receive(e,t){if(
e!==BLE.Scanner.SCAN_RESULT||!ready||!t||!t.addr||!t.service_data)return;let n=t.service_data["fcd2"];if(!n)return;let a=t.addr,o=a===C.mac[0]?0:a===C.mac[1]?1:-1;if(
o<0){a=a.toLowerCase();o=a===C.mac[0]?0:a===C.mac[1]?1:-1}if(o<0||typeof n!=="string"||n.length<2||(n.charCodeAt(0)&1)!==0)return;try{let r=BTHome.parseData(n);if(
!r)return;for(let n=0;n<r.length;n++){let e=r[n],t=Z[o];if(typeof e.val==="number"&&e.val>=0&&e.val<=100){if(e.objID===1){t.battery=e.val;
t.bt=sec()}if(e.objID===46||e.objID===3){t.humidity=e.val;t.ht=sec()}}if((e.objID===2||e.objID===69
)&&typeof e.val==="number"&&e.val>=-40&&e.val<=65){Z[o].temp=Math.round(e.val*100);Z[o].rx=sec();if(seen[o]!==a){seen[o]=a;try{
Script.storage.setItem("seen"+o,a)}catch(e){fault="Sensor confirmation not saved"}}}}}catch(e){}}function done(e,t,n,r){let a=Z[r];
a.poll=0;a.busy=false;a.error=t===0?"":"Relay command failed";a.next=sec()+(t===0?1:5)}function drive(e,t,n){let r=Z[e];r.want=t;if(r.busy||n<r.next
)return;if(r.output===t){r.error="";return}r.busy=true;Shelly.call("Switch.Set",{id:e,on:t},done,e)}function control(n,r){let a=Z[n],e=Z[1-n
];let t=!ready||!C.mac[n]?-3:seen[n]!==C.mac[n]?-4:a.rx>=0&&a.age<C.timeout*60?n:e.rx>=0&&e.age<C.timeout*60?1-n:r-boot<C.timeout*60?-2:-1;
if(t!==a.source){a.since=-1;a.source=t;a.phase=r}if(!a.poll||r>=a.poll||a.mode!=="auto"){a.poll=r+5;a.output=Shelly.getComponentStatus(n?"switch:1":"switch:0").output}a.left=0;a.total=0;a.want=a.output;
if(a.mode!=="auto"&&r>=a.until){a.mode="auto";a.since=-1}if(a.mode!=="auto"){a.action="Auto resumes in";a.left=a.until-r;a.total=a.duration;
drive(n,a.mode==="on",r);return}if(t===-3||t===-4){a.action=t===-3?"Setup required":"Waiting for first reading";drive(n,false,r);return}if(
t===-2){a.action="Waiting for BLE";a.total=C.timeout*60;a.left=a.total-(r-boot);drive(n,false,r);return}if(t===-1){let e=(r-a.phase)%((
C.run+C.rest)*60);let t=e<C.run*60;a.total=(t?C.run:C.rest)*60;a.left=a.total-(t?e:e-C.run*60);
a.action=t?"Switching off in":"Switching on in";drive(n,t,r);return}let o=Z[t].temp-C.target[n]*10;if(a.output?o>=C.band*10:o<=-C.band*10){
if(a.since<0||a.previous!==a.output){a.since=r;a.previous=a.output}a.action=a.output?"Switching off in":"Switching on in";a.total=C.delay*60
a.left=a.total-(r-a.since);if(a.left<=0){a.left=0;drive(n,!a.output,r)}}else{a.since=-1;a.action="Automatic control";a.error=""}}
let W={u:"",m:5,t:5},due=0,pending=false,last=0,history=[0,0,0,0];
function valid(w){
 if(!w||!rng(w.m,1,1440)||!rng(w.t,1,30)||typeof w.u!=="string")return false;
 let u=w.u;if(!u)return true;
 let a=u.slice(0,7)==="http://"?7:u.slice(0,8)==="https://"?8:0;
 if(!a||u.length<=a||u.length>384||"/?#:".indexOf(u.slice(a,a+1))>=0)return false;
 for(let i=a;i<u.length;i++){let c=u.charCodeAt(i);if(c<33||c>126||c===35||c===64||c===92)return false}
 return true
}
function pinged(r,e){pending=false;last=e||!r?-1:r.code;
 let k=last>=200&&last<300?0:2;
 let stamp=Shelly.getComponentStatus("sys").unixtime;
 history[k]=stamp>1600000000?stamp:-sec()-1;
 history[k+1]=last<0&&e<0?e:last}
function pulse(n){
 if(!W.u||pending||n<due||!ready||Z[0].busy||Z[1].busy)return;
 due=n+60*W.m;pending=true;
 try{Shelly.call("HTTP.GET",{url:W.u,timeout:W.t},pinged)}catch(e){pinged(null,1)}
}
function tick(){let n=sec();for(let t=0;t<2;t++){let e=Z[t];e.age=e.rx<0?null:n-e.rx;if(n-e.ht>=C.timeout*60)e.humidity=null;if(
n-e.bt>=C.timeout*60)e.battery=null}control(0,n);control(1,n);if(n>=retry){retry=n+30;if(!BLE.Scanner.isRunning())BLE.Scanner.start({
duration_ms:-1,active:false})}pulse(n)}function sendR(e,t,n){e.code=t;e.headers=[["Content-Type","application/json"],["Cache-Control","no-store"]];
e.body=JSON.stringify(n);e.send()}function status(e,t){sendR(t,200,{cfg:C,rev:rev,ready:ready,fault:fault,ble:BLE.Scanner.isRunning(),
zones:Z,watch:[!!W.u,W.m,W.t,last],beats:history})}function change(t,r){let n=false;for(let e=0;e<t.headers.length;e++){if(t.headers[e][0].toLowerCase()==="x-heating"&&t.headers[e][1
]==="1")n=true}if(t.method!=="POST"||!n){sendR(r,403,"POST with X-Heating: 1 required");return}try{let n=JSON.parse(t.body);if(
n&&n.readWatch===true){sendR(r,200,{url:W.u,rev:rev});return}
else if(n&&n.watch){
 if(n.rev!==rev||pending){sendR(r,409,"Reload or retry");return}
 let w=n.watch;if(w.u===null)w.u=W.u;
 if(!valid(w)){sendR(r,400,"Invalid watchdog");return}
 let b=JSON.stringify({u:w.u,m:w.m,t:w.t});
 Script.storage.setItem("wd",b);
 if(Script.storage.getItem("wd")!==b){sendR(r,500,"Storage failure");return}
 if(w.u!==W.u){history=[0,0,0,0];last=0}
 W=JSON.parse(b);rev++;due=0
}else if(n&&n.cfg&&check(n.cfg)){if(n.rev!==rev){sendR(r,409,"Settings changed. Reload first.");return}let e=n.cfg;let t={names:e.names?[e.names[0],
e.names[1]]:C.names,mac:[e.mac[0],e.mac[1]],target:[e.target[0],e.target[1]],band:e.band,delay:e.delay,timeout:e.timeout,run:e.run,
rest:e.rest};if(!ready||JSON.stringify(t)!==JSON.stringify(C)){if(!save(t)){sendR(r,500,"Storage failure");return}}}else if(n&&rng(n.zone,0,
1)&&(n.mode==="auto"||(n.mode==="on"||n.mode==="off")&&rng(n.duration,1,86400))){let e=Z[n.zone];e.poll=0;e.mode=n.mode;e.since=-1;e.next=0;if(
n.mode!=="auto"){e.duration=n.duration;e.until=sec()+n.duration}}else{sendR(r,400,"Invalid settings or command");return}}catch(e){sendR(r,
400,"Check JSON and storage");return}tick();status(t,r)}

function page(req,r){
r.code=200;
r.headers=[["Content-Type","text/html; charset=utf-8"],["Cache-Control","no-store"],["X-Frame-Options","DENY"]];
let q=req.query,h="<!doctype html><title>Heating v1.2.1</title><p>Loading...</p><script>(async()=>{let h='';for(let i=0;i<9;i++){let r=await fetch('heat?p='+i);if(!r.ok)throw 0;h+=await r.text()}let a=new Blob([Uint8Array.from(atob(h),c=>c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip'));let html=await new Response(a).text();document.open();document.write(html);document.close()})().catch(()=>document.querySelector('p').textContent='Use a current browser and reload')</script>";
if(q==="p=0")h="H4sIAAAAAAACE61a63LbRpb+r6eAO4oNhCAIUFeDhFiOYley5dip2NnZWkVTaQJNEREIcICGaA7Fqn2IfZf9v4+yT7Lf6QsvsuRkdueHKVxOn+5z/86Bh8+yKpXLuXCmclZcDOnXKXh5kzBRsovhTEjupFNeN0ImrJWT7rl9WvKZSNhdLhbzqpbMSatSihJUizyT0yQTd3kquurGz8tc5rzoNikvRBKBhcxlIS4+TEVRLJ3vBZd5eeNcgkVdFc5dFPSDaNjTRAfDRi7p7zercfWp2+R/B208rupM1F08WY+rbLka8/T2pq7aMou/EtmkPzkZpFVR1fFX0fnR6TEfTMA8jk7mn5xm2Ugx67b5YMbrm7yMIzFzeCurwZxnGTEPnag//4TXn7QA8cuzEPfrRqQyr8pVljfzgi/jmzrPBvTTBUM8kaKLTdtZ2cS1mEMql9h2J7n0Z3kJdi7+uFEYfu0fEUfPjya15w1u+DyOTuef1ryWeVoIP4OG86LZlWoxzaUYGLFrnuVtE0fnOJU9dD9URyaJurICQ4iwngoOer/gY1H4Jb/bHH1SiE8DXuQ3ZRd8Z02cwniiHvzeNjKfLLvGnHEz5zDjWMiFEKU6KM45oNXdRY07+llPI3/aXxltkorDdTPjRbEyJjiJTl+ena8bWLe8WZElyIwiPqbz2xONiyq9HRRC4hhd2paE6pIQ41bKqoQXzVvpN6KA";
if(q==="p=1")h="FRSTOC+nos6lsbS9swp5CeZaX3H4QHHq1WceYzdq2hlkWdqt0rZuwH5e5aQhQ6SlWIj8Zirj0zBUKomjNXTsGAp7DjKEQ/60FTw6hlhEesXrnHfntWgakSWybsX1niuH4elZKoyA2gWeWhePxaSqxcpajv3aP4uOfuUhM0eOoWk+LkS2qki7chkHJ+uNZ/iTqoJ4q10PolMqra9MGIT2wRUljUSKT/LavIvo5U6UzaqyUs6zHj8WnPv2UL5r9UWro/BzfQXQ6S6nyUScpBMb5i/7x/3wFES31uvC87OTk6N1sOB1udpQnRyF4ToY88z/StR1Vds3POq/PArXvMkzsb9NODmZnA92rblJHGTZh75FR1/P6+qGjGOVg5AfTI2zYD1PKdy6Zuv++enJy5O1cbs9zxpXRbY2ltk7wSPea+T5bPncRuapisyDYM7zej8RUFyfbNNHISYyptS1VrTWofcc8/x0nEZ7jmnPd072OyKD7SzeOt/eyc9x9tCa8Kx/Hp5nA+ud0aBqZZGXIi6rUhhuu+54dr7Z5CmnJJKHfmSSrKNzo6MiYKXDd4D8bFJ+dBLulYDobKugOHyUiaM1u6F5KLlJJJmY8LaQ633/Ozo6Tk9DpNKd/NhXbt+IEsv+KUXn5YOiEzoq8jbFFOedxRHVyKrIM+crcQz7RNayGwJVWfqr6k7Uk6Ja6ErAy+UCCVjs6gybrnerzh+f";
if(q==="p=2")h="/UidTuU4bRhFrYnifu94Y4Fdqx6ZbGoStnXEM1OpjCuL8m4bQ6GKXFuf+qhPLxWFI2a6tiCnO1STd+CCBRRnR+OTSFMHEH+TQbKjsB+uhz2DV4YznpfAVMpD8Df6I7wDiuHYybOEwetv2QXel4Q4ypthb3yB94ZTlt8pqrycVMBSPdxfDA02we3myqAIvNOZ5eIDiiu4NaAxTxSvtOBNkzDtZ2CoFH/x7wg6J1I4b6jCy1HhxSi+mNq/DJkDYxeivAHiY/1j5sCmqZgi64g6YZoDnVBzNIy/ffva+fHVpRM9wrYWf2vzWmSK/yx8wPDVq/jbb+PLy/i77+LXr+M3b3Z4ay38gTj9L4oT/Qlx+k+K0/9DcaJ/WJzexoQ95UwHQ10Ltj6gcgg2qgCsGdA1oPhmsaEFgE7rfC4vgK2cw0QkFwD97QwFKPhbK+rlBxU1Ve0Kzyf1NMmVNZ1vhb72Z1Wm3lAs4XlV0s9kgjeTXBRZkyCxI6VfsY+IbFFz2dbIjhQ7qIN547idXtf5tQ3DcXjpMT+I/D5+rgF1KTFgWT4TzlgsqzJz5BRrSEsO5S5Qh/5peO1LkKAkgJh0bu4sSeRHfdDUbYn3r2eivhFlunRwryi3ZP1jIhON3KODKI/Qrf0xbwSo75KyLQp/3DbL5FnkVyXVJVwNJm2pog1eB/gKFa5qAdHLqx+5nAbIjqTX3hGyiefvPToNva9P";
if(q==="p=3")h="Q1/g5zqY8bkLu3yQNcITTFBIsg8SNcbt+yxknhf8DvTpsph5682O/EZs93PofEkiRqwUSMsstufpMBBWbLusbGeu8KVf+tyvksgyYMadWUd2XhhX3riv8mksHKPUkde96IjOC0RLXtJ1qa75J7rmdA2jz+mmws3GpV8Ax9Qu+aBAuXa013iHLjM+zrwgLxs48Kvsd07w6PuPP751mUa1osyYr08eBIFeeyWuUcaUxwagec3TqYv3pZdcrGgbnmz8PK2RcsXrQtCdy0zxZt4A25t0ie35fI59XO75HEcpRU0nSH7bZvD+xeFKIMHjYkgJeTcpq4bn4mfyZudwVa61r58573HTiagqKIKD4U4WxyrVElHSNhe7Caxq61Rsw5l+wQxKYJJ1Sp99RCmEnCaomH/iH4WIKW+9OdXBcG65lRVkVtzmtibZVyhkTJ/n+3aWZ8BezlDMQKl+bF69+JZTa/b5u30VWKbwTtpMSz1UsHpbC9EYqEql/lDYXVC3r/5YEougtWOpKmIf4dLw29uxyGe5bLabHgyBCWAohcIuXiFvwWL6xj58U0HDzvt3T71482b7RnvxewQXEIlwshY5Dn4z1KADlrmKlAEQ1MhElD784/PQP8N1dHy8DXI2rOYqEFnHBWGiglYzERkinHmdF84dL1pBIXQafkOhdvGi44rhaTgSHRV2LKYMguspyNmwp1leMJsoGDmBOdm2";
if(q==="p=4")h="ppA+Dn6Dd+/l/VdF4bJt3woeO9EkEU0CnVda5Olt4uKuWZapu/p7RbhcVYVYlYYriVxudBJ3HmzhGgHBW0m29ry1Cr4/HfuIQh2Bf+EynWbVjYpC8m/KR4vGOLa+vamqjFm3qG733qHzM/daK7/8/NZkO8Wopey1pGJqeoyTr/dQwdE5YAHVwLQCgBUShFQFnWYOaJdOBZTEJrxoBLM2nEo5j3u9bSI8MEG8mKGE/kAzBVDulDE4i7e2NBI0PyMNo15tK16jCI9ABgVcXBaC16iZwoEsjqwc03AEDvCeei4AHgpHoQNH1VsH7rdEeqEuPYd9CI1C/TSyC0g3ByYOtE7G7OIDvxPOYqN6ExO/eYMDyrSL7Lu8lstECe4v2gSW/Qqq9PzFTF/P6Frqa0nXY309ZoZFUSHss6QbDQ44eZizqVf0Rhnd9VYHTj5xn+35TYWcfX9vTnB/T6U6UcX6/t7wTBI89HSVGxw4izZANcjel8VSDU7wSKLrPnDoGHXCFzyXzkTQhizVCJ35q5mQ0yqL2U/vP3xkvk5STbxi/9Y1aB6RS3jpUk9fuh9RMfEIJQWBo4Ki93uD4AKiqLJl/GLF6BBKLhbTMdYv/Ca/KXkRv0I7Jj+o68CY3AV+CClk9Cm5OWUdEE+XHpNe6qC6vb/nEO/umRL6/p4KdzVxeNDWBZ6xRiEM5gFhVQs0QHqh0Z63gm6016oF9/cb";
if(q==="p=5")h="5x0YXYLpYFeByuLrA2edkiQrsqlGpF5ACPjSDoXJM1vkGBhNu+bPggzn2I4kYGBitN243sH6YN/IpaxubhCVG2cYHGwcBCUB7bTLpZ9aD+HS2Nth//Mf/8mM2rKEy2E4YpcEjXaP4/z3fzntXME/JOUul92IcFPD4lIsnO8AHcD9m4hsEMjqbUVjbIPVWC67P3wkL3bMjhlWgh8YpbSZDd4J9gKSclkn7TAPrvH9x48/gSolYTfIqAAQda4WLQIH8XLtiQKyq/Skcu8Kwu2o3zq1jT/lzlstrgcHi/Fe7jZe3ibW0AGkmG0caDEDaxrn/ysvFA5wvfv7Zwv52dNtNGFZiwjbOMr9/ea2oXuvTRgzdGQdCjXaqvdXRTKKf+392uvBWRoJAuxGGoe34CaYVo0keGe9lVzky272mrKpwyn15pmjNFzV6u8HYsoG+tzksAeOLmTwaF8ltnjV+rO4Ax0ozfgS19KUq7XPFhmDpXSyUhPz5Op6YO2WwmxXTIZIAJKywIyuZnRV0hU6S4Kt78e/owYGt2LZuAb+XnsKqpYqG5Iz+OJJ1GrLsy+fJCFABQKeuHhF5e+d+kpDYynA54BPoB5XgoPFuqWPpk/sK5FyPcNDO7dKnoXUhMCs6VV0jaQQ2esRm+nLkC55Cq8utw8UMscjqWAqOhIP/UaH1vlofs1TUHOwpN5RXY+iMI78grpUTpxG4opfx/Rz";
if(q==="p=6")h="VV37jfJiw1mRl3t+fH+vXoE0Vud5hEQF8ELUl2jscAfPppZcYaAuTIUOyz5ze391r3h3EnZfXq/6a+//fXPY89lhFB/248Oj+PA4PjyJD0+ZB8hHJUufckSlK+6Yu29qP1ciUxv6/DliGkm8cOkOnc9+angyKJi/kxJg10bIVxLKgD8J6oVy3lXABNKrMo/MtWudkVUp8po15Z4Ftq/pku1ontnZCFhWnciLTeMGY4bo3fx9YLm6A4xB3EGwh/nm+fOcfgCf/+XD+3fojmsYT13qgpZPllopFBwQ01dneKZ8a9+Ksbc6We/cH5rcI8FeYoEATIeLdqvrkbt1wERaF0ykr/NGOrmJ1WQgxr81So8XP139GmGTkk/oDCUvlaQYwHRfJZNg3jZTd5VnceoTrh4r3jyLC38S13465eWNyOJ8vdP/1whghHOOEDZ5/aoCIvfR0FZl1sDqmbhO8mCh66WhuH0l/er2Eu98nBU3+L00lGMkkwaUJIjC0A/keMtRyJo2TakvUzXO1N4drp5ZTzj7seVUB2k0tLt87yCmGAkqI5R0V3vocrABius97KKcQ6/YB4H5Fg55OwCnKkcMrrrBN7ugpirtLqDqRrFiMbCFIZkNbF1IjKrXWuRF80Bi2uR1qZKohQQQ8HNUgNyI56MNJKCmiv0FCI9wOWoMQZx5hQaJksV3Ji1bVJPCcHBGVYsogiRBCOVUnoqo";
if(q==="p=7")h="ciCDPCPXfv5cpxEqDtqhKGNuagmHW93ZWgL9yUDgtVsmUqnGTaluCCN5FCqKycgte5GCRW/yT2CIIC+9NRlAaw0m0rrUJnj+fAM2d3D9gM6VpD4pUY2+99UIxyyETiZNystSo2263cFwTK1WI/GHq9XnFkiSKzmWyvAaKYwrOVUJimeZ+pbaOChEToM0GDi21W+cSg00BcyARq2mBgqA1fMfH6OqUrKZMG17aTi4nUyVVN4emb5yHJYaaxptoVbyQI+AUC7tc9TAIqn0zACNbRwOk2rE6AsnZKKQG6D5n/YfqCANdJIGV7xW05EHFO6WhCLHXJKm7DXSu5lo0cRBz7lYR2wfv4d7CyR52mL8gD0P0MSgUo3YT+1sju4Tp9VX6J3tgi1g2ZIrSkWhB2QP+NYjtw7oUxJ8cM8J7bHCS6z/te2H0fE+l+1mBT03mn4Yv1rRWH+SThyF+x3zWSGu4ZA8vW3nG7V0rA4JfbyryFvoW5PaNzDjt92NzUgOC4t9kn3NqYoC7zWHUTvvHoV0SNPowPmloXyxe44do3VoXFwH+PXibgRe8Jvt+HtD5eoBP5XvgOY6ozSo21IPnZz375ye4k/jc/vszRuo+EdetjhRZadjOpcgXXWP9Va/lMiUk7yeIRVSwJkNL2liYgWh0DOByOJuXy/cTYMT+izgZFxybPlBL4LWHMX6BlUF5WJAOa9JHgtKMcPrBtBj";
if(q==="p=8")h="T8N6cM6DqZl9jqy/xGper75Uu9vXcK2vmd8AxT7KZayHpFsmm0fbdVsXoFXPtqueP99cDqOTESuqhXV/Mtyj9bRQrmB8bd/aXFmbVqtxqaO7gwfuxRWYICLqfz97Tf8VYKS/JegbzxzIDmPtSA+0spK8GEVdTdgzD+JQnd9MZx+I8L7Ekfv902NyPSQhDTCRbrppQD2B96C4bON6k3YmE83i5CGLzp9lQR6txmJmturLf3hA+gimNv85h/lmUqDjCU5tx6UeDUG3cG4L0lfo2jfN1w4wub+n70/okfXnJ2rNdS3d1H6xrf0i2GGyWWEYiC0AGHyhij0qsyB5H+fsrR/M7hRUpsJHPb+ikIAfT+LknwoBIECDlHqJUBXAeyv9yS30aeEXjqoaoadPGXo7TZD/dKvkDWhAoWDT3iQQpcjOAmMUES7bBm4y+mePBR+0NOjUvzQTFEfeOl6lEBdwsay6DZQBHPRHSwhnaNlKOz9EK3k7cu1XzdCHvIQp7+/xV7UP3pfMRl0jMq9vGhIOez/dDNlo8PTIkL5gbr6mPgUAGYrM2x/evbYBCwMUQtcB/4sOdVnNZlRVNkWC6k9gq44yY0CfVHMoqViu/u/+Bdhjvw3vNNvr9Y7TqVjAHyHtzN+lrnez5zTPMhplG7pIHO/EZlXe5U0+zgtUIB26yRcWDw6GPfPNf9hT/7P3fwEDyVVz6SsAAA==";
if(req.query && req.query.slice(0,2)==="p=")r.headers[0][1]="text/plain; charset=utf-8";
r.body=h;
r.send();
}
load();
try{let b=Script.storage.getItem("wd");if(b){let w=JSON.parse(b);if(valid(w))W=w;else fault="Invalid watchdog"}}catch(e){fault="Watchdog storage error"}
HTTPServer.registerEndpoint("heat",page);
HTTPServer.registerEndpoint("status",status);
HTTPServer.registerEndpoint("control",change);
BLE.Scanner.subscribe(receive);
Timer.set(1000,true,tick);
tick();
print("Heating v1.2.1: /script/"+Script.id+"/heat");
