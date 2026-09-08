/* A portable, read-only review document. No I/O, scripts, model calls or invented text. */
(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('./score-core.js'),require('./media-provenance.js'),require('./visual-events.js'));
  else root.TriAxisReviewExport=factory(root.TriAxisScoreCore,root.TriAxisMediaProvenance,root.TriAxisVisualEvents);
})(typeof globalThis==='object'?globalThis:this,function(DefaultCore,Media,Visual){
  'use strict';
  const VERSION='2.2.0-review.1',MONITOR_SCHEMA='TRIAXIS_REVIEW_MONITOR_V1';
  const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k),obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v),finite=v=>typeof v==='number'&&Number.isFinite(v);
  const fields={readable:'可读动作关系稿',essay:'感觉字作文',motion:'动作实现文'};
  const kinds={UNRESOLVED:'待核对',OBSERVED_RELATION:'可见关系（待核对）',INTERPRETATION:'感觉解释',IMPLEMENTATION_OPTION:'一种实现方法',ORIGINAL_METHOD_UNKNOWN:'原作方法未知'};
  const statuses={UNKNOWN:'条件未明',CONDITIONAL:'条件模拟',COMPLETE:'登记条件下已知',BOUNDED:'登记条件下有界',NOT_APPLICABLE:'不适用',MODEL_CANDIDATE:'待人工复核',HUMAN_CONFIRMED:'已人工确认',HUMAN_REJECTED:'已拒绝',RECONSTRUCTED_CANDIDATE:'重建假设，未经确认',SUPERSEDED:'已被新稿替代',ACTIVE:'当前记录'};
  const pick=(v,keys)=>Object.fromEntries(keys.filter(k=>obj(v)&&own(v,k)).map(k=>[k,v[k]]));
  const stableCore=env=>env?.core||DefaultCore;
  const range=v=>Array.isArray(v)&&v.length===2&&v.every(finite)&&v[0]<=v[1];
  const scalarOrNull=v=>v==null||finite(v);
  function analysisContract(options,core){
    if(!obj(options)||!obj(options.profile))throw Error('分析快照缺少登记情景');
    const result={profile:pick(options.profile,['profile_id','id','name','label','version','timeMode','timing','initialState','initialStates','bodyWeights','amplitude','composition','budget','features','monitorScope']),scope:options.scope??options.profile.monitorScope??'全身',timeMode:options.timeMode??'SIMULATED_UNIT_STEP',budget:options.budget??options.profile.budget};
    if(own(options,'recoveryEvents'))result.recoveryEvents=options.recoveryEvents;
    if(own(options,'window'))result.window=options.window;
    return core.clone(result);
  }
  function monitorIdentity(project,options,env={}){
    const core=stableCore(env),valid=core.validateProject(project,{dictionary:env.dictionary});
    if(!valid.ok)throw Error('工程格式未通过检查');
    const analysis=analysisContract(options,core);
    return {schema_version:MONITOR_SCHEMA,project_fingerprint:core.fingerprint(project),analysis_fingerprint:core.fingerprint(project,{reviewAnalysis:analysis}),analysis};
  }
  function monitorCheck(project,snapshot,core){
    if(snapshot==null)return {status:'ABSENT',reason:'未附分析快照；此报告不重新计算数值。'};
    try{
      core.clone(snapshot);
      if(!obj(snapshot)||snapshot.schema_version!==MONITOR_SCHEMA||!obj(snapshot.analysis)||!obj(snapshot.result))throw Error('快照格式或登记条件不完整');
      if(snapshot.project_fingerprint!==core.fingerprint(project)||snapshot.analysis_fingerprint!==core.fingerprint(project,{reviewAnalysis:snapshot.analysis}))return {status:'STALE',reason:'分析快照与本工程或配置不一致；已省略其中数值，请在程序中重新计算。'};
      const a=snapshot.analysis,r=snapshot.result,profileId=a.profile?.profile_id||a.profile?.id;
      if(!profileId||r.profileId!==profileId||r.mode!==a.timeMode||core.stableStringify(r.scope)!==core.stableStringify(a.scope)||!Array.isArray(r.intervals))throw Error('快照模式、情景或范围不一致');
      if(r.previewKind||r.previewSentenceId)throw Error('草稿或候选预览不能作为正式分析快照');
      const sentences=new Map(project.score.sentences.map(s=>[s.id,new Set(s.units.map(u=>u.id))]));
      const metrics=m=>obj(m)&&scalarOrNull(m.value)&&(m.range==null||range(m.range))&&(m.coverage==null||finite(m.coverage)&&m.coverage>=0&&m.coverage<=1);
      if(!metrics(r.mean)||!metrics(r.potentialMean)||!scalarOrNull(r.balance)||!scalarOrNull(r.minimumBudget)||r.balanceRange!=null&&!range(r.balanceRange)||r.minimumBudgetRange!=null&&!range(r.minimumBudgetRange))throw Error('快照汇总数值格式无效');
      if(r.bounded===true&&r.boundModel!=='SHARED_GLOBAL_AMPLITUDE_MULTIPLIER_V1')throw Error('区间模型未登记');
      const seen=new Set();
      for(const i of r.intervals){
        if(!obj(i)||typeof i.id!=='string'||seen.has(i.id)||!sentences.has(i.sentenceId)||!Array.isArray(i.clauseIds)||i.clauseIds.some(id=>!sentences.get(i.sentenceId).has(id)))throw Error('快照包含不存在、重复或错属的句／单位');
        seen.add(i.id);
        if(!['step','s'].includes(i.timeUnit)||i.timeUnit!==(a.timeMode==='SIMULATED_UNIT_STEP'?'step':'s'))throw Error('快照时间单位与模式不同');
        if(!scalarOrNull(i.t0)||!scalarOrNull(i.t1)||finite(i.t0)&&i.t0<0||finite(i.t1)&&i.t1<0||finite(i.t0)&&finite(i.t1)&&i.t1<i.t0)throw Error('快照时间区间格式无效');
        for(const k of ['energy','potential'])if(!scalarOrNull(i[k])||i[k+'Range']!=null&&!range(i[k+'Range']))throw Error('快照含非法能量数值');
        if(!metrics(i.rate)||i.potentialRate!=null&&!metrics(i.potentialRate)||!obj(i.budget))throw Error('快照变化率或预算格式无效');
        for(const k of ['start','low','end','cost'])if(!scalarOrNull(i.budget[k])||i.budget[k+'Range']!=null&&!range(i.budget[k+'Range']))throw Error('快照预算数值格式无效');
      }
      if(project.score.sentences.some(s=>!r.intervals.some(i=>i.sentenceId===s.id)))throw Error('快照未覆盖全部正式句');
      return {status:'MATCHED',reason:'与工程和登记条件相符的分析快照；这是导出时保存的结果，不是实时监测，也不代表实际体力。',analysis:a,result:r};
    }catch(e){return {status:'INVALID',reason:'分析快照不可核实：'+e.message+'；已省略其中数值。'};}
  }
  function outputCheck(r,core,dictionary){
    const text=v=>typeof v==='string',ids=v=>Array.isArray(v)&&v.every(x=>typeof x==='string'&&x)&&new Set(v).size===v.length;
    if(!obj(r)||r.schema_version!=='TRIAXIS_TRANSLATION_OUTPUTS_V1'||!text(r.id)||!r.id||!Number.isSafeInteger(r.revision)||r.revision<0||!obj(r.source)||!text(r.source.text)||!text(r.source.ownerProjectId)||!obj(r.documents)||!Array.isArray(r.links)||!Array.isArray(r.reviews)||!Array.isArray(r.acceptances))return '文本联动稿格式不完整';
    if(!['LLM_CANDIDATE','USER_SCORE','USER_CHOSEN_PATH'].includes(r.origin))return '文本联动稿来源类型未登记';
    if(!core.validateProject(r.score_project,{dictionary}).ok||r.score_project.score.draft.units.length||r.score_project.score.draft.pending)return '文本稿内的舞谱结构不合格';
    const sids=new Set(r.score_project.score.sentences.map(s=>s.id)),seen=new Set(),blockIds=new Set();
    const span=s=>obj(s)&&Number.isInteger(s.start)&&Number.isInteger(s.end)&&s.start>=0&&s.start<s.end&&s.end<=r.source.text.length&&![s.start,s.end].some(i=>i>0&&i<r.source.text.length&&((r.source.text[i-1]==='漂'&&r.source.text[i]==='亮')||(/[\uD800-\uDBFF]/.test(r.source.text[i-1])&&/[\uDC00-\uDFFF]/.test(r.source.text[i]))));
    if(!sids.size||r.links.length!==sids.size)return '文本稿缺少逐句来源';
    if(!Array.isArray(r.source.frameRefs)||r.source.frameRefs.some(f=>!obj(f)||!text(f.id)||!f.id))return '文本稿的帧来源格式无效';
    if(r.source.timelineId!=null&&(typeof r.source.timelineId!=='string'||!r.source.timelineId||!Number.isSafeInteger(r.source.timelineRevision)||r.source.timelineRevision<0))return '来源事件稿身份无效';
    const fids=new Set(r.source.frameRefs.map(f=>f.id));if(fids.size!==r.source.frameRefs.length)return '文本稿帧标识重复';
    for(const f of r.source.frameRefs){for(const k of ['source_id','frame_sha256'])if(f[k]!=null&&(typeof f[k]!=='string'||!/^(?:sha256:)?[a-f0-9]{64}$/i.test(f[k])))return '文本稿帧指纹无效';for(const k of ['time_ms','requested_time_ms','width','height','source_size'])if(f[k]!=null&&(!finite(f[k])||f[k]<0))return '文本稿帧数值无效';if(f.timestamp_error_ms!=null&&!finite(f.timestamp_error_ms))return '帧时间误差无效';if(f.timestamp_kind==='STILL_IMAGE'&&(f.time_ms!=null||f.requested_time_ms!=null))return '单图记录不能伪造秒数';}
    for(const l of r.links){if(!obj(l)||!sids.has(l.sentenceId)||seen.has(l.sentenceId)||!ids(l.eventIds)||!ids(l.frameIds)||l.frameIds.some(id=>!fids.has(id))||!Array.isArray(l.sourceSpans)||l.sourceSpans.some(s=>!span(s)))return '文本稿句源引用无效';seen.add(l.sentenceId);}
    for(const field of Object.keys(fields)){const d=r.documents[field];if(!obj(d)||!Array.isArray(d.original)||!(d.edited===null||Array.isArray(d.edited)))return '文本层格式无效';for(const [version,blocks]of [['original',d.original],['edited',d.edited||[]]])for(const b of blocks){if(!obj(b)||Object.keys(b).some(k=>!['id','text','sentenceIds','kind'].includes(k))||!text(b.id)||!b.id||blockIds.has(version+':'+b.id)||!text(b.text)||!b.text.trim()||!ids(b.sentenceIds)||b.sentenceIds.some(id=>!sids.has(id))||!own(kinds,b.kind))return '文本段落、内容性质或句引用无效';blockIds.add(version+':'+b.id);}}
    if(r.reviews.some(v=>!obj(v)||!text(v.reason)||!own(fields,v.field))||r.acceptances.some(v=>!obj(v)||!text(v.reason)||!ids(v.sentenceIds)||!ids(v.unitIds)))return '人工修订或采纳记录格式无效';
    if(r.candidateNotes!=null&&(!obj(r.candidateNotes)||!text(r.candidateNotes.reason)||!Array.isArray(r.candidateNotes.uncertainties)||r.candidateNotes.uncertainties.some(v=>!text(v))||!Array.isArray(r.candidateNotes.sourceOmissions)||!Array.isArray(r.candidateNotes.eventOmissions)))return '文本稿未决记录格式无效';
    return null;
  }
  function create(project,options={},env={}){
    const core=stableCore(env),warnings=[],errors=[];
    if(!core||typeof core.textExport!=='function')return {ok:false,html:null,errors:[{code:'CORE_REQUIRED',message:'舞谱导出模块未就绪'}],warnings};
    const checked=core.validateProject(project,{dictionary:env.dictionary||env.lexicon});
    if(!checked.ok)return {ok:false,html:null,errors:checked.errors,warnings:checked.warnings};
    try{
      core.clone(options);
      const p=core.clone(project),ws=p.materials.translationWorkspace||{},secretValues=[];
      function secrets(v){if(!v||typeof v!=='object')return;for(const [k,x]of Object.entries(v)){if(/^(api_?key|authorization|secret|password|access_?token|refresh_?token)$/i.test(k)&&typeof x==='string'&&x)secretValues.push(x);else if(k==='api'&&obj(x)&&typeof x.key==='string'&&x.key)secretValues.push(x.key);secrets(x);}}
      secrets(p);secrets(options);
      const safe=v=>{let text=v==null?'':String(v);for(const value of secretValues)text=text.split(value).join('[密钥已省略]');return text.replace(/\b(?:data|blob):[^\s<>"']+/gi,'[媒体数据已省略]').replace(/(?:[A-Za-z]:\\|file:\/\/\/)[^\r\n<>]+/gi,'[本机路径已省略]');};
      const esc=v=>safe(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
      const anchors=new Map();let seq=0;const anchor=(type,id)=>{const key=JSON.stringify([type,id]);if(!anchors.has(key))anchors.set(key,'r'+(++seq));return anchors.get(key);};
      const link=(type,id,label)=>'<a href="#'+anchor(type,id)+'">'+esc(label??id)+'</a>';
      const idNote=id=>'<small class="id">标识：'+esc(id)+'</small>';
      const issue=(code,message,target)=>warnings.push({code,message,target:target||null});
      const table=(heads,rows)=>'<table><thead><tr>'+heads.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
      const number=v=>finite(v)?String(Number(v.toPrecision(12))):'未定';
      const metric=(value,bounds,bounded=false)=>range(bounds)?number(bounds[0])+'—'+number(bounds[1]):bounded?'未定':number(value);
      const status=v=>esc(statuses[v]||v||'状态未登记');
      const sections=[],formal=core.textExport(p,{includeDraft:false}),draft=core.textExport(p,{includeDraft:true});
      for(const w of checked.warnings||[])issue(w.code,w.message);
      for(const w of checked.formalIssues||[])issue(w.code,w.message+'（'+w.path+'）');
      const notes=[...(formal.notes||[])];
      sections.push('<section id="score"><h2>舞谱</h2><p class="notice">正文用于阅读；工程文件保留全部时间、来源与设置。本报告不能替代 .triaxis.json 工程。</p><pre class="score">'+esc(formal.text||'（尚无完整句）')+'</pre>');
      const sentenceRows=[];
      for(const [i,s]of p.score.sentences.entries()){
        const sa=anchor('sentence',s.id);sentenceRows.push([link('sentence',s.id,'第'+(i+1)+'句'),esc(core.renderText({...p,score:{sentences:[s],draft:p.score.draft}},{includeDraft:false})),finite(s.duration)?esc(number(core.durationSeconds(s,'duration'))+' s（手动句长）'):'未设手动句长',s.restart===true?'显式新段；初态按工程登记，预算不在此重置':'']);
        const rows=s.units.map((u,j)=>['<span id="'+anchor('unit',u.id)+'">'+esc(j+1)+'</span>'+idNote(u.id),esc(core.renderToken(u,{includeTiming:false})),finite(u.start_offset)?esc(number(core.durationSeconds(u,'start_offset'))+' s'):'未填写（同句默认起点）',finite(u.duration)?esc(number(core.durationSeconds(u,'duration'))+' s'):'未填写',esc(u.end_state||'未指定')]);
        sections.push('<article id="'+sa+'"><h3>第'+(i+1)+'句</h3>'+idNote(s.id)+(finite(s.duration)?'<p>手动句长：'+esc(number(core.durationSeconds(s,'duration')))+' s</p>':'')+table(['单位','内容','起点','时长','局部结束后态'],rows)+'</article>');
      }
      sections.splice(1,0,table(['定位','句文','句长','分段'],sentenceRows));
      if(p.score.draft.units.length||p.score.draft.pending){issue('UNFINISHED_DRAFT','存在未成句草稿；不并入正式分析。','draft');sections.push('<article id="draft"><h3>未成句草稿</h3>'+idNote(p.score.draft.id)+'<pre>'+esc(draft.text.slice(formal.text.length))+'</pre>'+table(['单位','内容','状态'],[...p.score.draft.units.map(u=>['<span id="'+anchor('unit',u.id)+'">'+idNote(u.id)+'</span>',esc(core.renderToken(u)), '已确认、未成句']),...(p.score.draft.pending?[['<span id="'+anchor('unit',p.score.draft.pending.id)+'">'+idNote(p.score.draft.pending.id)+'</span>',esc(core.renderToken(p.score.draft.pending)),'尚未确认']]:[])])+'</article>');}
      if(notes.length)sections.push('<details><summary>纯文本与工程的差别</summary><ul>'+notes.map(n=>'<li>'+esc(n.message||n.code)+'</li>').join('')+'</ul></details>');sections.push('</section>');
      const mon=monitorCheck(p,options.monitorSnapshot,core),v2=obj(p.settings.v2)?p.settings.v2:{},condition=mon.status==='MATCHED'?mon.analysis:null;
      sections.push('<section id="analysis"><h2>公开分析条件与结果</h2><p class="notice">'+esc(mon.reason)+'</p>');
      if(!['ABSENT','MATCHED'].includes(mon.status))issue('MONITOR_'+mon.status,mon.reason,'analysis');
      const conditionRows=[];const row=(label,value)=>{if(value!==undefined)conditionRows.push([esc(label),esc(value===null?'未填写':typeof value==='boolean'?(value?'是':'否'):value)]);};
      const profile=condition?.profile;row('时间方式',condition?.timeMode||v2.timeMode||'工程未登记');row('观察范围',typeof(condition?.scope||v2.scope)==='string'?condition?.scope||v2.scope:'按登记权重');
      if(profile){row('情景标识',profile.profile_id||profile.id);row('情景名称',profile.name||profile.label);row('复合模型',profile.composition?.defaultModel);row('振幅方式',profile.amplitude?.mode);row('基础振幅',profile.amplitude?.default);row('共享倍率下界',profile.amplitude?.lower);row('共享倍率上界',profile.amplitude?.upper);row('振幅来源',profile.amplitude?.source);row('初态类型',profile.initialState?.kind);}
      else if(v2.amplitudeInterval?.enabled){row('共享倍率下界',v2.amplitudeInterval.lower);row('共享倍率上界',v2.amplitudeInterval.upper);row('振幅来源',v2.amplitudeInterval.source||'作品内条件模拟');}
      sections.push(table(['条件','登记值'],conditionRows));
      const budgetTables=condition?[[condition.timeMode==='PROJECT_ASSIGNED'?'秒制预算':'单位步预算',condition.budget||{}]]:[['单位步预算',v2.budget],['秒制预算',v2.secondsBudget]];
      for(const [label,b]of budgetTables){if(!obj(b))continue;const rows=[];for(const [k,title]of Object.entries({model:'模型',source:'来源',timeUnit:'时间单位',initial:'初始预算',capacity:'容量',maxOverdraft:'最大透支',kappa:'耗费系数',lambdaV:'变化成本',lambdaP:'并行附加系数',reserveTarget:'储备目标'}))if(own(b,k))rows.push([esc(title),esc(b[k]===null?'未填写':b[k])]);sections.push('<h3>'+esc(label)+'</h3>'+table(['条件','登记值'],rows));if(Array.isArray(b.recoveryEvents))sections.push(table(['恢复句','位置','金额','理由','记录标识'],b.recoveryEvents.map(e=>[p.score.sentences.some(s=>s.id===(e.sentenceId||e.boundaryId))?link('sentence',e.sentenceId||e.boundaryId,e.sentenceId||e.boundaryId):esc('来源句缺失'),esc(e.at==null?'句末':number(e.at)),esc(number(e.amount)),esc(e.source),esc(e.id)])));}
      if(profile?.bodyWeights)sections.push('<details><summary>登记身体权重</summary>'+table(['分析通道','权重'],Object.entries(profile.bodyWeights).map(([id,w])=>[esc(id),esc(number(w))]))+'</details>');
      if(mon.status==='MATCHED'){
        const r=mon.result,bounded=r.bounded===true;
        sections.push(table(['结果','登记值'],[['观察窗能量均值',metric(r.mean.value,r.mean.range,bounded)],['观察窗有向勢均值',metric(r.potentialMean.value,r.potentialMean.range,bounded)],['作品预算',metric(r.balance,r.balanceRange,bounded)],['全历史最低预算',metric(r.minimumBudget,r.minimumBudgetRange,bounded)]].map(([a,b])=>[esc(a),esc(b)])));
        sections.push('<p>正式分析不含候选试览或未成句草稿；预算按全身计算。区间显示上下界，不取中点。</p>'+table(['句','区间','能量','有向势','变化率','预算低点／句内结余','状态'],r.intervals.map(i=>[link('sentence',i.sentenceId,i.sentenceId),esc(number(i.t0)+'—'+number(i.t1)+' '+(i.timeUnit==='s'?'s':'步')),esc(metric(i.energy,i.energyRange,bounded)),esc(metric(i.potential,i.potentialRange,bounded)),esc(metric(i.rate.value,i.rate.range,bounded)),esc(metric(i.budget.low,i.budget.lowRange,bounded)+'／'+metric(i.budget.end,i.budget.endRange,bounded)),status(i.status)+(i.reason?'<br>'+esc(i.reason):'')])));
        for(const problem of r.issues||[])issue('ANALYSIS_CONDITION',typeof problem==='string'?problem:problem.code||'计算条件未明',problem?.sentenceId?anchor('sentence',problem.sentenceId):'analysis');
      }
      sections.push('</section>');
      const sourceParts=[],unitProvenances=[];
      for(const s of [...p.score.sentences,p.score.draft])for(const u of s.units){if(u.translation_provenance)unitProvenances.push({s,u,p:u.translation_provenance});}
      sourceParts.push('<section id="sources"><h2>来源与视觉事件</h2><p>本报告只携带来源记录。没有嵌入原图或视频，也未验证当前设备能否找到原文件。</p>');
      for(const {s,u,p:pr}of unitProvenances){sourceParts.push('<article><h3>'+link('unit',u.id,core.renderToken(u,{includeTiming:false}))+'的来源</h3>');if(!obj(pr)||!Array.isArray(pr.alignment))issue('SOURCE_RECORD_INVALID','单位来源记录格式待核查。',anchor('unit',u.id));if(typeof pr.source_text==='string')sourceParts.push('<pre>'+esc(pr.source_text)+'</pre>');if(Array.isArray(pr.alignment))for(const a of pr.alignment){if(!obj(a)){issue('SOURCE_RECORD_INVALID','单位来源对齐项格式待核查。',anchor('unit',u.id));continue;}if(Number.isInteger(a.source_start)&&Number.isInteger(a.source_end)&&typeof pr.source_text==='string'&&a.source_start>=0&&a.source_end>a.source_start&&a.source_end<=pr.source_text.length)sourceParts.push('<p>对应原文：'+esc(pr.source_text.slice(a.source_start,a.source_end))+'</p>');else if(a.source_start!=null||a.source_end!=null)issue('SOURCE_SPAN_INVALID','单位来源文字范围不可核实。',anchor('unit',u.id));if(typeof a.note==='string')sourceParts.push('<p>'+esc(a.note)+'</p>');}
        if(Array.isArray(pr.uncertainties))for(const x of pr.uncertainties)if(typeof x==='string')issue('SOURCE_UNCERTAINTY',x,anchor('unit',u.id));sourceParts.push('</article>');}
      const timelines=Array.isArray(ws.visualTimelines)?ws.visualTimelines:[],timelineMap=new Map(timelines.map(t=>[t?.timeline_id,t]));
      for(const t of timelines){const target=anchor('timeline',t.timeline_id);sourceParts.push('<article id="'+target+'"><h3>视觉事件稿</h3>'+idNote(t.timeline_id));const checkedTimeline=Visual?.validateTimeline(t);if(!checkedTimeline||!checkedTimeline.ok){issue('VISUAL_TIMELINE_INVALID','视觉事件稿不合格或校验模块不可用，原工程保留该记录。',target);sourceParts.push('<p>事件稿待核查，未呈现为已确认事件。</p></article>');continue;}for(const e of t.events){const eventTarget=anchor('event',t.timeline_id+':'+e.event_id);sourceParts.push('<div id="'+eventTarget+'"><h4>'+esc(e.open_action_score||e.event_id)+'</h4>'+idNote(e.event_id)+'<p>'+status(e.boundary_status)+' · '+status(e.lifecycle)+'</p><p>'+esc(e.review_reason||'')+'</p>');if(e.boundary_status!=='HUMAN_CONFIRMED'&&e.lifecycle==='ACTIVE')issue('EVENT_REVIEW_PENDING','事件尚待人工确认：'+e.event_id,eventTarget);sourceParts.push('<p>证据：'+(e.evidence_frames||[]).map(id=>link('frame',JSON.stringify([t.timeline_id,id]),id)).join('、')+'</p></div>');}for(const f of t.frames)sourceParts.push('<div id="'+anchor('frame',JSON.stringify([t.timeline_id,f.frame_id]))+'">'+idNote(f.frame_id)+'<p>'+esc(f.timestamp_kind==='STILL_IMAGE'?'静态图像，无过程秒数':finite(f.decoded_timestamp_ms)?'实际帧时间 '+number(f.decoded_timestamp_ms/1000)+' s':'实际帧时间未核实')+'</p></div>');sourceParts.push('</article>');}
      if(Media){const gathered=Media.collect(p);for(const item of gathered.issues)issue('MEDIA_'+item.code,'来源记录需核查：'+item.code,'sources');sourceParts.push(table(['原文件登记','证据帧','帧位置','派生帧','引用'],gathered.frames.map(f=>{if(!f.ref.frame_sha256)issue('FRAME_HASH_NOT_REGISTERED','帧 '+f.frameId+' 未登记派生指纹，不能宣称派生帧一致。','sources');return [esc(f.sourceId||'缺少原文件指纹'),esc(f.frameId||'缺少帧标识'),esc(f.ref.timestamp_kind==='STILL_IMAGE'?'静态图像':finite(f.ref.time_ms)?number(f.ref.time_ms/1000)+' s（实际解码）':'实际时间未核实'),esc(f.ref.frame_sha256||'未登记'),f.unitRefs.map(x=>x.unitId?link('unit',x.unitId,x.unitId):x.timelineId?link('timeline',x.timelineId,'事件稿'):esc('来源记录')).join('、')];})));}else issue('MEDIA_COLLECTOR_UNAVAILABLE','媒体来源校验模块不可用；未宣称媒体完整。','sources');sourceParts.push('</section>');
      const outputs=ws.translationOutputs;let validOutputs=0;
      sections.push('<section id="texts"><h2>既有三类文字与共同来源</h2><p>仅呈现工程中已有的候选或人工内容；空白文本层不自动补写。</p>');
      if(outputs!=null&&!Array.isArray(outputs))issue('OUTPUT_LIST_INVALID','文本稿列表格式无效，原工程记录保留。','texts');
      const usedOutputIds=new Set();for(const [index,r]of (Array.isArray(outputs)?outputs:[]).entries()){
        const target=anchor('output',index),problem=outputCheck(r,core,env.dictionary||env.lexicon);if(problem||usedOutputIds.has(r.id)){issue('OUTPUT_INVALID','第'+(index+1)+'份文本稿待核查：'+(problem||'稿标识重复'),target);sections.push('<article id="'+target+'"><h3>文本稿 '+(index+1)+'</h3><p>该稿未通过格式检查，未将损坏内容呈现为有效文本；原记录保留在工程中。</p></article>');continue;}usedOutputIds.add(r.id);validOutputs++;
        let stale=false;const st=r.source;if(st.ownerProjectId!==p.project_id||st.currentScoreSignature&&st.currentScoreSignature!==core.stableStringify(p.score.sentences)||st.timelineId&&timelineMap.get(st.timelineId)?.revision!==st.timelineRevision||st.latticeId&&core.stableStringify((Array.isArray(ws.textLattices)?ws.textLattices:[]).find(l=>l?.id===st.latticeId)||null)!==st.latticeSignature)stale=true;
        if(stale)issue('OUTPUT_SOURCE_CHANGED','文本稿'+(index+1)+'的源稿已改变或缺失；保留旧文及原对齐，需重新核对。',target);
        sections.push('<article id="'+target+'"><h3>文本稿 '+(index+1)+'</h3>'+idNote(r.id)+'<p class="notice">'+(stale?'来源已改变／缺失，原对齐待复核':'保存的共同来源稿，未证明自动语义准确')+'</p>');
        sections.push('<details open><summary>该稿严格舞谱</summary>');for(const [si,s]of r.score_project.score.sentences.entries())sections.push('<p id="'+anchor('outputSentence',r.id+':'+s.id)+'">第'+(si+1)+'句：'+esc(core.renderText({...r.score_project,score:{sentences:[s],draft:r.score_project.score.draft}},{includeDraft:false}))+idNote(s.id)+s.units.map(u=>'<span id="'+anchor('outputUnit',r.id+':'+u.id)+'">'+idNote(u.id)+'</span>').join('')+'</p>');sections.push('</details>');
        for(const [field,label]of Object.entries(fields)){const d=r.documents[field];sections.push('<h4>'+esc(label)+'</h4>');for(const [caption,blocks]of [['源候选',d.original],['人工修订',d.edited]]){if(blocks===null)continue;sections.push('<div class="text-layer"><b>'+caption+'</b>');if(!blocks.length)sections.push('<p>未提供文本。</p>');for(const b of blocks){if(!b.sentenceIds.length)issue('TEXT_UNALIGNED',label+'存在未对齐段落。',target);sections.push('<p class="prose">'+esc(b.text)+'</p><small>'+esc(kinds[b.kind])+' · '+(b.sentenceIds.length?b.sentenceIds.map(id=>link('outputSentence',r.id+':'+id,id)).join('、'):'未对齐')+'</small>');}sections.push('</div>');}}
        for(const l of r.links){sections.push('<details><summary>'+link('outputSentence',r.id+':'+l.sentenceId,l.sentenceId)+'的来源</summary>');if(!l.sourceSpans.length&&!l.eventIds.length&&!l.projectSentenceId)issue('SENTENCE_SOURCE_UNALIGNED','文本稿有句子未登记来源对齐。',target);for(const span of l.sourceSpans)sections.push('<pre>'+esc(st.text.slice(span.start,span.end))+'</pre>');if(l.projectSentenceId)sections.push('<p>'+(p.score.sentences.some(s=>s.id===l.projectSentenceId)?link('sentence',l.projectSentenceId,'原作品句'):esc('原作品句已缺失：'+l.projectSentenceId))+'</p>');for(const eid of l.eventIds)sections.push('<p>'+(timelineMap.get(st.timelineId)?.events?.some(e=>e.event_id===eid)?link('event',st.timelineId+':'+eid,'事件 '+eid):esc('来源事件缺失：'+eid))+'</p>');for(const fid of l.frameIds){const f=st.frameRefs.find(f=>f.id===fid);sections.push('<p>来源帧：'+esc(fid)+' · '+esc(f.timestamp_kind==='STILL_IMAGE'?'静态图像':finite(f.time_ms)?number(f.time_ms/1000)+' s（登记实际时间）':'实际时间未核实')+'</p>');}sections.push('</details>');}
        for(const review of r.reviews)sections.push('<p>人工修订：'+esc(fields[review.field])+' · '+esc(review.reason)+'</p>');for(const accept of r.acceptances)sections.push('<p>采纳理由：'+esc(accept.reason)+'；作品句：'+accept.sentenceIds.map(id=>p.score.sentences.some(s=>s.id===id)?link('sentence',id,id):esc(id+'（当前缺失）')).join('、')+'</p>');
        const cn=r.candidateNotes;if(cn){if(cn.reason)sections.push('<p>'+esc(cn.reason)+'</p>');for(const x of cn.uncertainties)issue('TEXT_UNCERTAINTY',x,target);for(const om of cn.sourceOmissions){const valid=Number.isInteger(om?.source_start)&&Number.isInteger(om?.source_end)&&om.source_start>=0&&om.source_end>om.source_start&&om.source_end<=st.text.length&&typeof om.reason==='string';issue('SOURCE_OMISSION',valid?'未译入：'+st.text.slice(om.source_start,om.source_end)+'；理由：'+om.reason:'未译入记录格式待核查',target);}for(const om of cn.eventOmissions)issue('EVENT_OMISSION',typeof om?.event_id==='string'&&typeof om.reason==='string'?'未译入事件 '+om.event_id+'：'+om.reason:'事件遗漏记录格式待核查',target);}
        sections.push('</article>');
      }
      if(!validOutputs)sections.push('<p>工程中尚无可呈现的文本联动稿。</p>');sections.push('</section>');
      // Optional injected dependency avoids ReviewExport <-> CreativeReview UMD
      // cycles. These are saved records, never relabelled as current monitoring.
      const creativeSummary={status:'ABSENT',targets:0,snapshots:0},creative=env.creativeReview,creativeRaw=ws.creativeReview;
      sections.push('<section id="creative"><h2>保存的作品目标与复盘</h2><p class="notice">本节只呈现保存记录的概要。复盘数值属于保存时的舞谱与计算条件，不是当前数值，也不代表实际体力；完整快照与逐句数据保留在工程文件中。</p>');
      if(creativeRaw==null)sections.push('<p>工程尚无保存的作品目标或复盘。</p>');
      else if(typeof creative?.readStore!=='function'||typeof creative?.comparison!=='function'){
        creativeSummary.status='MODULE_UNAVAILABLE';issue('CREATIVE_REVIEW_MODULE_UNAVAILABLE','工程含作品目标／复盘，但审阅模块不可用；记录未展开，不能据此宣称完整。','creative');sections.push('<p>作品目标／复盘模块不可用，已有记录未展开；原数据仍在工程文件。</p>');
      }else try{
        const saved=creative.readStore(creativeRaw),mode=a=>a?.timeMode==='PROJECT_ASSIGNED'?'指定秒数':a?.timeMode==='SIMULATED_UNIT_STEP'?'句序模拟':'未登记',scope=a=>typeof a?.scope==='string'?a.scope:'按登记权重',percentage=v=>finite(v)?number(v*100)+'%':'未定';
        creativeSummary.status='EXPANDED';creativeSummary.targets=saved.targets.length;creativeSummary.snapshots=saved.snapshots.length;
        sections.push('<h3>具名作品目标</h3>');
        if(saved.targets.length)sections.push(table(['名称／记录标识','原作品与稳定句','保存的能量均值目标','建立时计算条件'],saved.targets.map(t=>{
          const here=t.projectId===p.project_id,missing=t.sentenceIds.filter(id=>!here||!p.score.sentences.some(s=>s.id===id));if(missing.length)issue('CREATIVE_TARGET_SOURCE_CHANGED','作品目标“'+t.name+'”有来源句缺失或来自另一作品，不能按当前位置重贴。','creative');
          return ['<span id="'+anchor('creativeTarget',t.id)+'">'+esc(t.name)+'</span>'+idNote(t.id),esc(t.projectId)+'<br>'+t.sentenceIds.map(id=>here&&p.score.sentences.some(s=>s.id===id)?link('sentence',id,id):esc(id+'（原来源当前缺失）')).join('<br>'),esc(percentage(t.lower)+'—'+percentage(t.upper)),esc(mode(t.analysis)+' · '+scope(t.analysis)+' · '+(t.analysis?.profile?.profile_id||t.analysis?.profile?.id||'情景未登记'))];
        })));else sections.push('<p>尚无保存的作品目标。</p>');
        sections.push('<h3>具名复盘快照</h3>');
        if(saved.snapshots.length){
          const first=saved.snapshots[0],comparisons=saved.snapshots.map(s=>creative.comparison(first,s));
          sections.push(table(['名称／记录标识','源作品／修订','保存时句数／可选时间','保存时计算条件','保存时能量均值'],saved.snapshots.map((s,i)=>{
            const summary=comparisons[i].right,timing=summary.timing,time=timing.seconds==null?'总秒数未定（'+timing.unknownSentences+'句缺时）':number(timing.seconds)+' s',known=s.metrics.status==='MATCHED',m=s.metrics.mean;
            return ['<span id="'+anchor('creativeSnapshot',s.id)+'">'+esc(s.name)+'</span>'+idNote(s.id),esc(s.projectId)+'<br>'+esc('修订 '+s.sourceRevision),esc(summary.sentences+'句 · '+time),esc(mode(s.analysis)+' · '+scope(s.analysis)+' · '+(s.analysis?.profile?.profile_id||s.analysis?.profile?.id||'情景未登记')),known?esc(range(m?.range)?percentage(m.range[0])+'—'+percentage(m.range[1]):percentage(m?.value))+'<br><small>保存时记录；非当前值</small>':'未附可核验数值（'+esc(s.metrics.status)+'）'];
          })));
          if(saved.snapshots.length>1)sections.push('<details><summary>以首份复盘为参照的条件与版本关系</summary><p>参照：'+link('creativeSnapshot',first.id,first.name)+'。以下比较只读保存的数据，没有重新计算能量。</p>'+table(['快照','文本与句数','条件判断','同条件已知标量均值变化'],saved.snapshots.slice(1).map((s,index)=>{const compared=comparisons[index+1];return [link('creativeSnapshot',s.id,s.name),esc((compared.sameText?'文本相同':'文本不同')+' · 句数变化 '+compared.sentenceDelta),esc(compared.interpretation),compared.energyMeanDelta===null?'不计算差值':esc(percentage(compared.energyMeanDelta))];}))+'</details>');
        }else sections.push('<p>尚无保存的复盘快照。</p>');
      }catch(error){creativeSummary.status='INVALID';creativeSummary.targets=0;creativeSummary.snapshots=0;issue('CREATIVE_REVIEW_INVALID','作品目标／复盘记录未通过核验：'+error.message+'；原工程保留记录。','creative');sections.push('<p>保存记录待核查，未将损坏内容呈现为有效复盘；请回工程检查。</p>');}
      sections.push('</section>');
      const uniqueWarnings=[...new Map(warnings.map(w=>[JSON.stringify(w),w])).values()];
      const gapHtml='<section id="review"><h2>待复核与携带边界</h2>'+(uniqueWarnings.length?'<ul>'+uniqueWarnings.map(w=>'<li>'+(w.target?'<a href="#'+esc(w.target)+'">'+esc(w.message)+'</a>':esc(w.message))+'</li>').join('')+'</ul>':'<p>未发现本报告能识别的缺口；这不等于语义、媒体或实际表演已通过验收。</p>')+'<p>本报告没有调用API，没有读取外部媒体或重新计算能量。原文件关联及真实服务状态仍须在程序中核查。</p></section>';
      const title=typeof options.title==='string'&&options.title.trim()?options.title:'字素舞谱审阅报告';
      const css=':root{color-scheme:light}*{box-sizing:border-box}body{font:16px/1.65 system-ui,"Microsoft YaHei",sans-serif;color:#202931;background:#fff;margin:0 auto;padding:32px;max-width:1200px}h1,h2,h3{line-height:1.3}h2{border-bottom:2px solid #778493;padding-bottom:8px;margin-top:36px}a{color:#245c83;overflow-wrap:anywhere}nav{display:flex;gap:18px;flex-wrap:wrap;padding:12px 0}table{border-collapse:collapse;width:100%;margin:14px 0;font-size:14px}th,td{border:1px solid #c6cdd3;padding:8px;vertical-align:top;overflow-wrap:anywhere}th{background:#edf1f4;text-align:left}pre,.prose{white-space:pre-wrap;overflow-wrap:anywhere;font-family:inherit}.score{font-size:20px;padding:16px;background:#f2f4f6}.notice{padding:10px 14px;background:#f4f2e9;border-left:4px solid #91835e}.id{display:block;color:#5c6671;overflow-wrap:anywhere;font-size:11px}article{padding:8px 0}.text-layer{border-left:2px solid #c5ccd2;padding-left:12px;margin-bottom:14px}details{margin:12px 0}summary{font-weight:600}small{color:#5c6671}section,article{scroll-margin-top:20px}@media print{body{max-width:none;padding:0;font-size:10pt}nav{display:none}h2{break-before:auto}tr,article>h3{break-inside:avoid}thead{display:table-header-group}a{color:inherit;text-decoration:none}details>*{display:block}summary{display:block}pre{background:none!important}.notice{background:none}.score{padding:0}}';
      const html='<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src \'none\'; script-src \'none\'; base-uri \'none\'; form-action \'none\'"><title>'+esc(title)+'</title><style>'+css+'</style></head><body><header><h1>'+esc(title)+'</h1><p>作品 '+esc(p.project_id)+' · 修订 '+p.revision+'</p>'+(typeof options.generatedAt==='string'?'<p>导出时间：'+esc(options.generatedAt)+'</p>':'')+'<nav><a href="#score">舞谱</a><a href="#analysis">分析</a><a href="#texts">文本联动</a><a href="#sources">来源</a><a href="#creative">目标与复盘</a><a href="#review">待复核</a></nav></header><main>'+sections.join('')+sourceParts.join('')+gapHtml+'</main><footer><p>字素编舞器 · '+VERSION+' · 静态审阅文档</p></footer></body></html>';
      return {ok:true,html,filename:'字素舞谱审阅报告.html',summary:{projectId:p.project_id,revision:p.revision,sentences:p.score.sentences.length,units:p.score.sentences.reduce((n,s)=>n+s.units.length,0),draftUnits:p.score.draft.units.length,pending:!!p.score.draft.pending,textDrafts:validOutputs,visualTimelines:timelines.length,monitorStatus:mon.status,creativeReview:creativeSummary,gaps:uniqueWarnings.length},warnings:uniqueWarnings,errors};
    }catch(error){return {ok:false,html:null,errors:[{code:'REVIEW_EXPORT_FAILED',message:error.message}],warnings};}
  }
  return Object.freeze({VERSION,MONITOR_SCHEMA,monitorIdentity,create});
});
