import {RefinementWorker} from './refinement-worker.js'
export {RefinementWorker}
export class GeologyWorker extends RefinementWorker {
  constructor(factory=()=>new Worker(new URL('./worker.js',import.meta.url),{type:'module'}),options) {
    super(factory,options)
    this.revision=-Infinity
    this.gorgeSections=new Map()
    this.epoch=0
  }
  // Without a revision these belong to the newest one seen.
  cliffLine(options,revision=Math.max(0,this.revision)) {
    return this.build({revision,cliffLine:options})
  }
  gorge(options,revision=Math.max(0,this.revision)) {
    return this.build({revision,gorge:options})
  }
  cancel() {
    super.cancel()
    this.gorgeSections.clear()
    this.epoch++
  }
  build(input={}) {
    const revision=input.revision??0
    if(!Number.isSafeInteger(revision))return Promise.reject(new TypeError('Revision must be an integer'))
    if(revision<this.revision) return Promise.resolve(null)
    this.revision=revision
    // Cancelling a synchronous job terminates its worker and its cache.
    if(this.job) this.cancel()
    // A new worker has no matching section cache, including after a failure.
    if(!this.idle) {
      this.gorgeSections.clear()
      this.epoch++
    }
    const epoch=this.epoch
    return super.build(input).then(result=>{
      if(result==null || !Object.hasOwn(input,'gorge')) return result
      if(epoch!==this.epoch) return null
      const {__gorgeSectionIds,...full}=result
      for(const id of full.removed) this.gorgeSections.delete(id)
      for(const section of full.sections) this.gorgeSections.set(section.id,section)
      full.sections=__gorgeSectionIds.map(id=>{
        const section=this.gorgeSections.get(id)
        if(!section) throw new Error('Missing cached gorge section '+id)
        return section
      })
      return full
    }).catch(error=>{
      // A failed worker cannot retain the cache represented by these objects.
      if(epoch===this.epoch) this.cancel()
      throw error
    })
  }
}
