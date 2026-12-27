import {examples,exampleIndex,selection,highlightCount,randomStudies} from './examples.js'
import {studyURL} from './study-url.js'

const $=q=>document.querySelector(q)
const pad=i=>String(i).padStart(2,'0')
const wrap=i=>(i+examples.length)%examples.length

export function browseStudies({state,select,stop,present}){
  const gallery=$('#gallery'),rail=$('#browse-rail'),toggle=$('#browse')
  const random=$('#random'),params=new URLSearchParams(location.search)
  const roll=randomStudies(Math.random,{raw:params.has('raw')})
  random.hidden=params.has('legacy')
  const prev=$('#previous'),next=$('#next'),catalogue=$('#catalogue')
  const play=$('#play-highlights'),pause=$('#end-highlights')
  let current=0,filter='All',cards=[],playing=false,timer
  function finish(){
    if(!playing)return
    clearTimeout(timer)
    playing=false
    stop()
    pause.hidden=true
    toggle.hidden=false
  }
  // Manual opt-in only. A slow build never consumes the viewing interval.
  // Replace one history entry during playback. Back returns to the starting scene.
  function settled(){
    if(!playing)return
    clearTimeout(timer)
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches)present()
    timer=setTimeout(()=>{
      if(current+1>=highlightCount){finish();return}
      select(selection(examples[current+1],state),true)
      history.replaceState(null,'',studyURL(location.href,state))
    },5200)
  }
  play.onclick=()=>{
    gallery.hidePopover()
    stop()
    playing=true
    toggle.hidden=true
    pause.hidden=false
    pause.focus({preventScroll:true})
    choose(current===0?1:0)
  }
  pause.onclick=()=>{finish();toggle.focus({preventScroll:true})}
  for(const name of ['pointerdown','wheel','keydown','popstate','visibilitychange']){
    const target=name==='visibilitychange'?document:window
    target.addEventListener(name,e=>{
      if(!playing)return
      if(pause.contains(e.target instanceof Node?e.target:null)&&
        (name==='pointerdown'||e.key==='Enter'||e.key===' '))return
      finish()
    },{capture:true,passive:true})
  }
  function sync(){
    current=Math.max(0,exampleIndex(state))
    const {title}=examples[current]
    $('#ordinal').textContent=pad(current+1)+' / '+examples.length
    $('#browse-status').textContent=title+', example '+(current+1)+' of '+examples.length
    toggle.title='Browse all examples · '+title
    prev.title='Previous example · '+examples[wrap(current-1)].title+' (←)'
    next.title='Next example · '+examples[wrap(current+1)].title+' (→)'
    for(const [i,card] of cards.entries())card.setAttribute('aria-current',String(i===current))
  }
  function choose(i){
    const fromGallery=gallery.matches(':popover-open')
    if(fromGallery)gallery.hidePopover()
    stop()
    select(selection(examples[wrap(i)],state))
    if(fromGallery)toggle.focus({preventScroll:true})
  }
  function filterBy(group){
    filter=group
    for(const button of $('#shelves').children)button.setAttribute('aria-pressed',String(button.textContent===group))
    for(const [i,card] of cards.entries())card.hidden=group!=='All'&&examples[i].group!==group
    catalogue.scrollTop=0
  }
  function populate(){
    if(cards.length)return
    for(const group of ['All',...new Set(examples.map(c=>c.group))]){
      const button=document.createElement('button')
      button.textContent=group
      button.onclick=()=>filterBy(group)
      $('#shelves').append(button)
    }
    const columns=7,rows=Math.ceil(examples.length/columns)
    cards=examples.map(({title,group},i)=>{
      const card=document.createElement('button')
      card.className='specimen'
      card.title=group+' · '+title
      const frame=document.createElement('i'),label=document.createElement('span')
      frame.style.backgroundSize=columns*100+'% '+rows*100+'%'
      frame.style.backgroundPosition=(i%columns)*100/(columns-1)+'% '+Math.floor(i/columns)*100/(rows-1)+'%'
      label.textContent=title
      card.append(frame,label)
      card.onclick=()=>choose(i)
      catalogue.append(card)
      return card
    })
    filterBy(filter)
    sync()
  }
  gallery.addEventListener('beforetoggle',e=>{
    if(e.newState==='open'){
      populate()
      if(cards[current].hidden)filterBy('All')
    }
  })
  gallery.addEventListener('toggle',e=>{
    if(e.newState==='open')cards[current].scrollIntoView({block:'nearest'})
  })
  function shuffle(){
    finish()
    stop()
    // Remember hand-scrolled distance too, so Back returns to this spot.
    history.replaceState(null,'',studyURL(location.href,state))
    select(roll(state))
  }
  random.onclick=shuffle
  prev.onclick=()=>choose(current-1)
  next.onclick=()=>choose(current+1)
  window.addEventListener('keydown',e=>{
    if(!(e.target instanceof Element)||e.defaultPrevented||e.metaKey||e.altKey||e.ctrlKey||e.shiftKey||e.repeat||
       e.target.matches('input,select,textarea,[contenteditable=true],[role=slider]')||
       document.querySelector(':popover-open'))return
    if(!random.hidden&&e.key.toLowerCase()==='r'){
      e.preventDefault()
      shuffle()
    }else if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault()
      choose(current+(e.key==='ArrowRight'?1:-1))
    }
  })
  // One switch per wheel notch. A wheel turn above a menu changes just
  // that setting. OrbitControls keeps the canvas wheel for zooming.
  let last=-Infinity,total=0,source
  function wheel(e){
    if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||random.contains(e.target)||document.querySelector(':popover-open'))return
    const input=e.currentTarget
    e.preventDefault()
    const delta=e.deltaY||e.deltaX
    if(!delta)return
    if(source!==input){total=0;last=-Infinity;source=input}
    if(e.timeStamp-last<168)return
    total=total*delta<0?delta:total+delta
    if(!e.deltaMode&&Math.abs(total)<33)return
    last=e.timeStamp
    total=0
    const step=Math.sign(delta)
    if(input===rail)choose(current+step)
    else{
      const options=[...input.options].filter(o=>!o.disabled&&!o.hidden)
      const idx=options.findIndex(o=>o.selected)
      if(options.length<2)return
      input.value=options[(idx+step+options.length)%options.length].value
      input.dispatchEvent(new Event('change',{bubbles:true}))
    }
  }
  for(const item of [rail,...document.querySelectorAll('header select')])
    item.addEventListener('wheel',wheel,{passive:false})
  let touch
  rail.addEventListener('touchstart',e=>{touch=e.touches.length===1&&!random.contains(e.target)?e.touches[0]:null},{passive:true})
  rail.addEventListener('touchcancel',()=>{touch=null},{passive:true})
  rail.addEventListener('touchend',e=>{
    if(!touch)return
    const last=e.changedTouches[0],dx=touch.clientX-last.clientX,dy=touch.clientY-last.clientY
    touch=null
    if(Math.abs(dx)>32&&Math.abs(dx)>1.4*Math.abs(dy)){
      if(e.cancelable)e.preventDefault()
      choose(current+Math.sign(dx))
    }
  },{passive:false})
  sync()
  return {sync,settled,finish}
}
