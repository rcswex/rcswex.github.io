(function(root){
'use strict';
function element(tag,text,className){const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(className)el.className=className;return el;}
function clear(el){el.innerHTML='';}
function append(parent,tag,text,className){const el=element(tag,text,className);parent.appendChild(el);return el;}
function button(parent,text,click){const el=append(parent,'button',text);el.type='button';el.onclick=click;return el;}
function labelInput(parent,labelText,tag='input'){const label=append(parent,'label',labelText),input=append(label,tag);input.setAttribute('aria-label',labelText);return input;}
function sourceButtons(parent,text,spans,hooks,prefix='原文：'){for(const s of spans||[]){const b=button(parent,prefix+text.slice(s.start,s.end),()=>hooks.selectSource?.(s.start,s.end));b.title=s.start+'—'+s.end;b.disabled=typeof hooks.selectSource!=='function';}}
function notify(ctx,local,text,error=true){local.textContent=text;local.className=error?'v2-error':'v2-status';ctx.notify?.(text,error);}
function api(hooks){const kernel=root.TriAxisTranslationLattice;if(!kernel||!hooks?.env)throw new TypeError('翻译候选结构核尚未就绪');return kernel;}
function reviseEventRelation(lattice,change,L,env){
 const copy=x=>JSON.parse(JSON.stringify(x)),value=copy(lattice),reason=String(change.reason||'').trim();
 if(!reason)throw Error('请填写关系判断的理由');
 const from=value.events.find(e=>e.id===change.fromEvent),to=value.events.find(e=>e.id===change.toEvent);
 if(!from||!to||from===to)throw Error('请选择两个不同的现有事件');
 if(!['SEQUENCE','PARALLEL','UNKNOWN'].includes(change.relation))throw Error('请选择有效的事件关系');
 if(!Array.isArray(value.edges))throw Error('当前关系记录格式无效');
 const before=change.edgeId?value.edges.find(e=>e.id===change.edgeId):null;
 if(change.edgeId&&!before)throw Error('原关系已变化，请重新选择');
 if(before&&(before.chainRef||before.allowedPairs))throw Error('这条关系含登记链或候选配对约束，请保留约束并整体复核');
 if(!before&&value.edges.some(e=>e.fromEvent===from.id&&e.toEvent===to.id||e.fromEvent===to.id&&e.toEvent===from.id))throw Error('两事件已有关系，请选取已有关系后修订');
 const spans=before?.sourceSpans||[...from.sourceSpans,...to.sourceSpans].filter((s,i,a)=>a.findIndex(t=>t.start===s.start&&t.end===s.end)===i);
 const revision=(Number.isSafeInteger(value.revision)?value.revision:0)+1;
 let id=before?.id||'review-edge-'+revision;while(!before&&value.edges.some(e=>e.id===id))id+='x';
 const after={...(before||{}),id,fromEvent:from.id,toEvent:to.id,relation:change.relation,edgeKind:change.relation==='SEQUENCE'?change.edgeKind:null,sourceSpans:copy(spans),basis:'USER_INTERPRETATION',alignmentBasis:before?'PRESERVED_SOURCE_RELATION_ANCHORS':'EVENT_ENDPOINT_ANCHORS_NOT_RELATION_EVIDENCE',manualReview:{method:'USER_REVIEWED_EVENT_RELATION',reason}};
 if(before)value.edges[value.edges.indexOf(before)]=after;else value.edges.push(after);
 from.temporalRelation='UNKNOWN';to.temporalRelation='UNKNOWN';value.revision=revision;
 if(value.history!=null&&!Array.isArray(value.history))throw Error('关系修订历史格式无效，原稿保持不变');
 value.history=[...(value.history||[]),{type:'USER_REVIEWED_EVENT_RELATION',revision,reason,before:before?copy(before):null,after:copy(after)}];
 const checked=L.validateLattice(value,env);if(!checked.ok)throw Error(checked.issues.map(i=>i.message).join('；'));
 return value;
}
function mountLexical(parent,prepared,ctx,hooks){
 const L=api(hooks),wrap=append(parent,'div',undefined,'v2-inline'),intro=append(wrap,'div','人工有序字对 · 尚无语义评分','v2-status'),list=append(wrap,'div'),pager=append(wrap,'div',undefined,'v2-row'),status=append(wrap,'div',undefined,'v2-status'),actions=append(wrap,'div',undefined,'v2-row');
 const mappings=new Map(),slots=prepared.slots.filter(s=>s.kind!=='SEPARATOR'),pageSize=8;let page=0,busy=false;
 const resolve=button(actions,'确认逐字对齐',async()=>{
  if(busy)return;const result=L.alignLexical(prepared,[...mappings.values()],hooks.env);
  if(!result.ok){notify(ctx,status,result.issues.map(i=>i.message).join('；'));return;}
  if(typeof hooks.onLexicalResolved!=='function'){notify(ctx,status,'尚未接入采纳操作');return;}
  busy=true;resolve.disabled=true;
  try{const accepted=await hooks.onLexicalResolved(result);if(accepted!==false)notify(ctx,status,'已确认人工逐字对齐',false);}catch(error){notify(ctx,status,error.message);}finally{busy=false;resolve.disabled=false;}
 });
 function render(){
  clear(list);clear(pager);
  for(const slot of slots.slice(page*pageSize,(page+1)*pageSize)){
   const row=append(list,'div',undefined,'v2-candidate');row.style.marginBottom='8px';sourceButtons(row,prepared.sourceText,slot.sourceSpans,hooks);
   if(slot.kind!=='BINARY_REQUIRED'){append(row,'span',' → '+(slot.kind==='DIRECT_OPERATOR'?'【'+slot.operator+'：'+slot.source+'】':slot.fixedTarget.join('—')),'v2-status');if(slot.normalization)append(row,'div','同组重复已归一；来源范围保留','v2-status');continue;}
   const stored=mappings.get(slot.id)||{slotId:slot.id,targetPair:['',''],reason:''},fields=append(row,'div',undefined,'v2-row'),first=labelInput(fields,'第一字（'+slot.sourceText+'）','select'),second=labelInput(fields,'第二字（'+slot.sourceText+'）','select');
   function options(select,selected,excluded){clear(select);const empty=append(select,'option','请选择');empty.value='';for(const glyph of prepared.pool.members){const option=append(select,'option',glyph);option.value=glyph;option.disabled=glyph===excluded;}select.value=selected;}
   options(first,stored.targetPair[0]);options(second,stored.targetPair[1],stored.targetPair[0]);
   const reason=labelInput(row,'选取理由（'+slot.sourceText+'）','textarea');reason.value=stored.reason;reason.rows=2;reason.maxLength=2000;reason.style.width='100%';reason.style.boxSizing='border-box';
   function save(){mappings.set(slot.id,{slotId:slot.id,targetPair:[first.value,second.value],reason:reason.value});status.textContent='';}
   first.onchange=()=>{if(second.value===first.value)second.value='';options(second,second.value,first.value);save();};second.onchange=save;reason.oninput=save;
  }
  const previous=button(pager,'上一页',()=>{if(page){page--;render();}});previous.disabled=page===0;
  append(pager,'span',(page+1)+' / '+Math.max(1,Math.ceil(slots.length/pageSize)),'v2-status');const next=button(pager,'下一页',()=>{if((page+1)*pageSize<slots.length){page++;render();}});next.disabled=(page+1)*pageSize>=slots.length;
  intro.textContent='人工有序字对 · '+prepared.pool.count+'个球内字全部可选 · 尚无语义评分';
 }
 render();return {getMappings:()=>JSON.parse(JSON.stringify([...mappings.values()])),destroy:()=>wrap.remove?.()};
}
function mountLattice(parent,lattice,ctx,hooks){
 const L=api(hooks),Core=hooks.env.core,wrap=append(parent,'div',undefined,'v2-inline'),eventsHost=append(wrap,'div'),reviewRow=append(wrap,'div',undefined,'v2-field'),reason=labelInput(reviewRow,'选取组合的理由','textarea');reason.rows=2;reason.maxLength=2000;reason.style.width='100%';reason.style.boxSizing='border-box';
 const summary=append(wrap,'div',undefined,'v2-status'),results=append(wrap,'div'),pager=append(wrap,'div',undefined,'v2-row'),status=append(wrap,'div',undefined,'v2-status'),chosen=new Map();let offset=0,busy=false,current=null;
 const initial=L.validateLattice(lattice,hooks.env);
 for(const event of initial.events){
  const card=append(eventsHost,'details',undefined,'v2-settings');card.open=true;append(card,'summary','事件 '+event.id);const sources=append(card,'div',undefined,'v2-row');sourceButtons(sources,lattice.sourceText,event.sourceSpans,hooks);
  append(card,'div','主体：'+(typeof event.actor==='string'?event.actor:'未指定')+' · 部位：'+(Array.isArray(event.body)?event.body.join('、'):event.body||'未指定'),'v2-status');
  const select=labelInput(card,'事件 '+event.id+' 的候选','select'),all=append(select,'option','全部合法候选');all.value='';
  for(const candidate of event.candidates){const option=append(select,'option',candidate.id+' · '+(candidate.project?Core.renderText(candidate.project):'结构无效'));option.value=candidate.id;option.disabled=!candidate.ok;}
  select.value='';const details=append(card,'div',undefined,'v2-status');
  const issues=event.candidates.flatMap(c=>c.issues.map(i=>c.id+'：'+i.message));if(issues.length)append(card,'div',issues.join('；'),'v2-error');
  select.onchange=()=>{if(select.value)chosen.set(event.id,select.value);else chosen.delete(event.id);const c=event.candidates.find(c=>c.id===select.value);details.textContent=c?.reason||'';offset=0;renderPaths();};
 }
 const relations=append(wrap,'details',undefined,'v2-settings');append(relations,'summary','事件关系');
 const relationList=append(relations,'div'),editRow=append(relations,'div',undefined,'v2-row');
 const existing=labelInput(editRow,'修订关系','select'),from=labelInput(editRow,'起始事件','select'),to=labelInput(editRow,'目标事件','select'),relation=labelInput(editRow,'时间关系','select'),kind=labelInput(editRow,'转接方式','select');
 const relationReason=labelInput(relations,'关系判断理由','textarea');relationReason.rows=2;relationReason.maxLength=2000;relationReason.style.width='100%';relationReason.style.boxSizing='border-box';
 function addOptions(select,items){clear(select);for(const [value,text]of items){const item=append(select,'option',text);item.value=value;}}
 addOptions(existing,[['','添加关系'],...(lattice.edges||[]).map(e=>[e.id,e.fromEvent+' → '+e.toEvent])]);
 for(const select of [from,to])addOptions(select,initial.events.map(e=>[e.id,e.id+' · '+(e.sourceSpans||[]).map(s=>lattice.sourceText.slice(s.start,s.end)).join(' ')]));
 from.value=initial.events[0]?.id||'';to.value=initial.events[1]?.id||initial.events[0]?.id||'';
 addOptions(relation,[['SEQUENCE','先后'],['PARALLEL','共时'],['UNKNOWN','未定']]);relation.value='SEQUENCE';
 addOptions(kind,[['UNKNOWN','未定'],['ORDINARY','普通转接'],['CONTINUOUS','连续'],['HARD_CUT','硬切'],['CROSS_ARC','跨弧'],['CROSS_ARC_CONTINUOUS','跨弧连续'],['CROSS_ARC_HARD_CUT','跨弧硬切'],['PREPARATION','准备']]);kind.value='UNKNOWN';
 relation.onchange=()=>{kind.disabled=relation.value!=='SEQUENCE';};
 existing.onchange=()=>{const edge=lattice.edges.find(e=>e.id===existing.value);if(edge){from.value=edge.fromEvent;to.value=edge.toEvent;relation.value=edge.relation;kind.value=edge.edgeKind||'UNKNOWN';relationReason.value='';}relation.onchange();};
 const saveRelation=button(relations,'保存关系判断',async()=>{
  if(busy)return;if(typeof hooks.onLatticeRevised!=='function'){notify(ctx,status,'当前入口尚未接入关系保存');return;}
  let next;try{next=reviseEventRelation(lattice,{edgeId:existing.value,fromEvent:from.value,toEvent:to.value,relation:relation.value,edgeKind:kind.value,reason:relationReason.value},L,hooks.env);}catch(error){notify(ctx,status,error.message);return;}
  busy=true;saveRelation.disabled=true;
  try{const accepted=await hooks.onLatticeRevised(next,JSON.parse(JSON.stringify(lattice)));if(accepted!==false){lattice=next;current=null;offset=0;addOptions(existing,[['','添加关系'],...lattice.edges.map(e=>[e.id,e.fromEvent+' → '+e.toEvent])]);existing.value='';relationReason.value='';renderPaths();notify(ctx,status,'关系判断已保存，请重新检查组合',false);}}catch(error){notify(ctx,status,error.message);}finally{busy=false;saveRelation.disabled=false;}
 });saveRelation.disabled=typeof hooks.onLatticeRevised!=='function';
 append(relations,'div','原文链接用于定位；关系判断及理由作为人工修订保存。','v2-status');
 function filtered(){const value=JSON.parse(JSON.stringify(lattice));for(const e of value.events)if(chosen.has(e.id))e.candidates=e.candidates.filter(c=>c.id===chosen.get(e.id));
  // A transition whitelist may refer to filtered-out choices. Keep only the
  // relevant pairs rather than claiming those source candidates never existed.
  for(const edge of value.edges||[])if(Array.isArray(edge.allowedPairs)){const from=value.events.find(e=>e.id===edge.fromEvent),to=value.events.find(e=>e.id===edge.toEvent);edge.allowedPairs=edge.allowedPairs.filter(p=>from?.candidates.some(c=>c.id===p.fromCandidateId)&&to?.candidates.some(c=>c.id===p.toCandidateId));}return value;
 }
 function renderPaths(){
  clear(results);clear(pager);status.textContent='';
  try{current=L.enumeratePaths(filtered(),hooks.env,{offset,limit:4,maxCombinations:4096});}catch(error){notify(ctx,status,error.message);return;}
  clear(relationList);for(const edge of lattice.edges||[]){const row=append(relationList,'div',undefined,'v2-row');append(row,'span',edge.fromEvent+({SEQUENCE:' → ',PARALLEL:' ∥ ',UNKNOWN:' ? '}[edge.relation]||' ? ')+edge.toEvent,'v2-status');sourceButtons(row,lattice.sourceText,edge.sourceSpans,hooks,'关联原文：');}
  for(const pair of current.validation.topology?.unresolvedPairs||[])append(relationList,'div',pair.fromEvent+' 与 '+pair.toEvent+'：关系待定','v2-warning');
  if(!current.validation.ok){summary.textContent='候选结构需要修正';append(results,'div',current.validation.issues.map(i=>i.message).join('；'),'v2-error');return;}
  if(current.status==='LIMIT_EXCEEDED'||current.status==='COMBINATION_COUNT_OVERFLOW'){summary.textContent='组合超出本次检查上限，请先在事件中缩小候选范围。';return;}
  summary.textContent='合法组合 '+(current.totalPaths??0)+' 个 · 枚举顺序，不代表推荐';
  const unknown=current.validation.unresolved.map(i=>i.message);if(unknown.length)append(results,'div',[...new Set(unknown)].join('；'),'v2-status');
  if(!current.paths.length){append(results,'div',current.rejectionSamples?.[0]?.issues.map(i=>i.message).join('；')||'当前组合没有可确认的完整路径','v2-error');return;}
  current.paths.forEach((path,i)=>{
   const card=append(results,'div',undefined,'v2-candidate');card.style.margin='8px 0';append(card,'div','组合 '+(offset+i+1),'v2-status');append(card,'div',Core.renderText(path.project),'v2-text');
   if(path.unresolved.length)append(card,'div',[...new Set(path.unresolved.map(u=>u.message))].join('；'),'v2-status');
   const trace=append(card,'details',undefined,'v2-settings');append(trace,'summary','原文回查');for(const node of path.trace.nodes){const row=append(trace,'div',undefined,'v2-row');sourceButtons(row,lattice.sourceText,node.sourceSpans,hooks,node.eventId+' / 节点：');}for(const edge of path.trace.edges){const row=append(trace,'div',undefined,'v2-row');sourceButtons(row,lattice.sourceText,edge.sourceSpans,hooks,'关系：');}
   const accept=button(card,'选取这个组合',async()=>{
    if(busy)return;if(!reason.value.trim()){notify(ctx,status,'请填写选取这个组合的理由');reason.focus?.();return;}
    if(typeof hooks.onPathChosen!=='function'){notify(ctx,status,'尚未接入采纳操作');return;}
    busy=true;accept.disabled=true;
    try{const picked=JSON.parse(JSON.stringify(path));picked.reviewReason=reason.value.trim();picked.reviewOffset=offset;picked.reviewSelection=Object.fromEntries(chosen);picked.review={method:'USER_CHOSEN_STRUCTURAL_PATH',reason:picked.reviewReason,semanticScore:null,margin:null,machineRecommended:false};const accepted=await hooks.onPathChosen(picked);if(accepted!==false)notify(ctx,status,'已确认人工选取的结构组合',false);}catch(error){notify(ctx,status,error.message);}finally{busy=false;accept.disabled=false;}
   });
  });
  const previous=button(pager,'上一页组合',()=>{offset=Math.max(0,offset-4);renderPaths();});previous.disabled=offset===0;const next=button(pager,'下一页组合',()=>{if(current.nextOffset!==null){offset=current.nextOffset;renderPaths();}});next.disabled=current.nextOffset===null;
 }
 renderPaths();return {getSelection:()=>Object.fromEntries(chosen),getPage:()=>current,getLattice:()=>JSON.parse(JSON.stringify(lattice)),destroy:()=>wrap.remove?.()};
}
root.TriAxisTranslationLatticeUI=Object.freeze({mountLexical,mountLattice,reviseEventRelation});
})(globalThis);
