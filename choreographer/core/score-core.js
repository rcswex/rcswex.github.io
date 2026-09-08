/* Shared score/project core. No DOM, network, model, or platform dependencies. */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.TriAxisScoreCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var FORMAT = 'tri-axis-score-project', VERSION = 1, MAX_PROJECT_BYTES = 16*1024*1024, counter = 0;
  var REGIONS = ['全身','上半身','下半身','双手','双脚','头','面部','颈','肩带','胸','上背','腰','骨盆','上臂','前臂','手','大腿','小腿','脚','躯干','臂','腿','目光'];
  var SIDED = ['手','上臂','前臂','大腿','小腿','脚','臂','腿'];
  var TERMINALS = ['∅','空','停','息','寂','收','乱','蓄'];
  var OPERATORS = ['象','情','感','焦'];
  var TIMING_KEYS = ['duration','start_offset','time_unit'];
  var own = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
  var object = function (x) { return x !== null && typeof x === 'object' && !Array.isArray(x); };

  function CoreError(code, message, details) {
    this.name = 'ScoreCoreError'; this.code = code; this.message = message;
    this.details = details || []; if (Error.captureStackTrace) Error.captureStackTrace(this, CoreError);
  }
  CoreError.prototype = Object.create(Error.prototype);
  CoreError.prototype.constructor = CoreError;
  function fail(code, message, details) { throw new CoreError(code, message, details); }
  function define(o, k, v) { Object.defineProperty(o, k, {value:v, enumerable:true, configurable:true, writable:true}); }
  function jsonProblems(value) {
    var errors = [], stack = new Set();
    function visit(x, path, depth) {
      if (depth > 120) { errors.push({path:path, code:'JSON_DEPTH', message:'工程嵌套过深'}); return; }
      if (x === null || typeof x === 'string' || typeof x === 'boolean') return;
      if (typeof x === 'number' && Number.isFinite(x)) return;
      if (typeof x !== 'object') { errors.push({path:path, code:'NON_JSON_VALUE', message:'仅接受无损JSON值'}); return; }
      if (stack.has(x)) { errors.push({path:path, code:'JSON_CYCLE', message:'不能保存循环引用'}); return; }
      if (Object.getOwnPropertySymbols(x).length) { errors.push({path:path, code:'NON_JSON_SYMBOL_KEY', message:'不能静默丢弃Symbol字段'}); return; }
      var proto = Object.getPrototypeOf(x);
      if (!Array.isArray(x) && proto !== null && proto !== Object.prototype) {
        // Plain objects from another JS realm remain plain; Date/Map/class instances do not.
        if (Object.prototype.toString.call(x) !== '[object Object]' || !proto || Object.getPrototypeOf(proto) !== null) {
          errors.push({path:path, code:'NON_JSON_OBJECT', message:'不能静默转换非JSON对象'}); return;
        }
      }
      stack.add(x);
      if (Array.isArray(x)) {
        for (var i=0;i<x.length;i++) { var item=Object.getOwnPropertyDescriptor(x,String(i));if (!item) errors.push({path:path+'['+i+']',code:'SPARSE_ARRAY',message:'不能保存稀疏数组'});else if(!own(item,'value'))errors.push({path:path+'['+i+']',code:'JSON_ACCESSOR',message:'不能保存访问器'});else visit(item.value,path+'['+i+']',depth+1); }
        if (Object.keys(x).some(function (k) { return !/^(0|[1-9]\d*)$/.test(k) || Number(k)>=x.length; })) errors.push({path:path,code:'ARRAY_METADATA',message:'数组附加字段须保存为对象元数据'});
      } else Object.keys(x).forEach(function (k) { var d=Object.getOwnPropertyDescriptor(x,k); if (!d || !own(d,'value')) errors.push({path:path+'.'+k,code:'JSON_ACCESSOR',message:'不能保存访问器'}); else visit(d.value,path+'.'+k,depth+1); });
      stack.delete(x);
    }
    visit(value,'$',0); return errors;
  }
  function clone(value) { var e=jsonProblems(value); if(e.length) fail('INVALID_JSON_VALUE','工程含不能无损保存的值',e); return JSON.parse(JSON.stringify(value)); }
  function stableStringify(value) {
    var e=jsonProblems(value); if(e.length) fail('INVALID_JSON_VALUE','不能规范化非JSON值',e);
    function stable(x) { if (x===null || typeof x!=='object') return JSON.stringify(x); if(Array.isArray(x)) return '['+x.map(stable).join(',')+']'; return '{'+Object.keys(x).sort().map(function(k){return JSON.stringify(k)+':'+stable(x[k]);}).join(',')+'}'; }
    return stable(value);
  }
  function id(prefix, options) {
    if (options && options.idFactory) { var custom=options.idFactory(prefix); if(typeof custom!=='string'||!custom) fail('INVALID_ID_FACTORY','idFactory必须返回非空字符串'); return custom; }
    var g=typeof globalThis!=='undefined'?globalThis:{};
    return prefix+'_'+(g.crypto&&typeof g.crypto.randomUUID==='function'?g.crypto.randomUUID():Date.now().toString(36)+'_'+(++counter).toString(36)+'_'+Math.random().toString(36).slice(2));
  }
  function canonRegion(r) { return typeof r==='string' && r.charAt(0)==='双'?r.slice(1):r; }
  function bodySelectors() {
    var all=REGIONS.concat(SIDED.flatMap(function(r){return ['左'+r,'右'+r,'双'+r];}));
    return Array.from(new Set(all)).sort(function(a,b){return b.length-a.length || a.localeCompare(b);});
  }
  function isBodySelector(r) { return typeof r==='string' && (bodySelectors().includes(r) || (r.endsWith('以外') && bodySelectors().includes(r.slice(0,-2)))); }
  function tokenType(t) { return t.t || 'body'; }
  function tokenKey(t) { if(tokenType(t)==='operator'||tokenType(t)==='terminal') return 'N:'+tokenType(t)+':'+(t.op||'')+':'+t.g; return t.obj&&canonRegion(t.r||'全身')==='全身'?'O:'+t.obj:'B:'+canonRegion(t.r||'全身'); }
  function lexicon(options) {
    var d=options&&(options.dictionary||options.lexicon); if(!d)return null;
    if(Array.isArray(d))return {glyphs:new Set(d),units:null,ops:null};
    if(d instanceof Set)return {glyphs:d,units:null,ops:null};
    var units=d.units||d;
    return {glyphs:new Set(Object.keys(units)),units:units,ops:d.ops||null};
  }
  function validationIssue(list,path,code,message) { list.push({path:path,code:code,message:message}); }
  function validateTiming(value,path,errors) {
    path=path||'$';errors=errors||[];
    if(!object(value)){validationIssue(errors,path,'INVALID_TIMING_TARGET','时间字段须附在对象上');return errors;}
    if(own(value,'duration')&&value.duration!==null&&!(typeof value.duration==='number'&&Number.isFinite(value.duration)&&value.duration>0)) validationIssue(errors,path+'.duration','INVALID_DURATION','时长若填写，必须是有限正数');
    if(own(value,'start_offset')&&value.start_offset!==null&&!(typeof value.start_offset==='number'&&Number.isFinite(value.start_offset)&&value.start_offset>=0)) validationIssue(errors,path+'.start_offset','INVALID_START_OFFSET','开始偏移若填写，必须是有限非负数');
    if(own(value,'time_unit')&&value.time_unit!==null&&!['s','ms'].includes(value.time_unit)) validationIssue(errors,path+'.time_unit','INVALID_TIME_UNIT','仅接受s或ms；未标单位的数值API字段以秒为单位');
    return errors;
  }
  function validateProject(project, options) {
    options=options||{};
    var errors=jsonProblems(project), issues=[], warnings=[], ids=new Set(), dict=lexicon(options);
    if(errors.length)return {ok:false,formatValid:false,formValid:false,errors:errors,formalIssues:issues,warnings:warnings};
    function bad(path,code,message){validationIssue(errors,path,code,message);}
    function formal(path,code,message){validationIssue(issues,path,code,message);}
    function checkId(value,path){if(typeof value!=='string'||!value.trim())bad(path,'MISSING_ID','需要稳定的非空ID');else if(ids.has(value))bad(path,'DUPLICATE_ID','工程内ID必须唯一');else ids.add(value);}
    function token(t,path,pending){
      if(!object(t)){bad(path,'INVALID_TOKEN','单位必须为对象');return;}
      var initialErrors=errors.length;
      checkId(t.id,path+'.id'); validateTiming(t,path,errors);
      var type=tokenType(t);
      if(!['body','operator','terminal'].includes(type)){bad(path+'.t','UNSUPPORTED_TOKEN_TYPE','无法解释此单位类型，未丢弃原记录');return;}
      if(!(pending&&(t.g==null||t.g===''))&&(typeof t.g!=='string'||!t.g))bad(path+'.g','MISSING_GLYPH','已确认单位需要主字或控制参数');
      ['attrs','post'].forEach(function(k){if(own(t,k)&&(!Array.isArray(t[k])||t[k].some(function(g){return typeof g!=='string'||!g;})))bad(path+'.'+k,'INVALID_MODIFIERS','修饰须为非空字素字符串数组');});
      if(own(t,'simu')&&typeof t.simu!=='boolean')bad(path+'.simu','INVALID_SIMULTANEITY','simu必须为布尔值');
      if(own(t,'obj')&&t.obj!==null&&(typeof t.obj!=='string'||!t.obj))bad(path+'.obj','INVALID_OBJECT','对象须为非空名称或null');
      ['op','parameterKind'].forEach(function(k){if(own(t,k)&&t[k]!==null&&typeof t[k]!=='string')bad(path+'.'+k,'INVALID_CONTROL_FIELD','控制入口和参数类型须为字符串');});
      if(errors.length!==initialErrors)return;
      if(type==='body'){
        if(own(t,'r')&&(typeof t.r!=='string'||!t.r))bad(path+'.r','INVALID_REGION','部位须为非空字符串');
        if(errors.length!==initialErrors)return;
        if(!isBodySelector(t.r||'全身'))formal(path+'.r','UNKNOWN_BODY_SELECTOR','部位未登记，需明确其本体解释');
        if((t.attrs||[]).length>2)formal(path+'.attrs','TOO_MANY_PRE_MODIFIERS','现行手写前置定语最多两个字素');
        if((t.post||[]).length>1)formal(path+'.post','TOO_MANY_POST_MODIFIERS','现行后置最多一个字素');
        var gs=[].concat(t.attrs||[],t.g||[],t.post||[]);
        if(new Set(gs).size!==gs.length)formal(path,'REPEATED_GLYPH_IN_UNIT','同一单位不重复同字素');
        if(t.obj&&canonRegion(t.r||'全身')==='全身'&&(t.attrs||[]).length)formal(path,'OBJECT_PRE_MODIFIER_CONFLICT','省略部位的对象单位不支持前置定语');
        if(dict)gs.forEach(function(g){if(!dict.glyphs.has(g))formal(path,'UNKNOWN_GLYPH','字素不在提供的词典中：'+g);});
      } else {
        if(t.r||t.obj||t.simu||(t.attrs||[]).length||(t.post||[]).length)formal(path,'CONTROL_HAS_BODY_FIELDS','算符和裸终止不附加身体或修饰');
        if(type==='terminal'){
          if(!TERMINALS.includes(t.g))formal(path+'.g','UNKNOWN_TERMINAL','不是现行八个裸控制资源');
          if(t.parameterKind!=null)formal(path+'.parameterKind','TERMINAL_PARAMETER_KIND','终止不使用算符参数类型');
        }else{
          if(!OPERATORS.includes(t.op))formal(path+'.op','UNKNOWN_OPERATOR','算符入口未登记');
          if(!['glyph','body'].includes(t.parameterKind))formal(path+'.parameterKind','INVALID_PARAMETER_KIND','算符须声明glyph或body参数类型');
          if(t.parameterKind==='body'&&(t.op!=='焦'||!isBodySelector(t.g)||t.g.endsWith('以外')))formal(path,'INVALID_BODY_FOCUS','身体参数只可用于登记焦点部位');
          if(t.parameterKind==='glyph'&&dict){
            if(!dict.glyphs.has(t.g))formal(path+'.g','UNKNOWN_OPERATOR_GLYPH','算符参数不在提供词典中');
            else if(dict.ops&&dict.ops[t.op]&&dict.units[t.g]&&dict.ops[t.op].ref!==dict.units[t.g].d)formal(path,'OPERATOR_DOMAIN_MISMATCH','算符与参数原域不匹配');
          }
        }
      }
    }
    function group(units,path){
      if(!Array.isArray(units)){bad(path,'INVALID_UNIT_LIST','单位列表必须是数组');return;}
      var keys=new Set(); units.forEach(function(t,i){var before=errors.length;token(t,path+'['+i+']',false);if(errors.length!==before||!object(t)||!t.g)return;var k=tokenKey(t);if(keys.has(k))formal(path+'['+i+']','DUPLICATE_ALLOCATION','同句重复部位、对象或控制；保留原记录等待整理');keys.add(k);});
    }
    if(!object(project)){bad('$','INVALID_PROJECT','工程必须为对象');return {ok:false,formatValid:false,formValid:false,errors:errors,formalIssues:issues,warnings:warnings};}
    if(project.format!==FORMAT)bad('$.format','UNSUPPORTED_FORMAT','不是三轴舞谱工程格式');
    if(project.format_version!==VERSION)bad('$.format_version','UNSUPPORTED_VERSION','当前只读取格式版本1；不降格或丢弃较新字段');
    checkId(project.project_id,'$.project_id');
    if(!Number.isSafeInteger(project.revision)||project.revision<0)bad('$.revision','INVALID_REVISION','修订号必须为非负安全整数');
    ['settings','materials','extensions'].forEach(function(k){if(!object(project[k]))bad('$.'+k,'INVALID_PROJECT_SECTION',k+'必须为对象');});
    if(object(project.materials)&&own(project.materials,'translationWorkspace')&&project.materials.translationWorkspace!==null){
      var workspace=project.materials.translationWorkspace,wp='$.materials.translationWorkspace';
      if(!object(workspace))bad(wp,'INVALID_TRANSLATION_WORKSPACE','翻译工作区必须为对象或null');
      else if(own(workspace,'visualTimelines')&&workspace.visualTimelines!==null){
        if(!Array.isArray(workspace.visualTimelines))bad(wp+'.visualTimelines','INVALID_VISUAL_TIMELINES','视觉事件稿列表必须为数组');
        else{var timelineIds=new Set();workspace.visualTimelines.forEach(function(t,i){
          var tp=wp+'.visualTimelines['+i+']';
          if(!object(t)){bad(tp,'INVALID_VISUAL_TIMELINE','视觉事件稿必须为对象');return;}
          if(typeof t.timeline_id!=='string'||!t.timeline_id.trim())bad(tp+'.timeline_id','INVALID_VISUAL_TIMELINE_ID','视觉事件稿需要非空标识');
          else if(timelineIds.has(t.timeline_id))bad(tp+'.timeline_id','DUPLICATE_VISUAL_TIMELINE_ID','视觉事件稿标识不能重复');
          else timelineIds.add(t.timeline_id);
          ['frames','tracks','events'].forEach(function(k){
            if(!Array.isArray(t[k]))bad(tp+'.'+k,'INVALID_VISUAL_TIMELINE_LIST','视觉事件稿的'+k+'必须为数组');
            else t[k].forEach(function(row,j){if(!object(row))bad(tp+'.'+k+'['+j+']','INVALID_VISUAL_TIMELINE_RECORD','视觉事件记录必须为对象');});
          });
        });}
      }
    }
    if(!object(project.score))bad('$.score','INVALID_SCORE','score必须为对象');
    else{
      if(!Array.isArray(project.score.sentences))bad('$.score.sentences','INVALID_SENTENCES','sentences必须为数组');
      else project.score.sentences.forEach(function(s,i){var p='$.score.sentences['+i+']';if(!object(s)){bad(p,'INVALID_SENTENCE','句必须为对象');return;}checkId(s.id,p+'.id');validateTiming(s,p,errors);group(s.units,p+'.units');if(Array.isArray(s.units)&&!s.units.length)formal(p,'EMPTY_SENTENCE','完整句不能为空');});
      if(!object(project.score.draft))bad('$.score.draft','INVALID_DRAFT','draft必须为对象');
      else{checkId(project.score.draft.id,'$.score.draft.id');group(project.score.draft.units,'$.score.draft.units');if(project.score.draft.pending!==null)token(project.score.draft.pending,'$.score.draft.pending',true);}
    }
    if(!dict)warnings.push({code:'MEMBERSHIP_NOT_CHECKED',message:'未提供词典；未声称已经核验正式字库成员'});
    return {ok:errors.length===0,formatValid:errors.length===0,formValid:errors.length===0&&issues.length===0,errors:errors,formalIssues:issues,warnings:warnings};
  }
  function assertProject(p,options){var v=validateProject(p,options);if(!v.ok)fail('INVALID_PROJECT','工程格式不合法，未提交',v.errors);if(options&&options.requireFormValid&&!v.formValid)fail('INVALID_SCORE_FORM','舞谱仍有待解决的句法或身体问题',v.formalIssues);return v;}
  function assignIds(p, options){
    if(object(p.score)&&Array.isArray(p.score.sentences)){p.score.sentences.forEach(function(s){if(object(s)){if(!s.id)s.id=id('s',options);if(Array.isArray(s.units))s.units.forEach(function(t){if(object(t)&&!t.id)t.id=id('u',options);});}});var d=p.score.draft;if(object(d)){if(!d.id)d.id=id('d',options);if(Array.isArray(d.units))d.units.forEach(function(t){if(object(t)&&!t.id)t.id=id('u',options);});if(object(d.pending)&&!d.pending.id)d.pending.id=id('u',options);}}
    return p;
  }
  function createProject(options){
    options=options||{};
    var p={format:FORMAT,format_version:VERSION,project_id:options.projectId||id('p',options),revision:0,score:{sentences:[],draft:{id:id('d',options),units:[],pending:null}},settings:clone(options.settings||{}),materials:{objects:[],chainDraft:[],savedChainDrafts:[],userTags:{},stars:{}},extensions:{}};
    return p;
  }
  function withoutId(t){var o=clone(t);delete o.id;return o;}
  function cloneLegacyToken(raw){
    // The old terminal picker explicitly sets these two inapplicable fields to
    // undefined. Treat that documented legacy shape as absence, while preserving
    // strict rejection of unknown undefined fields and all other non-JSON values.
    var kind=Object.getOwnPropertyDescriptor(raw,'t'),terminal=kind&&own(kind,'value')&&kind.value==='terminal';
    var errors=jsonProblems(raw).filter(function(e){return !(terminal&&e.code==='NON_JSON_VALUE'&&['$.op','$.parameterKind'].includes(e.path)&&raw[e.path.slice(2)]===undefined);});
    if(errors.length)fail('INVALID_JSON_VALUE','旧单位含不能无损保存的值',errors);
    return JSON.parse(JSON.stringify(raw));
  }
  function contentKey(p){var c=clone(p);delete c.revision;return stableStringify(c);}
  function newRevision(n){if(!Number.isSafeInteger(n)||n>=Number.MAX_SAFE_INTEGER)fail('REVISION_EXHAUSTED','修订号不能再增加');return n+1;}
  function fromLegacyState(state, options){
    options=options||{};if(!object(state))fail('INVALID_LEGACY_STATE','旧舞谱状态必须为对象');
    var previous=options.previousProject||null;
    if(previous)assertProject(previous);
    var p=previous?clone(previous):createProject(options), oldSent=previous?previous.score.sentences:[], oldTokens=new Map(), byShape=new Map(), usedTokenIds=new Set(), usedSentIds=new Set(), tokenAttachments=[], sentenceAttachments=[];
    function index(t){oldTokens.set(t.id,t);var k=stableStringify(withoutId(t));if(!byShape.has(k))byShape.set(k,[]);byShape.get(k).push(t.id);}
    if(previous){oldSent.forEach(function(s){s.units.forEach(index);});previous.score.draft.units.forEach(index);if(previous.score.draft.pending)index(previous.score.draft.pending);}
    function importToken(raw){
      if(!object(raw))fail('INVALID_LEGACY_TOKEN','旧单位必须是对象');
      var t=cloneLegacyToken(raw);
      if(!t.id){var candidates=byShape.get(stableStringify(t))||[];t.id=candidates.find(function(k){return !usedTokenIds.has(k);})||id('u',options);}
      if(usedTokenIds.has(t.id))fail('DUPLICATE_ID','旧状态包含重复单位ID：'+t.id);
      usedTokenIds.add(t.id);tokenAttachments.push({raw:raw,id:t.id});return t;
    }
    var groups=own(state,'scoreUnits')?state.scoreUnits:oldSent.map(function(s){var units=clone(s.units);Object.defineProperty(units,'_triAxisSentenceId',{value:s.id,configurable:true,writable:true});return units;});
    if(!Array.isArray(groups))fail('INVALID_LEGACY_SENTENCES','scoreUnits必须为数组');
    var incoming=groups.map(function(group){if(!Array.isArray(group))fail('INVALID_LEGACY_SENTENCE','旧句必须是单位数组');return {raw:group,units:group.map(importToken)};});
    var oldById=new Map(oldSent.map(function(s){return [s.id,s];}));
    var owners=new Map();oldSent.forEach(function(s){s.units.forEach(function(t){owners.set(t.id,s.id);});});
    function chooseSentence(g,i){
      var marked=g.raw._triAxisSentenceId;
      if(typeof marked==='string'&&!usedSentIds.has(marked))return marked;
      var counts=new Map();g.units.forEach(function(t){var owner=owners.get(t.id);if(owner&&!usedSentIds.has(owner))counts.set(owner,(counts.get(owner)||0)+1);});
      var best=Array.from(counts).sort(function(a,b){return b[1]-a[1]||oldSent.findIndex(function(s){return s.id===a[0];})-oldSent.findIndex(function(s){return s.id===b[0];});});
      if(best.length)return best[0][0];
      var sidecar=Array.isArray(state.scoreSentenceIds)&&state.scoreSentenceIds.length===groups.length?state.scoreSentenceIds[i]:null;
      if(typeof sidecar==='string'&&!usedSentIds.has(sidecar)&&(!previous||oldById.has(sidecar)))return sidecar;
      return id('s',options);
    }
    var timing=object(state.scoreSentenceTiming)?state.scoreSentenceTiming:{};
    p.score.sentences=incoming.map(function(g,i){
      var sid=chooseSentence(g,i);usedSentIds.add(sid);var s=oldById.has(sid)?clone(oldById.get(sid)):{id:sid};
      if(own(timing,sid)){
        if(timing[sid]===null)TIMING_KEYS.forEach(function(k){delete s[k];});
        // A present sidecar object is a complete metadata snapshot. In particular,
        // {} restores the original absence of duration after the first timed edit.
        else if(object(timing[sid])){s={id:sid};Object.keys(timing[sid]).forEach(function(k){if(k!=='id'&&k!=='units')define(s,k,clone(timing[sid][k]));});}
        else fail('INVALID_SENTENCE_METADATA','句元数据必须为对象或null');
      }
      s.units=g.units;
      sentenceAttachments.push({raw:g.raw,id:sid});
      return s;
    });
    var cur=own(state,'scoreCur')?state.scoreCur:(previous?clone(previous.score.draft.units):[]);
    if(!Array.isArray(cur))fail('INVALID_LEGACY_DRAFT','scoreCur必须为数组');
    var pending=own(state,'scorePend')?state.scorePend:(previous?previous.score.draft.pending:null);
    p.score.draft.units=cur.map(importToken);p.score.draft.pending=pending==null?null:importToken(own(state,'scorePend')?pending:clone(pending));
    if(typeof state.scoreDraftId==='string')p.score.draft.id=state.scoreDraftId;
    var map={scoreObjs:'objects',draft:'chainDraft',drafts:'savedChainDrafts',userTags:'userTags',stars:'stars',transText:'translationText',translationWorkspace:'translationWorkspace'};
    Object.keys(map).forEach(function(k){if(own(state,k))define(p.materials,map[k],clone(state[k]));});
    if(own(state,'lib'))p.settings.library=state.lib;
    if(own(state,'scoreRandomRhetoric')){p.settings.random=p.settings.random||{};p.settings.random.rhetoric=state.scoreRandomRhetoric;}
    if(own(state,'scoreRandomAvoidRisk')){p.settings.random=p.settings.random||{};p.settings.random.avoidRisk=state.scoreRandomAvoidRisk;}
    if(own(state,'scoreCursor')){p.editor=p.editor||{};p.editor.cursor=clone(state.scoreCursor);}
    if(options.settings)Object.keys(options.settings).forEach(function(k){define(p.settings,k,clone(options.settings[k]));});
    assertProject(p,options);
    if(previous)p.revision=contentKey(p)===contentKey(previous)?previous.revision:newRevision(previous.revision);
    if(options.attachIds){
      // Preflight all writes so a rejected legacy import cannot leave half-assigned IDs.
      var writes=tokenAttachments.map(function(a){return {raw:a.raw,key:'id',value:a.id,enumerable:true};}).concat(sentenceAttachments.map(function(a){return {raw:a.raw,key:'_triAxisSentenceId',value:a.id,enumerable:false};}));
      writes.push({raw:state,key:'scoreSentenceIds',value:p.score.sentences.map(function(s){return s.id;}),enumerable:true},{raw:state,key:'scoreDraftId',value:p.score.draft.id,enumerable:true},{raw:state,key:'scoreSentenceTiming',value:sentenceMetadata(p),enumerable:true});
      writes.forEach(function(w){var d=Object.getOwnPropertyDescriptor(w.raw,w.key);if(d?(!own(d,'value')||(!d.configurable&&(!d.writable||d.enumerable!==w.enumerable))):!Object.isExtensible(w.raw))fail('READ_ONLY_LEGACY_STATE','旧状态不可写；请使用attachIds:false读取');});
      writes.forEach(function(w){var d=Object.getOwnPropertyDescriptor(w.raw,w.key);if(d&&!d.configurable)w.raw[w.key]=w.value;else Object.defineProperty(w.raw,w.key,{value:w.value,enumerable:w.enumerable,configurable:true,writable:true});});
    }
    return p;
  }
  function reconcileLegacyState(state,previous,options){return fromLegacyState(state,Object.assign({},options||{},{previousProject:previous,attachIds:!(options&&options.attachIds===false)}));}
  function sentenceMetadata(p){var out={};p.score.sentences.forEach(function(s){var meta=clone(s);delete meta.id;delete meta.units;define(out,s.id,meta);});return out;}
  function toLegacyState(project,options){
    assertProject(project);options=options||{};
    function outToken(t){return options.includeIds===false?withoutId(t):clone(t);}
    var state={scoreUnits:project.score.sentences.map(function(s){var group=s.units.map(outToken);Object.defineProperty(group,'_triAxisSentenceId',{value:s.id,enumerable:false,configurable:true,writable:true});return group;}),scoreCur:project.score.draft.units.map(outToken),scorePend:project.score.draft.pending?outToken(project.score.draft.pending):null,scoreSentenceIds:project.score.sentences.map(function(s){return s.id;}),scoreSentenceTiming:sentenceMetadata(project),scoreDraftId:project.score.draft.id};
    var map={objects:'scoreObjs',chainDraft:'draft',savedChainDrafts:'drafts',userTags:'userTags',stars:'stars',translationText:'transText',translationWorkspace:'translationWorkspace'};
    // This is a complete replacement adapter, not a partial patch into whichever
    // project happened to be open. Absence has its own defaults; unknown metadata
    // stays in the project and is preserved by reconciliation with that project.
    var materialDefaults={objects:[],chainDraft:[],savedChainDrafts:[],userTags:{},stars:{},translationText:'',translationWorkspace:{}};
    Object.keys(map).forEach(function(k){define(state,map[k],clone(own(project.materials,k)?project.materials[k]:materialDefaults[k]));});
    state.lib=own(project.settings,'library')?project.settings.library:'D100';
    state.scoreRandomRhetoric=project.settings.random&&own(project.settings.random,'rhetoric')?project.settings.random.rhetoric:0;
    state.scoreRandomAvoidRisk=project.settings.random&&own(project.settings.random,'avoidRisk')?project.settings.random.avoidRisk:true;
    state.scoreCursor=project.editor&&own(project.editor,'cursor')?project.editor.cursor:null;
    return state;
  }
  function durationSeconds(t,key){var v=t[key];return typeof v==='number'?v/(t.time_unit==='ms'?1000:1):null;}
  function renderToken(t,options){
    options=options||{};var type=tokenType(t), text;
    if(type==='operator')text='【'+t.op+'：'+t.g+'】';
    else if(type==='terminal')text=t.g;
    else{
      var attrs=t.attrs||[],r=t.r||'全身',omit=t.obj&&canonRegion(r)==='全身',part=omit?'':r;
      var head=attrs.length===1?attrs[0]+part:part+(attrs.length?'（'+attrs.join('')+'）':'');
      text=(t.simu?'同时':'')+head+(t.obj?'对'+t.obj:'')+(t.g||'')+(t.post||[]).join('');
    }
    if(options.includeTiming!==false){var duration=durationSeconds(t,'duration'),offset=durationSeconds(t,'start_offset');if(duration!==null)text+=' '+String(duration)+'s';if(options.includeStartOffset===true&&offset!==null)text+=' @'+String(offset)+'s';}
    return text;
  }
  function renderText(project,options){
    assertProject(project);options=options||{};
    var s=project.score.sentences.map(function(sentence){return sentence.units.map(function(t){return renderToken(t,options);}).join('，')+'。';}).join('');
    if(options.includeDraft!==false){var d=project.score.draft;if(d.units.length)s+=d.units.map(function(t){return renderToken(t,options);}).join('，')+'，';if(d.pending)s+=renderToken(d.pending,options);}
    return s;
  }
  function textExport(project,options){
    var notes=[];
    project.score.sentences.forEach(function(s){if(Object.keys(s).some(function(k){return k!=='id'&&k!=='units';}))notes.push({code:'SENTENCE_METADATA_IN_PROJECT_ONLY',sentence_id:s.id,message:'显式句长及句元数据保留在工程中；正文不私造句长符号'});});
    if(!(options&&options.includeStartOffset===true)){var tokens=project.score.sentences.flatMap(function(s){return s.units;}).concat(project.score.draft.units,project.score.draft.pending?[project.score.draft.pending]:[]);tokens.forEach(function(t){if(durationSeconds(t,'start_offset')!==null)notes.push({code:'START_OFFSET_IN_PROJECT_ONLY',unit_id:t.id,message:'起点偏移默认只保留在工程中；正文仅显示已指定秒数'});});}
    return {text:renderText(project,options),lossless:false,notes:notes,project_format_required:true};
  }
  function glyphSequence(text,dict){
    if(!text)return [];
    var words=dict?Array.from(dict.glyphs).sort(function(a,b){return b.length-a.length||a.localeCompare(b);}):['漂亮'];
    var out=[],at=0;
    while(at<text.length){var found=words.find(function(g){return text.slice(at,at+g.length)===g;});if(!found){if(dict)return null;found=Array.from(text.slice(at))[0];}out.push(found);at+=found.length;}
    return out;
  }
  function parseClause(source,options){
    var text=source.trim(),timing={},dict=lexicon(options),simu=false;
    var offset=/\s*@\s*([+-]?(?:\d+(?:\.\d+)?|\.\d+))\s*(ms|s|毫秒|秒)\s*$/i.exec(text);
    if(offset){timing.start_offset=Number(offset[1])/(offset[2].toLowerCase()==='ms'||offset[2]==='毫秒'?1000:1);text=text.slice(0,offset.index).trim();}
    var duration=/\s*([+-]?(?:\d+(?:\.\d+)?|\.\d+))\s*(ms|s|毫秒|秒)\s*$/i.exec(text);
    if(duration){timing.duration=Number(duration[1])/(duration[2].toLowerCase()==='ms'||duration[2]==='毫秒'?1000:1);text=text.slice(0,duration.index).trim();}
    if(text.startsWith('同时')){simu=true;text=text.slice(2).trim();}
    var m=/^【([象情感焦])[:：]([^【】]+)】$/.exec(text);
    if(m)return Object.assign({t:'operator',op:m[1],g:m[2].trim(),parameterKind:m[1]==='焦'&&isBodySelector(m[2].trim())&&!m[2].trim().endsWith('以外')?'body':'glyph'},simu?{simu:true}:{},timing);
    if(TERMINALS.includes(text))return Object.assign({t:'terminal',g:text},simu?{simu:true}:{},timing);
    // Emphasized head glyph brackets are presentation only; operator brackets were handled first.
    text=text.replace(/【([^【】]+)】/g,'$1');
    var selectors=bodySelectors();selectors=selectors.concat(selectors.map(function(r){return r+'以外';})).sort(function(a,b){return b.length-a.length||a.localeCompare(b);});
    var candidates=[];
    function action(after, attrs, r){
      var bracket=/^[（(]([^（）()]+)[）)]/.exec(after);
      if(bracket){if(attrs.length)return;attrs=glyphSequence(bracket[1],dict);if(!attrs)return;after=after.slice(bracket[0].length);}
      function add(obj,rest){var gs=glyphSequence(rest,dict);if(gs&&gs.length>=1&&gs.length<=2)candidates.push({t:'body',r:r,obj:obj,attrs:attrs,g:gs[0],post:gs.slice(1),simu:simu});}
      if(after.startsWith('对')){
        var body=after.slice(1),names=(options.objects||[]).slice().sort(function(a,b){return b.length-a.length;});
        if(names.length){names.forEach(function(name){if(body.startsWith(name))add(name,body.slice(name.length));});}
        else{var chars=Array.from(body);for(var j=1;j<chars.length;j++)add(chars.slice(0,j).join(''),chars.slice(j).join(''));}
      }else add(null,after);
    }
    if(text.startsWith('对'))action(text,[],'全身');
    selectors.forEach(function(r){var start=0,index;while((index=text.indexOf(r,start))!==-1){var attrs=glyphSequence(text.slice(0,index),dict);if(attrs&&attrs.length<=2)action(text.slice(index+r.length),attrs,r);start=index+1;}});
    // A longer valid body selector wins over its own suffix, not over different semantic parses.
    var unique=new Map();candidates.forEach(function(c){if(c.attrs.length<=2)unique.set(stableStringify(c),c);});candidates=Array.from(unique.values());
    if(!candidates.length)fail('UNPARSEABLE_CLAUSE','无法按受控舞谱语法解析：'+source);
    candidates.sort(function(a,b){return b.r.length-a.r.length;});
    var best=candidates.filter(function(c){return c.r.length===candidates[0].r.length;});
    if(best.length!==1)fail('AMBIGUOUS_CLAUSE','分句存在多个合法解释，请补充对象或结构：'+source,best);
    return Object.assign(best[0],timing);
  }
  function parseText(text,options){
    options=options||{};if(typeof text!=='string')fail('INVALID_TEXT','舞谱文本必须为字符串');
    var p=createProject(options),clauses=[],buf='',stack=[],errors=[];
    function finish(delimiter,index){
      if(!buf.trim()){if(delimiter)errors.push({code:'EMPTY_CLAUSE',at:index,message:'标点前缺少单位'});return;}
      try{var t=parseClause(buf,options);t.id=id('u',options);clauses.push(t);}catch(e){errors.push({code:e.code||'PARSE_ERROR',at:index,message:e.message,details:e.details||[]});}
      buf='';if(delimiter==='。'){p.score.sentences.push({id:id('s',options),units:clauses});clauses=[];}
    }
    Array.from(text).forEach(function(ch,index){
      if('【（('.includes(ch)){stack.push(ch);buf+=ch;return;}
      if('】）)'.includes(ch)){var expected={'】':'【','）':'（',')':'('}[ch];if(stack.pop()!==expected)errors.push({code:'UNBALANCED_BRACKET',at:index,message:'括号不配对'});buf+=ch;return;}
      if(!stack.length&&(ch==='，'||ch==='。'||ch===',')){finish(ch===','?'，':ch,index);return;}
      if(!stack.length&&/\s/.test(ch)&&!buf.trim())return;buf+=ch;
    });
    if(stack.length)errors.push({code:'UNBALANCED_BRACKET',at:text.length,message:'括号未结束'});
    if(buf.trim())finish('',text.length);
    p.score.draft.units=clauses;
    var v=validateProject(p,options);errors=errors.concat(v.errors);
    return {ok:errors.length===0&&v.formValid,project:errors.length?null:p,errors:errors,formalIssues:v.formalIssues,warnings:v.warnings,source_text:text};
  }
  function utf8ByteLength(text){
    if(typeof text!=='string')fail('INVALID_TEXT','字节长度计算需要字符串');
    var bytes=0;for(var i=0;i<text.length;i++){var n=text.charCodeAt(i);if(n<0x80)bytes++;else if(n<0x800)bytes+=2;else if(n>=0xD800&&n<=0xDBFF&&i+1<text.length&&text.charCodeAt(i+1)>=0xDC00&&text.charCodeAt(i+1)<=0xDFFF){bytes+=4;i++;}else bytes+=3;}return bytes;
  }
  function projectSizeLimit(options){
    var max=options&&own(options,'maxBytes')?options.maxBytes:MAX_PROJECT_BYTES;
    if(!Number.isSafeInteger(max)||max<=0||max>MAX_PROJECT_BYTES)fail('INVALID_SIZE_LIMIT','工程正文上限须为1—16777216之间的整数字节数');
    return max;
  }
  function checkProjectSize(text,max){var bytes=utf8ByteLength(text);if(bytes>max)fail('PROJECT_TOO_LARGE','工程JSON正文超过UTF-8字节限制，未保存或载入',[{code:'PROJECT_TOO_LARGE',bytes:bytes,maxBytes:max}]);}
  function serialize(project,options){var max=projectSizeLimit(options);assertProject(project,options);var text=JSON.stringify(project,null,options&&own(options,'space')?options.space:2);checkProjectSize(text,max);return text;}
  function deserialize(text,options){
    if(typeof text!=='string')fail('INVALID_SERIALIZED_PROJECT','工程内容必须为JSON文本');
    var max=projectSizeLimit(options);
    // Legacy downloadText prefixes UTF-8 exports with one BOM; it is not JSON data.
    if(text.charCodeAt(0)===0xFEFF)text=text.slice(1);
    checkProjectSize(text,max);
    var p;try{p=JSON.parse(text);}catch(e){fail('INVALID_JSON','工程JSON无法解析：'+e.message);}
    assertProject(p,options);return p;
  }
  // Small synchronous SHA-256 keeps context fingerprints identical in browsers and Node.
  function sha256(text){
    var bytes=[];for(var ch of text){var n=ch.codePointAt(0);if(n<128)bytes.push(n);else if(n<2048)bytes.push(192|(n>>6),128|(n&63));else if(n<65536)bytes.push(224|(n>>12),128|((n>>6)&63),128|(n&63));else bytes.push(240|(n>>18),128|((n>>12)&63),128|((n>>6)&63),128|(n&63));}
    var bitLength=bytes.length*8;bytes.push(128);while(bytes.length%64!==56)bytes.push(0);for(var i=7;i>=0;i--)bytes.push(i>=4?Math.floor(bitLength/Math.pow(2,i*8))&255:(bitLength>>>i*8)&255);
    var h=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
    var k=[0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
    function rr(v,n){return (v>>>n)|(v<<(32-n));}
    for(var off=0;off<bytes.length;off+=64){var w=new Array(64);for(i=0;i<16;i++)w[i]=(bytes[off+i*4]<<24)|(bytes[off+i*4+1]<<16)|(bytes[off+i*4+2]<<8)|bytes[off+i*4+3];for(i=16;i<64;i++){var s0=rr(w[i-15],7)^rr(w[i-15],18)^(w[i-15]>>>3),s1=rr(w[i-2],17)^rr(w[i-2],19)^(w[i-2]>>>10);w[i]=(w[i-16]+s0+w[i-7]+s1)|0;}var a=h[0],b=h[1],c=h[2],d=h[3],e=h[4],f=h[5],g=h[6],v=h[7];for(i=0;i<64;i++){var t1=(v+(rr(e,6)^rr(e,11)^rr(e,25))+((e&f)^(~e&g))+k[i]+w[i])|0,t2=((rr(a,2)^rr(a,13)^rr(a,22))+((a&b)^(a&c)^(b&c)))|0;v=g;g=f;f=e;e=(d+t1)|0;d=c;c=b;b=a;a=(t1+t2)|0;}h=[h[0]+a,h[1]+b,h[2]+c,h[3]+d,h[4]+e,h[5]+f,h[6]+g,h[7]+v].map(function(n){return n|0;});}
    return h.map(function(n){return (n>>>0).toString(16).padStart(8,'0');}).join('');
  }
  function fingerprint(project,context){assertProject(project);return 'tasc1:'+sha256(stableStringify({project:project,context:context||{}}));}
  function createStore(project,options){
    options=options||{};assertProject(project,options);var current=clone(project),past=[],future=[],busy=false,limit=options.historyLimit==null?100:options.historyLimit;
    if(!Number.isInteger(limit)||limit<1)fail('INVALID_HISTORY_LIMIT','历史容量必须是正整数');
    function state(){return {project:clone(current),canUndo:!!past.length,canRedo:!!future.length,undoCount:past.length,redoCount:future.length};}
    function transaction(label,mutator,guard){
      if(busy)fail('REENTRANT_TRANSACTION','事务不能嵌套');if(typeof mutator!=='function')fail('INVALID_TRANSACTION','事务需要同步修改函数');guard=guard||{};
      if(guard.expectedRevision!=null&&guard.expectedRevision!==current.revision)fail('STALE_REVISION','作品已改变，旧操作未提交');
      if(guard.expectedFingerprint&&guard.expectedFingerprint!==fingerprint(current,guard.context))fail('STALE_CONTEXT','配置或模式已改变，旧操作未提交');
      busy=true;try{var next=clone(current),returned=mutator(next);if(returned&&typeof returned.then==='function')fail('ASYNC_TRANSACTION','异步工作必须在事务之前完成');if(returned!==undefined)next=returned;next=assignIds(clone(next),options);if(next.project_id!==current.project_id||next.format!==FORMAT||next.format_version!==VERSION)fail('PROJECT_ID_CHANGED','普通事务不能替换工程身份');next.revision=current.revision;assertProject(next,options);if(contentKey(next)===contentKey(current))return Object.assign({changed:false},state());var before=clone(current);next.revision=newRevision(current.revision);past.push({label:String(label||'编辑'),project:before});if(past.length>limit)past.shift();future=[];current=next;return Object.assign({changed:true},state());}finally{busy=false;}
    }
    function replay(from,to){if(busy)fail('REENTRANT_TRANSACTION','事务中不能撤销');if(!from.length)return Object.assign({changed:false},state());var step=from[from.length-1],next=clone(step.project);next.revision=newRevision(current.revision);assertProject(next,options);from.pop();to.push({label:step.label,project:clone(current)});current=next;return Object.assign({changed:true,label:step.label},state());}
    return {getProject:function(){return clone(current);},getState:state,transaction:transaction,undo:function(){return replay(past,future);},redo:function(){return replay(future,past);},fingerprint:function(context){return fingerprint(current,context);},serialize:function(){return serialize(current);},reconcileLegacyState:function(s,opts){var next=reconcileLegacyState(s,current,Object.assign({},options,opts||{}));return transaction('旧编辑器修改',function(){return next;});}};
  }
  return Object.freeze({FORMAT:FORMAT,FORMAT_VERSION:VERSION,MAX_PROJECT_BYTES:MAX_PROJECT_BYTES,version:'2.2.0-core.1',CoreError:CoreError,createProject:createProject,fromLegacyState:fromLegacyState,reconcileLegacyState:reconcileLegacyState,toLegacyState:toLegacyState,validateProject:validateProject,validateTiming:validateTiming,parseText:parseText,renderToken:renderToken,renderText:renderText,textExport:textExport,serialize:serialize,deserialize:deserialize,utf8ByteLength:utf8ByteLength,createStore:createStore,fingerprint:fingerprint,stableStringify:stableStringify,clone:clone,canonRegion:canonRegion,bodySelectors:bodySelectors,tokenKey:tokenKey,durationSeconds:durationSeconds});
});
