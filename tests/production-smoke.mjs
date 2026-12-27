// No WebGL/browser emulation: verify emitted URLs via HTTP and execute the actual
// bundled worker in a worker_threads adapter. Browser rendering is a separate check.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { Worker } from 'node:worker_threads';
import { planLandscaping } from '../src/landscaping-planner.js';
import { gorge, fractureData, cliffLine, heightAt, soilProfile, compile, surfaceData, laminaData, sandstonePores } from '../src/index.js';
import { weatherData } from '../src/weather.js';

const prefix='/GeoloJS/';
const root=new URL('../dist/',import.meta.url);
const server=createServer(async (req,res)=>{
  if (!req.url.startsWith(prefix)) {res.writeHead(404).end();return;}
  const path=req.url.slice(prefix.length)||'index.html';
  try {
    const file=await readFile(new URL(path,root));
    res.setHeader('Content-Type',path.endsWith('.js')?'text/javascript':path.endsWith('.json')?'application/json':'text/html');
    res.end(file);
  } catch {res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base=new URL(`http://127.0.0.1:${server.address().port}${prefix}`);
let worker;
try {
  const html=await (await fetch(base)).text();
  const script=html.match(/<script[^>]*src="([^"]+)"/)[1];
  const entryURL=new URL(script,base);
  assert.ok(entryURL.pathname.startsWith(prefix));
  const entry=await (await fetch(entryURL)).text();
  const workerFile=entry.match(/landscaping-worker-[\w-]+\.js/)[0];
  const workerURL=new URL(workerFile,entryURL);
  const response=await fetch(workerURL);
  assert.equal(response.status,200);
  assert.match(response.headers.get('Content-Type'),/javascript/);
  const manifest=await fetch(new URL('assets/rock-materials/material-manifest.json',base));
  assert.equal(manifest.status,200);
  const {assets,scans}=await manifest.json();
  for (const asset of assets) for (const key of ['imgUrl','normalUrl','roughnessUrl']) {
    const texture=await fetch(new URL(asset[key],base));
    assert.equal(texture.status,200);
    assert.equal(Buffer.from(await texture.arrayBuffer()).toString('ascii',8,12),'WEBP');
  }
  assert.equal(scans.length,2);
  assert.deepEqual(scans[0].sizeM,[1,1]);
  assert.deepEqual(scans[1].sizeM,[2.38,2.38]);
  const hashes=[{
    normalUrl:'070501836252ec7a7c2193531095fe4d442b649b9374361500183c3ed832f2fb',
    heightUrl:'c05815604bb56b9a42f8e4c5ff00c294e79787236b5e003284aabaf221528831'
  },{
    imgUrl:'cce4b50517161264bdef196f5e247e328ca3739083cd6044ad3cc54d88cb82e2',
    normalUrl:'e2682e1286c8b6aca7e01ba7b8fe1726cb6606042b9ee70d097aa67470d410ef',
    roughnessUrl:'70ddfc5d7f292909d18ad56dbb1ff7c3a65809dc031854356c7a6978cb446219'
  }];
  for(const [index,scan] of scans.entries())for(const [field,sha] of Object.entries(hashes[index])){
    assert.equal(scan.license,'CC0-1.0');
    const response=await fetch(new URL(scan[field],base));
    assert.equal(response.status,200);
    const bytes=Buffer.from(await response.arrayBuffer());
    assert.equal(createHash('sha256').update(bytes).digest('hex'),sha);
  }
  const centerline=[[-2,-1],[2,-1],[2,1],[-2,1]].map(([x,z])=>({x,z}));
  const plan=planLandscaping({centerline,closed:true,settings:{preset:'cliff',quality:'high',seed:7}});
  worker=new Worker(new URL('./helpers/web-worker.mjs',import.meta.url),{
    workerData:{entry:new URL(`assets/${workerFile}`,root).href}
  });
  const result=await new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>reject(new Error('Bundled worker timed out')),15000);
    worker.once('message', data=>{clearTimeout(timeout);data.error?reject(new Error(data.error)):resolve(data.result);});
    worker.once('error',error=>{clearTimeout(timeout);reject(error);});
    worker.postMessage({plan,terrain:'flat',options:{cellM:.15,targetTriangles:8000}});
  });
  assert.equal(result.metrics.boundaryEdges,0);
  assert.equal(result.metrics.degenerateTriangles,0);
  assert.equal(result.metrics.windingConflicts,0);
  assert.ok(result.metrics.signedVolume>0);
  assert.ok(result.meshes[0].positions instanceof Float32Array);
  await worker.terminate();
  const moduleName=entry.match(/(?<![\w-])worker-[\w-]+\.js/)[0];
  const url=new URL(moduleName,entryURL);
  const moduleResponse=await fetch(url);
  assert.equal(moduleResponse.status,200);
  assert.match(moduleResponse.headers.get('Content-Type'),/javascript/);
  worker=new Worker(new URL('./helpers/web-worker.mjs',import.meta.url),{
    workerData:{entry:new URL('assets/'+moduleName,root).href}
  });
  const sample={revision:12,pieces:[{id:'bench',kind:'slab',segments:8,source:[1,.8,1]}],
    formations:[{id:'door',kind:'arch',form:'gate',x:10,yaw:.61},
      {id:'fold',kind:'landform',form:'fold',x:-12,erosion:.73}],
    cliff:{cut:true,form:'shelf'},lod:'far',joints:true,occlusion:{directions:6,groundY:0}};
  const built=await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(new Error('GeoloJS production worker timed out')),15000);
    worker.once('message',data=>{clearTimeout(timer);data.error?reject(new Error(data.error)):resolve(data.result)});
    worker.once('error',e=>{clearTimeout(timer);reject(e)});
    worker.postMessage(sample);
  });
  assert.deepEqual(built,compile(sample));
  assert.equal(built.objects.find(o=>o.id==='door').colliders.length,16);
  assert.ok(built.objects.find(o=>o.id==='fold').contactFootprints.length)
  assert.ok(built.cells[0].rockPositions instanceof Float32Array);
  assert.ok(built.cells[0].visibility instanceof Float32Array);
  assert.ok(built.cells[0].exposure instanceof Uint8Array);
  assert.ok(built.cells[0].joints instanceof Float32Array);
  const reach={lod:'far',stations:[
    {id:'a',center:[0,0,6],width:6,left:8,right:7,fall:'right'},
    {id:'b',center:[1,0,0],width:5,left:7,right:8,chock:true},
    {id:'c',center:[0,0,-6],width:5,left:7,right:7}
  ]};
  const gorgeCache=new Map();
  for(const plan of [reach,{...reach,levels:{b:'mid'}},{...reach,active:['a']}]) {
    const expected=gorge(plan,gorgeCache);
    const payload=await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(new Error('Gorge worker timed out')),15000);
      worker.once('message',data=>{clearTimeout(timer);data.error?reject(new Error(data.error)):resolve(data.result)});
      worker.postMessage({gorge:plan});
    });
    assert.deepEqual(payload.__gorgeSectionIds,expected.sections.map(s=>s.id));
    assert.deepEqual(payload.sections,expected.sections.filter(s=>expected.changed.includes(s.id)));
    assert.deepEqual(payload.metrics,expected.metrics);
    assert.deepEqual(payload.removed,expected.removed);
  }
  await worker.terminate();
  const surfaceFile=entry.match(/bake-surface-[\w-]+\.js/)[0];
  worker=new Worker(new URL('./helpers/web-worker.mjs',import.meta.url),{
    workerData:{entry:new URL('assets/'+surfaceFile,root).href}
  });
  const request={type:'conglomerate',size:128,seed:73};
  const tile=await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(new Error('Surface worker timed out')),15000);
    worker.once('message',data=>{clearTimeout(timer);data.error?reject(new Error(data.error)):resolve(data.result)});
    worker.once('error',e=>{clearTimeout(timer);reject(e)});
    worker.postMessage(request);
  });
  assert.deepEqual(tile,surfaceData(request.type,request));
  await worker.terminate();
  const fieldFile=entry.match(/bake-field-[\w-]+\.js/)[0];
  worker=new Worker(new URL('./helpers/web-worker.mjs',import.meta.url),{
    workerData:{entry:new URL('assets/'+fieldFile,root).href}
  });
  for (const [kind,generate] of Object.entries({weather:weatherData,fractures:fractureData,beds:laminaData,pores:sandstonePores})) {
    const bytes=await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(new Error('Field worker timed out')),15000);
      worker.once('message',data=>{clearTimeout(timer);data.error?reject(new Error(data.error)):resolve(data.result)});
      worker.once('error',e=>{clearTimeout(timer);reject(e)});
      worker.postMessage({kind,size:128});
    });
    assert.deepEqual(bytes,generate(128),kind+' bytes match the synchronous generator');
  }
  await worker.terminate();
  const bank={id:'bend',kind:'chalk',seed:42,lod:'far',waterLevel:-.095,axis:[1,0],
    stations:[-12,-6,0,6,12].map((x,i)=>({id:'c'+i,toe:[x,-.84,.5],crest:[x,3,0]}))};
  const soil={preset:'riverTerrace',lod:'mid',seed:7,profile:'game'};
  for(const [pattern,input,verify] of [
    [/bake-bank-[\w-]+\.js/,bank,result=>{
      assert.deepEqual(result.wall,cliffLine(bank));
      assert.ok(result.ground.flow instanceof Float32Array&&result.contacts.length>0);
      const {positions:p,u,v,origin,step}=result.ground;
      const rows=Array.from({length:v},(_,j)=>Array.from({length:u},(_,i)=>p[3*(j*u+i)+1]));
      const bed={origin,step:[step,step],rows};
      for(const piece of result.contacts){
        assert.ok(piece.supports.some(({base,x,y,z})=>base===null&&heightAt(bed,x,z)>=y-1e-5));
      }
    }],
    [/profile-worker-[\w-]+\.js/,soil,result=>{
      const expected=soilProfile({...soil,path:[[-2.2,.35],[-1,0],[1,0],[2.2,.22]],top:2.08});
      assert.deepEqual(result,{...expected,preset:soil.preset});
    }]
  ]){
    const name=entry.match(pattern)[0];
    assert.equal((await fetch(new URL(name,entryURL))).status,200);
    worker=new Worker(new URL('./helpers/web-worker.mjs',import.meta.url),{
      workerData:{entry:new URL('assets/'+name,root).href}
    });
    const data=await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(new Error(name+' timed out')),15000);
      worker.once('message',message=>{clearTimeout(timer);message.error?reject(new Error(message.error)):resolve(message.result)});
      worker.once('error',e=>{clearTimeout(timer);reject(e)});
      worker.postMessage(input);
    });
    verify(data);
    await worker.terminate();
  }
  console.log(`PASS production workers, JS MIME, material manifest and relative URLs at ${prefix}`);
} finally {
  await worker?.terminate();
  await new Promise(resolve=>server.close(resolve));
}
