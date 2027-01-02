// Shelly Heating Control v1.4.1
let C={names:["Zone 1","Zone 2"],mac:["",""],target:[180,200],band:2,delay:10,timeout:15,run:60,rest:60};let ready=false,fault="",rev=0,
retry=0,sc=false,D=["",""],T=[-5,-5];function sec(){return Math.floor(Shelly.getUptimeMs()/1e3)}function rng(e,t,n){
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
let e=Z[t];if(C.mac[t]!==n.mac[t]){sc=false;retry=0;D[t]="";e.rx=-1;e.temp=null;e.humidity=null;e.battery=null;boot=sec()}if(C.target[t]!==n.target[t
]||C.band!==n.band||C.delay!==n.delay)e.since=-1}C=n;ready=true;rev++;fault="";return true}function receive(e,t){if(
e!==BLE.Scanner.SCAN_RESULT||!ready||!t||!t.addr||!t.service_data)return;let n=t.service_data["fcd2"];if(!n)return;let a=t.addr,o=a===C.mac[0]?0:a===C.mac[1]?1:-1;if(
o<0){a=a.toLowerCase();o=a===C.mac[0]?0:a===C.mac[1]?1:-1}if(o<0||typeof n!=="string"||n.length<2||(n.charCodeAt(0)&1)!==0)return;let now=sec();if(n===D[o]&&now-T[o]<3)return;D[o]=n;T[o]=now;try{let r=BTHome.parseData(n);if(
!r)return;for(let n=0;n<r.length;n++){let e=r[n],t=Z[o];if(typeof e.val==="number"&&e.val>=0&&e.val<=100){if(e.objID===1){t.battery=e.val;
t.bt=now}if(e.objID===46||e.objID===3){t.humidity=e.val;t.ht=now}}if((e.objID===2||e.objID===69
)&&typeof e.val==="number"&&e.val>=-40&&e.val<=65){Z[o].temp=Math.round(e.val*100);Z[o].rx=now;if(seen[o]!==a){seen[o]=a;try{
Script.storage.setItem("seen"+o,a)}catch(e){fault="Sensor confirmation not saved"}}}}}catch(e){}}function done(e,t,n,r){let a=Z[r];
a.poll=0;a.busy=false;a.error=t===0?"":"Relay command failed";a.next=sec()+(t===0?1:5)}function drive(e,t,n){let r=Z[e];r.want=t;if(r.busy||n<r.next
)return;if(r.output===t){r.error="";return}r.busy=true;Shelly.call("Switch.Set",{id:e,on:t},done,e)}function control(n,r){let a=Z[n],e=Z[1-n
];let t=!ready||!C.mac[n]?-3:seen[n]!==C.mac[n]?-4:a.rx>=0&&a.age<C.timeout*60?n:e.rx>=0&&e.age<C.timeout*60?1-n:r-boot<C.timeout*60?-2:-1;
if(t!==a.source){a.since=-1;a.source=t;a.phase=r}if(!a.poll||r>=a.poll){a.poll=r+5;a.output=Shelly.getComponentStatus(n?"switch:1":"switch:0").output}a.left=0;a.total=0;a.want=a.output;
if(a.mode!=="auto"&&r>=a.until){a.mode="auto";a.since=-1}if(a.mode!=="auto"){a.action="Auto resumes in";a.left=a.until-r;a.total=a.duration;
drive(n,a.mode==="on",r);return}if(t===-3||t===-4){a.action=t===-3?"Setup required":"Waiting for first reading";drive(n,false,r);return}if(
t===-2){a.action="Waiting for BLE";a.total=C.timeout*60;a.left=a.total-(r-boot);drive(n,false,r);return}if(t===-1){let e=(r-a.phase)%((
C.run+C.rest)*60);let t=e<C.run*60;a.total=(t?C.run:C.rest)*60;a.left=a.total-(t?e:e-C.run*60);
a.action=t?"Switching off in":"Switching on in";drive(n,t,r);return}let o=Z[t].temp-C.target[n]*10;if(a.output?o>=C.band*10:o<=-C.band*10){
if(a.since<0||a.previous!==a.output){a.since=r;a.previous=a.output}a.action=a.output?"Switching off in":"Switching on in";a.total=C.delay*60
a.left=a.total-(r-a.since);if(a.left<=0){a.left=0;drive(n,!a.output,r)}}else{a.since=-1;a.action="Automatic control";a.error=""}}
let P={method:"HEAD",url:"",timeout:5},W={u:"",m:5,t:5},due=boot+90,pending=false,last=0,history=[0,0,0,0];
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
 P.url=W.u;P.timeout=W.t;try{Shelly.call("HTTP.Request",P,pinged)}catch(e){pinged(null,1)}
}
function tick(){let n=sec();
for(let t=0;t<2;t++){let e=Z[t];e.age=e.rx<0?null:n-e.rx;if(n-e.ht>=C.timeout*60)e.humidity=null;if(
n-e.bt>=C.timeout*60)e.battery=null}control(0,n);control(1,n);if(n>=retry){retry=n+30;print("Heat",Z[0].temp,Z[0].age,Z[1].temp,Z[1].age,Z[1].want,last);if(!sc||!BLE.Scanner.isRunning()){
let m=C.mac,l=m[0]&&m[1]?m:[m[0]||m[1]];
if(l[0]){if(BLE.Scanner.isRunning())BLE.Scanner.stop();
sc=!!BLE.Scanner.start({duration_ms:-1,active:false,filters:[{addrs:l}]},receive)}
}}pulse(n)}let H=[["Content-Type","application/json"],["Cache-Control","no-store"]];
function sendR(e,t,n){e.code=t;e.headers=H;
e.body=JSON.stringify(n);e.send()}function status(e,t){sendR(t,200,{cfg:C,rev:rev,ready:ready,fault:fault,ble:sc&&BLE.Scanner.isRunning(),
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
let q=req.query,h="<!doctype html><title>Heating v1.4.1</title><p>Loading...</p><script>(async()=>{let h='';for(let i=0;i<10;i++){let r=await fetch('heat?p='+i);if(!r.ok)throw 0;h+=await r.text()}let a=new Blob([Uint8Array.from(atob(h),c=>c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip'));let html=await new Response(a).text();document.open();document.write(html);document.close()})().catch(()=>document.querySelector('p').textContent='Use a current browser and reload')</script>";
if(q==="p=0")h="H4sIAAAAAAACE61a7XLbRpb9r6eAO4pMRCAIUKIkg4RYjmJXMuXYqcjZ2VpFs9MEmiIiEOAADdEcClX7EPsu+38fZZ9kz+1ugB+WnMzu/DCNj9u3u+/HuacvNHoR55FcLYQ1k/P0ckS/Vsqzu5CJjF2O5kJyK5rxohQyZJWcdi+apxmfi5A9JGK5yAvJrCjPpMggtUxiOQtj8ZBEoqtunCRLZMLTbhnxVIQ+VMhEpuLyeibSdGV9L7hMsjvrCiqKPLUefPfU9Uc9LXQwKuWK/v9mPck/dcvk75ANJnkRi6KLJ/Ukj1frCY/u74q8yuLgKxFP+9PBMMrTvAi+8i9Ozk75cArlgT9YfLLKVSnFvFslwzkv7pIs8MXc4pXMhwsex6Tcs/z+4hNef9IbCF6de7ivSxHJJM/WcVIuUr4K7ookHtJPFwrxRIouJq3mWRkUYoFddUhtd5pIZ55kUNfBfx3f8752Tkij7fjTwraHd3wR+GeLTzUvZBKlwolh4SQtt3e1nCVSDM22Cx4nVRn4F1hVs+i+p5ZMO+rKHAqxhXomOOSdlE9E6mT8oV36NBWfhjxN7rIu9M7LIILzRDH8rSplMl11jTuDcsHhxomQSyEytVCsc0iju8sCd/RTz3xn1l8ba5KJvbqc8zRdGxcM/LNX5xd1Ce9md2vyBLlRBKe0/mZFkzSP7oepkFhGl6alTXVpE5NKyjxDFC0q";
if(q==="p=1")h="6ZQihReUkiDJZqJIpPF0c9cY5BWUa3sF3p7h1KvPIqaZqKzm2MuqmSqqihLqF3lCFjJCehdLkdzNZHDmecokgV/DxpaRaNZBjrAonjYb90+xLRK94UXCu4tClKWIQ1lU4nYnlD3v7DwSZoM6BJ4bF0zENC/EuvEc+7V/7p/8yj1mlhzA0nySinidk3XlKnAHdRsZzjTPsb31dgTRKpXV1yYNvObBDYFGKMUneWve+fRyK8vmeZar4KndRTVfrJV9sjwTTxh+zzsqkhvrkS7f+9x6Liy8rWk6FYNo2iT9q/5p3zuD0H0Tg97F+WBwUrtLXmTrVmpw4nm1O+Gx85Uoirxo3nC//+rEq3mZxGJ3Gm86mF4Mt33bwgj5eT/SaOn1osjvyFWNqQAAw5kJHYznESVf10zdvzgbvBrUJgh34mySp3Ft/LSzgidi2ezns+GLJk/PVJ4euAueFLuwQFk+2IBJKqYyICCrlWwT3jthenE2ifydMG3Wd0H+OyGHbQ3ehOLOyi+wdq9x4Xn/wruIh02s+sO8kmmSCRVERtt2cJ5ftJM8F6Iksh9HBnItjZSWygcdrP4QaG0KgD/wdgqCf74xUOA9qcTSlm1l9nduYCUWU16lst6Nv5OT0+jMA7BuoWVfhX0pMgz7p5SgV3slyLNU5rWlFeudBz5VzDxNYusrcQr/+I1nWwFVZ/rr/EEU0zRf6rrAs9UScCy2";
if(q==="p=2")h="bYZJ6+0a9PtrP1GrU4inHaOktVDQ7522Htj26onBVgPfTSCem7plQllkD5sc8lTmNtWqj2r1SklYYq4rDRDeogq9RR4aenF+Mhn4WtrF9lsEiU+8vlePeoa9jOY8ycCwVITgf//32A8kRhMriUOGqL9nl3ifEf/I7ka9ySXeG01x8qCkkmyag1n1cH85MkwFt+2V4RR4p5Hl8hqlFtpKyJgnSleU8rIMmY4zKFSGv/w3JJ3lK9Y3UullqfRilF9MzZ95zIKzU5Hdgf+x/imz4NNIzIA6ogiZ1kAr1BqN4m/fvbF+fH1l+U+oLcTfqqQQsdI/9/YUvn4dfPttcHUVfPdd8OZN8Pbtlm5thd/ZTv+L2/H/wHb6z26n/7vb8f/h7fRaF/ZUMB2MdC3YxIDCEEyUg2YzcG0Q83awkQWdjopkIS/BtKzDUISXOAJUcxQg92+VKFbXKmvyoiNsh8xThjeN65xm07fOPI/VG8olPM8z+plO8WaaiDQuQwA7IP2GfURmi4LLqgA6Uu6gDial1Tnuda1fK8+beFc2c1zf6ePnFsSXgAHDkrmwJmKVZ7ElZxhDVrIIuyDtOWferSMhgpIAYbK5uWtEfMfvQ6aoMrx/MxfFnciilYV7JbkR65+SmCjljhy28oRc7Ux4KSD9EGZVmjqTqlyFL3wnz6gu4Wo4rTKVbYg6kFmYcF0IbD27+ZHLmQt0JLv2ToAm";
if(q==="p=3")h="trPz6Myzvz7zHIGfW3fOFx345VoWSE8oQSGJryVqTKfvMI/ZtvsbuGiHBcyu2xn5ndjMZ9H6wlCMWSYAyyxo1nPMIJizzbCsmneEI53M4U4e+o0CZsKZHcvjlyaU2/BVMY2BE5Q6irqXx+L4JbIlyeg6U9f8E11zuobTF3ST46YN6ZfgMUWHYlCgXFs6auzDDjMxzmw3yUoE8Ov4N0706PuPP77rMM1xRRYzR6/cdV099kbcooypiHUh84ZHsw7eZ3Z4uaZpeNjGeVQAcsWbVNBdh5nizewhpjdwien5YoF5Otx2OJaSiYJWEP51g+D9y8O1AMDjYqSLewM2RHiZ1VR67Fm/3gJtdTy6/Jmi3TpcZ7XOhXPrA26OfaoaSuBgtIXyGKUOUATq5mIb4PKqiMQm3ekXymAkJtlx5rCPKJWwg0k65gycEw85Z9ftqg5Gi0ZblsMmStuiqVnNKxQ6ptfzfTVPYnAzayTmkFQ/De5efsvpIPf5u10TNEoRvTSZ3vVI0e5NrcQxQlUy9R+l5SX1BtR/jUjDsHXgqSrTPMKl0bczY5rME1luJj0YgTM0jrx8DVzbuM38/zaHha0P75978fbt5o2O8g9IPjAWYcUVMBBxNdKkBJ658ZUDkPRAKoIX5/TCc85x7Z+ebkCAjfKFSlR23IFgqJJaKxExEIDZxy+tB55WglLszPuGUvHy5XFHjM68sThWackC";
if(q==="p=4")h="QhhczyDORj2t8pI1QMIoCMzKNjWH7HHwV0T/Tl14naYdtjnlQsdWtklkm8DJLEqT6D7s4K5cZVFn/feceLuqGoEqHTcSWG9sEhzvTdExG4RutbPatmuVnH8YG5ClOkP/zGU0i/M7laUU34RXy9IEtr69y/OYNWGR3++8w8nQ3Gur/PLzO4OGSlFF6LaiYmvOIIOvd1jDyQVoA9XIKAfBFRKCVCWtcgHqF80EjMSmPC0Fa3w4k3IR9HoboDwwSbyco8T+QB0ISG6VOQSLXTcyEjI/A6ZRzzYVsVSCJxCDAS6vUsEL1FRhYS+WzBuYci3wQfVcgFyklmIPlqrHFsJvBXihM30C/xBbhfmpweeSbQ4a+FM2mbDLa/4grGVrepMTf7WHB4TEy/i7pJCrUG3cWVYhPPsVTGk7y7m+ntO11NeSrif6esKMijRH2sdh1x8ecIowq61n9EY5vWOvD6xk2nmxEzc5MP3x0azg8ZFKeaiK+eOj0RmGeGjrKjg8sJaVi2oRf8jSlWqz4JHEqfzAomUUIV/yRFpTQROySDN45qznQs7yOGA/fbj+yBwNUmWwZv/aNWwfmUt86kr3arofUVHxCCUHiaOSovdbieQC48jjVfByzWgRal8soGXUL50yuct4GrzGcU1eq2vXuLwDfuFRyuhVcrPKwiWdHXpMdinc/P7xkWN7Dy/Uph8fqbDnU4u7VZHiGSsVA2E2";
if(q==="p=5")h="GFi+xAFJDzTWs9ewjY5aNeDxsQ3eobEllA63Dag8Xh9YdUQ7WZNPNWO1XWLIV00LmSKzAsbAaTo0fxbkOKs5sbgMSoy1y459UB/sOjmT+d0dsrINhuFBGyAoCThud7h0oiZCuDT+ttj//Md/MmO2OORy5I3ZFVGn7eVY//1fVrVQ9BCg3OWy6xOvKlmQiaX1HagFtH/jkw9cmb/LqeltuBxLZPeHjxTFlpkxxkjog6KIJmuSd4q5wLQ67Dg6ZjZC4/uPH3+CVESbbZlTCqJq3SwrJA7y5dYWKfau4Elh7xqb2zJ/E9RN/qlw3lixHh4sJzvYbaK8ChtHu9jFvA2g5Ryqqfn/LzxVPKBjPz6+WMrPnm6yCcMqZFgbKI+P7W1J93YVMmbkyDuUajRV7y9KZBz82vu110OwlBICmI0sjmjBjTvLS0n0r4lWCpEvh9kbQlOLE/QmsaUsnBfq/2tSyoZ63RSwB5YuZIhoRwFbsK6ceXAMGyjLOBLX0pSr2mHLmMFTGqxUfz28uR02fovgthsmPQCAJBSY09WcrjK6wsmTaO2HyW+oge69WJUdQ49vbUVlM4WGFAyOeJbVNuXZkc+KEKGCAA87eEXl7736pkNtK9Brl09hno6EhoYLZw4OhWLXiIT1DA8bthu+8OiQArdGN/4tQMFvrsdsri89uuQRojrbPFDMHY+koqk4sdg4jxzTOAeHY/MU0hwq";
if(q==="p=6")h="6Wyprse+F/hOSqdYTprG4obfBvRzk986pYpio1mJZztx/PioXkE0UOt5QkQl8FIUVzj44Q6RTUd2xYG6cBVOYM2zTu8vnRvenXrdV7frfm3/v28Oew479IPDfnB4EhyeBoeD4PCM2aB8VLL0KsdUuoJjc/dN4SRqy3RMPTpCTgPE0w7d4WS0Cw3PJgVztiABfi2FfC1hDMSToLNSwruKmGD3qswDuba9M25MClxrXLnjgc1rumRblmdN7wQq82PfDszBDs70cLZzdonl+gE0BnmHje3jzdFRQj+gz3+6/vAep+cCzlOXuqAl05U2CiUHtumoNbxQsbXrxcBeD+qt+0ODPRLqJQYI0HSEaDe/HXc2ARjKJgRD6WjciKZ3geocBPhXo/TYwfPVrxQNKDnEzlDyIkmGAU13FJi4i6qcddZJHEQO8eqJ0s3jIHWmQeFEM57diThI6q3+QIEERjonSGGD6zc5GLmDA2+exSW8HovbMHGXul4aifvX0snvr/DOwVpxg98rIzkBmJSQpI0oDr23j3cchaysoojOZarGmdq7pdU244lnPzWc6iC1jraH7yzEFCNBZYRAd73DLoctUax3uIsKDj1ilwQmGzpkbxGcPBszhGrLb7ZJTZ41s0Cq6wdKxbApDOF82NSF0Ji61ltelns7pkneZApEG0qADX7OCoCNeD5uKQEdqtifwfCIl6PGEMVZ5DggEVh8";
if(q==="p=7")h="Z2C5YTURHIdgVLWIMkgShVBBZauMyobSTWIK7aMjDSNUHHRAEWK2tYQjrB6aWgL7SVfgdScLpTJNJ6K6IczOfU9JTMedrOcrWvQ2+QSFSPLMrskB2mpwkbaldsHRUUs2t3j9kNYVRg4ZUbXGd82IwEyFBpMy4lmm2TbdbnE4pkarlvn+aPU5BjtJ1D5WyvGaKUxyOVMAxeNYfXktLRQiqwQMulZz1C+tXDU8BdyAg1pBBygQVtt5us2qSknbgdqcpRHgTecqo/L2RHeWY7F0sKbWF2old3ULCOWyeY4amIa57hngYBt4ozAfM/oCij1Ryg1x+J/190wQuRqkoRWvVXdkT6KzEaHMMZdkqeYa8G46WtRx0H0udiw2jz8gvAVA3gHbABfBROozMewkHO7iEEPf+rlLzQJKVNVnPjrKL0MPQcFdar0C5rWLbLVO1RLbW2gx7hQufVxC1O2EXbMQ7wqW+LXqe/4p29Gy4UMpPTe23c9YbVqMH0RTSzF9y3xoCAqEII/uq0VriOPGasQ33ucUH/T1Sc3rmobb9sSmCYeB6a7I9hK4q2oI4tUsRs28vRRqZlN/2rV+KQkhttex5aZjaiAXLn7toOtDFyJl0xBvpTraFVSwlXPGkVtUmW4zWR/eWz2lnxrqzbO3b2HiH3lWYUV50w/T6AGA6p7qqX7JgI3TpJgD/CjFzIRX1CNpNkLJZlKPBd2+HrgN";
if(q==="p=8")h="fFP6UGDFXHJMea0HwWqWUn2HOoICMSSUK8On0lDM8boE2dixsG6lc3dmup3jJl4C1cFX3647m9cIra+ZU4K3PqllotuiGyXto824TQjQqBebUUdH7eXIH4xZmi+pBaiigzqoT1XQVIWCibVdb3PlbRqtGqSWPg/shRdX9IGE6MT72Wv644Cx/rqgb2yzoKb92jTxICtzydOx39WCPfMg8NT6TT92bwsfMiy53z87pdAD7GhKCYDpRi6dAuy9crLJ6xZoplOtYrCv4viPqqCIVo0w00115D/cEn2CRZs/3mGO6Q20YNc0SG1qe24InAbKhQNWCH/k90TjFp8RiJ8AoshDhIW+QvYNSW4TUyRFUGvlVAUU6CoJ9dd2YX4/Zh9VKwQkHJLUrgzo+x7ZJcO5ulNKYDkSm1rk1Jl43fZFzENrmaBOmpxVyaj05/dQrq8MjVetO9NoIHKmv6M9PhK442xPQzatA/Wxba9lYTgNMCXcYtND/L93pvlS165XLKLeNdYczdxrHFee7979wW7d3kljrRwWYHe1/aWm3WCnaffwpaad6dM9gKyX/55n1Kqb5HkqKH03vbqtgMHkjiLEdtt8+8xIKl6ifD4nmG1RkwDZbWBYclnp5ts0wdLT1Rpx/dGsXzlSeUlTb+3c2hkMaF/UQ6k3XbiND9df4EWGErTptAgvF1uNhqfiZbicbCS2aHor1QxqmGXLhMWG";
if(q==="p=9")h="CQt38vw0YkOHh19Y+5N4IAgLntZs13udbGU/ooHUAVMSEmT82VPjT3B/SaQTgU45ABdob7zwHBr4haWqtsDzq/TsrZaA83zjwB5SjqlDxE6GyXHbGQ+YjiFA6Pif3STfSzv5xWQ7Eyd2HawjbBeHpyzvljAGTgW/N4RYt95b1iRmhrAbd5q/AfAc7JdOWMjSsT5M219yG/VQwEocczzn8PfzrYGmUtg6h+l7f/u3B88dhxhKwLsf3r9pihkcAKhWsOx8MaCu/ggUoD4ZJPi/xxcOAc1fUmy1nup6K+g0ljhAm+YLmIKbds5ZEsf0YcfI+eJ0Kzfz7CEpk0mSgp3p1A2/MHh4MOqZv5AZ9dRfxf8vsARwMyUvAAA=";
if(req.query && req.query.slice(0,2)==="p=")r.headers[0][1]="text/plain; charset=utf-8";
r.body=h;
r.send();
}
load();
try{let b=Script.storage.getItem("wd");if(b){let w=JSON.parse(b);if(valid(w))W=w;else fault="Invalid watchdog"}}catch(e){fault="Watchdog storage error"}
HTTPServer.registerEndpoint("heat",page);
HTTPServer.registerEndpoint("status",status);
HTTPServer.registerEndpoint("control",change);

Timer.set(1000,true,tick);
tick();
print("Heating v1.4.1: /script/"+Script.id+"/heat");
