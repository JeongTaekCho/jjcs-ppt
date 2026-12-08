/* 청중 화면(index.html) ↔ 발표자 화면(index.html?presenter=1) 동기화.
   창 사이 메시지는 window.postMessage(열어 준 창 ↔ 연 창)와 BroadcastChannel 둘 다 쓴다. */
(function(){
'use strict';
const Q=new URLSearchParams(location.search);
const MODE=Q.has('embed')?'embed':Q.has('presenter')?'presenter':'main';
document.documentElement.classList.add('m-'+MODE);
const D=window.__deck;if(!D)return;
const SLIDES=D.slides,N=SLIDES.length,MAIN=SLIDES.filter(s=>!s.hasAttribute('data-appendix')).length,APX=i=>!!SLIDES[i]&&SLIDES[i].hasAttribute('data-appendix');
const SC=window.DECK_SCRIPT||{},QA=window.DECK_QA||[];
let bc=null;try{bc=new BroadcastChannel('jjcs-deck-sync')}catch(e){}

/* 페이지 번호 "NN / 총장수" 자동 부여 */
SLIDES.forEach((s,i)=>{const pg=s.querySelector('.pg');if(pg)pg.textContent=APX(i)?'부록':(i+1)+' / '+MAIN});
const ctEl=document.getElementById('ct');if(ctEl)ctEl.textContent=APX(D.cur)?'부록':(D.cur+1)+' / '+MAIN;

function post(win,msg){msg.jjcs=1;try{win&&!win.closed&&win.postMessage(msg,'*')}catch(e){}}
function bcast(msg){msg.jjcs=1;try{bc&&bc.postMessage(msg)}catch(e){}}

/* ───── 미리보기(iframe) ───── */
if(MODE==='embed'){
  /* 성능: 미리보기 창은 영상을 미리 받지 않는다(첫 장면 정보만) */
  document.querySelectorAll('video').forEach(v=>{v.preload='metadata';v.autoplay=false});
  addEventListener('message',e=>{const m=e.data;if(m&&m.jjcs&&m.type==='jump')D.jump(m.i)});
  return;
}

/* ───── 청중 화면 ───── */
if(MODE==='main'){
  let pres=null;
  window.__onmark=i=>{const m={type:'state',i};post(pres,m);bcast(m)};
  function onMsg(m){
    if(!m||!m.jjcs)return;
    if(m.type==='go'&&m.i!==D.cur)D.go(m.i);
    else if(m.type==='hello'){const s={type:'state',i:D.cur};post(pres,s);bcast(s)}
  }
  addEventListener('message',e=>{if(e.data&&e.data.jjcs&&e.source&&e.source!==window&&!pres)pres=e.source;onMsg(e.data)});
  if(bc)bc.onmessage=e=>onMsg(e.data);
  function presenterURL(){const u=new URL(location.href);u.search='?presenter=1';u.hash='';return u.toString()}
  function openPresenter(feat){
    if(pres&&!pres.closed){pres.focus();return pres}
    pres=window.open(presenterURL(),'jjcs-presenter',feat||'popup=yes,width=1500,height=900');
    return pres;
  }
  /* 작은 안내 메시지. action이 있으면 버튼을 붙인다(버튼 클릭은 새 사용자 동작이라 팝업이 막히지 않는다) */
  function toast(msg,ms,action){
    let t=document.getElementById('jjcs-toast');
    if(!t){t=document.createElement('div');t.id='jjcs-toast';document.body.appendChild(t)}
    t.innerHTML='<span>'+msg+'</span>';
    if(action){const b=document.createElement('button');b.type='button';b.textContent=action.label;b.addEventListener('click',()=>{t.classList.remove('on');action.run()});t.appendChild(b)}
    t.classList.add('on');clearTimeout(t._h);t._h=setTimeout(()=>t.classList.remove('on'),ms||6000);
  }
  /* 화면 정보는 미리 받아 둔다. 클릭 순간에 기다리면 클릭 효력이 사라져 팝업이 막힌다 */
  let screenInfo=null;
  const canPlace='getScreenDetails' in window;
  async function loadScreens(ask){
    if(!canPlace)return null;
    try{
      if(!ask){const st=await navigator.permissions.query({name:'window-management'});if(st.state!=='granted')return null}
      screenInfo=await window.getScreenDetails();
      screenInfo.addEventListener('screenschange',()=>{});
    }catch(e){screenInfo=null}
    return screenInfo;
  }
  loadScreens(false);
  function pickScreens(){
    const list=screenInfo?screenInfo.screens:[];
    if(list.length<2)return null;
    const laptop=list.find(x=>x.isInternal)||screenInfo.currentScreen;
    const external=list.find(x=>x!==laptop);
    return external?{laptop,external}:null;
  }
  function featFor(scr){return `popup=yes,left=${scr.availLeft},top=${scr.availTop},width=${scr.availWidth},height=${scr.availHeight}`}
  function manualHint(msg){
    const w=openPresenter();
    if(!w){toast(msg+' 아래 버튼으로 발표자 창을 여세요.',15000,{label:'발표자 창 열기',run:()=>openPresenter()});return}
    toast(msg,10000);
  }
  /* 프레젠테이션 모드: 청중 화면은 확장 디스플레이 전체 화면, 발표자 화면은 노트북 화면 */
  function startShow(){
    if(!canPlace){manualHint('이 브라우저는 화면 자동 배치를 지원하지 않아요(Chrome · Edge 권장). 이 창을 프로젝터 화면으로 옮기고 전체 화면을 눌러 주세요.');return}
    if(!screenInfo){
      /* 처음 한 번: 권한만 받고 다시 누르게 한다 */
      loadScreens(true).then(d=>{
        if(!d){manualHint('화면 배치 권한이 없어요. 주소창 왼쪽 사이트 설정에서 <b>창 관리</b>를 허용하거나, 이 창을 프로젝터 화면으로 옮기고 전체 화면을 눌러 주세요.');return}
        toast('화면 준비 완료. <b>발표 시작</b>을 한 번 더 눌러 주세요.',8000,{label:'발표 시작',run:startShow});
      });
      return;
    }
    const pair=pickScreens();
    if(!pair){manualHint('두 번째 화면을 찾지 못했어요. 디스플레이를 <b>확장</b>으로 연결했는지 확인해 주세요.');return}
    /* 같은 순간에: 이 창은 확장 디스플레이 전체 화면, 발표자 창은 노트북 화면 */
    document.documentElement.requestFullscreen({screen:pair.external,navigationUI:'hide'}).catch(()=>{});
    const feat=featFor(pair.laptop);
    const w=openPresenter(feat);
    if(!w){toast('발표자 창이 팝업 차단으로 막혔어요.',20000,{label:'발표자 창 열기',run:()=>openPresenter(feat)});return}
    toast('프레젠테이션 시작 · 노트북의 <b>발표자 화면</b>에서 → 키로 넘기세요. 끝내려면 Esc',5000);
  }
  const ui=document.querySelector('.ui');
  if(ui){
    const sb=document.createElement('button');sb.type='button';sb.id='showbtn';sb.className='show';sb.setAttribute('aria-label','프레젠테이션 모드 시작');
    sb.innerHTML='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>발표 시작 (F)';
    sb.addEventListener('click',startShow);
    ui.insertBefore(sb,ui.firstChild);
    const b=document.createElement('button');b.type='button';b.id='pvbtn';b.setAttribute('aria-label','발표자 화면 열기');
    b.innerHTML='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg>발표자 (P)';
    b.addEventListener('click',()=>openPresenter());
    ui.appendChild(b);
  }
  addEventListener('keydown',e=>{
    if(e.metaKey||e.ctrlKey||e.altKey)return;
    if(e.key==='p'||e.key==='P'){e.preventDefault();openPresenter()}
    else if(e.key==='f'||e.key==='F'){e.preventDefault();startShow()}
  });
  return;
}

/* ───── 발표자 화면 ───── */
const IDS=SLIDES.map(s=>s.id);
const TITLES=SLIDES.map(s=>s.getAttribute('aria-label')||s.id);
const MEMOS=SLIDES.map(s=>{const n=s.querySelector('.note');return n?n.textContent.trim():''});
const SECS=IDS.map(id=>(SC[id]&&SC[id].sec)||30);
const WHO=IDS.map(id=>(SC[id]&&SC[id].who)||'');
const CUM=[0];SECS.forEach((s,i)=>CUM.push(CUM[i]+s));
const TOTAL=CUM[MAIN],TARGET=25*60;
const fmt=t=>{t=Math.max(0,Math.round(t));return String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0')};
const mmss=t=>{t=Math.round(Math.abs(t));return Math.floor(t/60)+':'+String(t%60).padStart(2,'0')};
const esc=s=>s.replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
const rich=s=>esc(s).replace(/\*\*(.+?)\*\*/g,'<mark>$1</mark>');

/* 청중 화면 DOM 제거(미리보기 iframe만 사용) */
['deck'].forEach(id=>{const el=document.getElementById(id);if(el)el.remove()});
document.title='발표자 화면 · 전지적 창업시점';
let cur=D.cur,font=+(localStorage.getItem('jjcs-font')||30);
let t0=+(sessionStorage.getItem('jjcs-t0')||0),running=!!t0,paused=0,pausedAt=0;

const pv=document.createElement('div');pv.id='pv';
pv.innerHTML=`
<header class="pv-top">
 <div class="pv-timer"><b id="pvEl">00:00</b><span>/ ${fmt(TARGET)}</span></div>
 <span class="pv-pace" id="pvPace">대기</span>
 <div class="pv-pos"><b id="pvN">1</b><span style="color:#B8A89D">/ ${MAIN}</span><span class="tt" id="pvT"></span><span class="pv-who" id="pvWho"></span></div>
 <div class="pv-bud" id="pvB"></div>
 <span class="pv-link" id="pvLink">○ 청중 화면 대기</span>
 <div class="pv-btns">
  <button id="pvPrev" title="이전 (←)">◀</button><button id="pvNext" class="pri" title="다음 (→, 스페이스)">다음 ▶</button>
  <button id="pvA-" title="글자 작게 (-)">A−</button><button id="pvA+" title="글자 크게 (+)">A+</button>
  <button id="pvRun" title="시작/일시정지 (S)">⏱ 시작</button><button id="pvRst" title="타이머 처음부터">↺</button>
  <button id="pvPrint" title="대본·예상질문 인쇄 / PDF 저장">인쇄</button>
 </div>
</header>
<div class="pv-body">
 <section class="pv-left">
  <div><div class="pv-label">지금 화면</div><div class="pv-frame cur"><iframe id="pvF1" title="현재 슬라이드"></iframe></div></div>
  <div class="pv-next"><div class="pv-label">다음 화면</div><div class="pv-frame"><iframe id="pvF2" title="다음 슬라이드"></iframe></div></div>
  <div class="pv-prog"><div class="pv-bar"><i id="pvBar"></i></div><small id="pvBarT"></small></div>
 </section>
 <section class="pv-right">
  <div class="pv-tabs" role="tablist">
   <button role="tab" data-t="say" aria-selected="true">대본 (1)</button>
   <button role="tab" data-t="qa" aria-selected="false">예상 질문 (2)</button>
   <button role="tab" data-t="agenda" aria-selected="false">전체 진행 (3)</button>
   <button role="tab" data-t="memo" aria-selected="false">메모 (4)</button>
  </div>
  <div class="pv-pane on" id="pane-say"></div>
  <div class="pv-pane" id="pane-qa"></div>
  <div class="pv-pane" id="pane-agenda"></div>
  <div class="pv-pane" id="pane-memo"></div>
 </section>
</div>`;
document.body.appendChild(pv);
const $=id=>document.getElementById(id);

/* 인쇄용 전체 대본 */
const pr=document.createElement('div');pr.id='pv-print';
pr.innerHTML=`<h1>전지적 창업시점 · 발표 대본 (${MAIN}장 + 부록 · 목표 ${fmt(TOTAL)})</h1>`+
 IDS.map((id,i)=>{const s=SC[id]||{say:''};return `<div class="s"><h2>${i+1}. ${esc(TITLES[i])}${WHO[i]?` <span class="w">발표 · ${esc(WHO[i])}</span>`:''} <small>· ${mmss(SECS[i])} (누적 ${mmss(CUM[i+1])})</small></h2>${s.key?`<p class="k">핵심: ${esc(s.key)}</p>`:''}${s.say.split(/\n\n+/).map(p=>`<p>${rich(p)}</p>`).join('')}</div>`}).join('')+
 `<h1 style="margin-top:14px">예상 질문</h1>`+QA.map(q=>`<div class="qa"><p class="k">Q. ${esc(q.q)} <small>[${esc(q.g)}]</small></p><p>${rich(q.a)}</p>${q.know?`<p><small>알아 둘 것: ${esc(q.know)}</small></p>`:''}</div>`).join('');
document.body.appendChild(pr);

/* 미리보기 iframe */
const base=new URL(location.href);base.search='?embed=1';
function frameSrc(i){base.hash=IDS[Math.min(N-1,i)];return base.toString()}
const f1=$('pvF1'),f2=$('pvF2');
f1.src=frameSrc(cur);f2.src=frameSrc(Math.min(N-1,cur+1));
let framesReady=0;[f1,f2].forEach(f=>f.addEventListener('load',()=>{framesReady++;syncFrames()}));
function syncFrames(){post(f1.contentWindow,{type:'jump',i:cur});post(f2.contentWindow,{type:'jump',i:Math.min(N-1,cur+1)})}

/* 대본·질문·진행표 렌더링 */
function renderSay(){
  const s=SC[IDS[cur]]||{say:'(대본 없음)'};
  $('pane-say').style.fontSize=font+'px';
  const nx=cur<N-1?WHO[cur+1]:'';const hand=nx&&nx!==WHO[cur]?`<p class="pv-hand">다음 장은 <b>${esc(nx)}</b> 님 차례</p>`:'';
  $('pane-say').innerHTML=(WHO[cur]?`<div class="pv-spk">발표 · ${esc(WHO[cur])}</div>`:'')+(s.key?`<div class="pv-key">핵심 · ${esc(s.key)}</div>`:'')+
   `<div class="pv-say">`+s.say.split(/\n\n+/).map(p=>{
     const cls=/^▶/.test(p)?'act':/^⚠/.test(p)?'warn':'';return `<p class="${cls}">${rich(p)}</p>`}).join('')+`</div>`+hand;
  $('pane-say').scrollTop=0;
  $('pane-memo').innerHTML=`<div class="pv-memo" style="font-size:${Math.max(15,font-8)}px">${esc(MEMOS[cur]||'(이 장의 메모 없음)')}</div>`;
}
let qaGroup='전체';
function renderQA(){
  const gs=['전체',...new Set(QA.map(q=>q.g))];
  $('pane-qa').style.fontSize=Math.max(16,font-8)+'px';
  $('pane-qa').innerHTML=`<div class="pv-qa-f">${gs.map(g=>`<button data-g="${g}" class="${g===qaGroup?'on':''}">${g}</button>`).join('')}</div><div class="pv-qa">`+
   QA.filter(q=>qaGroup==='전체'||q.g===qaGroup).map(q=>`<details><summary>${esc(q.q)}<span class="g">${esc(q.g)}</span></summary><div class="a">${rich(q.a)}</div>${q.know?`<div class="k">알아 둘 것 · ${esc(q.know)}</div>`:''}</details>`).join('')+`</div>`;
}
$('pane-qa').addEventListener('click',e=>{const b=e.target.closest('[data-g]');if(b){qaGroup=b.dataset.g;renderQA()}});
function renderAgenda(){
  $('pane-agenda').style.fontSize='16px';
  $('pane-agenda').innerHTML=`<table class="pv-agenda">`+IDS.map((id,i)=>`<tr data-i="${i}" class="${i===cur?'cur':''}"><td class="n">${i+1}</td><td>${esc(TITLES[i])}</td><td class="w">${esc(WHO[i])}</td><td class="t">${mmss(SECS[i])}</td><td class="t">${mmss(CUM[i+1])}</td></tr>`).join('')+`</table><p style="color:#B8A89D;margin-top:12px">목표 합계 ${mmss(TOTAL)} · 마지막 열은 이 장이 끝나야 하는 누적 시간. 행을 누르면 그 장으로 이동합니다.</p>`;
}
$('pane-agenda').addEventListener('click',e=>{const r=e.target.closest('[data-i]');if(r)setCur(+r.dataset.i)});
function tab(t){
  pv.querySelectorAll('.pv-tabs button').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.t===t)));
  pv.querySelectorAll('.pv-pane').forEach(p=>p.classList.toggle('on',p.id==='pane-'+t));
  if(t==='qa')renderQA();if(t==='agenda')renderAgenda();
}
pv.querySelector('.pv-tabs').addEventListener('click',e=>{const b=e.target.closest('button');if(b)tab(b.dataset.t)});

