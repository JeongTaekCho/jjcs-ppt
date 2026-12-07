/* 14페이지(#process) "전복의 날" 메테오 연출.
   슬라이드에 처음 들어올 때 한 번만 재생한다(새로고침하면 다시 한 번).
   발표자 화면·미리보기 iframe·인쇄·모션 줄이기 환경에서는 원래 화면 그대로 보인다.
   끄려면 index_1207.html 의 <script src="meteor_1207.js"> 한 줄을 지우면 된다. */
(function(){
'use strict';
const Q=new URLSearchParams(location.search);
if(Q.has('embed')||Q.has('presenter'))return;
if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
const slide=document.getElementById('process');
if(!slide)return;
const stage=slide.querySelector('.stage');
const pivot=slide.querySelector('.tlx .pivot');

/* ───── 스타일 ───── */
const css=document.createElement('style');
css.textContent=`
@media screen{
#process.mt-hold .tcard:nth-child(n+2){animation:none!important;opacity:0}
#process.mt-hold .tlx .dots s:nth-child(n+2):after{animation:none!important;opacity:0}
#process.mt-hold .tlx .pivot{animation:none!important;opacity:0}
#process.mt-hold .pbox .gone-name:after,#process.mt-hold .pbox .scrap{animation:none!important}
#process.mt-hold .tlx .axis{clip-path:inset(-20px 80% -20px 0)}
#process .tlx .axis.mt-open{clip-path:inset(-20px -20px -20px 0);transition:clip-path 1.2s cubic-bezier(.3,.7,.2,1) .15s}
.mt{position:absolute;inset:0;z-index:30;pointer-events:none;overflow:hidden}
.mt-scrim{position:absolute;inset:0;opacity:0;background:radial-gradient(ellipse 75% 70% at 50% 58%,rgba(58,28,14,.84),rgba(12,6,4,.96))}
.mt-box{position:absolute;left:50%;top:50%;width:1600px;height:900px;transform:translate(-50%,-50%) scale(var(--k,1))}
.mt-box canvas{position:absolute;left:0;top:0;width:1600px;height:900px}
.mt-flash{position:absolute;inset:0;opacity:0;background:radial-gradient(circle at 50% 58%,#fff 0,#FFE7C2 30%,#FFB168 100%)}
.mt-title{position:absolute;left:0;right:0;top:398px;text-align:center;color:#fff;font-family:'Pretendard Variable',Pretendard,sans-serif}
.mt-eye{display:block;opacity:0;font-size:30px;font-weight:700;letter-spacing:.34em;padding-left:.34em;color:#FFD84D}
.mt-name{display:block;margin-top:14px;font-size:148px;font-weight:900;letter-spacing:-.045em;line-height:1.05;white-space:nowrap}
.mt-name span{display:inline-block;opacity:0;text-shadow:0 0 34px rgba(234,88,12,.95),0 0 90px rgba(234,88,12,.65),0 6px 0 rgba(90,30,8,.9)}
.mt-rule{display:block;margin:22px auto 0;width:560px;height:6px;border-radius:6px;opacity:0;background:linear-gradient(90deg,transparent,#FFD84D 30%,#EA580C 70%,transparent)}
}`;
document.head.appendChild(css);

/* ───── 효과음 (Web Audio 합성, 파일 없음) ───── */
const AC=window.AudioContext||window.webkitAudioContext;
let ac=null,master=null,noiseBuf=null;
function unlock(){
  if(!AC)return;
  if(!ac){try{ac=new AC()}catch(e){return}}
  if(ac.state==='suspended')ac.resume().catch(()=>{});
}
/* 브라우저는 사용자가 한 번 누른 뒤에만 소리를 허용한다. 첫 키·클릭에서 열어 둔다. */
['keydown','pointerdown','touchstart'].forEach(ev=>addEventListener(ev,unlock,{capture:true,passive:true}));

function sfxStop(){
  if(!master)return;
  const m=master;master=null;
  try{m.gain.setTargetAtTime(0,ac.currentTime,.05)}catch(e){}
  setTimeout(()=>{try{m.disconnect()}catch(e){}},400);
}
function sfxPlay(T,elapsed){
  if(!ac||ac.state!=='running')return;
  const rate=ac.sampleRate;
  if(!noiseBuf){
    noiseBuf=ac.createBuffer(1,rate*3,rate);
    const d=noiseBuf.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
  }
  /* 출력: 압축기 → 음량. 잔향(큰 공간)과 일그러뜨림(폭발의 거친 질감)을 곁들인다. */
  const now=ac.currentTime,out=ac.createDynamicsCompressor(),vol=ac.createGain();
  out.threshold.value=-16;out.knee.value=8;out.ratio.value=8;out.attack.value=.002;out.release.value=.3;
  vol.gain.value=.9;out.connect(vol);vol.connect(ac.destination);master=vol;
  const ir=ac.createBuffer(2,rate*3.4|0,rate);
  for(let c=0;c<2;c++){const d=ir.getChannelData(c);let low=0;
    for(let i=0;i<d.length;i++){low+=(Math.random()*2-1-low)*.25;d[i]=low*Math.pow(1-i/d.length,2.6)}}
  const hall=ac.createConvolver(),wet=ac.createGain();hall.buffer=ir;wet.gain.value=.9;hall.connect(wet);wet.connect(out);
  const dirt=ac.createWaveShaper(),curve=new Float32Array(1024),dirtOut=ac.createGain();
  for(let i=0;i<1024;i++)curve[i]=Math.tanh((i/511.5-1)*3.5);
  dirt.curve=curve;dirtOut.gain.value=.7;dirt.connect(dirtOut);dirtOut.connect(out);dirtOut.connect(hall);

  const at=ms=>now+Math.max(0,ms/1000-elapsed);
  function route(node,o){
    node.connect(o.dirt?dirt:out);
    if(o.rev){const s=ac.createGain();s.gain.value=o.rev;node.connect(s);s.connect(hall)}
  }
  function env(t,dur,v,att){
    const g=ac.createGain();
    g.gain.setValueAtTime(.0001,t);
    g.gain.exponentialRampToValueAtTime(v,t+att);
    g.gain.exponentialRampToValueAtTime(.0001,t+dur);
    return g;
  }
  /* 잡음: 바람·폭발·잔해 */
  function nz(ms,dur,type,f0,f1,v,o={}){
    const t=at(ms),s=ac.createBufferSource(),f=ac.createBiquadFilter(),g=env(t,dur,v,o.att||.004);
    s.buffer=noiseBuf;s.loop=true;f.type=type;f.Q.value=o.q||.7;
    f.frequency.setValueAtTime(f0,t);f.frequency.exponentialRampToValueAtTime(f1,t+dur);
    s.connect(f);f.connect(g);route(g,o);s.start(t,Math.random()*2);s.stop(t+dur+.05);
  }
  /* 음: 저음 충격·휘파람 */
  function osc(ms,dur,type,f0,f1,v,o={}){
    const t=at(ms),x=ac.createOscillator(),g=env(t,dur,v,o.att||.006);
    x.type=type;x.frequency.setValueAtTime(f0,t);x.frequency.exponentialRampToValueAtTime(f1,t+dur);
    x.connect(g);route(g,o);x.start(t);x.stop(t+dur+.05);
  }
  /* 웅장한 금관 화음 */
  function brass(ms,dur,freq,v){
    const t=at(ms),f=ac.createBiquadFilter(),g=ac.createGain();
    f.type='lowpass';f.Q.value=1;
    f.frequency.setValueAtTime(300,t);f.frequency.exponentialRampToValueAtTime(3200,t+.18);f.frequency.exponentialRampToValueAtTime(700,t+dur);
    g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(v,t+.05);
    g.gain.setTargetAtTime(v*.6,t+.2,.3);g.gain.setTargetAtTime(.0001,t+dur*.65,dur*.12);
    [-9,0,9].forEach(cents=>{const x=ac.createOscillator();x.type='sawtooth';x.frequency.value=freq;x.detune.value=cents;x.connect(f);x.start(t);x.stop(t+dur+.1)});
    f.connect(g);route(g,{rev:.5});
  }

  const fall=(T.impact-T.meteor)/1000-.08; /* 충돌 직전 잠깐의 정적이 폭발을 키운다 */

  /* 1. 불길한 북소리 */
  [T.warn-250,T.warn+80,T.warn+300].forEach((ms,i)=>{osc(ms,.5,'sine',85,36,.35+i*.15,{rev:.5});nz(ms,.2,'lowpass',500,80,.2+i*.08,{rev:.4})});

  /* 2. 낙하: 점점 커지는 대기 마찰음 */
  nz(T.meteor,fall,'lowpass',70,1500,.9,{att:fall*.96,dirt:true});
  nz(T.meteor,fall,'bandpass',350,4200,.55,{att:fall*.96,q:1.6,rev:.3});
  osc(T.meteor,fall,'sine',2100,240,.13,{att:fall*.8,rev:.4});
  osc(T.meteor,fall,'sawtooth',45,110,.4,{att:fall*.95,dirt:true});

  /* 3. 충돌과 폭발 */
  const hit=T.impact;
  nz(hit,.16,'highpass',1800,6000,1.2,{att:.002,rev:.4});
  nz(hit,3.2,'lowpass',7000,45,1.6,{att:.006,dirt:true});
  nz(hit,1.4,'bandpass',900,90,1,{q:.6,rev:.7});
  osc(hit,3.4,'sine',78,21,1.5);
  osc(hit,1.3,'sine',170,30,1.1,{dirt:true});
  osc(hit,.5,'triangle',320,45,.8,{rev:.6});
  nz(hit+60,4.2,'lowpass',220,35,1.2,{att:.25,rev:.5}); /* 땅울림 */
  [[190,.85],[430,.6],[760,.42],[1180,.26]].forEach(([d,v])=>{ /* 연쇄 폭발 */
    nz(hit+d,.9,'lowpass',1800,60,v,{dirt:true,rev:.3});osc(hit+d,.8,'sine',95,28,v);
  });
  for(let i=0;i<110;i++){ /* 타는 잔해가 튀는 소리 */
    const d=60+Math.pow(Math.random(),1.5)*2400,f=600+Math.random()*4500;
    nz(hit+d,.02+Math.random()*.07,'bandpass',f,f*.7,.5*(1-d/2800),{att:.002,q:2.5,rev:.35});
  }
  for(let i=0;i<14;i++)osc(hit+30+Math.random()*600,.14,'triangle',2200+Math.random()*4000,900,.05,{rev:.5});

  /* 4. 새 이름 등장: 큰북 + 심벌 + 금관 팡파르 */
  osc(T.title,1.5,'sine',115,34,1.2,{rev:.3});
  nz(T.title,.6,'lowpass',2200,70,.8,{dirt:true,rev:.5});
  nz(T.title,2.4,'highpass',5000,7500,.22,{rev:.6});
  [73.42,110,146.83,220,293.66,369.99].forEach((f,i)=>brass(T.title+70,2.1,f,i<2?.13:.08));
  osc(T.title+430,.9,'sine',100,36,.7,{rev:.4});

  /* 5. 타임라인으로 착지 */
  nz(T.exit,.6,'bandpass',400,3200,.3,{att:.32,q:1.2,rev:.4});
  osc(T.land+60,1,'sine',1320,1320,.12,{rev:.6});
  [0,1,2,3].forEach(i=>osc(T.land+220+i*220,.22,'sine',540+i*120,900+i*150,.1,{rev:.4}));
}

/* ───── 그리기 도구 ───── */
const rand=(a,b)=>a+Math.random()*(b-a);
const clamp=v=>v<0?0:v>1?1:v;
const outBack=p=>1+2.7*Math.pow(p-1,3)+1.7*Math.pow(p-1,2);
function sprite(stops){
  const c=document.createElement('canvas');c.width=c.height=128;
  const g=c.getContext('2d'),r=g.createRadialGradient(64,64,0,64,64,64);
  stops.forEach(s=>r.addColorStop(s[0],s[1]));
  g.fillStyle=r;g.fillRect(0,0,128,128);return c;
}
function rounded(g,x,y,w,h,r){
  g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);
  g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath();
}
const CW=600,CH=250,CS=2;
function makeCard(){
  const c=document.createElement('canvas');c.width=CW*CS;c.height=CH*CS;
  const g=c.getContext('2d');g.scale(CS,CS);
  const bg=g.createLinearGradient(0,0,CW,CH);bg.addColorStop(0,'#FFFFFF');bg.addColorStop(1,'#E6DDD6');
  rounded(g,2,2,CW-4,CH-4,30);g.fillStyle=bg;g.fill();g.lineWidth=2;g.strokeStyle='#D8CBC0';g.stroke();
  const chip=g.createLinearGradient(40,34,100,78);chip.addColorStop(0,'#E4D2A8');chip.addColorStop(1,'#B49C6C');
  rounded(g,40,34,62,46,9);g.fillStyle=chip;g.fill();
  g.strokeStyle='rgba(90,70,40,.45)';g.lineWidth=1.5;
  [[40,57,102,57],[61,34,61,80],[81,34,81,80]].forEach(l=>{g.beginPath();g.moveTo(l[0],l[1]);g.lineTo(l[2],l[3]);g.stroke()});
  g.strokeStyle='#A8998E';g.lineWidth=4;g.lineCap='round';
  [9,18,27].forEach(r=>{g.beginPath();g.arc(526,57,r,-.8,.8);g.stroke()});
  g.textAlign='center';g.textBaseline='middle';
  g.fillStyle='#4A3B32';g.font="900 92px 'Pretendard Variable',Pretendard,sans-serif";g.fillText('환승결제',CW/2,142);
  g.fillStyle='#8B7A6E';g.font="700 19px 'Pretendard Variable',Pretendard,sans-serif";g.fillText('우리의 첫 번째 기획',CW/2,212);
  return c;
}
/* 충돌점에서 뻗는 조각: 안쪽·바깥 두 겹의 삼각형·사각형 */
function makeShards(){
  const N=16,cx=CW/2,cy=CH/2,edge=[],inner=[];
  for(let i=0;i<N;i++){
    const a=(i+rand(-.28,.28))/N*Math.PI*2,dx=Math.cos(a),dy=Math.sin(a);
    const d=Math.min(Math.abs(dx)>1e-6?cx/Math.abs(dx):1e9,Math.abs(dy)>1e-6?cy/Math.abs(dy):1e9);
    edge.push([cx+dx*d,cy+dy*d]);
    const r=rand(.38,.6);inner.push([cx+dx*d*r,cy+dy*d*r]);
  }
  const corners=[[CW,CH],[0,CH],[0,0],[CW,0]];
  const ang=p=>(Math.atan2(p[1]-cy,p[0]-cx)+Math.PI*2)%(Math.PI*2);
  const list=[];
  for(let i=0;i<N;i++){
    const j=(i+1)%N,a0=ang(edge[i]),span=(ang(edge[j])-a0+Math.PI*2)%(Math.PI*2);
    const between=corners.filter(c=>{const d=(ang(c)-a0+Math.PI*2)%(Math.PI*2);return d>0&&d<span});
    list.push([[cx,cy],inner[i],inner[j]]);
    list.push([inner[i],edge[i],...between,edge[j],inner[j]]);
  }
  return list.map(pts=>{
    const mx=pts.reduce((s,p)=>s+p[0],0)/pts.length,my=pts.reduce((s,p)=>s+p[1],0)/pts.length;
    const dx=mx-cx,dy=my-cy,d=Math.hypot(dx,dy)||1,sp=rand(520,1250);
    return {pts,mx,my,x:0,y:0,vx:dx/d*sp+rand(-120,120),vy:dy/d*sp-rand(150,520),a:0,va:rand(-7,7),s:1,vs:rand(-.25,.55)};
  });
}
function rock(n,r){return Array.from({length:n},(_,i)=>{const a=i/n*Math.PI*2,k=r*rand(.74,1.12);return[Math.cos(a)*k,Math.sin(a)*k]})}
function poly(g,pts){g.beginPath();pts.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.closePath()}

/* ───── 연출 ───── */
const T={warn:550,meteor:950,impact:2000,title:2380,exit:4100,land:4450,end:5700};
const HIT={x:800,y:525},FROM={x:1760,y:-230};
let played=false,run=null;

function play(){
  const root=document.createElement('div');root.className='mt';root.setAttribute('aria-hidden','true');
  root.innerHTML='<div class="mt-scrim"></div><div class="mt-box"><canvas></canvas><div class="mt-title"><span class="mt-eye">11/26 · 전복의 날</span><b class="mt-name">'+
    [...'전지적창업시점'].map(c=>'<span>'+c+'</span>').join('')+'</b><i class="mt-rule"></i></div></div><div class="mt-flash"></div>';
  slide.appendChild(root);
  const $=s=>root.querySelector(s);
  const scrim=$('.mt-scrim'),flash=$('.mt-flash'),cv=$('canvas'),title=$('.mt-title'),g=cv.getContext('2d');
  const k=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--k'))||1;
  const res=Math.min(2,Math.max(1,k*(devicePixelRatio||1)));
  cv.width=1600*res;cv.height=900*res;

  const glow=sprite([[0,'rgba(255,246,220,1)'],[.18,'rgba(255,196,96,.85)'],[.45,'rgba(234,88,12,.4)'],[1,'rgba(154,52,18,0)']]);
  const smoke=sprite([[0,'rgba(70,52,44,.7)'],[.6,'rgba(52,38,32,.35)'],[1,'rgba(40,30,26,0)']]);
  const card=makeCard();
  const meteor=rock(13,52),craters=[[-16,-12,12],[18,10,9],[-6,22,7]];
  const stars=Array.from({length:90},()=>({x:rand(0,1600),y:rand(0,900),r:rand(.6,2),p:rand(0,6)}));
  let shards=[],fire=[],smokes=[],sparks=[],rocks=[],raf=0,last=0,t0=0,done={};
  const anims=[];
  const anim=(el,frames,opt)=>{const a=el.animate(frames,opt);anims.push(a);return a};
  const once=(name,at,t,fn)=>{if(t>=at&&!done[name]){done[name]=1;fn()}};

  function impact(){
    shards=makeShards();
    anim(flash,[{opacity:1},{opacity:.75,offset:.12},{opacity:0}],{duration:700,easing:'ease-out'});
    const shake=[];for(let i=0;i<=14;i++){const m=34*Math.pow(1-i/14,1.6);shake.push({translate:rand(-m,m)+'px '+rand(-m,m)+'px'})}
    anim(stage,shake,{duration:750});anim($('.mt-box'),shake,{duration:750});
    for(let i=0;i<240;i++){const a=rand(0,Math.PI*2),v=rand(180,1500);
      sparks.push({x:HIT.x,y:HIT.y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-260,life:rand(.5,1.6),age:0,w:rand(1.5,4.5)})}
    for(let i=0;i<26;i++){const a=rand(Math.PI*.95,Math.PI*2.05),v=rand(300,950);
      rocks.push({x:HIT.x,y:HIT.y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,a:0,va:rand(-9,9),pts:rock(6,rand(6,22))})}
    for(let i=0;i<34;i++){const a=rand(0,Math.PI*2),v=rand(60,520);
      smokes.push({x:HIT.x+rand(-40,40),y:HIT.y+rand(-20,30),vx:Math.cos(a)*v,vy:Math.sin(a)*v*.45-40,r:rand(60,150),life:rand(1.2,2.4),age:0})}
  }
  function showTitle(){
    anim($('.mt-eye'),[{opacity:0,transform:'translateY(-18px)'},{opacity:1,transform:'none'}],{duration:420,fill:'forwards',easing:'ease-out'});
    root.querySelectorAll('.mt-name span').forEach((el,i)=>anim(el,[
      {opacity:0,transform:'translateY(-30px) scale(3.2)',filter:'blur(14px)'},
      {opacity:1,transform:'translateY(6px) scale(.92)',filter:'blur(0)',offset:.7},
      {opacity:1,transform:'none',filter:'blur(0)'}
    ],{duration:430,delay:i*55,fill:'forwards',easing:'cubic-bezier(.2,.7,.3,1)'}));
    anim($('.mt-rule'),[{opacity:0,transform:'scaleX(0)'},{opacity:1,transform:'scaleX(1)'}],{duration:500,delay:420,fill:'forwards',easing:'cubic-bezier(.2,.8,.2,1)'});
    anim(title,[{transform:'scale(1)'},{transform:'scale(1.05)'}],{duration:T.exit-T.title,fill:'forwards'});
  }
  /* 큰 제목이 타임라인의 11/26 표시로 빨려 들어간다 */
  function exit(){
    const tlx=pivot.offsetParent;
    const px=tlx.offsetLeft+tlx.offsetWidth*.197,py=tlx.offsetTop+30;
    const cx=800,cy=title.offsetTop+title.offsetHeight/2;
    anim(title,[{transform:'scale(1.05)',opacity:1},{opacity:.9,offset:.6},{transform:'translate('+(px-cx)+'px,'+(py-cy)+'px) scale(.14)',opacity:0}],
      {duration:480,fill:'forwards',easing:'cubic-bezier(.6,0,.8,.4)'});
    anim(scrim,[{opacity:1},{opacity:0}],{duration:650,fill:'forwards',easing:'ease-in-out'});
  }
  function land(){
    release();
    const a=anim(pivot,[
      {opacity:0,transform:'translateX(-50%) translateY(-26px) scale(1.5)'},
      {opacity:1,transform:'translateX(-50%) translateY(3px) scale(.95)',offset:.6},
      {opacity:1,transform:'translateX(-50%)'}
    ],{duration:620,fill:'forwards',easing:'ease-out'});
    run.pivotAnim=a;
  }

  function draw(t,dt){
    g.setTransform(res,0,0,res,0,0);g.clearRect(0,0,1600,900);
    const night=clamp(t/500)*(1-clamp((t-T.exit)/500));
    stars.forEach(s=>{g.globalAlpha=night*(.35+.35*Math.sin(t/260+s.p));g.fillStyle='#FFE9D2';g.fillRect(s.x,s.y,s.r,s.r)});
    g.globalAlpha=1;

    /* 낙하 예고: 충돌 지점이 붉게 달아오른다 */
    if(t>T.warn&&t<T.impact){
      const p=clamp((t-T.warn)/(T.impact-T.warn));
      g.save();g.translate(HIT.x,HIT.y);
      g.globalCompositeOperation='lighter';g.globalAlpha=.25+.5*p;
      g.drawImage(glow,-420*p,-210*p,840*p,420*p);
      g.restore();
    }

    /* 환승결제 카드: 등장 → 떨림 → 산산조각 */
    if(t<T.impact){
      const p=clamp((t-60)/460),sc=p?.7+.3*outBack(p):0;
      const q=Math.pow(clamp((t-T.meteor)/(T.impact-T.meteor)),2);
      g.save();g.globalAlpha=clamp(p*2);
      g.translate(HIT.x+rand(-9,9)*q,HIT.y+rand(-7,7)*q);g.rotate(-.03+rand(-.012,.012)*q);g.scale(sc,sc);
      g.shadowColor='rgba(234,88,12,'+(.35+.6*q)+')';g.shadowBlur=30+70*q;
      g.drawImage(card,-CW/2,-CH/2,CW,CH);
      g.restore();
    }

    /* 메테오 */
    if(t>=T.meteor&&t<T.impact){
      const p=(t-T.meteor)/(T.impact-T.meteor),e=Math.pow(p,1.75);
      const x=FROM.x+(HIT.x-FROM.x)*e,y=FROM.y+(HIT.y-FROM.y)*e;
      const dx=HIT.x-FROM.x,dy=HIT.y-FROM.y,len=Math.hypot(dx,dy),ux=dx/len,uy=dy/len,size=.55+.9*p;
      for(let i=0;i<9;i++){const off=rand(-34,34)*size;
        fire.push({x:x-uy*off-ux*rand(0,60),y:y+ux*off-uy*rand(0,60),vx:-ux*rand(80,420),vy:-uy*rand(80,420),r:rand(26,70)*size,life:rand(.22,.55),age:0})}
      if(Math.random()<.7)smokes.push({x:x-ux*90,y:y-uy*90,vx:-ux*60+rand(-30,30),vy:-uy*60+rand(-30,30),r:rand(40,90)*size,life:rand(.7,1.4),age:0});
      g.save();g.globalCompositeOperation='lighter';
      const tl=620*p+180,tx=x-ux*tl,ty=y-uy*tl;
      [[58,'rgba(234,88,12,.55)'],[30,'rgba(255,178,70,.75)'],[12,'rgba(255,244,214,.95)']].forEach(([w,col])=>{
        const gr=g.createLinearGradient(x,y,tx,ty);gr.addColorStop(0,col);gr.addColorStop(1,'rgba(154,52,18,0)');
        g.fillStyle=gr;g.beginPath();g.moveTo(x-uy*w*size,y+ux*w*size);g.lineTo(tx,ty);g.lineTo(x+uy*w*size,y-ux*w*size);g.fill();
      });
      g.drawImage(glow,x-170*size,y-170*size,340*size,340*size);
      g.restore();
      g.save();g.translate(x,y);g.rotate(t/140);g.scale(size,size);
      const body=g.createRadialGradient(ux*20,uy*20,4,0,0,60);
      body.addColorStop(0,'#8A4A24');body.addColorStop(1,'#2A150C');
      poly(g,meteor);g.fillStyle=body;g.fill();g.lineWidth=5;g.strokeStyle='#FFA347';g.shadowColor='#FF7A1F';g.shadowBlur=26;g.stroke();
      g.shadowBlur=0;g.fillStyle='rgba(20,9,4,.65)';
      craters.forEach(c=>{g.beginPath();g.arc(c[0],c[1],c[2],0,7);g.fill()});
      g.restore();
    }

    /* 연기 */
    smokes=smokes.filter(s=>(s.age+=dt)<s.life);
    smokes.forEach(s=>{s.x+=s.vx*dt;s.y+=s.vy*dt;s.vx*=1-1.6*dt;s.vy*=1-1.6*dt;
      const p=s.age/s.life,r=s.r*(.6+1.5*p);g.globalAlpha=(1-p)*.75*night;g.drawImage(smoke,s.x-r,s.y-r,r*2,r*2)});
    g.globalAlpha=1;

    g.save();g.globalCompositeOperation='lighter';
    fire=fire.filter(f=>(f.age+=dt)<f.life);
    fire.forEach(f=>{f.x+=f.vx*dt;f.y+=f.vy*dt;const p=f.age/f.life,r=f.r*(1-.6*p);g.globalAlpha=(1-p)*.8;g.drawImage(glow,f.x-r,f.y-r,r*2,r*2)});
    g.globalAlpha=1;

    /* 충격파 */
    if(t>=T.impact){
      const a=(t-T.impact)/1000;
      if(a<.5){g.globalAlpha=1-a/.5;const r=240+900*a;g.drawImage(glow,HIT.x-r,HIT.y-r,r*2,r*2)}
      [[0,1100,26,'255,214,150'],[.09,900,14,'255,122,40'],[.2,700,8,'255,216,77']].forEach(([d,max,w,col])=>{
        const p=(a-d)/.85;if(p<=0||p>=1)return;
        const r=40+max*(1-Math.pow(1-p,3));g.globalAlpha=1;
        g.strokeStyle='rgba('+col+','+(1-p)+')';g.lineWidth=w*(1-p)+1;
        g.beginPath();g.ellipse(HIT.x,HIT.y,r,r*.72,0,0,7);g.stroke();
      });
      g.globalAlpha=1;
    }
    g.restore();

    /* 카드 조각·파편 */
    shards.forEach(s=>{
      s.vy+=1250*dt;s.x+=s.vx*dt;s.y+=s.vy*dt;s.vx*=1-.9*dt;s.a+=s.va*dt;s.s+=s.vs*dt;
      const fade=1-clamp((t-T.impact-750)/650);if(!fade)return;
      g.save();g.globalAlpha=fade;
      g.translate(HIT.x-CW/2+s.mx+s.x,HIT.y-CH/2+s.my+s.y);g.rotate(s.a);g.scale(s.s,s.s);g.translate(-s.mx,-s.my);
      poly(g,s.pts);g.save();g.clip();g.drawImage(card,0,0,CW,CH);g.restore();
      g.strokeStyle='rgba(255,150,60,.9)';g.lineWidth=2.5;g.stroke();
      g.restore();
    });
    rocks.forEach(r=>{
      r.vy+=1400*dt;r.x+=r.vx*dt;r.y+=r.vy*dt;r.a+=r.va*dt;
      g.save();g.globalAlpha=night;g.translate(r.x,r.y);g.rotate(r.a);poly(g,r.pts);g.fillStyle='#2A150C';g.fill();g.strokeStyle='#C2551B';g.lineWidth=2;g.stroke();g.restore();
    });

    g.save();g.globalCompositeOperation='lighter';g.lineCap='round';
    if(t>T.title&&t<T.exit&&Math.random()<.8)sparks.push({x:rand(300,1300),y:rand(640,720),vx:rand(-40,40),vy:rand(-420,-140),life:rand(.6,1.3),age:0,w:rand(1,3)});
    sparks=sparks.filter(s=>(s.age+=dt)<s.life);
    sparks.forEach(s=>{
      s.vy+=520*dt;s.x+=s.vx*dt;s.y+=s.vy*dt;s.vx*=1-1.3*dt;s.vy*=1-.5*dt;
      const p=1-s.age/s.life;
      g.strokeStyle='rgba(255,'+(120+(120*p|0))+','+(40+(90*p|0))+','+p+')';g.lineWidth=s.w*(.4+p);
      g.beginPath();g.moveTo(s.x,s.y);g.lineTo(s.x-s.vx*.035,s.y-s.vy*.035);g.stroke();
    });
    g.restore();
  }

  function frame(now){
    if(!t0){t0=last=now;anim(scrim,[{opacity:0},{opacity:1}],{duration:450,fill:'forwards'});sfxPlay(T,0)}
    const t=now-t0,dt=Math.min(.034,(now-last)/1000);last=now;
    once('impact',T.impact,t,impact);
    once('title',T.title,t,showTitle);
    once('exit',T.exit,t,exit);
    once('land',T.land,t,land);
    draw(t,dt);
    if(t<T.end)raf=requestAnimationFrame(frame);else finish(false);
  }

  run={
    stop(){cancelAnimationFrame(raf);clearTimeout(this.wait);anims.forEach(a=>a.cancel());root.remove()},
    wait:0,pivotAnim:null
  };
  /* 슬라이드가 밀려 들어온 뒤에, 글꼴이 준비되면 시작 */
  const mine=run;
  mine.wait=setTimeout(()=>{
    const font=document.fonts?document.fonts.load("900 92px 'Pretendard Variable'").catch(()=>{}):Promise.resolve();
    font.then(()=>{if(run===mine)raf=requestAnimationFrame(frame)});
  },480);
}

/* 숨겨 둔 카드·표시를 풀면 슬라이드 원래의 등장 애니메이션이 그대로 이어진다 */
function release(){
  if(!slide.classList.contains('mt-hold'))return;
  const axis=slide.querySelector('.tlx .axis');
  axis.classList.add('mt-open');
  slide.classList.remove('mt-hold');
  setTimeout(()=>axis.classList.remove('mt-open'),1600);
}
function finish(aborted){
  const r=run;if(!r)return;run=null;
  release();
  if(aborted){sfxStop();r.stop();return}
  /* 끝까지 본 경우: 원래 CSS 애니메이션이 끝난 뒤에 덧씌운 효과를 걷는다 */
  const p=r.pivotAnim;r.pivotAnim=null;
  r.stop();
  if(p){const keep=pivot.animate([{opacity:1},{opacity:1}],{duration:600});keep.onfinish=()=>keep.cancel()}
}

function check(){
  const on=slide.classList.contains('on');
  if(on&&!played){played=true;play()}
  else if(!on&&run)finish(true);
}
slide.classList.add('mt-hold');
new MutationObserver(check).observe(slide,{attributes:true,attributeFilter:['class']});
addEventListener('beforeprint',()=>{if(run)finish(true);else slide.classList.remove('mt-hold')});
check();
})();
