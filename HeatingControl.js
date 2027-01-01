// Shelly Heating Control v1.2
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
let W={u:"",m:5,t:5},due=0,pending=false,last=0;
function valid(w){
 if(!w||!rng(w.m,1,1440)||!rng(w.t,1,30)||typeof w.u!=="string")return false;
 let u=w.u;if(!u)return true;
 let a=u.slice(0,7)==="http://"?7:u.slice(0,8)==="https://"?8:0;
 if(!a||u.length<=a||u.length>384||"/?#:".indexOf(u.slice(a,a+1))>=0)return false;
 for(let i=a;i<u.length;i++){let c=u.charCodeAt(i);if(c<33||c>126||c===35||c===64||c===92)return false}
 return true
}
function pinged(r,e){pending=false;last=e||!r?-1:r.code}
function pulse(n){
 if(!W.u||pending||n<due||!ready||Z[0].busy||Z[1].busy)return;
 due=n+60*W.m;pending=true;
 try{Shelly.call("HTTP.GET",{url:W.u,timeout:W.t},pinged)}catch(e){pinged(null,1)}
}
function tick(){let n=sec();for(let t=0;t<2;t++){let e=Z[t];e.age=e.rx<0?null:n-e.rx;if(n-e.ht>=C.timeout*60)e.humidity=null;if(
n-e.bt>=C.timeout*60)e.battery=null}control(0,n);control(1,n);if(n>=retry){retry=n+30;if(!BLE.Scanner.isRunning())BLE.Scanner.start({
duration_ms:-1,active:false})}pulse(n)}function sendR(e,t,n){e.code=t;e.headers=[["Content-Type","application/json"],["Cache-Control","no-store"]];
e.body=JSON.stringify(n);e.send()}function status(e,t){sendR(t,200,{cfg:C,rev:rev,ready:ready,fault:fault,ble:BLE.Scanner.isRunning(),
zones:Z,watch:[!!W.u,W.m,W.t,last]})}function change(t,r){let n=false;for(let e=0;e<t.headers.length;e++){if(t.headers[e][0].toLowerCase()==="x-heating"&&t.headers[e][1
]==="1")n=true}if(t.method!=="POST"||!n){sendR(r,403,"POST with X-Heating: 1 required");return}try{let n=JSON.parse(t.body);if(
n&&n.watch){
 if(n.rev!==rev||pending){sendR(r,409,"Reload or retry");return}
 let w=n.watch;if(w.u===null)w.u=W.u;
 if(!valid(w)){sendR(r,400,"Invalid watchdog");return}
 let b=JSON.stringify({u:w.u,m:w.m,t:w.t});
 Script.storage.setItem("wd",b);
 if(Script.storage.getItem("wd")!==b){sendR(r,500,"Storage failure");return}
 W=JSON.parse(b);rev++;due=0;last=0
}else if(n&&n.cfg&&check(n.cfg)){if(n.rev!==rev){sendR(r,409,"Settings changed. Reload first.");return}let e=n.cfg;let t={names:e.names?[e.names[0],
e.names[1]]:C.names,mac:[e.mac[0],e.mac[1]],target:[e.target[0],e.target[1]],band:e.band,delay:e.delay,timeout:e.timeout,run:e.run,
rest:e.rest};if(!ready||JSON.stringify(t)!==JSON.stringify(C)){if(!save(t)){sendR(r,500,"Storage failure");return}}}else if(n&&rng(n.zone,0,
1)&&(n.mode==="auto"||(n.mode==="on"||n.mode==="off")&&rng(n.duration,1,86400))){let e=Z[n.zone];e.poll=0;e.mode=n.mode;e.since=-1;e.next=0;if(
n.mode!=="auto"){e.duration=n.duration;e.until=sec()+n.duration}}else{sendR(r,400,"Invalid settings or command");return}}catch(e){sendR(r,
400,"Check JSON and storage");return}tick();status(t,r)}

