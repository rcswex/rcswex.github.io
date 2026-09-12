import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import http from 'node:http';
const root=path.resolve(import.meta.dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const landing=read('index.html');
const links=[...landing.matchAll(/href="\.\/([^"]+)"/g)].map(m=>m[1]);
assert.deepEqual(links,['choreographer/','nakthu/','hexclock/','psaclock/','trisclock/','diatonic/']);
for(const link of links)assert.ok(fs.existsSync(path.join(root,link,'index.html')));
const clocks=['hexclock/','psaclock/','trisclock/'];
for(const clock of clocks){
 const html=read(clock+'index.html');
 assert.match(html,/<meta[^>]+charset=/i);assert.match(html,/<meta[^>]+name="viewport"/i);assert.match(html,/<title>[^<]+<\/title>/);
 const scripts=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)];
 assert.ok(scripts.length>0);
 for(const script of scripts)new vm.Script(script[1],{filename:clock+'index.html'});
}
const piano=read('diatonic/index.html');
const assets=[...piano.matchAll(/(?:src|href)="([^"]+)"/g)].map(m=>m[1]);
assert.equal(assets.length,2);
for(const asset of assets){assert.ok(asset.startsWith('/diatonic/assets/'));assert.ok(fs.existsSync(path.join(root,asset.slice(1))));}
assert.ok(!piano.includes('_next'));
assert.ok(!piano.includes('chatgpt.site'));
const server=http.createServer((req,res)=>{
 try{
  let p=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  if(p.endsWith('/'))p+='index.html';
  const file=path.resolve(root,'.'+p);
  if(!file.startsWith(root+path.sep)||p.includes('node_modules')||p.includes('/.')){res.writeHead(403);res.end();return;}
  const body=fs.readFileSync(file);res.writeHead(200,{'Content-Type':file.endsWith('.html')?'text/html; charset=utf-8':file.endsWith('.css')?'text/css':'application/javascript'});res.end(body);
 }catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
try{
 const address=server.address();
 for(const route of ['/',...links.map(l=>'/'+l),...assets]){
  const response=await fetch('http://127.0.0.1:'+address.port+route);
  assert.equal(response.status,200,route);await response.arrayBuffer();
 }
}finally{await new Promise(r=>server.close(r));}
console.log(JSON.stringify({passed:true,homepageLinks:links.length,clockScripts:clocks.length,pianoAssets:assets.length,httpRoutes:1+links.length+assets.length},null,2));
