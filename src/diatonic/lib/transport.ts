import {Composer, type Config,type Bar,type Note} from './music';
import {Piano} from './piano';
export type TimedNote=Note&{time:number;end:number;id:number};
export type TimedBar=Bar&{time:number;end:number};
export class Transport {
 piano:Piano; composer:Composer; playing=false; notes:TimedNote[]=[]; bars:TimedBar[]=[];
 private worker:Worker|null=null;private url='';private timer:ReturnType<typeof setInterval>|null=null;
 private nextBarTime=0;private queued:TimedNote[]=[];private noteId=0;private phraseIndex=-1;
 onError:(message:string)=>void=()=>{};
 constructor(piano:Piano,config:Config){this.piano=piano;this.composer=new Composer(config);}
 update(config:Config){this.composer.update(config);this.piano.volume(config.volume);this.piano.reverb(config.reverb);this.piano.configurePedal(config.pedalEnabled&&this.playing,config.pedalThreshold,config.pedalMaxHold);}
 loadPreset(config:Config,continuePlaying=this.playing){
  if(continuePlaying){this.start(config);return;}
  this.stop();this.composer=new Composer(config);this.notes=[];this.bars=[];this.queued=[];this.noteId=0;this.phraseIndex=-1;
  this.piano.pedalChanges=0;this.piano.pedalReason='等待演奏';this.update(config);
 }
 start(config:Config){
  if(!this.piano.ready||!this.piano.context)throw new Error('请先启用钢琴');
  this.stop();this.composer=new Composer(config);this.notes=[];this.bars=[];this.queued=[];this.noteId=0;this.phraseIndex=-1;
  this.piano.pedalChanges=0;this.piano.pedalReason='乐句起始';this.playing=true;this.nextBarTime=this.piano.context.currentTime+.1;this.update(config);
  try{
   this.url=URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),25)'],{type:'application/javascript'}));
   this.worker=new Worker(this.url);this.worker.onmessage=()=>this.tick();
  }catch{this.timer=setInterval(()=>this.tick(),25);}
  this.tick();
 }
 private tick(){
  if(!this.playing||!this.piano.context)return;
  try{
   const now=this.piano.context.currentTime;this.piano.advance(now);
   // A suspended/throttled tab resumes at the next bar instead of dumping overdue notes.
   if(this.nextBarTime<now-.5){this.nextBarTime=now+.08;this.queued=[];}
   if(this.nextBarTime<now+.16){
    const bar=this.composer.nextBar(), beat=60/this.composer.config.bpm, time=this.nextBarTime;
    this.bars.push({...bar,time,end:time+bar.length*beat});this.bars=this.bars.slice(-48);
    this.queued.push(...bar.notes.map(n=>({...n,time:time+n.beat*beat,end:time+(n.beat+n.duration)*beat,id:++this.noteId})));
    this.nextBarTime+=bar.length*beat;
   }
   const current=this.current();
   if(current&&current.index!==this.phraseIndex){this.phraseIndex=current.index;this.piano.phrase(current.pcs);}
   const ready=this.queued.filter(n=>n.time<=now+.16);this.queued=this.queued.filter(n=>n.time>now+.16);
   for(const n of ready){
    if(n.time<now-.1)continue;
    this.piano.schedule(n.midi,n.velocity,n.time,n.end-n.time);this.notes.push(n);

   }
   this.notes=this.notes.filter(n=>n.end>now-30).slice(-1200);
  }catch(e){this.stop();this.onError('播放已停止：'+String(e));}
 }
 current(){const now=this.piano.context?.currentTime??0;return this.bars.findLast(b=>b.time<=now);}
 stop(){this.playing=false;this.piano.configurePedal(false,12,4.5);this.worker?.terminate();this.worker=null;if(this.url)URL.revokeObjectURL(this.url);this.url='';if(this.timer)clearInterval(this.timer);this.timer=null;this.queued=[];this.piano.allNotesOff();}
}
