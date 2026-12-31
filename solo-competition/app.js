import {roundStatus,boardTools,viewControls,hostBoard,boardArea,askPanel,guessPanel,freshGuessDraft,pickGuess,hostMetrics,hostQuestion,resultFigure} from './competition-ui.js';
import {turnBanner,questionSections} from './two-pass-ui.js';
import {BANK} from './board-bank.js';
import {DEFAULT_TIMING as T,fmtTime} from './timing.js';
import {createRound,canGuess,guessMode,scoredUsed,tick,move,mark,undo,hostInputLocked} from './engine.js';
import {esc as E,mathText,printMathText,eq,twoPoints} from './math.js';
import {drawSoloCard} from './cards.js';
import {DRAFT_VIEWS,freshDraft,draftCanvas,draftClick} from './draft.js';
import {relationHTML} from './reveal.js';
const SKEY='spatial-cipher-timed-solo-v01',RKEY=SKEY+'-records';
const app=document.querySelector('#app'),scopeName={basic:'基本 × 基本',mixed:'基本 × 進階',advanced:'進階 × 進階'};
const code=i=>String(i+1).padStart(2,'0'),yes=v=>v?'是':'否';
const reason={solved:'成功解密',computer_solved:'電腦已解密',attempts_exhausted:'猜答機會用完',time_limit:'時間到'};
const outcome={correct:'首次答對',corrected:'修正答對',timeout:'超時公布',help:'求救公布',revealed:'系統公布',computer:'電腦回答',auto:'選題逾時・系統代選 −1 分'};
const read=(k,f)=>{try{return JSON.parse(localStorage.getItem(k)||'null')??f}catch{return f}};
let s=read(SKEY,null),records=read(RKEY,[]),selected=null,selectedQ=null,view=0,rep='image',filter='all',sketch=freshDraft(),sketchTool='line',pen=0,lastAction=0,storageError=false,focusMode=null,normalScroll=0,restoreScroll=null;
let upgradeNotice='', pendingStart=null, renderedHostLock=false, guessDraft=freshGuessDraft();
const portraitQuery=typeof matchMedia==='function'?matchMedia('(orientation: portrait)'):null;
if(s&&!s.done&&(s.version!==2||s.role==='detective'&&!s.fairGuess)){s=null;upgradeNotice='本次更新了競賽規則，舊版尚未完成的回合需重新開始；已完成紀錄仍保留。';persist()}
function persist(){try{localStorage.setItem(SKEY,JSON.stringify(s));localStorage.setItem(RKEY,JSON.stringify(records))}catch{storageError=true}}
function archive(){if(s?.done&&!records.some(r=>r.started===s.started)){records.push({version:s.version,started:s.started,role:s.role,scope:s.scope,done:s.done,log:s.log.map(l=>({...l,text:s.qs[l.q].text})),events:s.events,guesses:s.guesses,penalties:s.penalties,boardId:s.boardId,target:s.target,secret:s.cards[s.target].card});persist()}}
const btn=(a,label,disabled=false,cls='secondary')=>'<button data-a="'+a+'" class="'+cls+'" '+(disabled?'disabled':'')+'>'+label+'</button>';
const card=(c,v=0,annotation=false)=>!annotation&&rep==='eq'?eq(c):!annotation&&rep==='points'?twoPoints(c):drawSoloCard(c,v,annotation);
const noteText=t=>mathText(String(t??'').replace('與本活動的「兩直線互相垂直」不同','與「兩直線互相垂直」不同').replace('本活動：兩直線垂直指','兩直線垂直指'));
function clockHTML(label,id){return '<div class="clock-box"><small>'+label+'</small><b id="'+id+'">—</b></div>'}
function updateClocks(){if(!s||s.done)return;let now=Date.now();for(let [id,v] of [['phase-clock',s.deadline],['round-clock',s.roundDeadline]]){let el=document.getElementById(id);if(el&&v){el.textContent=fmtTime((v-now)/1000);el.classList.toggle('urgent',v-now<=5000)}}}
function reconcileSelectedQ(){
 if(selectedQ!==null&&(s.role!=='detective'||s.phase!=='ask'||s.log.some(l=>l.q===selectedQ)))selectedQ=null;
}
function send(a,v){
 const now=Date.now();
 if(hostInputLocked(s,now)||now-lastAction<400)return;
 if(move(s,a,v,now)){lastAction=now;if(a==='guess')guessDraft=freshGuessDraft()}
 reconcileSelectedQ();persist();archive();render();
}
function chooseAnswer(i){
 if(guessDraft.open&&canGuess(s)&&visibleCard(i)&&!s.guesses.some(g=>g.card===i))guessDraft=pickGuess(guessDraft,i);
}
function base(){return '<div class="row topbar">'+btn('report','練習紀錄／列印',!records.length)+ (s&&!s.done?btn('end','結束本局'):'')+'</div>'+(storageError?'<p class="error">瀏覽器未能寫入紀錄，請勿關閉頁面。</p>':'')}
function home(){return '<article class="intro"><h1>Solo 競賽練習</h1><p>選擇直線組合，依序練習<strong>主持人 → 偵探</strong>。完成兩種角色才算完成這組競賽練習。</p>'+(upgradeNotice?'<p role="status" class="muted">'+upgradeNotice+'</p>':'')+'<div class="time-grid">'+[['兩輪提問','8 題'],['偵探選題',T.ask+' 秒'],['主持回答',T.answer+' 秒'],['最後推理',T.final+' 秒']].map(([a,b])=>'<div><b>'+b+'</b><small>'+a+'</small></div>').join('')+'</div><p>選題後電腦立即回答；主持人由電腦立即提問。不安排研究時間；兩輪問完後，未答對就進入最後推理。</p><div class="scope-label" id="scope-label">選擇直線組合，直接開始</div><div class="scope-options" role="group" aria-labelledby="scope-label">'+Object.entries(scopeName).map(([k,v])=>'<button type="button" class="scope-choice" data-a="scope-'+k+'">'+v+'</button>').join('')+'</div><p class="muted">主持人每題限時作答；偵探有兩次計分機會，每個線索階段限一次；不計分的練習作答於揭曉時檢核。選題逾時扣 1 分並由系統代選。練習沿用主持人 10 分起算、偵探 10／5 分，不等於正式連線積分。</p></article>'}
const resultReason=r=>r.guesses?.some(g=>g.correct&&g.practiceOnly)?'練習解密成功（不計分）':reason[r.done.reason];
function scoreBreakdown(r){
 if(r.version!==2||!Number.isFinite(r.penalties))return '';
 const p=r.penalties;
 return r.role==='host'?'主持人起始 10 分 − 答錯、逾時及求救等扣分 '+p+' 分，共 '+r.done.score+' 分。':
  '猜答 '+(r.guesses.find(g=>g.correct)?.points??0)+' 分 − 選題逾時 '+p+' 分，共 '+r.done.score+' 分。';
}
function orientationHTML(){
 const portrait=!!portraitQuery?.matches;
 return '<article class="intro orientation-gate"><h1>準備開始競賽練習</h1><p><strong>'+scopeName[pendingStart.scope]+' · '+(pendingStart.role==='host'?'主持人':'偵探')+'</strong></p><p role="status">'+(portrait?'請先將平板轉成橫向，或使用電腦。':'現在可以開始練習。')+'</p><p>倒數尚未開始。'+(portrait?'轉成橫向後再按開始，避免看不到圖形、題目或作答按鈕。':'按下開始後，將直接進入限時回合。')+'</p>'+btn('orientation-start','開始練習',portrait,'primary')+btn('orientation-cancel','返回')+'</article>';
}
function requestStart(role,scope){
 if(portraitQuery?.matches){pendingStart={role,scope};render();return;}
 start(role,scope);
}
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
// Convert the local zero-based question IDs to the multiplayer component's
// one-based IDs; neither the truth table nor card ordering is changed.
function passState(){
 const isHost=s.role==='host';
 return {total:5,questionTurn:s.log.length+1,phase:s.phase==='ask'?'question':s.phase==='final'?'guess':s.phase,alias:1,turn:isHost?2:1,host:isHost?1:2,pending:s.pending===null?null:s.pending+1,pendingBy:2,questions:s.qs,log:s.log.map(l=>({...l,q:l.q+1,by:1,auto:l.outcome==='auto',askPenalty:l.outcome==='auto'?1:0})),timing:{guess:T.final},askTimeoutPenalty:1,windowSubmitters:[]};
}
function questionList(isFinal=false){return questionSections(passState(),selectedQ===null?null:selectedQ+1,!isFinal,()=> '你')}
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
   nav+='<div class="row focus-marks">'+markButton('X','× 排除')+markButton('O','○ 保留')+(guessDraft.open&&canGuess(s)?btn('guess-pick-view','選這張作答',s.guesses.some(g=>g.card===selected)||!visibleCard(selected),'primary'):'')+'</div>';
  }
  nav+='</div>';
  body='<div class="focus-figure'+(rep==='image'?' is-image':' is-data')+'">'+eqNote+card(s.cards[isHost?s.target:selected].card,view)+'</div>'+(rep==='image'?'<small class="muted focus-note">線條遮蓋不代表空間前後。</small>':'');
 }
 return '<article class="'+ws+' focused-workspace" data-focus="'+focusMode+'"><div class="focus-heading"><h2>'+heading+'</h2>'+btn('zoom-close',isHost?'返回工作區':'返回圖卡與草稿',false,'secondary focus-return')+'</div><div class="switch-group focus-tabs" role="group" aria-label="放大查看">'+tabs+'</div>'+nav+body+'</article>';
}
function game(){
 const q=s.pending===null?null:s.qs[s.pending],isHost=s.role==='host',isDone=s.phase==='done',isFinal=s.phase==='final';
 const lockedHost=hostInputLocked(s),newHostDone=isDone&&isHost&&s.version===2;
 const title=(isHost?'主持人':'偵探')+' · '+(isFinal?'最後推理':'計時練習');
 const status=isDone?'':roundStatus({meta:scopeName[s.scope]+' · '+(isHost?'1 / 2 主持人':'2 / 2 偵探'),title,nav:btn('end','結束本局'),clocks:clockHTML(s.phase==='ask'?'選題時間':isFinal?'最後推理':'回答時間','phase-clock')+(s.roundDeadline?clockHTML('回合剩餘','round-clock'):'')});
 let left='',right='';
 const toolbar=boardTools({button:btn,view,rep,filter,undoAvailable:s.undo.length,host:isHost});
 const eqNote=rep==='eq'?'<small class="eq-note">方程式皆為 '+mathText('(x,y,z)')+' = 所示右式，其中 <math><mi>t</mi><mo>,</mo><mi>s</mi><mo>∈</mo><mi>ℝ</mi></math>。</small>':'';
 if(isDone){
  left=resultFigure({code:code(s.target),figure:drawSoloCard(s.cards[s.target].card,view,true),extra:relationHTML(s.cards[s.target].card)});
  right='<article class="result-details"><p class="session-step">'+(s.version===2?(isHost?'1 / 2 · 主持人練習完成':'2 / 2 · 偵探練習完成'):'先前完成的練習')+'</p><h2>'+resultReason(s)+'</h2><div class="stat">'+s.done.score+' 分</div>'+(scoreBreakdown(s)?'<p class="score-breakdown">'+E(scoreBreakdown(s))+'</p>':'')+'<p>回合實際用時 '+fmtTime(s.done.playElapsed/1000)+' · '+s.events.filter(e=>e.kind.endsWith('_timeout')).length+' 次超時</p>'+(newHostDone?btn('next-role','開始偵探練習 →',false,'primary'):btn('again','再練一組',false,'primary'))+btn('reset',newHostDone?'返回設定（尚未完成偵探）':'返回設定')+(!isHost&&s.guesses.length?'<div class="result-rows">'+s.guesses.map(g=>'<p>圖卡 '+code(g.card)+' · '+(g.correct?'正確':'錯誤')+(g.practiceOnly?' · 練習作答（不計分）':'')+' · '+g.points+' 分</p>').join('')+'</div>':'')+logHTML()+'</article>';
 }else if(isHost){
  left=focusMode?focusedWorkspace(true,eqNote):hostBoard({toolbar,eqNote,figure:card(s.cards[s.target].card,view),rep,space:rep==='image'?'':sketchPanel('space'),tools:sketchTools(),planes:sketchPlanes()});
  right='<article class="host-controls answer-controls">'+status+(lockedHost?turnBanner(passState(),()=> '電腦').replace('輪到你回答！','上一題逾時・請看下一題'):turnBanner(passState(),()=> '電腦'))+'<div class="panel-heading"><h2>主持人工作區</h2><small>已回答 '+s.log.length+' / 8 題</small></div>'+hostMetrics({score:Math.max(0,10-s.penalties),helpUsed:s.helpUsed,correctionUsed:s.correctionUsed})+hostQuestion({text:mathText(q?.text),note:q?.note?noteText(q.note):'',by:'電腦提問',correct:s.phase==='correct',button:(a,label,disabled=false,cls)=>btn(a,label,disabled||lockedHost,cls),helpUsed:s.helpUsed,feedback:latestHostFeedback()})+'</article>';

 }else{
  if(!canGuess(s))guessDraft=freshGuessDraft();
  left=focusMode?focusedWorkspace(false,eqNote):boardArea({toolbar,eqNote,picking:guessDraft.open,scratch:detectiveSketch(),items:s.cards.map((c,i)=>({id:i,code:code(i),mark:s.marks[i],selected:guessDraft.open?i===guessDraft.choice:i===selected,hidden:filter==='keep'&&s.marks[i]!=='O'||filter==='exclude'&&s.marks[i]==='X',wrong:s.guesses.some(g=>g.card===i&&g.correct===false),submitted:s.guesses.some(g=>g.card===i&&g.practiceOnly&&g.correct===null),html:card(c.card,view)}))});
  const picked=selectedQ!==null&&!isFinal?s.qs[selectedQ]:null;
  const solved=s.guesses.some(g=>g.correct&&!g.practiceOnly),mode=guessMode(s),guessAllowed=canGuess(s),practice=mode==='practice',lastGuess=s.guesses.at(-1),waiting=solved?'你已成功解密！請繼續完成兩輪提問。':mode==='wait'?'本線索階段已計分作答，請等待新線索。':s.guesses.length>=s.cards.length?'全部圖卡已作答，等待揭曉。':'請繼續整理線索。';
  right='<article class="detective-controls">'+status+turnBanner(passState(),()=> '你')+questionList(isFinal)+askPanel({canAsk:!isFinal,selected:!!picked,text:picked?mathText(picked.text):'',note:picked?.note?noteText(picked.note):'',button:btn})+guessPanel({open:guessDraft.open,selectedCode:guessDraft.choice===null?'':code(guessDraft.choice),claim:guessDraft.claim,remaining:solved?0:Math.max(0,2-scoredUsed(s)),wrong:s.guesses.some(g=>g.card===guessDraft.choice),canGuess:guessAllowed,waiting,practice,submitLabel:practice?'送出練習答案':'送出答案',feedback:practice?(lastGuess?.practiceOnly?'已送出・揭曉時檢核':'揭曉時公布正誤'):s.guesses.length>0&&!solved?'上次答錯，可再次作答':'',button:btn})+'</article>';

 }
 return '<div class="game-shell '+(isDone?'result-shell':isHost?'host-shell':'detective-shell')+'">'+(isDone?'<div class="game-top"><div class="game-title"><small>'+scopeName[s.scope]+'</small><h1>'+title+'</h1></div></div>':'')+'<div class="match-layout">'+left+right+'</div></div>';
}
function start(role,scope){pendingStart=null;upgradeNotice='';lastAction=0;s=createRound(BANK,scope,role);view=0;rep='image';focusMode=null;normalScroll=0;restoreScroll=0;selected=null;selectedQ=null;guessDraft=freshGuessDraft();if(role==='detective'&&rep==='points')rep='image';sketch=freshDraft();sketchTool='line';pen=0;filter='all';persist();render()}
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
  return '<section class="print-round"><h2>第 '+(i+1)+' 次 · '+scopeName[r.scope]+' · '+(r.role==='host'?'主持人':'偵探')+'</h2><p>'+resultReason(r)+' · '+r.done.score+' 分 · 回合用時 '+fmtTime(r.done.playElapsed/1000)+' · 超時 '+r.events.filter(e=>e.kind.endsWith('_timeout')).length+' 次</p>'+(scoreBreakdown(r)?'<p>'+E(scoreBreakdown(r))+'</p>':'')+'<p>平均選題 '+avg('ask')+' · 平均首次回答 '+avg('answer')+'</p><div class="print-visual"><div class="print-figure">'+drawSoloCard(r.secret,0,true)+'</div>'+relationHTML(r.secret)+'</div><ol>'+r.log.map(l=>'<li>'+printMathText(l.text)+'：'+yes(l.answer)+'（'+outcome[l.outcome]+'）</li>').join('')+'</ol>'+r.guesses.map(g=>'<p>猜答圖卡 '+code(g.card)+' · '+(g.claim==='reason'?'完整推理':'試試運氣')+' · '+(g.correct?'正確':'錯誤')+(g.practiceOnly?' · 練習作答（不計分）':'')+' · 當時 '+g.count+' 張符合 · '+g.points+' 分</p>').join('')+'</section>';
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
 archive();renderedHostLock=hostInputLocked(s);
 const oldWorkspace=app.querySelector?.('.host-workspace, .detective-workspace'), workspaceScroll=oldWorkspace?.scrollTop||0;
 const active=!!(s&&!s.done), oldMenu=app.querySelector?.('.pending-questions'),oldScroll=oldMenu?.scrollTop||0, oldKnown=app.querySelector?.('.known-questions'),oldCount=oldKnown?.children.length||0,oldKnownScroll=oldKnown?.scrollTop||0;
 document.body?.classList.toggle('round-active',active);
 app.innerHTML=(active?'':base())+(storageError&&active?'<div class="storage-warning" role="alert">無法寫入練習紀錄；請勿關閉頁面。</div>':'')+(pendingStart?orientationHTML():s?game():home());
 const workspace=app.querySelector?.('.host-workspace, .detective-workspace');
 if(workspace)workspace.scrollTop=restoreScroll??workspaceScroll;
 restoreScroll=null;
 const menu=app.querySelector?.('.pending-questions');
 if(menu){
  menu.scrollTop=oldScroll;
  const chosen=menu.querySelector('.chosen');
  if(chosen){const m=menu.getBoundingClientRect(),c=chosen.getBoundingClientRect();if(c.bottom>m.bottom)menu.scrollTop+=c.bottom-m.bottom;if(c.top<m.top)menu.scrollTop-=m.top-c.top}
 }
 const known=app.querySelector?.('.known-questions');if(known&&known.children.length===oldCount)known.scrollTop=oldKnownScroll;
 app.querySelectorAll('[data-a]').forEach(b=>b.onclick=()=>{if(b.disabled)return;const a=b.dataset.a;
  if(a.startsWith('scope-')){
   const scope=a.slice(6);
   if(!s&&Object.hasOwn(scopeName,scope))requestStart('host',scope);
  }
  else if(a==='orientation-start'){if(pendingStart&&!portraitQuery?.matches)start(pendingStart.role,pendingStart.scope)}
  else if(a==='orientation-cancel'){pendingStart=null;render()}
  else if(a==='report')report();
  else if(a==='reset'||a==='end'){if(a==='end'&&!confirm('結束未完成的本局？不記入完成紀錄。'))return;s=null;persist();render()}
  else if(a==='next-role'&&s.done&&s.role==='host'&&s.version===2)requestStart('detective',s.scope);
  else if(a==='again'&&s.done&&(s.role==='detective'||s.version!==2))requestStart('host',s.scope);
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
  else if(a==='guess-open'){
   if(s.role!=='detective'||!canGuess(s)||Date.now()-lastAction<400)return;
   guessDraft={...freshGuessDraft(),open:true};focusMode=null;restoreScroll=0;render();
   app.querySelector?.('#detective-cards')?.scrollIntoView?.({block:'nearest'});
  }
  else if(a==='guess-cancel'){guessDraft=freshGuessDraft();render()}
  else if(a==='guess-pick-view'){chooseAnswer(selected);setFocus(null)}
  else if(a==='luck'||a==='reason'){if(guessDraft.open&&guessDraft.choice!==null&&canGuess(s)){guessDraft.claim=a;render()}}
  else if(a==='guess'){if(guessDraft.open&&guessDraft.choice!==null&&guessDraft.claim&&canGuess(s)&&!s.guesses.some(g=>g.card===guessDraft.choice))send('guess',{card:guessDraft.choice,claim:guessDraft.claim})}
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
 app.querySelectorAll('[data-q]').forEach(b=>b.onclick=()=>{selectedQ=+b.dataset.q-1;render()});
 app.querySelectorAll('[data-select]').forEach(b=>b.onclick=()=>{if(b.disabled)return;selected=+b.dataset.select;chooseAnswer(selected);render();if(guessDraft.open)app.querySelector?.('.guess-panel')?.scrollIntoView?.({block:'nearest'})});
 app.querySelectorAll('[data-mark]').forEach(b=>b.onclick=()=>{mark(s,+b.dataset.i,b.dataset.mark);persist();render()});
 updateClocks();
}
document.addEventListener?.('keydown',e=>{if(e.key!=='Escape')return;if(document.body.classList.contains?.('report-open')){closeReport();return}if(focusMode&&s&&!s.done)setFocus(null);else if(guessDraft.open){guessDraft=freshGuessDraft();render()}});
portraitQuery?.addEventListener?.('change',()=>{if(pendingStart)render()});
if(s){tick(s);persist()}render();
setInterval(()=>{if(!s||s.done)return;const before=s.phaseStarted,phase=s.phase;tick(s);if(before!==s.phaseStarted||phase!==s.phase||renderedHostLock!==hostInputLocked(s)){reconcileSelectedQ();persist();render()}else updateClocks()},150);

document.addEventListener('click',e=>{
 const home=e.target.closest?.('a[data-home-link]');if(!home||!s||s.done)return;
 if(!window.confirm('返回首頁？本局倒數不會暫停，重新進入競賽練習可繼續尚未結束的回合。'))e.preventDefault();
});
