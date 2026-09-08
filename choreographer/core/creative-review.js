/* Authored work targets and bounded review snapshots; no I/O or new inference. */
(function(root,factory){
 if(typeof module==='object'&&module.exports)module.exports=factory(require('./score-core.js'),require('./analysis-core.js'),require('./review-export.js'));
 else root.TriAxisCreativeReview=factory(root.TriAxisScoreCore,root.TriAxisAnalysis,root.TriAxisReviewExport);
})(typeof globalThis==='object'?globalThis:this,function(Core,Analysis,Review){
'use strict';
const VERSION='2.2.0-creative-review.1',SCHEMA='TRIAXIS_CREATIVE_REVIEW_V1',MAX_RECORDS=20;
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v),finite=v=>typeof v==='number'&&Number.isFinite(v),own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const secret=/^(api|api_?key|authorization|secret|password|access_?token|refresh_?token)$/i;
function safe(value){const clean=Core.clone(value);function strip(x){if(Array.isArray(x))return x.map(strip);if(!obj(x))return x;const out={};for(const [k,v]of Object.entries(x))if(!secret.test(k))Object.defineProperty(out,k,{value:strip(v),enumerable:true,configurable:true,writable:true});return out;}return strip(clean);}
function name(value){if(typeof value!=='string'||!value.trim()||value.trim().length>80)throw Error('名称须为1—80个字');return value.trim();}
function id(value){if(typeof value!=='string'||!value||value.length>200)throw Error('记录标识无效');return value;}
function validProject(p){if(!Core.validateProject(p).ok)throw Error('当前工程格式尚未通过检查');return p;}
function allSentenceIds(project){return validProject(project).score.sentences.map(s=>s.id);}
function completeSentenceIds(project,selection){
 validProject(project);if(!selection)return [];const items=selection.type==='multi'?selection.items||[]:[selection],chosen=new Map();
 for(const ref of items){if(!ref||!Number.isInteger(ref.si)||!project.score.sentences[ref.si])continue;const sentence=project.score.sentences[ref.si];if(ref.type==='sent'){chosen.set(sentence.id,new Set(sentence.units.map((_,i)=>i)));continue;}if(ref.type==='tok'&&Number.isInteger(ref.ti)&&sentence.units[ref.ti]){if(!chosen.has(sentence.id))chosen.set(sentence.id,new Set());chosen.get(sentence.id).add(ref.ti);}}
 return project.score.sentences.filter(s=>s.units.length&&chosen.get(s.id)?.size===s.units.length).map(s=>s.id);
}
function analysisConditions(project,options){return safe(Review.monitorIdentity(project,options,{core:Core}).analysis);}
function createTarget(project,input,options){
 validProject(project);const ids=input.sentenceIds,validIds=new Set(project.score.sentences.map(s=>s.id));if(!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length||ids.some(sid=>!validIds.has(sid)))throw Error('请选择当前作品中完整的正式句');
 if(!finite(input.lower)||!finite(input.upper)||input.lower<0||input.upper>1||input.lower>input.upper)throw Error('能量目标须为0%—100%的有序区间');
 return {id:id(input.id),name:name(input.name),projectId:project.project_id,sentenceIds:ids.slice(),metric:'energy',lower:input.lower,upper:input.upper,createdAt:input.createdAt||new Date().toISOString(),analysis:analysisConditions(project,options),interpretation:'USER_AUTHORED_RELATIVE_WORK_MEAN_NOT_PHYSICAL_STAMINA'};
}
function monitorCheck(project,snapshot,options){
 if(!snapshot)return {status:'ABSENT',reason:'数值尚未完成'};
 try{
  Core.clone(snapshot);const expected=Review.monitorIdentity(project,options,{core:Core});
  if(snapshot.schema_version!==expected.schema_version||!obj(snapshot.result)||!obj(snapshot.analysis))throw Error('数值快照格式不完整');
  if(snapshot.project_fingerprint!==expected.project_fingerprint||snapshot.analysis_fingerprint!==expected.analysis_fingerprint||Core.stableStringify(snapshot.analysis)!==Core.stableStringify(expected.analysis))return {status:'STALE',reason:'作品或计算条件已变化，等待当前数值'};
  const r=snapshot.result,a=snapshot.analysis;if(r.previewKind||r.previewSentenceId||!Array.isArray(r.intervals)||r.profileId!==(a.profile.profile_id||a.profile.id)||r.mode!==a.timeMode||Core.stableStringify(r.scope)!==Core.stableStringify(a.scope))throw Error('数值与正式分析条件不符');
  const seen=new Set(),sentences=new Map(project.score.sentences.map(s=>[s.id,new Set(s.units.map(u=>u.id))]));
  for(const i of r.intervals){
   if(!obj(i)||typeof i.id!=='string'||seen.has(i.id)||!sentences.has(i.sentenceId)||!Array.isArray(i.clauseIds)||i.clauseIds.some(uid=>!sentences.get(i.sentenceId).has(uid)))throw Error('数值句源或单位标识不符');seen.add(i.id);
   if(i.timeUnit!==(a.timeMode==='PROJECT_ASSIGNED'?'s':'step')||[i.t0,i.t1,i.energy].some(v=>v!=null&&!finite(v))||finite(i.t0)&&i.t0<0||finite(i.t1)&&i.t1<0||finite(i.t0)&&finite(i.t1)&&i.t1<i.t0||finite(i.energy)&&(i.energy<0||i.energy>1))throw Error('数值或时间区间无效');
   if(i.energyRange!=null&&(!Array.isArray(i.energyRange)||i.energyRange.length!==2||i.energyRange.some(v=>!finite(v)||v<0||v>1)||i.energyRange[0]>i.energyRange[1]))throw Error('数值上下界无效');
   if(r.bounded===true){if(r.boundModel!=='SHARED_GLOBAL_AMPLITUDE_MULTIPLIER_V1'||!obj(i.boundValues))throw Error('区间端点来源未登记');for(const end of ['lower','upper'])if(!obj(i.boundValues[end])||i.boundValues[end].energy!=null&&(!finite(i.boundValues[end].energy)||i.boundValues[end].energy<0||i.boundValues[end].energy>1))throw Error('区间端点无效');}
  }
  if(project.score.sentences.some(s=>!r.intervals.some(i=>i.sentenceId===s.id)))throw Error('数值未覆盖所有正式句');
  return {status:'MATCHED',analysis:safe(a),result:r};
 }catch(e){return {status:'INVALID',reason:'数值来源不可核实：'+e.message};}
}
function evaluateTarget(project,target,checked,validIds){
 validateTarget(target);const missing=target.sentenceIds.filter(sid=>!validIds.has(sid));
 if(target.projectId!==project.project_id||missing.length)return {status:'SOURCE_MISSING',reason:'原目标的作品或句子已不存在',missingSentenceIds:missing,mean:null,coverage:0};
 if(checked.status!=='MATCHED')return {...checked,mean:null,coverage:0};
 const selected=new Set(target.sentenceIds),intervals=checked.result.intervals.filter(i=>selected.has(i.sentenceId)),mean=Analysis.selectedMean(intervals,'energy'),bounds=Array.isArray(mean.range)?mean.range:finite(mean.value)?[mean.value,mean.value]:null,conditionsChanged=Core.stableStringify(target.analysis)!==Core.stableStringify(checked.analysis);
 const base={mean:safe(mean),coverage:mean.coverage||0,conditionsChanged,timeMode:checked.analysis.timeMode,scope:checked.analysis.scope,sentenceIds:target.sentenceIds.slice()};
 if(!bounds||mean.coverage<1)return {...base,status:'UNKNOWN',reason:'所选句含未知时间或未知能量；没有补零'};
 const inside=bounds[0]>=target.lower&&bounds[1]<=target.upper,outside=bounds[1]<target.lower||bounds[0]>target.upper;
 return {...base,status:inside?'WITHIN_TARGET':outside?'OUTSIDE_TARGET':'PARTLY_OVERLAPS',reason:inside?'当前登记条件下在目标区间内':outside?'当前登记条件下在目标区间外':'数值范围与目标部分重合'};
}
function checkTargets(project,targets,snapshot,options){validProject(project);const checked=monitorCheck(project,snapshot,options),validIds=new Set(project.score.sentences.map(s=>s.id));return targets.map(target=>evaluateTarget(project,target,checked,validIds));}
function checkTarget(project,target,snapshot,options){return checkTargets(project,[target],snapshot,options)[0];}
function validateTarget(t){if(!obj(t)||typeof t.projectId!=='string'||!Array.isArray(t.sentenceIds)||!t.sentenceIds.length||new Set(t.sentenceIds).size!==t.sentenceIds.length||t.sentenceIds.some(x=>typeof x!=='string'||!x)||t.metric!=='energy'||!finite(t.lower)||!finite(t.upper)||t.lower<0||t.upper>1||t.lower>t.upper||!obj(t.analysis))throw Error('作品目标记录损坏，原记录已保留');id(t.id);name(t.name);}
function timingSummary(score){
 const rows=score.sentences.map(s=>{if(finite(s.duration))return {id:s.id,seconds:Core.durationSeconds(s,'duration'),source:'EXPLICIT_SENTENCE'};const ends=s.units.map(u=>{const d=Core.durationSeconds(u,'duration'),offset=u.start_offset==null?0:Core.durationSeconds(u,'start_offset');return finite(d)&&finite(offset)?d+offset:null;});return {id:s.id,seconds:ends.length&&ends.every(finite)?Math.max(...ends):null,source:'OPTIONAL_UNIT_TIMES'};});
 const known=rows.filter(r=>finite(r.seconds));return {seconds:known.length===rows.length&&rows.length?known.reduce((sum,r)=>sum+r.seconds,0):null,knownSeconds:known.reduce((sum,r)=>sum+r.seconds,0),knownSentences:known.length,unknownSentences:rows.length-known.length,sentences:rows};
}
function createSnapshot(project,input,options,monitorSnapshot){
 validProject(project);const checked=monitorCheck(project,monitorSnapshot,options),metrics=checked.status==='MATCHED'?{status:'MATCHED',mean:safe(Analysis.selectedMean(checked.result.intervals,'energy')),potentialMean:safe(Analysis.selectedMean(checked.result.intervals,'potential')),balance:checked.result.balance??null,balanceRange:checked.result.balanceRange??null,minimumBudget:checked.result.minimumBudget??null,minimumBudgetRange:checked.result.minimumBudgetRange??null}: {status:checked.status,reason:checked.reason};
 const record={id:id(input.id),name:name(input.name),createdAt:input.createdAt||new Date().toISOString(),projectId:project.project_id,sourceRevision:project.revision,score:safe(project.score),analysis:analysisConditions(project,options),metrics:safe(metrics),source:{projectFingerprint:Core.fingerprint(project),monitorProjectFingerprint:checked.status==='MATCHED'?monitorSnapshot.project_fingerprint:null,monitorAnalysisFingerprint:checked.status==='MATCHED'?monitorSnapshot.analysis_fingerprint:null}};
 validateSnapshot(record);return record;
}
function snapshotProject(record){const p=Core.createProject({projectId:record.projectId});p.revision=record.sourceRevision;p.score=Core.clone(record.score);return p;}
function validateSnapshot(s){
 if(!obj(s)||typeof s.projectId!=='string'||!Number.isSafeInteger(s.sourceRevision)||s.sourceRevision<0||!obj(s.score)||!obj(s.analysis)||!obj(s.metrics)||!obj(s.source)||!['MATCHED','ABSENT','STALE','INVALID'].includes(s.metrics.status))throw Error('复盘记录损坏，原记录已保留');id(s.id);name(s.name);validProject(snapshotProject(s));
 const checkMetric=(m,min,max)=>obj(m)&&(m.value===null||finite(m.value)&&m.value>=min&&m.value<=max)&&finite(m.coverage)&&m.coverage>=0&&m.coverage<=1&&(m.range==null||Array.isArray(m.range)&&m.range.length===2&&m.range.every(v=>finite(v)&&v>=min&&v<=max)&&m.range[0]<=m.range[1]);
 if(s.metrics.status==='MATCHED'&&(!checkMetric(s.metrics.mean,0,1)||!checkMetric(s.metrics.potentialMean,-1,1)))throw Error('复盘均值或覆盖率格式无效');
 for(const key of ['balance','minimumBudget'])if(s.metrics[key]!=null&&!finite(s.metrics[key]))throw Error('复盘预算数值无效');
}
function comparison(a,b){
 validateSnapshot(a);validateSnapshot(b);const sameConditions=Core.stableStringify(a.analysis)===Core.stableStringify(b.analysis),sameScore=Core.stableStringify(a.score)===Core.stableStringify(b.score),summary=s=>({id:s.id,name:s.name,projectId:s.projectId,revision:s.sourceRevision,text:Core.renderText(snapshotProject(s),{includeDraft:true}),sentences:s.score.sentences.length,units:s.score.sentences.reduce((n,s)=>n+s.units.length,0),draftUnits:s.score.draft.units.length,pending:!!s.score.draft.pending,timing:timingSummary(s.score),analysis:Core.clone(s.analysis),metrics:Core.clone(s.metrics)}),left=summary(a),right=summary(b),ma=a.metrics,mb=b.metrics;
 const numericDelta=sameConditions&&ma.status==='MATCHED'&&mb.status==='MATCHED'&&finite(ma.mean?.value)&&finite(mb.mean?.value)&&ma.mean.coverage===1&&mb.mean.coverage===1?mb.mean.value-ma.mean.value:null;
 return {left,right,sameProject:a.projectId===b.projectId,sameScore,sameText:left.text===right.text,sameConditions,energyMeanDelta:numericDelta,interpretation:!sameConditions?'计算条件不同；数值差异不能视为作品本身变化':sameScore?'同一舞谱、同一登记计算条件':'同一登记计算条件下的两个作品快照',sentenceDelta:right.sentences-left.sentences,unitDelta:right.units-left.units};
}
function readStore(raw){if(raw==null)return {schema_version:SCHEMA,targets:[],snapshots:[]};const data=Core.clone(raw);if(!obj(data)||data.schema_version!==SCHEMA||!Array.isArray(data.targets)||!Array.isArray(data.snapshots)||data.targets.length>MAX_RECORDS||data.snapshots.length>MAX_RECORDS)throw Error('作品目标与复盘记录格式不符，原记录已保留');const ids=new Set();for(const t of data.targets){validateTarget(t);if(ids.has(t.id))throw Error('复盘记录标识重复');ids.add(t.id);}for(const s of data.snapshots){validateSnapshot(s);if(ids.has(s.id))throw Error('复盘记录标识重复');ids.add(s.id);}return data;}
function addRecord(raw,type,record){const store=readStore(raw);if(!['targets','snapshots'].includes(type))throw Error('记录类型无效');if(store[type].length>=MAX_RECORDS)throw Error('最多保存20条，请先删除不再需要的记录');if([...store.targets,...store.snapshots].some(r=>r.id===record.id))throw Error('记录标识重复');(type==='targets'?validateTarget:validateSnapshot)(record);store[type].push(Core.clone(record));return store;}
function removeRecord(raw,type,recordId){const store=readStore(raw);if(!['targets','snapshots'].includes(type)||!store[type].some(r=>r.id===recordId))throw Error('记录已经不存在');store[type]=store[type].filter(r=>r.id!==recordId);return store;}
return Object.freeze({VERSION,SCHEMA,MAX_RECORDS,allSentenceIds,completeSentenceIds,analysisConditions,monitorCheck,createTarget,checkTarget,checkTargets,timingSummary,createSnapshot,comparison,readStore,addRecord,removeRecord});
});
