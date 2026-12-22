'use strict';
const $=id=>document.getElementById(id);

/* 2050 年词条，释义与用例照录《未来汉语》小词典 */
const WORDS=[
['借懂','jièdǒng','暂取别人的话或本领把事办成，自己未必懂。可离说。','我昨天只是借了个懂，今天还是不会。','E236'],
['留生','liúshēng','有意保留对某事物的陌生感，留待亲自初见。','结局给我留生，连暗示都别给。','E302'],
['预悔','yùhuǐ','在作出选择前，设想日后会为其中哪一点懊悔。','买顶层之前，先拿梅雨天预悔一下。','E677'],
['亲想','qīnxiǎng','特意声明想法出自本人。与“自想”相比，重在向别人说明归属。','这句道歉是他亲想的。','E403'],
['回鲜','huíxiān','隔开一段时间后重新感到新鲜。常以耳、眼等作主语。','照片收起来，等眼睛回鲜再选。','E209'],
['归身','guīshēn','从化身或虚景中收回注意，重新感觉到自己的身体。可以迟于出境。','出境了，还没归身。','E174'],
['退润','tuìrùn','撤去过分的润饰，使原有口气重新显出来。','这段证词退润以后，两处结巴都回来了。','E580'],
['试活','shìhuó','在现实或模拟里试过一种生活，看是否适合。','她真试活了半年，光房租就付了六个月。','E511']
];
(()=>{
 const box=document.querySelector('.words'),g=document.querySelector('.gloss');
 const show=i=>{
  const [w,p,d,u,id]=WORDS[i];
  g.querySelector('b').textContent=w;g.querySelector('.py').textContent=p;
  g.querySelector('.def').textContent=d;g.querySelector('.use').textContent=u;
  g.querySelector('.look').href='./chinese2050/#lex/'+id;
  [...box.children].forEach((b,k)=>b.setAttribute('aria-pressed',k===i));
 };
 WORDS.forEach(([w],i)=>{const b=document.createElement('button');b.type='button';b.textContent=w;b.onclick=()=>show(i);box.append(b)});
 show(0);
})();

/* 梦天语六调。词义据《梦天语词典》本条，调值据主书第三章：六调都从中平起步 */
const TONES=[
['və̄s','平','命名','接合，把两样接上。',[3,3],123],
['və̀s','沉','异常','接断了。',[3,1],124],
['və́s','锐','执行','修。把断开的接回去。',[3,5],125],
['və̉s','问','疑问','还接得上？',[3,1,3],126],
['və̃s','跌','紧急','快接上！',[3,5],127,1],
['və̣s','重','完成','接上了。',[3,1],128,1]
];
(()=>{
 const box=document.querySelector('.tones'),word=document.querySelector('.word'),curve=document.querySelector('.curve path');
 const mean=document.querySelector('.mean'),look=document.querySelector('.act .look'),still=matchMedia('(prefers-reduced-motion:reduce)');
 let now=0,audio;
 const pts=(v,w,h,m)=>v.map((p,i)=>[m+(w-2*m)*i/(v.length-1),m+(5-p)/4*(h-2*m)]);
 const line=a=>'M'+a.map(p=>p.map(n=>+n.toFixed(1)).join(' ')).join('L');
 const show=i=>{
  now=i;const [w,,,d,v,id]=TONES[i];
  word.textContent=w;mean.textContent=d;look.href='./nakthu/read/nakthu_dictionary.html#entry-'+id;
  curve.setAttribute('d',line(pts(v,200,60,4)));
  if(curve.animate&&!still.matches)curve.animate([{strokeDasharray:'1 1',strokeDashoffset:1},{strokeDasharray:'1 1',strokeDashoffset:0}],{duration:520,easing:'ease-out'});
  [...box.children].forEach((b,k)=>b.setAttribute('aria-pressed',k===i));
 };
 /* 只合成元音 ə 的音高走向，跌、重两调后半段压紧嗓音 */
 const hum=()=>{
  audio??=new(window.AudioContext||window.webkitAudioContext);audio.resume();
  const v=TONES[now][4],tight=TONES[now][6],t=audio.currentTime+.03,len=v.length>2?.78:.6;
  const o=audio.createOscillator(),g=audio.createGain(),f=n=>150*2**((n-3)*2.5/12);
  o.type='sawtooth';o.frequency.setValueAtTime(f(v[0]),t);
  if(v.length>2){o.frequency.linearRampToValueAtTime(f(v[1]),t+len*.5);o.frequency.linearRampToValueAtTime(f(v[2]),t+len)}
  else{o.frequency.setValueAtTime(f(v[0]),t+len*.12);o.frequency.linearRampToValueAtTime(f(v[1]),t+len)}
  for(const[c,q,a]of[[500,6,1],[1500,9,.42],[2500,10,.16]]){const b=audio.createBiquadFilter(),k=audio.createGain();b.type='bandpass';b.frequency.value=c;b.Q.value=q;k.gain.value=a;o.connect(b).connect(k).connect(g)}
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.55,t+.04);
  if(tight)for(let i=0;i<10;i++){const s=t+len*(.5+i*.05);g.gain.setValueAtTime(.5-i*.03,s);g.gain.linearRampToValueAtTime(.07,s+len*.03)}
  else g.gain.setValueAtTime(.55,t+len-.09);
  g.gain.linearRampToValueAtTime(0,t+len);
  const out=audio.createGain();out.gain.value=4;g.connect(out).connect(audio.destination);o.start(t);o.stop(t+len+.05);
 };
 TONES.forEach(([w,n,op,,v,,tight],i)=>{
  const b=document.createElement('button');b.type='button';
  const p=pts(v,60,36,4),m=[(p[0][0]+p[1][0])/2,(p[0][1]+p[1][1])/2];
  b.innerHTML=`<svg viewBox="0 0 60 36" aria-hidden="true">${tight?`<path d="${line([p[0],m])}"/><path class="tight" d="${line([m,p[1]])}"/>`:`<path d="${line(p)}"/>`}</svg>${op}`;
  b.setAttribute('aria-label',`${n}调，${op}`);b.onclick=()=>show(i);box.append(b);
 });
 document.querySelector('.hum').onclick=hum;show(0);
})();
/* 梦天语报时，算法同 /nakthu/read/nakthu_clock.html */
const DIGIT=['tə̄h','tīt','tīm','tīs','tīn','tīk','tūt','tūm','tūs','tūn'];
const nakNum=n=>n?[...String(n)].map((x,i,a)=>x==='0'?'':a.length-1-i?(x==='1'?'':DIGIT[x]+'-')+'tūk':DIGIT[x]).filter(Boolean).join(' '):DIGIT[0];
function nak(d){$('nakclock').innerHTML='<span>hə̄r-tā-nəm \u2014</span> '+[d.getHours(),d.getMinutes(),d.getSeconds()].map((n,i)=>'<span>'+nakNum(n)+(i<2?',':'.')+'</span>').join(' ')}

