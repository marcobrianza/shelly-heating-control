const vm=require('vm'),fs=require('fs'),assert=require('node:assert/strict');
let s={running:true,mem_used:4800,mem_peak:8000,mem_free:18000},enabled=true,t=0,calls=0,sample,report;
vm.runInNewContext(fs.readFileSync('HeatingGuard.js','utf8'),{Shelly:{getUptimeMs:()=>t*1000,getComponentStatus:k=>s,getComponentConfig:k=>({enable:enabled}),call:(method,args,cb)=>{assert.equal(method,'Script.Start');assert.equal(args.id,1);calls++;cb({},0)}},Timer:{set:(n,r,f)=>sample=f},HTTPServer:{registerEndpoint:(k,f)=>report=f},print(){}});
s.running=false;sample();s.errors=['syntax_error'];sample();s.errors=['out_of_memory'];enabled=false;sample();assert.equal(calls,0);
enabled=true;sample();assert.equal(calls,1);
// Still failing: retries keep coming after 10, 20, 40, then every 60 minutes, without a limit
for(const wait of [600,1200,2400,3600,3600,3600]){let n=calls;t+=wait-1;sample();assert.equal(calls,n);t++;sample();assert.equal(calls,n+1)}
// A crash after hours of operation restarts on the next sample, even after many attempts
s.running=true;sample();t+=10800;sample();s.running=false;{let n=calls;sample();assert.equal(calls,n+1)}
let r={send(){}};report(null,r);assert.equal(JSON.parse(r.body).before[0],4800);
s.running=true;sample();t+=21601;sample();s.running=false;sample();assert.equal(calls,9);report(null,r);assert.equal(JSON.parse(r.body).tries,1);console.log('Guard PASS')
