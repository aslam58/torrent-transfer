import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {once} from 'node:events';
import WebTorrent from 'webtorrent';
test('local peer transfer, controls, validation, and preservation', {timeout:30000}, async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'relay-test-'));process.env.DOWNLOAD_DIR=dir;process.env.PORT='0';
 const {server,client,jobs}=await import('../server.mjs');
 const seed=new WebTorrent({dht:false,tracker:false,lsd:false,utp:false,natUpnp:false,natPmp:false});seed.on('error',()=>{});
 try{
 if(!server.listening)await once(server,'listening');
 const base=`http://127.0.0.1:${server.address().port}`;
 const post=async(route,data,origin)=>{const r=await fetch(`${base}/api/${route}`,{method:'POST',headers:{'Content-Type':'application/json',...(origin?{Origin:origin}:{})},body:JSON.stringify(data)});return {status:r.status,...await r.json()};};
 assert.equal((await fetch(base)).status,200);
 assert.equal((await post('add',{magnet:'https://bad.example'})).status,400);
 assert.equal((await post('add',{magnet:'bad'},'https://example.com')).status,403);
 const payload=Buffer.from('Relay local transfer verification.\n'.repeat(4096));payload.name='sample.txt';
 const seeded=await new Promise(resolve=>seed.seed(payload,{announce:[]},resolve));
 const added=await post('add',{torrent:Buffer.from(seeded.torrentFile).toString('base64'),name:'sample'});assert.equal(added.status,200);
 const job=jobs.get(added.id);if(!job.t.ready)await once(job.t,'ready');
 assert.equal(job.started,false);assert.equal(job.t.downloaded,0);
 assert.equal((await post('start',{id:job.id,files:[]})).status,400);
 await post('start',{id:job.id,files:[0]});job.t.addPeer(`127.0.0.1:${seed.torrentPort}`);
 if(!job.t.done)await once(job.t,'done');
 assert.deepEqual(await readFile(path.join(dir,job.t.name+' - '+job.t.infoHash.slice(0,8),'sample.txt')),Buffer.from(payload));
 await post('pause',{id:job.id});assert.equal(job.paused,true);
 await post('resume',{id:job.id});assert.equal(job.paused,false);
 const saved=path.join(dir,job.t.name+' - '+job.t.infoHash.slice(0,8),'sample.txt');await post('remove',{id:job.id});assert.equal(jobs.size,0);assert.deepEqual(await readFile(saved),Buffer.from(payload));
 }finally{await new Promise(r=>seed.destroy(r));await new Promise(r=>client.destroy(r));await new Promise(r=>server.close(r));await rm(dir,{recursive:true,force:true});}
});
