const vm=require('vm'),fs=require('fs'),assert=require('node:assert/strict');
let s=fs.readFileSync(__dirname+'/panel.html','utf8'),calls=[],busy=false;
let ctx={online:true,busy,controls(){},$:()=>({}),AbortSignal,setTimeout:f=>f(),sync(){},fetch:async(url,opt)=>{calls.push([url,JSON.parse(opt.body)]);return {ok:true,json:async()=>({was_on:true})}}};
vm.runInNewContext(s.slice(s.indexOf('function paint('),s.indexOf('function controls(')),ctx);
(async()=>{for(const id of [0,1])for(const on of [true,false]){
 let p={};ctx.paint(p,id,on,true);await p.onclick();await p.onclick();
 assert.deepEqual(calls.shift(),['/rpc/Switch.Set',{id,on:!on}]);assert.equal(calls.length,0);
 ctx.paint(p,id,on,false);await p.onclick();assert.equal(calls.length,0)}
console.log("Pump PASS")})();
