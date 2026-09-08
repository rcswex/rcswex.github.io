(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('./analysis-core.js'),require('../config/analysis-profiles.js'),require('./motif-core.js'));
  else root.TriAxisSuggest=factory(root.TriAxisAnalysis,root.TriAxisProfiles,root.TriAxisMotif);
})(typeof globalThis!=='undefined'?globalThis:this,function(Analysis,Profiles,Motif){
  'use strict';
  const copy=x=>JSON.parse(JSON.stringify(x));
  const finite=x=>typeof x==='number'&&Number.isFinite(x);
  const clamp=x=>Math.max(0,Math.min(1,finite(x)?x:0));
  function hash(text){let h=2166136261;for(const c of String(text)){h^=c.codePointAt(0);h=Math.imul(h,16777619);}return (h>>>0).toString(16);}
  function stable(value){if(Array.isArray(value))return '['+value.map(stable).join(',')+']';if(value&&typeof value==='object')return '{'+Object.keys(value).sort().filter(k=>typeof value[k]!=='function').map(k=>JSON.stringify(k)+':'+stable(value[k])).join(',')+'}';return JSON.stringify(value);}
  function rng(seed){let n=parseInt(hash(seed),16);return ()=>{n+=0x6D2B79F5;let t=n;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296;};}
  function glyphOf(mod){return typeof mod==='string'?mod:mod.g||mod.glyph||'';}
  function unitText(c){return (c.attrs||[]).map(glyphOf).join('')+c.r+c.g+(c.post||[]).map(glyphOf).join('');}
  function tier(value){const index=[0,1/3,2/3,1].findIndex(v=>finite(value)&&Math.abs(value-v)<1e-10);if(index>=0)return index/3;if(value===.33)return 1/3;if(value===.67)return 2/3;return null;}
  function rhetoric(parameters){
    if(Object.prototype.hasOwnProperty.call(parameters,'rhetoric_tier'))return Number.isInteger(parameters.rhetoric_tier)&&parameters.rhetoric_tier>=0&&parameters.rhetoric_tier<=3?parameters.rhetoric_tier:null;
    const legacy=tier(parameters.ornateness==null?0:parameters.ornateness);return legacy===null?null:Math.round(legacy*3);
  }
  function selectCandidates(candidates,profile,options){
    const remaining=candidates.slice().sort((a,b)=>b.rank-a.rank||a.id.localeCompare(b.id)),selected=[],band=profile.features?.candidateScoreBand??.15,penalty=profile.features?.diversityPenalty??.10;
    function signature(c){return new Set(c.units.flatMap(unit=>(Analysis.expandRegion(unit.r,profile)||[]).map(a=>a+':'+Analysis.lookupGlyph(unit.g,options.lexicon).domain.n)));}
    function similarity(a,b){const x=signature(a),y=signature(b),union=new Set([...x,...y]);return union.size?[...x].filter(k=>y.has(k)).length/union.size:0;}
    const cutoff=(remaining[0]?.rank||0)-band,eligible=remaining.filter(c=>c.rank>=cutoff),seen=new Set();
    while(eligible.length&&selected.length<Math.min(4,Math.max(1,options.limit||4))){eligible.forEach(c=>c.selectionScore=c.rank-penalty*Math.max(0,...selected.map(s=>similarity(c,s))));eligible.sort((a,b)=>b.selectionScore-a.selectionScore||a.id.localeCompare(b.id));const next=eligible.shift(),key=next.operation+':'+(next.motif?stable({units:next.units.map(Motif.bodyShape),sentenceMetadata:next.sentenceMetadata}):next.text);if(seen.has(key))continue;seen.add(key);selected.push(next);}
    return selected;
  }
  function allowedPool(options){const lex=options.lexicon,allowed=options.allowedGlyphs?new Set(options.allowedGlyphs):null;return Object.keys(lex.units||{}).filter(g=>{
    if(allowed&&!allowed.has(g)||options.forbiddenGlyphs&&options.forbiddenGlyphs.includes(g))return false;
    const x=Analysis.lookupGlyph(g,lex);return x&&x.domain.layer==='SPHERE'&&['YIN','YANG'].includes(x.arc)&&!(options.parameters.avoidRisk!==false&&x.unit.risk);
  });}
  function sourceScore(head,previousHeads,lex){
    for(const c of lex.chains||[]){if(c.kind!=='PURE_CHAIN'||!Array.isArray(c.u))continue;for(let i=0;i<c.u.length-1;i++)if(previousHeads.includes(c.u[i])&&c.u[i+1]===head)return {score:1,kind:'REGISTERED_CHAIN_NEXT',source:c.id};}
    for(const g of previousHeads){const a=Analysis.lookupGlyph(g,lex),b=Analysis.lookupGlyph(head,lex);if(a&&b&&a.domain.n===b.domain.n)return {score:.65,kind:'SAME_DOMAIN',source:a.domain.n};}
    return {score:0,kind:'REGISTERED_LEXICON_TEMPLATE',source:'A05_BODY_CLAUSE_V1'};
  }
  function isTier(units,t){return units.every(c=>{const pre=c.attrs||[],post=c.post||[];return (t===0?Array.from(c.r).length===1: true)&&pre.length===(t>=2/3?1:0)&&post.length===(t===1?1:0)&&[...pre,...post].every(m=>Array.from(glyphOf(m)).length===1);});}
  function surpriseFeatures(base,preview,units,profile,recent){
    const before=base.lastState,after=preview.intervals.filter(i=>i.duration>0).slice(-1)[0]?.states||preview.lastState,weights=profile.bodyWeights;
    let head=0,arc=0;for(const [id,w]of Object.entries(weights)){const a=before[id],b=after[id];if(!a||!b||!finite(a.energy)||!finite(b.energy))return null;if(a.head!==b.head)head+=w;if(a.arc!==b.arc)arc+=w;}
    const now=new Set(units.flatMap(c=>Analysis.expandRegion(c.r,profile)||[])),old=new Set(recent.flatMap(c=>Analysis.expandRegion(c.r,profile)||[]));
    const union=new Set([...now,...old]),intersection=[...now].filter(x=>old.has(x)).length;
    const body=union.size?1-intersection/union.size:0;
    function phases(state){const active=Object.values(state).filter(v=>v.head&&finite(v.energy));return new Set(active.map(v=>v.arc+':'+v.domain));}
    const p0=phases(before),p1=phases(after),parallel=p1.size>1&&[...p1].some(p=>!p0.has(p))?1:0;
    const initialConstruction=!Object.values(before).some(v=>v.head)&&Object.values(before).every(v=>v.energy===0&&v.reason==='NAMED_INACTIVE_INITIAL_STATE');
    return {head,arc,body,parallel,value:.35*head+.25*arc+.20*body+.20*parallel,profile:initialConstruction?'INITIAL_INACTIVE_CONSTRUCTION_V1':'REFERENCE_FEATURES_0.2',initialConstruction,parallelKind:parallel?'PHASE_DIVERSITY_CANDIDATE':null};
  }
  function generateInternal(project,rawOptions,returnPool){
    const options=Object.assign({},rawOptions),parameters=Object.assign({dissipation:0,surprise:1/3,ornateness:0,avoidRisk:true},options.parameters||{});options.parameters=parameters;
    const profile=options.profile||Profiles.getProfile(),score=project.score||project,draft=score.draft||{units:[]},granularity=options.granularity||'SENTENCE',external=Array.isArray(options._externalProposals),mode=external?'DUAL_LLM_MATH':'MATH_ONLY';
    const fail=reason=>({mode,candidates:[],reason,discarded:[],search:{profile:'BOUNDED_LOCAL_V1'}});
    const rhetoricTier=rhetoric(parameters);if(rhetoricTier===null)return fail('INVALID_RHETORIC_TIER');parameters.rhetoric_tier=rhetoricTier;parameters.ornateness=rhetoricTier/3;
    if(!['CLAUSE','SENTENCE','BOTH'].includes(granularity))return fail('INVALID_GRANULARITY');
    let motifPrepared=null;
    if(options.motif?.enabled===true){
      if(!Motif)return fail('MOTIF_CORE_REQUIRED');
      const resolved=Motif.resolve(project,options.motif);if(!resolved.ok)return Object.assign(fail(resolved.error.code),{motifError:resolved.error});
      options.motif=resolved.motif;
    }
    if(granularity==='BOTH'){
      const results=['CLAUSE','SENTENCE'].map(kind=>generateInternal(project,Object.assign({},options,{granularity:kind}),true)),pool=results.flatMap(r=>r.candidates||[]),selected=selectCandidates(pool,profile,options),fingerprint=hash(stable({parts:results.map(r=>r.fingerprint||r.reason),granularity,parameters}));
      return {mode,granularity,fingerprint,candidates:selected,reason:selected.length?null:results[0].reason||results[1].reason||'NO_QUALIFIED_CANDIDATES',discarded:results.flatMap((r,i)=>(r.discarded||[]).map(d=>Object.assign({granularity:i?'SENTENCE':'CLAUSE'},d))),unavailable:results.flatMap((r,i)=>r.reason?[{granularity:i?'SENTENCE':'CLAUSE',reason:r.reason}]:[]),search:{profile:'BOUNDED_LOCAL_BOTH_V1',generated:pool.length,horizon:2,seed:String(options.seed??0)},parameters};
    }
    if(!options.lexicon)return fail('LEXICON_REQUIRED');
    if(Object.prototype.hasOwnProperty.call(options,'bodySelectors')&&(Array.isArray(options.bodySelectors)?!options.bodySelectors.length:!options.bodySelectors||!Object.keys(options.bodySelectors).length))return fail('NO_AVAILABLE_BODY_ASSIGNMENT');
    if(draft.pending)return fail('PENDING_DRAFT_REQUIRES_REVIEW');
    if(granularity==='SENTENCE'&&draft.units&&draft.units.length)return fail('FINISH_OR_REMOVE_DRAFT_FIRST');
    if(options.motif?.enabled===true){motifPrepared=Motif.prepare(project,options.motif,{granularity,lexicon:options.lexicon});if(!motifPrepared.ok)return Object.assign(fail(motifPrepared.error.code),{motifError:motifPrepared.error});if(!motifPrepared.proposals.length)return Object.assign(fail('NO_QUALIFIED_MOTIF_CANDIDATES'),{discarded:motifPrepared.discarded});}
    const d=clamp(parameters.dissipation),u=clamp(parameters.surprise),l=rhetoricTier/3,pool=allowedPool(options),mods=pool.filter(g=>Array.from(g).length===1);
    if(!pool.length)return fail('EMPTY_ALLOWED_SPHERE_POOL');if(l>=2/3&&!mods.length)return fail('NO_SINGLE_GLYPH_MODIFIERS');
    const analysisOptions={profile,lexicon:options.lexicon,scope:options.scope,timeMode:options.timeMode,budget:options.budget,recoveryEvents:options.recoveryEvents};
    const base=Analysis.analyze(project,analysisOptions),baseBudget=Analysis.checkBudget(base,d);
    if(!baseBudget.allowed)return fail(baseBudget.reason);
    const recent=(score.sentences||[]).slice(-3).flatMap(s=>s.units||[]),previousHeads=[...new Set(recent.map(c=>c.g).filter(Boolean))];
    let bodies=(options.bodySelectors===undefined?Profiles.selectors||[]:options.bodySelectors);
    if(!Array.isArray(bodies))bodies=Object.keys(bodies);
    if(!bodies.length)bodies=['全身','头','颈','肩','胸','背','腹','腰','胯','臂','肘','手','腿','膝','脚','面部','目光','左肩','右肩','左臂','右臂','左肘','右肘','左手','右手','左胯','右胯','左腿','右腿','左膝','右膝','左脚','右脚'];
    bodies=bodies.map(b=>typeof b==='string'?b:b&&b.label||b&&b.name).filter(b=>typeof b==='string'&&(l>0||Array.from(b).length===1)&&Analysis.expandRegion(b,profile));
    if(options.lockedBody)bodies=bodies.filter(b=>b===options.lockedBody);
    const occupied=new Set((draft.units||[]).flatMap(c=>Analysis.expandRegion(c.r,profile)||[]));
    if(granularity==='CLAUSE')bodies=bodies.filter(b=>(Analysis.expandRegion(b,profile)||[]).every(a=>!occupied.has(a)));
    if(!bodies.length)return fail('NO_AVAILABLE_BODY_ASSIGNMENT');
    const seed=String(options.seed==null?0:options.seed),random=rng(seed),ranked=pool.map(g=>({g,source:sourceScore(g,previousHeads,options.lexicon),tie:random()})).sort((a,b)=>b.source.score-a.source.score||a.tie-b.tie);
    const fingerprints={projectId:project.project_id,revision:project.revision,score,profile,scope:options.scope,timeMode:options.timeMode,budget:options.budget,recoveryEvents:options.recoveryEvents,parameters,granularity,allowed:options.allowedGlyphs||null,forbidden:options.forbiddenGlyphs||null,lockedBody:options.lockedBody,bodySelectors:options.bodySelectors,mode,seed,...(motifPrepared?{motif:options.motif}: {})};
    const fingerprint=hash(stable(fingerprints)),candidates=[],discarded=motifPrepared?copy(motifPrepared.discarded):[],seen=new Set(),provided=external||!!motifPrepared,width=external?Math.min(128,options._externalProposals.length):motifPrepared?Math.min(256,motifPrepared.proposals.length):Math.min(256,Math.max(16,options.searchWidth||96));
    const operation=granularity==='CLAUSE'?'APPEND_CONCURRENT_CLAUSE':'START_NEXT_UNIT';
    for(let n=0;n<width;n++){
      const proposed=external?options._externalProposals[n]:motifPrepared?.proposals[n],proposedUnits=proposed&&(proposed.clauses||proposed.units),count=provided&&Array.isArray(proposedUnits)?proposedUnits.length:granularity==='CLAUSE'?1:1+n%4,units=[],used=new Set(),sources=[];
      let motifProposal=!external&&motifPrepared?proposed:null;
      if(external){
        const safeKeys=['r','g','attrs','post','t','duration','start_offset','time_unit',...(motifPrepared?['end_state','simu']:[])];
        const validShape=proposed&&Array.isArray(proposedUnits)&&count>=1&&count<=4&&(granularity!=='CLAUSE'||count===1)&&proposedUnits.every(c=>c&&typeof c==='object'&&!Array.isArray(c)&&Object.keys(c).every(k=>safeKeys.includes(k))&&(!c.t||c.t==='body')&&typeof c.r==='string'&&typeof c.g==='string'&&(!c.attrs||Array.isArray(c.attrs)&&c.attrs.every(x=>typeof x==='string'))&&(!c.post||Array.isArray(c.post)&&c.post.every(x=>typeof x==='string'))&&(c.duration==null||finite(c.duration)&&c.duration>0)&&(c.start_offset==null||finite(c.start_offset)&&c.start_offset>=0)&&(!c.time_unit||['s','ms'].includes(c.time_unit)));
        if(!validShape){discarded.push({index:n,reason:'UNTRUSTED_CANDIDATE_SCHEMA'});continue;}
        if(motifPrepared){const match=Motif.matchPrepared(proposed,motifPrepared);if(!match.ok){discarded.push({index:n,reason:match.reason});continue;}motifProposal=match.proposal;}
      }
      if(provided){
        const trustedUnits=motifProposal?Motif.annotateUnits(motifProposal.units,motifProposal.motif):proposedUnits;
        if(!trustedUnits.every(c=>bodies.includes(c.r)&&[c.g,...c.attrs||[],...c.post||[]].every(g=>pool.includes(g)))){discarded.push({index:n,reason:'LIBRARY_RISK_BODY_OR_TYPE_GATE'});continue;}
        trustedUnits.forEach((c,i)=>{units.push(Object.assign({},copy(c),{id:'candidate-'+fingerprint+'-'+n+'-'+i,t:'body'}));const step=motifProposal?.motif.chainSteps.find(s=>s.unitIndex===i);sources.push(motifProposal?(step?{score:1,kind:'REGISTERED_CHAIN_NEXT',source:step.chainId,step:copy(step)}:{score:0,kind:'USER_SELECTED_SCORE_MOTIF',source:motifProposal.motif.sentenceId,evidence:'CREATIVE_SOURCE_ONLY'}):sourceScore(c.g,previousHeads,options.lexicon));});
      }
      for(let i=0;!provided&&i<count;i++){
        const available=bodies.filter(b=>(Analysis.expandRegion(b,profile)||[]).every(a=>!used.has(a)));if(!available.length)break;
        const r=available[Math.floor(random()*available.length)],entry=ranked[(n+i*13)%ranked.length],g=entry.g;
        (Analysis.expandRegion(r,profile)||[]).forEach(a=>used.add(a));
        const c={id:'candidate-'+fingerprint+'-'+n+'-'+i,t:'body',r,g};
        if(l>=2/3)c.attrs=[mods[Math.floor(random()*mods.length)]];
        if(l===1)c.post=[mods[Math.floor(random()*mods.length)]];
        units.push(c);sources.push(entry.source);
      }
      if(units.length!==count||!isTier(units,l)||Analysis.resolveAssignments(units,profile).conflicts.length){discarded.push({index:n,reason:'BODY_OR_TIER_UNSATISFIED'});continue;}
      const text=units.map(motifProposal?Motif.renderToken:unitText).join('，')+(granularity==='CLAUSE'?'，':'。'),equivalent=motifProposal?stable({text,sentenceMetadata:motifProposal.sentenceMetadata,units:units.map(Motif.bodyShape)}):text;if(seen.has(equivalent))continue;seen.add(equivalent);
      const sentence=Object.assign({},motifProposal?.sentenceMetadata||{},{id:'preview-'+fingerprint+'-'+n,units:granularity==='CLAUSE'?[...(score.draft?.units||[]),...units]:units}),nextScore=Object.assign({},score,{sentences:[...(score.sentences||[]),sentence],draft:{id:score.draft?.id||'draft',units:[],pending:null}}),next=project.score?Object.assign({},project,{score:nextScore}):nextScore;
      const preview=Analysis.analyzeAppended(base,next,analysisOptions),permission=Analysis.checkBudget(preview,d);
      if(!permission.allowed){discarded.push({index:n,reason:permission.reason});continue;}
      // A finite second step must remain feasible; no invented recovery is inserted.
      const repeat=Object.assign({},sentence,{id:sentence.id+'-repeat',units:sentence.units.map((c,i)=>Object.assign({},copy(c),{id:sentence.id+'-repeat-'+i}))}),lookScore=Object.assign({},nextScore,{sentences:nextScore.sentences.concat(repeat)}),lookahead=next.score?Object.assign({},next,{score:lookScore}):lookScore;
      const future=Analysis.analyzeAppended(preview,lookahead,analysisOptions),futurePermission=Analysis.checkBudget(future,d);
      if(!futurePermission.allowed){discarded.push({index:n,reason:'NO_FEASIBLE_HOLD_LOOKAHEAD:'+futurePermission.reason});continue;}
      const features=surpriseFeatures(Analysis.boundEndpoint(base,'upper'),Analysis.boundEndpoint(preview,'upper'),units,profile,recent);if(!features){discarded.push({index:n,reason:'UNKNOWN_SURPRISE_CONTEXT'});continue;}
      const futureIntervals=future.intervals.slice(base.intervals.length),denominator=preview.budget.capacity+preview.budget.maxOverdraft;
      if(!(denominator>0)){discarded.push({index:n,reason:'BUDGET_NORMALIZER_ZERO'});continue;}
      const target=(1-d)*(preview.budget.reserveTarget==null?.25:preview.budget.reserveTarget)-d*preview.budget.maxOverdraft*(preview.budget.overdraftTargetFraction==null?.75:preview.budget.overdraftTargetFraction);
      const fb=Math.max(0,1-futureIntervals.reduce((sum,v,h)=>{const fraction=(h+1)/futureIntervals.length,bases=base.balanceRange||[base.balance],ends=v.budget.endRange||[v.budget.end],worst=Math.max(...bases.flatMap(b=>ends.map(end=>Math.abs(end-((1-fraction)*b+fraction*target)))));return sum+worst/denominator;},0)/futureIntervals.length);
      const ft=sources.reduce((sum,s)=>sum+s.score,0)/sources.length,fu=1-Math.abs(features.value-u),rank=.40*fb+.25*fu+.20+.15*ft;
      candidates.push({id:'suggestion-'+fingerprint+'-'+n,mode,fingerprint,operation,granularity,units,clauses:units,text,rank,confidenceLabel:'数学条件筛选',tier:l,preview,previewIsDraft:granularity==='CLAUSE',permission,features:{budgetMatch:fb,surprise:features,tier:1,continuity:ft,score:rank},sources,...(motifProposal?{motif:copy(motifProposal.motif),sentenceMetadata:copy(motifProposal.sentenceMetadata)}:{}),proposedSourceIds:external&&Array.isArray(proposed.sourceIds)?proposed.sourceIds.filter(id=>typeof id==='string'&&(options.lexicon.chains||[]).some(c=>c.id===id)):[],lookahead:{steps:2,secondStep:'REPEAT_PROPOSED_ASSIGNMENT',minimumBudget:futurePermission.minimum,guarantee:'BOUNDED_SEARCH_ONLY'},reasons:[...(motifProposal?[motifProposal.motif.mode==='RETURN'?'所选旧句原样回返 · 用户创作来源':'所选旧句单主字沿登记链发展 · 用户创作来源']:[]),sources.some(s=>s.kind==='REGISTERED_CHAIN_NEXT')?'登记链的后续结构':sources.some(s=>s.kind==='SAME_DOMAIN')?'保持域内连续性':'登记字库的合法身体组合','两步预算检查通过；下一步可重复当前分配',l>=2/3?'质地正交模拟：修饰不另计能量':'按主字序位计算'],seed});
    }
    const selected=returnPool?candidates:selectCandidates(candidates,profile,options);selected.forEach(c=>c.rhetoric_tier=rhetoricTier);
    selected.forEach(c=>{if(c.preview.bounded){c.features.budgetMatchBound='CONSERVATIVE_ENCLOSURE_WITH_SHARED_PARAMETER_PERMISSION';c.reasons.push('共享振幅倍率全程一致；按最坏预算许可与保守匹配排序');}});
    return {mode,fingerprint,candidates:selected,reason:selected.length?null:motifPrepared?'NO_QUALIFIED_MOTIF_CANDIDATES':'NO_QUALIFIED_CANDIDATES',discarded,...(motifPrepared?{motif:copy(options.motif)}:{}),search:{profile:motifPrepared?'BOUNDED_SELECTED_MOTIF_V1':'BOUNDED_LOCAL_V1',width,generated:candidates.length,horizon:2,seed},parameters:{dissipation:d,surprise:u,ornateness:l,rhetoric_tier:rhetoricTier,avoidRisk:parameters.avoidRisk!==false}};
  }
  function generate(project,options){return generateInternal(project,options,false);}
  function evaluateCandidates(project,candidates,options){return generate(project,Object.assign({},options,{_externalProposals:Array.isArray(candidates)?candidates:[]}));}
  return {VERSION:'2.2.0',generate,evaluateCandidates,unitText,tier,isTier,stableFingerprint:value=>hash(stable(value))};
});
