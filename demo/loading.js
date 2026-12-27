// Existing gallery images double as field plates. Vite resolves their URLs at
// build time. The browser requests one still on first entry, never the gallery.
const previews=import.meta.glob(['../docs/media/*.webp','!../docs/media/launch.webp'],{
  eager:true,query:'?url',import:'default'
})
const panel=document.querySelector('#loading'),photo=document.querySelector('#rock-preview')
const line=document.querySelector('#load-status'),subject=document.querySelector('#load-subject')
const retry=document.querySelector('#retry')
const clean=document.body.classList.contains('clean')
let opening=true
retry.onclick=()=>location.reload()

// Only use a still that represents this formation. Other finishes, custom
// shapes and data-saving mode use the lightweight strata drawing instead.
function previewName({view,kind,variant,rock,form,bank,preset,gorge},finish){
  if(view==='gorge')return 'gorge-'+gorge
  if(view==='bank')return 'bank-'+bank
  if(view==='soil')return 'soil-'+preset
  if(view==='cabinet'&&(kind==='arch'||kind==='landform'))return kind+'-'+variant
  if(view==='cabinet')return kind==='tufa'?(variant==='lump'?'tufa':'tufa-'+variant):variant
  if(finish)return
  if(view==='outcrop'&&form==='wall')return {sandstone:'creek',gohrisch:'gohrisch',granite:'granite'}[rock]
  if(rock!=='sandstone')return
  if(view==='cut'&&form==='wall')return 'section'
  if(view==='stones'||view==='field')return view
}

export function finishing(name){
  if(clean||panel.dataset.mode==='finishing')return
  shown()
  panel.dataset.mode='finishing'
  subject.textContent=name
  line.textContent='Adding surface detail'
  panel.hidden=false
}
function clearPhoto(){
  photo.onload=null
  photo.hidden=true
  photo.removeAttribute('src')
}

export function preparing({state,place,rock,scene,finish,legacy},surfaceOnly=false){
  if(clean)return
  const cabinet=['cabinet','soil','bank','gorge'].includes(state.view),view=state.view
  const title=cabinet?place.title??place.label:scene
  line.textContent=surfaceOnly?'Preparing surface':'Preparing scene'
  retry.hidden=true
  if(opening){
    subject.textContent=''
    const sample=!legacy&&!navigator.connection?.saveData&&previewName(state,finish)
    const src=sample&&previews['../docs/media/'+sample+'.webp']
    if(!src)clearPhoto()
    else if(photo.getAttribute('src')!==src){
      photo.hidden=true
      photo.onload=()=>{photo.hidden=false}
      photo.src=src
    }
    const label=cabinet?place.place.replace(/^after /,''):finish?rock+' · '+finish.label+' finish':rock
    document.querySelector('#locality').textContent=label
    document.querySelector('#specimen').textContent=title
    document.querySelector('#observation').textContent=legacy?'An earlier version of the cliff generator.':cabinet?place.note:{
      cut:state.rock==='sandstone'&&state.form==='wall'?'Pull the slab out to see how its layers line up with the wall.':'A vertical cut reveals the rock beneath its weathered surface.',
      outcrop:'Follow the stone from the cliff face to the gravel in the stream.',
      field:'Two rows of stones follow the slope and leave a farm entrance clear.',
      stones:'The same rock takes different shapes as it breaks, wears and travels.'
    }[view]
  }else{
    subject.textContent=surfaceOnly?finish?.label??rock:title
  }
  panel.dataset.mode=opening?'opening':'updating'
  panel.hidden=false
}

export function shown(){
  if(panel.hidden)return
  panel.hidden=true
  if(opening){
    opening=false
    clearPhoto()
  }
}

export function unavailable(restoring=false){
  if(clean)return
  clearPhoto()
  panel.dataset.mode='unavailable'
  line.textContent=restoring?'Restoring graphics':'Could not load this scene'
  subject.textContent=restoring?'':'Check your connection and reload.'
  retry.hidden=restoring
  panel.hidden=false
}
