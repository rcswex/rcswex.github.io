(function(){
'use strict';
const Core=globalThis.TriAxisScoreCore,API=globalThis.TriAxisAPI,Profiles=globalThis.TriAxisProfiles;
if(!Core||!API||!Profiles){console.error('v2 core modules are missing');return;}
const clone=x=>JSON.parse(JSON.stringify(x)),escape=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const defaults={monitorEnabled:false,timeMode:'SIMULATED_UNIT_STEP',scope:'全身',metric:'energy',selectionStats:false,showMean:true,showRate:true,budget:Profiles.getProfile().budget,amplitudeInterval:{enabled:false,lower:null,upper:null},generation:{mode:'MATH_ONLY',granularity:'SENTENCE',dissipation:0,surprise:1/3,ornateness:0,avoidRisk:true,maxRepairs:0,intent:''},api:{endpoint:'',model:'',jsonMode:false,tokenParameter:'max_completion_tokens',maxTokens:4096,timeoutMs:60000}};
const V={settings:clone(defaults),startupObjects:clone(S.scoreObjs||[]),project:null,epoch:0,projectReadEpoch:0,job:null,candidates:[],preview:null,monitor:null,lastContent:'',savedContent:'',saveTimer:null,recovery:null,status:'',apiKey:'',apiTested:false};
const $=id=>document.getElementById(id);
function notify(message,error){V.status=message;let el=$('v2-app-status');if(!el){el=document.createElement('div');el.id='v2-app-status';el.className='v2-toast';el.setAttribute('role','status');document.body.appendChild(el);}el.textContent=message;el.classList.toggle('v2-error',!!error);el.hidden=false;clearTimeout(V.noticeTimer);V.noticeTimer=setTimeout(()=>{el.hidden=true;},8000);}
function invalidate(){V.epoch++;if(V.job){V.job.abort();V.job=null;}V.candidates=[];V.preview=null;invalidateMonitor();if(globalThis.TriAxisApp)globalThis.TriAxisTranslationUI?.invalidate?.(globalThis.TriAxisApp);}
function contentSignature(){return JSON.stringify({u:S.scoreUnits,c:S.scoreCur,p:S.scorePend,cursor:S.scoreCursor,t:S.scoreSentenceTiming,d:S.draft,ds:S.drafts,o:S.scoreObjs,tags:S.userTags,stars:S.stars,trans:S.transText,translationWorkspace:S.translationWorkspace,lib:S.lib,r:S.scoreRandomRhetoric,risk:S.scoreRandomAvoidRisk,settings:V.settings,project:V.project});}
// A successful import is reusable only while every observed input is unchanged.
// Descriptors distinguish absent/undefined, sparse arrays, accessors, read-only
// attachment targets and the non-enumerable sentence ID. Never invoke getters
// just to decide whether validation may be skipped. Unsafe shapes fall through
// to the original Core validator, including the documented terminal exception.
const syncFields=['scoreUnits','scoreCur','scorePend','scoreCursor','scoreSentenceTiming','scoreSentenceIds','scoreDraftId','scoreObjs','draft','drafts','userTags','stars','transText','translationWorkspace','lib','scoreRandomRhetoric','scoreRandomAvoidRisk'];
let syncCache=null;
function syncSnapshot(value,keys,prototypes=new Map(),stack=new Set(),depth=0,prototypeValue=false){
 if(depth>120)throw Error('uncacheable depth');
 if(value===null||typeof value!=='object'){if(typeof value==='symbol'||typeof value==='function'&&(!prototypeValue||!Function.prototype.toString.call(value).includes('[native code]')))throw Error('uncacheable value');return {scalar:value};}
 if(stack.has(value))throw Error('uncacheable cycle');stack.add(value);
 const proto=Object.getPrototypeOf(value),array=Array.isArray(value);
 if(!array&&proto!==null&&Object.getPrototypeOf(proto)!==null)throw Error('uncacheable object');
 const out={proto,array,extensible:Object.isExtensible(value),keys:keys||Reflect.ownKeys(value),properties:[]};
 // Prototypes are shared, so inspect each once per complete snapshot/check.
 if(proto&&!prototypes.has(proto)){prototypes.set(proto,null);prototypes.set(proto,syncSnapshot(proto,Reflect.ownKeys(proto),prototypes,stack,depth+1,true));}
 for(const key of out.keys){const d=Object.getOwnPropertyDescriptor(value,key);if(!d){out.properties.push(null);continue;}if(!Object.prototype.hasOwnProperty.call(d,'value')){if(prototypeValue&&key==='__proto__'){out.properties.push({enumerable:d.enumerable,configurable:d.configurable,get:d.get,set:d.set});continue;}throw Error('uncacheable accessor');}out.properties.push({enumerable:d.enumerable,configurable:d.configurable,writable:d.writable,value:syncSnapshot(d.value,undefined,prototypes,stack,depth+1,prototypeValue)});}
 stack.delete(value);return out;
}
function matchesSyncSnapshot(value,snapshot,keys,checked=new Set(),depth=0,prototypeValue=false){
 if(depth>120)return false;
 if(Object.prototype.hasOwnProperty.call(snapshot,'scalar'))return Object.is(value,snapshot.scalar);
 if(value===null||typeof value!=='object'||Object.getPrototypeOf(value)!==snapshot.proto||Array.isArray(value)!==snapshot.array||Object.isExtensible(value)!==snapshot.extensible)return false;
 const actual=keys||Reflect.ownKeys(value);if(actual.length!==snapshot.keys.length||actual.some((key,i)=>key!==snapshot.keys[i]))return false;
 if(snapshot.proto&&!checked.has(snapshot.proto)){checked.add(snapshot.proto);const p=syncCache.prototypes.get(snapshot.proto);if(!p||!matchesSyncSnapshot(snapshot.proto,p,undefined,checked,depth+1,true))return false;}
 for(let i=0;i<actual.length;i++){const d=Object.getOwnPropertyDescriptor(value,actual[i]),saved=snapshot.properties[i];if(!d){if(saved)return false;continue;}if(!saved||d.enumerable!==saved.enumerable||d.configurable!==saved.configurable)return false;if(!Object.prototype.hasOwnProperty.call(saved,'value')){if(Object.prototype.hasOwnProperty.call(d,'value')||d.get!==saved.get||d.set!==saved.set)return false;continue;}if(!Object.prototype.hasOwnProperty.call(d,'value')||d.writable!==saved.writable||!matchesSyncSnapshot(d.value,saved.value,undefined,checked,depth+1,prototypeValue))return false;}
 return true;
}
function rememberSync(){
 try{const prototypes=new Map(),legacy=syncSnapshot(S,syncFields,prototypes),settings=syncSnapshot(V.settings,undefined,prototypes),project=syncSnapshot(V.project,undefined,prototypes);syncCache={legacy,settings,project,prototypes};}catch(_){syncCache=null;}
}
function canReuseSync(){
 if(!syncCache||V.syncError)return false;
 try{const checked=new Set();return matchesSyncSnapshot(S,syncCache.legacy,syncFields,checked)&&matchesSyncSnapshot(V.settings,syncCache.settings,undefined,checked)&&matchesSyncSnapshot(V.project,syncCache.project,undefined,checked);}catch(_){return false;}
}
function sync(persist=true){
 if(canReuseSync())return V.project;
 const before=V.lastContent;
  try{V.project=Core.reconcileLegacyState(S,V.project,{attachIds:true,settings:{v2:Core.clone(V.settings)}});V.syncError=null;}catch(e){syncCache=null;V.syncError=e.message;invalidate();notify('当前修改尚未保存：'+e.message,true);return null;}
  const current=contentSignature();V.lastContent=current;
  rememberSync();
 if(before&&before!==current){invalidate();if(persist)scheduleSave();}
 return V.project;
}
function saveNow(){
  if(V.syncError){const label=$('sessionstatus');if(label)label.textContent='当前修改未保存，请先修正';return false;}
 if(V.savedContent===V.lastContent)return true;
 try{const data=Core.serialize(V.project),key='triaxis.v2.autosave.'+V.project.project_id;localStorage.setItem(key,data);localStorage.setItem('triaxis.v2.latest',key);V.savedContent=V.lastContent;const label=$('sessionstatus');if(label)label.textContent='已保存到本机浏览器';}
 catch(e){const label=$('sessionstatus');if(label)label.textContent='本机保存失败，请下载工程';return false;}return true;
}
function scheduleSave(){clearTimeout(V.saveTimer);V.saveTimer=setTimeout(saveNow,350);}
function publicSettings(value=V.settings){const settings=Core.clone(value);settings.api=API.publicConfig(settings.api||{});return settings;}
function commitSettings(fn,label){
 try{if(typeof fn!=='function')throw Error('设置修改需要同步操作');const next=publicSettings(),result=fn(next);if(result===false)return false;if(result&&typeof result.then==='function')throw Error('设置修改不能包含异步操作');const clean=publicSettings(next);if(Core.stableStringify(clean)===Core.stableStringify(publicSettings()))return true;return commitLegacy(()=>{if(Core.stableStringify(clean.api)!==Core.stableStringify(publicSettings().api)){V.apiTestController?.abort();V.apiTested=false;}if(clean.api.endpoint!==V.settings.api?.endpoint)V.apiKey='';V.settings=clean;},label||'已修改设置，可撤销');}
 catch(error){notify(error.message,true);return false;}
}
function commitLegacy(fn,label){
  if(!sync(false))return false;const old=scoreSnap(),h=S.scoreHist.slice(),redo=S.scoreRedo.slice(),previous=V.project,selection=clone(S.scoreSel??null),anchor=clone(S.scoreAnchor??null),oldSettings=V.settings,oldKey=V.apiKey,oldTested=V.apiTested,oldLastContent=V.lastContent,oldSavedContent=V.savedContent,oldSyncError=V.syncError;
 try{pushUndo();fn(S);const next=Core.reconcileLegacyState(S,previous,{attachIds:true,settings:{v2:Core.clone(V.settings)}});V.project=next;V.syncError=null;S.scoreWarn=null;S.scoreInfo=label||null;const current=contentSignature();V.lastContent=current;rememberSync();if(oldLastContent&&oldLastContent!==current)invalidate();scheduleSave();render();return true;}
   catch(e){syncCache=null;applySnap(old);if(!Object.prototype.hasOwnProperty.call(previous.materials,'translationWorkspace'))delete S.translationWorkspace;S.scoreHist=h;S.scoreRedo=redo;S.scoreSel=selection;S.scoreAnchor=anchor;V.settings=oldSettings;V.apiKey=oldKey;V.apiTested=oldTested;V.project=previous;V.lastContent=oldLastContent;V.savedContent=oldSavedContent;V.syncError=oldSyncError;clearTimeout(V.saveTimer);V.saveTimer=null;if(oldLastContent!==oldSavedContent)scheduleSave();notify(e.message,true);return false;}
}
function loadProject(project,options={}){
  const parsed=Core.deserialize(Core.serialize(project),{dictionary:DATA});syncCache=null;V.projectReadEpoch=(V.projectReadEpoch||0)+1;invalidate();cancelMonitor();V.apiTestController?.abort();globalThis.TriAxisTranslationUI?.reset?.(ctx);Object.assign(S,Core.toLegacyState(parsed));S.transText=parsed.materials?.translationText||'';S.translationWorkspace=clone(parsed.materials?.translationWorkspace||{});
 V.project=parsed;V.settings=Object.assign(clone(defaults),parsed.settings.v2||{});V.settings.generation=Object.assign({},defaults.generation,V.settings.generation||{});V.settings.api=API.publicConfig(V.settings.api||{});V.apiKey='';V.apiTested=false;
  S.scoreHist=[];S.scoreRedo=[];S.scoreSel=null;S.scoreAnchor=null;S.pendingScore=null;S.draftHist=[];S.draftRedo=[];S.draftSel=null;S.draftInfo=null;V.lastContent='';V.savedContent='';sync(false);V.projectControls?.loaded(V.project,options);scheduleSave();render();
}
function downloadProject(){if(!sync(false))return;downloadText('字素舞谱_'+new Date().toISOString().slice(0,10)+'.triaxis.json',Core.serialize(V.project));notify('已请求下载工程，包含舞谱与设置');}
function hasProjectContent(){
 const meaningful=value=>value!=null&&(typeof value==='string'?value.trim().length>0:Array.isArray(value)?value.length>0:typeof value==='object'?Object.values(value).some(meaningful):value!==false);
 if(S.scoreUnits.length||S.scoreCur.length||S.scorePend)return true;
 const materials={...(V.project?.materials||{})},map={scoreObjs:'objects',draft:'chainDraft',drafts:'savedChainDrafts',userTags:'userTags',stars:'stars',transText:'translationText',translationWorkspace:'translationWorkspace'};for(const key of Object.keys(map))if(Object.prototype.hasOwnProperty.call(S,key))materials[map[key]]=S[key];
 // Capture the actual editor defaults once at startup, not a hard-coded list.
 // Deleting even the final default object remains a meaningful user change.
 if(Array.isArray(V.startupObjects)&&Object.prototype.hasOwnProperty.call(materials,'objects')){if(Core.stableStringify(materials.objects)!==Core.stableStringify(V.startupObjects))return true;delete materials.objects;}
 return meaningful(materials)||meaningful(V.project?.extensions);
}
function installProjectControls(){
  const bar=document.querySelector('.sessionbar');if(!bar||$('v2-project-controls'))return;
  if(globalThis.TriAxisProjectUI){V.projectControls=TriAxisProjectUI.create(ctx,{load:loadProject,flushLocal:saveNow,download:downloadText});V.projectControls.mount(bar);const hint=bar.children[1];if(hint?.tagName==='SPAN')hint.textContent='工程包含舞谱、设置与文稿';return;}
 const group=document.createElement('span');group.id='v2-project-controls';group.className='v2-project-controls';
 group.innerHTML='<button id="v2-save">下载工程</button><button id="v2-open">打开工程</button><button id="v2-recover" hidden>恢复上次工程</button><input id="v2-project-file" type="file" accept=".json,.triaxis.json">';bar.appendChild(group);
 $('v2-save').onclick=downloadProject;$('v2-open').onclick=()=>$('v2-project-file').click();
 $('v2-project-file').onchange=async e=>{const file=e.target.files[0];e.target.value='';if(!file)return;const request=V.projectReadEpoch=(V.projectReadEpoch||0)+1;let applying=false;try{if(file.size>16*1024*1024)throw Error('工程文件超过16MB');const text=await file.text();if(request!==V.projectReadEpoch)return;const p=Core.deserialize(text,{dictionary:DATA});if(hasProjectContent()&&!confirm('打开工程将替换当前作品及翻译草稿。已修改内容可先下载保存，是否继续？'))return;applying=true;loadProject(p);notify('工程已打开');}catch(error){if(applying||request===V.projectReadEpoch)notify(error.message,true);}};
 try{const latest=localStorage.getItem('triaxis.v2.latest');V.recovery=latest&&localStorage.getItem(latest);}catch(_){V.recovery=null;}
  if(V.recovery){$('v2-recover').hidden=false;$('v2-recover').onclick=()=>{V.projectReadEpoch=(V.projectReadEpoch||0)+1;try{const p=Core.deserialize(V.recovery,{dictionary:DATA});if(hasProjectContent()&&!confirm('恢复上次工程将替换当前作品及翻译草稿，是否继续？'))return;loadProject(p);$('v2-recover').hidden=true;notify('已恢复本机工程');}catch(e){notify(e.message,true);}};}
 const oldInfo=bar.children[1];if(oldInfo&&oldInfo.tagName==='SPAN')oldInfo.textContent='工程可保留时间与设置';
}
function renderAPISettings(parent){
 const wrap=document.createElement('details');wrap.className='v2-settings';wrap.innerHTML='<summary>API 设置</summary><div class="v2-field"><label>请求地址</label><input data-api="endpoint" type="url" placeholder="https://服务地址/v1/chat/completions" autocomplete="off"></div><div class="v2-field"><label>模型</label><input data-api="model" type="text" placeholder="由你的服务提供" autocomplete="off"></div><div class="v2-field"><label>密钥</label><input data-api="key" type="password" placeholder="仅本次会话" autocomplete="off"></div><div class="v2-field"><label><input data-api="jsonMode" type="checkbox">服务支持 JSON 模式</label><label>输出上限<input data-api="maxTokens" type="number" min="128" max="64000"></label><select data-api="tokenParameter" aria-label="输出参数"><option value="max_completion_tokens">标准输出参数</option><option value="max_tokens">旧兼容输出参数</option></select></div><div class="v2-row"><button data-api-test>测试连接（发送请求）</button><span data-api-status class="v2-status"></span></div>';
  parent.appendChild(wrap);
  const generation=document.createElement('div');generation.className='v2-field';generation.innerHTML='<label>续写意图<textarea data-generation="intent" maxlength="1200" placeholder="可留空"></textarea></label><label>无合格结构时修订<select data-generation="maxRepairs"><option value="0">不修订 · 最多1次请求</option><option value="1">最多1轮 · 共2次请求</option><option value="2">最多2轮 · 共3次请求</option></select></label>';wrap.appendChild(generation);
  for(const input of generation.querySelectorAll('[data-generation]')){const key=input.dataset.generation;input.value=V.settings.generation[key]??(key==='intent'?'':0);input.onchange=()=>{V.settings.generation[key]=key==='maxRepairs'?Number(input.value):input.value;invalidate();sync();};if(key==='intent')input.oninput=input.onchange;}
  for(const input of wrap.querySelectorAll('[data-api]')){const key=input.dataset.api;if(input.type==='checkbox')input.checked=!!V.settings.api[key];else input.value=key==='key'?V.apiKey:V.settings.api[key]??'';input.onchange=()=>{V.apiTestController?.abort();if(key==='key')V.apiKey=input.value;else{if(key==='endpoint'&&input.value!==V.settings.api.endpoint){V.apiKey='';wrap.querySelector('[data-api=key]').value='';}V.settings.api[key]=input.type==='checkbox'?input.checked:input.type==='number'?Number(input.value):input.value;}V.apiTested=false;invalidate();sync();};if(['text','url','password','number'].includes(input.type))input.oninput=input.onchange;}
 const status=wrap.querySelector('[data-api-status]'),test=wrap.querySelector('[data-api-test]');status.textContent=V.apiTested?'本次连接已通过测试':'尚未测试';
 test.onclick=async()=>{V.apiTestController?.abort();const controller=new AbortController(),config=apiConfig(),signature=JSON.stringify(config);V.apiTestController=controller;V.apiTested=false;test.disabled=true;status.textContent='正在测试…';try{await API.request(config,{task:'connection-test',userInitiated:true,expectJSON:false,messages:[{role:'user',content:'Return only: OK'}]},{signal:controller.signal});if(controller.signal.aborted||signature!==JSON.stringify(apiConfig())){status.textContent='配置已改变，请重新测试';return;}V.apiTested=true;status.textContent='连接成功';}catch(e){status.textContent=e.message;}finally{if(V.apiTestController===controller)V.apiTestController=null;test.disabled=false;renderLLMStat();}};
 return wrap;
}
function apiConfig(){return Object.assign({},V.settings.api,{key:V.apiKey});}
function runCompute(operation,project,options,job={}){
 return new Promise((resolve,reject)=>{
  if(job.signal?.aborted){reject(new Error('已取消'));return;}
  let worker;try{worker=new Worker(new URL('core/compute-worker.js',document.baseURI));}catch(error){reject(new Error('后台计算无法启动，请从本机服务或桌面版打开程序'));return;}
  const id=crypto.randomUUID(),stop=()=>{worker.terminate();job.signal?.removeEventListener('abort',abort);},abort=()=>{stop();reject(new Error('已取消'));};
  job.signal?.addEventListener('abort',abort,{once:true});
  worker.onmessage=event=>{if(event.data.id!==id)return;stop();if(event.data.error)reject(new Error(event.data.error.message));else resolve(event.data.result);};
  worker.onerror=()=>{stop();reject(new Error('后台计算未完成，请重试'));};
  try{worker.postMessage({id,operation,project,options,proposals:job.proposals});}catch(error){stop();reject(new Error('后台计算数据无法发送：'+error.message));}
 });
}
function profile(){const seconds=V.settings.timeMode==='PROJECT_ASSIGNED',p=Profiles.getProfile(seconds?'PROJECT_SECONDS_EQUAL21_TEXTURE_V1':undefined);p.budget=Object.assign(p.budget,seconds?V.settings.secondsBudget||{}:V.settings.budget);const a=V.settings.amplitudeInterval;if(a?.enabled)p.amplitude={mode:'PROJECT_SHARED_GLOBAL_INTERVAL',default:1,parameterId:a.parameterId||V.project.project_id+':shared-global-amplitude-v1',lower:a.lower,upper:a.upper,source:a.source||'作品内手动设定的共享振幅倍率区间（条件模拟）'};return p;}
function renderAmplitudeSettings(parent){
 if(!parent)return;const a=V.settings.amplitudeInterval=Object.assign({},defaults.amplitudeInterval,V.settings.amplitudeInterval||{}),row=document.createElement('div');row.className='v2-row';row.innerHTML='<label><input id="v2-amplitude-bounded" type="checkbox">共享振幅倍率区间</label><label>下界<input id="v2-amplitude-lower" type="number" min="0" max="100" step="1" placeholder="待填写">%</label><label>上界<input id="v2-amplitude-upper" type="number" min="0" max="100" step="1" placeholder="待填写">%</label>';parent.appendChild(row);
 const check=$('v2-amplitude-bounded');check.checked=!!a.enabled;const valid=x=>Number.isFinite(x.lower)&&Number.isFinite(x.upper)&&x.lower>=0&&x.upper<=1&&x.lower<=x.upper;
 const save=()=>{if(V.status.startsWith('请先填写0%')||V.status.startsWith('请输入有效上下界')){V.status='';const toast=$('v2-app-status');if(toast)toast.hidden=true;}invalidate();sync();scheduleSave();TriAxisMonitorUI.update(ctx);};
 check.onchange=()=>{const visible={lower:$('v2-amplitude-lower').value===''?null:Number($('v2-amplitude-lower').value)/100,upper:$('v2-amplitude-upper').value===''?null:Number($('v2-amplitude-upper').value)/100};if(check.checked&&!valid(visible)){check.checked=false;notify('请先填写0%—100%之间的上下界，下界不能高于上界',true);return;}a.enabled=check.checked;if(a.enabled){Object.assign(a,visible);a.parameterId=a.parameterId||V.project.project_id+':shared-global-amplitude-v1';a.source=a.source||'作品内手动设定的共享振幅倍率区间（条件模拟）';}save();};
 for(const key of ['lower','upper']){const input=$('v2-amplitude-'+key);input.value=Number.isFinite(a[key])?Number((a[key]*100).toFixed(6)):'';input.onchange=()=>{const value=input.value===''?null:Number(input.value)/100,next={...a,[key]:value};if(value!==null&&(!Number.isFinite(value)||value<0||value>1)||Number.isFinite(next.lower)&&Number.isFinite(next.upper)&&next.lower>next.upper||a.enabled&&!valid(next)){input.value=Number.isFinite(a[key])?a[key]*100:'';notify('请输入有效上下界；启用中的区间不能留空',true);return;}a[key]=value;save();};}
}
function analysisOptions(){return {profile:profile(),lexicon:DATA,scope:V.settings.scope,timeMode:V.settings.timeMode,budget:profile().budget};}
function currentFingerprint(){if(!sync(false))throw Error('当前修改尚未保存，请先修正');return Core.fingerprint(V.project,{epoch:V.epoch,settings:V.settings,library:S.lib});}
function monitorInput(){
 const options=analysisOptions();
 // Editorial cursor and display-only preferences do not change these inputs.
 const key=JSON.stringify({project:V.project.project_id,score:V.project.score,profile:options.profile,scope:options.scope,timeMode:options.timeMode,budget:options.budget});
 return {key,options};
}
function cancelMonitor(){
  V.reviewMonitorSnapshot=null;V.reviewMonitorProject=null;
 const pending=V.monitorJob;V.monitorJob=null;pending?.controller.abort();V.monitor=null;V.draftPreview=null;V.analysisKey=null;V.monitorRequestKey=null;V.monitorError=null;V.monitorStatus='IDLE';
}
function invalidateMonitor(){
 if(V.syncError||!V.project||!V.settings.monitorEnabled){cancelMonitor();return;}
 try{const key=monitorInput().key;if(V.monitorRequestKey&&V.monitorRequestKey!==key||V.analysisKey&&V.analysisKey!==key)cancelMonitor();}catch(_){cancelMonitor();}
}
function refreshMonitorSnapshot(){globalThis.TriAxisMonitorUI?.renderSnapshot?.(ctx);globalThis.TriAxisCreativeReviewUI?.update(ctx);}
function reviewMonitorSnapshot(){
 const project=sync(false);if(!project||V.monitorStatus!=='READY'||!V.monitor||!globalThis.TriAxisReviewExport)return null;
 const input=monitorInput();if(input.key!==V.analysisKey)return null;
 // Only public material/editor metadata may differ: every mathematical input
 // must still match the completed worker request before renewing its identity.
 if(V.reviewMonitorProject!==project){try{V.reviewMonitorSnapshot={...TriAxisReviewExport.monitorIdentity(project,input.options,{core:Core}),result:V.monitor};V.reviewMonitorProject=project;}catch(_){V.reviewMonitorSnapshot=null;V.reviewMonitorProject=null;}}
 return V.reviewMonitorSnapshot;
}
function computeMonitor(force=false){
 if(V.syncError||!V.project||!V.settings.monitorEnabled){cancelMonitor();return null;}
 let input;try{input=monitorInput();}catch(error){cancelMonitor();V.monitorStatus='ERROR';V.monitorError=error.message;return null;}
 const {key,options}=input;
 if(!force&&V.analysisKey===key&&V.monitor)return V.monitor;
 if(!force&&V.monitorRequestKey===key&&(V.monitorJob||V.monitorError))return null;
 cancelMonitor();const controller=new AbortController(),job={key,controller};V.monitorJob=job;V.monitorRequestKey=key;V.monitorStatus='UPDATING';
 runCompute('monitor',V.project,options,{signal:controller.signal}).then(snapshot=>{
  if(controller.signal.aborted||V.monitorJob!==job)return;
  // A queued edit may precede this message but not yet have run afterEdit.
  if(!sync(false)||controller.signal.aborted||V.monitorJob!==job||monitorInput().key!==key)return;
  if(!snapshot?.monitor||!Array.isArray(snapshot.monitor.intervals)||snapshot.draftPreview&&!Array.isArray(snapshot.draftPreview.intervals))throw Error('后台监控结果格式不完整');
   V.monitor=snapshot.monitor;V.draftPreview=snapshot.draftPreview||null;V.analysisKey=key;V.monitorStatus='READY';V.monitorError=null;V.monitorJob=null;
   reviewMonitorSnapshot();
   refreshMonitorSnapshot();
 }).catch(error=>{
  if(controller.signal.aborted||V.monitorJob!==job)return;
  if(!sync(false)||controller.signal.aborted||V.monitorJob!==job)return;
  V.monitor=null;V.draftPreview=null;V.analysisKey=null;V.monitorJob=null;V.monitorStatus='ERROR';V.monitorError=error.message||'后台计算未完成';refreshMonitorSnapshot();
 });
 return null;
}
function appendParsedText(text){
 if(S.scorePend){notify('请先确认或取消灰色单元',true);return false;}
 if(S.scoreCur.length){notify('请先把尾部草稿成句或整理，再加入文字舞谱',true);return false;}
 const result=Core.parseText(text,{dictionary:DATA,objects:S.scoreObjs});if(!result.ok){notify((result.errors[0]||result.formalIssues[0]||{}).message||'无法解析舞谱',true);return false;}
 const units=[...result.project.score.sentences.flatMap(s=>s.units),...result.project.score.draft.units];
 if(!units.length){notify('请输入舞谱文字',true);return false;}
 const allowed=new Set(visibleGlyphs()),missing=[...new Set(units.flatMap(t=>[t.g,...(t.attrs||[]),...(t.post||[])].filter(g=>typeof g==='string'&&DATA.units[g]&&!allowed.has(g))))];
 if(missing.length){notify('当前库不含 '+missing.join('、')+'，请切换字库后再加入',true);return false;}
 return commitLegacy(()=>{S.scoreUnits.push(...result.project.score.sentences.map(s=>s.units));S.scoreCur.push(...result.project.score.draft.units);S.scoreSel=null;S.scoreAnchor=null;S.scoreCursor=S.scoreUnits.length;},'已加入舞谱');
}
function mountTextImport(p2){const d=document.createElement('details');d.className='v2-settings';d.innerHTML='<summary>输入舞谱文本</summary><textarea class="v2-text-import" aria-label="输入舞谱文本" placeholder="左手放，右手炸。"></textarea><div class="v2-row"><button>解析并加入舞谱</button></div>';p2.appendChild(d);d.querySelector('button').onclick=()=>{if(appendParsedText(d.querySelector('textarea').value))d.querySelector('textarea').value='';};}
function selectedToken(){if(!scoreHasTokenSelection())return null;const group=scoreSelectedGroup();return group&&group[S.scoreSel.ti];}
function updateTimingRow(){
 const row=$('v2-time-row');if(!row)return;const token=selectedToken(),signature=JSON.stringify({id:token?.id,d:token?.duration,offset:token?.start_offset,sel:S.scoreSel});if(row.dataset.signature===signature)return;row.dataset.signature=signature;
 row.innerHTML='';if(!token)return;const label=document.createElement('label');label.textContent='时长（可选）';const input=document.createElement('input');input.type='number';input.min='0.001';input.step='0.1';input.placeholder='不指定';input.value=token.duration==null?'':token.duration/(token.time_unit==='ms'?1000:1);input.setAttribute('aria-label','选中单元时长秒');label.appendChild(input);label.appendChild(document.createTextNode('s'));row.appendChild(label);
 input.onchange=()=>{const value=input.value===''?null:Number(input.value);if(value!==null&&(!Number.isFinite(value)||value<=0)){notify('时长应大于零，或留空',true);return;}const sentence=V.project.score.sentences.find(s=>s.units.some(t=>t.id===token.id)),limit=sentence?.duration/(sentence?.time_unit==='ms'?1000:1),offset=(token.start_offset||0)/(token.time_unit==='ms'?1000:1);if(value!==null&&Number.isFinite(limit)&&offset+value>limit+1e-9){notify('单元结束时间超过手动句长，请先调整句长',true);input.value=token.duration==null?'':token.duration/(token.time_unit==='ms'?1000:1);return;}commitLegacy(()=>{if(value===null){delete token.duration;}else{if(token.time_unit==='ms'&&Number.isFinite(token.start_offset))token.start_offset/=1000;token.duration=value;token.time_unit='s';}},'已更新可选时长');};
 const multi=document.createElement('button');multi.textContent='在多轨中编辑';multi.onclick=()=>goReferenceTab('multi');row.appendChild(multi);
}
const ctx={state:V,legacy:S,lexicon:DATA,core:Core,api:API,profiles:Profiles,escape,clone,notify,invalidate,commitLegacy,commitSettings,apiConfig,renderAPISettings,profile,analysisOptions,currentFingerprint,computeMonitor,runCompute,appendParsedText,getProject:()=>sync(false),refresh:()=>renderCenter(),save:()=>{sync();scheduleSave();},selectSentence:id=>{sync(false);const si=V.project.score.sentences.findIndex(s=>s.id===id);if(si<0)return;S.scoreSel={type:'sent',si};S.scoreAnchor=null;goMainTab('score');setTimeout(()=>document.querySelector('[data-score-sentence="'+si+'"]')?.scrollIntoView({block:'nearest'}),0);}};
globalThis.TriAxisApp=ctx;
ctx.reviewMonitorSnapshot=reviewMonitorSnapshot;
ctx.selectedSentenceIds=()=>{const project=sync(false);if(!project)return [];const refs=scoreSelectedRefs(),counts=new Map();for(const r of refs)if(r.type==='tok'&&Number.isInteger(r.si)){let indices=counts.get(r.si);if(!indices)counts.set(r.si,indices=new Set());indices.add(r.ti);}return project.score.sentences.filter((s,i)=>counts.get(i)?.size===s.units.length&&s.units.length>0).map(s=>s.id);};
ctx.undoProject=()=>{if(!sync(false)||!S.scoreHist.length)return false;S.scoreRedo.push(scoreSnap());applySnap(S.scoreHist.pop());sync();scheduleSave();render();return true;};
ctx.redoProject=()=>{if(!sync(false)||!S.scoreRedo.length)return false;S.scoreHist.push(scoreSnap());applySnap(S.scoreRedo.pop());sync();scheduleSave();render();return true;};
ctx.openVisualTimeline=id=>{const workspace=S.translationWorkspace;if(!workspace?.visualTimelines?.some(t=>t.timeline_id===id)){notify('事件稿已经不存在',true);return false;}workspace.activeVisualTimelineId=id;sync();scheduleSave();goMainTab('trans');setTimeout(()=>{const el=$('v2-visual-events');if(el){el.open=true;el.scrollIntoView({block:'start'});}},0);return true;};
ctx.beforeLeave=()=>{if(!sync(false))return false;clearTimeout(V.saveTimer);return V.projectControls?V.projectControls.beforeLeave():saveNow();};
renderLLMStat=function(){const el=$('llmstat');if(el)el.textContent=V.apiTested?'API：已测试':V.settings.api.endpoint?'API：已配置':'API：未配置';};
showLLM=function(){openDialog('API 设置','<div id="v2-api-dialog"></div><div class="chtools" style="justify-content:flex-end"><button data-close>关闭</button><button id="gototrans">前往翻译台</button></div>');const settings=renderAPISettings($('v2-api-dialog'));settings.open=true;$('gototrans').onclick=()=>{closeDialog();goMainTab('trans');};};
userGuideHref=function(){return '使用说明.html';};
const apiHeader=$('llmbtn');if(apiHeader){apiHeader.textContent='API 设置';apiHeader.onclick=showLLM;}renderLLMStat();
const oldSnap=scoreSnap,oldApply=applySnap,oldPush=pushUndo,oldTok=scoreTok,oldRenderScore=renderScore,oldRenderCenter=renderCenter;
 scoreSnap=function(){const snap=JSON.parse(oldSnap());snap.sentenceTiming=S.scoreSentenceTiming||{};snap.sentenceIds=S.scoreSentenceIds||[];snap.draftId=S.scoreDraftId;snap.translationWorkspace=S.translationWorkspace||{};snap.v2settings=publicSettings();return JSON.stringify(snap);};
 applySnap=function(raw){oldApply(raw);const v=JSON.parse(raw);S.scoreSentenceTiming=v.sentenceTiming||{};S.scoreSentenceIds=v.sentenceIds||[];S.translationWorkspace=v.translationWorkspace||{};S.scoreUnits.forEach((group,i)=>{const id=S.scoreSentenceIds[i];if(typeof id==='string')Object.defineProperty(group,'_triAxisSentenceId',{value:id,enumerable:false,writable:true,configurable:true});});if(v.draftId)S.scoreDraftId=v.draftId;if(v.v2settings){const next=publicSettings(v.v2settings);if(next.api.endpoint!==V.settings.api?.endpoint)V.apiKey='';V.settings=next;V.apiTestController?.abort();V.apiTested=false;}invalidate();};
pushUndo=function(){sync(false);oldPush();};
scoreTok=function(token,mode){let text=oldTok(token,mode);if(Number.isFinite(token.duration))text+=' '+Number((token.duration/(token.time_unit==='ms'?1000:1)).toFixed(6))+'s';return text;};
renderScore=function(el){oldRenderScore(el);const sbox=$('sbox'),p2=sbox?.closest('.panel'),right=el.querySelector('.scR'),random=$('randomScorePanel');if(!right)return;
  const download=$('sdownload');if(download){download.onclick=()=>{const project=sync(false);if(!project)return;const exported=Core.textExport(project);if(exported.notes.length)notify(exported.notes.join('；'));if(exported.text)downloadText('字素舞谱.txt',exported.text);};
   const review=document.createElement('button');review.id='v2-review-export';review.textContent='导出审阅报告';download.insertAdjacentElement('afterend',review);review.onclick=()=>{const project=sync(false);if(!project)return;const report=globalThis.TriAxisReviewExport?.create(project,{generatedAt:new Date().toISOString(),monitorSnapshot:reviewMonitorSnapshot()},{core:Core,dictionary:DATA,creativeReview:globalThis.TriAxisCreativeReview});if(!report?.ok){notify(report?.errors?.[0]?.message||'审阅导出模块未就绪',true);return;}downloadText(report.filename,report.html);notify('已请求下载审阅报告，可用浏览器打开并打印');};}
 if(p2){const time=document.createElement('div');time.id='v2-time-row';time.className='v2-row v2-time-row';p2.appendChild(time);mountTextImport(p2);}
  if(globalThis.TriAxisMonitorUI){TriAxisMonitorUI.mountSuggestions(random,ctx);TriAxisMonitorUI.mountMonitor(right,ctx);renderAmplitudeSettings(document.querySelector('#v2-monitor .v2-settings'));}
  const suggestionHost=$('v2-suggestions'),monitorHost=$('v2-monitor');if(suggestionHost){const motif=globalThis.TriAxisMotifUI?.mount(suggestionHost,ctx);if(motif)$('v2-generate')?.parentElement.before(motif);}if(monitorHost)globalThis.TriAxisCreativeReviewUI?.mount(monitorHost,ctx);
 updateTimingRow();
};
if(globalThis.TriAxisMultiUI)renderMulti=el=>TriAxisMultiUI.mount(el,ctx);
if(globalThis.TriAxisTranslationUI)renderTrans=el=>TriAxisTranslationUI.mount(el,ctx);
renderCenter=function(){sync();oldRenderCenter();updateTimingRow();if(globalThis.TriAxisMonitorUI)TriAxisMonitorUI.update(ctx);V.projectControls?.status();globalThis.TriAxisMotifUI?.update(ctx);globalThis.TriAxisCreativeReviewUI?.update(ctx);};
let queued=false;function afterEdit(){if(queued)return;queued=true;setTimeout(()=>{queued=false;sync();renderLLMStat();updateTimingRow();if(globalThis.TriAxisMonitorUI)TriAxisMonitorUI.update(ctx);V.projectControls?.status();globalThis.TriAxisMotifUI?.update(ctx);globalThis.TriAxisCreativeReviewUI?.update(ctx);},0);}
document.addEventListener('change',e=>{if(e.target.matches?.('[data-api]'))V.apiTestController?.abort();},true);
['click','change','input','keyup','pointerup'].forEach(event=>document.addEventListener(event,afterEdit,true));
window.addEventListener('resize',()=>{if(globalThis.TriAxisMonitorUI)TriAxisMonitorUI.draw(ctx);});
sync(false);V.savedContent=V.lastContent;installProjectControls();renderCenter();
})();
