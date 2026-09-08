(function(root){
'use strict';
const finite=Number.isFinite,num=x=>finite(x)?Number(x.toFixed(4)).toString():'—';
function validRange(value){return Array.isArray(value)&&value.length===2&&value.every(finite)&&value[0]<=value[1];}
function numberRange(value,range){return validRange(range)?range:finite(value)?[value,value]:null;}
function rangeText(value,range){const r=numberRange(value,range);return !r?'—':r[0]===r[1]?num(r[0]):num(r[0])+'–'+num(r[1]);}
function intervalRange(item,key){return numberRange(item?.[key],item?.[key+'Range']);}
function metricRange(metric){return numberRange(metric?.value,metric?.range);}
function intervalEndpoints(item,key){const low=item?.boundValues?.lower?.[key],high=item?.boundValues?.upper?.[key];return finite(low)&&finite(high)?[low,high]:key==='rate'||key==='potentialRate'?metricRange(item?.[key]):intervalRange(item,key);}
function budgetLabel(result){return '预算 '+rangeText(result?.balance,result?.balanceRange)+'／低点 '+rangeText(result?.minimumBudget,result?.minimumBudgetRange)+(result?.bounded?' · 按全历史最坏下界校验':'');}
const issues={FINISH_OR_REMOVE_DRAFT_FIRST:'请先把尾部草稿成句，或改为续写单元',PENDING_DRAFT_REQUIRES_REVIEW:'请先确定或取消灰字',BUDGET_UNKNOWN:'当前预算条件不足，请检查监控设置',BUDGET_FLOOR_EXCEEDED:'当前预算已超出许可，请调整作品或耗散性',NO_QUALIFIED_CANDIDATES:'未找到满足当前条件的建议',EMPTY_ALLOWED_SPHERE_POOL:'当前库没有可用球内字',TIME_UNASSIGNED:'部分单元尚未指定时长',SECONDS_BUDGET_PROFILE_REQUIRED:'秒制预算尚缺每秒耗费配置',UNRESOLVED_COMPOSITION:'修饰关系尚缺计算条件',TERMINAL_POST_STATE_UNASSIGNED:'终止字之后的轨态未指定，续写预算暂不可算',TIMED_ENDPOINT_UNASSIGNED:'时长结束后的轨态未指定，续写预算暂不可算',FORMAL_CONFLICT:'句内有冲突的部位分配，请先整理',UNRESOLVED_CONTROL:'控制字的数值作用尚未指定',EXPLICIT_RESTART_REQUIRED:'作品已退出，需先明确开始新段',NO_AVAILABLE_BODY_ASSIGNMENT:'本句没有符合当前档位的空余部位',INITIAL_STATE_UNASSIGNED:'当前情景尚未指定初始轨态',OBJECT_RELATION_UNRESOLVED:'对象关系尚缺身体实现条件'};
function labelError(value){return issues[value]||'部分数值尚缺计算条件';}
issues.CLAUSE_TIME_UNASSIGNED='句长已指定，但部分单元时长尚未指定';
Object.assign(issues,{INVALID_SHARED_AMPLITUDE_INTERVAL:'振幅区间尚未有效指定',UNSUPPORTED_BOUND_INITIAL_STATE:'当前初始轨态不支持这项区间试算',UNSUPPORTED_BOUND_COMPOSITION:'当前修饰模型不支持这项区间试算'});
Object.assign(issues,{INVALID_RECOVERY_EVENT:'恢复事件资料不完整，请检查金额、位置与理由',INVALID_RECOVERY_SENTENCE:'恢复事件所指句已不存在，请编辑或删除记录',INVALID_RECOVERY_BOUNDARY:'恢复时点缺少有效句长，或超过句长',INVALID_RECOVERY_EXIT_BOUNDARY:'退出句不能领取恢复预算',RESTART_INITIAL_STATE_UNASSIGNED:'新段初态未明确，所需数值保持未知'});
function scopeChoices(ctx){return Object.keys(ctx.profiles.selectors);}
const bodyConstraintViews=new WeakMap();
function bodyConstraints(ctx,project=ctx.state.project,profile){
 const g=ctx.state.settings.generation,raw=g.bodyConstraints,all=scopeChoices(ctx),canonical=r=>ctx.profiles.canonicalRegion?.(r)||(all.includes(r)?r:null),fail=(code,message)=>({ok:false,code,message,enabled:raw?.enabled===true,selected:[],available:[],excludedByTier:[]});
 if(raw!=null&&(!raw||typeof raw!=='object'||Array.isArray(raw)||typeof raw.enabled!=='boolean'||!Array.isArray(raw.selectors)))return fail('INVALID_BODY_CONSTRAINTS','部位约束格式无效，请恢复不限后重新选择');
 const enabled=raw?.enabled===true,selected=[];
 if(enabled){for(const r of raw.selectors){const name=typeof r==='string'?canonical(r):null;if(!name)return fail('INVALID_BODY_CONSTRAINTS','部位约束包含未登记部位，请恢复不限后重新选择');if(!selected.includes(name))selected.push(name);}if(!selected.length)return fail('EMPTY_BODY_CONSTRAINTS','请至少勾选一个部位，或关闭“限定可用部位”');}
 const chosen=enabled?all.filter(r=>selected.includes(r)):all,tier0=g.ornateness===0,excludedByTier=tier0?chosen.filter(r=>Array.from(r).length!==1):[],eligible=chosen.filter(r=>!tier0||Array.from(r).length===1);
 if(!eligible.length)return {...fail('BODY_CONSTRAINTS_TIER_CONFLICT','0%只允许单字部位；请改选头、手等，或将辞藻性调到33%以上'),enabled,selected,excludedByTier};
 let available=eligible;
 if(g.granularity==='CLAUSE'&&project?.score?.draft?.units?.length){const expand=r=>ctx.profiles.expandRegion(r),occupied=new Set(project.score.draft.units.flatMap(c=>expand(c.r)||[]));available=eligible.filter(r=>(expand(r)||[]).every(a=>!occupied.has(a)));}
 if(!available.length)return {...fail('BODY_CONSTRAINTS_OCCUPIED','所选部位已被尾部草稿占用；请先成句，或改选未占用部位'),enabled,selected,excludedByTier};
 return {ok:true,enabled,selected,available,excludedByTier,message:enabled?'本次可用 '+available.length+' 个部位'+(excludedByTier.length?'；0%下有 '+excludedByTier.length+' 个多字部位暂不可用':''):'不限部位，仍遵循辞藻性和句内部位规则'};
}
function saveBodyConstraints(ctx,input){
 if(!input||typeof input.enabled!=='boolean'||!Array.isArray(input.selectors))throw Error('部位约束格式无效');
 const all=scopeChoices(ctx),selected=[];for(const value of input.selectors){const name=ctx.profiles.canonicalRegion?.(value)||(all.includes(value)?value:null);if(!name)throw Error('部位未登记，未保存约束');if(!selected.includes(name))selected.push(name);}
 const next={enabled:input.enabled,selectors:all.filter(r=>selected.includes(r))};
 if(typeof ctx.commitSettings!=='function')throw Error('设置事务尚未就绪');
 const state=bodyConstraintViews.get(ctx);if(state)state.open=true;
 return ctx.commitSettings(settings=>{settings.generation=settings.generation||{};settings.generation.bodyConstraints=next;},next.enabled?'已更新续写部位约束':'续写部位恢复不限');
}
function refreshBodyConstraintNote(ctx){
 const result=bodyConstraints(ctx),note=document.getElementById('v2-body-constraints-note'),summary=document.getElementById('v2-body-constraints-summary');
 if(note){note.textContent=result.message;note.classList.toggle('v2-error',!result.ok);}if(summary)summary.textContent='部位约束'+(result.enabled?' · '+result.selected.length+' 项':' · 不限');
 const generate=document.getElementById('v2-generate');if(generate)generate.disabled=!!ctx.state.job||!result.ok;
 return result;
}
function renderBodyConstraints(box,ctx){
 const projectId=ctx.state.project?.project_id;let state=bodyConstraintViews.get(ctx);if(!state||state.projectId!==projectId){state={projectId,open:false};bodyConstraintViews.set(ctx,state);}
 const details=document.createElement('details');details.id='v2-body-constraints';details.className='v2-settings';details.open=state.open;details.ontoggle=()=>{state.open=details.open;};
 details.innerHTML='<summary id="v2-body-constraints-summary">部位约束</summary><div class="v2-row"><label><input id="v2-body-constrained" type="checkbox">限定可用部位</label><button type="button" id="v2-body-select-all">全选</button><button type="button" id="v2-body-clear">清空</button><button type="button" id="v2-body-unlimited">恢复不限</button></div><div id="v2-body-selector-list" class="v2-row"></div><div id="v2-body-constraints-note" class="v2-status" role="status"></div>';
 box.querySelector('#v2-generate').parentElement.before(details);const list=details.querySelector('#v2-body-selector-list'),raw=ctx.state.settings.generation.bodyConstraints,current=bodyConstraints(ctx),enabled=details.querySelector('#v2-body-constrained');enabled.checked=raw?.enabled===true;
 const picked=new Set(Array.isArray(raw?.selectors)?raw.selectors.map(r=>ctx.profiles.canonicalRegion?.(r)||r):[]),inputs=[];list.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));max-height:230px;overflow:auto;gap:6px';
 function apply(next,restore){try{if(saveBodyConstraints(ctx,next)===false)restore?.();}catch(e){restore?.();ctx.notify(e.message,true);}}
 for(const r of scopeChoices(ctx)){const label=document.createElement('label'),input=document.createElement('input');input.type='checkbox';input.value=r;input.checked=picked.has(r);input.disabled=!enabled.checked;input.setAttribute('aria-label','允许续写部位 '+r);label.append(input,document.createTextNode((ctx.profiles.bilateral||[]).includes(r)?r+'（双侧）':r));list.appendChild(label);inputs.push(input);input.onchange=()=>apply({enabled:true,selectors:inputs.filter(i=>i.checked).map(i=>i.value)},()=>{input.checked=!input.checked;});}
 enabled.onchange=()=>apply({enabled:enabled.checked,selectors:inputs.filter(i=>i.checked).map(i=>i.value)},()=>{enabled.checked=!enabled.checked;});
 details.querySelector('#v2-body-select-all').onclick=()=>apply({enabled:true,selectors:scopeChoices(ctx)});
 details.querySelector('#v2-body-clear').onclick=()=>apply({enabled:true,selectors:[]});
 details.querySelector('#v2-body-unlimited').onclick=()=>apply({enabled:false,selectors:[]});
 refreshBodyConstraintNote(ctx);return details;
}
function candidateFailure(result,analysis){
 if(!['NO_QUALIFIED_CANDIDATES','BUDGET_UNKNOWN'].includes(result.reason))return labelError(result.reason);
 const states=Object.values(analysis?.lastState||{}),stateReason=['TERMINAL_POST_STATE_UNASSIGNED','TIMED_ENDPOINT_UNASSIGNED','EXPLICIT_RESTART_REQUIRED','FORMAL_CONFLICT','UNRESOLVED_CONTROL','UNRESOLVED_COMPOSITION','INITIAL_STATE_UNASSIGNED','OBJECT_RELATION_UNRESOLVED'].find(reason=>states.some(s=>s.reason===reason));
 if(stateReason)return labelError(stateReason);const issue=(analysis?.issues||[]).find(i=>issues[i.code||i]);if(issue)return labelError(issue.code||issue);
 const discarded=(result.discarded||[]).map(d=>d.reason||'');if(discarded.length&&discarded.every(r=>r.includes('BUDGET')))return '候选未通过当前预算或下一步预算检查';return labelError(result.reason);
}
function mountSuggestions(random,ctx){
 if(!random)return;const V=ctx.state,g=V.settings.generation,box=document.createElement('section');box.id='v2-suggestions';box.className='v2-inline';
 box.innerHTML='<h4>智能续写✏️</h4><div class="v2-row"><label><input id="v2-dual" type="checkbox">双核模式（数学＋LLM）</label><span id="v2-engine" class="v2-chip"></span><select id="v2-granularity" aria-label="续写范围"><option value="SENTENCE">下一句</option><option value="CLAUSE">补入单元</option></select></div><div class="v2-row">'+[['dissipation','耗散性',100],['surprise','意外性',100],['ornateness','辞藻性',3]].map(([key,title,max])=>'<label>'+title+'<input id="v2-'+key+'" type="range" min="0" max="'+max+'" step="1"><output id="v2-'+key+'-value"></output></label>').join('')+'<label><input id="v2-avoid-risk" type="checkbox">避免风险字</label></div><div class="v2-row"><button id="v2-generate" class="act">生成建议</button><button id="v2-cancel" hidden>取消</button><span id="v2-status" class="v2-status" role="status"></span></div><div id="v2-candidates" class="v2-candidates"></div><div id="v2-api-container"></div>';
 random.before(box);const q=id=>box.querySelector('#'+id);
 q('v2-dual').checked=g.mode==='DUAL_LLM_MATH';q('v2-granularity').value=g.granularity;q('v2-avoid-risk').checked=g.avoidRisk;
  for(const [key,max]of [['dissipation',100],['surprise',100],['ornateness',3]]){const input=q('v2-'+key),out=q('v2-'+key+'-value');input.value=Math.round(g[key]*max);out.textContent=Math.round(g[key]*100)+'%';input.setAttribute('aria-valuetext',out.textContent);input.oninput=()=>{g[key]=Number(input.value)/max;out.textContent=Math.round(g[key]*100)+'%';input.setAttribute('aria-valuetext',out.textContent);ctx.invalidate();ctx.save();refreshBodyConstraintNote(ctx);};}
 q('v2-granularity').onchange=e=>{g.granularity=e.target.value;ctx.invalidate();ctx.save();refreshBodyConstraintNote(ctx);};
 q('v2-avoid-risk').onchange=e=>{g.avoidRisk=e.target.checked;ctx.invalidate();ctx.save();};
 q('v2-dual').onchange=e=>{g.mode=e.target.checked?'DUAL_LLM_MATH':'MATH_ONLY';ctx.invalidate();ctx.save();update(ctx);};
 renderBodyConstraints(box,ctx);ctx.renderAPISettings(q('v2-api-container'));const sending=document.createElement('details');sending.className='v2-settings';sending.id='v2-request-summary';sending.innerHTML='<summary>查看本次发送内容</summary><div id="v2-request-note" class="v2-status"></div><pre id="v2-request-body" class="v2-request-summary"></pre>';q('v2-api-container').appendChild(sending);sending.ontoggle=()=>{if(sending.open)renderSendingSummary(ctx);};q('v2-generate').onclick=()=>generate(ctx);q('v2-cancel').onclick=()=>{ctx.invalidate();V.status='已取消';update(ctx);};update(ctx);
}
function requestOptions(ctx,project=ctx.state.project){const g=ctx.state.settings.generation,bodies=bodyConstraints(ctx,project);if(!bodies.ok)throw Error(bodies.message);const options=Object.assign(ctx.analysisOptions(),{allowedGlyphs:visibleGlyphs(),bodySelectors:bodies.available.slice(),granularity:g.granularity,parameters:{dissipation:g.dissipation,surprise:g.surprise,rhetoric_tier:Math.round(g.ornateness*3),ornateness:g.ornateness,avoidRisk:g.avoidRisk},seed:Date.now().toString(36),limit:4});if(g.motif?.enabled){const source=root.TriAxisMotif?.resolve(project,g.motif);if(!source?.ok)throw Error(source?.error?.message||'动机来源模块未就绪');options.motif=ctx.core.clone(g.motif);}return options;}
function buildSuggestionTask(ctx,project,options,baseline){
 const count=Math.max(1,Math.min(8,options.profile?.features?.recentUnits||3)),sentences=project.score.sentences.slice(-count),draft=project.score.draft;
 const recent=Object.assign({},project,{score:{sentences,draft}}),allowed=options.allowedGlyphs.filter(g=>ctx.lexicon.units[g]&&(!options.parameters.avoidRisk||!ctx.lexicon.units[g].risk)&&ctx.lexicon.domains.some(d=>d.n===ctx.lexicon.units[g].d&&d.layer==='SPHERE'));
 const motif=options.motif?.enabled?root.TriAxisMotif.task(project,options.motif,{lexicon:ctx.lexicon}):null,sourceSentences=options.motif?.enabled?root.TriAxisMotif.resolve(project,options.motif).sentences:[];
 const heads=new Set(sentences.concat(sourceSentences).flatMap(s=>s.units).map(c=>c.g)),pool=new Set(allowed),body_selectors=Array.isArray(options.bodySelectors)?options.bodySelectors.slice():Object.keys(ctx.profiles.selectors).filter(r=>options.parameters.ornateness>0||Array.from(r).length===1);
 const sources=(ctx.lexicon.chains||[]).filter(c=>c.kind==='PURE_CHAIN'&&c.u?.some(g=>heads.has(g))).slice(0,12).map(c=>({id:c.id,next_edges:c.u.slice(0,-1).flatMap((g,i)=>heads.has(g)&&pool.has(g)&&pool.has(c.u[i+1])?[{from:g,to:c.u[i+1]}]:[])})).filter(c=>c.next_edges.length);
 return {kind:options.granularity,parameters:options.parameters,...(motif?{motif}:{}),creative_intent:String(ctx.state?.settings?.generation?.intent||'').slice(0,1200),recent_score:ctx.core.renderText(recent,{includeDraft:true}),context_window:{completed_sentences:sentences.length,earlier_sentences_omitted:project.score.sentences.length-sentences.length,draft_included:true},monitor_summary:baseline?{profile:options.profile.profile_id,time_mode:options.timeMode,display_scope:options.scope,display_mean:baseline.mean?.value??null,whole_work_balance:baseline.balance??null,whole_work_minimum:baseline.minimumBudget??null,display_mean_range:baseline.mean?.range??null,whole_work_balance_range:baseline.balanceRange??null,whole_work_minimum_range:baseline.minimumBudgetRange??null,amplitude:options.profile.amplitude,...(baseline.bounded?{bounded:true,bound_model:baseline.boundModel,parameter:baseline.parameter,budget_permission:'WHOLE_HISTORY_WORST_LOWER_BOUND'}:{}),budget:options.budget,last_state:Object.fromEntries(Object.entries(baseline.lastState||{}).map(([id,s])=>[id,{head:s.head||null,status:s.status||null,reason:s.reason||null}]))}:null,allowed_glyphs:allowed.map(g=>({g,domain:ctx.lexicon.units[g].d,meaning:ctx.lexicon.units[g].fc||'',risk:!!ctx.lexicon.units[g].risk})),body_selectors,registered_sources:sources,format:{candidates:[{clauses:[{r:'身体部位',g:'主字',attrs:[],post:[]}],sourceIds:[],...(motif?{motifSourceIds:['所选原句ID']}: {})}]}};
}
function renderSendingSummary(ctx,allowRequest=true,syncedProject){
 const host=document.getElementById('v2-request-summary');if(!host?.open)return;const body=document.getElementById('v2-request-body'),note=document.getElementById('v2-request-note');
 try{const project=syncedProject===undefined?ctx.getProject():syncedProject;if(!project){body.textContent='当前修改尚未保存，请先修正。';return;}const options=requestOptions(ctx),enabled=ctx.state.settings.monitorEnabled,baseline=enabled?(allowRequest?ctx.computeMonitor():ctx.state.monitor):null,task=buildSuggestionTask(ctx,project,options,baseline),limit=1+TriAxisSuggestionService.repairLimit(ctx.state.settings.generation.maxRepairs);if(enabled&&!baseline)task.monitor_summary={status:ctx.state.monitorStatus==='ERROR'?'ERROR':'UPDATING',profile:options.profile.profile_id,time_mode:options.timeMode,display_scope:options.scope,amplitude:options.profile.amplitude,budget:options.budget};note.textContent='仅查看不发送。生成时最多 '+limit+' 次请求；包括近期 '+task.context_window.completed_sentences+' 句、尾部草稿、可用词典、监控摘要及续写意图。密钥不在此内容中。'+(enabled&&!baseline?' 数值尚待更新，此处仅列计算条件。':'');body.textContent=JSON.stringify(task,null,2);}catch(e){body.textContent=e.message;}
}
async function generate(ctx){
 const V=ctx.state;if(!V.settings.monitorEnabled){ctx.notify('请先启用下方监控，并选择计算情景',true);return;}
  if(!ctx.getProject())return;let options;try{options=requestOptions(ctx);}catch(e){V.status=e.message;ctx.notify(e.message,true);refreshBodyConstraintNote(ctx);return;}ctx.invalidate();const fingerprint=ctx.currentFingerprint(),controller=new AbortController();V.job=controller;const project=ctx.clone(V.project),mode=V.settings.generation.mode;V.status=mode==='MATH_ONLY'?'正在计算…':'正在请求模型…';update(ctx);
 try{
  await new Promise(resolve=>setTimeout(resolve,20));if(controller.signal.aborted)return;let result;
  if(mode==='MATH_ONLY')result=await ctx.runCompute('suggest',project,options,{signal:controller.signal});
  else{
   const baseline=await ctx.runCompute('analyze',project,options,{signal:controller.signal}),permission=TriAxisAnalysis.checkBudget(baseline,options.parameters.dissipation);
   if(!permission.allowed){V.status=candidateFailure({reason:permission.reason},baseline);return;}
   if(project.score.draft.pending){V.status=labelError('PENDING_DRAFT_REQUIRES_REVIEW');return;}
   if(options.granularity==='SENTENCE'&&project.score.draft.units.length){V.status=labelError('FINISH_OR_REMOVE_DRAFT_FIRST');return;}
   const task=buildSuggestionTask(ctx,project,options,baseline);
   result=await TriAxisSuggestionService.generate({api:ctx.api,config:ctx.apiConfig(),task,mode,userInitiated:true,maxRepairs:V.settings.generation.maxRepairs,signal:controller.signal,isCurrent:()=>fingerprint===ctx.currentFingerprint(),evaluate:proposals=>ctx.runCompute('evaluate',project,options,{signal:controller.signal,proposals}),onProgress:progress=>{V.status=progress.repair?'正在修订结构（'+progress.requestCount+'/'+progress.requestLimit+'）…':'正在请求模型（1/'+progress.requestLimit+'）…';update(ctx);}});
  }
  if(controller.signal.aborted||fingerprint!==ctx.currentFingerprint())return;
  V.candidates=(result.candidates||[]).map(c=>Object.assign(c,{uiFingerprint:fingerprint,engineMode:mode}));if(V.candidates.length)V.status='请选择建议，采纳后才写入舞谱';else{const baseline=await ctx.runCompute('analyze',project,options,{signal:controller.signal});if(controller.signal.aborted||fingerprint!==ctx.currentFingerprint())return;V.status=candidateFailure(result,baseline);}
 }catch(e){if(!controller.signal.aborted)V.status=e.message||'生成失败';}
 finally{if(V.job===controller)V.job=null;update(ctx);}
}
function renderCandidates(ctx){
 const V=ctx.state,el=document.getElementById('v2-candidates');if(!el)return;const signature=V.candidates.map(x=>x.id).join('|')+':'+(V.preview?.id||'');if(el.dataset.signature===signature)return;el.dataset.signature=signature;el.innerHTML='';
 for(const c of V.candidates){const card=document.createElement('article');card.className='v2-candidate'+(V.preview?.id===c.id?' preview':'');const text=document.createElement('div');text.className='v2-text';text.textContent=c.text;card.appendChild(text);const meta=document.createElement('div');meta.className='v2-metrics';meta.textContent=(c.engineMode==='MATH_ONLY'?'单核·数学':'双核·数学＋LLM')+' · '+(c.operation==='APPEND_CONCURRENT_CLAUSE'?'共时补入':'下一句')+' · '+budgetLabel(c.preview);card.appendChild(meta);const reason=document.createElement('div');reason.className='v2-status';reason.textContent=(c.reasons||[]).slice(0,2).join(' · ')||c.confidenceLabel||'已通过当前数学条件';card.appendChild(reason);
  const preview=document.createElement('button');preview.textContent='试览';preview.onclick=()=>{V.preview=V.preview?.id===c.id?null:c;update(ctx);draw(ctx);};const accept=document.createElement('button');accept.textContent='采纳';accept.onclick=()=>{
   if(c.uiFingerprint!==ctx.currentFingerprint()){ctx.invalidate();ctx.notify('作品或设置已变化，请重新生成',true);update(ctx);return;}
   const units=ctx.clone(c.units||c.clauses||[]);if(!units.length)return;const bodies=bodyConstraints(ctx);if(!bodies.ok||units.some(u=>!bodies.available.includes(u.r))){ctx.invalidate();ctx.notify(bodies.ok?'建议部位不符合当前约束，请重新生成':bodies.message,true);update(ctx);return;}for(const u of units)delete u.id;
    ctx.commitLegacy(()=>{if(c.operation==='APPEND_CONCURRENT_CLAUSE'){if(S.scorePend)throw Error('请先确定或取消灰字');S.scoreCur.push(...units);}else{if(S.scoreCur.length||S.scorePend)throw Error('请先整理尾部草稿');if(c.sentenceMetadata){const sid='s_'+crypto.randomUUID();Object.defineProperty(units,'_triAxisSentenceId',{value:sid,writable:true,configurable:true});S.scoreSentenceTiming=S.scoreSentenceTiming||{};S.scoreSentenceTiming[sid]=ctx.clone(c.sentenceMetadata);}S.scoreUnits.push(units);S.scoreCursor=S.scoreUnits.length;}S.scoreSel=null;S.scoreAnchor=null;},'已采纳建议');
  };card.append(preview,accept);el.appendChild(card);
 }
}
function mountMonitor(parent,ctx){
 const V=ctx.state,box=document.createElement('section');box.id='v2-monitor';box.className='v2-inline';
  box.innerHTML='<h4>数值监控</h4><div class="v2-row"><label><input id="v2-monitor-enabled" type="checkbox">启用监控</label><select id="v2-time-mode" aria-label="监控时间模式"><option value="SIMULATED_UNIT_STEP">按句序模拟</option><option value="PROJECT_ASSIGNED">按指定秒数</option></select><label>分轨<select id="v2-scope" aria-label="曲线身体范围">'+scopeChoices(ctx).map(r=>'<option>'+ctx.escape(r)+'</option>').join('')+'</select></label><select id="v2-metric" aria-label="监控量"><option value="energy">序位能量</option><option value="potential">有向动力势</option></select><label><input id="v2-mean" type="checkbox">均值</label><label><input id="v2-rate" type="checkbox">变化率</label></div><div class="v2-chart-values" id="v2-values"></div><div class="v2-chart-wrap"><canvas id="v2-chart" aria-label="舞谱能量或有向动力势、均值、变化率和预算折线图" role="img"></canvas></div><div id="v2-chart-note" class="v2-chart-note"></div><details class="v2-settings"><summary>计算设置</summary><div class="v2-status">初始不活动 · 基础振幅1 · 21通道等权 · 质地修饰不另计能量</div><div id="v2-budget-settings" class="v2-row"></div></details>';
  parent.appendChild(box);const q=id=>box.querySelector('#'+id);q('v2-monitor-enabled').checked=V.settings.monitorEnabled;q('v2-time-mode').value=V.settings.timeMode;q('v2-scope').value=V.settings.scope;q('v2-mean').checked=V.settings.showMean;q('v2-rate').checked=V.settings.showRate;
  const statsLabel=document.createElement('label'),statsInput=document.createElement('input');statsInput.type='checkbox';statsInput.id='v2-selection-stats';statsInput.checked=!!V.settings.selectionStats;statsLabel.append(statsInput,document.createTextNode('选区统计'));q('v2-rate').parentElement.after(statsLabel);
  q('v2-metric').value=V.settings.metric==='potential'?'potential':'energy';
  for(const [id,key]of [['v2-monitor-enabled','monitorEnabled'],['v2-time-mode','timeMode'],['v2-scope','scope'],['v2-metric','metric'],['v2-mean','showMean'],['v2-rate','showRate'],['v2-selection-stats','selectionStats']])q(id).onchange=e=>{V.settings[key]=e.target.type==='checkbox'?e.target.checked:e.target.value;ctx.invalidate();ctx.save();if(key==='timeMode')renderBudgetSettings(box,ctx);update(ctx);};
 renderBudgetSettings(box,ctx);q('v2-chart').onclick=e=>{const r=e.target.getBoundingClientRect(),target=nearestChartSentence(e.target._v2Targets||[],e.clientX-r.left,e.clientY-r.top);if(target)ctx.selectSentence(target);};update(ctx);
}
function renderBudgetSettings(box,ctx){
 const wrap=box.querySelector('#v2-budget-settings'),V=ctx.state,seconds=V.settings.timeMode==='PROJECT_ASSIGNED',budget=seconds?(V.settings.secondsBudget=V.settings.secondsBudget||ctx.profiles.getProfile('PROJECT_SECONDS_EQUAL21_TEXTURE_V1').budget):V.settings.budget;
 const draft=seconds?(V.settings.secondsBudgetDraft=Object.assign({},budget,V.settings.secondsBudgetDraft||{})):budget;wrap.innerHTML='';
 for(const [key,label]of [['initial','初始预算'],['capacity','容量'],['maxOverdraft','可透支量'],['kappa',seconds?'每秒耗费系数':'每步耗费系数'],['lambdaV','变化成本']]){
  const item=document.createElement('label');item.textContent=label;const input=document.createElement('input');input.type='number';input.step='0.01';input.min=key==='initial'?'-10000':'0';input.value=draft[key]??'';input.placeholder='待指定';
  input.onchange=()=>{const value=input.value===''?null:Number(input.value),nullable=seconds&&['kappa','lambdaV'].includes(key);if(value===null&&!nullable||value!==null&&(!finite(value)||key!=='initial'&&value<0)){input.value=draft[key]??'';ctx.notify('请输入有效数值；费用和容量不能小于零',true);return;}
   const next=Object.assign({},draft,{[key]:value});if(next.initial>next.capacity||next.initial< -next.maxOverdraft){input.value=draft[key]??'';ctx.notify('初始预算须在容量与可透支量之内',true);return;}
   Object.assign(draft,next);
   if(seconds){Object.assign(budget,next);if(finite(next.kappa)&&finite(next.lambdaV)){budget.model='WORK_SECONDS_COST_V1';budget.parametersStatus='ASSIGNED_SIMULATION';budget.coefficientSource='USER_ASSIGNED_V2_MONITOR';}else{budget.model='SECONDS_COST_UNASSIGNED_V1';budget.parametersStatus='UNASSIGNED';budget.coefficientSource=null;budget.kappa=null;budget.lambdaV=null;}budget.timeUnit='s';}
   ctx.invalidate();ctx.save();update(ctx);
  };item.appendChild(input);wrap.appendChild(item);
 }
 renderPlanningSettings(box,ctx);
}
const planningStates=new WeakMap();let planningId=0;
function hasExit(sentence){return (sentence?.units||[]).some(u=>u.g==='∅'||u.head==='∅'||u.op==='∅');}
function planningContext(ctx){
 const project=ctx.getProject();if(!project)throw Error('当前修改尚未保存，请先修正');
 const seconds=ctx.state.settings.timeMode==='PROJECT_ASSIGNED',key=seconds?'secondsBudget':'budget';
 const budget=ctx.state.settings[key]||ctx.profiles.getProfile(seconds?'PROJECT_SECONDS_EQUAL21_TEXTURE_V1':undefined).budget;
 return {project,seconds,key,budget,events:budget.recoveryEvents||[]};
}
function planningStamp(ctx){const p=planningContext(ctx);return JSON.stringify({id:p.project.project_id,key:p.key,events:p.events});}
function sentenceLength(sentence,seconds){
 if(!seconds)return 1;
 const convert=(v,unit)=>finite(v)?v/(unit==='ms'?1000:1):null;
 const explicit=convert(sentence.duration,sentence.time_unit);if(explicit!==null)return explicit>0?explicit:null;
 const ends=(sentence.units||[]).map(u=>{const d=convert(u.duration,u.time_unit),offset=u.start_offset==null?0:convert(u.start_offset,u.time_unit);return d!==null&&d>0&&offset!==null&&offset>=0?offset+d:null;});
 return ends.length&&ends.every(finite)?Math.max(...ends):null;
}
function recoveryRecord(ctx,input){
 const p=planningContext(ctx),sentence=p.project.score.sentences.find(s=>s.id===input.sentenceId);
 if(!sentence)throw Error('请选择仍存在的句子');if(hasExit(sentence))throw Error('退出句不能领取恢复预算');
 if(!finite(input.amount)||input.amount<0)throw Error('恢复金额须为零或正数');
 const source=String(input.source||'').trim();if(!source)throw Error('请填写恢复理由');if(source.length>500)throw Error('恢复理由请控制在500字内');
 if(input.at!=null&&(!finite(input.at)||input.at<0))throw Error('句内位置须为零或正数');
 const duration=sentenceLength(sentence,p.seconds);if(input.at!=null&&duration!==null&&input.at>duration+1e-10)throw Error('恢复位置不能超过句长');
 const record={id:input.id||('recovery-'+(root.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+(++planningId))),sentenceId:sentence.id,amount:input.amount,source};
 if(input.at!=null)record.at=input.at;
 return record;
}
function saveRecovery(ctx,input,stamp){
 if(stamp&&stamp!==planningStamp(ctx))throw Error('作品或恢复记录已变化，请重新编辑');
 const p=planningContext(ctx),record=recoveryRecord(ctx,input),index=p.events.findIndex(e=>e.id===record.id);
 if(input.id&&index<0)throw Error('恢复记录已经不存在');if(!input.id&&index>=0)throw Error('恢复记录标识重复，请重试');
 if(typeof ctx.commitSettings!=='function')throw Error('设置事务尚未就绪');
 return ctx.commitSettings(settings=>{const current=planningContext(ctx);if(current.project.project_id!==p.project.project_id||current.key!==p.key||JSON.stringify(current.events)!==JSON.stringify(p.events))throw Error('作品或恢复记录已变化，请重试');const next=JSON.parse(JSON.stringify(p.events));if(index<0)next.push(record);else next[index]=record;settings[p.key]=Object.assign({},p.budget,{recoveryEvents:next});if(p.seconds&&settings.secondsBudgetDraft)settings.secondsBudgetDraft=Object.assign({},settings.secondsBudgetDraft,{recoveryEvents:next});},input.id?'已修改恢复事件':'已添加恢复事件');
}
function deleteRecovery(ctx,id,stamp){
 if(stamp&&stamp!==planningStamp(ctx))throw Error('作品或恢复记录已变化，请重新查看');const p=planningContext(ctx);if(!p.events.some(e=>e.id===id))throw Error('恢复记录已经不存在');
 if(typeof ctx.commitSettings!=='function')throw Error('设置事务尚未就绪');
 return ctx.commitSettings(settings=>{const next=p.events.filter(e=>e.id!==id);settings[p.key]=Object.assign({},p.budget,{recoveryEvents:next});if(p.seconds&&settings.secondsBudgetDraft)settings.secondsBudgetDraft=Object.assign({},settings.secondsBudgetDraft,{recoveryEvents:next});},'已删除恢复事件');
}
function restartChoices(project){
 const choices=[];let pendingExit=null;
 for(const [index,sentence]of project.score.sentences.entries()){
  if(hasExit(sentence)){pendingExit=sentence.id;continue;}
  if(pendingExit||sentence.restart===true)choices.push({sentence,index,exitId:pendingExit,eligible:!!pendingExit});
  pendingExit=null;
 }
 return {choices,pendingExit};
}
function saveRestart(ctx,input,expectedProjectId){
 const project=ctx.getProject();if(!project||project.project_id!==expectedProjectId)throw Error('工程已改变，请重新选择');
 const choice=restartChoices(project).choices.find(c=>c.sentence.id===input.sentenceId);if(!choice?.eligible)throw Error('请选择退出后的第一条已写句');
 if(!['UNKNOWN','INACTIVE'].includes(input.initialMode))throw Error('请选择新段初态');
 const source=String(input.source||'').trim();if(!source||source.length>500)throw Error('请填写500字以内的新段理由');
 const initialStates=Object.fromEntries(ctx.profiles.getProfile().atoms.map(atom=>[atom.id,input.initialMode==='INACTIVE'?{kind:'INACTIVE',energy:0,potential:0,head:null,arc:null,status:'CONDITIONAL',reason:'NAMED_INACTIVE_INITIAL_STATE',source}:{kind:'UNKNOWN',energy:null,potential:null,head:null,arc:null,status:'UNKNOWN',reason:'RESTART_INITIAL_STATE_UNASSIGNED',source}]));
 return ctx.commitLegacy(()=>{const current=ctx.getProject();if(!current||current.project_id!==expectedProjectId||!restartChoices(current).choices.some(c=>c.sentence.id===input.sentenceId&&c.eligible))throw Error('新段位置已变化，请重新选择');const map=ctx.legacy.scoreSentenceTiming||(ctx.legacy.scoreSentenceTiming={});map[input.sentenceId]=Object.assign({},map[input.sentenceId]||{},{restart:true,initialStates,restart_policy:{budget:'INHERIT',initial_state:input.initialMode,source}});},'已设新段 · 继承已有预算');
}
function clearRestart(ctx,sentenceId,expectedProjectId){
 const project=ctx.getProject();if(!project||project.project_id!==expectedProjectId||!project.score.sentences.some(s=>s.id===sentenceId&&s.restart))throw Error('新段记录已变化，请重新选择');
 return ctx.commitLegacy(()=>{const map=ctx.legacy.scoreSentenceTiming||(ctx.legacy.scoreSentenceTiming={}),meta=Object.assign({},map[sentenceId]);delete meta.restart;delete meta.initialStates;delete meta.restart_policy;map[sentenceId]=meta;},'已取消新段标记');
}
function renderPlanningSettings(box,ctx){
 const budgetWrap=box.querySelector('#v2-budget-settings');if(!budgetWrap)return;
 let host=box.querySelector('#v2-planning-settings');if(!host){host=document.createElement('div');host.id='v2-planning-settings';budgetWrap.after(host);}host.replaceChildren();
 let p;try{p=planningContext(ctx);}catch(e){host.textContent=e.message;return;}
 let local=planningStates.get(ctx);if(!local||local.projectId!==p.project.project_id){local={projectId:p.project.project_id,editId:null};planningStates.set(ctx,local);}if(local.key!==p.key){local.key=p.key;local.editId=null;}
 const outer=host.closest?.('details');if(outer){outer.open=!!local.open;outer.ontoggle=()=>{local.open=outer.open;};}
 const element=(tag,text,parent)=>{const el=document.createElement(tag);if(text!=null)el.textContent=text;if(parent)parent.appendChild(el);return el;};
 const control=(parent,label,tag='input')=>{const wrap=element('label',label,parent),input=element(tag,null,wrap);input.setAttribute('aria-label',label);return input;};
 const button=(parent,label,fn)=>{const b=element('button',label,parent);b.type='button';b.onclick=()=>{try{local.open=true;fn();}catch(e){ctx.notify(e.message,true);}};return b;};
 const selectOption=(select,value,label)=>{const option=element('option',label,select);option.value=value;};
 const textOf=s=>s.units.map(u=>(u.r||'')+(u.g||u.op||'')).join('，');
 element('h5','预算恢复',host);element('div',(p.seconds?'按指定秒数':'按句序模拟')+' · 仅登记恢复，不代表体力恢复',host).className='v2-status';
 const list=element('div',null,host),stamp=planningStamp(ctx);
 for(const event of p.events){const row=element('div',null,list);row.className='v2-row';const si=p.project.score.sentences.findIndex(s=>s.id===(event.sentenceId||event.boundaryId));element('span',(si<0?'句子已不存在':'第'+(si+1)+'句')+' · '+(event.at==null?'句末':event.at===0?'句首':num(event.at)+(p.seconds?'秒':'步'))+' · +'+num(event.amount)+' · '+event.source,row);button(row,'编辑',()=>{local.editId=event.id;renderPlanningSettings(box,ctx);});button(row,'删除',()=>{local.editId=null;deleteRecovery(ctx,event.id,stamp);});}
 if(!p.events.length)element('div','未登记恢复',list).className='v2-status';
 const selected=p.events.find(e=>e.id===local.editId),form=element('div',null,host);form.className='v2-row';const sentence=control(form,'恢复所在句','select');
 for(const [i,s]of p.project.score.sentences.entries())if(!hasExit(s))selectOption(sentence,s.id,'第'+(i+1)+'句 · '+textOf(s).slice(0,24));
 if(selected){const id=selected.sentenceId||selected.boundaryId;if(!p.project.score.sentences.some(s=>s.id===id&&!hasExit(s)))selectOption(sentence,id,'原句已失效，请重新选择');sentence.value=id;}
 const position=control(form,'恢复位置','select');for(const [v,t]of [['END','句末'],['START','句首'],['AT','句内']])selectOption(position,v,t);position.value=selected?.at==null?'END':selected.at===0?'START':'AT';
 const at=control(form,p.seconds?'句内秒数':'句内步位置');at.type='number';at.min='0';at.step='any';at.value=selected?.at??'';at.disabled=position.value!=='AT';position.onchange=()=>{at.disabled=position.value!=='AT';};
 const amount=control(form,'恢复金额');amount.type='number';amount.min='0';amount.step='any';amount.value=selected?.amount??'';
 const reason=control(form,'恢复理由');reason.type='text';reason.maxLength=500;reason.value=selected?.source||'';
 const add=button(form,selected?'保存恢复修改':'添加恢复',()=>{const input={id:selected?.id,sentenceId:sentence.value,amount:amount.value===''?null:Number(amount.value),source:reason.value};if(position.value==='START')input.at=0;else if(position.value==='AT')input.at=at.value===''?null:Number(at.value);if(position.value==='AT'&&input.at===null)throw Error('请填写句内位置');const oldEditId=local.editId;local.editId=null;try{if(!saveRecovery(ctx,input,stamp))local.editId=oldEditId;}catch(error){local.editId=oldEditId;throw error;}});add.disabled=!p.project.score.sentences.some(s=>!hasExit(s));
 if(selected)button(form,'取消修改',()=>{local.editId=null;renderPlanningSettings(box,ctx);});
 if(!p.project.score.sentences.some(s=>!hasExit(s)))element('div','先写一个非退出句，再登记恢复。',host).className='v2-status';
 else if(p.seconds&&p.project.score.sentences.some(s=>!hasExit(s)&&sentenceLength(s,true)===null))element('div','缺少句长时可保存约定；恢复时点与预算仍待核实。',host).className='v2-status';
 element('h5','退出后开始新段',host);element('div','继承已有预算；新段不会领取满额。',host).className='v2-status';const choice=restartChoices(p.project);
 for(const item of choice.choices.filter(c=>c.sentence.restart)){const row=element('div',null,host);row.className='v2-row';element('span','第'+(item.index+1)+'句 · 新段 · '+(item.sentence.restart_policy?.initial_state==='INACTIVE'?'不活动零态（作品条件）':'初态按登记值'),row);button(row,'取消新段',()=>clearRestart(ctx,item.sentence.id,p.project.project_id));}
 const rest=element('div',null,host);rest.className='v2-row';const start=control(rest,'新段第一句','select');for(const c of choice.choices.filter(c=>c.eligible))selectOption(start,c.sentence.id,'第'+(c.index+1)+'句 · '+textOf(c.sentence).slice(0,24));
 const initial=control(rest,'新段初态','select');selectOption(initial,'UNKNOWN','未知');selectOption(initial,'INACTIVE','不活动零态（作品条件）');initial.value='UNKNOWN';const source=control(rest,'新段理由');source.type='text';source.maxLength=500;
 start.onchange=()=>{const selected=choice.choices.find(c=>c.sentence.id===start.value)?.sentence;initial.value=selected?.restart_policy?.initial_state==='INACTIVE'?'INACTIVE':'UNKNOWN';source.value=selected?.restart_policy?.source||'';};start.onchange();
 const begin=button(rest,'设为新段',()=>saveRestart(ctx,{sentenceId:start.value,initialMode:initial.value,source:source.value},p.project.project_id));begin.disabled=!choice.choices.some(c=>c.eligible);
 if(choice.pendingExit)element('div','先写退出后的第一句，再在此设为新段。',host).className='v2-status';else if(!choice.choices.length)element('div','作品没有全局退出后的句子。',host).className='v2-status';
}
function computeDraftPreview(ctx){
 const V=ctx.state;
 // The worker returns formal and draft values together for one verified snapshot.
 return V.settings.monitorEnabled&&V.monitorStatus==='READY'?V.draftPreview||null:null;
}
function update(ctx){const V=ctx.state,g=V.settings.generation;const engine=document.getElementById('v2-engine');if(engine)engine.textContent=g.mode==='MATH_ONLY'?'单核·数学':'双核·数学＋LLM';const api=document.getElementById('v2-api-container');if(api)api.hidden=g.mode!=='DUAL_LLM_MATH';const gen=document.getElementById('v2-generate'),cancel=document.getElementById('v2-cancel');if(gen)gen.disabled=!!V.job;if(cancel)cancel.hidden=!V.job;const status=document.getElementById('v2-status');if(status)status.textContent=V.status;renderCandidates(ctx);let project;if(document.getElementById('v2-chart')){project=ctx.getProject();ctx.computeMonitor();draw(ctx,project);}refreshBodyConstraintNote(ctx);renderSendingSummary(ctx,true,project);}
function renderSnapshot(ctx){const project=ctx.getProject();draw(ctx,project);renderSendingSummary(ctx,false,project);}
function chartLayout(items,preview,width,height,metric){
 const w=Math.max(300,width),h=Math.max(180,height),L=42,R=w-43,T=25,B=h-76,b0=h-49,b1=h-19;
 const anchored=items.concat(preview||[]).filter(i=>finite(i.t0)&&finite(i.t1)),tMax=Math.max(0,...anchored.map(i=>i.t1))||1;
  const min=metric==='potential'?-1:0,max=1;
  return {w,h,L,R,T,B,b0,b1,tMax,min,max,x:time=>finite(time)?L+(R-L)*time/tMax:null,y:value=>finite(value)?B-(B-T)*(Math.max(min,Math.min(max,value))-min)/(max-min):null};
}
function nearestChartSentence(targets,x,y){
 if(!finite(x)||!targets.length)return null;const inBudget=finite(y)&&y>=targets[0].budgetTop,items=targets.filter(t=>finite(t.x)&&(inBudget?t.kind==='budget':t.kind!=='budget'));
 return items.sort((a,b)=>Math.abs(a.x-x)-Math.abs(b.x-x)||(finite(y)?Math.abs(a.y-y)-Math.abs(b.y-y):0))[0]?.sentenceId||null;
}
function transitionColor(previous,next,ctx){
 const changes=Object.keys(next.states||{}).filter(id=>{const a=previous.states?.[id],b=next.states[id];return b.head&&(a?.head!==b.head||a?.clauseId!==b.clauseId);});
 if(changes.some(id=>['掉','炸'].includes(next.states[id].head)||ctx.lexicon.units[next.states[id].head]?.risk))return '#eb737a';
 const changedHeads=changes.filter(id=>previous.states?.[id]?.head!==next.states[id].head);
 if(changedHeads.length&&changedHeads.every(id=>(ctx.lexicon.chains||[]).some(chain=>chain.kind==='PURE_CHAIN'&&chain.u?.some((g,n)=>g===previous.states[id]?.head&&chain.u[n+1]===next.states[id].head))))return '#8abc9d';
 return '#d5dde6';
}
function draw(ctx,syncedProject){
  const canvas=document.getElementById('v2-chart');if(!canvas)return;const project=syncedProject===undefined?ctx.getProject():syncedProject,V=ctx.state,rect=canvas.getBoundingClientRect(),result=V.monitor,items=result?.intervals||[],preview=V.preview?.preview||V.draftPreview,pitems=preview?.intervals||[],metric=V.settings.metric==='potential'?'potential':'energy',rateKey=metric==='potential'?'potentialRate':'rate',metricLabel=metric==='potential'?'有向动力势':'序位能量';
  const geometry=chartLayout(items,pitems,rect.width,rect.height,metric),{w,h,L,R,T,B,b0,b1,tMax,min,max,x,y}=geometry,dpr=window.devicePixelRatio||1;
 canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);canvas._v2Targets=[];const c=canvas.getContext('2d');c.scale(dpr,dpr);c.clearRect(0,0,w,h);c.font='10px system-ui';c.lineWidth=1;
 const line=(x0,y0,x1,y1)=>{if(![x0,y0,x1,y1].every(finite))return;c.beginPath();c.moveTo(x0,y0);c.lineTo(x1,y1);c.stroke();};
 // Connect the same parameter endpoint across samples, including sign crossings;
 // labels remain sorted numerical bounds and never use a representative midpoint.
 const band=(x0,r0,x1,r1,projectY,opacity=.13)=>{
  if(!finite(x0)||!finite(x1)||!r0||!r1)return;
  if(r0[0]!==r0[1]||r1[0]!==r1[1]){const alpha=c.globalAlpha??1;c.globalAlpha=alpha*opacity;c.fillStyle=c.strokeStyle;c.beginPath();c.moveTo(x0,projectY(r0[0]));c.lineTo(x1,projectY(r1[0]));c.lineTo(x1,projectY(r1[1]));c.lineTo(x0,projectY(r0[1]));c.lineTo(x0,projectY(r0[0]));c.fill();c.globalAlpha=alpha;}
  line(x0,projectY(r0[0]),x1,projectY(r1[0]));if(r0[0]!==r0[1]||r1[0]!==r1[1])line(x0,projectY(r0[1]),x1,projectY(r1[1]));
 };
  c.strokeStyle='#17222c';for(let j=0;j<=10;j++){const xx=L+(R-L)*j/10;line(xx,T,xx,b1);}for(let j=0;j<=4;j++){const yy=T+(B-T)*j/4;line(L,yy,R,yy);c.fillStyle='#8b949e';c.fillText((max-(max-min)*j/4).toFixed(2),3,yy+3);}if(metric==='potential'){c.strokeStyle='#46515d';line(L,y(0),R,y(0));}c.fillStyle='#a2acb6';c.fillText(metricLabel,3,11);c.fillText('预算',3,b0+12);
 const values=document.getElementById('v2-values'),note=document.getElementById('v2-chart-note');
 const updating=V.monitorStatus==='UPDATING',failure=V.syncError?'舞谱尚未同步，请先整理当前内容':V.monitorStatus==='ERROR'?'数值更新未完成：'+(V.monitorError||'请重试'):null;
 canvas.setAttribute?.('aria-busy',updating?'true':'false');
 if(updating||failure){c.fillStyle='#929da8';c.textAlign='center';c.fillText(updating?'正在更新数值':'数值暂不可用',w/2,(T+B)/2);c.textAlign='left';if(values)values.textContent='';if(note){note.textContent=updating?'正在更新数值':failure;if(!updating&&!V.syncError&&note.appendChild){const retry=document.createElement('button');retry.textContent='重试';retry.onclick=()=>{ctx.computeMonitor(true);renderSnapshot(ctx);};note.appendChild(retry);}}return;}
 if(!V.settings.monitorEnabled||!items.length&&!pitems.length){c.fillStyle='#929da8';c.textAlign='center';c.fillText(V.settings.monitorEnabled?'舞谱成句后显示曲线':'启用监控以查看作品的条件模拟',w/2,(T+B)/2);c.textAlign='left';if(values)values.textContent='';if(note)note.textContent='';return;}
  if(!project){if(values)values.textContent='';if(note)note.textContent='舞谱尚未同步，请先整理当前内容';return;}const statesById=new Map(project.score.sentences.map(s=>[s.id,s.units])),selected=new Set(),selection=ctx.legacy?.scoreSel;
 for(const ref of selection?.type==='multi'?selection.items||[]:selection?[selection]:[])if(Number.isInteger(ref.si)&&project.score.sentences[ref.si])selected.add(project.score.sentences[ref.si].id);
 c.fillStyle='rgba(178,195,210,0.08)';for(const i of items)if(selected.has(i.sentenceId)&&finite(i.t0)&&finite(i.t1))c.fillRect(x(i.t0),T,Math.max(2,x(i.t1)-x(i.t0)),b1-T);
 const target=(i,time,yy,kind)=>{if(finite(time)&&finite(yy))canvas._v2Targets.push({x:x(time),y:yy,sentenceId:i.sentenceId,kind,budgetTop:b0-5});};
 const warning=i=>Object.values(i.states||{}).some(s=>['掉','炸'].includes(s.head)||ctx.lexicon.units[s.head]?.risk)||(statesById.get(i.sentenceId)||[]).some(t=>['∅','停'].includes(t.g)||[t.g,...t.attrs||[],...t.post||[]].some(g=>ctx.lexicon.units[g]?.risk));
 let previous=null;
 for(const i of items){
  if(!finite(i.t0)||!finite(i.t1)){previous=null;continue;}
   const range=intervalRange(i,metric);if(!range){previous=null;c.fillStyle='#a4adb7';c.fillText(i.reason==='GLOBAL_EXIT'?'∅':'×',x(i.t0)-3,T-7);target(i,i.t0,T-10,'event');continue;}
   if(previous&&previous.segment===i.segment){c.strokeStyle=transitionColor(previous,i,ctx);band(x(previous.t0),intervalEndpoints(previous,metric),x(i.t0),intervalEndpoints(i,metric),y);}
   c.fillStyle=c.strokeStyle=warning(i)?'#eb737a':'#e6edf5';const ends=range[0]===range[1]?[range[0]]:range;line(x(i.t0),y(range[0]),x(i.t0),y(range[1]));
   for(const value of ends){c.beginPath();c.arc(x(i.t0),y(value),ends.length===1?3.5:2.5,0,Math.PI*2);c.fill();target(i,i.t0,y(value),'energy');}if(warning(i)){c.fillStyle='#eb737a';c.fillText('!',x(i.t0)+5,y(range[1])-5);}previous=i;
 }
  const mean=V.settings.selectionStats?TriAxisAnalysis.selectedMean(items.filter(i=>selected.has(i.sentenceId)),metric):metric==='potential'?result?.potentialMean:result?.mean,meanBounds=metricRange(mean);
  if(V.settings.showMean&&meanBounds){c.strokeStyle='#b7bfc7';c.setLineDash([6,5]);for(const win of mean.windows||[mean.window])if(finite(win?.start)&&finite(win?.end))band(x(win.start),meanBounds,x(win.end),meanBounds,y,.07);c.setLineDash([]);}
 if(V.settings.showRate){
   const eligible=items.filter(i=>finite(i.t0)&&metricRange(i[rateKey])),max=Math.max(.05,...eligible.flatMap(i=>metricRange(i[rateKey]).map(Math.abs))),yy=v=>(T+B)/2-v/max*(B-T)/2;
  c.fillStyle='#a8b0b8';c.fillText('变化率',R+3,11);c.fillText(num(max),R+4,T+4);c.fillText('0',R+4,(T+B)/2);c.fillText(num(-max),R+4,B);c.strokeStyle='#39434d';line(L,yy(0),R,yy(0));c.strokeStyle='#929ca6';c.setLineDash([2,3]);previous=null;
   for(const i of items){const range=metricRange(i[rateKey]);if(!finite(i.t0)||!finite(i.t1)||!range){previous=null;continue;}if(previous&&previous.segment===i.segment)band(x(previous.t0),intervalEndpoints(previous,rateKey),x(i.t0),intervalEndpoints(i,rateKey),yy,.09);c.strokeStyle=c.fillStyle='#929ca6';line(x(i.t0),yy(range[0]),x(i.t0),yy(range[1]));for(const value of range[0]===range[1]?[range[0]]:range)c.fillRect(x(i.t0)-1.3,yy(value)-1.3,2.6,2.6);previous=i;}c.setLineDash([]);
 }
  const all=items.concat(pitems),budget=result?.budget||preview?.budget||{},capacity=finite(budget.capacity)?budget.capacity:1,maxDebt=finite(budget.maxOverdraft)?budget.maxOverdraft:0;
 const budgetValues=all.flatMap(i=>['start','afterOpeningRecovery','low','end'].flatMap(key=>intervalRange(i.budget,key)||[])),bMin=Math.min(-maxDebt,0,...budgetValues),bMax=Math.max(capacity,...budgetValues,.01),by=v=>b1-(v-bMin)/(bMax-bMin)*(b1-b0);
 c.fillStyle='rgba(190,106,115,0.07)';c.fillRect(L,by(0),R-L,b1-by(0));c.strokeStyle='#59636d';line(L,by(0),R,by(0));c.fillStyle='#949ea8';c.fillText('0',3,by(0)+3);
 const permissionFloor=-Math.max(0,Math.min(1,V.settings.generation?.dissipation||0))*maxDebt;c.strokeStyle='#97636a';c.setLineDash([3,4]);line(L,by(permissionFloor),R,by(permissionFloor));c.setLineDash([]);
 function budgetLine(i,isPreview){
  const b=i.budget,start=intervalRange(b,'start'),low=intervalRange(b,'low'),end=intervalRange(b,'end'),opening=intervalRange(b,'afterOpeningRecovery')||(!finite(b?.openingRecovery)||b.openingRecovery===0?start:null);
  if(!finite(i.t0)||!finite(i.t1)||!start||!opening||!low||!end)return;
  c.strokeStyle=isPreview?'#9eaab6':low[0]<0?'#df7178':'#bdc7d1';
  // Explicit sentence-opening recovery occurs at t0, before this interval's cost.
  band(x(i.t0),start,x(i.t0),opening,by);band(x(i.t0),opening,x(i.t1),low,by);band(x(i.t1),low,x(i.t1),end,by);
  if(!isPreview){c.fillStyle=low[0]<0?'#df7178':'#bdc7d1';for(const value of low[0]===low[1]?[low[0]]:low)c.fillRect(x(i.t1)-2,by(value)-2,4,4);if(low[0]<0)c.fillText('!',x(i.t1)+3,by(low[0])-1);target(i,i.t1,by(low[0]),'budget');}
 }
 for(const i of items)budgetLine(i,false);
  if(preview){
   const baseIds=new Set(items.map(i=>i.sentenceId)),newPreview=pitems.filter(i=>!baseIds.has(i.sentenceId));previous=items.at(-1)||null;if(previous&&(!finite(previous.t0)||!intervalRange(previous,metric)))previous=null;c.strokeStyle='#aebbc7';c.setLineDash([4,3]);
   for(const i of newPreview){const range=intervalRange(i,metric);if(!finite(i.t0)||!finite(i.t1)){previous=null;continue;}if(!range){previous=null;c.fillStyle='#a4adb7';c.fillText(i.reason==='GLOBAL_EXIT'?'∅':'×',x(i.t0)-3,T-7);continue;}if(previous&&previous.segment===i.segment)band(x(previous.t0),intervalEndpoints(previous,metric),x(i.t0),intervalEndpoints(i,metric),y,.07);line(x(i.t0),y(range[0]),x(i.t0),y(range[1]));for(const value of range[0]===range[1]?[range[0]]:range){c.beginPath();c.arc(x(i.t0),y(value),4,0,Math.PI*2);c.stroke();}previous=i;}for(const i of newPreview)budgetLine(i,true);c.setLineDash([]);
 }
 c.fillStyle='#929da8';c.fillText('0',L,h-3);c.textAlign='right';c.fillText(num(tMax)+(V.settings.timeMode==='SIMULATED_UNIT_STEP'?' 步':' s'),R,h-3);c.textAlign='left';
  if(values){const partial=!meanBounds&&(validRange(mean?.knownPartialMeanRange)||!result?.bounded&&finite(mean?.knownPartialMean))?' <small>已知部分 '+rangeText(mean?.knownPartialMean,mean?.knownPartialMeanRange)+' · '+Math.round((mean.coverage||0)*100)+'%</small>':'',last=items.at(-1);values.innerHTML='<span>'+(V.settings.selectionStats?'选中句均值':'本段均值')+' <b>'+rangeText(mean?.value,mean?.range)+'</b>'+partial+'</span><span>末句能量 <b>'+rangeText(last?.energy,last?.energyRange)+'</b> · 净势 <b>'+rangeText(last?.potential,last?.potentialRange)+'</b></span><span>预算 <b>'+rangeText(result?.balance,result?.balanceRange)+'</b></span><span>最低预算 <b>'+rangeText(result?.minimumBudget,result?.minimumBudgetRange)+'</b></span>'+(result?.bounded&&V.settings.showRate?'<span>末句变化率 <b>'+rangeText(last?.[rateKey]?.value,last?.[rateKey]?.range)+'</b></span>':'')+'<span>范围 '+ctx.escape(V.settings.scope)+'</span>'+(preview?'<span>'+(V.preview?'候选':'草稿若成句')+'预算 <b>'+rangeText(preview.balance,preview.balanceRange)+'</b>／低点 '+rangeText(preview.minimumBudget,preview.minimumBudgetRange)+'</span>':'');}
  if(note){const problems=[...(result?.issues||[]),...(preview?.issues||[])],allIntervals=[...new Map(items.concat(pitems).map(i=>[i.id||i.sentenceId+':'+i.t0,i])).values()],unknown=allIntervals.some(i=>!intervalRange(i,metric)),unplaced=allIntervals.filter(i=>!finite(i.t0)||!finite(i.t1)).length,problem=problems.find(p=>p.code==='CLAUSE_TIME_UNASSIGNED')||problems[0];note.textContent=(preview?(V.preview?'试览未计入统计':'已确认草稿预览未计入统计')+' · ':'')+'条件模拟 · '+(V.settings.timeMode==='SIMULATED_UNIT_STEP'?'每句1步／变化率每步':'指定秒数／变化率每秒')+' · 预算按全身计算'+(result?.bounded||preview?.bounded?' · 阴影为共享振幅倍率上下界，预算按全历史最坏下界校验':'')+(unknown?' · ×条件未明处断线':'')+(unplaced?' · '+unplaced+'段尚无秒位置':'')+(problem?' · '+labelError(problem.code||problem):'')+(preview?.excludedPending?' · 灰字不计入预览':'')+(V.settings.selectionStats?' · 按选中单元所在整句统计':'');}
}
 root.TriAxisMonitorUI={mountSuggestions,mountMonitor,update,draw,renderSnapshot,chartLayout,nearestChartSentence,buildSuggestionTask,candidateFailure,computeDraftPreview,scopeChoices,rangeText,budgetLabel,renderPlanningSettings,planningStamp,recoveryRecord,saveRecovery,deleteRecovery,restartChoices,saveRestart,clearRestart,bodyConstraints,saveBodyConstraints,renderBodyConstraints,refreshBodyConstraintNote,requestOptions};
})(globalThis);
