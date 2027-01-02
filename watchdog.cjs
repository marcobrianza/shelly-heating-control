const vm=require('vm'),fs=require('fs'),assert=require('node:assert/strict');
let calls=[],finish,fail=false;let memory={},relays=[false,false,true],clock=0,api={},scan,timer,writes=0;
function start(){
vm.runInNewContext(fs.readFileSync(__dirname+'/HeatingControl.js','utf8'),{
Script:{id:4,storage:{getItem:k=>memory[k]??null,setItem:(k,v)=>{writes++;memory[k]=v}}},
Shelly:{getUptimeMs:()=>clock*1000,getComponentStatus:k=>k==='sys'?{unixtime:1700000000+clock}:({output:relays[+k.slice(-1)]}),call:(method,p,cb,i)=>{if(method==='HTTP.Request'){assert.equal(p.method,'HEAD');calls.push(p);finish=cb;if(fail)throw Error('offline');return}assert.equal(method,'Switch.Set');assert(p.id===0||p.id===1);relays[p.id]=p.on;cb({},0,'',i)}},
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
req('control',{cfg,rev:0});read(0,17);read(1,21);
step(100);assert.equal(calls.length,0);
function set(u,m=5,t=5,status=200){req('control',{rev:req().rev,watch:{u,m,t}},status)}
for(let u of ['http://','ftp://test','http://?x','http://a b','http://a\nb'])set(u,5,5,400);
let url='http://example.test/secret';
set(url,0,5,400);set(url,5,0,400);set(url);
assert.equal(calls[0].url,url);assert.equal(calls[0].timeout,5);
assert(!JSON.stringify(req()).includes(url));
assert.equal(req('control',{readWatch:true}).url,url);
req('control',{readWatch:true},403,[]);
finish({code:204},0);assert.equal(req().watch[3],204);
step(299);assert.equal(calls.length,1);step(1);assert.equal(calls.length,2);
step(305);assert.equal(calls.length,2);assert(relays[0]);finish(null,-1);
assert.deepEqual(req().beats,[1700000100,204,1700000705,-1]);
assert.equal(req().watch[3],-1);set(null,2,7);assert.equal(calls.at(-1).url,url);assert.equal(calls.at(-1).timeout,7);
finish({code:500},0);assert.deepEqual(req().beats,[1700000100,204,1700000705,500]);
start();assert.deepEqual(req().beats,[0,0,0,0]);step(89);assert.equal(calls.length,3);step(1);assert.equal(calls.length,4);finish(null,-1);
fail=true;set('https://example.test/ping');assert.equal(req().watch[3],-1);
step(300);assert.equal(calls.length,6);set('');start();step(500);assert.equal(calls.length,6);
assert.equal(full(),fs.readFileSync(__dirname+'/panel.html','utf8'));
console.log('Watchdog PASS');
