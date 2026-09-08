/* A05 deterministic ordinal proxies. No measured physiology and no API calls. */
(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('../config/analysis-profiles.js'));
  else root.TriAxisAnalysis=factory(root.TriAxisProfiles);
})(typeof globalThis!=='undefined'?globalThis:this,function(Profiles){
  'use strict';
  const VERSION='2.0.0';
  // In-process snapshots are trusted only with an unchanged source prefix and config.
  // They never replace the complete returned history or its budget ledger.
   const continuationCache=new WeakMap();
   const boundedEndpoints=new WeakMap();
  const finite=x=>typeof x==='number'&&Number.isFinite(x);
   const copy=x=>JSON.parse(JSON.stringify(x));
   const frozenHistory=new WeakSet();
   function immutableHistory(value){if(!value||typeof value!=='object'||frozenHistory.has(value))return value;for(const child of Object.values(value))immutableHistory(child);Object.freeze(value);frozenHistory.add(value);return value;}
  const unknown=reason=>({energy:null,potential:null,head:null,arc:null,status:'UNKNOWN',reason});
  function profiles(){return Profiles||(typeof globalThis!=='undefined'&&globalThis.TriAxisProfiles);}
  function getProfile(options){return options.profile||profiles().getProfile();}
  function metric(value,status,coverage,reason,extra){return Object.assign({value:finite(value)?value:null,status:finite(value)?status:'UNKNOWN',coverage:coverage==null?1:coverage,reason:reason||null},extra||{});}
  function lookupGlyph(g,lexicon){
    const units=lexicon&&lexicon.units||lexicon||{},u=units[g];
    if(!u)return null;
    const ds=lexicon.domains||[],domain=ds.find(d=>d.n===(u.d||u.domain)||d.core===u.core)||u.domainRecord;
    if(!domain)return null;
    return {glyph:g,unit:u,domain,arc:domain.pol||domain.polarity,core:domain.core};
  }
  function ordinal(g,amplitude,lexicon){
    const x=lookupGlyph(g,lexicon);
    if(!x||!['YIN','YANG'].includes(x.arc)||x.domain.layer&&x.domain.layer!=='SPHERE')return unknown('NON_SPHERE_OR_UNKNOWN_GLYPH');
    if(!finite(amplitude)||amplitude<0||amplitude>1)return unknown('AMPLITUDE_UNASSIGNED');
    const d=x.domain,match=String(d.lat||'').match(/_(\d+)$/);
    const index=match?+match[1]:(x.arc==='YIN'?16-d.ord:d.ord-1),n=x.arc==='YIN'?16:9;
    if(!Number.isInteger(index)||index<0||index>=n)return unknown('INVALID_ARC_GRID');
    const p=(index+.5)/n;
    return {energy:amplitude*(x.arc==='YIN'?1-p:p),potential:amplitude*(x.arc==='YIN'?-p:p),head:g,arc:x.arc,domain:d.n,core:x.core,amplitude,status:'COMPLETE',model:'ORDINAL_MIDPOINT_V1'};
  }
  function expand(region,profile){
    const fn=profiles()&&profiles().expandRegion;
    if(typeof region==='string'&&region.endsWith('以外')){const base=expand(region.slice(0,-2),profile);return base?profile.atoms.map(a=>a.id).filter(id=>!base.includes(id)):null;}
    if(profile.selectors&&profile.selectors[region])return copy(profile.selectors[region]);
    return fn?fn(region):null;
  }
  function weightsFor(scope,profile){
    if(scope&&typeof scope==='object')return copy(scope);
    const atoms=scope==='HANDS'?expand('手',profile):expand(scope||profile.monitorScope||'全身',profile);
    if(!atoms||!atoms.length)throw new Error('Unknown monitor scope');
    const total=atoms.reduce((s,id)=>s+(profile.bodyWeights[id]||0),0);
    if(!(total>0))throw new Error('Monitor scope has no positive weights');
    return Object.fromEntries(atoms.map(id=>[id,(profile.bodyWeights[id]||0)/total]));
  }
  function aggregate(state,weights,status){
    let energy=0,potential=0,absolute=0,ec=0,pc=0;
    for(const [id,w]of Object.entries(weights)){if(w===0)continue;const v=state[id]||unknown('UNASSIGNED');if(finite(v.energy)){energy+=w*v.energy;ec+=w;}if(finite(v.potential)){potential+=w*v.potential;absolute+=w*Math.abs(v.potential);pc+=w;}}
    const fullE=Math.abs(ec-1)<1e-9,fullP=Math.abs(pc-1)<1e-9;
    return {energy:metric(fullE?energy:null,status,ec,fullE?null:'INCOMPLETE_ATOMIC_COVERAGE',{knownPartial:energy}),potential:metric(fullP?potential:null,status,pc,fullP?null:'INCOMPLETE_ATOMIC_COVERAGE',{knownPartial:potential}),absolutePotential:metric(fullP?absolute:null,status,pc,null,{knownPartial:absolute})};
  }
  function initialState(profile){
    const result={};for(const atom of profile.atoms){const v=profile.initialStates&&profile.initialStates[atom.id]||profile.initialState;
      result[atom.id]=v&&v.kind==='INACTIVE'?{energy:0,potential:0,head:null,arc:null,status:'CONDITIONAL',reason:'NAMED_INACTIVE_INITIAL_STATE'}:v&&finite(v.energy)&&finite(v.potential)?copy(v):unknown('INITIAL_STATE_UNASSIGNED');}
    return result;
  }
  function seconds(value,unit){return finite(value)?value*(unit==='ms'?.001:1):null;}
  function unitsOf(sentence){return sentence.units||sentence.clauses||[];}
   function compositionState(clause,profile,lexicon,simulated,factor){
     const baseAmp=finite(clause.amplitude)?clause.amplitude:profile.amplitude&&profile.amplitude.default,amp=finite(baseAmp)?baseAmp*(factor==null?1:factor):baseAmp;
     if(!finite(baseAmp)||baseAmp<0||baseAmp>1)return unknown('AMPLITUDE_UNASSIGNED');
    let value=ordinal(clause.g||clause.head,amp,lexicon);
    if(!finite(value.energy))return value;
    const mods=[...(clause.attrs||clause.pre||[]),...(clause.post||[])];
    if(mods.length){
      const model=clause.composition&&clause.composition.model||profile.composition&&profile.composition.defaultModel;
      if(model!=='TEXTURE_CONTEXT'||!(profile.composition.allowedModels||[]).includes(model))return unknown('UNRESOLVED_COMPOSITION');
      if(mods.some(m=>!lookupGlyph(typeof m==='string'?m:m.glyph||m.g,lexicon)))return unknown('UNKNOWN_MODIFIER');
      value.compositionModel=model;value.compositionSource=profile.composition.source;value.status='CONDITIONAL';
    }else if(simulated)value.status='CONDITIONAL';
    return value;
  }
  function resolvedAssignments(clauses,profile){
    const sets=clauses.map(c=>c.t==='operator'||c.t==='terminal'||c.obj?null:expand(c.r||c.body,profile));
    const assignments={},conflicts=[],unknownSelectors=[];
    sets.forEach((s,i)=>{if(!s&&!(clauses[i].t==='operator'||clauses[i].t==='terminal'||clauses[i].obj))unknownSelectors.push(i);});
    for(const atom of profile.atoms){const matches=sets.map((s,i)=>s&&s.includes(atom.id)?i:null).filter(i=>i!==null);if(!matches.length)continue;
      const narrow=matches.filter(i=>!matches.some(j=>i!==j&&sets[j].length<sets[i].length&&sets[j].every(a=>sets[i].includes(a))));
      if(narrow.length!==1)conflicts.push({atomId:atom.id,clauseIndices:narrow});else assignments[atom.id]=narrow[0];}
    return {assignments,conflicts,unknownSelectors,sets};
  }
  function validateConfig(profile,budget){
    const errors=[],w=Object.values(profile.bodyWeights||{});
    if(!w.length||w.some(n=>!finite(n)||n<0)||Math.abs(w.reduce((a,b)=>a+b,0)-1)>1e-9)errors.push('INVALID_BODY_WEIGHTS');
    for(const k of ['initial','capacity','maxOverdraft','kappa','lambdaV','lambdaP'])if(!finite(budget[k])||(k!=='initial'&&budget[k]<0))errors.push('INVALID_BUDGET_'+k);
    if(budget.initial>budget.capacity)errors.push('INITIAL_EXCEEDS_CAPACITY');
    return errors;
  }
  function analyze(project,options){
     options=options||{};const profile=getProfile(options),lexicon=options.lexicon||{},score=project.score||project,simulated=(options.timeMode||profile.timing.mode)==='SIMULATED_UNIT_STEP';
     if(profile.amplitude?.mode==='PROJECT_SHARED_GLOBAL_INTERVAL')return analyzeBounded(project,options,profile);
     const contextKey=JSON.stringify({profile,scope:options.scope,timeMode:options.timeMode,budget:options.budget,recoveryEvents:options.recoveryEvents,organizationValues:options.organizationValues,window:options.window,globalAmplitude:options._globalAmplitude});
    const candidateResume=options._resumeResult&&continuationCache.get(options._resumeResult),sourceSentences=score.sentences||[];
     const resume=candidateResume&&!candidateResume.issues.some(i=>String(i.code||i).startsWith('INVALID_RECOVERY'))&&candidateResume.contextKey===contextKey&&candidateResume.lexicon===lexicon&&sourceSentences.length>=candidateResume.sentenceCount&&JSON.stringify(sourceSentences.slice(0,candidateResume.sentenceCount))===candidateResume.sourcePrefix?candidateResume:null;
    const budget=Object.assign({},profile.budget,options.budget||{}),issues=validateConfig(profile,budget),status=simulated||profile.status==='SIMULATED'?'CONDITIONAL':'COMPLETE';
    const monitorWeights=weightsFor(options.scope||profile.monitorScope,profile),budgetWeights=profile.bodyWeights;
    let state=initialState(profile),previousState=copy(state),balance=budget.initial,t=0,segment=0,exited=false,previousInterval=null,budgetUnknown=issues.length>0,timeAnchorKnown=true;
    const intervals=[],recoveries=new Set(),epsilon=profile.numeric&&profile.numeric.epsilon||1e-10;
    const configErrors=issues.slice();
    const recoveryEvents=options.recoveryEvents||budget.recoveryEvents||[];
     const eventIds=new Set();for(const e of recoveryEvents){if(!e||typeof e.id!=='string'||!e.id||eventIds.has(e.id)||typeof(e.sentenceId||e.boundaryId)!=='string'||!finite(e.amount)||e.amount<0||typeof e.source!=='string'||!e.source||(e.at!=null&&(!finite(e.at)||e.at<0))){issues.push('INVALID_RECOVERY_EVENT');budgetUnknown=true;}if(e&&e.id)eventIds.add(e.id);}
     for(const e of recoveryEvents)if(e&&!sourceSentences.some(s=>s.id===(e.sentenceId||e.boundaryId))){issues.push('INVALID_RECOVERY_SENTENCE');budgetUnknown=true;}
    if(budget.recovery!=null&&budget.recovery!==0){issues.push('AUTOMATIC_RECOVERY_UNREGISTERED');budgetUnknown=true;}
    if(!simulated&&(budget.timeUnit||budget.unit||'step')!=='s')issues.push('SECONDS_BUDGET_PROFILE_REQUIRED');
    const secondsBudgetOK=simulated||(budget.timeUnit||budget.unit)==='s';
    if(resume){state=copy(resume.state);previousState=copy(resume.previousState);balance=resume.balance;t=resume.t;segment=resume.segment;exited=resume.exited;previousInterval=resume.previousInterval;budgetUnknown=resume.budgetUnknown;timeAnchorKnown=resume.timeAnchorKnown;issues.length=0;issues.push(...resume.issues);for(const i of resume.intervals)intervals.push(i);for(const id of resume.recoveries)recoveries.add(id);}
    function breakAll(reason){for(const a of profile.atoms)state[a.id]=unknown(reason);}
    function append(sentence,start,end,reason,newSegment,recoveryAt,sentenceDuration){
      const agg=aggregate(state,monitorWeights,status),all=aggregate(state,budgetWeights,status),delta=end-start;
      if(reason){agg.energy.reason=reason;agg.potential.reason=reason;}
      let variation=0,variationKnown=true;
      if(budget.lambdaV>0)for(const [id,w]of Object.entries(budgetWeights)){if(w===0)continue;const a=state[id],b=previousState[id];if(!finite(a.energy)||!finite(b.energy)){variationKnown=false;break;}variation+=w*Math.abs(a.energy-b.energy);}
      const organization=budget.peakOrganizationModel&&options.organizationValues&&options.organizationValues[sentence.id];
      const organizationKnown=finite(organization)&&organization>=0&&organization<=1;
      const coefficientsKnown=['kappa','lambdaV','lambdaP'].every(k=>finite(budget[k])&&budget[k]>=0)&&budget.parametersStatus!=='UNASSIGNED';
      let cost=null;if(delta>0&&coefficientsKnown&&finite(all.energy.value)&&variationKnown&&secondsBudgetOK&&(!budget.lambdaP||organizationKnown))cost=budget.kappa*(delta*all.energy.value+budget.lambdaV*variation+(budget.lambdaP?budget.lambdaP*delta*organization:0));
       const rec=[],opening=[];for(const e of recoveryEvents){if(!e||(e.sentenceId||e.boundaryId)!==sentence.id||recoveries.has(e.id))continue;const at=finite(e.at)?e.at:sentenceDuration,isOpening=at===0&&Math.abs(recoveryAt-delta)<=epsilon;if((Math.abs(at-recoveryAt)<=epsilon||isOpening)&&typeof e.id==='string'&&finite(e.amount)&&e.amount>=0&&e.source){(isOpening?opening:rec).push(e);recoveries.add(e.id);}}
       const recovery=rec.reduce((a,e)=>a+e.amount,0),openingRecovery=opening.reduce((a,e)=>a+e.amount,0),startBalance=budgetUnknown?null:balance,afterOpening=finite(startBalance)?Math.min(budget.capacity,startBalance+openingRecovery):null;
       let low=null;if(finite(cost)&&!budgetUnknown){low=afterOpening-cost;balance=Math.min(budget.capacity,low+recovery);}else{budgetUnknown=true;balance=null;}
       const energy=agg.energy.value,potential=agg.potential.value;
       const rate=timeAnchorKnown&&previousInterval&&!newSegment&&previousInterval.segment===segment&&finite(energy)&&finite(previousInterval.energy)&&start>previousInterval.t0? (energy-previousInterval.energy)/(start-previousInterval.t0):null;
       const potentialRate=timeAnchorKnown&&previousInterval&&!newSegment&&previousInterval.segment===segment&&finite(potential)&&finite(previousInterval.potential)&&start>previousInterval.t0?(potential-previousInterval.potential)/(start-previousInterval.t0):null;
      const item={id:sentence.id+':'+intervals.length,sentenceId:sentence.id,clauseIds:unitsOf(sentence).map(c=>c.id).filter(Boolean),segment,t0:timeAnchorKnown?start:null,t1:timeAnchorKnown?end:null,duration:delta,timeUnit:simulated?'step':'s',timeStatus:timeAnchorKnown?'ANCHORED':'UNKNOWN_POSITION',energy,potential:agg.potential.value,absolutePotential:agg.absolutePotential.value,coverage:agg.energy.coverage,knownPartial:agg.energy.knownPartial,metrics:agg,rate:metric(rate,status,rate===null?0:1,rate===null?'NO_CONTIGUOUS_PREVIOUS_SAMPLE':null),budget:{start:startBalance,low,end:balance,cost,recovery,recoveryIds:rec.map(e=>e.id),status:finite(balance)?status:'UNKNOWN',reason:!secondsBudgetOK?'SECONDS_BUDGET_PROFILE_REQUIRED':budgetUnknown?'INCOMPLETE_BUDGET_INPUT':null,scope:'WHOLE_BODY'},states:copy(state),status:finite(energy)?status:'UNKNOWN',reason:reason||null};
       item.potentialRate=metric(potentialRate,status,potentialRate===null?0:1,potentialRate===null?'NO_CONTIGUOUS_PREVIOUS_SAMPLE':null);
       item.budget.openingRecovery=openingRecovery;item.budget.afterOpeningRecovery=afterOpening;item.budget.recoveryIds.push(...opening.map(e=>e.id));
       intervals.push(item);previousInterval=item;previousState=copy(state);return item;
    }
    const sentences=score.sentences||[];
    for(let si=resume?resume.sentenceCount:0;si<sentences.length;si++){
       const sentence=sentences[si],clauses=unitsOf(sentence).map((c,ci)=>Object.assign({},c,{id:c.id||sentence.id+':c'+ci})),hasExit=clauses.some(c=>(c.g||c.head)==='∅'||c.op==='∅');
       if(hasExit&&recoveryEvents.some(e=>e&&(e.sentenceId||e.boundaryId)===sentence.id)){issues.push({sentenceId:sentence.id,code:'INVALID_RECOVERY_EXIT_BOUNDARY'});budgetUnknown=true;balance=null;}
      if(sentence.restart===true){segment++;exited=false;previousInterval=null;breakAll('RESTART_INITIAL_STATE_UNASSIGNED');if(sentence.initialStates)for(const [id,value]of Object.entries(sentence.initialStates))if(state[id])state[id]=copy(value);previousState=copy(state);}
      if(hasExit){segment++;exited=true;breakAll('GLOBAL_EXIT');intervals.push({id:sentence.id+':exit',sentenceId:sentence.id,clauseIds:clauses.map(c=>c.id),segment,t0:t,t1:t,duration:0,timeUnit:simulated?'step':'s',energy:null,potential:null,coverage:0,rate:metric(null,'UNKNOWN',0,'GLOBAL_EXIT'),budget:{start:balance,end:balance,low:balance,cost:0,recovery:0,status:finite(balance)?status:'UNKNOWN'},status:'NOT_APPLICABLE',reason:'GLOBAL_EXIT',states:copy(state)});previousInterval=null;continue;}
      const explicitDuration=seconds(sentence.duration,sentence.time_unit||'s');
      const inferredEnds=clauses.map(c=>{const length=seconds(c.duration,c.time_unit||'s'),start=c.start_offset==null?0:seconds(c.start_offset,c.time_unit||'s');return finite(length)&&length>0&&finite(start)&&start>=0?start+length:null;});
      const duration=simulated?profile.timing.unitDuration:finite(explicitDuration)?explicitDuration:inferredEnds.length&&inferredEnds.every(finite)?Math.max(...inferredEnds):null;
       const validDuration=finite(duration)&&duration>0;
       for(const e of recoveryEvents)if(e&&(e.sentenceId||e.boundaryId)===sentence.id&&(!validDuration||finite(e.at)&&e.at>duration+epsilon)){issues.push({sentenceId:sentence.id,eventId:e.id,code:'INVALID_RECOVERY_BOUNDARY'});budgetUnknown=true;}
      const resolved=resolvedAssignments(clauses,profile),formalIssue=sentence.valid===false||sentence.formalValid===false||resolved.conflicts.length||resolved.unknownSelectors.length;
      if(!validDuration){issues.push({sentenceId:sentence.id,code:'TIME_UNASSIGNED',scoreValid:!formalIssue});timeAnchorKnown=false;breakAll('TIME_UNASSIGNED');append(sentence,t,t,'TIME_UNASSIGNED',true,0);previousInterval=null;continue;}
      const boundaries=[0,duration],schedule=[];
      for(let ci=0;ci<clauses.length;ci++){
         const clause=clauses[ci],start=simulated?0:(seconds(clause.start_offset,clause.time_unit||'s')||0),length=simulated?duration:seconds(clause.duration,clause.time_unit||'s');
         const stop=finite(length)?start+length:duration;
         // An explicit sentence boundary anchors the sentence, never an unassigned local interval.
         if(!simulated&&!finite(length)){issues.push({sentenceId:sentence.id,clauseId:clause.id,code:'CLAUSE_TIME_UNASSIGNED'});schedule.push({ci,start,stop:duration,unknownDuration:true});if(start>0&&start<duration)boundaries.push(start);continue;}
        if(start<0||start>=duration||stop>duration+epsilon||stop<=start){issues.push({sentenceId:sentence.id,clauseId:clause.id,code:'INVALID_TIME_BOUNDARY'});schedule.push({ci,start:0,stop:duration,invalid:true});}
        else {schedule.push({ci,start,stop});boundaries.push(start,stop);}
      }
      for(const e of recoveryEvents)if(e&&(e.sentenceId||e.boundaryId)===sentence.id&&finite(e.at)&&e.at>0&&e.at<duration)boundaries.push(e.at);
      const times=Array.from(new Set(boundaries)).sort((a,b)=>a-b);
      const sentenceBase=t;
      for(let ti=0;ti<times.length-1;ti++){
        const local=times[ti],next=times[ti+1];let reason=null;
        if(exited){breakAll('EXPLICIT_RESTART_REQUIRED');reason='EXPLICIT_RESTART_REQUIRED';}
        else if(formalIssue){breakAll('FORMAL_CONFLICT');reason='FORMAL_CONFLICT';}
        else{
          const active=clauses.filter((c,i)=>{const s=schedule[i];return s.start<=local&&s.stop>local;}),activeResolution=resolvedAssignments(active,profile);
          for(const scheduled of schedule){const clause=clauses[scheduled.ci],activeIndex=active.indexOf(clause),targetAtoms=scheduled.start===local?Object.keys(activeResolution.assignments).filter(a=>activeResolution.assignments[a]===activeIndex):Object.keys(state).filter(a=>state[a].clauseId===clause.id);
            if(scheduled.stop===local&&local>0)for(const id of targetAtoms){const endpoint=clause.end_state;if(endpoint==='HOLD_PREVIOUS'){}else if(endpoint==='INACTIVE')state[id]={energy:0,potential:0,head:null,arc:null,status:'COMPLETE',reason:'PROJECT_ASSIGNED_INACTIVE'};else state[id]=unknown('TIMED_ENDPOINT_UNASSIGNED');}
             if(scheduled.start!==local)continue;
             if(scheduled.unknownDuration){for(const id of targetAtoms)state[id]=Object.assign(unknown('CLAUSE_TIME_UNASSIGNED'),{clauseId:clause.id});reason='CLAUSE_TIME_UNASSIGNED';continue;}
            if(scheduled.invalid){breakAll('INVALID_TIME_BOUNDARY');reason='INVALID_TIME_BOUNDARY';continue;}
            if(clause.t==='operator'){if(clause.op==='焦'||clause.operator==='焦')continue;breakAll('UNRESOLVED_CONTROL');reason='UNRESOLVED_CONTROL';continue;}
            if(clause.t==='terminal'||clause.obj){breakAll(clause.obj?'OBJECT_RELATION_UNRESOLVED':'UNRESOLVED_CONTROL');reason=clause.obj?'OBJECT_RELATION_UNRESOLVED':'UNRESOLVED_CONTROL';continue;}
             const value=compositionState(clause,profile,lexicon,simulated,options._globalAmplitude);for(const id of targetAtoms)state[id]=Object.assign({},value,{clauseId:clause.id,assigned:true});
          }
        }
        append(sentence,sentenceBase+local,sentenceBase+next,reason,ti===0&&previousInterval&&previousInterval.segment!==segment,next,duration);
      }
      t+=duration;
      if(!simulated)for(const scheduled of schedule){if(Math.abs(scheduled.stop-duration)>epsilon)continue;const c=clauses[scheduled.ci];if(!finite(c.duration))continue;for(const id of Object.keys(state)){if(state[id].clauseId!==c.id)continue;if(c.end_state==='HOLD_PREVIOUS')continue;if(c.end_state==='INACTIVE')state[id]={energy:0,potential:0,head:null,arc:null,status:'COMPLETE',reason:'PROJECT_ASSIGNED_INACTIVE'};else state[id]=unknown('TIMED_ENDPOINT_UNASSIGNED');previousState[id]=copy(state[id]);}}
      // Local terminal endpoints are deliberately unknown after their assigned interval.
      for(const id of Object.keys(state)){const value=state[id];if(['掉','炸'].includes(value.head)&&value.assigned){state[id]=unknown('TERMINAL_POST_STATE_UNASSIGNED');previousState[id]=copy(state[id]);}else if(value.assigned)delete value.assigned;}
    }
    const firstActive=intervals.find(i=>i.segment===segment&&i.duration>0&&finite(i.t0));
    const window=options.window||{start:firstActive?firstActive.t0:t,end:t,segment};
     function meanFor(key){
       let duration=0,knownDuration=0,sum=0;
       for(const i of intervals){if(window.segment!=null&&i.segment!==window.segment||!finite(i.t0)||!finite(i.t1))continue;const overlap=Math.max(0,Math.min(i.t1,window.end)-Math.max(i.t0,window.start));if(overlap<=0)continue;duration+=overlap;if(finite(i[key])){knownDuration+=overlap;sum+=overlap*i[key];}}
       const requestedDuration=finite(window.start)&&finite(window.end)?Math.max(0,window.end-window.start):0;
       const coverage=requestedDuration?knownDuration/requestedDuration:0,complete=requestedDuration>0&&Math.abs(duration-requestedDuration)<epsilon&&Math.abs(coverage-1)<epsilon&&!issues.some(i=>i.code==='TIME_UNASSIGNED');
       return metric(complete?sum/duration:null,status,coverage,complete?null:'INCOMPLETE_WINDOW',{knownPartialMean:knownDuration?sum/knownDuration:null,window:copy(window),duration,knownDuration});
     }
     const result={version:VERSION,profileId:profile.profile_id||profile.id,mode:simulated?'SIMULATED_UNIT_STEP':'PROJECT_ASSIGNED',scope:copy(options.scope||profile.monitorScope||'全身'),timelineComplete:timeAnchorKnown,intervals,mean:meanFor('energy'),potentialMean:meanFor('potential'),lastState:copy(state),balance:budgetUnknown?null:balance,minimumBudget:intervals.some(i=>!finite(i.budget.low))?null:Math.min(budget.initial,...intervals.map(i=>i.budget.low)),budget:copy(budget),issues:copy(issues),configErrors:copy(configErrors),draftExcluded:(score.draft&&score.draft.units||[]).length,scoreValidityIndependentOfTime:true};
     for(const i of intervals)immutableHistory(i);
     continuationCache.set(result,{contextKey,lexicon,sourcePrefix:JSON.stringify(sourceSentences),sentenceCount:sourceSentences.length,state:copy(state),previousState:copy(previousState),balance,t,segment,exited,previousInterval,budgetUnknown,timeAnchorKnown,issues:copy(issues),intervals:intervals.slice(),recoveries:[...recoveries]});
    return result;
  }
   function analyzeAppended(baseResult,project,options){return analyze(project,Object.assign({},options,{_resumeResult:baseResult}));}
   function analyzeDraft(project,options,baseResult){
     const score=project.score||project,draft=score.draft;if(!draft||!Array.isArray(draft.units)||!draft.units.length)return null;
     const provisional=Object.assign({},copy(draft),{id:(draft.id||'tail-draft')+':preview',units:copy(draft.units)});delete provisional.pending;
     const trialScore=Object.assign({},score,{sentences:[...(score.sentences||[]),provisional],draft:{units:[],pending:null}}),trial=project.score?Object.assign({},project,{score:trialScore}):trialScore;
     const result=analyzeAppended(baseResult,trial,options);result.previewKind='CONFIRMED_DRAFT';result.previewSentenceId=provisional.id;result.excludedPending=!!draft.pending;return result;
   }
   function selectedMean(intervals,key){
     if(intervals.some(i=>i.boundValues)){
       const k=key==='potential'?'potential':'energy',low=selectedMean(intervals.map(i=>Object.assign({},i,{boundValues:null,[k]:i.boundValues?.lower[k]??i[k]})),k),high=selectedMean(intervals.map(i=>Object.assign({},i,{boundValues:null,[k]:i.boundValues?.upper[k]??i[k]})),k),range=finite(low.value)&&finite(high.value)?[Math.min(low.value,high.value),Math.max(low.value,high.value)]:null;
       return Object.assign({},high,{value:range&&range[0]===range[1]?range[0]:null,range,status:range?'BOUNDED':'UNKNOWN'});
     }
     key=key==='potential'?'potential':'energy';const valid=intervals.filter(i=>finite(i.t0)&&finite(i.t1)&&i.t1>i.t0),windows=valid.map(i=>({start:i.t0,end:i.t1,segment:i.segment}));
     const duration=valid.reduce((s,i)=>s+i.t1-i.t0,0),known=valid.filter(i=>finite(i[key])),knownDuration=known.reduce((s,i)=>s+i.t1-i.t0,0),sum=known.reduce((s,i)=>s+(i.t1-i.t0)*i[key],0),anchored=intervals.every(i=>finite(i.t0)&&finite(i.t1));
     const complete=anchored&&duration>0&&Math.abs(knownDuration-duration)<1e-10,coverage=anchored&&duration?knownDuration/duration:0;
     return metric(complete?sum/duration:null,intervals.some(i=>i.status==='CONDITIONAL')?'CONDITIONAL':'COMPLETE',coverage,complete?null:'INCOMPLETE_SELECTED_WINDOW',{knownPartialMean:knownDuration?sum/knownDuration:null,windows,duration,knownDuration});
   }
   function boundEndpoint(result,end){return boundedEndpoints.get(result)?.[end==='lower'?'lower':'upper']||result;}
   function analyzeBounded(project,options,profile){
     const a=profile.amplitude,score=project.score||project,errors=[];
     if(typeof a.parameterId!=='string'||!a.parameterId.trim()||typeof a.source!=='string'||!a.source.trim()||!finite(a.lower)||!finite(a.upper)||a.lower<0||a.upper>1||a.lower>a.upper||!finite(a.default)||a.default<0||a.default>1)errors.push('INVALID_SHARED_AMPLITUDE_INTERVAL');
     const permittedInitial=s=>s&&(s.kind==='INACTIVE'&&s.energy===0&&s.potential===0||s.kind==='UNKNOWN'||s.energy===0&&s.potential===0);
     if(!permittedInitial(profile.initialState)||Object.values(profile.initialStates||{}).some(s=>!permittedInitial(s))||(score.sentences||[]).some(s=>s.restart&&Object.values(s.initialStates||{}).some(v=>!permittedInitial(v))))errors.push('UNSUPPORTED_BOUND_INITIAL_STATE');
     if(profile.composition?.defaultModel!=='TEXTURE_CONTEXT')errors.push('UNSUPPORTED_BOUND_COMPOSITION');
     const scalarProfile=copy(profile);scalarProfile.amplitude={mode:'SIMULATED_CONSTANT',default:errors.length?null:a.default};
     if(errors.length){scalarProfile.initialState={kind:'UNKNOWN',energy:null,potential:null};scalarProfile.initialStates={};const invalid=analyze(project,Object.assign({},options,{profile:scalarProfile,_resumeResult:null}));invalid.bounded=true;invalid.boundError=errors[0];invalid.parameter=copy(a);invalid.balance=null;invalid.minimumBudget=null;invalid.issues.push(...errors);return invalid;}
     const saved=boundedEndpoints.get(options._resumeResult),run=value=>analyze(project,Object.assign({},options,{profile:scalarProfile,_globalAmplitude:value,_resumeResult:saved?.[value===a.lower?'lower':'upper']}));
     const lower=run(a.lower),upper=a.upper===a.lower?lower:run(a.upper),result=Object.assign({},upper,{intervals:[],lastState:copy(upper.lastState),issues:copy(upper.issues),configErrors:copy(upper.configErrors),budget:copy(upper.budget)});
     // Scalar endpoints prove prefix identity only after validating the source and full context.
     // Reuse their already merged, read-only history; always retain it in the returned timeline.
     let mergedPrefix=0;
     if(saved&&saved.parameter===JSON.stringify(a)&&saved.mergedIntervals){
       const limit=Math.min(saved.mergedIntervals.length,lower.intervals.length,upper.intervals.length);
       while(mergedPrefix<limit&&lower.intervals[mergedPrefix]===saved.lower.intervals[mergedPrefix]&&upper.intervals[mergedPrefix]===saved.upper.intervals[mergedPrefix])mergedPrefix++;
       result.intervals.push(...saved.mergedIntervals.slice(0,mergedPrefix));
     }
     function range(x,y){return finite(x)&&finite(y)?[Math.min(x,y),Math.max(x,y)]:null;}
     function scalar(x,y){const r=range(x,y);return r&&Math.abs(r[1]-r[0])<1e-12?r[0]:null;}
     function mergeMetric(x,y){const r=range(x?.value,y?.value),merged=Object.assign({},y,{value:scalar(x?.value,y?.value),range:r,status:r?'BOUNDED':'UNKNOWN',reason:r?null:y?.reason||'INCOMPLETE_BOUND_INPUT'});for(const key of ['knownPartial','knownPartialMean'])if(x&&key in x||y&&key in y){merged[key+'Range']=range(x?.[key],y?.[key]);merged[key]=scalar(x?.[key],y?.[key]);}return merged;}
     result.bounded=true;result.boundModel='SHARED_GLOBAL_AMPLITUDE_MULTIPLIER_V1';result.parameter=copy(a);result.boundProof='NONNEGATIVE_SHARED_SCALING_AND_MONOTONE_BUDGET';result.profileId=profile.profile_id;
     result.mean=mergeMetric(lower.mean,upper.mean);result.potentialMean=mergeMetric(lower.potentialMean,upper.potentialMean);
     for(const [id,s]of Object.entries(result.lastState)){const lo=lower.lastState[id],hi=upper.lastState[id];s.energyRange=range(lo.energy,hi.energy);s.potentialRange=range(lo.potential,hi.potential);s.energy=scalar(lo.energy,hi.energy);s.potential=scalar(lo.potential,hi.potential);if(s.energyRange)s.status='BOUNDED';}
     for(let n=mergedPrefix;n<upper.intervals.length;n++){const lo=lower.intervals[n],hi=upper.intervals[n],i=copy(hi);
       i.boundValues={parameterId:a.parameterId,lower:{energy:lo.energy,potential:lo.potential,rate:lo.rate?.value??null,potentialRate:lo.potentialRate?.value??null},upper:{energy:hi.energy,potential:hi.potential,rate:hi.rate?.value??null,potentialRate:hi.potentialRate?.value??null}};
       for(const key of ['energy','potential','absolutePotential']){i[key+'Range']=range(lo[key],hi[key]);i[key]=scalar(lo[key],hi[key]);}
       i.knownPartialRange=range(lo.knownPartial,hi.knownPartial);i.knownPartial=scalar(lo.knownPartial,hi.knownPartial);
       for(const key of ['energy','potential','absolutePotential'])if(i.metrics)i.metrics[key]=mergeMetric(lo.metrics?.[key],hi.metrics?.[key]);
       i.rate=mergeMetric(lo.rate,hi.rate);i.potentialRate=mergeMetric(lo.potentialRate,hi.potentialRate);if(i.energyRange)i.status='BOUNDED';
       for(const key of ['start','low','end','cost','afterOpeningRecovery']){i.budget[key+'Range']=range(lo.budget[key],hi.budget[key]);i.budget[key]=scalar(lo.budget[key],hi.budget[key]);}if(i.budget.lowRange)i.budget.status='BOUNDED';
       for(const [id,s]of Object.entries(i.states||{})){const l=lo.states[id],h=hi.states[id];s.energyRange=range(l.energy,h.energy);s.potentialRange=range(l.potential,h.potential);s.energy=scalar(l.energy,h.energy);s.potential=scalar(l.potential,h.potential);if(s.energyRange)s.status='BOUNDED';}
       result.intervals.push(immutableHistory(i));
     }
     result.balanceRange=range(lower.balance,upper.balance);result.minimumBudgetRange=range(lower.minimumBudget,upper.minimumBudget);result.balance=scalar(lower.balance,upper.balance);result.minimumBudget=scalar(lower.minimumBudget,upper.minimumBudget);boundedEndpoints.set(result,{lower,upper,parameter:JSON.stringify(a),mergedIntervals:result.intervals.slice()});return result;
   }
   function checkBudget(result,dissipation){
     if(result.boundError)return {allowed:false,reason:result.boundError,floor:null};
     const d=Math.max(0,Math.min(1,finite(dissipation)?dissipation:0)),epsilon=1e-10,floor=-d*result.budget.maxOverdraft;
     const lows=[result.budget.initial,...result.intervals.map(i=>result.bounded?i.budget.lowRange?.[0]:i.budget.low)];
    if(lows.some(x=>!finite(x)))return {allowed:false,reason:'BUDGET_UNKNOWN',floor};
     const minimum=Math.min(...lows);return {allowed:minimum>=floor-epsilon,reason:minimum>=floor-epsilon?null:'BUDGET_FLOOR_EXCEEDED',floor,minimum, ...(result.bounded?{bound:'WORST_SHARED_PARAMETER',parameterId:result.parameter.parameterId}: {})};
   }
   return {VERSION,analyze,analyzeAppended,analyzeDraft,selectedMean,boundEndpoint,ordinal,lookupGlyph,aggregate,weightsFor,expandRegion:expand,resolveAssignments:resolvedAssignments,checkBudget,initialState};
});
