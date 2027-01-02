import {execFileSync} from 'node:child_process'
import {mkdtempSync,mkdirSync,rmSync,readFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {registerHooks} from 'node:module'
import assert from 'node:assert/strict'

// Pack through npm's own JS entrypoint, including on Windows.
const root=resolve('output')
mkdirSync(root,{recursive:true})
const packed=JSON.parse(execFileSync(process.execPath,[process.env.npm_execpath,'pack','--json','--pack-destination',root],{encoding:'utf8'}))
const pkg=Array.isArray(packed)?packed[0]:(packed.files?packed:Object.values(packed)[0])
assert.ok(pkg.files.every(f=>f.path.startsWith('src/')||['LICENSE','README.md','package.json','THIRD_PARTY.md','docs/guide.md'].includes(f.path)))
const dir=mkdtempSync(join(root,'audit-'))
try {
  execFileSync('tar',['-xzf',join(root,pkg.filename),'-C',dir])
  const base=join(dir,'package')
  const metadata=JSON.parse(readFileSync(join(base,'package.json'),'utf8'))
  assert.ok(!metadata.dependencies)
  for(const path of Object.values(metadata.exports))if(!path.includes('*'))readFileSync(join(base,path))
  const hooks=registerHooks({resolve(specifier,context,next) {
    if(specifier==='three'||specifier.startsWith('three/'))throw Error('Renderer dependency in core')
    return next(specifier,context)
  }})
  const {compile,growthSites,fractureData,gorge,gorgeAnchors,createGorgeQuery}=await import(pathToFileURL(join(base,metadata.main)))
  assert.equal(compile({pieces:[{id:'sample'}]}).metrics.triangles,320)
  const arch=compile({lod:'far',formations:[{kind:'arch',form:'gate',id:'portal'}]})
  assert.equal(arch.objects[0].colliders.length,16)
  assert.ok(growthSites(arch.cells[0],{spacing:.4}).length>0)
  assert.equal(fractureData(128).length,128*128*4)
  const section=gorge({lod:'far',stations:[
    {id:'in',center:[0,0,6],width:6,left:8,right:7,fall:'left',chock:true},
    {id:'out',center:[0,0,0],width:6,left:8,right:7}
  ]}).sections[0]
  assert.ok(section.fracture.pairs.length>0)
  assert.ok(gorgeAnchors(section).length>0)
  const probe=createGorgeQuery(section)
  assert.equal(probe.raycast([0,1.5,3],[0,1,0],6)?.part,'chock')
  assert.equal(probe.raycast([0,1.5,3],[0,-1,0],6)?.part,'bed')
  assert.equal(section.placements.find(p=>p.id==='chock').supports.length,2)
  hooks.deregister()
  console.log('PASS',pkg.filename,pkg.size,'packed bytes,',pkg.files.length,'files, standalone CPU import')
} finally {
  rmSync(dir,{recursive:true,force:true})
}
