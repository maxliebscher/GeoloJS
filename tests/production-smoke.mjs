// No WebGL/browser emulation: verify emitted URLs via HTTP and execute the actual
// bundled worker in a worker_threads adapter. Browser rendering is a separate check.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { Worker } from 'node:worker_threads';
import { planLandscaping } from '../src/landscaping-planner.js';
import { compile, surfaceData } from '../src/index.js';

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
  const moduleName=entry.match(/(?<!landscaping-)worker-[\w-]+\.js/)[0];
  const url=new URL(moduleName,entryURL);
  const moduleResponse=await fetch(url);
  assert.equal(moduleResponse.status,200);
  assert.match(moduleResponse.headers.get('Content-Type'),/javascript/);
  worker=new Worker(new URL('./helpers/web-worker.mjs',import.meta.url),{
    workerData:{entry:new URL('assets/'+moduleName,root).href}
  });
  const sample={revision:12,pieces:[{id:'bench',kind:'slab',segments:8,source:[1,.8,1]}],
    cliff:{cut:true,form:'shelf'},lod:'far',joints:true,occlusion:{directions:6,groundY:0}};
  const built=await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(new Error('GeoloJS production worker timed out')),15000);
    worker.once('message',data=>{clearTimeout(timer);data.error?reject(new Error(data.error)):resolve(data.result)});
    worker.once('error',e=>{clearTimeout(timer);reject(e)});
    worker.postMessage(sample);
  });
  assert.deepEqual(built,compile(sample));
  assert.ok(built.cells[0].rockPositions instanceof Float32Array);
  assert.ok(built.cells[0].visibility instanceof Float32Array);
  assert.ok(built.cells[0].exposure instanceof Uint8Array);
  assert.ok(built.cells[0].joints instanceof Float32Array);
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
  console.log(`PASS production workers, JS MIME, material manifest and relative URLs at ${prefix}`);
} finally {
  await worker?.terminate();
  await new Promise(resolve=>server.close(resolve));
}
