const { chromium } = require('playwright'); const http=require('http'),fs=require('fs'),path=require('path'); const dir=process.argv[2];
const mdi=require('@mdi/js');
const srv=http.createServer((q,r)=>{const f=path.join(dir,q.url==='/'?'index.html':q.url);r.setHeader('Content-Type',f.endsWith('.js')?'text/javascript':'text/html');r.end(fs.readFileSync(f));}).listen(8769,async()=>{
 const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1260,height:1100},deviceScaleFactor:2}); const errs=[];
 await p.addInitScript(m=>{window.MDI=m;}, mdi);
 p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>m.type()==='error'&&errs.push(m.text()));
 await p.goto('http://localhost:8769/'); await p.waitForTimeout(2000);
 console.log('icons drawn:', await p.evaluate(()=>{let n=0,e=0;const walk=r=>r.querySelectorAll('*').forEach(x=>{if(x.tagName==='HA-ICON'){const d=x.shadowRoot?.querySelector('path')?.getAttribute('d');d?n++:e++;}if(x.shadowRoot)walk(x.shadowRoot);});walk(document);return {drawn:n,missing:e};}));
 console.log('errors:',errs); await p.screenshot({path:path.join(dir,'shot.png'),fullPage:true}); await b.close(); srv.close();});
