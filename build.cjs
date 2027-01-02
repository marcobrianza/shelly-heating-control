const fs=require('fs'), z=require('zlib');
const read=f=>fs.readFileSync(f,'utf8');
const parts=z.gzipSync(read('panel.html'),{level:9}).toString('base64').match(/.{1,720}/g);
const loader=`<!doctype html><title>Heating v1.4.1</title><p>Loading...</p><script>(async()=>{let h='';for(let i=0;i<${parts.length};i++){let r=await fetch('heat?p='+i);if(!r.ok)throw 0;h+=await r.text()}let a=new Blob([Uint8Array.from(atob(h),c=>c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip'));let html=await new Response(a).text();document.open();document.write(html);document.close()})().catch(()=>document.querySelector('p').textContent='Use a current browser and reload')</script>`;
const block='let q=req.query,h='+JSON.stringify(loader)+';\n'+parts.map((p,i)=>'if(q==="p='+i+'")h="'+p+'";').join('\n');
const code=read('controller.txt').replace('// PANEL',()=>block);
console.log(Buffer.byteLength(code),parts.length);
if(Buffer.byteLength(code)>16384) throw Error('oversize');
fs.writeFileSync('HeatingControl.js',code);
