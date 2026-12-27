import type {Input,Result,CliffLineOptions,CliffLine,GorgeOptions,GorgeResult} from './index.js'
export class RefinementWorker {
  constructor(factory?:()=>Worker,options?:{reuse?:boolean})
  cancel():void
  build(input:unknown):Promise<unknown>
}
export class GeologyWorker extends RefinementWorker {
  revision:number
  cliffLine(options:CliffLineOptions,revision?:number):Promise<CliffLine|null>
  gorge(options:GorgeOptions,revision?:number):Promise<GorgeResult|null>
  build(input:Input):Promise<Result|null>
}
