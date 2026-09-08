type Voice={source:AudioBufferSourceNode;gain:GainNode;released:boolean};
export const SAMPLE_BASE='https://tambien.github.io/Piano/audio/';
export const SAMPLE_LAYERS=[4,9,14];
export const SAMPLE_NOTES=Array.from({length:30},(_,i)=>21+i*3);
export const sampleName=(midi:number)=>['C','Cs','D','Ds','E','F','Fs','G','Gs','A','As','B'][midi%12]+(Math.floor(midi/12)-1);
export class Piano {
 context:AudioContext|null=null; ready=false; buffers=new Map<string,AudioBuffer>();
 private master:GainNode|null=null; private dry:GainNode|null=null; private wet:GainNode|null=null; private input:GainNode|null=null;
 private voices=new Set<Voice>(); private keys=new Map<string,Voice>(); private sustained=new Map<string,Voice>(); private pedal=new Set<number>();
 private loading:Promise<void>|null=null;
 private timed=new Map<Voice,{midi:number;start:number;end:number;velocity:number}>();
 private held=new Map<Voice,{midi:number;since:number;velocity:number}>();
 private pedalEnabled=false;private pedalLimit=12;private pedalMax=4.5;private liftUntil=0;private lastPedal=0;
 pedalChanges=0;pedalReason='等待演奏';
 configurePedal(enabled:boolean,limit:number,maxHold:number){
  if(this.pedalEnabled&&!enabled)this.changePedal('关闭踏板');
  if(!this.pedalEnabled&&enabled)this.lastPedal=this.context?.currentTime??0;
  this.pedalEnabled=enabled;this.pedalLimit=limit;this.pedalMax=maxHold;
 }
 get pedalStatus(){const now=this.context?.currentTime??0;return {enabled:this.pedalEnabled,down:this.pedalEnabled&&now>=this.liftUntil,held:this.held.size,voices:[...this.timed.values()].filter(n=>n.start<=now).length+this.held.size,changes:this.pedalChanges,reason:this.pedalReason};}
 private changePedal(reason:string){
  const now=this.context?.currentTime??0;
  for(const v of this.held.keys())this.release(v,now,.06);
  this.held.clear();this.liftUntil=now+.09;this.lastPedal=now;this.pedalChanges++;this.pedalReason=reason;
 }
 phrase(pcs:number[]){
  const outside=[...this.held.values()].filter(n=>!pcs.includes(n.midi%12)).length;
  if(this.pedalEnabled&&outside>=Math.max(1,Math.ceil(this.held.size*.35)))this.changePedal('音集变化');
 }
 advance(now:number){
  for(const[v,n]of this.timed)if(n.end<=now){this.timed.delete(v);if(this.pedalEnabled&&now>=this.liftUntil)this.held.set(v,{midi:n.midi,since:now,velocity:n.velocity});else this.release(v,now);}
  if(!this.pedalEnabled||!this.held.size)return;
  const held=[...this.held.values()],active=[...this.timed.values()].filter(n=>n.start<=now);
  const nearby=held.filter(h=>active.some(a=>{const d=Math.abs(a.midi-h.midi);return d>0&&d<=2;})).length;
  if(held.length+active.length>=this.pedalLimit)this.changePedal('复音达到阈值');
  else if(nearby>=3&&held.length>=4)this.changePedal('相邻音延响密集');
  else if(now-this.lastPedal>=this.pedalMax)this.changePedal('延响时间到达上限');
 }

