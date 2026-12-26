import assert from 'node:assert/strict'
import {test} from 'node:test'
import {surfaceData,surfaceTypes} from '../src/index.js'
import {surfaceMaps,stoneMaterial} from '../src/webgpu.js'

test('stone surfaces are repeatable metric tiles with a non-flat, continuous normal field',()=>{
  const size=96
  for(const [type,info] of Object.entries(surfaceTypes)){
    const tile=surfaceData(type,{size,seed:42}),packed=tile.normalRoughness
    assert.deepEqual(tile,surfaceData(type,{size,seed:42}))
    assert.notDeepEqual(tile.albedo,surfaceData(type,{size,seed:73}).albedo)
    assert.equal(tile.tile,info.tile)
    assert.equal(tile.albedo.length,4*size*size)
    assert.equal(packed.length,tile.albedo.length)
    const [low,high]=tile.heightRange
    assert.ok(high>low&&high-low<.05)
    const scale=size*(high-low)/(2*tile.tile*255)
    const height=(x,y)=>packed[4*(((x+size)%size)+size*((y+size)%size))+3]
    let tilted=0
    for(let i=0;i<size;i++)for(let j=0;j<size;j++){
      const n=4*(i+j*size)
      const dx=(height(i-1,j)-height(i+1,j))*scale
      const dy=(height(i,j-1)-height(i,j+1))*scale
      const length=Math.hypot(dx,dy,1)
      // Include both wrap edges and the error of 8-bit height quantisation.
      assert.ok(Math.abs((packed[n]/127.5-1)-dx/length)<.004+2*scale,type)
      assert.ok(Math.abs((packed[n+1]/127.5-1)-dy/length)<.004+2*scale,type)
      assert.ok(packed[n+2]>90&&tile.albedo[n+3]===255)
      // A perfectly flat tile quantizes XY to 127 or 128 everywhere.
      if(Math.abs(packed[n]-127.5)>1||Math.abs(packed[n+1]-127.5)>1)tilted++
    }
    assert.ok(tilted>size*size*.05,type)
    const surface=surfaceMaps(tile),material=stoneMaterial(info.rock,{surface})
    assert.equal(surface.map.image.data,tile.albedo)
    assert.equal(surface.normalRoughness.image.data,packed)
    assert.ok(material.normalNode&&material.roughnessNode)
    material.dispose();surface.map.dispose();surface.normalRoughness.dispose()
  }
})
test('invalid surface requests fail before allocating a tile',()=>{
  for(const type of ['unknown','__proto__','constructor'])assert.throws(()=>surfaceData(type),RangeError)
  for(const size of [0,31,64.5,Infinity,8192])assert.throws(()=>surfaceData('lava',{size}),RangeError)
  assert.throws(()=>surfaceData('slate',{seed:NaN}),RangeError)
  assert.throws(()=>surfaceMaps({size:512,tile:1,albedo:new Uint8Array(4)}),RangeError)
})
