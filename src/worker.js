import {cliffLine,compile,gorge} from './index.js'
const lineCache=new Map()
const gorgeCache=new Map()

// Copy the outgoing data before transferring it. The compiler owns its cache
// and its buffers must remain attached for the next incremental request.
function sendGorge(result) {
  const changed=new Set(result.changed)
  const sectionIds=result.sections.map(section=>section.id)
  const payload=structuredClone({...result,sections:result.sections.filter(section=>changed.has(section.id)),__gorgeSectionIds:sectionIds})
  const buffers=new Set()
  const visit=value=>{
    if(ArrayBuffer.isView(value)) buffers.add(value.buffer)
    else if(value && typeof value==='object') for(const child of Object.values(value)) visit(child)
  }
  visit(payload)
  self.postMessage({result:payload},[...buffers])
}
self.onmessage=({data})=>{
  try {
    if(Object.hasOwn(data,'gorge')){
      sendGorge(gorge(data.gorge,gorgeCache))
      return
    }
    if(Object.hasOwn(data,'cliffLine')){
      const result=cliffLine(data.cliffLine,lineCache)
      self.postMessage({result},Object.values(result).filter(ArrayBuffer.isView).map(a=>a.buffer))
      return
    }
    const result=compile(data)
    self.postMessage({result},result.cells.flatMap(c=>[c.positions,c.indices,c.colors,c.normals,c.visibility,c.exposure,c.rockPositions,c.joints,c.waterDistance].filter(Boolean).map(a=>a.buffer)))
  } catch(error) {
    self.postMessage({error:error.message})
  }
}
