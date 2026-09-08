(function(root){
'use strict';
const views=new WeakMap();
function setting(ctx){return ctx.state.settings.generation.motif||{enabled:false,mode:'RETURN',sentenceIds:[]};}
function save(ctx,next){return ctx.commitSettings(s=>{s.generation.motif=ctx.core.clone(next);},next.enabled?'已更新续写动机':'已关闭动机约束');}
function select(ctx){
 const p=ctx.getProject(),ids=ctx.selectedSentenceIds();if(!ids.length)throw Error('请先双击选中整句，或连续选择完整句子');
 return save(ctx,root.TriAxisMotif.capture(p,{sentenceIds:ids,mode:setting(ctx).mode||'RETURN'}));
}
function update(ctx){
 const view=views.get(ctx);if(!view?.host?.isConnected)return;
 const p=ctx.getProject(),m=setting(ctx),resolved=root.TriAxisMotif.resolve(p,m);
 view.enable.checked=m.enabled===true;view.mode.value=m.mode||'RETURN';
 view.summary.textContent='跨段动机'+(m.enabled?' · '+(m.mode==='DEVELOP'?'登记链发展':'原句回返'):' · 关闭');
 view.note.textContent=!m.enabled?'取作品中明确选定的旧句作为创作材料。':!resolved.ok?resolved.error.message:'选定 '+resolved.sentences.length+' 句；从当前作品末尾续写，仍检查全程预算。';
 view.note.classList.toggle('v2-error',m.enabled&&!resolved.ok);
 view.preview.replaceChildren();if(m.enabled&&resolved.ok)for(const sentence of resolved.sentences){const row=document.createElement('p');row.className='v2-motif-source';row.textContent=ctx.core.renderText({...p,score:{sentences:[sentence],draft:{...p.score.draft,units:[],pending:null}}},{includeDraft:false});row.title=sentence.id;view.preview.appendChild(row);}
}
function mount(parent,ctx){
 if(!parent||!root.TriAxisMotif)return;const previous=views.get(ctx),host=document.createElement('details');host.className='v2-settings';host.id='v2-motif';host.open=previous?.projectId===ctx.state.project?.project_id&&previous?.open===true;
 const view={host,open:host.open,projectId:ctx.state.project?.project_id};views.set(ctx,view);host.ontoggle=()=>{view.open=host.open;};
 const summary=document.createElement('summary');view.summary=summary;host.appendChild(summary);
 const row=document.createElement('div');row.className='v2-row';host.appendChild(row);
 const label=document.createElement('label'),enable=document.createElement('input');enable.type='checkbox';view.enable=enable;label.append(enable,document.createTextNode('启用动机约束'));row.appendChild(label);
 const mode=document.createElement('select');mode.setAttribute('aria-label','动机续写方式');for(const [value,text]of [['RETURN','原句回返'],['DEVELOP','沿登记链发展']]){const option=document.createElement('option');option.value=value;option.textContent=text;mode.appendChild(option);}view.mode=mode;row.appendChild(mode);
 const choose=document.createElement('button');choose.textContent='取所选整句为动机';row.appendChild(choose);
 const note=document.createElement('div');note.className='v2-status';note.setAttribute('role','status');host.appendChild(note);view.note=note;
 const preview=document.createElement('div');preview.className='v2-motif-preview';host.appendChild(preview);view.preview=preview;parent.appendChild(host);
 const act=fn=>{try{view.open=true;fn();}catch(error){ctx.notify(error.message,true);}update(ctx);};
 choose.onclick=()=>act(()=>select(ctx));enable.onchange=()=>act(()=>save(ctx,{...setting(ctx),enabled:enable.checked}));mode.onchange=()=>act(()=>save(ctx,{...setting(ctx),mode:mode.value}));update(ctx);
 return host;
}
root.TriAxisMotifUI=Object.freeze({mount,update,select});
})(typeof globalThis!=='undefined'?globalThis:this);
