'use client';
import {useEffect,useRef,useState} from 'react';
import {Play,Square,AudioLines,Volume2,Music2,RotateCcw,ArrowRight,ChevronLeft,ChevronRight,LoaderCircle} from 'lucide-react';
import {Slider} from '@/components/ui/slider';
import {Switch} from '@/components/ui/switch';
import {Checkbox} from '@/components/ui/checkbox';
import {RadioGroup,RadioGroupItem} from '@/components/ui/radio-group';
import {Tabs,TabsList,TabsTrigger,TabsContent} from '@/components/ui/tabs';
import {Select,SelectTrigger,SelectValue,SelectContent,SelectItem} from '@/components/ui/select';
import {TEXTURES,NAMES,SCALE,ALL_SETS,degrees,cardinality,factorial,permutation,degreeShift,degreeInvert,intervals,pcset,mod,type Config,type Texture} from '@/lib/music';
import {Piano} from '@/lib/piano';
import {PRESETS,DEFAULT_PRESET_ID,getPreset,presetConfig,matchesPreset} from '@/lib/presets';
import {Transport,type TimedBar} from '@/lib/transport';
import {registerTools} from '@/lib/webmcp';

function Choice({label,value,options,onChange,disabled=false}:{label:string;value:string;options:{value:string;label:string}[];onChange:(v:string)=>void;disabled?:boolean}) {
 return <div className="choice"><label>{label}</label><Select value={value} items={options} disabled={disabled} onValueChange={v=>v!==null&&onChange(String(v))}><SelectTrigger aria-label={label}><SelectValue/></SelectTrigger><SelectContent>{options.map(o=><SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent></Select></div>;
}
function Range({label,value,min,max,step=1,unit='',onChange}:{label:string;value:number;min:number;max:number;step?:number;unit?:string;onChange:(n:number)=>void}) {
 return <div className="range"><label>{label}<b>{Math.round(value*100)/100}{unit}</b></label><Slider aria-label={label} value={[value]} min={min} max={max} step={step} onValueChange={v=>onChange(Array.isArray(v)?v[0]:v)}/></div>;
}
function Toggle({label,checked,onChange}:{label:string;checked:boolean;onChange:(b:boolean)=>void}) {return <div className="switchline"><span>{label}</span><Switch aria-label={label} checked={checked} onCheckedChange={onChange}/></div>}
function SetWheel({mask,pcs,active}:{mask:number;pcs:number[];active:number[]}) {
 const dots=Array.from({length:7},(_,i)=>{const angle=(i/7)*Math.PI*2-Math.PI/2;return {x:150+108*Math.cos(angle),y:150+108*Math.sin(angle)};});
 const selected=dots.filter((_,i)=>mask&(1<<i));
 return <svg className="set-wheel" viewBox="0 0 300 300" role="img" aria-label={'当前音级：'+degrees(mask).join('、')}>
 <circle cx="150" cy="150" r="108" fill="none" stroke="#374352" strokeDasharray="2 7"/>
 {[72,40].map(r=><circle key={r} cx="150" cy="150" r={r} fill="none" stroke="#283240"/>)}
 {selected.length>1&&<polygon points={selected.map(p=>p.x+','+p.y).join(' ')} fill="#edc47d12" stroke="#edc47d" strokeWidth="1.5"/>}
 <text x="150" y="144" textAnchor="middle" fill="#e8edf4" fontSize="33" fontFamily="Georgia">{degrees(mask).length}</text><text x="150" y="167" textAnchor="middle" fill="#9ca8b7" fontSize="12">个音级</text>
 {dots.map((p,i)=>{const on=!!(mask&(1<<i));const lit=on&&active.includes(pcs[degrees(mask).indexOf(i+1)]);
 return <g key={i}><circle cx={p.x} cy={p.y} r={lit?23:20} fill={on?'#edc47d':'#191f28'} stroke={on?'#edc47d':'#4b596b'} strokeWidth={lit?4:1}/><text x={p.x} y={p.y+6} textAnchor="middle" fill={on?'#151719':'#a7b4c5'} fontSize="18">{i+1}</text></g>})}
 </svg>;
}
function PianoRoll({transport,now}:{transport:Transport|null;now:number}) {
 const notes=transport?.notes.filter(n=>n.time<=now&&n.end>=now-12)??[];
 return <div className="roll"><div className="roll-labels"><span>C8</span><span>F5</span><span>C3</span><span>A0</span></div><svg viewBox="0 0 960 190" preserveAspectRatio="none" role="img" aria-label="最近十二秒的实际发声音符。金色为旋律，蓝色为低音，灰色为内声部。">
 {Array.from({length:9},(_,i)=><line key={'h'+i} x1="0" y1={i*23.75} x2="960" y2={i*23.75} stroke="#2a3543"/>)}
 {Array.from({length:13},(_,i)=><line key={'v'+i} x1={i*80} y1="0" x2={i*80} y2="190" stroke="#26313d" strokeDasharray="2 5"/>)}
 {notes.map(n=><rect key={n.id} x={Math.max(0,900+(n.time-now)*75)} y={Math.max(2,184-(n.midi-21)*2.04)} width={Math.max(3,(Math.min(n.end,now)-Math.max(n.time,now-12))*75)} height="4" rx="2" fill={n.voice==='melody'?'#edc47d':n.voice==='bass'?'#83b5df':'#94a0b0'} opacity={.4+n.velocity*.6}/>)}
 <line x1="900" y1="0" x2="900" y2="190" stroke="#edc47d" opacity=".7"/>
 </svg>{notes.length===0&&<div className="roll-empty">开始演奏后，这里显示实时音符轨迹</div>}</div>;
}
function Research({apply}:{apply:(mask:number)=>void}) {
 const [a,setA]=useState(21),[b,setB]=useState(42),[rank,setRank]=useState(0),[filter,setFilter]=useState('3');
 const ds=degrees(a),order=permutation(a,rank);
 function choose(m:number){setA(m);setRank(0);}
 const result=[{label:'并集 A ∪ B',value:a|b},{label:'交集 A ∩ B',value:a&b},{label:'差集 A ∖ B',value:a&(~b)&127},{label:'补集 U ∖ A',value:a^127},{label:'音级轮转 D₁(A)',value:degreeShift(a,1)},{label:'音级反射 J₀(A)',value:degreeInvert(a)}];
 return <div className="research"><div className="research-intro"><div><span className="eyebrow">从枚举到运算</span><h2>127 个音集，一个紧凑的系统。</h2><p>附件中的每一行是一个无序音集，行内的各项是不同演奏顺序。把两者分开，就能直接生成音乐。</p></div><div className="research-stats"><b>13,699</b><span>原表中的有序排列总数</span></div></div>
 <div className="research-grid"><section className="panel research-card"><h3>① 音集成员</h3><p className="hint">选择 A。数字是音级，尚未指定调高。</p><div className="degree-row">{Array.from({length:7},(_,i)=><button key={i} aria-label={'音集 A 音级 '+(i+1)} aria-pressed={!!(a&(1<<i))} onClick={()=>choose(a^(1<<i))}>{i+1}</button>)}</div><div className="formula">A = {ds.length?'{ '+ds.join(', ')+' }':'∅'}</div><p className="hint">七位编码（从音级 7 到 1）：<code>{a.toString(2).padStart(7,'0')}</code><br/>整数编码 {a} = Σ 2⁽ᵈ⁻¹⁾。空集编码为 0，允许运算，不送入演奏。</p><button className="small-action" disabled={!a} onClick={()=>apply(a)}>将 A 用于作曲 <ArrowRight size={15}/></button></section>
 <section className="panel research-card"><h3>② 演奏顺序</h3><p className="hint">k 个不同音级有 k! 种排列，按序号即时求出。</p><div className="formula">{order.join(' → ')||'∅'}</div><div className="permutation-nav"><button className="icon-button" aria-label="上一个排列" disabled={!a} onClick={()=>setRank(mod(rank-1,factorial(ds.length)))}><ChevronLeft size={18}/></button><label>排列序号 <input aria-label="排列序号" type="number" min={1} max={factorial(ds.length)} value={rank+1} onChange={e=>setRank(Math.max(0,Math.min(factorial(ds.length)-1,Number(e.target.value)-1)))}/></label><span>/ {factorial(ds.length)}</span><button className="icon-button" aria-label="下一个排列" disabled={!a} onClick={()=>setRank(mod(rank+1,factorial(ds.length)))}><ChevronRight size={18}/></button></div><p className="hint">旋律可沿该顺序演奏；逆行、循环起点和换位能产生动机变体。重复音和节奏由作曲层补充，不属于原表的排列枚举。</p></section>
 <section className="panel research-card"><h3>③ 实际音高</h3><p className="hint">本版约定 1–7 = C 大调的七个音级。</p><div className="formula small-formula">{pcset(a).map(p=>NAMES[p]).join(' · ')||'∅'}</div><p className="hint">音级映射 [0, 2, 4, 5, 7, 9, 11]。再加调高 t、半音移位 s 和八度，得到 MIDI 音高。</p><p className="hint">C 调下半音移位 T₁：{pcset(a,0,1).map(p=>NAMES[p]).join(' · ')||'∅'}<br/>音级轮转 D₁：{pcset(degreeShift(a,1)).map(p=>NAMES[p]).join(' · ')||'∅'}</p><p className="hint">两种移位并不相同：D₁ 留在七音级系统内，T₁ 保持半音距离结构。</p></section></div>
 <section className="panel research-card"><div className="panel-title"><h3>音集运算</h3><span className="tag">U = {'{1,2,3,4,5,6,7}'}</span></div><div className="operand"><span>音集 B</span><div className="degree-row small">{Array.from({length:7},(_,i)=><button key={i} aria-label={'音集 B 音级 '+(i+1)} aria-pressed={!!(b&(1<<i))} onClick={()=>setB(b^(1<<i))}>{i+1}</button>)}</div><span className="hint">点击结果，将它设为 A</span></div><div className="operations">{result.map(r=><button key={r.label} onClick={()=>choose(r.value)}><span>{r.label}</span><b>{degrees(r.value).join(' · ')||'∅'}</b></button>)}</div><p className="hint">并集扩展和声；交集寻找连接声部；差集提取新材料；补集制造对比；音级轮转与反射改变音级关系。当前 A 的半音音程类向量：〈{intervals(pcset(a)).join(', ')}〉，可辅助比较音响密度，但不能单独判断调性。</p></section>
 <section className="panel research-card"><div className="panel-title"><h3>原表的 127 个音集</h3><Choice label="音集大小" value={filter} options={[{value:'all',label:'全部 127 个'},...Array.from({length:7},(_,i)=>({value:String(i+1),label:(i+1)+' 音集'}))]} onChange={setFilter}/></div><div className="catalogue">{ALL_SETS.filter(m=>filter==='all'||cardinality(m)===Number(filter)).map(m=><button className={m===a?'selected':''} key={m} onClick={()=>choose(m)}><span>#{ALL_SETS.indexOf(m)+1}</span><b>{degrees(m).join('')}</b><small>{factorial(cardinality(m))} 种排列</small></button>)}</div></section>
 <section className="research-note"><h3>作曲应用与当前实现</h3><p>当前引擎以自由、不等长的乐句组织四个发展阶段，每阶段八个乐句：“陈述—展开—对比—回归”，用共同音和三和弦亲和度选择后续音集，并在所选音集内安排低音与旋律。它是可控制的规则作曲原型；复杂曲式、严格对位与风格质量仍需要后续听辨迭代。</p><p>“无限”指没有预设结束时刻。只保存最近的事件与固定大小的采样缓存；页面休眠、后台节流或设备中断仍可能影响连续演奏。</p></section></div>;
}
export default function Home(){
 const [config,setConfig]=useState<Config>(()=>presetConfig(DEFAULT_PRESET_ID)),configRef=useRef<Config>(presetConfig(DEFAULT_PRESET_ID));
 const [selectedId,setSelectedId]=useState(DEFAULT_PRESET_ID),selectedRef=useRef(DEFAULT_PRESET_ID);
 const pianoRef=useRef<Piano|null>(null),transportRef=useRef<Transport|null>(null);
 const [playing,setPlaying]=useState(false),[ready,setReady]=useState(false),[loading,setLoading]=useState(false),[progress,setProgress]=useState(0),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [now,setNow]=useState(0),[current,setCurrent]=useState<TimedBar|null>(null),[history,setHistory]=useState<TimedBar[]>([]);
 const [tab,setTab]=useState('compose');
 function update(patch:Partial<Config>){const next={...configRef.current,...patch};configRef.current=next;setConfig(next);transportRef.current?.update(next);if(patch.mask!==undefined)transportRef.current?.composer.requestMask(patch.mask);}
 useEffect(()=>{
  const piano=new Piano(),transport=new Transport(piano,configRef.current);pianoRef.current=piano;transportRef.current=transport;
  transport.onError=message=>{setError(message);setPlaying(false);};
  window.chenPiano={init:()=>piano.init(setProgress).then(()=>setReady(true)),noteOn:(m,v=100,c=0)=>piano.noteOn(m,v,c),noteOff:(m,c=0)=>piano.noteOff(m,c),controlChange:(cc,v,c=0)=>piano.controlChange(cc,v,c),handleMIDI:d=>piano.handleMIDI(d),allNotesOff:()=>{transport.stop();setPlaying(false);},get ready(){return piano.ready;}};
  const unregister=registerTools(()=>({...configRef.current,presetId:selectedRef.current,modified:!matchesPreset(configRef.current,selectedRef.current),playing:transport.playing,current:transport.current()??null}),patch=>update(patch),()=>{transport.stop();setPlaying(false);},id=>selectPreset(id));
  let frame=0,last=0;const refresh=(ts:number)=>{if(ts-last>75){last=ts;const time=piano.context?.currentTime??0;setNow(time);setCurrent(transport.current()??null);setHistory(transport.bars.filter(b=>b.time<=time).slice(-6).reverse());}frame=requestAnimationFrame(refresh);};frame=requestAnimationFrame(refresh);
  const visibility=()=>{if(document.hidden&&transport.playing)setNotice('页面进入后台，浏览器可能限制连续播放。返回页面可恢复显示。');else setNotice('');};
  document.addEventListener('visibilitychange',visibility);
  return ()=>{cancelAnimationFrame(frame);document.removeEventListener('visibilitychange',visibility);unregister();transport.stop();piano.dispose();delete window.chenPiano;};
 },[]);
 async function enable(){
  setError('');setLoading(true);
  try{await pianoRef.current!.init(setProgress);setReady(true);pianoRef.current!.volume(configRef.current.volume);pianoRef.current!.reverb(configRef.current.reverb);return true;}
  catch(e){setError(e instanceof Error?e.message:String(e));return false;}finally{setLoading(false);}
 }
 async function togglePlay(){
  if(transportRef.current?.playing){transportRef.current.stop();setPlaying(false);return;}
  if(await enable()){transportRef.current!.start(configRef.current);setPlaying(true);}
 }
 function selectPreset(id:string,continuePlaying=transportRef.current?.playing??false){
  const chosen=getPreset(id),next=presetConfig(id,configRef.current.volume);
  selectedRef.current=id;setSelectedId(id);configRef.current=next;setConfig(next);setCurrent(null);setHistory([]);
  transportRef.current?.loadPreset(next,continuePlaying);setPlaying(transportRef.current?.playing??false);
  setNotice('已载入「'+chosen.name+'」'+(continuePlaying?'，从新的起始音集与移位重新演奏。':'，点击开始演奏即可试听。'));
 }
 function reset(){selectPreset(selectedRef.current,false);}
 async function audition(midi:number){if(loading)return;if(!pianoRef.current?.ready){if(!await enable())return;}const p=pianoRef.current!;await p.context!.resume();p.schedule(midi,.7,p.context!.currentTime,.7);}
 const chosenPreset=getPreset(selectedId),presetModified=!matchesPreset(config,selectedId);
 const bar=playing&&current?current:null,mask=bar?.mask??config.mask,shift=bar?.shift??(config.allowTranspose?config.transpose:0),texture=bar?.texture??config.texture;
 const liveTonic=bar?.tonic??config.tonic; const actualPcs=bar?.pcs??pcset(mask,liveTonic,shift),orderedPcs=degrees(mask).map(d=>mod(SCALE[d-1]+liveTonic+shift,12));
 const pedal=pianoRef.current?.pedalStatus;
 const activeMidi=transportRef.current?.notes.filter(n=>n.time<=now&&n.end>=now).map(n=>n.midi)??[];const active=activeMidi.map(m=>m%12);
 const selectMask=(m:number)=>{if(m){update({mask:m});setNotice(playing?'新音集将在下一乐句进入。':'已设置初始音集。');}};
 return <main className="studio"><header className="masthead"><div className="brand"><AudioLines/><div><h1>陈氏自然音集</h1><span>实时作曲工作台</span></div></div><div className="masthead-meta"><div className="copyright">© 2026 陈文戈 + ChatGPT</div><div className="sound-status"><i className={ready?'ready':''}/><span>{loading?'钢琴采样 '+progress+'%':ready?'Salamander C5 · 已就绪':'Salamander C5 · 点击演奏加载'}</span></div></div></header>
 <Tabs value={tab} onValueChange={v=>setTab(String(v))}><div className="topline"><TabsList variant="line"><TabsTrigger value="compose">实时作曲</TabsTrigger><TabsTrigger value="research">音集研究</TabsTrigger><TabsTrigger value="sound">钢琴音色</TabsTrigger></TabsList><span className="edition">DIATONIC / 01</span></div>
 <div className="transport"><div><span className="eyebrow">{playing?'正在生成 · '+(bar?.section??'准备进入'):'作曲工作台'}</span><h2>{playing?'第 '+String((bar?.index??0)+1).padStart(3,'0')+' 乐句':chosenPreset.name}</h2></div><div className="transport-actions">{config.rhythmMode==='meter'?<div className="beatlights" aria-label="当前拍">{[0,1,2,3].map(i=><i key={i} className={playing&&bar&&Math.floor((now-bar.time)/((bar.end-bar.time)/4))===i?'on':''}/>)}</div>:<span className="free-tag">自由呼吸</span>}<button className="icon-button" title="恢复当前预设并停止" aria-label="恢复当前预设并停止" onClick={reset}><RotateCcw size={19}/></button><button className="primary" disabled={loading} onClick={togglePlay}>{loading?<LoaderCircle className="spin" size={18}/>:playing?<Square size={16}/>:<Play size={18}/>} {loading?'加载钢琴 '+progress+'%':playing?'停止演奏':'开始演奏'}</button></div></div>
 {loading&&<div className="load-line"><div style={{width:progress+'%'}}/></div>}
 {error&&<div className="message error" role="alert">{error}<button onClick={()=>setError('')}>关闭</button></div>}
 {notice&&<div className="message" role="status">{notice}<button onClick={()=>setNotice('')}>关闭</button></div>}
 <TabsContent value="compose">
 <section className="panel preset-panel" aria-labelledby="preset-heading">
  <div className="panel-title"><div className="preset-title"><h3 id="preset-heading">从一种风格开始</h3><span className="preset-count">10 个整体预设</span></div><span className={'tag '+(presetModified?'custom-tag':'')}>{presetModified?'已微调 · '+chosenPreset.name:'当前 · '+chosenPreset.name}</span></div>
  <RadioGroup className="preset-grid" aria-label="整体风格预设" value={selectedId} onValueChange={value=>selectPreset(String(value))}>
   {PRESETS.map((p,i)=><label key={p.id} className={'preset-card '+(p.id===selectedId?'is-selected':'')}>
    <span className="preset-card-top"><span className="preset-number">{String(i+1).padStart(2,'0')}</span><RadioGroupItem value={p.id} aria-label={p.name}/></span>
    <strong>{p.name}</strong><span className="preset-character">{p.character}</span><span className="preset-material">{degrees(p.config.mask).join('')}<span>{p.config.allowTranspose?'T'+(p.config.transpose>=0?'+':'')+p.config.transpose+' 起':'自然音内'}</span></span>
   </label>)}
  </RadioGroup>
  <div className="preset-detail"><p>{chosenPreset.description}</p>{presetModified&&<button className="preset-restore" onClick={()=>selectPreset(selectedId)}>恢复此预设</button>}</div>
  <p className="micro">选择后可继续微调参数。演奏中切换会从新预设重新开始；总音量保持当前设置。</p>
 </section>
 <div className="workspace"><div className="main-column"><section className="panel current"><div className="panel-title"><h3>当前音集</h3><span className="tag">{NAMES[liveTonic]} 自然大调 · T{shift>=0?'+':''}{shift}</span></div><div className={'current-grid '+(cardinality(mask)>=6?'dense-set':'')}><div className="set-info"><div className={'set-large set-members set-count-'+cardinality(mask)} aria-label={'当前音级 '+degrees(mask).join('、')}>{degrees(mask).map(d=><span className="set-member" key={d}>{d}</span>)}</div><div className="pitch-names">{actualPcs.map(p=>NAMES[p]).join(' / ')}</div><p className="hint">{bar?.operation??'选择初始材料，然后开始演奏。'}</p><div className="degree-row">{Array.from({length:7},(_,i)=><button key={i} aria-label={'初始音集音级 '+(i+1)} aria-pressed={!!(config.mask&(1<<i))} onClick={()=>selectMask(config.mask^(1<<i))}>{i+1}</button>)}</div><p className="micro">上方按钮设置初始音集；圆图显示当前正在使用的音集。</p></div><SetWheel mask={mask} pcs={orderedPcs} active={playing?active:[]}/></div><div className="metrics"><div><span>成员编码 · 7 → 1</span><b className="mono">{mask.toString(2).padStart(7,'0')}</b></div><div><span>排列可能</span><b>{factorial(cardinality(mask))} 种</b></div><div><span>当前顺序</span><b>{(bar?.order??degrees(mask)).join(' → ')}</b></div></div></section>
 <section className="panel texture-panel"><div><span className="eyebrow">当前织体</span><h3>{TEXTURES[texture].name}</h3><p>{TEXTURES[texture].description}</p></div><svg width="116" height="48" viewBox="0 0 116 48" aria-hidden="true">{[0,1,2,3,4,5,6,7].map(i=><rect key={i} x={i*14} y={texture==='chord'?8:(i%4)*9+4} width="9" height={texture==='chord'?30:5} rx="2" fill={i%2===0?'#edc47d':'#83b5df'}/>)}</svg></section>
 <section className="panel pedal-panel"><div><span className={'pedal-light '+(playing&&pedal?.down?'down':'')}/><h3>延音踏板</h3><b>{!config.pedalEnabled?'关闭':!playing?'准备就绪':pedal?.down?'保持延响':'抬起 · 清理积响'}</b></div><span>积响 {pedal?.held??0} 音 · 已换 {pedal?.changes??0} 次</span><small>{playing?pedal?.reason:'随音乐自动换踏板'}</small></section>
 <section className="panel roll-panel"><div className="panel-title"><h3>实时音符</h3><div className="legend"><span><i/>旋律</span><span><i/>低音</span><span>过去 12 秒</span></div></div><PianoRoll transport={transportRef.current} now={now}/><div className="keyboard">{Array.from({length:25},(_,i)=>60+i).map(m=><button key={m} aria-label={'试听 '+NAMES[m%12]+(Math.floor(m/12)-1)} title={NAMES[m%12]+(Math.floor(m/12)-1)} className={(SCALE.includes(m%12)?'white':'black')+(playing&&activeMidi.includes(m)?' lit':'')} onClick={()=>audition(m)}>{m%12===0?'C'+(Math.floor(m/12)-1):''}</button>)}</div></section>
 <section className="panel history-panel"><div className="panel-title"><h3>最近的生成过程</h3><span className="micro">按实际播放时间更新</span></div>{history.length===0?<p className="hint">演奏开始后，将显示音集、织体与段落变化。</p>:<div className="history">{history.map(b=><div key={b.index}><span className="mono">{String(b.index+1).padStart(3,'0')}</span><b>{degrees(b.mask).join('·')}</b><span>T+{b.shift}</span><span>{TEXTURES[b.texture].name}</span><span>{b.section}</span></div>)}</div>}</section></div>
 <aside className="panel controls"><div className="panel-title"><h3>实时参数</h3><Music2 size={18}/></div><p className="micro">作曲参数在下一乐句生效</p>
 <Choice label="时间组织" value={config.rhythmMode} options={[{value:'free',label:'自由乐句 · 浪漫呼吸'},{value:'meter',label:'规则节拍 · 四拍'}]} onChange={v=>update({rhythmMode:v as Config['rhythmMode']})}/>
 <Range label={config.rhythmMode==='free'?'流动速度':'速度'} value={config.bpm} min={35} max={180} unit={config.rhythmMode==='meter'?" BPM":""} onChange={bpm=>update({bpm})}/>
 {config.rhythmMode==='free'&&<Range label="自由程度" value={config.freedom*100} min={0} max={100} unit="%" onChange={v=>update({freedom:v/100})}/>}
 <Range label="音符密度" value={Math.round(config.density*100)} min={15} max={100} unit="%" onChange={v=>update({density:v/100})}/>
 <Choice label="主音" value={String(config.tonic)} options={NAMES.map((label,i)=>({value:String(i),label}))} onChange={v=>update({tonic:Number(v)})}/>
 <Choice label="旋律起始音区" value={String(config.register)} options={[2,3,4,5].map(i=>({value:String(i),label:'以 C'+i+' 为起点'}))} onChange={v=>update({register:Number(v)})}/>
 <div className="control-divider"/><Toggle label="音集自动演化" checked={config.autoSet} onChange={autoSet=>update({autoSet})}/>
 <Choice label="音集连接方式" disabled={!config.autoSet} value={config.transition} options={[{value:'common',label:'共同音优先 · 调性引导'},{value:'degree',label:'七音级轮转 +1'},{value:'free',label:'同基数自由选集'}]} onChange={v=>update({transition:v as Config['transition']})}/>
 <Choice label="换集间隔" value={String(config.barsPerSet)} options={[1,2,4,8].map(i=>({value:String(i),label:i+' 乐句'}))} onChange={v=>update({barsPerSet:Number(v)})}/>
 <Toggle label="织体自动变化" checked={config.autoTexture} onChange={autoTexture=>update({autoTexture})}/>
 <Choice label="固定织体" disabled={config.autoTexture} value={config.texture} options={Object.entries(TEXTURES).map(([value,t])=>({value,label:t.name}))} onChange={v=>update({texture:v as Texture})}/>
 {config.autoTexture&&<div className="texture-palette"><label>参与变化的织体</label>{Object.entries(TEXTURES).map(([key,t])=><label className="texture-check" key={key}><Checkbox aria-label={'启用'+t.name} checked={config.texturePalette.includes(key as Texture)} disabled={config.texturePalette.length===1&&config.texturePalette.includes(key as Texture)} onCheckedChange={checked=>update({texturePalette:checked?[...config.texturePalette,key as Texture]:config.texturePalette.filter(x=>x!==key)})}/><span>{t.name}</span></label>)}<Choice label="织体保持" value={String(config.textureHold)} options={[1,2,4,8].map(n=>({value:String(n),label:n+' 个乐句'}))} onChange={v=>update({textureHold:Number(v)})}/></div>}
 <Choice label="展开音域" value={String(config.spread)} options={[1,2,3].map(n=>({value:String(n),label:n+' 个八度'}))} onChange={v=>update({spread:Number(v)})}/>
 <Choice label="复调声部" value={String(config.polyVoices)} options={[{value:'2',label:'两声部'},{value:'3',label:'三声部'}]} onChange={v=>update({polyVoices:Number(v)})}/>
 <Range label="和弦铺开时间" value={config.chordSpread} min={0} max={160} step={5} unit=" ms" onChange={chordSpread=>update({chordSpread})}/>
 <Range label="动机变异" value={Math.round(config.variation*100)} min={0} max={100} unit="%" onChange={v=>update({variation:v/100})}/>
 <div className="control-divider"/><Toggle label="允许半音移位" checked={config.allowTranspose} onChange={allowTranspose=>update({allowTranspose})}/>
 {config.allowTranspose&&<div className="transpose-controls"><Choice label="半音移位方式" value={config.transposeMode} options={[{value:'fixed',label:'固定移位'},{value:'step',label:'每次换集逐步移位'},{value:'fifths',label:'五度循环 +7'},{value:'smooth',label:'共同音优先移位'}]} onChange={v=>update({transposeMode:v as Config['transposeMode']})}/><Range label={config.transposeMode==='fixed'?'移位量':'起始移位（重新开始时）'} value={config.transpose} min={-11} max={11} unit=" 半音" onChange={transpose=>update({transpose})}/>{config.transposeMode==='step'&&<Range label="每次移动" value={config.step} min={-6} max={6} unit=" 半音" onChange={step=>update({step})}/>}<p className="micro">按换集间隔移动，整组音高共同变化；关闭后下一乐句回到 T0。</p></div>}
 <div className="control-divider"/><div className="panel-title"><h3>演奏拟人化</h3><AudioLines size={17}/></div><Range label="力度起伏 ±" value={config.velocityJitter*100} min={0} max={15} step={.5} unit="%" onChange={v=>update({velocityJitter:v/100})}/><Range label="起音松紧 ±" value={config.timingJitter} min={0} max={35} unit=" ms" onChange={timingJitter=>update({timingJitter})}/><Range label="句内速度起伏" value={config.rubato*100} min={0} max={6} step={.5} unit="%" onChange={v=>update({rubato:v/100})}/><p className="micro">轻微改变逐音力度、起音和时值；设为 0 可关闭对应变化。</p>
 <div className="control-divider"/><Toggle label="智能延音踏板" checked={config.pedalEnabled} onChange={pedalEnabled=>update({pedalEnabled})}/>
 {config.pedalEnabled&&<><Range label="换踏板复音阈值" value={config.pedalThreshold} min={6} max={24} unit=" 音" onChange={pedalThreshold=>update({pedalThreshold})}/><Range label="最长踩踏" value={config.pedalMaxHold} min={2} max={8} step={.5} unit=" s" onChange={pedalMaxHold=>update({pedalMaxHold})}/><p className="micro">音集改变、相邻音延响密集或达到阈值时，短暂抬起再踩下。</p></>}
 <div className="control-divider"/><div className="panel-title"><h3>钢琴输出</h3><Volume2 size={17}/></div><Range label="音量" value={Math.round(config.volume*100)} min={0} max={100} unit="%" onChange={v=>update({volume:v/100})}/><Range label="空间混响" value={Math.round(config.reverb*100)} min={0} max={65} unit="%" onChange={v=>update({reverb:v/100})}/><p className="micro">音量与混响即时生效</p><button className="small-action" onClick={()=>{transportRef.current?.stop();setPlaying(false);}}>全部静音 / 释放音符</button></aside></div></TabsContent>
 <TabsContent value="research"><Research apply={m=>{selectMask(m);setTab('compose');}}/></TabsContent>
 <TabsContent value="sound"><div className="sound-grid"><section className="panel research-card"><div className="panel-title"><h3>Salamander Grand Piano</h3><Music2 size={22}/></div><h2>Yamaha C5 原声钢琴采样</h2><p className="hint">本版选用 3 个力度层（v4 / v9 / v14），30 个采样音高覆盖 88 键；中间音高作少量重采样。力度既控制音量，也切换采样层。</p><div className="metrics"><div><span>力度层</span><b>3 层</b></div><div><span>钢琴范围</span><b>A0 – C8</b></div><div><span>采样加载</span><b>{ready?'完成':progress+'%'}</b></div></div><button className="primary" disabled={loading} onClick={()=>audition(60)}><Play size={17}/>{loading?'加载中 '+progress+'%':'试听中央 C'}</button><p className="hint">首次使用联网加载，当前页面内缓存复用。加载失败会提示重试，可再次点击重试。混响和包络为网页实现，未复现完整物理共鸣。</p><p className="hint">采样作者 <a href="https://github.com/Tonejs/audio/blob/master/salamander/README" target="_blank" rel="noreferrer">Alexander Holm</a> · <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noreferrer">CC BY 3.0</a><br/>网页格式由 <a href="https://github.com/tambien/Piano" target="_blank" rel="noreferrer">Tone Piano 项目</a>提供。此处作音量、包络、重采样与混响处理。</p></section>
 <section className="panel research-card touch-guide"><h3>让触键更接近人的演奏</h3><p className="hint">以稳定的节拍为骨架，让每个音的轻重、落键和收尾保留细小差异。工作台中的“演奏拟人化”可以边听边调。</p><div className="touch-item"><span>01</span><div><h3>力度起伏</h3><p>保留旋律重音与声部层次，再为每个音加入小幅力度变化，带动采样层与音量变化。</p></div></div><div className="touch-item"><span>02</span><div><h3>起音松紧</h3><p>将单个音的落键时间稍微提前或推后。默认 ±12 毫秒；自由模式的时值本身也不等距。</p></div></div><div className="touch-item"><span>03</span><div><h3>句内速度起伏</h3><p>自由模式使用不等长的乐句、非等距起音和句间呼吸；再加入小幅渐快渐慢与时值差异。规则模式则保留四拍框架。</p></div></div><p className="hint">智能延音踏板会在积响过多、和声材料改变或持续过久时换踏板。点击工作台下方的琴键可以试听单音；全部操作都在页面内完成。</p></section></div></TabsContent></Tabs>
 <footer><span>陈氏自然音集表 · 从音集到音乐</span><span>无预设时长 · 当前页面持续生成</span></footer></main>;
}