/* 이동 */
function setCur(i,remote){
  i=Math.max(0,Math.min(N-1,i));
  const prev=cur,changed=i!==cur;cur=i;
  $('pvN').textContent=APX(i)?'부록':i+1;$('pvT').textContent=TITLES[i];$('pvWho').textContent=WHO[i]?'발표 · '+WHO[i]:'';
  $('pvB').innerHTML=`이 장 <b>${mmss(SECS[i])}</b> · 끝낼 시각 <b>${mmss(CUM[i+1])}</b>`;
  $('pvBar').style.width=((i+1)/N*100)+'%';
  $('pvBarT').textContent=APX(i)?'부록 · 질의응답용':`${i+1} / ${MAIN}장 · 남은 ${Math.max(0,MAIN-i-1)}장`;
  renderSay();
  if(pv.querySelector('#pane-agenda.on'))renderAgenda();
  syncFrames();
  if(!t0&&changed&&prev===0)startTimer();
  if(!remote&&changed){const m={type:'go',i};post(window.opener,m);bcast(m)}
  tick();
}
function onMsg(m){
  if(!m||!m.jjcs)return;
  if(m.type==='state'){linked();if(m.i!==cur)setCur(m.i,true)}
}
function linked(){const l=$('pvLink');l.classList.add('on');l.textContent='● 청중 화면 연결됨'}
addEventListener('message',e=>{if(e.data&&e.data.jjcs&&e.source===window.opener)onMsg(e.data)});
if(bc)bc.onmessage=e=>onMsg(e.data);
post(window.opener,{type:'hello'});bcast({type:'hello'});

