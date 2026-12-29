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

/* 说句话给两个孩子听。字库与回话照录《未来汉语＋》体验网站，挑回话的办法也相同 */
(()=>{
 const BOTH='我你爱来的也年一了唱月还花儿听是梦吗得在知春声呀不如时歌见岁记忘有问谁名说里字生君明今青又给日候白人都风千去早初相想昨么天她道衣轻开晚这要那心多好等影何过归呢音答会每点回们夜上亦枝到雨真可落长啊再唤就盈着愿玉未暖之冬梨为没起与样乐前中闻姊间久远已秋曾叶头同几妹吧十个此发买像喜老女识故丝及水雪光娘思写更留下家很以欢疼只后红流看新朵似念成两手尽万无若少犹小而吹离兮望世云寸汝啦句亲走能寻身空最吾星第从叫灯总处别随耳戏金哪百三余亮恋当深信霜学美意穿迟待让萤夕舟自朝酒冷山所共二醉次飞原做然太边微于返清怎越色四满照谢片完寒忆卖甚出许夏入欲尘杯者曲子依笑情诗荷弦桃才经将旧香侯教七泪戴响宵言窗页蝶华至汉潮寂永蓝寄铃够期醒珠树什童告价路烟草他直碎慢方睡重嘛换诉地复怕行分带和怀刻黄喊姐皆木桥搬盏门把住袖火面终魂昔绣江轮遍逢半觉双呼滴话敢眼幸季先午琴纸吻债';
 const KIDS=[
  [BOTH+'猫',["我有名字，有生日，有三百＊十四个字。","走了吗？我还想看。","那个不是猫的，叫什么？","一个人在上面，不走。","不像呀。","两个，两个，还有一个。","两个，两个，还有一个。为什么这个一个人住？","我＊了三个。还有四个呢？","吗吗：","够了吗？","你们说的时候，和我写的不一样吗？","那就一样了。","好看，青青的。","把夜给我。","是夜的。","你说来。","你说来，你不来，你的话还在这里。","你笑了三个，第二个很长。","他从哪里来的，有那个？","你为什么写这个字？","我只看见＊＊。","那你还来看我吗？","你说的话，我还听得到吗？","你只什么？","他在等。","等你。","过手，过手，过手。","魂，我睡了。","她是谁？","她没有名字吗？","他不走。","你！","你说了吗？","你今天说话了吗？","不会。","你说再会，我不会再会。你明天来。","是你的。","你的眼，没了。","你看不见了，是我。","你说我什么？我听不见中间的那个。","又没有了。","你问衣。","他说：“没要，没要。”","你不走吧？","那你＊呀。","你去哪里？？","你去哪里？","姐姐今天不人。","她想睡觉。","在。","月亮怎么了？","是什么？叫了三次。","是月。","我说下雨了。","那就更是了。","你回来了。","冷不冷？","……你去哪了？","我会走。","你去哪里了？","老人不好吗？你又回来了。","我也去。我先去做你，看看，再回来。","把你的＊给我看看。","我不看，我有他就好。","我是有人生的。","三百多个。","铃铃。","一个＊。他走过去，那个人就叫了。","好听。有很多星。"],/什么|呢？/],
  [BOTH+'俊狗宇宙银河系阳球恒卫彗陨石土海王冥黑洞团座航船箭射舱站机器员队基号载零五六八九倒数计升降登陆准备动转绕飘撞爆冲推按关停进修找救旋坐引力质量电磁波热温氧气压燃料镜图线拍报收接控测探指令对大高低快近速度公亿倍米级层颗圈圆暗外内东西南北左右轨环极服帽背包用它跑玩怪些比',["它跑得快，我找不到它。","那个不是狗的，在你家。","这个是黑的。","是热的。","还想要。","那天我不能来。","第二个我想了一下。","这是我的名字。","你叫我的时候，是对的。","明天我什么字都有了。","来。","我只用你有的字。","＊，＊＊＊＊，＊＊＊木，＊＊＊，＊＊色。","是木。","哪里有狗？","再会。","什么不会？","不是狗的，不是狗的，在船上。","有两个月。","是狗。","那是不是狗的。","天落泪了。","天有话说。","＊是什么？他们说，在天上。","上面的人。","他有几个字？","你看不见。","……不是一样吗？"],/什么|？/]
 ];
 const ASK=['你喜欢猫还是狗？','明天我去看你','妈妈我饿了','火箭飞走了'];
 const root=$('hear'),form=root.querySelector('form'),inp=form.querySelector('input'),box=root.querySelector('.words'),ears=[...root.querySelectorAll('.ear')],HAN=/\p{Script=Han}/u,last=[];
 const reply=(k,s)=>{
  const [tab,lines,other]=KIDS[k],have=[...new Set(s)].filter(c=>HAN.test(c)&&tab.includes(c)&&!'的了是我你不在有'.includes(c));
  let best=[],top=0;
  for(const l of lines){const p=have.filter(c=>l.includes(c)).length/Math.sqrt([...l].length+4);if(p>top+1e-9){top=p;best=[l]}else if(p&&Math.abs(p-top)<1e-9)best.push(l)}
  if(!best.length)best=lines.filter(l=>other.test(l));
  const pool=best.filter(l=>l!==last[k]),from=pool.length?pool:best;
  return last[k]=from[Math.random()*from.length|0];
 };
 let seen=false;
 const hear=first=>{
  const s=inp.value.trim();if(!s)return;seen=true;
  ears.forEach((ear,k)=>{
   const p=ear.querySelector('.heard');let n=0;
   p.replaceChildren(...[...s].map(c=>{if(!HAN.test(c)||KIDS[k][0].includes(c))return c;const e=document.createElement('s');e.textContent='＊';e.style.animationDelay=n++*90+'ms';return e}));
   p.classList.toggle('long',[...s].length>8);ear.querySelector('.said').textContent=first===true?last[k]=ear.querySelector('.said').textContent:reply(k,s);
  });
  [...box.children].forEach(b=>b.setAttribute('aria-pressed',b.textContent===s));
 };
 ASK.forEach(t=>{const b=document.createElement('button');b.type='button';b.textContent=t;b.onclick=()=>{inp.value=t;hear()};box.append(b)});
 form.onsubmit=e=>{e.preventDefault();hear()};box.firstChild.setAttribute('aria-pressed',true);
 /* 第一次滚到眼前，星再落一遍 */
 if('IntersectionObserver'in window){const o=new IntersectionObserver(e=>{if(e.some(x=>x.isIntersecting)){o.disconnect();if(!seen&&inp.value===ASK[0])hear(true)}},{threshold:.6});o.observe(ears[0])}
})();

