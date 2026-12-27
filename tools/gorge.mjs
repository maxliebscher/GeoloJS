import assert from 'node:assert/strict'
import {gorge} from '../src/index.js'
import {gorgePlan,gorges} from '../demo/gorges.js'

// Synchronous CPU work, including normals, contacts and masks. Count each
// backing store once. No renderer, worker traffic, textures or demo dressing.
const rows=[]
for(const name of Object.keys(gorges)) {
  const plan=gorgePlan({gorge:name})
  let last=Infinity
  gorge({...plan,lod:'far'})
  for(const lod of ['near','mid','far']) {
    const times=[]
    let world
    for(let i=0;i<5;i++){
      const t=performance.now()
      world=gorge({...plan,lod})
      times.push(performance.now()-t)
    }
    const {triangles,bytes,drawCalls}=world.metrics
    const front=world.sections.reduce((sum,s)=>sum+s.rock.ranges.reduce((n,r)=>n+r.visible/3,0),0)
    assert.ok(triangles<last)
    last=triangles
    rows.push({name,lod,ms:+times.sort((a,b)=>a-b)[2].toFixed(1),bytes,triangles,drawCalls,exposedRock:front})
  }
}
console.table(rows)
const plan=gorgePlan({gorge:'saxony',lod:'far'}),cache=new Map()
gorge(plan,cache)
const times=[]
for(let i=0;i<12;i++){
  const t=performance.now()
  const step=gorge({...plan,levels:{'reach-2':i%2?'mid':'near'}},cache)
  times.push(performance.now()-t)
  assert.deepEqual(step.changed,['reach-2'])
}
const on=gorge({...plan,levels:{'reach-2':'mid'},rockfall:false},cache)
assert.deepEqual(on.changed,['reach-1','reach-5'])
console.log('Median single reach replacement',times.sort((a,b)=>a-b)[6].toFixed(1),'ms. Rockfall updates',on.changed.join(', '))
