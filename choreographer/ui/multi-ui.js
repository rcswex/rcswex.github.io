(function(root){
'use strict';
function secondsOf(value,key){return Number.isFinite(value[key])?value[key]/(value.time_unit==='ms'?1000:1):null;}
function timingOf(sentence){
 const durations=sentence.units.map(u=>secondsOf(u,'duration'));
 const offsets=sentence.units.map(u=>secondsOf(u,'start_offset')??0);
 const ends=durations.map((n,i)=>n===null?null:offsets[i]+n);
 const allTimed=durations.every(n=>n!==null);
 const minimum=Math.max(0,...ends.filter(n=>n!==null),...offsets);
 const derived=allTimed?Math.max(0,...ends):null;
 const explicit=secondsOf(sentence,'duration'),total=explicit??derived;
 // A visual extent for partially timed material is not an assigned sentence duration.
 const scale=total??(minimum>0?minimum:null);
 return {durations,offsets,ends,allTimed,minimum,derived,explicit,total,scale};
}
function mount(el,ctx){
 const project=ctx.getProject(),Core=ctx.core||root.TriAxisScoreCore,seconds=ctx.state.settings.timeMode==='PROJECT_ASSIGNED',wrap=document.createElement('div');wrap.className='v2-inline';el.appendChild(wrap);
 const top=document.createElement('div');top.className='v2-row';top.innerHTML='<button id="v2-multi-back">返回舞谱</button><span class="v2-status">'+(seconds?'指定秒数':'句序结构')+' · 时长可留空</span>';wrap.appendChild(top);top.querySelector('button').onclick=()=>goMainTab('score');
 for(const [text,method,stack]of [['撤销','undoProject','scoreHist'],['重做','redoProject','scoreRedo']]){const control=document.createElement('button');control.type='button';control.textContent=text;control.disabled=typeof ctx[method]!=='function'||!ctx.legacy[stack]?.length;control.onclick=()=>ctx[method]?.();top.appendChild(control);}
 document.onkeydown=e=>{if(ctx.legacy.mode!=='ref'||ctx.legacy.rtab!=='multi'||e.isComposing||document.getElementById?.('ovl')?.style.display==='block')return;const t=e.target;if(t&&(t.tagName==='INPUT'||t.tagName==='TEXTAREA'||t.tagName==='SELECT'||t.isContentEditable))return;if(!(e.ctrlKey||e.metaKey))return;const k=e.key.toLowerCase();if(k==='z'||k==='y'){e.preventDefault();if(k==='y'||e.shiftKey)ctx.redoProject?.();else ctx.undoProject?.();}};
 if(!project){const error=document.createElement('p');error.className='v2-error';error.textContent='当前舞谱尚未同步，请先修正未保存的修改。';wrap.appendChild(error);return;}
 if(!project.score.sentences.length){const empty=document.createElement('p');empty.className='v2-status';empty.textContent='舞谱成句后，这里显示身体轨与可选时长。';wrap.appendChild(empty);return;}
 const regions=ctx.profiles?.selectors?Object.keys(ctx.profiles.selectors):Array.from(new Set(Core.bodySelectors().map(Core.canonRegion)));
 const bilateral=new Set(ctx.profiles?.bilateral||['手','上臂','前臂','大腿','小腿','脚','臂','腿']);
 const table=document.createElement('table');table.className='v2-timing-grid';table.innerHTML='<thead><tr><th>句</th><th>单位／部位</th><th>开始 s</th><th>时长 s</th><th>结束后</th><th>时间关系</th></tr></thead>';const body=document.createElement('tbody');table.appendChild(body);const viewport=document.createElement('div');viewport.style.overflowX='auto';viewport.appendChild(table);wrap.appendChild(viewport);
 function findToken(id){for(const group of ctx.legacy.scoreUnits){const token=group.find(t=>t.id===id);if(token)return token;}throw Error('所选单位已变化，请重新选择');}
 function currentUnit(id){const p=ctx.getProject();if(!p)throw Error('当前舞谱尚未同步，无法提交修改');for(const sentence of p.score.sentences){const token=sentence.units.find(t=>t.id===id);if(token)return {project:p,sentence,token};}throw Error('所选单位已变化，请重新选择');}
 function editUnit(id,mutate,label,options={}){
  try{
   const current=currentUnit(id),next=Core.clone(current.token);mutate(next);
   if(Core.stableStringify(next)===Core.stableStringify(current.token))return true;
   if(options.timing){
    const errors=Core.validateTiming(next);if(errors.length)throw Error(errors[0].message);
    const proposed=timingOf({...current.sentence,units:current.sentence.units.map(t=>t.id===id?next:t)});
    if(proposed.explicit!==null&&proposed.minimum>proposed.explicit+1e-9)throw Error('单元结束超出已指定句长，请先调整句长或缩短单元');
   }
   if(options.region){
    if(!regions.includes(next.r))throw Error('请选择已登记的身体部位');
    const key=Core.tokenKey(next);
    if(current.sentence.units.some(t=>t.id!==id&&Core.tokenKey(t)===key))throw Error('本句已有该部位或对象，请选择其它部位');
    const after=Core.clone(current.project),sentence=after.score.sentences.find(s=>s.id===current.sentence.id);sentence.units=sentence.units.map(t=>t.id===id?next:t);
    const beforeIssues=new Set(Core.validateProject(current.project).formalIssues.map(i=>JSON.stringify(i)));
    const check=Core.validateProject(after),added=check.formalIssues.find(i=>!beforeIssues.has(JSON.stringify(i)));
    if(!check.formatValid||added)throw Error((check.errors[0]||added).message);
    if(ctx.profiles?.resolveAssignments){
     // A pre-existing conflicting pair stays a legacy issue even if specificity moves
     // the affected atoms; reject new conflicting unit pairs, not old records.
     const conflictKeys=units=>ctx.profiles.resolveAssignments(units).conflicts.flatMap(c=>c.clauseIndices.flatMap((i,k)=>c.clauseIndices.slice(k+1).map(j=>[units[i].id,units[j].id].sort().join(','))));
     const known=new Set(conflictKeys(current.sentence.units));
     if(conflictKeys(sentence.units).some(key=>!known.has(key)))throw Error('所选部位与本句其它单元存在未解决的覆盖冲突');
    }
   }
   return ctx.commitLegacy(()=>mutate(findToken(id)),label)!==false;
  }catch(error){ctx.notify(error.message,true);return false;}
 }
 function restoreUnitField(id,field,read){try{field.value=read(currentUnit(id).token);}catch(_){/* A stale editor cannot restore a removed unit. */}}
 function normalizeSeconds(token){if(token.time_unit==='ms'){if(Number.isFinite(token.duration))token.duration/=1000;if(Number.isFinite(token.start_offset))token.start_offset/=1000;}token.time_unit='s';}
 project.score.sentences.forEach((sentence,si)=>{
  const time=timingOf(sentence),times=time.durations;
  sentence.units.forEach((token,ti)=>{
   const tr=document.createElement('tr');if(ctx.legacy.scoreSel?.type==='tok'&&ctx.legacy.scoreSel.si===si&&ctx.legacy.scoreSel.ti===ti)tr.className='selected';
   const n=document.createElement('td');n.textContent=ti===0?String(si+1):'';tr.appendChild(n);
   const name=document.createElement('td'),choose=document.createElement('button');choose.textContent=scoreTok(token,'std');choose.onclick=()=>{ctx.legacy.scoreSel={type:'tok',si,ti};ctx.legacy.scoreAnchor=null;ctx.refresh();};name.appendChild(choose);
   const region=document.createElement('select'),isBody=!token.t||token.t==='body';region.setAttribute('aria-label','第'+(si+1)+'句第'+(ti+1)+'个单位部位');region.disabled=!isBody;region.style.display='block';region.style.marginTop='6px';
   if(isBody){
    const current=Core.canonRegion(token.r||'全身'),choices=regions.includes(current)?regions:[current,...regions];
    choices.forEach(r=>{const option=document.createElement('option');option.value=r;option.textContent=bilateral.has(r)?r+'（双侧）':r;region.appendChild(option);});region.value=current;
    region.onchange=()=>{const value=Core.canonRegion(region.value);if(!editUnit(token.id,t=>{t.r=value;},'已调整单元部位',{region:true}))restoreUnitField(token.id,region,t=>Core.canonRegion(t.r||'全身'));};
   }else{const option=document.createElement('option');option.value='';option.textContent='不适用';region.appendChild(option);region.value='';}
   name.appendChild(region);tr.appendChild(name);
   const start=document.createElement('td'),offset=document.createElement('input');offset.type='number';offset.min='0';offset.step='any';offset.placeholder='0';offset.value=secondsOf(token,'start_offset')??'';offset.title='相对于本句开始；留空即同时开始';offset.setAttribute('aria-label','第'+(si+1)+'句第'+(ti+1)+'个单位开始偏移秒');start.appendChild(offset);tr.appendChild(start);
   offset.onchange=()=>{
    const value=offset.value===''?null:Number(offset.value);
    if(value!==null&&(!Number.isFinite(value)||value<0)){restoreUnitField(token.id,offset,t=>secondsOf(t,'start_offset')??'');ctx.notify('开始偏移应为零或正数，留空即零',true);return;}
    if(!editUnit(token.id,t=>{if(value===null)delete t.start_offset;else{normalizeSeconds(t);t.start_offset=value;}},'已调整单元开始偏移',{timing:true}))restoreUnitField(token.id,offset,t=>secondsOf(t,'start_offset')??'');
   };
   const timing=document.createElement('td'),input=document.createElement('input');input.type='number';input.min='0.001';input.step='any';input.placeholder='可留空';input.value=times[ti]??'';input.setAttribute('aria-label','第'+(si+1)+'句第'+(ti+1)+'个单位时长秒');timing.appendChild(input);tr.appendChild(timing);
   input.onchange=()=>{
    const value=input.value===''?null:Number(input.value);
    if(value!==null&&(!Number.isFinite(value)||value<=0)){restoreUnitField(token.id,input,t=>secondsOf(t,'duration')??'');ctx.notify('时长应大于零，或留空',true);return;}
    if(!editUnit(token.id,t=>{if(value===null)delete t.duration;else{normalizeSeconds(t);t.duration=value;}},'已调整单元时长',{timing:true}))restoreUnitField(token.id,input,t=>secondsOf(t,'duration')??'');
   };
   const end=document.createElement('td'),select=document.createElement('select');select.innerHTML='<option value="">按登记规则</option><option value="HOLD_PREVIOUS">延续状态</option><option value="INACTIVE">不活动</option>';select.value=token.end_state||'';select.title='只影响指定秒数中的结束后态；可选的作品分析约定';select.onchange=()=>ctx.commitLegacy(()=>{const t=findToken(token.id);if(select.value)t.end_state=select.value;else delete t.end_state;},'已调整指定后态');end.appendChild(select);tr.appendChild(end);
   const track=document.createElement('td'),bar=document.createElement('div');bar.className='v2-trackbar';const fill=document.createElement('div');fill.className='v2-trackfill'+(times[ti]===null?' unknown':'');
   const left=time.scale?Math.min(100,time.offsets[ti]/time.scale*100):0;
   fill.style.left=left+'%';fill.style.width=(times[ti]!==null&&time.scale?Math.max(0,Math.min(100-left,times[ti]/time.scale*100)):100-left)+'%';
   fill.title=times[ti]===null?(time.offsets[ti]+'秒开始；时长未指定'):(time.offsets[ti]+'—'+Number(time.ends[ti].toFixed(9))+'秒');
   if(time.total===null&&time.scale)fill.title+='；仅按已填时间显示，句长未确定';
   bar.appendChild(fill);track.appendChild(bar);
   if(times[ti]!==null&&time.scale>0){
    fill.className+=' editable';bar.title='拖动移动，拖右端调整时长，Esc取消';
    const handle=document.createElement('span');handle.className='v2-track-resize';handle.setAttribute('aria-hidden','true');fill.appendChild(handle);
    const preview=document.createElement('output');preview.className='v2-track-preview';preview.setAttribute('aria-live','polite');track.appendChild(preview);
    let drag=null;
    const show=(start,length)=>{fill.style.left=start/time.scale*100+'%';fill.style.width=length/time.scale*100+'%';};
    const reset=()=>{fill.className=fill.className.replace(/\s+(dragging|invalid)\b/g,'');fill.style.left=left+'%';fill.style.width=times[ti]/time.scale*100+'%';preview.textContent='';offset.value=secondsOf(token,'start_offset')??'';input.value=times[ti];};
    const stop=()=>{const saved=drag;drag=null;if(saved&&fill.hasPointerCapture?.(saved.pointerId))fill.releasePointerCapture(saved.pointerId);root.removeEventListener?.('keydown',cancelKey,true);root.removeEventListener?.('blur',cancelDrag);return saved;};
    const cancelDrag=()=>{if(!drag)return;stop();reset();};
    const cancelKey=e=>{if(e.key==='Escape'&&drag){e.preventDefault();e.stopPropagation();cancelDrag();}};
    const propose=e=>{
     if(!drag||e.pointerId!==drag.pointerId)return;
     const delta=Math.round((e.clientX-drag.x)/drag.width*time.scale*1000)/1000;
     const start=drag.mode==='move'?Math.max(0,drag.start+delta):drag.start;
     const length=drag.mode==='resize'?Math.max(.001,drag.length+delta):drag.length;
     drag.next={start:Number(start.toFixed(9)),length:Number(length.toFixed(9))};
     drag.changed=Math.abs(drag.next.start-drag.start)>1e-9||Math.abs(drag.next.length-drag.length)>1e-9;
     const invalid=time.explicit!==null&&start+length>time.explicit+1e-9;
     fill.className=fill.className.replace(/\s+invalid\b/g,'')+(invalid?' invalid':'');show(start,length);
     offset.value=drag.next.start;input.value=drag.next.length;
     preview.textContent=start.toFixed(3)+'—'+(start+length).toFixed(3)+' s'+(invalid?' · 超出句长':' · 预览');
    };
    fill.onpointerdown=e=>{
     if(e.button!==0||drag)return;
     try{
      const current=currentUnit(token.id),width=bar.getBoundingClientRect().width;
      if(!(width>0)||Core.stableStringify(current.sentence)!==Core.stableStringify(sentence))throw Error('时间轨已变化，请刷新后拖动');
      e.preventDefault();e.stopPropagation();
      drag={pointerId:e.pointerId,x:e.clientX,width,mode:e.target===handle?'resize':'move',start:time.offsets[ti],length:times[ti],projectId:current.project.project_id,revision:current.project.revision,sentence:Core.stableStringify(current.sentence),changed:false,next:{start:time.offsets[ti],length:times[ti]}};
      fill.setPointerCapture?.(e.pointerId);fill.className+=' dragging';root.addEventListener?.('keydown',cancelKey,true);root.addEventListener?.('blur',cancelDrag);
     }catch(error){stop();reset();ctx.notify(error.message,true);}
    };
    fill.onpointermove=e=>{if(drag&&e.pointerId===drag.pointerId){e.preventDefault();propose(e);}};
    fill.onpointerup=e=>{
     if(!drag||e.pointerId!==drag.pointerId)return;e.preventDefault();propose(e);const saved=stop();
     if(!saved.changed){reset();return;}
     try{
      const current=currentUnit(token.id);
      if(fill.isConnected===false||current.project.project_id!==saved.projectId||current.project.revision!==saved.revision||Core.stableStringify(current.sentence)!==saved.sentence)throw Error('拖动期间工程已变化，本次预览未提交');
      if(!editUnit(token.id,t=>{normalizeSeconds(t);if(saved.mode==='move')t.start_offset=saved.next.start;else t.duration=saved.next.length;},saved.mode==='move'?'已移动单元时间':'已调整单元时长',{timing:true})){reset();return;}
      preview.textContent='';fill.className=fill.className.replace(/\s+(dragging|invalid)\b/g,'');
     }catch(error){reset();ctx.notify(error.message,true);}
    };
    fill.onpointercancel=cancelDrag;fill.onlostpointercapture=cancelDrag;
   }
   tr.appendChild(track);body.appendChild(tr);
  });
  const meta=document.createElement('tr'),cell=document.createElement('td');cell.colSpan=6;cell.className='v2-status';const label=document.createElement('label');label.textContent='第'+(si+1)+'句句长 ';const value=document.createElement('input');value.type='number';value.min='0.001';value.step='any';value.placeholder=time.derived===null?'自动／未指定':String(time.derived);value.value=time.explicit??'';value.setAttribute('aria-label','第'+(si+1)+'句显式句长秒');label.appendChild(value);label.appendChild(document.createTextNode(' s'+(time.derived!==null?' · 自动值 '+Number(time.derived.toFixed(4))+'s':' · 未指定秒数时保留句序')));cell.appendChild(label);
  if(time.explicit!==null&&time.explicit+1e-9<time.minimum){const warning=document.createElement('span');warning.className='v2-error';warning.textContent=' · 已指定句长短于单元结束位置';cell.appendChild(warning);}
  meta.appendChild(cell);body.appendChild(meta);
  value.onchange=()=>{
   const n=value.value===''?null:Number(value.value);
   const current=ctx.getProject()?.score.sentences.find(s=>s.id===sentence.id);
   if(!current){ctx.notify('所选句子已变化，请重新选择',true);return;}
   const latest=timingOf(current);
   if(n!==null&&(!Number.isFinite(n)||n<=0||n+1e-9<latest.minimum)){value.value=latest.explicit??'';ctx.notify('句长须容纳本句已指定的单元，或留空使用自动值',true);return;}
   const committed=ctx.commitLegacy(()=>{const map=ctx.legacy.scoreSentenceTiming||(ctx.legacy.scoreSentenceTiming={}),saved=map[sentence.id]||{};if(n===null)delete saved.duration;else{if(saved.time_unit==='ms'&&Number.isFinite(saved.start_offset))saved.start_offset/=1000;saved.duration=n;saved.time_unit='s';}map[sentence.id]=saved;},'已调整句长');
   if(committed===false)value.value=latest.explicit??'';
  };
 });
}
root.TriAxisMultiUI={mount};
})(globalThis);
