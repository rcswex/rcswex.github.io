'use strict';
const $=id=>document.getElementById(id);

/* 进制时钟，算法同 /hexclock/，主页取十六进制 */
function hex(d){
 const f=(v,w)=>v.toString(16).toUpperCase().padStart(w,'0');
 $('hex').textContent=[d.getHours(),d.getMinutes(),d.getSeconds()].map(v=>f(v,2)).join(':');
 $('hexdate').textContent=[f(d.getFullYear(),4),f(d.getMonth()+1,2),f(d.getDate(),2)].join('/');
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
function tick(){const d=new Date;hex(d);psa(+d);tri(d)}
tick();setInterval(tick,250);
