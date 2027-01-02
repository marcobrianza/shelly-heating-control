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
const cfg=req().cfg;cfg.mac=mac;
req('control',{cfg,rev:0});
read(0,17);read(1,21);
step(1);read(0,17);assert.equal(step(1)[0].age,2);
read(0,17.1);assert.equal(req().zones[0].temp,1710);
step(4);read(0,17.1);assert.equal(step(1)[0].age,1);
let f=req();f.cfg.mac[0]='11:22:33:44:55:66';
req('control',{cfg:f.cfg,rev:f.rev});read(0,16);assert.equal(req().zones[0].temp,null);
scan(2,{addr:f.cfg.mac[0],service_data:{fcd2:'@15'}});assert.equal(req().zones[0].temp,1500);
console.log('BLE duplicate and reconfiguration PASS')