 async init(onProgress:(p:number)=>void=()=>{}) {
  if(!this.context){
   this.context=new AudioContext({latencyHint:'interactive'});const ctx=this.context;
   this.input=ctx.createGain();this.master=ctx.createGain();this.master.gain.value=.65;
   this.dry=ctx.createGain();this.dry.gain.value=.9;this.wet=ctx.createGain();this.wet.gain.value=.22;
   const reverb=ctx.createConvolver(),impulse=ctx.createBuffer(2,ctx.sampleRate*2.1,ctx.sampleRate);
   for(let c=0;c<2;c++){const d=impulse.getChannelData(c);for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/d.length,3)*.28;}
   reverb.buffer=impulse;
   const compressor=ctx.createDynamicsCompressor();compressor.threshold.value=-12;compressor.ratio.value=4;compressor.knee.value=18;
   this.input.connect(this.dry).connect(this.master);this.input.connect(reverb).connect(this.wet).connect(this.master);this.master.connect(compressor).connect(ctx.destination);
  }
  await this.context.resume();
  if(this.ready)return;
  if(this.loading)return this.loading;
  this.loading=this.load(onProgress).finally(()=>{this.loading=null;});
  return this.loading;
 }
 private async load(onProgress:(p:number)=>void){
  const jobs=SAMPLE_NOTES.flatMap(n=>SAMPLE_LAYERS.map(v=>({n,v,key:n+':'+v})));let done=0,failed=false;
  const worker=async()=>{while(jobs.length&&!failed){
   const j=jobs.shift()!;
   try{
    if(!this.buffers.has(j.key)){
     const r=await fetch(SAMPLE_BASE+sampleName(j.n)+'v'+j.v+'.mp3',{signal:AbortSignal.timeout(25000)});
     if(!r.ok)throw new Error('采样下载失败 ('+r.status+')');
     const buffer=await this.context!.decodeAudioData(await r.arrayBuffer());this.buffers.set(j.key,buffer);
    }onProgress(Math.round(++done/90*100));
   }catch(e){failed=true;throw e;}
  }};
  const result=await Promise.allSettled(Array.from({length:4},worker));
  const error=result.find(r=>r.status==='rejected');if(error?.status==='rejected')throw new Error('钢琴音色未加载完成，请检查网络后重试。'+String(error.reason));
  this.ready=true;onProgress(100);
 }
 volume(v:number){if(this.master&&this.context)this.master.gain.setTargetAtTime(v,this.context.currentTime,.035);}
 reverb(v:number){if(this.wet&&this.context)this.wet.gain.setTargetAtTime(v,this.context.currentTime,.035);}
 private start(midi:number,velocity:number,when:number):Voice|null{
  if(!this.ready||!this.context||!this.input)return null;
  if(!Number.isInteger(midi)||midi<21||midi>108||!Number.isFinite(velocity)||velocity<=0)return null;
  const anchor=SAMPLE_NOTES.reduce((a,b)=>Math.abs(b-midi)<Math.abs(a-midi)?b:a);
  const layer=velocity<.43?4:velocity<.76?9:14;
  const buffer=this.buffers.get(anchor+':'+layer);if(!buffer)return null;
  const time=Math.max(this.context.currentTime,when),source=this.context.createBufferSource(),gain=this.context.createGain();
  source.buffer=buffer;source.playbackRate.value=Math.pow(2,(midi-anchor)/12);
  gain.gain.setValueAtTime(0,time);gain.gain.linearRampToValueAtTime(Math.min(1,velocity)*.64,time+.003);
  source.connect(gain).connect(this.input);
  const voice={source,gain,released:false};this.voices.add(voice);
  source.onended=()=>{source.disconnect();gain.disconnect();this.voices.delete(voice);this.timed.delete(voice);this.held.delete(voice);for(const [k,v] of this.keys)if(v===voice)this.keys.delete(k);for(const [k,v] of this.sustained)if(v===voice)this.sustained.delete(k);};
  // Bound polyphony even for a controller that never sends note-off.
  if(this.voices.size>96){const oldest=this.voices.values().next().value;if(oldest){try{oldest.source.stop();}catch{}this.voices.delete(oldest);this.timed.delete(oldest);this.held.delete(oldest);}}
  source.start(time);return voice;
 }
 private release(v:Voice,time:number,decay=.15){
  if(v.released)return;v.released=true;const t=Math.max(time,this.context!.currentTime);
  v.gain.gain.cancelAndHoldAtTime(t);v.gain.gain.setTargetAtTime(.00001,t,decay);
  try{v.source.stop(t+decay*6);}catch{}
 }
 schedule(midi:number,velocity:number,time:number,duration:number){const v=this.start(midi,velocity,time);if(v){if(this.pedalEnabled)this.timed.set(v,{midi,start:time,end:time+duration,velocity});else this.release(v,time+duration);}}
 noteOn(midi:number,velocity=100,channel=0){
  if(velocity===0){this.noteOff(midi,channel);return;}
  const key=channel+':'+midi;
  const old=this.keys.get(key)||this.sustained.get(key);if(old)this.release(old,this.context?.currentTime??0);
  this.sustained.delete(key);
  const v=this.start(midi,Math.max(0,Math.min(127,velocity))/127,this.context?.currentTime??0);if(v)this.keys.set(key,v);
 }
 noteOff(midi:number,channel=0){
  const key=channel+':'+midi,v=this.keys.get(key);if(!v)return;this.keys.delete(key);
  if(this.pedal.has(channel))this.sustained.set(key,v);else this.release(v,this.context!.currentTime);
 }
 controlChange(cc:number,value:number,channel=0){
  if(cc===64){if(value>=64)this.pedal.add(channel);else{this.pedal.delete(channel);for(const[k,v]of this.sustained)if(k.startsWith(channel+':')){this.release(v,this.context!.currentTime);this.sustained.delete(k);}}}
  if(cc===120||cc===123)this.allNotesOff();
 }
 handleMIDI(data:ArrayLike<number>){
  if(data.length<3)return;const status=data[0]&240,ch=data[0]&15;
  if(status===144)this.noteOn(data[1],data[2],ch);
  else if(status===128)this.noteOff(data[1],ch);
  else if(status===176)this.controlChange(data[1],data[2],ch);
 }
 allNotesOff(){for(const v of this.voices){try{v.source.stop();}catch{}}this.voices.clear();this.keys.clear();this.sustained.clear();this.pedal.clear();this.timed.clear();this.held.clear();}
 dispose(){this.allNotesOff();this.context?.close();this.buffers.clear();this.ready=false;}
}
