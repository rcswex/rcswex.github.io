(function(root){
'use strict';
const R=root.TriAxisCreativeReview,states=new WeakMap();
if(!R)return;
const labels={WITHIN_TARGET:'在目标内',OUTSIDE_TARGET:'在目标外',PARTLY_OVERLAPS:'部分重合',UNKNOWN:'条件未明',ABSENT:'等待数值',STALE:'等待当前数值',INVALID:'数值待核查',SOURCE_MISSING:'来源句已缺失'};
const finite=x=>typeof x==='number'&&Number.isFinite(x),num=x=>finite(x)?String(Number(x.toFixed(4))):'未定',pct=x=>finite(x)?String(Number((x*100).toFixed(2)))+'%':'未定';
function element(tag,text,parent){const el=document.createElement(tag);if(text!=null)el.textContent=text;if(parent)parent.appendChild(el);return el;}
function button(parent,text,fn){const el=element('button',text,parent);el.type='button';el.onclick=fn;return el;}
function control(parent,label,type='text'){const wrap=element('label',label,parent),input=element('input',null,wrap);input.type=type;input.setAttribute('aria-label',label);return input;}
function state(ctx){let s=states.get(ctx);if(!s){s={host:null,projectId:null,readEpoch:null,selectedIds:[],open:false,leftId:'',rightId:''};states.set(ctx,s);}return s;}
function uid(){return 'review_'+(root.crypto?.randomUUID?.()||Date.now().toString(36)+'_'+Math.random().toString(36).slice(2));}
function notify(ctx,fn){try{return fn();}catch(e){ctx.notify(e.message,true);return false;}}
function storeFor(project){return R.readStore(project.materials.translationWorkspace?.creativeReview);}
function monitor(ctx){return typeof ctx.reviewMonitorSnapshot==='function'?ctx.reviewMonitorSnapshot():ctx.state.reviewMonitorSnapshot||null;}
function write(ctx,project,type,record,remove=false,epoch=ctx.state.projectReadEpoch){
 return ctx.commitLegacy(()=>{const current=ctx.getProject();if(!current||current.project_id!==project.project_id||ctx.state.projectReadEpoch!==epoch)throw Error('作品已切换，请重新操作');const ws=ctx.legacy.translationWorkspace;if(ws!=null&&(typeof ws!=='object'||Array.isArray(ws)))throw Error('翻译工作区记录格式不符，未覆盖原记录');const next=remove?R.removeRecord(ws?.creativeReview,type,record):R.addRecord(ws?.creativeReview,type,record);ctx.legacy.translationWorkspace=Object.assign({},ws||{},{creativeReview:next});},remove?'已删除复盘记录，可撤销':'已保存作品记录，可撤销');
}
function mount(parent,ctx){
 if(!parent)return null;const local=state(ctx);if(local.host?.parentNode===parent)return local.host;
 const host=element('details',null,parent);host.className='v2-settings';host.id='v2-creative-review';host.open=local.open;local.host=host;element('summary','作品目标与复盘',host);
 const targetForm=element('div',null,host);targetForm.className='v2-row';local.targetName=control(targetForm,'目标名称');local.targetName.maxLength=80;local.lower=control(targetForm,'均值下界','number');local.upper=control(targetForm,'均值上界','number');for(const input of [local.lower,local.upper]){input.min='0';input.max='100';input.step='1';input.placeholder='%';input.parentNode?.appendChild(document.createTextNode('%'));}
 const selected=element('div',null,host);selected.className='v2-row';local.selectionLabel=element('span','未指定句段',selected);
 button(selected,'取已选整句',()=>notify(ctx,()=>{const p=ctx.getProject();if(!p)throw Error('当前作品尚未同步');local.selectedIds=typeof ctx.selectedSentenceIds==='function'?ctx.selectedSentenceIds():R.completeSentenceIds(p,ctx.legacy.scoreSel);if(!local.selectedIds.length)throw Error('请先选择一个或多个完整句');update(ctx);}));
 button(selected,'取全部正式句',()=>notify(ctx,()=>{local.selectedIds=R.allSentenceIds(ctx.getProject());update(ctx);}));
 local.saveTarget=button(selected,'保存目标',()=>notify(ctx,()=>{const p=ctx.getProject();if(!p)throw Error('当前作品尚未同步');if(local.lower.value===''||local.upper.value==='')throw Error('请填写目标均值上下界');const target=R.createTarget(p,{id:uid(),name:local.targetName.value,sentenceIds:local.selectedIds,lower:Number(local.lower.value)/100,upper:Number(local.upper.value)/100},ctx.analysisOptions());if(write(ctx,p,'targets',target)){local.targetName.value='';update(ctx);}}));
 local.targetList=element('div',null,host);
 const snapshotForm=element('div',null,host);snapshotForm.className='v2-row';local.snapshotName=control(snapshotForm,'复盘名称');local.snapshotName.maxLength=80;
 button(snapshotForm,'保存当前快照',()=>notify(ctx,()=>{const p=ctx.getProject();if(!p)throw Error('当前作品尚未同步');const snapshot=R.createSnapshot(p,{id:uid(),name:local.snapshotName.value},ctx.analysisOptions(),monitor(ctx));if(write(ctx,p,'snapshots',snapshot)){local.snapshotName.value='';local.rightId=snapshot.id;update(ctx);}}));
 local.snapshotList=element('div',null,host);const compare=element('div',null,host);compare.className='v2-row';element('span','比较',compare);local.left=element('select',null,compare);local.left.setAttribute('aria-label','比较快照A');local.right=element('select',null,compare);local.right.setAttribute('aria-label','比较快照B');local.left.onchange=()=>{local.leftId=local.left.value;update(ctx);};local.right.onchange=()=>{local.rightId=local.right.value;update(ctx);};local.comparison=element('div',null,host);local.status=element('div',null,host);local.status.className='v2-status';
 host.ontoggle=()=>{local.open=host.open;if(local.open)update(ctx);};update(ctx);return host;
}
function targetLine(result){const m=result.mean,bounds=m?.range,label=Array.isArray(bounds)?pct(bounds[0])+'—'+pct(bounds[1]):pct(m?.value);return (labels[result.status]||result.status)+' · 均值 '+label+' · 覆盖 '+pct(result.coverage)+(result.conditionsChanged?' · 当前情景已更换':'');}
function durationText(timing){return timing.seconds==null?'总秒数未定（'+timing.unknownSentences+'句未指定）':num(timing.seconds)+' s';}
function meanText(m){return Array.isArray(m?.range)?pct(m.range[0])+'—'+pct(m.range[1]):pct(m?.value);}
function update(ctx){
 const local=state(ctx);if(!local.host)return;const p=ctx.getProject();if(!p){local.status.textContent='当前修改尚未同步';local.targetList.replaceChildren();local.comparison.replaceChildren();return;}
 if(local.projectId!==p.project_id||local.readEpoch!==ctx.state.projectReadEpoch){local.projectId=p.project_id;local.readEpoch=ctx.state.projectReadEpoch;local.selectedIds=[];local.leftId='';local.rightId='';}
 const liveIds=new Set(p.score.sentences.map(s=>s.id)),missing=local.selectedIds.filter(id=>!liveIds.has(id));local.selectionLabel.textContent=local.selectedIds.length?'已指定 '+local.selectedIds.length+' 句'+(missing.length?' · '+missing.length+'句已缺失':''):'未指定句段';local.saveTarget.disabled=!local.selectedIds.length||!!missing.length;
 if(!local.host.open)return;
 try{
  const store=storeFor(p),options=ctx.analysisOptions(),snapshot=monitor(ctx),epoch=ctx.state.projectReadEpoch,checks=R.checkTargets(p,store.targets,snapshot,options);local.status.textContent='作品内相对能量 · 当前监控条件 · 最多20个目标、20份复盘';local.targetList.replaceChildren();
  for(const [index,target]of store.targets.entries()){const row=element('div',null,local.targetList);row.className='v2-row';const checked=checks[index];element('span',target.name+' · '+target.sentenceIds.length+'句 · 目标 '+pct(target.lower)+'—'+pct(target.upper)+' · '+targetLine(checked),row);const where=button(row,'定位',()=>ctx.selectSentence?.(target.sentenceIds.find(id=>liveIds.has(id))));where.disabled=!target.sentenceIds.some(id=>liveIds.has(id));button(row,'删除',()=>notify(ctx,()=>{if(write(ctx,p,'targets',target.id,true,epoch))update(ctx);}));}
  if(!store.targets.length)element('div','尚无作品目标',local.targetList).className='v2-status';local.snapshotList.replaceChildren();
  for(const entry of store.snapshots){const row=element('div',null,local.snapshotList);row.className='v2-row';element('span',entry.name+' · '+entry.score.sentences.length+'句 · '+(entry.metrics.status==='MATCHED'?'含保存时数值':'未附可核验数值'),row);button(row,'删除',()=>notify(ctx,()=>{if(write(ctx,p,'snapshots',entry.id,true,epoch))update(ctx);}));}
  const fill=(select,key,fallback)=>{select.replaceChildren();const empty=element('option','选择快照',select);empty.value='';for(const entry of store.snapshots){const option=element('option',entry.name,select);option.value=entry.id;}if(!store.snapshots.some(s=>s.id===local[key]))local[key]=fallback||'';select.value=local[key];};
  fill(local.left,'leftId',store.snapshots[0]?.id);fill(local.right,'rightId',store.snapshots[1]?.id);local.comparison.replaceChildren();
  const a=store.snapshots.find(s=>s.id===local.leftId),b=store.snapshots.find(s=>s.id===local.rightId);if(a&&b){const compared=R.comparison(a,b);element('p',compared.interpretation,local.comparison).className='v2-status';const table=element('table',null,local.comparison),head=element('tr',null,table);for(const label of ['','A · '+a.name,'B · '+b.name])element('th',label,head);
   for(const [label,left,right]of [['句数',compared.left.sentences,compared.right.sentences],['可选时间',durationText(compared.left.timing),durationText(compared.right.timing)],['能量均值',meanText(a.metrics.mean),meanText(b.metrics.mean)],['时间方式',a.analysis.timeMode==='PROJECT_ASSIGNED'?'指定秒数':'句序模拟',b.analysis.timeMode==='PROJECT_ASSIGNED'?'指定秒数':'句序模拟'],['范围',typeof a.analysis.scope==='string'?a.analysis.scope:'登记权重',typeof b.analysis.scope==='string'?b.analysis.scope:'登记权重']]){const row=element('tr',null,table);for(const value of [label,left,right])element('td',String(value),row);}
   if(compared.energyMeanDelta!==null)element('p','同条件均值变化 '+pct(compared.energyMeanDelta),local.comparison);for(const [label,text]of [['A',compared.left.text],['B',compared.right.text]]){const detail=element('details',null,local.comparison);element('summary',label+' · 保存的舞谱文本',detail);const pre=element('pre',text||'（空舞谱）',detail);pre.style.whiteSpace='pre-wrap';}const conditions=element('details',null,local.comparison);element('summary','保存的计算条件',conditions);const pre=element('pre',JSON.stringify({A:a.analysis,B:b.analysis},null,2),conditions);pre.style.whiteSpace='pre-wrap';}
 }catch(error){local.status.textContent=error.message;local.saveTarget.disabled=true;local.targetList.replaceChildren();local.snapshotList.replaceChildren();local.comparison.replaceChildren();}
}
root.TriAxisCreativeReviewUI=Object.freeze({mount,update});
})(typeof globalThis==='object'?globalThis:this);
