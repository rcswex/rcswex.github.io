import {DEFAULT, type Config} from './music';

export type StylePreset={id:string;name:string;description:string;character:string;config:Config};
function style(id:string,name:string,description:string,character:string,patch:Partial<Config>):StylePreset{
 const config={...DEFAULT,...patch};
 return {id,name,description,character,config:{...config,texturePalette:[...config.texturePalette]}};
}
export const PRESETS:StylePreset[]=[
 style('default','默认风格','四音和声从 T+1 出发，音集与半音游移都优先保留共同音。','均衡 · 自由',{
  mask:85,allowTranspose:true,transition:'common',transposeMode:'smooth',transpose:1
 }),
 style('nocturne','夜色咏叹','缓慢的歌唱旋律与疏淡和声，较长延响保留句尾余韵。','抒情 · 留白',{
  mask:101,bpm:54,density:.38,autoTexture:false,texture:'cantabile',texturePalette:['cantabile'],barsPerSet:4,
  allowTranspose:false,transposeMode:'fixed',transpose:0,freedom:.85,variation:.15,
  chordSpread:120,reverb:.3,pedalThreshold:12,pedalMaxHold:5.5,rubato:.055,timingJitter:18,seed:3101
 }),
 style('sunlit-arps','逐光琶音','五声音集跨越三个八度，明亮琶音沿五度方向迁移。','轻盈 · 流动',{
  mask:55,bpm:104,density:.9,texture:'arp',texturePalette:['arp','cantabile'],textureHold:4,
  transposeMode:'fifths',transpose:0,barsPerSet:2,spread:3,freedom:.55,variation:.3,
  pedalThreshold:10,pedalMaxHold:3,reverb:.18,timingJitter:9,rubato:.025,seed:3102
 }),
 style('amber-harmony','琥珀和声','宽音域和弦缓慢铺开，较厚的延响承托高声部。','和声 · 温润',{
  mask:87,bpm:58,density:.55,autoTexture:false,texture:'chord',texturePalette:['chord'],barsPerSet:4,
  transposeMode:'smooth',transpose:2,register:3,spread:3,chordSpread:140,freedom:.5,
  pedalThreshold:16,pedalMaxHold:5.5,reverb:.28,variation:.2,seed:3103
 }),
 style('two-voices','双线私语','两条独立旋律轻声应答，保留自然音内的共同音连接。','二声部 · 对话',{
  mask:51,bpm:70,density:.5,autoTexture:false,texture:'counterpoint',texturePalette:['counterpoint'],
  polyVoices:2,allowTranspose:false,transposeMode:'fixed',transpose:0,variation:.5,freedom:.75,
  pedalThreshold:9,pedalMaxHold:3.5,reverb:.16,velocityJitter:.055,seed:3104
 }),
 style('three-voices','三声回廊','六音材料交给三个声部，在复调与宽阔和声之间转换。','六音 · 复调',{
  mask:111,bpm:82,density:.6,texture:'counterpoint',texturePalette:['counterpoint','chord'],textureHold:4,
  polyVoices:3,register:3,spread:3,transposeMode:'smooth',transpose:1,freedom:.65,
  pedalThreshold:9,pedalMaxHold:3,reverb:.2,variation:.4,seed:3105
 }),
 style('seven-wander','七音漫游','七个音级全部参与，整组音高持续半音游移；低踏板阈值保持清晰。','七音 · 游移',{
  mask:127,bpm:62,density:.45,allowTranspose:true,transposeMode:'smooth',transpose:1,
  texturePalette:['arp','chord','counterpoint','cantabile'],textureHold:2,spread:3,
  freedom:.9,variation:.35,pedalThreshold:8,pedalMaxHold:3,reverb:.2,chordSpread:110,seed:3106
 }),
 style('semitone-steps','半音阶梯','固定四音形状，每个乐句上移一个半音，突出连续迁移的色彩。','四音 · 逐级上行',{
  mask:29,bpm:84,density:.6,autoSet:false,barsPerSet:1,transposeMode:'step',transpose:1,step:1,
  texturePalette:['arp','chord'],textureHold:2,freedom:.65,variation:.25,
  pedalThreshold:10,pedalMaxHold:3.5,reverb:.18,seed:3107
 }),
 style('classical-flow','古典流光','保留原来的 135 三音起点，以四拍和阿尔贝蒂低音形成清楚轮廓。','三音 · 规则节拍',{
  mask:21,bpm:96,density:.8,rhythmMode:'meter',autoTexture:false,texture:'alberti',texturePalette:['alberti'],
  allowTranspose:false,transposeMode:'fixed',transpose:0,barsPerSet:1,freedom:0,variation:.12,
  timingJitter:7,rubato:.015,chordSpread:20,pedalThreshold:8,pedalMaxHold:2.5,reverb:.12,seed:3108
 }),
 style('free-fantasy','自由幻想','六音集合自由更替，五类织体轮换，三声部与强烈呼吸制造对比。','六音 · 大幅变化',{
  mask:63,bpm:88,density:.85,transition:'free',transposeMode:'fifths',transpose:3,barsPerSet:1,
  texturePalette:['arp','alberti','chord','counterpoint','cantabile'],textureHold:1,
  register:3,spread:3,polyVoices:3,freedom:1,variation:.8,timingJitter:22,velocityJitter:.08,rubato:.06,
  chordSpread:110,pedalThreshold:9,pedalMaxHold:3,reverb:.24,seed:3109
 })
];
export const DEFAULT_PRESET_ID='default';
export function getPreset(id:string):StylePreset{
 const preset=PRESETS.find(p=>p.id===id);
 if(!preset)throw new Error('未知风格预设');
 return preset;
}
export function presetConfig(id:string,volume?:number):Config{
 const config=getPreset(id).config;
 return {...config,texturePalette:[...config.texturePalette],volume:volume??config.volume};
}
export function matchesPreset(config:Config,id:string):boolean{
 const base=getPreset(id).config;
 return (Object.keys(base) as (keyof Config)[]).filter(key=>key!=='volume').every(key=>JSON.stringify(config[key])===JSON.stringify(base[key]));
}

