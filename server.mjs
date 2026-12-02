import http from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import WebTorrent from 'webtorrent';
const root=path.dirname(fileURLToPath(import.meta.url));
const destination=path.resolve(process.env.DOWNLOAD_DIR || path.join(root,'downloads'));
await mkdir(destination,{recursive:true});
const client=new WebTorrent({utp:false,natUpnp:false,natPmp:false});
client.on('error',e=>console.error('Torrent engine:',e.message));
const jobs=new Map();
const snapshot=()=>({destination,jobs:[...jobs.values()].map(j=>({id:j.id,name:j.t?.name||j.name,error:j.error,ready:!!j.t?.ready,paused:j.paused,started:j.started,progress:j.t?.progress||0,speed:j.t?.downloadSpeed||0,upload:j.t?.uploadSpeed||0,peers:j.t?.numPeers||0,files:(j.t?.files||[]).map((f,i)=>({index:i,name:f.path,length:f.length,progress:f.progress,selected:j.selected.has(i)}))}))});
function add(input,name){
 const j={id:randomUUID(),name,selected:new Set(),paused:false,started:false,error:null};jobs.set(j.id,j);
 try{j.t=client.add(input,{path:destination,addUID:true,deselect:true},t=>{t.files.forEach((f,i)=>j.selected.add(i));});j.t.on('error',e=>{j.error=e.message;});}catch(e){j.error=e.message;}
 return j.id;
}
const json=(res,status,value)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(value));};
const server=http.createServer(async(req,res)=>{
 try{
 const host=req.headers.host||'';
 if(!/^127\.0\.0\.1:\d+$/.test(host))return json(res,403,{error:'Use the local 127.0.0.1 address.'});
 if(req.headers.origin && req.headers.origin!==`http://${host}`)return json(res,403,{error:'Cross-origin request blocked.'});
 const url=new URL(req.url,`http://${host}`);
 if(req.method==='GET'&&url.pathname==='/api/state')return json(res,200,snapshot());
 if(req.method==='POST'){
  if(req.headers['content-type']!=='application/json')return json(res,415,{error:'JSON required.'});
  let chunks=[],size=0;for await(const c of req){size+=c.length;if(size>8*1024*1024)return json(res,413,{error:'Torrent file is too large (maximum 6 MB).'});chunks.push(c);}
  const data=JSON.parse(Buffer.concat(chunks).toString());
  if(url.pathname==='/api/add'){
   if(typeof data.magnet==='string'){if(!/^magnet:\?xt=urn:btih:/i.test(data.magnet))return json(res,400,{error:'Enter a BitTorrent v1 magnet link.'});return json(res,200,{id:add(data.magnet,'Fetching metadata…')});}
   if(typeof data.torrent!=='string'||!data.torrent.length)return json(res,400,{error:'Choose a torrent file.'});
   return json(res,200,{id:add(Buffer.from(data.torrent,'base64'),String(data.name||'Reading torrent…'))});
  }
  const j=jobs.get(data.id);if(!j)return json(res,404,{error:'Transfer not found.'});
  if(url.pathname==='/api/remove'){if(j.t&&!j.t.destroyed)await client.remove(j.t,{destroyStore:false});jobs.delete(j.id);return json(res,200,{ok:true});}
  if(!j.t?.ready)return json(res,409,{error:'Waiting for metadata.'});
  if(url.pathname==='/api/start'){
   if(!Array.isArray(data.files)||!data.files.length||data.files.some(i=>!Number.isInteger(i)||!j.t.files[i]))return json(res,400,{error:'Select at least one file.'});
   j.t.files.forEach(f=>f.deselect());j.selected=new Set(data.files);for(const i of j.selected)j.t.files[i].select();j.t.resume();j.started=true;j.paused=false;
  }else if(url.pathname==='/api/pause'){j.t.pause();j.paused=true;}
  else if(url.pathname==='/api/resume'){j.t.resume();j.paused=false;}
  else return json(res,404,{error:'Unknown action.'});
  return json(res,200,{ok:true});
 }
 const assets={'/':'index.html','/app.js':'app.js','/style.css':'style.css'};
 if(req.method!=='GET'||!assets[url.pathname])return json(res,404,{error:'Not found.'});
 const name=assets[url.pathname];res.writeHead(200,{'Content-Type':name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':'text/html','Content-Security-Policy':"default-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",'X-Content-Type-Options':'nosniff'});res.end(await readFile(path.join(root,'public',name)));
 }catch(e){json(res,400,{error:e.message});}
});
server.listen(Number(process.env.PORT||4317),'127.0.0.1',()=>console.log(`Torrent Transfer: http://127.0.0.1:${server.address().port}\nDownloads: ${destination}`));
for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>{server.close();client.destroy(()=>process.exit(0));});
export {server,client,jobs};
