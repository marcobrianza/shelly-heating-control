// Heating Guard v1.4.1 - local observer for script 1 only.
let g={v:"1.4.1",up:0,running:false,used:0,peak:0,free:0,minFree:99999,tries:0,last:0,result:"idle",before:null};
let next=0,healthy=0;
function done(r,e){g.result=e?"start error "+e:"start requested";print(g.result)}
function sample(){
 let t=Math.floor(Shelly.getUptimeMs()/1000);
 let s=Shelly.getComponentStatus("script:1");
 if(!s)return;
 g.up=t;g.running=s.running;
 if(s.running){
  g.used=s.mem_used;g.peak=s.mem_peak;g.free=s.mem_free;
  if(g.free<g.minFree)g.minFree=g.free;
  if(!healthy)healthy=t;
  if(t-healthy>=21600)g.tries=0;
  if(t%300<30)print("Heat used peak free",g.used,g.peak,g.free);
  return
 }
 healthy=0;
 if(t<next||!s.errors||s.errors[0]!=="out_of_memory")return;
 let c=Shelly.getComponentConfig("script:1");
 if(!c||!c.enable)return;
 g.before=[g.used,g.peak,g.free,g.minFree];
 g.last=t;g.tries++;
 // Never give up: wait at least 10, 20, 40, then 60 minutes after each attempt.
 next=t+(g.tries>3?3600:600*(1<<(g.tries-1)));
 print("Heat OOM",JSON.stringify(g));
 try{Shelly.call("Script.Start",{id:1},done)}catch(e){done(null,-1)}
}
function report(req,res){
 res.headers=[["Content-Type","application/json"],["Cache-Control","no-store"]];
 res.body=JSON.stringify(g);res.send()
}
HTTPServer.registerEndpoint("health",report);
Timer.set(30000,true,sample);
sample();
