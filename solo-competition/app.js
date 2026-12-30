import {roundStatus,boardTools,viewControls,hostBoard,boardArea,prepQuestions,questionMenu,askPanel,guessPanel,hostMetrics,hostQuestion,resultFigure} from './competition-ui.js';
import {BANK} from './board-bank.js';
import {DEFAULT_TIMING as T,fmtTime} from './timing.js';
import {createRound,candidates,tick,move,mark,undo} from './engine.js';
import {esc as E,mathText,printMathText,eq,twoPoints} from './math.js';
import {drawSoloCard} from './cards.js';
import {DRAFT_VIEWS,freshDraft,draftCanvas,draftClick} from './draft.js';
import {relationHTML} from './reveal.js';
const SKEY='spatial-cipher-timed-solo-v01',RKEY=SKEY+'-records';
const app=document.querySelector('#app'),scopeName={basic:'基本 × 基本',mixed:'基本 × 進階',advanced:'進階 × 進階'};
const code=i=>String(i+1).padStart(2,'0'),yes=v=>v?'是':'否';
const reason={solved:'成功解密',computer_solved:'電腦已解密',attempts_exhausted:'猜答機會用完',time_limit:'時間到'};
const outcome={correct:'首次答對',corrected:'修正答對',timeout:'超時公布',help:'求救公布',revealed:'系統公布',computer:'電腦回答'};
const read=(k,f)=>{try{return JSON.parse(localStorage.getItem(k)||'null')??f}catch{return f}};
let s=read(SKEY,null),records=read(RKEY,[]),selected=null,selectedQ=null,claim='',view=0,rep='image',filter='all',sketch=freshDraft(),sketchTool='line',pen=0,lastAction=0,storageError=false,focusMode=null,normalScroll=0,restoreScroll=null;
let selectedRole=s?.role==="detective"?"detective":"host";
function persist(){try{localStorage.setItem(SKEY,JSON.stringify(s));localStorage.setItem(RKEY,JSON.stringify(records))}catch{storageError=true}}
function archive(){if(s?.done&&!records.some(r=>r.started===s.started)){records.push({started:s.started,role:s.role,scope:s.scope,done:s.done,log:s.log.map(l=>({...l,text:s.qs[l.q].text})),events:s.events,guesses:s.guesses,penalties:s.penalties,boardId:s.boardId,target:s.target,secret:s.cards[s.target].card});persist()}}
const btn=(a,label,disabled=false,cls='secondary')=>'<button data-a="'+a+'" class="'+cls+'" '+(disabled?'disabled':'')+'>'+label+'</button>';
const card=(c,v=0,annotation=false)=>!annotation&&rep==='eq'?eq(c):!annotation&&rep==='points'?twoPoints(c):drawSoloCard(c,v,annotation);
const noteText=t=>mathText(String(t??'').replace('與本活動的「兩直線互相垂直」不同','與「兩直線互相垂直」不同').replace('本活動：兩直線垂直指','兩直線垂直指'));
function clockHTML(label,id){return '<div class="clock-box"><small>'+label+'</small><b id="'+id+'">—</b></div>'}
function updateClocks(){if(!s||s.done)return;let now=Date.now();for(let [id,v] of [['phase-clock',s.deadline],['round-clock',s.roundDeadline]]){let el=document.getElementById(id);if(el&&v){el.textContent=fmtTime((v-now)/1000);el.classList.toggle('urgent',v-now<=5000)}}}
function send(a,v){if(Date.now()-lastAction<400)return;lastAction=Date.now();move(s,a,v);selectedQ=null;persist();archive();render()}
function base(){return '<div class="row topbar">'+btn('report','練習紀錄／列印',!records.length)+ (s&&!s.done?btn('end','結束本局'):'')+'</div>'+(storageError?'<p class="error">瀏覽器未能寫入紀錄，請勿關閉頁面。</p>':'')}
function home(){return '<article class="intro"><h1>Solo 競賽練習</h1><p>在倒數中練習運用空間定義，為課堂連線對戰暖身。這裡不影響原本不限時的學習任務。</p><div class="time-grid">'+[['研究',T.prep+' 秒'],['偵探選題',T.ask+' 秒'],['主持回答',T.answer+' 秒'],['最後猜答',T.guess+' 秒']].map(([a,b])=>'<div><b>'+b+'</b><small>'+a+'</small></div>').join('')+'</div><p>每張秘密圖卡的回合上限 2 分鐘（含最後猜答與揭曉預留時間）。電腦答題即時、不模擬其他同學等待。</p><div class="role-picker" role="group" aria-labelledby="role-label"><span id="role-label">練習角色</span>'+[['host','主持人'],['detective','偵探']].map(([k,v])=>'<label><input type="radio" name="practice-role" data-role-choice="'+k+'" value="'+k+'" '+(selectedRole===k?'checked':'')+'>'+v+'</label>').join('')+'</div><div class="scope-label" id="scope-label">選擇直線組合，直接開始</div><div class="scope-options" role="group" aria-labelledby="scope-label">'+Object.entries(scopeName).map(([k,v])=>'<button type="button" class="scope-choice" data-a="scope-'+k+'">'+v+'</button>').join('')+'</div><p class="muted">主持人以 10 分起算，答錯、求救或回答超時扣分；偵探兩次猜答，推理聲明符合當時資訊得 10 分，否則 5 分（猜錯 0 分）。單人練習分數不等於連線正式積分。</p></article>'}
function logHTML(){return '<section class="clues"><h3>已知問答 '+s.log.length+' / 8</h3>'+s.log.map(l=>'<div class="clue"><p>'+mathText(s.qs[l.q].text)+'</p><b class="'+(l.answer?'yes':'no')+'">'+yes(l.answer)+'</b><small> '+outcome[l.outcome]+'</small></div>').join('')+'</section>'}
function sketchTools(){
 const toggle=(tool,label)=>'<button type="button" class="segment'+(sketchTool===tool?' is-on':'')+'" data-a="sketch-tool-'+tool+'" aria-pressed="'+(sketchTool===tool)+'">'+label+'</button>';
 return '<div class="scratch-toolbar"><span class="scratch-label">手繪草稿</span><div class="row sketch-tools">'+btn('red','紅筆',false,pen===0?'red-pen active-pen':'secondary')+btn('blue','藍筆',false,pen===1?'blue-pen active-pen':'secondary')+'<div class="switch-group" role="group" aria-label="畫圖工具">'+toggle('point','畫點')+toggle('line','連線')+'</div></div><small class="sketch-note">'+(sketchTool==='point'?'點選一個格點畫點':'點選兩個格點連線')+'・各圖獨立手繪</small></div>';
}
function sketchPanel(v,focused=false){
 const b=sketch[v],pending=b.pending,hasDrawing=!!pending||b.items.length>0;
 const heading=mathText(DRAFT_VIEWS[v]);
 return '<section class="sketch-panel" data-sheet="'+v+'"><div class="sketch-panel-heading"><h3>'+(focused?heading:'<button type="button" class="sheet-zoom" data-a="zoom-sheet-'+v+'" aria-label="放大'+DRAFT_VIEWS[v]+'" title="放大'+DRAFT_VIEWS[v]+'">'+heading+' <span aria-hidden="true">⤢</span></button>')+'</h3><div class="row">'+btn('sketchundo-'+v,'復原',!hasDrawing,'secondary sketch-undo')+btn('sketchclear-'+v,'清空',!hasDrawing,'secondary sketch-clear')+'</div></div>'+draftCanvas(v,b,pen)+'<small class="sketch-status" role="status">'+(pending?'已選第一點，再點一點':'已畫 '+b.items.length+' 筆')+'</small></section>';
}
const sketchPlanes=()=>'<div class="sketch-panels three-views" aria-label="三個坐標平面投影手繪草稿">'+['xy','yz','xz'].map(v=>sketchPanel(v)).join('')+'</div>';
function detectiveSketch(){
 return '<section class="inline-sketch detective-scratch" id="detective-scratch" aria-label="手繪草稿">'+sketchTools()+'<div class="detective-drafts">'+sketchPanel('space')+sketchPlanes()+'</div><a class="scratch-jump" href="#detective-cards">↑ 返回圖卡</a></section>';
}
function questionList(isFinal=false){
 const answered=new Map(s.log.map(l=>[l.q,l]));
 return questionMenu(s.qs.map((q,i)=>({id:i,code:code(i),text:mathText(q.text),selected:selectedQ===i,answered:answered.has(i),answer:answered.get(i)?.answer,disabled:isFinal})));
}
function latestHostFeedback(){
 const l=s.log.at(-1); if(!l)return '';
 return '<div class="latest-feedback"><span>上一題・'+outcome[l.outcome]+'</span><strong class="'+(l.answer?'yes':'no')+'">正確答案：'+yes(l.answer)+'</strong><p>'+mathText(s.qs[l.q].text)+'</p></div>';
}
function setFocus(mode){
 if(!focusMode&&mode)normalScroll=app.querySelector?.('.host-workspace, .detective-workspace')?.scrollTop||0;
 restoreScroll=mode?0:normalScroll;
 focusMode=mode;render();
}
const visibleCard=i=>!(filter==='keep'&&s.marks[i]!=='O'||filter==='exclude'&&s.marks[i]==='X');
function neighboringCard(step){
 for(let i=selected+step;i>=0&&i<s.cards.length;i+=step)if(visibleCard(i))return i;
 return null;
}
function focusedWorkspace(isHost,eqNote){
 const ws=isHost?'host-board host-workspace':'board-area detective-workspace';
 const sheet=focusMode?.startsWith('sheet:')?focusMode.slice(6):null;
 const heading=sheet?mathText(DRAFT_VIEWS[sheet]):isHost?'秘密資料':'圖卡 '+code(selected);
 const jump=(key,label)=>'<button type="button" class="segment'+(key===focusMode?' is-on':'')+'" data-a="'+(key==='secret'?'zoom-secret':key==='card'?'zoom-open':'zoom-sheet-'+key.slice(6))+'" aria-pressed="'+(key===focusMode)+'">'+label+'</button>';
 const available=['xy','yz','xz'];
 if(!isHost||rep!=='image')available.unshift('space');
 const tabs=(!isHost&&selected===null?'':jump(isHost?'secret':'card',isHost?'秘密資料':'選取圖卡'))+available.map(v=>jump('sheet:'+v,mathText(DRAFT_VIEWS[v]))).join('');
 let nav='',body='';
 if(sheet){
  nav=sketchTools();
  body='<div class="focus-drawing">'+sketchPanel(sheet,true)+'</div>';
 }else{
  nav='<div class="focus-controls">'+viewControls({view,rep,host:isHost});
  if(!isHost){
   nav+='<div class="row focus-card-nav">'+btn('zoom-prev','‹ 上一張',neighboringCard(-1)===null)+btn('zoom-next','下一張 ›',neighboringCard(1)===null)+'</div>';
   const markButton=(m,label)=>'<button type="button" class="mark '+(m==='X'?'mark-x':'mark-o')+(s.marks[selected]===m?' active':'')+'" data-mark="'+m+'" data-i="'+selected+'" aria-pressed="'+(s.marks[selected]===m)+'">'+label+'</button>';
   nav+='<div class="row focus-marks">'+markButton('X','× 排除')+markButton('O','○ 保留')+'</div>';
  }
  nav+='</div>';
  body='<div class="focus-figure'+(rep==='image'?' is-image':' is-data')+'">'+eqNote+card(s.cards[isHost?s.target:selected].card,view)+'</div>'+(rep==='image'?'<small class="muted focus-note">線條遮蓋不代表空間前後。</small>':'');
 }
 return '<article class="'+ws+' focused-workspace" data-focus="'+focusMode+'"><div class="focus-heading"><h2>'+heading+'</h2>'+btn('zoom-close',isHost?'返回工作區':'返回圖卡與草稿',false,'secondary focus-return')+'</div><div class="switch-group focus-tabs" role="group" aria-label="放大查看">'+tabs+'</div>'+nav+body+'</article>';
}
function game(){
 const q=s.pending===null?null:s.qs[s.pending],isHost=s.role==='host',isPrep=s.phase==='prep',isDone=s.phase==='done',isFinal=s.phase==='final';
 const title=(isHost?'主持人':'偵探')+' · '+(isPrep?'研究階段':isFinal?'最後猜答':'計時練習');
 const status=isDone?'':roundStatus({meta:scopeName[s.scope],title,nav:btn('end','結束本局'),clocks:clockHTML(isPrep?'研究時間':s.phase==='ask'?'選題時間':isFinal?'最後猜答':'回答時間','phase-clock')+(s.roundDeadline?clockHTML('回合剩餘','round-clock'):'')});
 let left='',right='';
 const toolbar=boardTools({button:btn,view,rep,filter,undoAvailable:s.undo.length,host:isHost});
 const eqNote=rep==='eq'?'<small class="eq-note">方程式皆為 '+mathText('(x,y,z)')+' = 所示右式，其中 <math><mi>t</mi><mo>,</mo><mi>s</mi><mo>∈</mo><mi>ℝ</mi></math>。</small>':'';
 if(isDone){
  left=resultFigure({code:code(s.target),figure:drawSoloCard(s.cards[s.target].card,view,true),extra:relationHTML(s.cards[s.target].card)});
  right='<article class="result-details"><h2>'+reason[s.done.reason]+'</h2><div class="stat">'+s.done.score+' 分</div><p>回合實際用時 '+fmtTime(s.done.playElapsed/1000)+' · '+s.events.filter(e=>e.kind.endsWith('_timeout')).length+' 次超時</p>'+btn('again','再練一次',false,'')+btn('reset','返回設定')+logHTML()+'</article>';
 }else if(isHost){
  left=focusMode?focusedWorkspace(true,eqNote):hostBoard({toolbar,eqNote,figure:card(s.cards[s.target].card,view),rep,space:rep==='image'?'':sketchPanel('space'),tools:sketchTools(),planes:sketchPlanes()});
  if(isPrep){
   right='<article class="host-controls prep-controls">'+status+'<div class="panel-heading"><h2>研究命題</h2><small>共 8 題，先熟悉你的秘密圖形</small></div>'+prepQuestions(s.qs.map((q,i)=>({code:code(i),text:mathText(q.text)})))+'<div class="host-action-bar">'+btn('ready','我已研究完成',false,'primary ready-btn')+'</div></article>';
  }else{
   right='<article class="host-controls answer-controls">'+status+'<div class="panel-heading"><h2>主持人工作區</h2><small>已回答 '+s.log.length+' / 8 題</small></div>'+hostMetrics({score:Math.max(0,10-s.penalties),helpUsed:s.helpUsed,correctionUsed:s.correctionUsed})+hostQuestion({text:mathText(q?.text),note:q?.note?noteText(q.note):'',by:'電腦提問',correct:s.phase==='correct',button:btn,helpUsed:s.helpUsed,feedback:latestHostFeedback()})+'</article>';
  }
 }else{
  left=focusMode?focusedWorkspace(false,eqNote):boardArea({toolbar,eqNote,scratch:detectiveSketch(),items:s.cards.map((c,i)=>({id:i,code:code(i),mark:s.marks[i],selected:i===selected,hidden:filter==='keep'&&s.marks[i]!=='O'||filter==='exclude'&&s.marks[i]==='X',wrong:s.guesses.some(g=>g.card===i),html:card(c.card,view)}))});
  const picked=selectedQ!==null&&!isFinal?s.qs[selectedQ]:null;
  right='<article class="detective-controls">'+status+'<div class="panel-heading"><h2>'+(isFinal?'最後猜答':'提問取得線索')+'</h2><span class="count-pill">已知 '+s.log.length+' / 8</span></div>'+questionList(isFinal)+askPanel({canAsk:!isFinal,selected:!!picked,text:picked?mathText(picked.text):'',note:picked?.note?noteText(picked.note):'',button:btn})+guessPanel({selectedCode:selected===null?'':code(selected),claim,remaining:2-s.guesses.length,wrong:s.guesses.some(g=>g.card===selected),wrongCodes:s.guesses.map(g=>code(g.card)),button:btn})+'</article>';
 }
 return '<div class="game-shell '+(isDone?'result-shell':isHost?'host-shell':'detective-shell')+'">'+(isDone?'<div class="game-top"><div class="game-title"><small>'+scopeName[s.scope]+'</small><h1>'+title+'</h1></div></div>':'')+'<div class="match-layout">'+left+right+'</div></div>';
}
function start(role,scope){selectedRole=role;s=createRound(BANK,scope,role);focusMode=null;normalScroll=0;restoreScroll=0;selected=null;selectedQ=null;claim='';if(role==='detective'&&rep==='points')rep='image';sketch=freshDraft();sketchTool='line';pen=0;filter='all';persist();render()}
let reportEpoch=0,reportReady=false,reportReturnY=0;
function closeReport(){
 reportEpoch++;reportReady=false;
 const el=document.getElementById('print-report');
 el.hidden=true;el.innerHTML='';
 document.body.classList.remove('report-open');
 window.scrollTo(0,reportReturnY);
 app.querySelector?.('[data-a="report"]')?.focus?.({preventScroll:true});
}
async function report(){
 const name=prompt('輸入學生姓名（僅本次列印）');if(!name?.trim())return;
 const epoch=++reportEpoch;reportReady=false;reportReturnY=window.scrollY||0;
 const el=document.getElementById('print-report');
 el.innerHTML='<div class="report-toolbar"><a class="report-home" href="../" data-home-link>← 首頁</a><button type="button" id="report-close" class="secondary">返回練習</button><span class="developer-credit">Designed &amp; Developed by J</span><span id="report-status" role="status" aria-live="polite">正在準備報告…</span><button type="button" id="report-print" disabled>列印／儲存 PDF</button></div><div class="report-content"><h1>空間解密 Spatial Cipher｜Solo 競賽練習報告</h1><p class="report-person">姓名：'+E(name.trim())+' · 共 '+records.length+' 次完成練習</p>'+records.map((r,i)=>{
  const durations=k=>r.events.filter(e=>e.kind===k).map(e=>e.elapsed/1000),avg=k=>{let a=durations(k);return a.length?(a.reduce((x,y)=>x+y,0)/a.length).toFixed(1)+' 秒':'—'};
  return '<section class="print-round"><h2>第 '+(i+1)+' 次 · '+scopeName[r.scope]+' · '+(r.role==='host'?'主持人':'偵探')+'</h2><p>'+reason[r.done.reason]+' · '+r.done.score+' 分 · 回合用時 '+fmtTime(r.done.playElapsed/1000)+' · 超時 '+r.events.filter(e=>e.kind.endsWith('_timeout')).length+' 次</p><p>平均選題 '+avg('ask')+' · 平均首次回答 '+avg('answer')+'</p><div class="print-visual"><div class="print-figure">'+drawSoloCard(r.secret,0,true)+'</div>'+relationHTML(r.secret)+'</div><ol>'+r.log.map(l=>'<li>'+printMathText(l.text)+'：'+yes(l.answer)+'（'+outcome[l.outcome]+'）</li>').join('')+'</ol>'+r.guesses.map(g=>'<p>猜答圖卡 '+code(g.card)+' · '+(g.claim==='reason'?'完整推理':'試試運氣')+' · 當時 '+g.count+' 張符合 · '+g.points+' 分</p>').join('')+'</section>';
 }).join('')+'</div>';
 el.hidden=false;document.body.classList.add('report-open');window.scrollTo(0,0);
 const close=el.querySelector('#report-close'),print=el.querySelector('#report-print'),status=el.querySelector('#report-status');
 close.onclick=closeReport;
 // Direct user gesture for Safari/iPad, not an automatic print after an await.
 print.onclick=()=>{if(reportReady&&epoch===reportEpoch&&!el.hidden)window.print()};
 try{
  // No raster math assets remain in the report; protect future image additions too.
  const images=[...el.querySelectorAll('img')];
  await Promise.all(images.map(img=>img.decode?img.decode():new Promise((resolve,reject)=>{
   if(img.complete){img.naturalWidth?resolve():reject(new Error('Image missing'));return}
   img.addEventListener('load',resolve,{once:true});img.addEventListener('error',reject,{once:true});
  })));
  if(document.fonts?.ready)await document.fonts.ready;
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  if(epoch!==reportEpoch||el.hidden)return;
  reportReady=true;print.disabled=false;status.textContent='報告已就緒，可列印或儲存 PDF。';
 }catch(err){
  if(epoch!==reportEpoch||el.hidden)return;
  status.textContent='有圖片無法載入，請返回後重新開啟報告。';
 }
}
function render(){
 archive();
 const oldWorkspace=app.querySelector?.('.host-workspace, .detective-workspace'), workspaceScroll=oldWorkspace?.scrollTop||0;
 const active=!!(s&&!s.done), oldMenu=app.querySelector?.('.question-menu'),oldScroll=oldMenu?.scrollTop||0;
 document.body?.classList.toggle('round-active',active);
 app.innerHTML=(active?'':base())+(storageError&&active?'<div class="storage-warning" role="alert">無法寫入練習紀錄；請勿關閉頁面。</div>':'')+(s?game():home());
 const workspace=app.querySelector?.('.host-workspace, .detective-workspace');
 if(workspace)workspace.scrollTop=restoreScroll??workspaceScroll;
 restoreScroll=null;
 const menu=app.querySelector?.('.question-menu');
 if(menu){
  menu.scrollTop=oldScroll;
  const chosen=menu.querySelector('.chosen');
  if(chosen){const m=menu.getBoundingClientRect(),c=chosen.getBoundingClientRect();if(c.bottom>m.bottom)menu.scrollTop+=c.bottom-m.bottom;if(c.top<m.top)menu.scrollTop-=m.top-c.top}
 }
 app.querySelectorAll('[data-role-choice]').forEach(b=>b.onchange=()=>{if(b.checked&&(b.value==='host'||b.value==='detective'))selectedRole=b.value});
 app.querySelectorAll('[data-a]').forEach(b=>b.onclick=()=>{const a=b.dataset.a;
  if(a.startsWith('scope-')){
   const scope=a.slice(6);
   if(!s&&Object.hasOwn(scopeName,scope))start(selectedRole,scope);
  }
  else if(a==='report')report();
  else if(a==='reset'||a==='end'){if(a==='end'&&!confirm('結束未完成的本局？不記入完成紀錄。'))return;s=null;persist();render()}
  else if(a==='again')start(s.role,s.scope);
  else if(a==='zoom-open'){if(selected!==null)setFocus('card')}
  else if(a==='zoom-secret'){if(s.role==='host')setFocus('secret')}
  else if(a.startsWith('zoom-card-')){const i=Number(a.slice(10));if(s.role==='detective'&&s.cards[i]&&visibleCard(i)){selected=i;setFocus('card')}}
  else if(a.startsWith('zoom-sheet-')){const v=a.slice(11);if(sketch[v]&&(v!=='space'||s.role!=='host'||rep!=='image'))setFocus('sheet:'+v)}
  else if(a==='zoom-prev'||a==='zoom-next'){const i=neighboringCard(a==='zoom-prev'?-1:1);if(i!==null){selected=i;render()}}
  else if(a==='zoom-close'){setFocus(null)}
  else if(a==='view-0'||a==='view-1'){if(rep==='image')view=Number(a.at(-1));render()}
  else if(a==='rep-image'||a==='rep-eq'||a==='rep-points'){if(a==='rep-points'&&s.role!=='host')return;rep=a.slice(4);render()}
  else if(a==='red'||a==='blue'){pen=+(a==='blue');Object.values(sketch).forEach(b=>b.pending=null);render()}
  else if(a.startsWith('sketch-tool-')){sketchTool=a.slice(12);Object.values(sketch).forEach(b=>b.pending=null);render()}
  else if(a.startsWith('sketchundo-')){const b=sketch[a.slice(11)];if(b.pending)b.pending=null;else b.items.pop();render()}
  else if(a.startsWith('sketchclear-')){const b=sketch[a.slice(12)];b.items=[];b.pending=null;render()}
  else if(['all','keep','exclude'].includes(a)){filter=a;render()}
  else if(a==='undo'){undo(s);persist();render()}
  else if(a==='luck'||a==='reason'){claim=a;render()}
  else if(a==='guess')send('guess',{card:selected,claim});
  else if(a==='confirmAsk')send('ask',selectedQ);
  else if(a==='yes'||a==='no')send('answer',a==='yes');
  else send(a);
 });
 app.querySelectorAll('[data-pt]').forEach(b=>b.onclick=e=>{
  if(!s||s.done)return;
  const key=b.dataset.pt,v=b.dataset.plane,p=key.split(',').map(Number);
  if(!sketch[v])return;
  draftClick(sketch[v],p,pen,sketchTool);
  render();
  if(e?.detail===0)app.querySelector?.('[data-plane="'+v+'"][data-pt="'+key+'"]')?.focus?.({preventScroll:true});
 });
 app.querySelectorAll('[data-q]').forEach(b=>b.onclick=()=>{selectedQ=+b.dataset.q;render()});
 app.querySelectorAll('[data-select]').forEach(b=>b.onclick=()=>{selected=+b.dataset.select;render()});
 app.querySelectorAll('[data-mark]').forEach(b=>b.onclick=()=>{mark(s,+b.dataset.i,b.dataset.mark);persist();render()});
 updateClocks();
}
document.addEventListener?.('keydown',e=>{if(e.key!=='Escape')return;if(document.body.classList.contains?.('report-open')){closeReport();return}if(focusMode&&s&&!s.done)setFocus(null)});
if(s){tick(s);persist()}render();
setInterval(()=>{if(!s||s.done)return;const before=s.phaseStarted,phase=s.phase;tick(s);if(before!==s.phaseStarted||phase!==s.phase){selectedQ=null;persist();render()}else updateClocks()},150);

document.addEventListener('click',e=>{
 const home=e.target.closest?.('a[data-home-link]');if(!home||!s||s.done)return;
 if(!window.confirm('返回首頁？本局倒數不會暫停，重新進入競賽練習可繼續尚未結束的回合。'))e.preventDefault();
});
