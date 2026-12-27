import {test} from 'node:test'
import assert from 'node:assert/strict'
import {examples,exampleIndex,selection,highlightCount,randomStudies} from '../demo/examples.js'
import {bankPlan} from '../demo/banks.js'
import {readStudy,studyURL} from '../demo/study-url.js'

const base='https://example.org/GeoloJS/?gl&qa&lod=mid#rocks'
const read=query=>readStudy(new URLSearchParams(query))

test('Existing scene links still choose the suggested rock and formation',()=>{
  assert.equal(read('').view,'cabinet')
  assert.equal(read('rock=granite').view,'outcrop')
  assert.equal(read('form=alcove').rock,'gohrisch')
  assert.equal(read('surface=gneiss').rock,'granite')
  assert.equal(read('surface=gneiss&rock=sandstone').rock,'sandstone')
  assert.equal(read('kind=arch').variant,'gate')
  assert.equal(read('kind=concretion').variant,'split')
  assert.equal(read('kind=hoodoo&variant=lump').variant,'spires')
  assert.equal(read('kind=constructor&seed=Infinity').seed,42)
})

test('Sharing restores choices under a project path and preserves unrelated flags',()=>{
  for(const query of [
    'kind=basalt&variant=causeway&process=0&seed=0',
    'kind=arch&variant=seaArch&process=.89&seed=1&lod=mid',
    'kind=landform&variant=tafoni&process=.47&seed=300&lod=far',
    'bank=chalk&erosion=10&water=90&edits=1.-135.42_5.50.-180&trees=on',
    'preset=riverTerrace&profile=full&lod=mid',
    'view=soil&bank=slate&trees=off&edits=2.0.10',
    'kind=concretion&variant=trovant&process=1&lod=far',
    'view=stones&surface=gneiss&rock=sandstone&seed=885',
    'view=field&rock=limestone&slope=reverse&seed=-2',
    'view=cut&form=wall&pull=0&surface=marble&rock=sandstone',
    'view=outcrop&rock=gohrisch&form=alcove&environment=woodland&profile=full',
    'view=cabinet&surface=gneiss&kind=tufa&variant=pillar&process=0.35'
  ]) {
    const expected=read(query)
    const link=studyURL(base,expected)
    assert.equal(link.pathname,'/GeoloJS/')
    assert.equal(link.hash,'#rocks')
    assert.ok(link.searchParams.has('gl')&&link.searchParams.has('qa'))
    assert.deepEqual(readStudy(link.searchParams),expected)
    assert.equal(studyURL(link.href,expected).href,link.href)
  }
})

test('The gallery cycles every real example once, preserving seed and quality across links',()=>{
  let state=read('seed=874&lod=mid')
  const ids=new Set()
  assert.ok(highlightCount>1&&highlightCount<examples.length)
  for(const [i,example] of examples.entries()){
    assert.ok(example.title&&example.group)
    ids.add(example.key)
    Object.assign(state,selection(example,state))
    state=readStudy(studyURL(base,state).searchParams)
    assert.equal(exampleIndex(state),i,example.key)
    assert.equal(state.seed,874)
    assert.equal(state.lod,'mid')
  }
  assert.equal(ids.size,examples.length)
  assert.equal(exampleIndex({...state,...selection(examples[0],state)}),0)
})

test('Station links use centimetres, preserve untouched anchors and ignore out-of-range edits',()=>{
  const edited=read('bank=loess&edits=2.15.-25_1.151.30_2.40.-50_3.0.0_4.0.-181_0.0.1_8.1.1')
  assert.equal(edited.view,'bank')
  assert.equal(edited.edits,'2.40.-50')
  const a=bankPlan(read('bank=loess')),b=bankPlan(edited)
  for(let i=0;i<a.stations.length;i++){
    const p=a.stations[i],q=b.stations[i]
    if(i!==2){assert.deepEqual(p,q);continue}
    assert.deepEqual(q.toe,[p.toe[0],p.toe[1],p.toe[2]-.5])
    assert.ok(Math.abs((q.crest[1]-p.crest[1])-.4)<1e-6)
    assert.ok(Math.abs((q.crest[2]-p.crest[2])+.5)<1e-6)
  }
  assert.equal(read('preset=forestBrownEarth').view,'soil')
  assert.equal(read('bank=chalk&water=999&erosion=-1').water,100)
  assert.equal(read('bank=slate&erosion=-1').erosion,0)
})

test('Gorge links preserve the walk, collapse state and original station preset',()=>{
  const state=read('gorge=alpine&collapse=intact&walk=32.4')
  assert.equal(state.view,'gorge')
  assert.equal(state.collapse,'intact')
  assert.equal(state.gorge,'alpine')
  assert.equal(state.walk,32.4)
  assert.deepEqual(readStudy(studyURL(base,state).searchParams),state)
  assert.equal(read('gorge=slot&walk=104').walk,100)
  assert.equal(read('gorge=missing&collapse=never').gorge,'saxony')
})

test('Random visits all examples once, changes the seed and restores the chosen scene from its URL',()=>{
  let x=233
  for(const draw of [()=>0,()=>.999999,()=>((x=Math.imul(x,1664525)+1013904223)>>>0)/4294967296]){
    const pick=randomStudies(draw)
    let state=read('gorge=slot&walk=51&seed=1&lod=mid&bank=slate&edits=2.40.-50')
    for(let b=0;b<2;b++){
      const visited=new Set()
      for(let j=0;j<examples.length;j++){
        const next={...state,...pick(state)}
        const i=exampleIndex(next)
        assert.ok(i>=0)
        assert.notEqual(i,exampleIndex(state))
        assert.ok(!visited.has(i))
        assert.notEqual(next.seed,state.seed)
        assert.equal(next.lod,'mid')
        if(next.view==='bank')assert.equal(next.edits,'')
        assert.deepEqual(readStudy(studyURL(base,next).searchParams),next)
        state=next
        visited.add(i)
      }
    }
  }
  const pick=randomStudies(()=>.2,{raw:true})
  const state=read('view=stones&raw')
  for(let i=0;i<examples.length;i++){
    Object.assign(state,pick(state))
    assert.ok(!examples[exampleIndex(state)].patch.surface)
  }
})
