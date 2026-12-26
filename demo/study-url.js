import {formations,surfaceTypes} from '../src/index.js'
import {cases} from './cabinet.js'

const defaults={
  view:'cabinet',kind:'basalt',variant:'organ',process:formations.basalt.value,
  rock:'sandstone',form:'wall',surface:'',environment:'graybox',slope:'real',
  seed:42,lod:'near',profile:'game',pull:74
}
const options={
  view:['cabinet','outcrop','cut','stones','field'],
  rock:['sandstone','gohrisch','limestone','granite'],
  form:['wall','pillar','shelf','alcove'],environment:['graybox','woodland'],
  profile:['game','full'],lod:['near','mid','far'],slope:['real','steep','level','reverse']
}

export function readStudy(params) {
  const next={...defaults}
  // Older links without a view open the cliff, with a suggested shape for each finish.
  if(Object.hasOwn(surfaceTypes,params.get('surface'))) {
    next.surface=params.get('surface')
    next.rock=surfaceTypes[next.surface].rock
    next.view='outcrop'
  }
  if(!params.has('view')&&['rock','form','slope','legacy','environment'].some(k=>params.has(k)))next.view='outcrop'
  for(const [key,allowed] of Object.entries(options)) {
    const value=params.get(key)
    if(allowed.includes(value))next[key]=value
  }
  if(Object.hasOwn(cases,params.get('kind')))next.kind=params.get('kind')
  const variants=cases[next.kind].forms
  next.variant=Object.hasOwn(variants,params.get('variant'))?params.get('variant'):Object.keys(variants)[0]
  next.process=formations[next.kind].value
  for(const key of ['process','seed','pull']) {
    const raw=params.get(key),v=Number(raw)
    if(!raw?.trim()||!Number.isFinite(v))continue
    if(key==='process'&&v>=0&&v<=1)next.process=v
    if(key==='seed'&&Number.isSafeInteger(v))next.seed=v
    if(key==='pull')next.pull=Math.min(100,Math.max(0,Math.round(v)))
  }
  if(next.form==='alcove'&&!params.has('rock'))next.rock='gohrisch'
  if(params.has('legacy')&&next.rock==='gohrisch')next.rock='sandstone'
  return next
}

// Keep unrelated flags, the Pages subpath and any hash intact. An explicit host
// overrides the suggested shape of a finish, even for the default sandstone.
export function studyURL(href,state) {
  const url=new URL(href)
  for(const [key,value] of Object.entries(defaults)) {
    let keep=state[key]!==value
    if(key==='view'||key==='rock'&&state.surface)keep=true
    if(key==='process')keep=state.process!==formations[state.kind].value
    if(key==='variant')keep=state.variant!==Object.keys(cases[state.kind].forms)[0]
    if(keep)url.searchParams.set(key,state[key])
    else url.searchParams.delete(key)
  }
  return url
}
