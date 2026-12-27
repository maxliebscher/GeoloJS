import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Worker} from 'node:worker_threads'
import {cliffLine,compile,gorge} from '../src/index.js'
import {GeologyWorker} from '../src/client.js'

const options=()=>({seed:42,material:'gohrisch',lod:'far',stations:Array.from({length:7},(_,i)=>({
  id:String.fromCharCode(97+i),center:[0,0,24-8*i],width:6,left:7,right:7
}))})

function transport() {
  const messages=[]
  let starts=0
  const factory=()=>{
    starts++
    const node=new Worker(new URL('./helpers/web-worker.mjs',import.meta.url),{workerData:{entry:'../../src/worker.js'}})
    const adapter={postMessage:data=>node.postMessage(data),terminate:()=>node.terminate()}
    node.on('message',data=>{
      if(data.result?.__gorgeSectionIds) messages.push({
        sent:data.result.sections.map(s=>s.id),all:data.result.__gorgeSectionIds
      })
      adapter.onmessage?.({data})
    })
    node.on('error',error=>adapter.onerror?.({message:error.message,preventDefault(){}}))
    node.on('messageerror',()=>adapter.onmessageerror?.())
    return adapter
  }
  return {factory,messages,starts:()=>starts}
}

test('real worker sends only changed sections and keeps previous results usable', {timeout:60000}, async()=>{
  const wire=transport(),client=new GeologyWorker(wire.factory,{reuse:true}),cache=new Map()
  try {
    const input=options(),first=await client.gorge(input,1)
    assert.deepEqual(first,gorge(input,cache))
    assert.deepEqual(wire.messages.at(-1).sent,first.changed)
    const firstSections=new Map(first.sections.map(s=>[s.id,s]))
    const snapshot=structuredClone(first)

    const same=await client.gorge(input,2)
    assert.deepEqual(same,gorge(input,cache))
    assert.deepEqual(wire.messages.at(-1).sent,[])
    for(const section of same.sections) assert.equal(section,firstSections.get(section.id))

    const edited=structuredClone(input)
    edited.stations[3].center[0]+=.4
    const next=await client.gorge(edited,3)
    assert.deepEqual(next,gorge(edited,cache))
    assert.deepEqual(wire.messages.at(-1).sent,next.changed)
    assert.ok(next.changed.length>0 && next.changed.length<next.sections.length)
    for(const section of next.sections) if(!next.changed.includes(section.id)) assert.equal(section,firstSections.get(section.id))
    assert.deepEqual(first,snapshot)

    const subset={...edited,active:['a','e']}
    const dropped=await client.gorge(subset,4)
    assert.deepEqual(dropped,gorge(subset,cache))
    assert.ok(dropped.removed.length>0)
    assert.deepEqual(wire.messages.at(-1).sent,dropped.changed)
    const restored=await client.gorge(edited,5)
    assert.deepEqual(restored,gorge(edited,cache))
    assert.deepEqual(wire.messages.at(-1).sent,restored.changed)
    assert.equal(wire.starts(),1)
  } finally {client.cancel()}
})

test('revisions, cancellation, mixed requests and error recovery reset worker caches', {timeout:60000}, async()=>{
  const wire=transport(),client=new GeologyWorker(wire.factory,{reuse:true}),input=options()
  const line={axis:[1,0],lod:'far',stations:[0,1,2].map(i=>({id:'s'+i,toe:[i,0,0],crest:[i,2,-.7]}))}
  try {
    const first=client.gorge(input,1)
    const second=client.gorge(input,2)
    assert.equal(await first,null)
    assert.deepEqual(await second,gorge(input))
    assert.equal(await client.gorge(input,1),null)
    await assert.rejects(client.gorge(input,1.5),/integer/)

    assert.deepEqual(await client.cliffLine(line,3),cliffLine(line))
    assert.deepEqual(await client.build({revision:4}),compile({revision:4}))
    const reused=await client.gorge(input,5)
    assert.deepEqual(reused.changed,[])
    assert.deepEqual(wire.messages.at(-1).sent,[])

    await assert.rejects(client.gorge({...input,stations:[]},6))
    const recovered=await client.gorge(input,7)
    assert.deepEqual(recovered,gorge(input))
    assert.deepEqual(wire.messages.at(-1).sent,recovered.changed)
    client.cancel()
    const restarted=await client.gorge(input,8)
    assert.deepEqual(restarted,gorge(input))
    assert.ok(wire.starts()>=4)
  } finally {client.cancel()}
})

test('non-reused workers return complete results on every request', {timeout:60000}, async()=>{
  const wire=transport(),client=new GeologyWorker(wire.factory),input=options()
  try {
    assert.deepEqual(await client.gorge(input,1),gorge(input))
    assert.deepEqual(await client.gorge(input,2),gorge(input))
    assert.equal(wire.starts(),2)
  } finally {client.cancel()}
})
