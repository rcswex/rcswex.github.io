/* A03 structural candidate kernel. No I/O, embeddings, LLM scores or coordinate scoring. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.TriAxisTranslationLattice=api;})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
const VERSION='2.0.0-lattice.3',POOL_RULE='A03_ORDERED_DISTINCT_SPHERE_PAIRS_V1',ORDER='ENUMERATION_NOT_RECOMMENDATION',TOPOLOGY_VERSION='A03_EVENT_PARTIAL_ORDER_V1';
const RELATIONS=['SEQUENCE','PARALLEL','UNKNOWN'];
const EDGE_SYMBOLS={ORDINARY:'—',CONTINUOUS:'～',HARD_CUT:'｜',CROSS_ARC:'//',CROSS_ARC_CONTINUOUS:'～//',CROSS_ARC_HARD_CUT:'｜//',PREPARATION:'▷'};
const SCORING=Object.freeze({status:'FROZEN_SEMANTIC_SELECTOR_NOT_CONFIGURED',semanticScore:null,margin:null,machineRecommended:false,review:'USER_REVIEW_REQUIRED'});
// A future selector must be supplied by application code, never by candidate JSON.
// Its frozen model/template hashes, formulas, calibrated weights and thresholds,
// exhaustive-retrieval proof and locally recomputed scores require separate registration.
const SEMANTIC_SELECTOR_CONTRACT=Object.freeze({version:'A03_INDEPENDENT_SELECTOR_V1',implemented:false,required:['embeddingModelId','embeddingModelHash','templateHash','formulaVersion','registeredWeights','registeredThresholds','poolVersion','coverageProof','localEvaluator'],forbiddenEvidence:['LLM_NUMBERS','THREE_AXIS_COORDINATES','THEORY02_NEIGHBOR_VECTORS','A05_BUDGET']});
const clone=x=>JSON.parse(JSON.stringify(x)),own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k),obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
function freeze(x){if(x&&typeof x==='object'){Object.values(x).forEach(freeze);Object.freeze(x);}return x;}
function stable(x){if(x===null||typeof x!=='object')return JSON.stringify(x);if(Array.isArray(x))return '['+x.map(stable).join(',')+']';return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+stable(x[k])).join(',')+'}';}
function hash(text){let h=2166136261;for(let i=0;i<text.length;i++){h^=text.charCodeAt(i);h=Math.imul(h,16777619);}return (h>>>0).toString(16).padStart(8,'0');}
function identifier(x){return typeof x==='string'&&x.trim().length>0;}
// Review annotations are data, never source evidence or executable instructions.
// Keep their labels in normalized results, path identity and saved provenance.
function reviewMetadata(value){const result={};for(const key of ['basis','alignmentBasis','manualReview'])if(own(value,key)&&value[key]!==undefined)result[key]=clone(value[key]);return result;}
function issue(code,path,message){return {code,path,message};}
function boundedInteger(n,min,max,label){if(!Number.isSafeInteger(n)||n<min||n>max)throw new RangeError(label+'须为'+min+'—'+max+'之间的整数');return n;}
function sourceText(input){const text=typeof input==='string'?input:input&&input.sourceText;if(typeof text!=='string'||!text.trim())throw new TypeError('请输入原文');if(text.length>20000)throw new RangeError('本次原文最多20000个UTF-16码元');return text;}
function dictionaryOf(env){
 const d=env&&env.dictionary;if(!d)throw new TypeError('需要正式字库快照');const entries=new Map();
 if(Array.isArray(d.nodes)){for(const n of d.nodes){if(!identifier(n.glyph)||entries.has(n.glyph))throw new TypeError('字库有无效或重复字素');entries.set(n.glyph,{glyph:n.glyph,layer:n.system_layer,domain:n.inherent_domain,formal:n.formal!==false});}}
 else if(obj(d.units)){for(const [g,u]of Object.entries(d.units)){const domain=(d.domains||[]).find(v=>(v.n||v.name)===u.d);entries.set(g,{glyph:g,layer:domain&&(domain.layer||domain.system_layer),domain:u.d,formal:u.formal!==false});}}
 else throw new TypeError('字库应为Data01或应用DATA结构');
 return {entries,version:env.versions?.dictionary||d.master_version||d.meta?.master_version||d.meta?.master||null};
}
function createPool(env){
 const d=dictionaryOf(env),members=[...d.entries.values()].filter(x=>x.formal&&x.layer==='SPHERE').map(x=>x.glyph).sort();
 if(members.length<2)throw new TypeError('球内正式字素不足两个');
 const basis={rule:POOL_RULE,dictionaryVersion:d.version,members,domains:members.map(g=>d.entries.get(g).domain)};
 return freeze({id:'pool_'+hash(stable(basis)),version:POOL_RULE,dictionaryVersion:d.version,membershipFingerprint:hash(stable(basis)),fingerprintKind:'FNV1A_CHANGE_DETECTION_NOT_CRYPTOGRAPHIC',members,count:members.length,total:members.length*(members.length-1),order:ORDER,scoring:clone(SCORING)});
}
function checkPool(pool){if(!obj(pool)||pool.version!==POOL_RULE||!Array.isArray(pool.members)||pool.members.length!==pool.count||new Set(pool.members).size!==pool.count||pool.total!==pool.count*(pool.count-1))throw new TypeError('候选池描述无效');}
function pairAt(pool,index){checkPool(pool);boundedInteger(index,0,pool.total-1,'候选序号');const first=Math.floor(index/(pool.count-1)),rest=index%(pool.count-1),second=rest>=first?rest+1:rest;return {id:pool.id+':'+index,index,pair:[pool.members[first],pool.members[second]],semanticScore:null,margin:null,machineRecommended:false};}
function pairIndex(pool,pair){checkPool(pool);if(!Array.isArray(pair)||pair.length!==2||pair[0]===pair[1])return null;const a=pool.members.indexOf(pair[0]),b=pool.members.indexOf(pair[1]);return a<0||b<0?null:a*(pool.count-1)+(b>a?b-1:b);}
function poolPage(pool,options={}){checkPool(pool);const offset=boundedInteger(options.offset??0,0,pool.total,'偏移'),limit=boundedInteger(options.limit??100,1,1000,'页大小'),end=Math.min(pool.total,offset+limit);return {poolId:pool.id,items:Array.from({length:end-offset},(_,i)=>pairAt(pool,offset+i)),total:pool.total,offset,nextOffset:end<pool.total?end:null,complete:end===pool.total,order:ORDER};}
function* poolIterator(pool,options={}){checkPool(pool);const start=boundedInteger(options.offset??0,0,pool.total,'偏移'),end=options.end??pool.total;boundedInteger(end,start,pool.total,'结束偏移');for(let i=start;i<end;i++)yield pairAt(pool,i);}
function isBoundary(text,at){return at===0||at===text.length||!(/[\uDC00-\uDFFF]/.test(text[at])||(text[at-1]==='漂'&&text[at]==='亮'));}
function spanValid(text,s){return obj(s)&&Number.isInteger(s.start)&&Number.isInteger(s.end)&&s.start>=0&&s.end>s.start&&s.end<=text.length&&isBoundary(text,s.start)&&isBoundary(text,s.end)&&text.slice(s.start,s.end).trim().length>0;}
function spans(text,value,path,issues){if(!Array.isArray(value)||!value.length){issues.push(issue('MISSING_SOURCE_SPANS',path,'需要至少一个原文跨度'));return [];}const valid=[];value.forEach((s,i)=>{if(!spanValid(text,s))issues.push(issue('INVALID_SOURCE_SPAN',path+'['+i+']','原文跨度越界、为空或拆开受保护字素'));else valid.push({start:s.start,end:s.end});});return valid;}
const intersects=(a,b)=>a.start<b.end&&b.start<a.end;
function mask(text,ranges){const m=new Uint8Array(text.length);ranges.forEach(s=>m.fill(1,s.start,s.end));return m;}
function coverage(text,targetRanges,coveredRanges,omittedRanges=[]){const target=mask(text,targetRanges),covered=mask(text,coveredRanges),omitted=mask(text,omittedRanges),missing=[];let open=null;
 for(let at=0;at<text.length;){const ch=String.fromCodePoint(text.codePointAt(at)),needed=target[at]&&!/[\s\p{P}]/u.test(ch);if(needed&&!covered[at]&&!omitted[at]){if(open&&open.end===at)open.end=at+ch.length;else{open={start:at,end:at+ch.length};missing.push(open);}}at+=ch.length;}
 return {status:missing.length?'UNACCOUNTED_SOURCE':'SPAN_ACCOUNTED',unaccounted:missing.map(s=>({...s,text:text.slice(s.start,s.end)})),semanticCompleteness:'NOT_PROVEN_BY_SPAN_COVERAGE'};
}
function contained(range,within){const m=mask(' '.repeat(Math.max(range.end,...within.map(s=>s.end))),within);for(let i=range.start;i<range.end;i++)if(!m[i])return false;return true;}
// Same A03 §4.1 contract as translation-core.sourceSenseAt, independently usable UMD.
function sourceSenseAt(text,start){const trigger=['姣好','姣美','熟悉','熟识','熟练'].find(word=>text.startsWith(word,start));return trigger?{rule:'A03_PROJECT_SENSE_OVERRIDE_V1',trigger,blocked_glyph:trigger[0],source_sense:trigger[0]==='姣'?'容貌／漂亮义':'熟悉／熟识／熟练义',project_sense_selected:false,evidenceSpans:[{start,end:start+trigger.length}],status:'PROJECT_IDENTITY_NOT_APPLICABLE'}:null;}
function prepareLexical(input,env){
 const text=sourceText(input);if(text.length>2000)throw new RangeError('词级输入最多2000个UTF-16码元');const d=dictionaryOf(env),pool=createPool(env),slots=[];
  for(let at=0;at<text.length;){const g=text.startsWith('漂亮',at)?'漂亮':String.fromCodePoint(text.codePointAt(at)),start=at;at+=g.length;const entry=d.entries.get(g),sense=sourceSenseAt(text,start);let kind='BINARY_REQUIRED',fixedTarget=null,operator=null;
   if(entry?.formal&&entry.layer==='SPHERE'&&!sense){kind='IDENTITY';fixedTarget=[g];}
  else if(entry&&['感知原域','整体原域','终止符号原域'].includes(entry.domain)){kind=entry.domain==='终止符号原域'?'TERMINAL':'DIRECT_OPERATOR';fixedTarget=[g];operator=entry.domain==='感知原域'?'感':entry.domain==='整体原域'?'焦':null;}
  else if(/^[\s\p{P}]+$/u.test(g)){kind='SEPARATOR';fixedTarget=[];}
  const previous=slots[slots.length-1];if(kind==='IDENTITY'&&previous?.kind==='IDENTITY'&&previous.source===g&&previous.source_end===start){previous.source_end=at;previous.sourceText=text.slice(previous.source_start,at);previous.normalization='SAME_GROUP_AA_COLLAPSE';previous.occurrences.push({start,end:at});continue;}
   slots.push({id:'slot_'+start,source:g,sourceText:g,source_start:start,source_end:at,sourceSpans:[{start,end:at}],occurrences:[{start,end:at}],kind,sourceType:sense?'PROJECT_SENSE_OVERRIDE_REQUIRED':entry?(entry.layer==='SPHERE'?'SPHERE_IDENTITY':kind==='BINARY_REQUIRED'?'TRANSLATABLE_ORIGIN':'NON_TRANSLATABLE_PARTICIPANT'):'UNREGISTERED_SOURCE',domain:entry?.domain||null,fixedTarget,operator,...(sense?{source_sense:sense.source_sense,project_sense_selected:false,sense_override:sense}:{})});
 }
 slots.forEach(s=>{s.sourceSpans=[{start:s.source_start,end:s.source_end}];});
 if(slots.every(s=>s.kind==='SEPARATOR'))throw new TypeError('不能只有标点或空白');
 return freeze({version:VERSION,sourceText:text,context:typeof input==='object'&&typeof input.context==='string'?input.context:null,slots,pool,needsTranslation:slots.filter(s=>s.kind==='BINARY_REQUIRED').map(s=>s.id),complete:!slots.some(s=>s.kind==='BINARY_REQUIRED'),semanticScore:null,margin:null,machineRecommended:false,scoring:clone(SCORING)});
}
function alignLexical(prepared,mappings,env){
 const fresh=prepareLexical({sourceText:prepared.sourceText,context:prepared.context},env),issues=[];
 if(prepared.pool?.id!==fresh.pool.id||stable(prepared.slots)!==stable(fresh.slots))issues.push(issue('STALE_LEXICAL_PREPARATION','$','来源或正式候选池已变化，须重新准备'));
 const bySlot=new Map();if(!Array.isArray(mappings))issues.push(issue('INVALID_MAPPINGS','$.mappings','人工对齐必须为数组'));
 for(const [i,m]of (Array.isArray(mappings)?mappings:[]).entries()){const p='$.mappings['+i+']';if(!obj(m)||!identifier(m.slotId)||bySlot.has(m.slotId)){issues.push(issue('DUPLICATE_OR_INVALID_SLOT',p,'源槽无效或重复'));continue;}bySlot.set(m.slotId,m);const slot=fresh.slots.find(s=>s.id===m.slotId);if(!slot||slot.kind!=='BINARY_REQUIRED')issues.push(issue('FIXED_IDENTITY_NOT_REMAPPABLE',p,'只可人工指定待译源字；固定身份及强类型资源不可重译'));if(pairIndex(fresh.pool,m.targetPair)===null)issues.push(issue('INVALID_ORDERED_PAIR',p,'须选择两个不同且有序的球内正式字素'));if(!identifier(m.reason))issues.push(issue('MISSING_REVIEW_REASON',p,'人工选取须填写理由'));}
  for(const id of fresh.needsTranslation)if(!bySlot.has(id))issues.push(issue('UNRESOLVED_LEXICAL_SLOT',id,'待译源字尚未对齐'));
  const sourceSenses=fresh.slots.map(s=>s.sense_override).filter(Boolean);
  for(const slot of fresh.slots)for(const sense of sourceSenses)if(sense.evidenceSpans.some(s=>intersects(s,{start:slot.source_start,end:slot.source_end}))&&bySlot.get(slot.id)?.targetPair?.includes(sense.blocked_glyph))issues.push(issue('PROJECT_SENSE_EVIDENCE_REQUIRED',slot.id,'项目义尚未取得独立证据，不能把“'+sense.trigger+'”直接译回【'+sense.blocked_glyph+'】'));
 const targets=fresh.slots.map(s=>({...clone(s),target:s.kind==='BINARY_REQUIRED'?(bySlot.get(s.id)?.targetPair||null):clone(s.fixedTarget),reviewReason:bySlot.get(s.id)?.reason||null,method:s.kind==='BINARY_REQUIRED'?'USER_SELECTED_ORDERED_PAIR':'FORMAL_IDENTITY_OR_TYPED_PARTICIPATION'}));
 return {ok:issues.length===0,version:VERSION,sourceText:fresh.sourceText,poolId:fresh.pool.id,issues,slots:targets,chain:issues.length?null:targets.filter(s=>['IDENTITY','BINARY_REQUIRED'].includes(s.kind)).flatMap(s=>s.target),participants:targets.filter(s=>['DIRECT_OPERATOR','TERMINAL'].includes(s.kind)),complete:issues.length===0,semanticScore:null,margin:null,machineRecommended:false,scoring:clone(SCORING)};
}
function registryOf(env){const data=env.chainRegistry||env.dictionary?.chains||[],list=Array.isArray(data)?data:data.chains||[],map=new Map();for(const c of list){const id=c.chain_id||c.id;if(!identifier(id)||map.has(id))throw new TypeError('正式链快照存在无效或重复ID');map.set(id,{id,kind:c.object_kind||c.kind,units:c.units||c.u||[],edges:Array.isArray(c.edges)?c.edges:null,tracks:clone(c.tracks||[]),boundary:c.boundary||c.bound||null});}return {map,version:env.versions?.chains||data.library_version||null};}
function inspectChainReference(ref,fromGlyphs,toGlyphs,edgeKind,env){
 if(!ref)return {status:'NO_REGISTERED_EDGE_CLAIM',issues:[],unresolved:[],evidence:null};const registry=registryOf(env),chain=registry.map.get(ref.id||ref.chainId);
 if(!chain)return {status:'REJECTED',issues:[issue('UNKNOWN_CHAIN_REFERENCE','chainRef','未找到所引用的正式C链')],unresolved:[],evidence:null};
 const evidence={chainId:chain.id,kind:chain.kind,libraryVersion:registry.version,edgeIndex:ref.edgeIndex??null};
 if(chain.kind!=='PURE_CHAIN')return {status:'TYPED_REFERENCE_ONLY',issues:[issue('NON_LINEAR_CHAIN_REFERENCE','chainRef','资源链、多轨模板及复合状态不能压成可执行单边')],unresolved:[],evidence};
 if(!Number.isInteger(ref.edgeIndex)||ref.edgeIndex<0||ref.edgeIndex>=chain.units.length-1)return {status:'REJECTED',issues:[issue('INVALID_CHAIN_EDGE_INDEX','chainRef','正式链边序号无效')],unresolved:[],evidence};
 const normalize=x=>Array.isArray(x)?x:[x],index=ref.edgeIndex;
 if(stable(normalize(chain.units[index]))!==stable(fromGlyphs)||stable(normalize(chain.units[index+1]))!==stable(toGlyphs))return {status:'REJECTED',issues:[issue('CHAIN_EDGE_ENDPOINT_MISMATCH','chainRef','候选边端点、顺序或复合分组与正式链不一致')],unresolved:[],evidence};
 if(!chain.edges)return {status:'EDGE_TYPE_UNAVAILABLE',issues:[],unresolved:[issue('CHAIN_EDGE_TYPE_UNAVAILABLE','chainRef','应用精简链表没有边型，须回查完整Data03')],evidence};
 const symbol=chain.edges[index];evidence.symbol=symbol;
 if(edgeKind==null||edgeKind==='UNKNOWN')return {status:'REGISTERED_EDGE_TYPE_UNRESOLVED',issues:[],unresolved:[issue('CHAIN_EDGE_TYPE_UNRESOLVED','chainRef','正式链引用及端点有效，但候选尚未声明可核对的边型')],evidence};
 if(!own(EDGE_SYMBOLS,edgeKind)||EDGE_SYMBOLS[edgeKind]!==symbol)return {status:'REJECTED',issues:[issue('CHAIN_EDGE_TYPE_MISMATCH','chainRef','候选边型与正式链登记不一致')],unresolved:[],evidence};
 return {status:'REGISTERED_STRUCTURE_MATCH',issues:[],unresolved:[issue('EXECUTION_PERCEPTION_NOT_PROVEN','chainRef','匹配正式链结构不表示已通过执行或知觉验证')],evidence};
}
function expectedEdges(sentences){const edges=[];sentences.forEach((s,i)=>{s.units.slice(1).forEach((u,k)=>edges.push({fromUnitIds:[s.units[k].id],toUnitIds:[u.id],relation:'PARALLEL'}));if(i)edges.push({fromUnitIds:sentences[i-1].units.map(u=>u.id),toUnitIds:s.units.map(u=>u.id),relation:'SEQUENCE'});});return edges;}
function glyphGroup(units){return units.flatMap(u=>[...(u.attrs||[]),u.g,...(u.post||[])]);}
function edgeKey(e){return stable([e.fromUnitIds||[e.fromUnitId],e.toUnitIds||[e.toUnitId],e.relation]);}
function candidateFromProject(project,input){
 if(!obj(input)||!identifier(input.id)||!Array.isArray(input.sourceSpans))throw new TypeError('候选需要ID及明确来源跨度');const alignment=project.score.sentences.flatMap(s=>s.units.map(u=>({unitId:u.id,sourceSpans:clone(input.sourceSpans),basis:'EXPLICIT_EVENT_SCOPE'})));
 return {id:input.id,project:clone(project),alignment,edges:expectedEdges(project.score.sentences).map((e,i)=>({...e,id:input.id+'_edge_'+i,edgeKind:e.relation==='SEQUENCE'?'ORDINARY':null,sourceSpans:clone(input.sourceSpans),basis:'SCORE_STRUCTURE_WITH_EXPLICIT_EVENT_SOURCE'})),reason:input.reason||null,origin:input.origin||'USER_STRUCTURED',semanticScore:null,margin:null,machineRecommended:false};
}
function omissions(text,items,within,covered,path,issues){const result=[];if(items==null)return result;if(!Array.isArray(items)){issues.push(issue('INVALID_OMISSIONS',path,'未译或上下文记录应为数组'));return result;}items.forEach((item,i)=>{const p=path+'['+i+']',ss=spans(text,item?.sourceSpans,p,issues);if(!identifier(item?.reason)||!['CONTEXT','EXCLUDED'].includes(item?.kind))issues.push(issue('UNEXPLAINED_OMISSION',p,'未译片段须有CONTEXT/EXCLUDED类型及具体理由'));for(const s of ss){if(!contained(s,within))issues.push(issue('OMISSION_OUTSIDE_SOURCE_SCOPE',p,'未译片段不在当前源范围内'));if(covered.concat(result.flatMap(v=>v.sourceSpans)).some(t=>intersects(s,t)))issues.push(issue('CONTRADICTORY_SOURCE_DISPOSITION',p,'未译片段重复或与已译片段重叠'));}result.push({sourceSpans:ss,kind:item?.kind||null,reason:item?.reason||null});});return result;}
function candidateCheck(candidate,event,text,env,path){
 const issues=[],unresolved=[],Core=env.core,entry=dictionaryOf(env).entries,units=new Map(),nodeLinks=[],edgeLinks=[];
 if(!obj(candidate)||!identifier(candidate.id)||!candidate.project)return {ok:false,id:candidate?.id||null,issues:[issue('INVALID_EVENT_CANDIDATE',path,'候选须包含稳定ID与ScoreAST工程')],unresolved};
 let p;try{p=Core.clone(candidate.project);const v=Core.validateProject(p);issues.push(...v.errors,...v.formalIssues);if(!v.formatValid)return {ok:false,id:candidate.id,issues,unresolved};}catch(error){return {ok:false,id:candidate.id,issues:[issue('INVALID_SCORE_AST',path,error.message)],unresolved};}
 if(!p.score.sentences.length||p.score.draft.units.length||p.score.draft.pending)issues.push(issue('INCOMPLETE_CANDIDATE_SCORE',path,'事件候选须包含完整句，不能藏有草稿或未确认单位'));
 p.score.sentences.forEach((sentence,si)=>{
  const explicit=Core.durationSeconds(sentence,'duration'),ends=[];
  for(const u of sentence.units){units.set(u.id,u);const duration=Core.durationSeconds(u,'duration'),offset=Core.durationSeconds(u,'start_offset')??0;ends.push(offset+(duration??0));
   if(!u.t||u.t==='body'){for(const g of [...(u.attrs||[]),u.g,...(u.post||[])])if(!entry.get(g)?.formal||entry.get(g)?.layer!=='SPHERE')issues.push(issue('NON_SPHERE_BODY_GLYPH',path,'身体感觉字必须属于正式球内字库：'+g));}
   else if(u.t==='operator'&&u.parameterKind!=='body'){const expected={象:'象原域',情:'情志原域',感:'感知原域',焦:'整体原域'}[u.op];if(!entry.get(u.g)?.formal||entry.get(u.g)?.domain!==expected)issues.push(issue('OPERATOR_ORIGIN_MISMATCH',path,'算符参数与固定原域不匹配'));}
  }
  if(explicit!==null&&Math.max(0,...ends)>explicit+1e-9)issues.push(issue('EXPLICIT_SENTENCE_TOO_SHORT',path,'手动句长不能短于已知单元结束位置'));
  if(env.profiles?.resolveAssignments){const resolved=env.profiles.resolveAssignments(sentence.units);if(resolved.conflicts.length)issues.push(issue('BODY_ALLOCATION_CONFLICT',path+'.sentences['+si+']','同句有未解决的原子身体覆盖冲突'));if(resolved.unknownSelectors.length)unresolved.push(issue('BODY_SCOPE_UNRESOLVED',path,'身体选择器的原子解释尚未登记'));}
 });
 if(!Array.isArray(candidate.alignment))issues.push(issue('MISSING_NODE_ALIGNMENT',path,'每个输出节点都须有原文对齐'));
 const seenNodes=new Set();for(const [i,link]of (Array.isArray(candidate.alignment)?candidate.alignment:[]).entries()){
  const pth=path+'.alignment['+i+']',ss=spans(text,link?.sourceSpans,pth,issues);if(!units.has(link?.unitId))issues.push(issue('UNKNOWN_ALIGNED_NODE',pth,'对齐引用了不存在的候选单位'));else seenNodes.add(link.unitId);if(ss.some(s=>!contained(s,event.sourceSpans)))issues.push(issue('ALIGNMENT_OUTSIDE_EVENT',pth,'节点对齐越出了所属事件来源'));nodeLinks.push({unitId:link?.unitId,sourceSpans:ss,basis:link?.basis||null});
 }
 for(const id of units.keys())if(!seenNodes.has(id))issues.push(issue('UNALIGNED_OUTPUT_NODE',path,'输出节点没有来源：'+id));
 const expected=expectedEdges(p.score.sentences),foundEdges=new Set(),edgeIds=new Set();if(candidate.edges!=null&&!Array.isArray(candidate.edges))issues.push(issue('INVALID_CANDIDATE_EDGES',path+'.edges','候选结构边须为数组'));
 for(const [i,edge]of (Array.isArray(candidate.edges)?candidate.edges:[]).entries()){
  const pth=path+'.edges['+i+']';if(!obj(edge)||!identifier(edge.id)||edgeIds.has(edge.id)){issues.push(issue('INVALID_CANDIDATE_EDGE_ID',pth,'边ID无效或重复'));continue;}edgeIds.add(edge.id);const from=edge.fromUnitIds||[edge.fromUnitId],to=edge.toUnitIds||[edge.toUnitId],ss=spans(text,edge.sourceSpans,pth,issues),relation=edge.relation;
  if(!Array.isArray(from)||!Array.isArray(to)||!from.length||!to.length||from.concat(to).some(id=>!units.has(id))){issues.push(issue('UNKNOWN_EDGE_NODE',pth,'边端点无效'));continue;}
  const structural=expected.find(e=>stable([e.fromUnitIds,e.toUnitIds])===stable([from,to])),key=structural?edgeKey(structural):edgeKey({...edge,fromUnitIds:from,toUnitIds:to});if(!structural||!RELATIONS.includes(relation)||(relation!=='UNKNOWN'&&structural.relation!==relation))issues.push(issue('SCORE_EDGE_RELATION_MISMATCH',pth,'边的方向、共时或相继关系与ScoreAST不一致'));if(foundEdges.has(key))issues.push(issue('DUPLICATE_SCORE_EDGE',pth,'同一结构边重复声明'));foundEdges.add(key);
  if(ss.some(s=>!contained(s,event.sourceSpans)))issues.push(issue('EDGE_OUTSIDE_EVENT_SOURCE',pth,'边来源越出了所属事件'));
  if(relation==='PARALLEL'&&(edge.edgeKind||edge.chainRef))issues.push(issue('PARALLEL_IS_NOT_LINEAR_EDGE',pth,'共时身体关系不能充作线性C链边'));
  const relationUnresolved=relation==='UNKNOWN'||(relation==='SEQUENCE'&&(edge.edgeKind==null||edge.edgeKind==='UNKNOWN'));
  if(relationUnresolved)unresolved.push(issue('CANDIDATE_EDGE_UNRESOLVED',pth,'显式候选关系尚未确定，不能采纳为完整路径'));
  else if(relation==='SEQUENCE'&&!own(EDGE_SYMBOLS,edge.edgeKind))issues.push(issue('UNKNOWN_EDGE_KIND',pth,'相继边须明确登记的关系类型'));
  const ref=inspectChainReference(edge.chainRef,glyphGroup(from.map(id=>units.get(id))),glyphGroup(to.map(id=>units.get(id))),edge.edgeKind,env);issues.push(...ref.issues);unresolved.push(...ref.unresolved);
  edgeLinks.push({id:edge.id,fromUnitIds:from.slice(),toUnitIds:to.slice(),relation,structuralRelation:structural?.relation||null,edgeKind:edge.edgeKind??null,sourceSpans:ss,basis:edge.basis||null,chainRef:edge.chainRef?clone(edge.chainRef):null,chainEvidence:ref.evidence,referenceStatus:ref.status,unresolved:relationUnresolved});
 }
 expected.forEach(e=>{if(!foundEdges.has(edgeKey(e)))issues.push(issue('UNALIGNED_OUTPUT_EDGE',path,'候选的每条共时／相继结构边都须有来源'));});
 // A derived structure link records provenance, but cannot account for source words
 // that no proposed node or explicitly source-interpreted edge actually addresses.
 const covered=nodeLinks.flatMap(l=>l.sourceSpans).concat(edgeLinks.filter(e=>e.basis!=='SCORE_STRUCTURE_WITH_EXPLICIT_EVENT_SOURCE').flatMap(e=>e.sourceSpans)),omitted=omissions(text,candidate.omissions,event.sourceSpans,covered,path+'.omissions',issues),cov=coverage(text,event.sourceSpans,covered,omitted.flatMap(o=>o.sourceSpans));
 if(cov.unaccounted.length)issues.push(issue('EVENT_SOURCE_NOT_COVERED',path,'事件中仍有原文未译入节点、边或显式上下文／排除记录'));
 if(['semanticScore','margin','machineRecommended','score','cosine'].some(k=>own(candidate,k)&&candidate[k]!=null&&candidate[k]!==false))unresolved.push(issue('UNTRUSTED_CANDIDATE_SCORES_IGNORED',path,'候选携带的数值或推荐结论未被采用'));
 return {ok:!issues.length,id:candidate.id,project:p,alignment:nodeLinks,edges:edgeLinks,omissions:omitted,coverage:cov,issues,unresolved,reason:identifier(candidate.reason)?candidate.reason:null,origin:candidate.origin||'UNSPECIFIED',semanticScore:null,margin:null,machineRecommended:false};
}
function eventTopology(events,edges,issues,unresolved){
 const byId=new Map(events.map(e=>[e.id,e])),parent=new Map(events.map(e=>[e.id,e.id]));
 const find=id=>{let root=id;while(parent.get(root)!==root)root=parent.get(root);return root;};
 const eventOrder=(a,b)=>Math.min(...byId.get(a).sourceSpans.map(s=>s.start),Infinity)-Math.min(...byId.get(b).sourceSpans.map(s=>s.start),Infinity)||(a<b?-1:a>b?1:0);
 const valid=edges.filter(e=>byId.has(e.fromEvent)&&byId.has(e.toEvent)&&e.fromEvent!==e.toEvent);
 for(const edge of valid)if(edge.relation==='PARALLEL'){const a=find(edge.fromEvent),b=find(edge.toEvent);if(a!==b)parent.set(b,a);}
 const grouped=new Map();for(const event of events){const id=find(event.id);if(!grouped.has(id))grouped.set(id,[]);grouped.get(id).push(event.id);}
 const groups=[...grouped.values()].map(ids=>{ids.sort(eventOrder);return{id:'group_'+hash(stable([...ids].sort())),eventIds:ids,parallelEdgeIds:valid.filter(e=>e.relation==='PARALLEL'&&ids.includes(e.fromEvent)).map(e=>e.id).sort()};}).sort((a,b)=>eventOrder(a.eventIds[0],b.eventIds[0]));
 const owner=new Map(groups.flatMap(g=>g.eventIds.map(id=>[id,g.id]))),byGroup=new Map(groups.map(g=>[g.id,g])),arcs=new Map(),initial=issues.length;
 for(const edge of valid)if(edge.relation==='SEQUENCE'){
  const from=owner.get(edge.fromEvent),to=owner.get(edge.toEvent);
  if(from===to){issues.push(issue('SEQUENCE_WITHIN_PARALLEL_GROUP',edge.id,'先后边与已声明的共时组矛盾'));continue;}
  const key=from+'\0'+to;if(!arcs.has(key))arcs.set(key,{fromGroup:from,toGroup:to,edgeIds:[]});arcs.get(key).edgeIds.push(edge.id);
 }
 const sequenceEdges=[...arcs.values()].map(e=>({...e,edgeIds:e.edgeIds.sort()})).sort((a,b)=>a.fromGroup.localeCompare(b.fromGroup)||a.toGroup.localeCompare(b.toGroup));
 const outgoing=new Map(groups.map(g=>[g.id,[]])),indegree=new Map(groups.map(g=>[g.id,0]));sequenceEdges.forEach(e=>{outgoing.get(e.fromGroup).push(e);indegree.set(e.toGroup,indegree.get(e.toGroup)+1);});
 const order=[],remaining=new Set(groups.map(g=>g.id));while(remaining.size){const available=groups.filter(g=>remaining.has(g.id)&&indegree.get(g.id)===0);if(!available.length)break;const current=available[0];order.push(current.id);remaining.delete(current.id);outgoing.get(current.id).forEach(e=>indegree.set(e.toGroup,indegree.get(e.toGroup)-1));}
 // A witness contains only original sequence-edge IDs. Parallel equivalence is
 // separately evidenced by each group's explicit parallelEdgeIds.
 const reach=new Map();for(const group of groups){const queue=[{id:group.id,edgeIds:[]}],seen=new Set([group.id]);while(queue.length){const at=queue.shift();for(const edge of outgoing.get(at.id)){if(seen.has(edge.toGroup))continue;seen.add(edge.toGroup);const witness=[...at.edgeIds,...edge.edgeIds];reach.set(group.id+'\0'+edge.toGroup,witness);queue.push({id:edge.toGroup,edgeIds:witness});}}}
 // A node blocked behind a cycle is not itself part of that cycle. Keep both
 // sets distinct so review can identify the relations that actually conflict.
 const cycleGroupIds=groups.filter(g=>outgoing.get(g.id).some(e=>reach.has(e.toGroup+'\0'+g.id))).map(g=>g.id);
 if(cycleGroupIds.length)issues.push(issue('CYCLIC_EVENT_RELATION','$.edges','事件先后关系存在环：'+cycleGroupIds.flatMap(id=>byGroup.get(id).eventIds).join('、')));
 const unresolvedPairs=[],pairMap=new Map();
 function undecided(a,b,reason,edgeIds=[]){const pair=[a,b].sort(eventOrder),key=pair.join('\0');let record=pairMap.get(key);if(!record){record={fromEvent:pair[0],toEvent:pair[1],fromGroup:owner.get(pair[0]),toGroup:owner.get(pair[1]),reason,edgeIds:[]};pairMap.set(key,record);unresolvedPairs.push(record);}if(reason==='EXPLICIT_UNKNOWN')record.reason=reason;record.edgeIds=[...new Set([...record.edgeIds,...edgeIds])].sort();}
 for(let i=0;i<groups.length;i++)for(let j=i+1;j<groups.length;j++){const a=groups[i],b=groups[j];if(!reach.has(a.id+'\0'+b.id)&&!reach.has(b.id+'\0'+a.id))for(const x of a.eventIds)for(const y of b.eventIds)undecided(x,y,'NO_EXPLICIT_RELATION');}
 valid.filter(e=>e.relation==='UNKNOWN').forEach(e=>undecided(e.fromEvent,e.toEvent,'EXPLICIT_UNKNOWN',[e.id]));
 if(unresolvedPairs.length)unresolved.push(issue('EVENT_ORDER_UNRESOLVED','$.edges','这些事件尚无确定先后或共时关系：'+unresolvedPairs.map(p=>p.fromEvent+' / '+p.toEvent).join('；')));
 const expressible=issues.length===initial&&!remaining.size&&!unresolvedPairs.length;
 return{version:TOPOLOGY_VERSION,groups,sequenceEdges,reachability:[...reach].map(([key,edgeIds])=>{const [fromGroup,toGroup]=key.split('\0');return{fromGroup,toGroup,edgeIds};}),orderedGroupIds:expressible?order:[],diagnosticTopologicalGroupIds:order,unresolvedPairs,cycleGroupIds,blockedGroupIds:[...remaining],expressible};
}
function validateLattice(lattice,env){
 if(!env?.core?.validateProject)throw new TypeError('需要共享ScoreAST核心');const text=sourceText(lattice),issues=[],unresolved=[],events=[],ids=new Set();dictionaryOf(env);const registry=registryOf(env);
 if(!identifier(lattice.id))issues.push(issue('MISSING_LATTICE_ID','$.id','候选格须有稳定ID'));
 const countValid=Array.isArray(lattice.events)&&lattice.events.length>0&&lattice.events.length<=32;
 if(!countValid)issues.push(issue('EVENT_COUNT_LIMIT','$.events','一次候选格应有1—32个事件'));
 for(const [i,event]of (countValid?lattice.events:[]).entries()){
  const p='$.events['+i+']';if(!obj(event)||!identifier(event.id)||ids.has(event.id)){issues.push(issue('INVALID_EVENT_ID',p,'事件ID无效或重复'));continue;}ids.add(event.id);const ss=spans(text,event.sourceSpans,p+'.sourceSpans',issues),normalized={id:event.id,sourceSpans:ss,actor:event.actor??null,body:event.body??null,temporalRelation:event.temporalRelation??null,feeling_center:event.feeling_center==null?null:clone(event.feeling_center),ambiguities:Array.isArray(event.ambiguities)?clone(event.ambiguities):null};
  const center=normalized.feeling_center;
  if(center==null||typeof center==='string'){
   if(center!==null&&!identifier(center))issues.push(issue('INVALID_FEELING_CENTER',p+'.feeling_center','感觉中心不能是空字符串'));
   unresolved.push(issue('FEELING_CENTER_EVIDENCE_UNRESOLVED',p+'.feeling_center','感觉中心尚未提供独立来源跨度'));
  }else if(!obj(center)||!identifier(center.text)||!['PROPOSED','UNRESOLVED'].includes(center.status))issues.push(issue('INVALID_FEELING_CENTER',p+'.feeling_center','感觉中心须有text、PROPOSED/UNRESOLVED状态与来源跨度'));
  else{
   const sources=spans(text,center.sourceSpans,p+'.feeling_center.sourceSpans',issues);
   if(sources.some(s=>!contained(s,ss)))issues.push(issue('FEELING_CENTER_OUTSIDE_EVENT',p+'.feeling_center','感觉中心来源越出了所属事件'));
   if(center.status==='UNRESOLVED')unresolved.push(issue('FEELING_CENTER_UNRESOLVED',p+'.feeling_center','感觉中心解释尚待复核'));
  }
  // The legacy per-event field does not identify a counterpart. Explicit graph
  // edges, not array position or an UNKNOWN event label, decide executable time.
  Object.assign(normalized,reviewMetadata(event));
  for(const k of ['actor','body','ambiguities'])if(normalized[k]===null||normalized[k]==='UNKNOWN'||normalized[k]==='未指定')unresolved.push(issue('EVENT_FIELD_UNRESOLVED',p+'.'+k,'事件的'+k+'尚未确定'));
  if(!Array.isArray(event.candidates)||!event.candidates.length||event.candidates.length>64){issues.push(issue('EVENT_CANDIDATE_LIMIT',p,'每事件须有1—64个候选'));normalized.candidates=[];}else{
   const cids=new Set();normalized.candidates=event.candidates.map((candidate,ci)=>{const checked=candidateCheck(candidate,normalized,text,env,p+'.candidates['+ci+']');if(cids.has(checked.id)){checked.ok=false;issues.push(issue('DUPLICATE_EVENT_CANDIDATE_ID',p,'同事件候选ID重复'));checked.issues.push(issue('DUPLICATE_EVENT_CANDIDATE_ID',p,'同事件候选ID重复'));}cids.add(checked.id);return checked;});
   if(env.profiles?.expandRegion&&normalized.body!==null&&normalized.body!=='UNKNOWN'&&normalized.body!=='未指定'){
    const bodyLabels=Array.isArray(normalized.body)?normalized.body:[normalized.body],expanded=bodyLabels.map(b=>env.profiles.expandRegion(b));
    if(!expanded.length||expanded.some(b=>!b))unresolved.push(issue('EVENT_BODY_INTERPRETATION_UNKNOWN',p+'.body','事件身体范围尚无完整原子解释'));
    else{const allowed=new Set(expanded.flat());for(const c of normalized.candidates)if(c.project)for(const s of c.project.score.sentences)for(const t of s.units){if((t.t&&t.t!=='body')||t.obj)continue;const actual=env.profiles.expandRegion(t.r||'全身');if(actual?.some(atom=>!allowed.has(atom))){c.ok=false;c.issues.push(issue('EVENT_BODY_SCOPE_MISMATCH',p,'候选分配超出了源事件明确的身体范围'));}}}
   }
   if(!normalized.candidates.some(c=>c.ok))issues.push(issue('NO_VALID_EVENT_CANDIDATE',p,'事件没有通过硬约束的候选'));
  }
  events.push(normalized);
 }
 const edgeIds=new Set(),edges=[];if(lattice.edges!=null&&!Array.isArray(lattice.edges))issues.push(issue('INVALID_LATTICE_EDGES','$.edges','事件边须为数组'));
 for(const [i,edge]of (Array.isArray(lattice.edges)?lattice.edges:[]).entries()){
  const p='$.edges['+i+']';if(!obj(edge)||!identifier(edge.id)||edgeIds.has(edge.id)){issues.push(issue('INVALID_LATTICE_EDGE_ID',p,'事件边ID无效或重复'));continue;}edgeIds.add(edge.id);const from=events.findIndex(e=>e.id===edge.fromEvent),to=events.findIndex(e=>e.id===edge.toEvent),ss=spans(text,edge.sourceSpans,p+'.sourceSpans',issues);
  if(from<0||to<0)issues.push(issue('UNKNOWN_EVENT_ENDPOINT',p,'事件边引用未登记事件'));
  else if(from===to)issues.push(issue('SELF_EVENT_RELATION',p,'事件不能与自身建立先后或共时边'));
  if(!RELATIONS.includes(edge.relation))issues.push(issue('INVALID_EVENT_RELATION',p,'事件关系须为SEQUENCE、PARALLEL或UNKNOWN'));
  if(edge.relation==='UNKNOWN')unresolved.push(issue('TEMPORAL_RELATION_UNKNOWN',p,'先后／共时未决，不能输出完整路径'));
  if(edge.allowedPairs!=null){if(!Array.isArray(edge.allowedPairs))issues.push(issue('INVALID_ALLOWED_PAIRS',p,'候选转移白名单须为数组'));else for(const pair of edge.allowedPairs)if(!obj(pair)||!events[from]?.candidates.some(c=>c.id===pair.fromCandidateId)||!events[to]?.candidates.some(c=>c.id===pair.toCandidateId))issues.push(issue('UNKNOWN_ALLOWED_CANDIDATE_PAIR',p,'转移约束引用未知候选'));}
  const edgeKind=own(edge,'edgeKind')?edge.edgeKind:(edge.relation==='SEQUENCE'?'ORDINARY':null);if(edge.relation==='SEQUENCE'&&(edgeKind==null||edgeKind==='UNKNOWN'))unresolved.push(issue('EVENT_EDGE_KIND_UNRESOLVED',p,'显式相继边型尚未确定，不能采纳为完整路径'));edges.push({id:edge.id,fromEvent:edge.fromEvent,toEvent:edge.toEvent,relation:edge.relation,sourceSpans:ss,allowedPairs:Array.isArray(edge.allowedPairs)?clone(edge.allowedPairs):null,edgeKind,chainRef:edge.chainRef?clone(edge.chainRef):null,...reviewMetadata(edge)});
 }
 events.forEach((event,i)=>{const incoming=[...new Set(edges.filter(e=>e.toEvent===event.id&&e.relation!=='UNKNOWN').map(e=>e.relation))];if(incoming.length===1&&RELATIONS.includes(event.temporalRelation)&&event.temporalRelation!=='UNKNOWN'&&event.temporalRelation!==incoming[0])issues.push(issue('CONTRADICTORY_EVENT_TIME','$.events['+i+']','事件声明的时间关系与明确入边不一致'));});
 const topology=eventTopology(events,edges,issues,unresolved);
 const eventSpans=events.flatMap(e=>e.sourceSpans),edgeSpans=edges.flatMap(e=>e.sourceSpans),covered=eventSpans.concat(edgeSpans),omitted=omissions(text,lattice.omissions,[{start:0,end:text.length}],covered,'$.omissions',issues),cov=coverage(text,[{start:0,end:text.length}],covered,omitted.flatMap(o=>o.sourceSpans));
 if(cov.unaccounted.length)issues.push(issue('SOURCE_NOT_ACCOUNTED','$.sourceText','原文有未进入事件、边、上下文或明确排除记录的片段'));
 return {ok:!issues.length,version:VERSION,id:lattice.id||null,sourceText:text,issues,unresolved,events,edges,topology,omissions:omitted,coverage:cov,revision:lattice.revision??null,history:lattice.history==null?[]:clone(lattice.history),...reviewMetadata(lattice),versions:{dictionary:dictionaryOf(env).version,chains:registry.version,pool:createPool(env).id,algorithm:VERSION},semanticScore:null,margin:null,machineRecommended:false,scoring:clone(SCORING)};
}
function buildPath(checked,choices,env,index){
 const selected=new Map(checked.events.map((e,i)=>[e.id,choices[i]]));
 const identity={sourceText:checked.sourceText,versions:checked.versions,omissions:checked.omissions,revision:checked.revision,history:checked.history,...reviewMetadata(checked),events:checked.events.map(e=>{const c=selected.get(e.id);return{id:e.id,sourceSpans:e.sourceSpans,actor:e.actor,body:e.body,temporalRelation:e.temporalRelation,feeling_center:e.feeling_center,ambiguities:e.ambiguities,...reviewMetadata(e),candidate:{id:c.id,project:c.project,alignment:c.alignment,edges:c.edges,omissions:c.omissions,reason:c.reason,origin:c.origin}};}).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0),edges:checked.edges.map(e=>{const copy={...e};delete copy.allowedPairs;return copy;}).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)};
 const Core=env.core,issues=[],unresolved=[],pathId=checked.id+':path:'+hash(stable(identity));let next=0;
 const project=Core.createProject({idFactory:pre=>'tl_'+hash(pathId)+'_'+pre+'_'+(++next)}),trace={nodes:[],edges:[],events:[],omissions:clone(checked.omissions),sourceText:checked.sourceText,revision:checked.revision,history:clone(checked.history),...reviewMetadata(checked),topology:{...clone(checked.topology),outputGroups:[]}},preserved=[],fragments=new Map();
 const actors=new Set(checked.events.map(e=>e.actor).filter(a=>typeof a==='string'&&a.trim()&&!['UNKNOWN','未指定'].includes(a)));
 if(actors.size>1)issues.push(issue('MULTI_ACTOR_BODY_MODEL_UNRESOLVED',checked.id,'多人物的独立身体模型尚未建立，不能合并为同一个身体'));
 for(const event of checked.events){
  const candidate=selected.get(event.id),mapping=new Map(),fragment=candidate.project.score.sentences.map(s=>{
   const out=Core.clone(s);out.id='tl_'+hash(stable([pathId,event.id,'sentence',s.id]));
   out.units=out.units.map(u=>{const t=Core.clone(u),id='tl_'+hash(stable([pathId,event.id,'unit',u.id]));mapping.set(u.id,id);t.id=id;return t;});return out;
  });fragments.set(event.id,fragment);
  candidate.alignment.forEach(a=>trace.nodes.push({unitId:mapping.get(a.unitId),sourceUnitId:a.unitId,eventId:event.id,candidateId:candidate.id,sourceSpans:clone(a.sourceSpans)}));
  candidate.edges.forEach(e=>trace.edges.push({...clone(e),id:event.id+':'+e.id,fromUnitIds:e.fromUnitIds.map(id=>mapping.get(id)),toUnitIds:e.toUnitIds.map(id=>mapping.get(id)),eventId:event.id,candidateId:candidate.id}));
  trace.events.push({eventId:event.id,candidateId:candidate.id,sourceSpans:clone(event.sourceSpans),actor:clone(event.actor),body:clone(event.body),temporalRelation:clone(event.temporalRelation),feeling_center:clone(event.feeling_center),ambiguities:clone(event.ambiguities),reason:candidate.reason,origin:candidate.origin,...reviewMetadata(event)});
  trace.omissions.push(...candidate.omissions.map(o=>({...clone(o),eventId:event.id,candidateId:candidate.id})));unresolved.push(...candidate.unresolved);
  if(candidate.edges.some(e=>e.unresolved))issues.push(issue('CANDIDATE_EDGE_UNRESOLVED',candidate.id,'候选含显式未决关系，不能采纳完整路径'));
  preserved.push({eventId:event.id,candidateId:candidate.id,projectId:candidate.project.project_id,settings:Core.clone(candidate.project.settings),materials:Core.clone(candidate.project.materials),extensions:Core.clone(candidate.project.extensions),sentenceMetadata:candidate.project.score.sentences.map(s=>{const meta=Core.clone(s);delete meta.units;return meta;})});
 }
 const topology=checked.topology,owners=new Map(topology.groups.flatMap(g=>g.eventIds.map(id=>[id,g.id]))),positions=new Map(topology.orderedGroupIds.map((id,i)=>[id,i]));
 if(!topology.expressible)issues.push(issue('EVENT_ORDER_UNRESOLVED',checked.id,'事件先后／共时尚未完整确定；请按topology.unresolvedPairs补充关系'));
 // Validate every explicit edge by its actual event endpoints, including
 // non-adjacent transitive constraints and all branches entering a join.
 for(const edge of checked.edges){
  const prior=selected.get(edge.fromEvent),candidate=selected.get(edge.toEvent),fromFragment=fragments.get(edge.fromEvent),toFragment=fragments.get(edge.toEvent),from=fromFragment.at(-1).units,to=toFragment[0].units;
  if(edge.allowedPairs&&!edge.allowedPairs.some(p=>p.fromCandidateId===prior.id&&p.toCandidateId===candidate.id))issues.push(issue('CANDIDATE_TRANSITION_FORBIDDEN',edge.id,'此候选组合不在显式转移许可中'));
  if(edge.relation==='UNKNOWN')issues.push(issue('TEMPORAL_RELATION_UNKNOWN',edge.id,'时间关系未决'));
  if(edge.relation==='SEQUENCE'&&(edge.edgeKind==null||edge.edgeKind==='UNKNOWN'))issues.push(issue('EVENT_EDGE_KIND_UNRESOLVED',edge.id,'显式相继边型未决'));
  let reference=null;
  if(edge.relation==='PARALLEL'){
   if(fromFragment.length!==1||toFragment.length!==1)issues.push(issue('PARALLEL_MULTI_SENTENCE_UNRESOLVED',edge.id,'多句片段的共时对应尚未界定，未自动展平'));
   if(edge.chainRef||edge.edgeKind)issues.push(issue('PARALLEL_IS_NOT_LINEAR_EDGE',edge.id,'多轨共时不能压成正式线性边'));
  }else if(edge.relation==='SEQUENCE'){
   if(edge.edgeKind!=null&&edge.edgeKind!=='UNKNOWN'&&!own(EDGE_SYMBOLS,edge.edgeKind))issues.push(issue('UNKNOWN_EDGE_KIND',edge.id,'未登记的相继边型'));
   const adjacent=positions.get(owners.get(edge.toEvent))===positions.get(owners.get(edge.fromEvent))+1;
   if(topology.expressible&&!adjacent&&(edge.chainRef||!['ORDINARY',null,'UNKNOWN'].includes(edge.edgeKind)))issues.push(issue('NON_ADJACENT_TRANSITION_NOT_EXPRESSIBLE',edge.id,'非相邻先后可保留为顺序约束，但不能冒充跨过中间事件的直接C链或直接转接边'));
   reference=inspectChainReference(edge.chainRef,glyphGroup(from),glyphGroup(to),edge.edgeKind,env);issues.push(...reference.issues);unresolved.push(...reference.unresolved);
  }
  trace.edges.push({id:edge.id,fromEvent:edge.fromEvent,toEvent:edge.toEvent,fromUnitIds:from.map(t=>t.id),toUnitIds:to.map(t=>t.id),relation:edge.relation,edgeKind:edge.edgeKind,sourceSpans:clone(edge.sourceSpans),allowedPairs:clone(edge.allowedPairs),chainRef:clone(edge.chainRef),chainEvidence:reference?.evidence||null,referenceStatus:reference?.status||(edge.relation==='PARALLEL'?'TYPED_PARALLEL_RELATION':'TEMPORAL_RELATION_UNKNOWN'),...reviewMetadata(edge)});
 }
 // A partial topological sort is only diagnostic. Never turn an incomparable
 // frontier into a parallel sentence or arbitrary sequential instructions.
 if(topology.expressible)for(const groupId of topology.orderedGroupIds){
  const group=topology.groups.find(g=>g.id===groupId),parts=group.eventIds.map(id=>fragments.get(id));
  if(parts.length===1){project.score.sentences.push(...parts[0]);trace.topology.outputGroups.push({groupId,eventIds:group.eventIds.slice(),sentenceIds:parts[0].map(s=>s.id)});continue;}
  if(parts.some(part=>part.length!==1)){issues.push(issue('PARALLEL_MULTI_SENTENCE_UNRESOLVED',groupId,'共时组含多句片段，组内句边界对应未定'));continue;}
  const first=parts[0][0],duration=Core.durationSeconds(first,'duration'),offset=Core.durationSeconds(first,'start_offset')??0;
  if(parts.some(part=>Core.durationSeconds(part[0],'duration')!==duration||(Core.durationSeconds(part[0],'start_offset')??0)!==offset))issues.push(issue('PARALLEL_SENTENCE_TIMING_CONFLICT',groupId,'共时事件句级时间不一致，须先明确共同边界'));
  const combined=Core.clone(first);combined.id='tl_'+hash(stable([pathId,groupId,'parallel-sentence']));combined.units=parts.flatMap(part=>part[0].units);project.score.sentences.push(combined);
  trace.topology.outputGroups.push({groupId,eventIds:group.eventIds.slice(),sentenceIds:[combined.id]});
 }
 const checkedProject=Core.validateProject(project);issues.push(...checkedProject.errors,...checkedProject.formalIssues);
 if(env.profiles?.resolveAssignments)for(const s of project.score.sentences)if(env.profiles.resolveAssignments(s.units).conflicts.length)issues.push(issue('COMBINED_BODY_ALLOCATION_CONFLICT',s.id,'组合后的共时身体分配冲突'));
 project.score.sentences.slice(0,-1).forEach(s=>{if(s.units.some(u=>u.t==='terminal'&&u.g==='∅'))issues.push(issue('GLOBAL_EXIT_WITHOUT_NEW_SEGMENT',s.id,'全局退出之后未明确新段，不能隐式继续'));});
 project.materials.translationLattice={latticeId:checked.id,pathId,versions:clone(checked.versions),sourceText:checked.sourceText,trace:clone(trace),candidateMaterials:preserved,validation:'STRUCTURAL_ONLY_USER_REVIEW_REQUIRED'};
 return{ok:!issues.length,id:pathId,index,project,choices:checked.events.map((e,i)=>({eventId:e.id,candidateId:choices[i].id})),trace,issues,unresolved,semanticScore:null,margin:null,machineRecommended:false,order:ORDER};
}
function enumeratePaths(lattice,env,options={}){
 const checked=validateLattice(lattice,env),offset=boundedInteger(options.offset??0,0,100000,'路径页偏移'),limit=boundedInteger(options.limit??4,1,100,'路径页大小'),max=boundedInteger(options.maxCombinations??4096,1,100000,'组合检查上限');
 const common={version:VERSION,validation:checked,paths:[],order:ORDER,semanticScore:null,margin:null,machineRecommended:false};if(!checked.ok)return {...common,status:'INVALID_LATTICE',totalCombinations:null,visited:0,totalPaths:0,complete:false,nextOffset:null};
 const candidates=checked.events.map(e=>e.candidates.filter(c=>c.ok).slice().sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0));let total=1;for(const cs of candidates){total*=cs.length;if(!Number.isSafeInteger(total))return {...common,status:'COMBINATION_COUNT_OVERFLOW',totalCombinations:null,visited:0,totalPaths:null,complete:false,nextOffset:null};}
 if(total>max)return {...common,status:'LIMIT_EXCEEDED',totalCombinations:total,maxCombinations:max,visited:0,totalPaths:null,complete:false,nextOffset:null};
 const paths=[],rejections={},rejectionSamples=[];let accepted=0;
 for(let index=0;index<total;index++){let rem=index;const selected=new Array(candidates.length);for(let i=candidates.length-1;i>=0;i--){selected[i]=candidates[i][rem%candidates[i].length];rem=Math.floor(rem/candidates[i].length);}const path=buildPath(checked,selected,env,index);if(path.ok){if(accepted>=offset&&paths.length<limit)paths.push(path);accepted++;}else{for(const code of new Set(path.issues.map(i=>i.code)))rejections[code]=(rejections[code]||0)+1;if(rejectionSamples.length<20)rejectionSamples.push({index,choices:path.choices,issues:path.issues});}}
 return {...common,status:accepted?'ENUMERATED_REVIEW_REQUIRED':checked.edges.some(e=>e.relation==='UNKNOWN')||rejections.EVENT_ORDER_UNRESOLVED||rejections.CANDIDATE_EDGE_UNRESOLVED||rejections.EVENT_EDGE_KIND_UNRESOLVED?'UNRESOLVED_LATTICE':'NO_LEGAL_PATH',paths,totalCombinations:total,visited:total,totalPaths:accepted,offset,nextOffset:offset+paths.length<accepted?offset+paths.length:null,complete:offset+paths.length>=accepted,searchComplete:true,rejections,rejectionSamples,rejectionSampleCount:rejectionSamples.length,rejectedCombinations:total-accepted};
}
function validatePathChoice(lattice,choices,env){
 const validation=validateLattice(lattice,env),issues=[],byEvent=new Map();
 if(!Array.isArray(choices))issues.push(issue('INVALID_PATH_CHOICES','$.choices','完整路径选择须为数组'));
 for(const [i,c]of (Array.isArray(choices)?choices:[]).entries()){
  if(!obj(c)||!identifier(c.eventId)||!identifier(c.candidateId)){issues.push(issue('INVALID_PATH_CHOICE','$.choices['+i+']','每项须明确事件和候选ID'));continue;}
  if(byEvent.has(c.eventId))issues.push(issue('DUPLICATE_PATH_EVENT','$.choices['+i+']','同一事件只能选择一次'));byEvent.set(c.eventId,c.candidateId);
  if(!validation.events.some(e=>e.id===c.eventId))issues.push(issue('UNKNOWN_PATH_EVENT','$.choices['+i+']','路径引用未知事件'));
 }
 const selected=[];let index=0;
 for(const e of validation.events){
  if(!byEvent.has(e.id)){issues.push(issue('MISSING_PATH_EVENT',e.id,'完整路径缺少事件选择'));continue;}
  const valid=e.candidates.filter(c=>c.ok).slice().sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0),at=valid.findIndex(c=>c.id===byEvent.get(e.id));
  if(at<0){issues.push(issue('UNKNOWN_OR_INVALID_PATH_CANDIDATE',e.id,'所选候选不存在或未通过局部硬约束'));continue;}
  selected.push(valid[at]);if(index!==null){index=index*valid.length+at;if(!Number.isSafeInteger(index))index=null;}
 }
 if(!validation.ok||issues.length)return {ok:false,status:'INVALID_PATH_CHOICE',validation,issues:[...validation.issues,...issues],path:null,semanticScore:null,margin:null,machineRecommended:false};
 const path=buildPath(validation,selected,env,index);return {ok:path.ok,status:path.ok?'STRUCTURALLY_VALID_REVIEW_REQUIRED':'PATH_HARD_CONSTRAINT_FAILED',validation,issues:path.issues,path,semanticScore:null,margin:null,machineRecommended:false};
}
function traceSource(path,start,end){if(!path?.trace||!Number.isInteger(start)||!Number.isInteger(end)||start<0||end<=start||end>path.trace.sourceText.length)throw new TypeError('回查跨度无效');const range={start,end},match=x=>(x.sourceSpans||[]).some(s=>intersects(s,range));return {sourceText:path.trace.sourceText.slice(start,end),nodes:path.trace.nodes.filter(match).map(clone),edges:path.trace.edges.filter(match).map(clone),events:path.trace.events.filter(match).map(clone),omissions:path.trace.omissions.filter(match).map(clone)};}
return Object.freeze({VERSION,TOPOLOGY_VERSION,POOL_RULE,ORDER,SCORING,SEMANTIC_SELECTOR_CONTRACT,createPool,pairAt,pairIndex,poolPage,poolIterator,sourceSenseAt,prepareLexical,alignLexical,inspectChainReference,candidateFromProject,validateLattice,enumeratePaths,validatePathChoice,traceSource});
});
