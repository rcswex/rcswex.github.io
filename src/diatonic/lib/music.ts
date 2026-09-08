export const SCALE = [0,2,4,5,7,9,11];
export const NAMES = ['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
export const mod = (n:number,m:number) => ((n%m)+m)%m;
export const degrees = (mask:number) => Array.from({length:7},(_,i)=>i+1).filter(d=>mask&(1<<(d-1)));
export const maskOf = (ds:number[]) => ds.reduce((m,d)=>m|(1<<(d-1)),0);
export const cardinality = (m:number) => degrees(m).length;
export const factorial = (n:number):number => n<2?1:n*factorial(n-1);
export const degreeShift = (m:number,n:number) => maskOf(degrees(m).map(d=>mod(d-1+n,7)+1));
export const degreeInvert = (m:number) => maskOf(degrees(m).map(d=>mod(-(d-1),7)+1));
export const pcset = (m:number,tonic=0,shift=0) => degrees(m).map(d=>mod(SCALE[d-1]+tonic+shift,12)).sort((a,b)=>a-b);
export const ALL_SETS = Array.from({length:127},(_,i)=>i+1).sort((a,b)=>cardinality(a)-cardinality(b)||degrees(a).join('').localeCompare(degrees(b).join('')));
export function permutation(mask:number,rank:number) {
 const pool=degrees(mask),out:number[]=[]; let r=mod(rank,factorial(pool.length));
 while(pool.length) {const f=factorial(pool.length-1);out.push(pool.splice(Math.floor(r/f),1)[0]);r%=f;} return out;
}
export function intervals(pcs:number[]) {
 const v=[0,0,0,0,0,0]; for(let i=0;i<pcs.length;i++)for(let j=i+1;j<pcs.length;j++){const d=mod(pcs[j]-pcs[i],12);v[Math.min(d,12-d)-1]++;} return v;
}
export type Texture='arp'|'alberti'|'chord'|'counterpoint'|'cantabile';
export const TEXTURES:Record<Texture,{name:string;description:string}>={
 arp:{name:'分解和弦',description:'低音支点上，动机在中高声部流动。'},
 alberti:{name:'阿尔贝蒂低音',description:'低—高—中—高的伴奏托起上方旋律。'},
 chord:{name:'和声性织体',description:'舒展的和弦与高声部旋律，缓缓变换色彩。'},
 counterpoint:{name:'复调性交织',description:'独立声部以不同的步伐进入、模仿与应答。'},
 cantabile:{name:'歌唱性旋律',description:'长线条旋律与疏淡的和声，留出句尾呼吸。'}
};
export type Config={bpm:number;mask:number;autoSet:boolean;transition:'common'|'degree'|'free';texture:Texture;autoTexture:boolean;barsPerSet:number;density:number;register:number;tonic:number;allowTranspose:boolean;transposeMode:'fixed'|'step'|'fifths'|'smooth';transpose:number;step:number;variation:number;volume:number;reverb:number;seed:number;timingJitter:number;velocityJitter:number;rubato:number;rhythmMode:'free'|'meter';freedom:number;texturePalette:Texture[];textureHold:number;spread:number;polyVoices:number;chordSpread:number;pedalEnabled:boolean;pedalThreshold:number;pedalMaxHold:number};
export const DEFAULT:Config={bpm:76,mask:85,autoSet:true,transition:'common',texture:'arp',autoTexture:true,barsPerSet:2,density:.7,register:4,tonic:0,allowTranspose:true,transposeMode:'smooth',transpose:1,step:1,variation:.25,volume:.65,reverb:.22,seed:2026,timingJitter:12,velocityJitter:.045,rubato:.04,rhythmMode:'free',freedom:.7,texturePalette:['arp','chord','counterpoint','cantabile'],textureHold:2,spread:2,polyVoices:2,chordSpread:65,pedalEnabled:true,pedalThreshold:12,pedalMaxHold:4.5};
export type Note={midi:number;beat:number;duration:number;velocity:number;voice:'bass'|'melody'|'inner'};
export type Bar={length:number;rhythmMode:'free'|'meter';index:number;mask:number;tonic:number;pcs:number[];shift:number;texture:Texture;order:number[];section:string;operation:string;notes:Note[]};
const SECTIONS=['陈述','展开','对比','回归'];
export class Composer {
 config:Config; private state:number; index=0; currentMask:number; shift=0; private prevMelody=72; private prevBass=48; private lastConfigMask:number; private pendingMask:number|null=null;private lastTexture:Texture='arp'; private motif=[0,1,2,1,0,2,1,0];
 constructor(config:Config){this.config={...config};this.state=config.seed>>>0||1;this.currentMask=config.mask;this.lastConfigMask=config.mask;this.shift=config.allowTranspose?mod(config.transpose,12):0;}
 random(){this.state=(Math.imul(1664525,this.state)+1013904223)>>>0;return this.state/4294967296;}
 update(next:Partial<Config>){Object.assign(this.config,next);}
 requestMask(mask:number){if(Number.isInteger(mask)&&mask>0&&mask<128)this.pendingMask=mask;}
 private chooseMask(phase:number){
  const c=this.config,k=cardinality(this.currentMask);
  if(c.transition==='degree')return degreeShift(this.currentMask,1);
  const candidates=ALL_SETS.filter(m=>cardinality(m)===k && (k===7||m!==this.currentMask));
  if(c.transition==='free') return candidates[Math.floor(this.random()*candidates.length)];
  // Triadic reference guides affinity; no pitches are added outside the chosen set.
  const roots=[0,3,5,1,4,0,3,4];
  const target=degreeShift(21,roots[mod(Math.floor(this.index/c.barsPerSet)+phase,roots.length)]);
  const ranked=candidates.map(m=>({m,score:cardinality(m&this.currentMask)*1.25+cardinality(m&target)*1.6+this.random()*1.4})).sort((a,b)=>b.score-a.score);
  return ranked[0]?.m??this.currentMask;
 }
 private fit(pc:number,target:number,low:number,high:number){
  const candidates=Array.from({length:128},(_,i)=>i).filter(n=>mod(n,12)===pc&&n>=low&&n<=high);
  const pool=candidates.length?candidates:Array.from({length:88},(_,i)=>i+21).filter(n=>mod(n,12)===pc);
  return pool.sort((a,b)=>Math.abs(a-target)-Math.abs(b-target))[0];
 }
 nextBar():Bar {
  const c=this.config, phase=Math.floor(this.index/8)%4, boundary=this.index%c.barsPerSet===0;
  const previousPcs=pcset(this.currentMask,c.tonic,this.shift);
  let op='动机延续';
  const changed=this.pendingMask!==null||c.mask!==this.lastConfigMask;
  if(changed){this.currentMask=this.pendingMask??c.mask;this.pendingMask=null;this.lastConfigMask=c.mask;op='手动选集';}
  else if(boundary&&this.index>0&&c.autoSet){this.currentMask=phase===3&&this.index%8===0?c.mask:this.chooseMask(phase);op=phase===3&&this.index%8===0?'回到初始音集':c.transition==='common'?'共同音连接':c.transition==='degree'?'音级轮转 +1':'自由选集';}
  if(!c.allowTranspose)this.shift=0;
  else if(c.transposeMode==='fixed')this.shift=mod(c.transpose,12);
  else if(boundary&&this.index>0){
   if(c.transposeMode==='step')this.shift=mod(this.shift+c.step,12);
   if(c.transposeMode==='fifths')this.shift=mod(this.shift+7,12);
   if(c.transposeMode==='smooth'){
    const old=previousPcs;
    const ranked=Array.from({length:11},(_,i)=>mod(this.shift+i+1,12)).map(s=>({s,score:pcset(this.currentMask,c.tonic,s).filter(p=>old.includes(p)).length+this.random()*.8})).sort((a,b)=>b.score-a.score);
    this.shift=ranked[0].s;
   }op+=' · 半音移位';
  }
  const ds=degrees(this.currentMask);
  let order=[...ds];const turn=Math.floor(this.index/c.barsPerSet);
  if(turn%3===1)order.reverse();
  else if(turn%3===2){const offset=mod(turn,ds.length);order=[...ds.slice(offset),...ds.slice(0,offset)];}
  if(this.random()<c.variation*.35)order=permutation(this.currentMask,Math.floor(this.random()*factorial(ds.length)));
  
  const palette=c.texturePalette.length?c.texturePalette:['arp' as Texture];
  if(!c.autoTexture)this.lastTexture=c.texture;
  else if(!palette.includes(this.lastTexture)||this.index%c.textureHold===0){
   const choices=palette.filter(t=>t!==this.lastTexture);
   this.lastTexture=this.index===0&&palette.includes(c.texture)?c.texture:choices[Math.floor(this.random()*choices.length)]??palette[0];
  }
  const texture=this.lastTexture;
  const length=c.rhythmMode==='free'?4.3+this.random()*4*c.freedom:4;
  const tonic=mod(c.tonic+this.shift,12), pcs=pcset(this.currentMask,c.tonic,this.shift);
  const base=(c.register+1)*12, notes:Note[]=[];
  const add=(d:number,beat:number,duration:number,voice:Note['voice'],target:number,velocity:number)=>{
   const low=voice==='bass'?Math.max(21,base-24):base;
   const high=voice==='bass'?Math.max(low+11,base-7):Math.min(108,base+c.spread*12-1);
   const pc=mod(SCALE[d-1]+tonic,12), midi=this.fit(pc,target,low,high);
   notes.push({midi,beat,duration,voice,velocity:Math.min(.95,Math.max(.2,velocity+(this.random()*2-1)*c.velocityJitter))});
   if(voice==='melody')this.prevMelody=midi;else if(voice==='bass')this.prevBass=midi;
  };
  const pulse=phase===1?1.05:phase===2?.9:1;
  const v=.61*pulse;

  if(c.rhythmMode==='free'){
   const count=Math.max(4,Math.round(5+c.density*9));
   if(texture==='arp'){
    add(ds[0],0,length*.47,'bass',base-18,.43);
    let t=.1;
    for(let i=0;i<count&&t<length-.3;i++){
     const arc=Math.sin(i/(count-1)*Math.PI),d=order[mod(i+this.motif[i%8],order.length)];
     add(d,t,.5+this.random()*.5,'melody',base+3+arc*(c.spread*12-7),.48+arc*.24);
     t+=(length-.6)/count*(1-c.freedom*.45+this.random()*c.freedom*.9);
    }
   }else if(texture==='chord'){
    const attacks=[0,length*(.43+this.random()*.16)];
    for(const t of attacks){
     add(ds[0],t,length*.35,'bass',base-17,.42);
     ds.forEach((d,i)=>add(d,t+i*c.chordSpread/1000*c.bpm/60/Math.max(1,ds.length-1),length*.37,'inner',base+i*(c.spread*12-5)/Math.max(1,ds.length-1),.37+i*.012));
     add(order[mod(this.index,order.length)],t+.6+this.random()*.25,1.1,'melody',base+c.spread*12-5,.67);
    }
   }else if(texture==='counterpoint'){
    const voices:Note['voice'][]=c.polyVoices===3?['bass','inner','melody']:['bass','melody'];
    voices.forEach((voice,vIndex)=>{
     let t=vIndex*(.25+this.random()*.35),i=0;
     while(t<length-.3&&i<18){
      const direction=voice==='bass'?-1:1,d=order[mod(direction*i+this.motif[(i+vIndex)%8],order.length)];
      add(d,t,.62+this.random()*.65,voice,voice==='bass'?this.prevBass:voice==='inner'?base+5:this.prevMelody,.43+vIndex*.09);
      t+=(.75+(1-c.density)*.6)*(1-c.freedom*.5+this.random()*c.freedom);i++;
     }
    });
   }else if(texture==='cantabile'){
    add(ds[0],0,length*.5,'bass',base-18,.39);
    ds.slice(0,3).forEach((d,i)=>add(d,.1+i*.08,length*.48,'inner',base+i*4,.3));
    let t=.28,i=0;
    while(t<length-.4&&i<8){const d=order[mod(this.motif[i%8]+this.index,order.length)];const duration=.9+this.random()*.8;add(d,t,duration,'melody',this.prevMelody+(i%3===0?4:-1),.65+Math.sin(i*.7)*.08);t+=duration*(.8+this.random()*.35);i++;}
   }else{
    const pattern=[0,ds.length-1,Math.floor((ds.length-1)/2),ds.length-1];let t=0,i=0;
    while(t<length-.3&&i<24){add(ds[pattern[i%4]],t,.55,'bass',base-15,.4);if(i%3===0)add(order[mod(i/3,order.length)],t+.1,1.2,'melody',this.prevMelody,.65);t+=.35+this.random()*.35*c.freedom;i++;}
   }
  }else if(texture==='cantabile'){
   add(ds[0],0,3,'bass',base-18,.4);for(let i=0;i<3;i++)add(order[i%order.length],i*1.5,.95,'melody',this.prevMelody,.66);
  }else if(texture==='arp'){
   add(ds[0],0,2.9,'bass',this.prevBass,.47);
   for(let i=0;i<8;i++)if(i===0||this.random()<c.density){
    const motifIndex=this.motif[i];
    const d=order[mod(motifIndex+(Math.floor(this.index/2)%2),order.length)];
    add(d,i*.5,i===7?.8:.68,'melody',this.prevMelody+(i%3===0?3:-1),v+(i%4===0?.08:0));
   }
  }else if(texture==='alberti'){
   const pattern=[0,ds.length-1,Math.floor((ds.length-1)/2),ds.length-1];
   for(let i=0;i<8;i++)if(i%4===0||this.random()<c.density)add(ds[pattern[i%4]],i*.5,.48,'bass',base-15,.43);
   for(let i=0;i<4;i++)if(i===0||this.random()<c.density)add(order[this.motif[mod(i+this.index,8)]%order.length],i,i===3?1.1:.85,'melody',this.prevMelody,v+.1);
  }else if(texture==='chord'){
   for(const beat of [0,2]){add(ds[0],beat,1.55,'bass',base-17,.44);ds.slice(0,5).forEach((d,i)=>add(d,beat+i*c.chordSpread/1000*c.bpm/60/Math.max(1,Math.min(5,ds.length)-1),1.5,'inner',base+i*(c.spread*12-5)/Math.max(1,Math.min(5,ds.length)-1),.38));}
   for(const beat of [1,3])if(this.random()<c.density)add(order[mod(this.index+beat,order.length)],beat,.85,'melody',base+15,v);
  }else{
   for(let i=0;i<8;i++)if(i<2||this.random()<c.density){
    const voices:Note['voice'][]=c.polyVoices===3?['melody','inner','bass']:['melody','bass'];const voice=voices[i%voices.length], d=order[mod(this.motif[mod(i+this.index,8)],order.length)];
    add(d,i*.5,.72,voice,voice==='melody'?this.prevMelody:this.prevBass,v-(voice==='bass'?.12:0));
   }
  }
  // Phrase endings lengthen a stable member while preserving set membership.
  if(this.index%8===7){const last=notes.filter(n=>n.voice==='melody').at(-1);if(last){last.duration=Math.max(.9,last.duration);last.velocity*=.85;}}
  // A smooth within-bar tempo curve returns to zero at the barline, so rubato
  // cannot accumulate clock drift. Small per-note offsets model touch timing.
  for(const note of notes){
   const breathing=Math.sin(note.beat/length*Math.PI*2)*c.rubato*length/(2*Math.PI);
   const jitter=(this.random()*2-1)*c.timingJitter/1000*c.bpm/60;
   note.beat=Math.max(0,Math.min(length-.04,note.beat+breathing+jitter));
   note.duration=Math.max(.12,note.duration*(1+(this.random()*2-1)*c.rubato));
  }
  if(boundary&&this.random()<c.variation){const a=Math.floor(this.random()*8);this.motif[a]=Math.floor(this.random()*Math.max(1,ds.length));}
  return {length,rhythmMode:c.rhythmMode,index:this.index++,mask:this.currentMask,tonic:c.tonic,pcs,shift:this.shift,texture,order,section:SECTIONS[phase],operation:op,notes:notes.sort((a,b)=>a.beat-b.beat)};
 }
}
