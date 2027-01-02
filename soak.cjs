const vm=require('vm'),fs=require('fs'),assert=require('node:assert/strict');
let reads=0;let memory={},relays=[false,false,true],clock=0,api={},scan,timer,writes=0;
function start(){
vm.runInNewContext(fs.readFileSync(__dirname+'/HeatingControl.js','utf8'),{
Script:{id:4,storage:{getItem:k=>memory[k]??null,setItem:(k,v)=>{writes++;memory[k]=v}}},
Shelly:{getUptimeMs:()=>clock*1000,getComponentStatus:k=>(reads++,{output:relays[+k.slice(-1)]}),call:(method,p,cb,i)=>{assert.equal(method,'Switch.Set');assert(p.id===0||p.id===1);relays[p.id]=p.on;cb({},0,'',i)}},
HTTPServer:{registerEndpoint:(k,f)=>api[k]=f},Timer:{set:(ms,r,f)=>timer=f},print:()=>{},
BLE:{Scanner:{SCAN_RESULT:2,start:(opts,f)=>{assert(opts.filters[0].addrs.length);scan=f;return opts},stop:()=>{scan=null},isRunning:()=>!!scan}},
BTHome:{parseData:d=>d==='@bat'?[{objID:1,val:10}]:[{objID:1,val:89},{objID:69,val:Number(d.slice(1))},{objID:46,val:58}]}
})}
function full(){let h="";for(let i=0;i<100;i++){let r={send(){}};api.heat({query:"p="+i},r);if(r.body.startsWith('<'))break;h+=r.body}return require('zlib').gunzipSync(Buffer.from(h,'base64')).toString()}
function req(k='status',x={},code=200,headers=[['X-Heating','1']]){
let r={send(){}};api[k]({method:'POST',headers,body:JSON.stringify(x)},r);assert.equal(r.code,code);return k==='heat'?r.body:JSON.parse(r.body)}
function step(t){clock+=t;timer();return req().zones}
const mac=['aa:bb:cc:dd:ee:01','aa:bb:cc:dd:ee:02'];
function read(i,t){scan(2,{addr:mac[i],service_data:{fcd2:'@'+t}})}
start();
let cfg=req().cfg;cfg.mac=mac;
req('control',{cfg,rev:0});
for(clock=1;clock<=172800;clock++){
 if(clock%60===1){read(0,17);read(1,21)}
 for(let j=0;j<10;j++)scan(2,{addr:'aa:bb:cc:dd:ee:03',service_data:{abcd:'x'}});
 timer();
 if(clock%10===0){
  let z=req().zones;
  assert.equal(z[0].source,0);assert.equal(z[1].source,1);
  assert.equal(relays[0],clock>600);assert(!relays[1]&&relays[2]);
 }
}
assert.equal(writes,3);console.log('48h PASS, switch reads',reads);
assert(reads<70000);
relays[0]=false;
for(let i=0;i<6;i++)step(1);
assert.equal(req().zones[0].output,false);
req('control',{zone:1,mode:'on',duration:3});
assert(relays[1]);step(3);assert.equal(req().zones[1].mode,'auto');