/* 타이머 */
function elapsed(){if(!t0)return 0;return ((paused?pausedAt:Date.now())-t0)/1000}
function startTimer(){if(!t0)t0=Date.now();running=true;paused=0;sessionStorage.setItem('jjcs-t0',String(t0));$('pvRun').textContent='❚❚ 일시정지'}
function toggleTimer(){
  if(!t0){startTimer();return}
  if(running){running=false;paused=1;pausedAt=Date.now();$('pvRun').textContent='▶ 계속'}
  else{t0+=Date.now()-pausedAt;paused=0;running=true;sessionStorage.setItem('jjcs-t0',String(t0));$('pvRun').textContent='❚❚ 일시정지'}
}
function resetTimer(){t0=0;running=false;paused=0;sessionStorage.removeItem('jjcs-t0');$('pvRun').textContent='⏱ 시작';tick()}
function tick(){
  const e=elapsed();$('pvEl').textContent=fmt(e);
  const p=$('pvPace');
  if(!t0){p.className='pv-pace';p.textContent='대기 · 2번째 장부터 자동 시작';return}
  const plannedStart=CUM[cur],plannedEnd=CUM[cur+1];
  const diff=e-plannedEnd;               /* 이 장을 끝내야 하는 시각 대비 */
  if(e>TARGET){p.className='pv-pace late';p.textContent='목표 25:00 초과'}
  else if(e>plannedEnd+15){p.className='pv-pace late';p.textContent=`이 장 ${mmss(e-plannedEnd)} 초과 · 한 장 건너뛸 준비`}
  else if(e<plannedStart-20){p.className='pv-pace early';p.textContent=`${mmss(plannedStart-e)} 빠름 · 천천히`}
  else{p.className='pv-pace';p.textContent=`계획대로 · 이 장 끝까지 ${mmss(Math.max(0,-diff))}`}
}
setInterval(tick,500);
if(running){$('pvRun').textContent='❚❚ 일시정지'}

