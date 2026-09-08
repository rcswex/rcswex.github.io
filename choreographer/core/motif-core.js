(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./score-core.js'));else root.TriAxisMotif=factory(root.TriAxisScoreCore);})(typeof globalThis!=='undefined'?globalThis:this,function(Core){
'use strict';
const VERSION='2.2.0-motif.1',MAX_SOURCES=8,MAX_CLAUSES=4,copy=x=>JSON.parse(JSON.stringify(x)),own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const bodyKeys=['t','r','g','attrs','post','simu','duration','start_offset','time_unit','end_state','amplitude','composition'];
const publicKeys=['r','g','attrs','post','simu','duration','start_offset','time_unit','end_state'];
function fail(code,message){const error=new Error(message);error.code=code;throw error;}
function ids(value){if(!Array.isArray(value)||!value.length||value.length>MAX_SOURCES||value.some(id=>typeof id!=='string'||!id)||new Set(value).size!==value.length)fail('INVALID_MOTIF_SELECTION','请明确选择1至8条不同的完整旧句作为动机');return value.slice();}
function selected(project,sentenceIds){
 if(!project||typeof project.project_id!=='string'||!Array.isArray(project.score?.sentences))fail('MOTIF_PROJECT_REQUIRED','动机必须来自当前工程的正式句');
 return sentenceIds.map(id=>{const found=project.score.sentences.filter(s=>s&&s.id===id);if(found.length!==1)fail('MOTIF_SOURCE_MISSING','选定的动机句已不存在或身份不唯一，请重新选择');return found[0];});
}
function sourceHash(projectId,sentences){const used=new Set(sentences.flatMap(s=>[s.id,...(s.units||[]).map(u=>u.id)]));let suffix=0;const p=Core.createProject({projectId,idFactory:kind=>{let next;do{next=kind+'_motif_fingerprint_'+suffix++;}while(used.has(next));return next;}});p.score.sentences=copy(sentences);return Core.fingerprint(p,{kind:'USER_SELECTED_SCORE_MOTIF_V1'});}
function capture(project,input){
 const config=Array.isArray(input)?{sentenceIds:input}:input||{},sentenceIds=ids(config.sentenceIds),mode=config.mode||'RETURN';
 if(!['RETURN','DEVELOP'].includes(mode))fail('INVALID_MOTIF_MODE','动机方式须为回返或发展');
 const sentences=selected(project,sentenceIds),sourceFingerprints=Object.fromEntries(sentences.map(s=>[s.id,sourceHash(project.project_id,[s])]));
 return {enabled:true,projectId:project.project_id,sentenceIds,mode,sourceFingerprint:sourceHash(project.project_id,sentences),sourceFingerprints};
}
function resolve(project,config){
 if(!config||config.enabled!==true)return {ok:true,enabled:false,motif:{enabled:false},sentences:[]};
 try{
  if(typeof config.projectId!=='string'||!config.projectId||typeof config.sourceFingerprint!=='string'||!config.sourceFingerprint||!config.sourceFingerprints||typeof config.sourceFingerprints!=='object'||Array.isArray(config.sourceFingerprints))fail('MOTIF_SOURCE_NOT_CAPTURED','动机缺少选定时的完整来源快照，请重新选择旧句');
  if(config.projectId!=null&&config.projectId!==project?.project_id)fail('MOTIF_PROJECT_MISMATCH','动机来自另一工程，请在当前作品中重新选择');
  const current=capture(project,config);
  if(config.sourceFingerprint!=null&&config.sourceFingerprint!==current.sourceFingerprint)fail('MOTIF_SOURCE_CHANGED','选定动机句已修改，请重新确认来源');
  if(config.sourceFingerprints!=null){if(!config.sourceFingerprints||typeof config.sourceFingerprints!=='object'||Array.isArray(config.sourceFingerprints)||Object.keys(config.sourceFingerprints).length!==current.sentenceIds.length||current.sentenceIds.some(id=>config.sourceFingerprints[id]!==current.sourceFingerprints[id]))fail('MOTIF_SOURCE_CHANGED','选定动机句的内容快照已失效，请重新选择');}
  return {ok:true,enabled:true,motif:current,sentences:copy(selected(project,current.sentenceIds))};
 }catch(error){return {ok:false,enabled:true,motif:null,sentences:[],error:{code:error.code||'INVALID_MOTIF_SOURCE',message:error.message}};}
}
function sentenceMetadata(sentence){const result={};for(const key of ['duration','time_unit'])if(own(sentence,key))result[key]=copy(sentence[key]);return result;}
function bodyShape(unit){const out={r:unit.r,g:unit.g,attrs:unit.attrs||[],post:unit.post||[]};for(const key of publicKeys)if(!['r','g','attrs','post'].includes(key)&&own(unit,key)&&!(key==='simu'&&!unit[key]))out[key]=copy(unit[key]);return out;}
function bodyCopy(unit){const out={t:'body'};for(const key of bodyKeys)if(own(unit,key))out[key]=copy(unit[key]);return out;}
function reference(resolved,sentence,mode,chainSteps){return {kind:'USER_SELECTED_SCORE_MOTIF',evidence:'CREATIVE_SOURCE_ONLY',label:'用户所选旧句 · 创作来源，非正式字义证据',mode,projectId:resolved.motif.projectId,sentenceId:sentence.id,unitIds:sentence.units.map(u=>u.id),sourceFingerprint:resolved.motif.sourceFingerprints[sentence.id],selectionFingerprint:resolved.motif.sourceFingerprint,chainSteps:copy(chainSteps||[])};}
function proposal(resolved,sentence,mode,units,chainSteps){return {units,motif:reference(resolved,sentence,mode,chainSteps),sentenceMetadata:sentenceMetadata(sentence)};}
function prepare(project,config,options={}){
 const resolved=resolve(project,config);if(!resolved.ok||!resolved.enabled)return Object.assign({},resolved,{proposals:[],discarded:[]});
 const proposals=[],discarded=[],mode=resolved.motif.mode,granularity=options.granularity||'SENTENCE';
 for(const sentence of resolved.sentences){
  const reject=reason=>discarded.push({sentenceId:sentence.id,reason});
  if(!Array.isArray(sentence.units)||!sentence.units.length||sentence.units.some(c=>!c||c.t&&c.t!=='body'||typeof c.r!=='string'||typeof c.g!=='string'||!c.id)){reject('MOTIF_SOURCE_NOT_BODY_SENTENCE');continue;}
  // Object-directed units have no registered body assignment in the monitoring kernel.
  if(sentence.units.some(c=>c.obj)){reject('MOTIF_OBJECT_ASSIGNMENT_UNSUPPORTED');continue;}
  if(sentence.units.length>MAX_CLAUSES||granularity==='CLAUSE'&&sentence.units.length!==1){reject('MOTIF_GRANULARITY_INCOMPATIBLE');continue;}
  if(granularity==='CLAUSE'&&own(sentence,'duration')){reject('MOTIF_SENTENCE_TIME_REQUIRES_SENTENCE');continue;}
  if(mode==='RETURN'){proposals.push(proposal(resolved,sentence,mode,sentence.units.map(bodyCopy),[]));continue;}
  let found=0;
  for(let i=0;i<sentence.units.length;i++)for(const chain of options.lexicon?.chains||[]){
   if(chain.kind!=='PURE_CHAIN'||typeof chain.id!=='string'||!Array.isArray(chain.u)||!chain.u.every(g=>typeof g==='string'))continue;
   for(let step=0;step<chain.u.length-1;step++)if(chain.u[step]===sentence.units[i].g&&chain.u[step+1]!==chain.u[step]){
    const units=sentence.units.map(bodyCopy);units[i].g=chain.u[step+1];
    proposals.push(proposal(resolved,sentence,mode,units,[{kind:'REGISTERED_CHAIN_NEXT',chainId:chain.id,fromIndex:step,toIndex:step+1,unitIndex:i,sourceUnitId:sentence.units[i].id,from:chain.u[step],to:chain.u[step+1]}]));found++;
   }
  }
  if(!found)reject('NO_REGISTERED_MOTIF_DEVELOPMENT');
 }
 return Object.assign({},resolved,{proposals,discarded});
}
function matchPrepared(candidate,prepared){
 const sourceIds=candidate?.motifSourceIds;
 if(!Array.isArray(sourceIds)||sourceIds.length!==1||typeof sourceIds[0]!=='string'||!prepared.motif?.sentenceIds.includes(sourceIds[0]))return {ok:false,reason:'UNTRUSTED_MOTIF_SOURCE'};
 if(own(candidate,'motif')||own(candidate,'motif_provenance')||own(candidate,'sourceSentenceIds')||own(candidate,'sourceFingerprint'))return {ok:false,reason:'UNTRUSTED_MOTIF_SOURCE'};
 const units=candidate.clauses||candidate.units;
 if(!Array.isArray(units)||units.some(unit=>!unit||typeof unit!=='object'||Array.isArray(unit)||typeof unit.r!=='string'||typeof unit.g!=='string'))return {ok:false,reason:'UNTRUSTED_CANDIDATE_SCHEMA'};
 const signature=Core.stableStringify(units.map(bodyShape));
 const matched=prepared.proposals.find(p=>p.motif.sentenceId===sourceIds[0]&&Core.stableStringify(p.units.map(bodyShape))===signature);
 if(!matched)return {ok:false,reason:'MOTIF_STRUCTURE_MISMATCH'};
 if(candidate.sourceIds!=null&&(!Array.isArray(candidate.sourceIds)||candidate.sourceIds.some(id=>!matched.motif.chainSteps.some(step=>step.chainId===id))))return {ok:false,reason:'UNTRUSTED_MOTIF_CHAIN_SOURCE'};
 if(candidate.sentenceMetadata!=null&&Core.stableStringify(candidate.sentenceMetadata)!==Core.stableStringify(matched.sentenceMetadata))return {ok:false,reason:'MOTIF_SENTENCE_TIME_MISMATCH'};
 return {ok:true,proposal:copy(matched)};
}
function annotateUnits(units,motif){return units.map((unit,index)=>Object.assign({},copy(unit),{motif_provenance:{schema:VERSION,kind:motif.kind,evidence:motif.evidence,project_id:motif.projectId,sentence_id:motif.sentenceId,unit_id:motif.unitIds[index],source_fingerprint:motif.sourceFingerprint,selection_fingerprint:motif.selectionFingerprint,mode:motif.mode,chain_steps:copy(motif.chainSteps.filter(s=>s.unitIndex===index))}}));}
function task(project,config,options={}){const r=resolve(project,config);if(!r.ok)fail(r.error.code,r.error.message);if(!r.enabled)return {enabled:false};const development=options.lexicon?prepare(project,Object.assign({},config,{mode:'DEVELOP'}),{lexicon:options.lexicon,granularity:'SENTENCE'}):null;return Object.assign({},copy(r.motif),{kind:'USER_SELECTED_SCORE_MOTIF',evidence:'CREATIVE_SOURCE_ONLY',label:'用户主动选定的创作来源，不是登记语义判例',sources:r.sentences.map(s=>({sentenceId:s.id,sourceFingerprint:r.motif.sourceFingerprints[s.id],clauses:(s.units||[]).filter(c=>!c.t||c.t==='body').map(c=>Object.assign({unitId:c.id},bodyShape(c))),unsupportedUnitCount:(s.units||[]).filter(c=>c.obj||c.t&&c.t!=='body').length,sentenceMetadata:sentenceMetadata(s)})),registered_steps:development?development.proposals.flatMap(p=>p.motif.chainSteps.map(step=>Object.assign({sourceSentenceId:p.motif.sentenceId},copy(step)))):[],candidate_source_field:'motifSourceIds',development_rule:'ONE_HEAD_ONE_REGISTERED_PURE_CHAIN_NEXT_STEP; KEEP_OTHER_ROLES_AND_TIMING'});}
return Object.freeze({VERSION,MAX_SOURCES,MAX_CLAUSES,capture,resolve,prepare,matchPrepared,annotateUnits,bodyShape,renderToken:unit=>Core.renderToken(unit),task});
});
