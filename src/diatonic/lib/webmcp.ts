import {TEXTURES,type Config} from './music';
import {PRESETS,getPreset} from './presets';
declare global {
 interface Window {chenPiano?:{init:()=>Promise<void>;noteOn:(m:number,v?:number,c?:number)=>void;noteOff:(m:number,c?:number)=>void;controlChange:(cc:number,v:number,c?:number)=>void;handleMIDI:(data:ArrayLike<number>)=>void;allNotesOff:()=>void;readonly ready:boolean};}
}
export function validateConfigPatch(raw:unknown):Partial<Config>{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new Error('Expected an object');
 const v=raw as Record<string,unknown>,allowed=['mask','bpm','texture','allowTranspose','transpose','timingJitter','velocityJitter','rubato'];
 if(Object.keys(v).some(k=>!allowed.includes(k)))throw new Error('Unknown parameter');
 if(v.mask!==undefined&&(!Number.isInteger(v.mask)||Number(v.mask)<1||Number(v.mask)>127))throw new Error('mask must be 1–127');
 if(v.bpm!==undefined&&(typeof v.bpm!=='number'||!Number.isFinite(v.bpm)||v.bpm<35||v.bpm>180))throw new Error('bpm must be 35–180');
 if(v.texture!==undefined&&(typeof v.texture!=='string'||!Object.prototype.hasOwnProperty.call(TEXTURES,v.texture)))throw new Error('Unknown texture');
 if(v.allowTranspose!==undefined&&typeof v.allowTranspose!=='boolean')throw new Error('Expected a boolean');
 if(v.transpose!==undefined&&(!Number.isInteger(v.transpose)||Number(v.transpose)<-11||Number(v.transpose)>11))throw new Error('transpose must be -11–11');
 for(const [key,max] of [['timingJitter',35],['velocityJitter',.15],['rubato',.06]] as const){if(v[key]!==undefined&&(typeof v[key]!=='number'||!Number.isFinite(v[key])||Number(v[key])<0||Number(v[key])>max))throw new Error(key+' is outside its allowed range');}
 return {...v,...(v.texture?{autoTexture:false}:{}),...(v.transpose!==undefined?{transposeMode:'fixed' as const}:{})} as Partial<Config>;
}
export function validatePresetChoice(raw:unknown):string{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new Error('Expected a presetId');
 const input=raw as Record<string,unknown>;
 if(Object.keys(input).length!==1||typeof input.presetId!=='string')throw new Error('Expected only presetId');
 return getPreset(input.presetId).id;
}
export function registerTools(read:()=>unknown,update:(p:Partial<Config>)=>void,stop:()=>void,selectPreset:(id:string)=>void){
 const ctx=(document as Document&{modelContext?:{registerTool:(t:unknown,o:{signal:AbortSignal})=>unknown}}).modelContext;
 if(!ctx?.registerTool)return ()=>{};
 const lifecycle=new AbortController();
 const tools=[
 {name:'list_style_presets',description:'List the ten overall piano styles, their descriptions and starting settings.',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:true,untrustedContentHint:false},execute:()=>PRESETS.map(p=>({...p,config:{...p.config,texturePalette:[...p.config.texturePalette]}}))},
 {name:'select_style_preset',description:'Apply an overall style using the visible preset selector. Replaces musical settings and restarts an ongoing performance at its initial set and transposition. Preserves master volume. Does not start a stopped performance.',inputSchema:{type:'object',properties:{presetId:{type:'string',enum:PRESETS.map(p=>p.id)}},required:['presetId'],additionalProperties:false},annotations:{readOnlyHint:false,untrustedContentHint:false},execute:(input:unknown)=>{selectPreset(validatePresetChoice(input));return read();}},
 {name:'read_composition',description:'Read the current composition and parameter state.',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:true,untrustedContentHint:false},execute:()=>read()},
 {name:'configure_composition',description:'Set composition parameters in the visible app. Musical changes apply at the next bar; does not start audio.',inputSchema:{type:'object',properties:{mask:{type:'integer',minimum:1,maximum:127},bpm:{type:'number',minimum:35,maximum:180},texture:{type:'string',enum:Object.keys(TEXTURES)},allowTranspose:{type:'boolean'},transpose:{type:'integer',minimum:-11,maximum:11},timingJitter:{type:'number',minimum:0,maximum:35},velocityJitter:{type:'number',minimum:0,maximum:.15},rubato:{type:'number',minimum:0,maximum:.06}},additionalProperties:false},annotations:{readOnlyHint:false,untrustedContentHint:false},execute:(input:unknown)=>{update(validateConfigPatch(input));return read();}},
 {name:'stop_composition',description:'Stop composition and release all sounding notes.',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:false,untrustedContentHint:false},execute:()=>{stop();return {playing:false};}}
 ];
 for(const t of tools)try{Promise.resolve(ctx.registerTool(t,{signal:lifecycle.signal})).catch(()=>{});}catch{}
 return ()=>lifecycle.abort();
}