/* 버튼·키 */
$('pvPrev').onclick=()=>setCur(cur-1);$('pvNext').onclick=()=>setCur(cur+1);
$('pvRun').onclick=toggleTimer;$('pvRst').onclick=()=>{if(confirm('타이머를 처음부터 다시 시작할까요?'))resetTimer()};
function setFont(d){font=Math.max(18,Math.min(54,font+d));localStorage.setItem('jjcs-font',String(font));renderSay();renderQA()}
$('pvA-').onclick=()=>setFont(-2);$('pvA+').onclick=()=>setFont(2);
$('pvPrint').onclick=()=>print();
addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey)return;
  e.stopImmediatePropagation();
  const k=e.key;if(e.target.closest&&e.target.closest('summary'))if(k===' '||k==='Enter')return;
  if(['ArrowRight','ArrowDown','PageDown',' '].includes(k)){e.preventDefault();setCur(cur+1)}
  else if(['ArrowLeft','ArrowUp','PageUp'].includes(k)){e.preventDefault();setCur(cur-1)}
  else if(k==='Home')setCur(0);else if(k==='End')setCur(N-1);
  else if(k==='+'||k==='=')setFont(2);else if(k==='-'||k==='_')setFont(-2);
  else if(k==='1')tab('say');else if(k==='2')tab('qa');else if(k==='3')tab('agenda');else if(k==='4')tab('memo');
  else if(k==='s'||k==='S')toggleTimer();
},true);

setCur(cur,true);tab('say');
})();
