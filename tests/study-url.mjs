import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readStudy,studyURL} from '../demo/study-url.js'

const base='https://example.org/GeoloJS/?gl&qa&lod=mid#rocks'
const read=query=>readStudy(new URLSearchParams(query))

test('Existing scene links still choose the suggested rock and formation',()=>{
  assert.equal(read('').view,'cabinet')
  assert.equal(read('rock=granite').view,'outcrop')
  assert.equal(read('form=alcove').rock,'gohrisch')
  assert.equal(read('surface=gneiss').rock,'granite')
  assert.equal(read('surface=gneiss&rock=sandstone').rock,'sandstone')
  assert.equal(read('kind=concretion').variant,'split')
  assert.equal(read('kind=hoodoo&variant=lump').variant,'spires')
  assert.equal(read('kind=constructor&seed=Infinity').seed,42)
})

test('Sharing restores choices under a project path and preserves unrelated flags',()=>{
  for(const query of [
    'kind=basalt&variant=causeway&process=0&seed=0',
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