function page(req,r){
r.code=200;
r.headers=[["Content-Type","text/html; charset=utf-8"],["Cache-Control","no-store"],["X-Frame-Options","DENY"]];
let q=req.query,h="<!doctype html><title>Heating v1.2</title><p>Loading...</p><script>(async()=>{let h='';for(let i=0;i<9;i++){let r=await fetch('heat?p='+i);if(!r.ok)throw 0;h+=await r.text()}let a=new Blob([Uint8Array.from(atob(h),c=>c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip'));let html=await new Response(a).text();document.open();document.write(html);document.close()})().catch(()=>document.querySelector('p').textContent='Use a current browser and reload')</script>";
if(q==="p=0")h="H4sIAAAAAAACE61a/3LbRpL+X08BTxQbCEEQoERJBgmxHMeu7JZjpyLn9upkbWUIDEXYIMAFBqK5FKruWe4l9v99lHuS+3pmwF+WnOzdVcnkANPT09M/vu4eevQkKWK5WghrJufZ5Yg+rYzntxETObsczYXkVjzjZSVkxGo57V60b3M+FxG7S8VyUZSSWXGRS5GDapkmchYl4i6NRVc9uGmeypRn3SrmmYgCsJCpzMTl1Uxk2cr6UXCZ5rfWS7Aoi8y6C7z+qKdJjkaVXNH3d+tJ8blbpX8HZTgpykSUXbxpJkWyWk94/Om2LOo8Cb8RybQ/HQzjIivK8Jvg4uTslA+nYB0Gg8Vnq1pVUsy7dTqc8/I2zcNAzC1ey2K44ElCzH0r6C8+Y/qzFj98fu7jualELNMiXydptcj4Krwt02RIH10wxBsputi0nudVWIoFzmQT2+40le48zcHOxpcd+P637glxdNxgWjrO8JYvwuBs8bnhpUzjTLgJ9Jtm1e6plrNUiqE5dsmTtK7C4AJStUL3fSUynagrCzDEEZqZ4KB3Mz4RmZvzu43o00x8HvIsvc274DuvwhimE+XwY13JdLrqGmOG1YLDiBMhl0LkSlDIOaTV3WWJJ/poZoE766+NNknFflPNeZatjQkGwdnz84umgm3z2zVZgswowlOSv5VokhXxp2EmJMTo0rZ0qC4dYlJLWeTwoUUt3Upk";
if(q==="p=1")h="sIJiEqb5TJSpNJZun1qFPAdzra/QP1CcmvrCY9qNqnqOs6zareK6rMB+UaSkIUOkT7EU6e1Mhme+r1QSBg10bBmKVg4yhEX+tD14cIpjEek1L1PeXZSiqkQSybIWN3uu7Ptn57EwB9Qu8Ni6cCKmRSnWreXYh/55cPKB+8yIHELTfJKJZF2QduUq9AbNxjPcaVHgeOtdDyIpldbXJgz89sU1QUYkxWd5Y+YCmtyJsnmRF8p5mslDwblvD+W7rb5odeB/qS8POt3lNJ2KQTxtw/x5/7Tvn4HoU+t1/sX5YHDSeEte5usN1eDE9xtvwhP3G1GWRdnO8KD//MRveJUmYn8bfzqYXgx3rbkBDrLsoW+R6M2iLG7JOK1yEPLDmXEWrOcxhVvXbN2/OBs8HzTG7fY8a1JkSWMssyfBA95rzvPF8kUbmWcqMo+8BU/LfSCguB5s4SMTUxkSdDWKtnXoPce8OJvEwZ5jtvJdkP1OyGA7i7fOtyf5BWT3WxOe9y/8i2TYemcwLGqZpbkI8yIXhtuuO55fbDZ5zCmJ5NCPDMhaGhstFQFrHb5D4LOB/GDg76WA4HyroNB/kImlNbuhOTy5AZJETHmdyWbf/05OTuMzH1C6g4995faVyLHs/yXpPD9IOr6lIm+TTCHvPAwoRxZZmljfiFPYJ2gtuyFQmaW/Lu5EOc2Kpc4EPF8tAcBiV2fYtNnNOr8v+4mS";
if(q==="p=2")h="TmGcNoyi1kRhv3e6scCuVU8MmhrAbh3x3GQq48oiv9vGkK8it81PfeSn54rCEnOdW4DpFuXknXKhLSjOTyaDQFN7OP4GQZITv+83o56pV0ZznuaoqJSH4Dv4erWD+dHESpOIwec/sUvM5lRv5Lej3uQS84ZPkt4pqjSfFqijeni+HJnKBI+bkakhMKdx5fIKqRXcKtCYN4pXnPGqipj2MjBUar/8D4ScFagab6SCy1LBxSi6mNo/95kFU2civ0W1x/qnzIJFYzED5ogyYpoDSag5Gsbfv3ll/fTipRU8wLYUf6vTUiSK/9w/YPjiRfj99+HLl+EPP4SvXoWvX+/w1lr4neP0v3qc4A8cp//ocfq/e5zgXz5Ob2PCnnKlo5HOBFsfUAiCjQoU1QyVNcrwzWJDi/I5LtOFvERlZR1HIrpEwV/PkX68v9WiXF2pmClKWzguqaeKrlvTue2hb9x5kagZiiS8L3L6mE4xM01FllQRYB2Afs3eI65FyWVdAhspcpAF08qyO72u9aH2/Yn/0mGuF7h9fNyg0CVYwLJ0LqyJWBV5YskZ1pCWLEIuUPvumX/jSpAgIYCYdG6eWpLADfqgKesc86/morwVebyy8Kwot2T9UyITldyjw1EeoGvcCa8EqO+ivM4yd1JXq+hJ4BY5ZSWMhtM6V9EGr0PxChWuS4Gj59c/cTnzgI2k194JsMRx916d+c63Z74r";
if(q==="p=3")h="8HHjzfnChl2uZInwBBOkkeRKIsPYfZf5zHG8j6g9bRYyp9nsyG/Fdj+L5IsiMWa5ACizsJWnw0BYsO2yvJ7bwpVu7nK3iIKWATPuzDqy88y48sZ9lU9j4QSJjrzuWUd0niFa0pzGuRrzzzTmNIbRF/RQ4GHj0s9QxZQ2+aBAsra01zjHNjM+zhwvzSs48IvkI6fi6Mf3P72xma5pRZ4wV0vueZ5eey1ukMSUx3qgecXjmY353Iku17QNjzZ+HpcAXPEqE/RkM5O6mTPE9gYusT1fLLCPzR2XQ5RclCRB9NsWv/uXx2sBeMdgRIC8C8qq3bn8hbzZOl7njfb1c+sdHjoB5QRFcDTaQXGsUg0RgbYZ7AJYUZex2IYzfYIZlMAk6+Que49EiHOaoGLuwD3xEVNOs5HqaLRoueUFzqy4LdqM1E4hjTEtz4/1PE1QeVkjMQel+mhx9fJ7To3Zl3P7KmiZwjtpM33qkSqqt5kQbYHKVOqLwu6Sen311ZK09bN2LJVF2lcYGn57O2bpPJXVdtOjESoCGErVYJcvgFuwmH5oX74uoGHr3dvHJl6/3s5oL36H4EI9IqykBsbBb0a65IBlrgNlAAQ1kIjgwz298N1zjIPT022Qs1GxUIHIOjYIIxW0molIEOHM6Tyz7nhWCwqhM/87CrXLZx1bjM78seiosGMhIQjGM5CzUU+zvGQtUDByAiPZNqeQPo5+";
if(q==="p=4")h="g3fv4f6LLLPZtmsFj51okogmgb4rztL4U2TjqVrlsb3+e0FVucoKoUoN1xJYbnQSdg62sM0BwVudrHGcRgXfH459RKGOwL9wGc+S4lZFIfk34dGyMo6tT/rrL28MgqnJmhBpRQnSdA2Db/cy/ckFUj3ltbhASSokCCmzWdUCxVo8Ezg4m/KsEqy1y0zKRdjrbcHtyATmco60+Ce6JQDlTmqCAzhNSyNB8wugFTlom8UqRXgCMhzq8mUmeIk8KCycxZKFZVoIz0INp94LFASZpTK+pXKoBZdaATKo706hc6ovoVK6gvNIN0fGt7VOJuzyit8Ja7lRp/Hz35zhEaHnMvkhLeUqUgd3l3UEa30DVTrucq7HcxpLPZY0nujxBLh6tKzhNFPgb6WcZp1ObbzS6osi9t//+V+bP+ZgRvuH7TTDTZbIkJSt62WNDbHPjSMysFRm1SxbCenuYxjrSroiDkfLyZ7Hro8sYlhHrQQe8uzchpQWxHqynHtoPYpS/hvPFPrZzv39k6X84q2jM6VeVtMxWj+4v988VvTs1BFjhu7p0/rJFyeGSBKNPm3f+6taNg4/9D70ep6EV9g1SZCLJVkfD96sqCQlOgeVUbGkFt6KyXBrUrguAR2PSs6X7Q3sK/JBi5PDoo378f37n62iVN9XxJQN9VnACH86pFHluModwnUd1l9YaUwVRli787ADjSk9uhJjaUK6cdky";
if(q==="p=5")h="Yc5Ro/1H3SlG1zcbe8Yw5zWTPpxfUmU5p9GcRjmNUH1Tan83+Qg/8D6JVWWbEuHGUek8V97FOrHjikczewthrnyUhJIOCHhkY4oyx1t1i02NO0oMj0+hOFuCQ1sP5C4KY7GvXoodhpdtZx898alQg9Li6+Dm/h4Jy4zHbK6HPg15DITPty9U9YJXUqVyVG0OarIOrXPRIJi3oOZgSfW1Go8DPwzcjCp5TpzG4prfhPRxXdy4OuAMZ0We73n9/b2aAmmo5HmAxJPFm2IpypcofvGEOKC2ReWJLkyFKrR9Z/f+al/z7tTvPr9Z9xvn//xw3HPZcRAe98Pjk/D4NDwehMdnzEFahJxGSu2JHfP0Xemm6shUqj99CgRAuGU2PaE63IeMR8OFuTsAArtWQr6QUAb8SVC9mPKuAnqcXsEmcveudcatSpGRW1PuWWA7TUO2o3nW9o9gWXQCJzTFLYzpo75195Pv+g5pAXGHgx2i09OnKX2gxPjz1bu36CBKGE8NK9VWpNOVVgoFB47pKhmeKN/at2LorAfNzvOxQSUJ9hILBEoZuGi3uBnbWweMZOuCkXQ1osTT21B1TyH+NW7sOOGjFvi1Ei1cuZTtZIp+hRSDUsZVYOIt6mpmr9MkjF2qPSaKN0/CzJ2GpRvPeH4rkjBtdnqkEgGMcE4RwiYLXBeoWlwU/Wg0K1g9ETdR6inc04Ct8hMh2V4GbHOF";
if(q==="p=6")h="fqfUrMnu76k7jFR/eH+fwix3UBE+HWe9yXhFPt4H03CTOoYtmEbzYYulkREP0KwyanWgLGL3KlfAY/3zH+Q5dI6RP96UFVMUB1RN0vsxU/AP5KRijf2Fp+ruCbgM9VSLAoUXBdgPBsoobym8hlpgQIXf5HWS0rEyhKO8MB9KL03IHZ4+1aFHgKqNQCizwV8OU9y1+AtNSU9g2s4jyrA8sWPCWmFOHviKYjq2817gExK9Tj+DIQIjdxpStVKx6suj2CX1qMuyfQWlHk6iQ6uKeQ4IuIXK6bFGoQvd0EmZWq0u0Q5Xq+tZyJgqCVdjhtU6o04KOVPhypNE/fZSWYBlqwIoeFbbHFRWoa5ABBSMMrCk8qzykHQevnhRwLrpSbfVt4TXml42J7B/4L6GQ1gqxakZRubgnm4akTza98gIWVToLqP4xEJ/FBVjRr+I4EwTDnOjXZj1D1QQexqywBXTqp86oLC3JOT9ZkiaascAO9MDU4+iO2PWEdvX7+C4ApBHW0wO2HMPVTFwe8x+rucL1LaQVo9QmbcLtul7S64oFYVuqQ/4lmO79OjqGd61516tWGikQ/ah7vvB6T6X7WYZvTeaPoxMrWisH8RT600Rw/zmIjIs4ZA8/lQvNmrptDqkXPy2IG+hu2m1r2ca9t2NTROPhdk+yb7mFL7Ce40wauddUUiHdH/lWb9WhAS7cuwYrUMXTKWHTyfsBuAF";
if(q==="p=7")h="v9lemG2obH0lSMnMo05wHHtlnes2Fa211VP86cKtfff6NVT8E89rSFS0/bRGCQBR91Rv9WsODJym5RwgRwFnNnxJ/Vh7EAo9E4gs7Pb1wl2Am9JFopVwybHllV4ErVmK9W1dAu6cIaFZFT0UlAI9zrBCIt7TsL5q497M3JaMW38J1Q2f+mXL3k7Dtb5lboWa7kEuE32tsmWyebVdt3UBWvVku+rp081wFAzGLCuWrfuT4Q6T7BuO3JApVzC+tm9trqxNq9UFi6Vr5QP34iq1EhE1r19M00+HY337qB8cI1B7fdNeAoBWFpJn46CrCXvmRegr+c19zsER3uUQud8/OyXXAwjpcgtw0409qpCdg7SxjesN7EynmsXgkEXnj7Igj1ZNt7mNceW/fKXyQIVpfsxnrrkH1vEEp24vWBy6NtkWN9uSdY2Od9OK0CU12kd9R02drK5ZNolcbBO58HbWbVYYBmKbzYdfSVwPHlPQER/m7DScqkNrcwxVK1Kuo3ZYUUjUEo8Wij9nArkf/osGGtEpUJyt9b2879LCr4iqOoHHpfSdnS7AfbxXcIbUu6saKOJLoI01FSgfbWQfsx4xWEku6wqeMV7PhZwVCfLXu6v3zNUXnFW4Zv/eNb8Dgpz6YLND9/1qQS0C2k/U/epCrfexgnobl/6jU3hQ06NVrdLbHGHzYoKG4EqNPXOvZJ+JE6cJ1zGOi9ovL7oV";
if(q==="p=8")h="lIHS5/eWUGmhz5Z7tLmteqlPY7v96cN3cV4qEO/v8a3qZ+drZqO2CWDrmoqcw96PdwNtADiNuuagnzk2P7k8VvMx5JU3f3r7qo1RGCATGvrdrzrUy2I+p0SyyQuUcrw20SgzevS7SwolZav1/96/UOm0PyDtdJtNs+N0KhbwJWR7iWhT27fZc5Ymicjv7w1dIE53YrPI79IqnaQZko4O3egri4dHo575YXDUU//1738Asnux1AooAAA=";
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
print("Heating v1.2: /script/"+Script.id+"/heat");
