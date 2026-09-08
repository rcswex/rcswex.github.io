(function(root,factory){const value=factory();if(typeof module==='object'&&module.exports)module.exports=value;else root.TriAxisAPI=value.createClient(root.TriAxisAPI,root.TriAxisDesktop);})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
function createClient(api,bridge){
 if(!bridge||bridge.platform!=='desktop')return api;
 if(bridge.version!==1||typeof bridge.request!=='function'||typeof bridge.cancel!=='function')throw new Error('桌面接口版本不匹配');
 async function request(config,job,options={}){
  if(options.signal?.aborted)throw new api.APIError('CANCELLED','请求已取消');
  if(job?.userInitiated!==true)throw new api.APIError('NOT_REQUESTED','请主动点击生成或翻译');
  if(job.task==='suggestion'&&job.mode!=='DUAL_LLM_MATH')throw new api.APIError('MATH_ONLY','单核模式不调用模型');
  api.validateConfig(config);
  const id=globalThis.crypto?.randomUUID?.()||'api-'+Date.now()+'-'+Math.random().toString(36).slice(2);
  let abort;
  const cancelled=new Promise((_,reject)=>{abort=()=>{Promise.resolve(bridge.cancel(id)).catch(()=>{});reject(new api.APIError('CANCELLED','请求已取消'));};options.signal?.addEventListener('abort',abort,{once:true});});
  try{
   const response=await Promise.race([bridge.request(id,config,job),cancelled]);
   if(options.signal?.aborted)throw new api.APIError('CANCELLED','请求已取消');
   if(!response||response.ok!==true)throw new api.APIError(response?.error?.code||'DESKTOP_API',response?.error?.message||'桌面API请求未完成');
   return response.result;
  }catch(error){if(error instanceof api.APIError)throw error;throw new api.APIError('DESKTOP_API','桌面API连接失败');}
  finally{options.signal?.removeEventListener('abort',abort);}
 }
 return Object.freeze({...api,request});
}
return Object.freeze({createClient});
});
