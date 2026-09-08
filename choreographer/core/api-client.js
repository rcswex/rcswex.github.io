(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.TriAxisAPI=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
class APIError extends Error{constructor(code,message){super(message);this.name='APIError';this.code=code;}}
const fail=(code,message)=>{throw new APIError(code,message);};
function publicConfig(config={}){return {endpoint:String(config.endpoint||''),model:String(config.model||''),jsonMode:!!config.jsonMode,tokenParameter:config.tokenParameter==='max_tokens'?'max_tokens':'max_completion_tokens',maxTokens:Number(config.maxTokens)||4096,timeoutMs:Number(config.timeoutMs)||60000};}
function validateConfig(config={}){
 let url;try{url=new URL(config.endpoint);}catch(_){fail('CONFIG','请填写完整的 API 请求地址');}
 if(url.username||url.password||url.hash)fail('CONFIG','API 地址不能包含用户名、密码或片段');
 const local=['localhost','127.0.0.1','[::1]'].includes(url.hostname);
 if(url.protocol!=='https:'&&!(url.protocol==='http:'&&local))fail('CONFIG','远程 API 请使用 HTTPS；本机服务可以使用 HTTP');
 if(!String(config.model||'').trim())fail('CONFIG','请填写模型名称');
 const maxTokens=Number(config.maxTokens||4096),timeout=Number(config.timeoutMs||60000);
 if(!Number.isInteger(maxTokens)||maxTokens<128||maxTokens>64000)fail('CONFIG','输出上限应为128—64000的整数');
 if(!Number.isFinite(timeout)||timeout<50||timeout>180000)fail('CONFIG','请求超时设置无效');
 return {url:url.href,maxTokens,timeout};
}
function parseJSON(text){
 let value;try{value=JSON.parse(String(text).trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,''));}catch(_){fail('INVALID_JSON','服务未返回有效 JSON，本次未写入舞谱');}
 function inspect(v,depth){if(depth>30)fail('INVALID_JSON','返回结构层级过深');if(v&&typeof v==='object'){if(Array.isArray(v)&&v.length>10000)fail('INVALID_JSON','返回结构过大');for(const k of Object.keys(v)){if(['__proto__','prototype','constructor'].includes(k))fail('INVALID_JSON','返回结构包含不允许的字段');inspect(v[k],depth+1);}}}
 inspect(value,0);return value;
}
async function request(config,job={},options={}){
 if(job.userInitiated!==true)fail('NOT_REQUESTED','请主动点击生成或翻译');
 if(!['suggestion','translation','connection-test'].includes(job.task))fail('TASK','未知的调用任务');
 if(job.task==='suggestion'&&job.mode!=='DUAL_LLM_MATH')fail('MATH_ONLY','单核模式不调用模型');
 if(options.signal?.aborted)fail('CANCELLED','请求已取消');
 const valid=validateConfig(config);
 if(!Array.isArray(job.messages)||!job.messages.length)fail('INPUT','请求没有输入内容');
 const transport=options.fetch||globalThis.fetch;if(typeof transport!=='function')fail('TRANSPORT','当前环境不支持网络请求');
 const controller=new AbortController();let timedOut=false;
 const cancel=()=>controller.abort();options.signal?.addEventListener('abort',cancel,{once:true});
 const timer=setTimeout(()=>{timedOut=true;controller.abort();},valid.timeout);
 const body={model:String(config.model).trim(),messages:job.messages,stream:false};
 body[config.tokenParameter==='max_tokens'?'max_tokens':'max_completion_tokens']=valid.maxTokens;
 if(config.jsonMode)body.response_format={type:'json_object'};
 const headers={'Content-Type':'application/json'};
 if(config.key)headers.Authorization='Bearer '+String(config.key).trim();
 try{
  const response=await transport(valid.url,{method:'POST',headers,body:JSON.stringify(body),signal:controller.signal,redirect:'error',credentials:'omit',cache:'no-store'});
  if(controller.signal.aborted)fail(timedOut?'TIMEOUT':'CANCELLED',timedOut?'请求超时；本次未写入舞谱':'请求已取消');
  if(!response.ok){const s=response.status;fail('HTTP_'+s,s===401||s===403?'鉴权失败，请检查服务与密钥':s===429?'服务额度或调用频率受限':s===400?'服务不接受当前模型或请求格式，请检查接口设置':'API 请求失败（'+s+'）');}
  const content=await response.text();
  if(controller.signal.aborted)fail(timedOut?'TIMEOUT':'CANCELLED',timedOut?'请求超时；本次未写入舞谱':'请求已取消');
  if(content.length>2000000)fail('TOO_LARGE','服务返回内容过大');
  let data;try{data=JSON.parse(content);}catch(_){fail('ENVELOPE','服务返回格式不符合 Chat Completions 协议');}
  const choice=data.choices?.[0],message=choice?.message;
  if(message?.refusal)fail('REFUSAL','模型未提供本次内容，可调整输入后重试');
  if(choice?.finish_reason==='length')fail('TRUNCATED','返回内容达到输出上限，本次未采纳');
  let text=typeof message?.content==='string'?message.content:Array.isArray(message?.content)?message.content.filter(p=>p.type==='text').map(p=>p.text||'').join(''):'';
  if(!text.trim())fail('EMPTY','模型未返回可用内容');
  return {text,value:job.expectJSON===false?null:parseJSON(text),requestCount:1,model:String(config.model),usage:data.usage||null};
 }catch(error){
  if(error instanceof APIError)throw error;
  if(controller.signal.aborted)fail(timedOut?'TIMEOUT':'CANCELLED',timedOut?'请求超时；本次未写入舞谱':'请求已取消');
  fail('NETWORK','无法连接服务；请检查地址、网络及浏览器跨域支持');
 }finally{clearTimeout(timer);options.signal?.removeEventListener('abort',cancel);}
}
return Object.freeze({APIError,publicConfig,validateConfig,parseJSON,request});
});
