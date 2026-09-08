(function(root){
'use strict';
function create(ctx,hooks){
 const Core=ctx.core,V=ctx.state,$=id=>document.getElementById(id);
 const files=root.TriAxisDesktop?.files?.version===1?root.TriAxisDesktop.files:null;
 let baseline=null,forceDirty=false,filename='',busy=false;
 // Revisions and the insertion cursor do not by themselves alter the saved work.
 function signature(project){const value={...project};delete value.revision;if(value.editor){value.editor={...value.editor};delete value.editor.cursor;}return Core.stableStringify(value);}
 function dirty(project=ctx.getProject()){return !project||forceDirty||signature(project)!==baseline;}
 function status(){const el=$('v2-file-status');if(!el)return;const p=ctx.getProject(),changed=dirty(p);el.textContent=busy?'正在处理工程…':filename?filename+(changed?' · 有未保存修改':' · 已保存'):changed?'尚未保存工程文件':'新工程';el.title=el.textContent;for(const id of ['v2-save','v2-save-as','v2-open','v2-new','v2-recover'])if($(id))$(id).disabled=busy;}
 function result(answer){if(!answer?.ok)throw Error(answer?.error?.message||'文件操作未完成');return answer;}
 function confirmReplacement(){return !dirty()||confirm('当前工程有未保存的修改。是否放弃这些修改并继续？');}
 async function save(saveAs=false){
  if(busy)return false;const p=ctx.getProject();if(!p){ctx.notify('当前修改未能保存，请先修正',true);return false;}
  let text,identity;try{text=Core.serialize(p);identity=signature(p);}catch(error){ctx.notify(error.message,true);return false;}
  if(!files){hooks.download('字素舞谱_'+new Date().toISOString().slice(0,10)+'.triaxis.json',text);ctx.notify('已请求下载工程；请确认浏览器已完成保存');return true;}
  const readEpoch=V.projectReadEpoch,projectId=p.project_id;busy=true;status();
  try{const answer=result(await files.save(text,saveAs));if(answer.canceled)return false;
   const current=ctx.getProject();if(answer.bound&&V.projectReadEpoch===readEpoch&&current?.project_id===projectId){baseline=identity;forceDirty=false;filename=answer.filename;}
   ctx.notify(dirty(current)?'已保存本次快照，当前仍有后续修改':'工程已保存');return true;
  }catch(error){ctx.notify(error.message,true);return false;}finally{busy=false;status();}
 }
 function loaded(project,options={}){
  filename='';baseline=signature(project);forceDirty=options.origin==='recovery'||options.origin==='native';
  if(files&&options.origin!=='native')files.reset().then(result).catch(error=>ctx.notify(error.message,true));status();
 }
 async function applyText(text,request,options={}){
  if(request!==V.projectReadEpoch)return false;const p=Core.deserialize(text,{dictionary:ctx.lexicon});
  if(!confirmReplacement())return false;hooks.load(p,options);return true;
 }
 async function open(){
  if(busy)return false;if(!files){$('v2-project-file').click();return false;}
  busy=true;status();const request=V.projectReadEpoch=(V.projectReadEpoch||0)+1;
  try{const answer=result(await files.open());if(answer.canceled||request!==V.projectReadEpoch)return false;
   if(!await applyText(answer.text,request,{origin:'native'}))return false;
   const loadedProject=ctx.getProject(),loadedEpoch=V.projectReadEpoch,savedIdentity=signature(loadedProject),accepted=result(await files.accept(answer.ticket,loadedProject.project_id));
   if(V.projectReadEpoch!==loadedEpoch||ctx.getProject()?.project_id!==loadedProject.project_id){await files.reset();return false;}
   baseline=savedIdentity;forceDirty=false;filename=accepted.filename;
   ctx.notify('工程已打开');return true;
  }catch(error){ctx.notify(error.message,true);return false;}finally{busy=false;status();}
 }
 function newProject(){if(busy||!confirmReplacement())return false;const p=Core.createProject();p.materials.objects=Core.clone(V.startupObjects||[]);hooks.load(p,{origin:'new'});ctx.notify('已新建工程');return true;}
 function beforeLeave(){const p=ctx.getProject();if(!p)return false;const local=hooks.flushLocal();return files?!dirty(p):local||!dirty(p);}
 function mount(bar){
  if(!bar||$('v2-project-controls'))return;const group=document.createElement('span');group.id='v2-project-controls';group.className='v2-project-controls';
  group.innerHTML='<span id="v2-file-status" class="v2-status" role="status"></span><button id="v2-new">新建工程</button><button id="v2-save">'+(files?'保存工程':'下载工程')+'</button>'+(files?'<button id="v2-save-as">另存为</button>':'')+'<button id="v2-open">打开工程</button><button id="v2-recover" hidden>恢复上次工程</button><input id="v2-project-file" type="file" accept=".json,.triaxis.json">';bar.appendChild(group);
  $('v2-new').onclick=newProject;$('v2-save').onclick=()=>save();if($('v2-save-as'))$('v2-save-as').onclick=()=>save(true);$('v2-open').onclick=open;
  $('v2-project-file').onchange=async e=>{const file=e.target.files[0];e.target.value='';if(!file||busy)return;const request=V.projectReadEpoch=(V.projectReadEpoch||0)+1;
   try{if(file.size>(Core.MAX_PROJECT_BYTES||16*1024*1024)+3)throw Error('工程超过16MiB');const text=await file.text();if(await applyText(text,request,{origin:'file'}))ctx.notify('工程已打开');}catch(error){if(request===V.projectReadEpoch)ctx.notify(error.message,true);}status();};
  try{const key=localStorage.getItem('triaxis.v2.latest');V.recovery=key&&localStorage.getItem(key);}catch(_){V.recovery=null;}
  if(V.recovery){$('v2-recover').hidden=false;$('v2-recover').onclick=async()=>{if(busy)return;const request=V.projectReadEpoch=(V.projectReadEpoch||0)+1;try{if(await applyText(V.recovery,request,{origin:'recovery'})){$('v2-recover').hidden=true;ctx.notify('已恢复本机工程，请另行保存文件');}}catch(error){ctx.notify(error.message,true);}};}
  document.addEventListener('keydown',event=>{if(event.isComposing||event.altKey||!(event.ctrlKey||event.metaKey))return;const key=event.key?.toLowerCase();if(key==='s'){event.preventDefault();save(event.shiftKey);}else if(key==='o'){event.preventDefault();open();}});
  baseline=signature(ctx.getProject());status();
 }
 return {mount,save,open,newProject,loaded,beforeLeave,status,isDirty:dirty};
}
root.TriAxisProjectUI=Object.freeze({create});
})(typeof globalThis!=='undefined'?globalThis:this);
