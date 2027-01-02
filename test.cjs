const vm=require('vm'),fs=require('fs'),assert=require('node:assert/strict');
let memory={},relays=[false,false,true],clock=0,api={},scan,timer,writes=0;
function start(){
vm.runInNewContext(fs.readFileSync(__dirname+'/HeatingControl.js','utf8'),{
Script:{id:4,storage:{getItem:k=>memory[k]??null,setItem:(k,v)=>{writes++;memory[k]=v}}},
Shelly:{getUptimeMs:()=>clock*1000,getComponentStatus:k=>({output:relays[+k.slice(-1)]}),call:(method,p,cb,i)=>{assert.equal(method,'Switch.Set');assert(p.id===0||p.id===1);relays[p.id]=p.on;cb({},0,'',i)}},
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
start();new vm.Script(full().split('<script>')[1].split('</script>')[0]);
let cfg=req().cfg;cfg.mac=mac;
req('control',{cfg,rev:0},403,[]);req('control',{cfg:{...cfg,mac:[mac[0],mac[0]]},rev:0},400);
req('control',{cfg,rev:0});assert.equal(step(1000)[0].source,-4);
read(0,17.8);read(1,20);step(1);step(590);read(0,18);step(1);step(20);assert(!relays[0]);
read(0,17.8);read(1,20);step(1);step(599);assert(!relays[0]);step(1);assert(relays[0]);
read(0,18.2);step(1);step(600);assert(!relays[0]);read(1,19);assert.equal(step(300)[0].source,1);
assert.equal(step(601)[0].source,-1);assert(relays[0]);step(3600);assert(!relays[0]);
req('control',{zone:0,mode:'on',duration:30});assert(relays[0]);step(30);assert.equal(req().zones[0].mode,'auto');
read(0,19);assert.equal(step(1)[0].source,0);
req('control',{zone:1,mode:'off',duration:600});start();assert.equal(req().zones[1].mode,'auto');assert.equal(req().zones[0].source,-2);assert.deepEqual(req().cfg,cfg);assert.equal(writes,3);assert(relays[2]);console.log('PASS');
const elements={};
function element(){return {value:'',className:'',append(){},after(){},setAttribute(k,v){this[k]=v},insertAdjacentHTML(){},querySelector(s){return this[s]??=element()},querySelectorAll(s){if(s==='button')throw Error('Save included in mode list');return this[s+'All']??=[element(),element(),element()]},reportValidity(){return true}}}
const articles=[element(),element()];
let context={document:{querySelector:s=>elements[s]??=element(),querySelectorAll:s=>s==='article'?articles:[],createElement:()=>element()},AbortSignal,fetch:async()=>({ok:true,json:async()=>req()}),setInterval(){}};
vm.runInNewContext(full().split('<script>')[1].split('</script>')[0],context);
setImmediate(()=>{assert.equal(elements['#t0'].value,'18.0');assert.equal(elements['#m1'].value,mac[1]);assert.equal(articles[0].querySelector('.source').textContent,'No reading');console.log('Panel binding PASS');
vm.runInNewContext("globalThis.widgets=items;globalThis.testRender=render;globalThis.hit=controls",context);
let a=context.widgets;assert(a.every(o=>o.b.disabled));
a[0].e.value='18.5';a[2].e.value='11:22:33:44:55:66';context.hit();
assert(!a[0].b.disabled&&!a[2].b.disabled);a[0].e.value='18';context.hit();assert(a[0].b.disabled);
a[0].e.value='18.5';let d=req();d.cfg.target[0]=185;context.testRender(d,'t0');context.hit();assert(a[0].b.disabled&&!a[2].b.disabled);assert.equal(a[2].e.value,'11:22:33:44:55:66');console.log('Independent drafts PASS')});
setImmediate(()=>{
let old=req().cfg;delete old.names;memory.heating1=JSON.stringify(old);start();
assert.deepEqual(req().cfg.names,['Zone 1','Zone 2']);
let d=req();d.cfg.names[1]='Taverna';req('control',{cfg:d.cfg,rev:d.rev});start();assert.deepEqual(req().cfg.names,['Zone 1','Taverna']);assert.deepEqual(req().cfg.mac,mac);console.log('Migration and persistence PASS')
});

setImmediate(()=>{
let d=req();
for(let i=0;i<2;i++)for(let mode of ['auto','on','off']){
 d.zones[i].mode=mode;context.testRender(d);
 let buttons=articles[i].querySelectorAll('nav button');
 assert.deepEqual(buttons.map(b=>b['aria-pressed']),['auto','on','off'].map(m=>String(m===mode)));
 assert.equal(context.widgets[i].b['aria-pressed'],undefined)
}
console.log('All six mode displays PASS')
});

setImmediate(()=>{
 read(0,20);let a=step(1)[0];assert.equal(a.humidity,58);assert.equal(a.battery,89);
 scan(2,{addr:mac[0],service_data:{fcd2:'@bat'}});
 a=step(10)[0];assert.equal(a.battery,10);assert.equal(a.age,11);
 a=step(890)[0];assert.equal(a.humidity,null);assert.equal(a.battery,null);console.log('Telemetry PASS')
});
setImmediate(async()=>{
 const data=req(), url='http://example.test/beat?id=test';
 data.watch=[true,5,5,200];data.beats=[1700000123,200,1700000000,503];data.rev=45;
 elements.details.open=true;
 context.fetch=async(path,opt)=>{
   assert.equal(path,'control');assert.equal(JSON.parse(opt.body).readWatch,true);
   return {ok:true,json:async()=>({url,rev:data.rev})};
 };
 context.testRender(data);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(elements['#wu'].value,url);
 assert.match(elements['#good'].textContent,/2023.*HTTP 200/);
 assert.match(elements['#bad'].textContent,/2023.*HTTP 503/);
 elements['#wu'].value='http://example.test/edit';elements['#wu'].oninput();
 context.testRender(data);assert.equal(elements['#wu'].value,'http://example.test/edit');
 console.log('Watchdog settings PASS')
});