/* 进制时钟，算法同 /hexclock/ */
const base=$('base');
function hex(d){
 const n=+base.value,f=(v,w)=>v.toString(n).toUpperCase().padStart(w,'0');
 $('hex').textContent=[d.getHours(),d.getMinutes(),d.getSeconds()].map(v=>f(v,2)).join(':');
 $('hexdate').textContent=[f(d.getFullYear(),4),f(d.getMonth()+1,2),f(d.getDate(),2)].join('/');
 $('baseout').textContent=n;
 $('hex').classList.toggle('long',n<8);$('hexdate').classList.toggle('long',n<4);
}

/* 北落师门历，算法同 /psaclock/ */
const DAY=864e5,EPOCH=Date.UTC(2026,6,2,12),TROP=365.24219;
function sunLon(ms){
 const T=(ms/DAY+2440587.5-2451545)/36525,R=Math.PI/180;
 const L0=280.46646+36000.76983*T+.0003032*T*T,M=(357.52911+35999.05029*T-.0001537*T*T)*R;
 const C=(1.914602-.004817*T-.000014*T*T)*Math.sin(M)+(.019993-.000101*T)*Math.sin(2*M)+.000289*Math.sin(3*M);
 return(((L0+C-.00569-.00478*Math.sin((125.04-1934.136*T)*R))%360)+360)%360;
}
const LAM0=sunLon(EPOCH),rel=ms=>((sunLon(ms)-LAM0)%360+360)%360;
const start=D=>EPOCH+D*DAY,month=D=>Math.floor(rel(start(D))/30);
const year=D=>{const a=D/TROP*360,r=rel(start(D));return Math.floor((Math.round((a-r)/360)*360+r)/360)};
let day=null;
function psa(ms){
 const D=Math.floor((ms-EPOCH)/DAY),t=ms-start(D),p=v=>String(Math.floor(v)).padStart(2,'0');
 $('psa').innerHTML=`${p(t/36e5)}<small>h</small>${p(t/6e4%60)}<small>m</small>${p(t/1e3%60)}<small>s</small>`;
 if(D===day)return;day=D;
 const m=month(D),N=year(D);let first=D;while(month(first-1)===m&&year(first-1)===N)first--;
 const r=((N%30)+30)%30,seg=r<=2?'大 3 年':r>13&&r<=18?'大 5 年':'小 11 年';
 $('psadate').textContent=`第 ${1378+Math.floor(N/30)} 汛，${seg}，${m+1} 月 ${D-first+1} 日，${['天枢','天璇','天玑','天权','玉衡','开阳','摇光'][((D%7)+7)%7]}日`;
}

/* 宇宙标准时，算法同 /trisclock/，只取当前所在的 V 纪元 */
function tri(d){
 const y=d.getFullYear(),a=new Date(y,0,1),Y=y+(d-a)/(new Date(y+1,0,1)-a);
 if(Y<2025||Y>=2051){$('tri').textContent='W';$('triera').textContent='融智时代，刻度未定标';return}
 const tau=415.29,k=1-Math.exp(-1000/tau),t=-tau*Math.log(1-k*(Y-2025)/26),i=Math.floor(t);
 $('tri').innerHTML=`V${String(i).padStart(2,'0')}<small>.${String(Math.floor((t-i)*1e6)).padStart(6,'0')}</small>`;
 $('triera').textContent='紫光时代，2025 年至 2051 年';
}
function tick(){const d=new Date;hex(d);nak(d);psa(+d);tri(d)}
base.oninput=()=>hex(new Date);tick();setInterval(tick,250);
