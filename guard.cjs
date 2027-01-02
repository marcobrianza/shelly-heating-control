const vm=require('vm'),fs=require('fs'),assert=require('node:assert/strict');
let s={running:true,mem_used:4800,mem_peak:8000,mem_free:18000},enabled=true,t=0,calls=0,sample,report;
vm.runInNewContext(fs.readFileSync('HeatingGuard.js','utf8'),{Shelly:{getUptimeMs:()=>t*1000,getComponentStatus:k=>s,getComponentConfig:k=>({enable:enabled}),call:(method,args,cb)=>{assert.equal(method,'Script.Start');assert.equal(args.id,1);calls++;cb({},0)}},Timer:{set:(n,r,f)=>sample=f},HTTPServer:{registerEndpoint:(k,f)=>report=f},print(){}});
s.running=false;sample();s.errors=['syntax_error'];sample();s.errors=['out_of_memory'];enabled=false;sample();assert.equal(calls,0);
enabled=true;sample();t=599;sample();assert.equal(calls,1);t=600;sample();t=1600;sample();assert.equal(calls,2);
let r={send(){}};report(null,r);assert.equal(JSON.parse(r.body).before[0],4800);
s.running=true;sample();t+=21601;sample();s.running=false;sample();assert.equal(calls,3);console.log('Guard PASS')
