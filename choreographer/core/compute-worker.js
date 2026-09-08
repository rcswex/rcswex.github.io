'use strict';
importScripts('score-core.js','../config/analysis-profiles.js','analysis-core.js','motif-core.js','suggestion-core.js');
self.onmessage=function(event){
 const {id,operation,project,options,proposals}=event.data;
 try{
  let result;
  if(operation==='analyze')result=TriAxisAnalysis.analyze(project,options);
  else if(operation==='monitor'){
   const monitor=TriAxisAnalysis.analyze(project,options);
   result={monitor,draftPreview:TriAxisAnalysis.analyzeDraft(project,options,monitor)};
  }
  else if(operation==='suggest')result=TriAxisSuggest.generate(project,options);
  else if(operation==='evaluate')result=TriAxisSuggest.evaluateCandidates(project,proposals,options);
  else throw Error('不支持的计算操作');
  self.postMessage({id,result});
 }catch(error){self.postMessage({id,error:{message:error.message,code:error.code||'COMPUTE_ERROR'}});}
};