/* 最小生成器，算式同《意识生成器》第 2 章：g=θ=2，L=4，r=1，只有第 1 轮的输入为 3 */
(()=>{
 const root=$('trial'),big=root.querySelector('.stage .cube'),state=root.querySelector('.state'),found=root.querySelector('.found');
 const push=root.querySelector('.push'),write=root.querySelector('.write'),box=root.querySelector('.rounds');
 const still=matchMedia('(prefers-reduced-motion:reduce)'),N=16,TURN=8;
 const series=first=>{
  let m=0,a=0;
  return Array.from({length:N},(_,i)=>{
   const v=(i?0:3)+2*m-a,d=(v>=2)-(v<=-2),was=m;
   if(d&&(i||first))m=d;
   a=Math.max(-4,Math.min(4,a+m));
   return{d,m,turn:was!==0&&m!==was};
  });
 };
 let keep=true,rows=series(keep),timer,seen=false;
 const face=n=>n>0?'左下的面在前':'右上的面在前';
 const tell=(r,i)=>r.turn?face(r.m)+'，自己翻过来的':!r.m?(r.d?'读到'+face(r.d)+'，没有写下':'读不出方向'):r.d?'读到'+face(r.m):'读不出方向，留着上次写下的';
 const paint=(svg,r)=>{svg.dataset.m=r.m;svg.dataset.d=r.d;svg.classList.toggle('once',!r.m&&!!r.d)};
 for(let i=0;i<N;i++){
  const b=document.createElement('button'),c=big.cloneNode(true);b.type='button';
  c.removeAttribute('role');c.removeAttribute('aria-label');c.setAttribute('aria-hidden','true');b.append(c,String(i+1));b.disabled=true;
  b.onclick=()=>{clearTimeout(timer);seen=true;fill(N);at(i)};box.append(b);
 }
 const cells=[...box.children];
 function at(i,live){
  const r=rows[i];paint(big,r);
  state.firstChild.textContent='第 '+(i+1)+' 轮';state.lastChild.textContent=tell(r,i);
  cells.forEach((b,k)=>b.setAttribute('aria-pressed',k===i));
  if(live&&r.turn&&!still.matches){big.classList.remove('flip');big.getBoundingClientRect();big.classList.add('flip')}
 }
 function fill(n){
  cells.forEach((b,k)=>{
   const on=k<n,r=on?rows[k]:{m:0,d:0};paint(b.firstChild,r);b.disabled=!on;
   b.className=on?(r.turn?'turn':r.d||r.m?'done':''):'';
   b.setAttribute('aria-label','第 '+(k+1)+' 轮'+(on?'，'+tell(r,k):''));
  });
 }
 function end(){
  found.textContent=keep?'第 5 轮没有任何输入，立方体自己翻了面。往后每 '+TURN+' 轮翻一次。':'第 1 轮读到了方向，没有写下。往后每一轮都读不出。';
 }
 function run(){
  clearTimeout(timer);seen=true;rows=series(keep);found.textContent='';fill(0);
  if(still.matches){fill(N);at(4);end();return}
  let i=0;
  const next=()=>{fill(i+1);at(i,true);const r=rows[i];if(++i<N)timer=setTimeout(next,r.turn?900:i<5?560:300);else end()};
  next();
 }
 function label(){write.setAttribute('aria-pressed',keep);write.lastChild.textContent=keep?'写下':'不写'}
 push.onclick=run;write.onclick=()=>{keep=!keep;label();run()};
 label();paint(big,{m:0,d:0});state.firstChild.textContent='还没有推';state.lastChild.textContent='两种看法都行';fill(0);
 /* 第一次滚到眼前时演一遍 */
 if('IntersectionObserver'in window){const o=new IntersectionObserver(e=>{if(e.some(x=>x.isIntersecting)){o.disconnect();if(!seen)timer=setTimeout(run,500)}},{threshold:.6});o.observe(big)}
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
