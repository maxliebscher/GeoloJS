import {surfaceData} from '../src/surfaces.js'

self.onmessage=({data:{type,size,seed}})=>{
  try {
    const result=surfaceData(type,{size,seed})
    self.postMessage({result},[result.albedo.buffer,result.normalRoughness.buffer])
  }catch(error){self.postMessage({error:error.message})}
}
