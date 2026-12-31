import {markSnapshot} from './pilot.js';
import {roundStatus,boardTools,viewControls,hostBoard,boardArea,prepQuestions,questionMenu,askPanel,guessPanel,freshGuessDraft,pickGuess,hostMetrics,hostQuestion,resultFigure} from './competition-ui.js';
import {drawSoloCard} from './cards.js';
import {esc,mathText,eq,twoPoints} from './math.js';
import {DRAFT_VIEWS,freshDraft,draftCanvas,draftClick} from './draft.js';
import {relationHTML} from './reveal.js';
import {turnBanner,questionSections} from './two-pass-ui.js';
export {esc,mathText} from './math.js';
const labels={prep:'主持人準備',question:'輪流提問',answer:'等待主持人回答',correct:'主持人重新檢查',guess:'同步猜答',round_end:'回合揭曉',match_end:'本場完成',aborted:'已中止'};
export const phaseName=p=>labels[p]||p;
const scopeName={basic:'基本 × 基本',mixed:'基本 × 進階',advanced:'進階 × 進階'};
const outcome={correct:'首次答對',corrected:'修正答對',auto_reveal:'系統公布',help:'求救',timeout:'超時公布',supplement:'系統補充線索'};
const reasonName={solved:'有人猜中',attempts_exhausted:'猜答機會用完',all_clues_no_guess:'所有線索已公布，無人送出猜答',time_limit:'回合時間到',final_time:'最後推理時間到',final_complete:'兩輪提問及猜答已完成'};
const fmt=n=>Number(n||0).toLocaleString('zh-TW',{maximumFractionDigits:2});
const y=v=>v?'是':'否';
const code=i=>String(i).padStart(2,'0');
const picture=(card,view=0,annotate=false)=>drawSoloCard(card,view,annotate);
let key='',local={},lastStep=-1,lastKnown=-1,focusMode=null,normalScroll=0,restoreScroll=null;
const storagePrefix=(r,g)=>'sc-m03-local-'+r.id+'-'+(g.matchNo??r.match_no??0)+'-'+g.group+'-';
const storageKey=(r,g)=>storagePrefix(r,g)+(g.phase==='prep'?'prep':g.round);
function initLocal(room,g){
 const k=storageKey(room,g);if(key===k)return;
 key=k;lastStep=-1;lastKnown=-1;focusMode=null;normalScroll=0;restoreScroll=0;
 try{local=JSON.parse(localStorage.getItem(k)||'{}')||{}}catch{local={}}
 local.marks=local.marks||{};local.undo=local.undo||[];local.view=local.view||0;local.rep=local.rep||'image';local.filter=local.filter||'all';
 if(!local.drafts&&g.alias===g.host){try{local.drafts=JSON.parse(localStorage.getItem(storagePrefix(room,g)+'prep')||'{}').drafts}catch{}}
 local.drafts=local.drafts||freshDraft();local.pen=local.pen||0;local.tool=local.tool||'line';
 local.selected=null;local.guessDraft=freshGuessDraft();local.guessAtUsed=null;local.selectedQ=null;
 if(g.phase!=='prep'&&g.alias!==g.host&&local.rep==='points')local.rep='image';
}
function save(){try{localStorage.setItem(key,JSON.stringify(local))}catch{}}
function selected(g){return g.cards&&Number.isInteger(local.selected)&&local.selected>=1&&local.selected<=g.cards.length?local.selected:null}
function mark(i,v){local.undo.push({...local.marks});if(local.undo.length>64)local.undo.shift();if(local.marks[i]===v)delete local.marks[i];else local.marks[i]=v;save()}
function visibleCard(i){return !(local.filter==='keep'&&local.marks[i]!=='O'||local.filter==='exclude'&&local.marks[i]==='X')}
function neighboringCard(g,step){for(let i=local.selected+step;i>=1&&i<=g.cards.length;i+=step)if(visibleCard(i))return i;return null}
function setFocus(app,mode){if(!focusMode&&mode)normalScroll=app.querySelector?.('.host-workspace, .detective-workspace')?.scrollTop||0;restoreScroll=mode?0:normalScroll;focusMode=mode}
const uiBtn=(a,label,disabled=false,cls='secondary')=>'<button data-a="'+a+'" class="'+cls+'" '+(disabled?'disabled':'')+'>'+label+'</button>';
const clock=(label,attr)=>'<div class="clock-box"><small>'+label+'</small><b data-'+attr+'-clock>—</b></div>';
const action=(action,label,cls='',extra='')=>'<button class="game-action '+cls+'" data-act="'+action+'" '+extra+'>'+label+'</button>';
const small=(attr,value,label,active=false)=>'<button class="mini '+(active?'active':'secondary')+'" data-'+attr+'="'+value+'">'+label+'</button>';
function scoreTable(scores,name){return '<table class="score-table"><thead><tr><th>玩家</th><th>主持</th><th>偵探<br><small>扣分後</small></th><th>選題逾時<br><small>扣分</small></th><th>總分<br><small>百分制</small></th></tr></thead><tbody>'+scores.map(s=>'<tr><td>'+esc(name(s.alias))+'</td><td>'+fmt(s.host)+'</td><td>'+fmt(s.detective)+'</td><td>'+((s.askPenalty??0)>0?'−'+fmt(s.askPenalty):'0')+'</td><td><b>'+fmt(s.normalized)+'</b></td></tr>').join('')+'</tbody></table><small class="muted">主持 40%、偵探 60% · 選題逾時扣偵探原始分，已計入偵探欄與總分。</small>'}
function sketchTools(){
 const toggle=(tool,label)=>'<button type="button" class="segment'+(local.tool===tool?' is-on':'')+'" data-a="sketch-tool-'+tool+'" aria-pressed="'+(local.tool===tool)+'">'+label+'</button>';
 return '<div class="scratch-toolbar"><span class="scratch-label">手繪草稿</span><div class="row sketch-tools">'+uiBtn('red','紅筆',false,local.pen===0?'red-pen active-pen':'secondary')+uiBtn('blue','藍筆',false,local.pen===1?'blue-pen active-pen':'secondary')+'<div class="switch-group" role="group" aria-label="畫圖工具">'+toggle('point','畫點')+toggle('line','連線')+'</div></div><small class="sketch-note">'+(local.tool==='point'?'點選一個格點畫點':'點選兩個格點連線')+'・各圖獨立手繪</small></div>';
}
function sketchPanel(v,focused=false){
 const b=local.drafts[v],pending=b.pending,hasDrawing=!!pending||b.items.length>0;
 const heading=mathText(DRAFT_VIEWS[v]);
 return '<section class="sketch-panel" data-sheet="'+v+'"><div class="sketch-panel-heading"><h3>'+(focused?heading:'<button type="button" class="sheet-zoom" data-a="zoom-sheet-'+v+'" aria-label="放大'+DRAFT_VIEWS[v]+'">'+heading+' <span aria-hidden="true">⤢</span></button>')+'</h3><div class="row">'+uiBtn('sketchundo-'+v,'復原',!hasDrawing,'secondary sketch-undo')+uiBtn('sketchclear-'+v,'清空',!hasDrawing,'secondary sketch-clear')+'</div></div>'+draftCanvas(v,b,local.pen)+'<small class="sketch-status" role="status">'+(pending?'已選第一點，再點一點':'已畫 '+b.items.length+' 筆')+'</small></section>';
}
const planes=()=>'<div class="sketch-panels three-views" aria-label="三個坐標平面投影手繪草稿">'+['xy','yz','xz'].map(v=>sketchPanel(v)).join('')+'</div>';
const detectiveScratch=()=>'<section class="inline-sketch detective-scratch" id="detective-scratch" aria-label="手繪草稿">'+sketchTools()+'<div class="detective-drafts">'+sketchPanel('space')+planes()+'</div><a class="scratch-jump" href="#detective-cards">↑ 返回圖卡</a></section>';
function focusedWorkspace(g,isHost,eqNote,cardHTML,canGuess=false){
 const ws=isHost?'host-board host-workspace':'board-area detective-workspace',sheet=focusMode?.startsWith('sheet:')?focusMode.slice(6):null;
 const title=sheet?mathText(DRAFT_VIEWS[sheet]):isHost?'秘密資料':'圖卡 '+code(local.selected);
 const tab=(k,label)=>'<button type="button" class="segment'+(k===focusMode?' is-on':'')+'" data-a="'+(k==='secret'?'zoom-secret':k==='card'?'zoom-open':'zoom-sheet-'+k.slice(6))+'" aria-pressed="'+(k===focusMode)+'">'+label+'</button>';
 const allowed=['xy','yz','xz'];if(!isHost||local.rep!=='image')allowed.unshift('space');
 const tabs=(!isHost&&!selected(g)?'':tab(isHost?'secret':'card',isHost?'秘密資料':'選取圖卡'))+allowed.map(v=>tab('sheet:'+v,mathText(DRAFT_VIEWS[v]))).join('');
 let controls,body;
 if(sheet){controls=sketchTools();body='<div class="focus-drawing">'+sketchPanel(sheet,true)+'</div>'}
 else{
  controls='<div class="focus-controls">'+viewControls({view:local.view,rep:local.rep,host:isHost});
  if(!isHost){
   controls+='<div class="row focus-card-nav">'+uiBtn('zoom-prev','‹ 上一張',neighboringCard(g,-1)===null)+uiBtn('zoom-next','下一張 ›',neighboringCard(g,1)===null)+'</div>';
   controls+='<div class="row focus-marks">'+['X','O'].map(v=>'<button type="button" class="mark '+(v==='X'?'mark-x':'mark-o')+(local.marks[local.selected]===v?' active':'')+'" data-mark="'+v+'" data-i="'+local.selected+'" aria-pressed="'+(local.marks[local.selected]===v)+'">'+(v==='X'?'× 排除':'○ 保留')+'</button>').join('')+(local.guessDraft.open&&canGuess?uiBtn('guess-pick-view','選這張作答',(g.guesses||[]).some(x=>x.choice===local.selected)||!visibleCard(local.selected),'primary'):'')+'</div>';
  }
  controls+='</div>';
  body='<div class="focus-figure'+(local.rep==='image'?' is-image':' is-data')+'">'+eqNote+cardHTML(isHost?g.secret:g.cards[local.selected-1])+'</div>'+(local.rep==='image'?'<small class="muted focus-note">線條遮蓋不代表空間前後。</small>':'');
 }
 return '<article class="'+ws+' focused-workspace" data-focus="'+focusMode+'"><div class="focus-heading"><h2>'+title+'</h2>'+uiBtn('zoom-close',isHost?'返回工作區':'返回圖卡與草稿',false,'secondary focus-return')+'</div><div class="switch-group focus-tabs" role="group" aria-label="放大查看">'+tabs+'</div>'+controls+body+'</article>';
}
export function renderGame(app,g,room,{send,render,errorHTML,connection,track=()=>{}}){
 initLocal(room,g);
 if(lastStep!==g.step){lastStep=g.step;local.selectedQ=null;}
 const roster=room.roster||[],name=a=>roster.find(x=>x.alias_id===a)?.name||'—';
 const v05=g.rulesVersion===5;
 const host=g.host===g.alias,paused=room.status==='paused',ended=room.status==='ended'||g.phase==='aborted',live=!paused&&!ended;
 const isPrep=g.phase==='prep',isResult=g.phase==='round_end',isMatch=g.phase==='match_end';
 const active=!ended&&!isMatch&&!isResult;
 const canGuess=live&&!host&&active&&!isPrep&&(v05?g.canGuess===true:(g.phase==='question'||g.phase==='guess')&&g.used<2&&!(g.phase==='guess'&&g.windowSubmitted));
 if(local.guessDraft.open&&(local.guessAtUsed!==g.used||g.solved||!active||host||isPrep||!canGuess&&!paused))local.guessDraft=freshGuessDraft();
 const hasGuessed=k=>(g.guesses||[]).some(x=>x.choice===k);
 const chooseAnswer=k=>{if(canGuess&&local.guessDraft.open&&g.cards?.[k-1]&&visibleCard(k)&&!hasGuessed(k))local.guessDraft=pickGuess(local.guessDraft,k)};
 const oldMenu=app.querySelector?.(v05?'.pending-questions':'.question-menu'),oldScroll=oldMenu?.scrollTop||0,knownScroll=lastKnown===g.log.length?(app.querySelector?.('.known-questions')?.scrollTop||0):0,oldWorkspace=app.querySelector?.('.host-workspace, .detective-workspace'),workspaceScroll=oldWorkspace?.scrollTop||0;
 const me=esc(name(g.alias)),meta='第 '+(g.matchNo??room.match_no??1)+' 場 · 第 '+g.group+' 組 · '+esc(scopeName[g.scope])+' · '+me;
 const team='<details class="team-info"><summary>組員</summary><div class="team-list">'+g.players.map(a=>'<span class="player-pill '+(a===g.alias?'self':'')+'">'+esc(name(a))+(a===g.host?' · 主持':a===g.turn&&g.phase==='question'?' · 提問':'')+(isPrep&&g.prepared.includes(a)?' ✓':'')+(isResult&&g.nextReady.includes(a)?' ✓':'')+'</span>').join('')+'</div></details>';
 const currentRole=isPrep||host?'主持人':'偵探';
 const title=isPrep?'主持人 · 研究階段':isResult?'回合揭曉':currentRole+' · '+(g.finalWindow&&g.phase==='guess'?(v05?'最後推理':'最後猜答'):phaseName(g.phase));
 const notices=(paused?'教師已暫停比賽。':'')+errorHTML();
 const status=roundStatus({meta,title,nav:'<small class="connection-status">'+esc(connection)+'</small>'+team,clocks:(g.deadline?clock(isPrep?'研究時間':g.phase==='question'?'選題時間':g.phase==='answer'||g.phase==='correct'?'回答時間':g.phase==='guess'?(v05?'最後推理':'猜答時間'):'換人時間','phase'):'')+(g.roundDeadline&&!isResult?clock(v05?'最長剩餘':'回合剩餘','round'):'') ,notice:notices});
 const act=(a,label,disabled=false,cls='secondary')=>uiBtn(a,label,disabled||!live,cls);
 const toolbar=boardTools({button:uiBtn,view:local.view,rep:local.rep,filter:local.filter,undoAvailable:local.undo.length,host:isPrep||host});
 const eqNote=local.rep==='eq'?'<small class="eq-note">方程式皆為 '+mathText('(x,y,z)')+' = 所示右式，參數 t、s 為實數。</small>':'';
 const cardHTML=c=>!c?'<p>等待資料載入…</p>':local.rep==='eq'?eq(c):local.rep==='points'?twoPoints(c):picture(c,local.view);
 const feedback=()=>{const l=g.log.at(-1);return l?'<div class="latest-feedback"><span>上一題・'+esc(outcome[l.outcome]||'已公布')+'</span><strong class="'+(l.answer?'yes':'no')+'">正確答案：'+y(l.answer)+'</strong><p>'+mathText(g.questions[l.q-1]?.text)+'</p></div>':''};
 const banner=v05?turnBanner(g,name,live):'';
 const logHTML='<div class="clues"><h3>已知問答 '+g.log.length+' / 8</h3>'+g.log.map(l=>'<div class="clue"><span>'+(l.outcome==='supplement'?'系統補充線索':l.auto?esc(name(l.by))+' 選題逾時'+(l.askPenalty?' −'+l.askPenalty+' 分・隨機代選':'・系統代選'):esc(name(l.by)))+' · 第 '+code(l.q)+' 題</span><p>'+mathText(g.questions?.[l.q-1]?.text)+'</p><b class="'+(l.answer?'yes':'no')+'">'+y(l.answer)+'</b></div>').join('')+'</div>';
 let left='',right='',content='';
 if(ended||isMatch){
  content='<article><h2>'+(ended?'賽事已結束':'第 '+(g.matchNo??room.match_no??1)+' 場完成！')+'</h2><p class="muted">'+meta+'</p><p>'+(ended?'全班完整完成的場次才列入累計排名。':'每位玩家都完成一次主持。請留在此頁，不用重新入場；老師啟動下一場時將自動重新分組。')+'</p>'+scoreTable(g.scores,name)+'</article>';
 }else if(isResult){
  left=resultFigure({code:code(g.target),figure:g.cards?.[g.target-1]?picture(g.cards[g.target-1],local.view,true):'',extra:(g.cards?.[g.target-1]?relationHTML(g.cards[g.target-1]):'')+'<details class="result-board-review"><summary>回顧本輪 16 張圖卡</summary><div class="result-mini-grid">'+(g.cards||[]).map((c,i)=>'<div class="'+(i+1===g.target?'true-result-card':'')+'"><b>'+code(i+1)+(i+1===g.target?' ✓':'')+'</b>'+picture(c,0,i+1===g.target)+'</div>').join('')+'</div></details>'});
  right='<article class="result-details">'+status+'<h2>答案：圖卡 '+code(g.target)+'</h2><p>'+esc(reasonName[g.finishReason]||'回合結束')+'</p><p>'+g.nextReady.length+' / '+g.total+' 人準備下一步</p>'+(g.nextReady.includes(g.alias)?'<p class="status">等待同組玩家或換人時間結束</p>':action('advance',g.round===g.total?'查看本場結果':'準備下一輪'))+(g.waveScoring?'<p class="muted">依答對時的公開線索階段分波：'+(g.total===4?'10／8／6':'10／8／6／4')+' 分，同波同分。</p>':'')+'<div class="result-rows">'+(g.allGuesses||[]).map(x=>'<p><b>'+esc(name(x.alias))+'</b> · '+code(x.choice)+' · '+(x.claim==='reason'?'完整推理':'試試運氣')+' · '+(x.correct?'正確':'錯誤')+' · 當時 '+x.candidateCount+' 張符合'+(x.practiceOnly?' · 練習作答（不計分）':'')+(x.claimGrace?'（線索交界緩衝，先前 '+x.claimViewCount+' 張）':'')+(x.scoreWave!=null?' · 第 '+x.scoreWave+' 波（'+x.clueCount+' 條線索，基礎 '+fmt(x.basePoints)+' 分）':'')+' · '+fmt(x.points)+' 分</p>').join('')+'</div>'+scoreTable(g.scores,name)+logHTML+'</article>';
 }else if(isPrep||host){
  left=focusMode?focusedWorkspace(g,true,eqNote,cardHTML):hostBoard({toolbar,eqNote,figure:cardHTML(g.secret),rep:local.rep,space:local.rep==='image'?'':sketchPanel('space'),tools:sketchTools(),planes:planes()});
  if(isPrep){
   right='<article class="host-controls prep-controls">'+status+'<div class="panel-heading"><h2>研究命題</h2><small>你將在第 '+g.prepHostRound+' 回合主持</small></div>'+prepQuestions(g.questions.map((q,i)=>({code:code(i+1),text:mathText(q.text)})))+'<div class="host-action-bar">'+(g.prepared.includes(g.alias)?'<p class="status">已準備，等待同組玩家（'+g.prepared.length+' / '+g.total+'）</p>':act('ready','我已研究完成',false,'primary ready-btn'))+'</div></article>';
  }else{
   const pendingQ=g.pending?g.questions[g.pending-1]:null;
   let work='';
   if(g.phase==='answer'||g.phase==='correct'){
    work=hostQuestion({text:mathText(pendingQ?.text),note:pendingQ?.note?mathText(pendingQ.note):'',by:g.pendingAuto?'選題逾時・系統代選':esc(name(g.pendingBy))+' 提問',correct:g.phase==='correct',button:act,helpUsed:g.helpUsed,feedback:feedback()});
   }else{
    work='<div class="host-current"><div class="current-question"><h3>'+(g.phase==='guess'?(v05?'偵探正在最後推理':'偵探正在猜答'):'等待 '+esc(name(g.turn))+' 選題')+'</h3><p>'+(g.phase==='guess'?(v05?'等待最後推理結束。':'已有 '+g.windowSubmitters.length+' 人送出猜答。'):'請準備回答下一道命題。')+'</p></div>'+feedback()+'</div>';
   }
   right='<article class="host-controls answer-controls">'+status+banner+'<div class="panel-heading"><h2>主持人工作區</h2><small>已回答 '+g.log.length+' / 8 題 · 第 '+g.round+' / '+g.total+' 回合</small></div>'+hostMetrics({score:Math.max(0,2*g.total-g.hostPenalty),helpUsed:g.helpUsed,correctionUsed:g.correctionUsed})+work+'</article>';
  }
 }else{
  const canAsk=live&&g.phase==='question'&&g.turn===g.alias;
  left=focusMode?focusedWorkspace(g,false,eqNote,cardHTML,canGuess):boardArea({toolbar,eqNote,picking:canGuess&&local.guessDraft.open,scratch:detectiveScratch(),items:(g.cards||[]).map((c,i)=>{const k=i+1,m=local.marks[k];return {id:k,code:code(k),mark:m,selected:local.guessDraft.open?local.guessDraft.choice===k:local.selected===k,wrong:(g.guesses||[]).some(x=>x.choice===k&&x.correct===false),submitted:(g.guesses||[]).some(x=>x.choice===k&&x.practiceOnly&&x.correct===null),hidden:!visibleCard(k),html:cardHTML(c)}})});
  const answered=new Map(g.log.map(l=>[l.q,l]));
  const menu=v05?questionSections(g,local.selectedQ,canAsk,name):questionMenu(g.questions.map((q,i)=>({id:i+1,code:code(i+1),text:mathText(q.text),selected:local.selectedQ===i+1,answered:answered.has(i+1),answer:answered.get(i+1)?.answer,disabled:!canAsk})));
  const picked=canAsk&&local.selectedQ?g.questions[local.selectedQ-1]:null;
  const watching=g.phase==='answer'||g.phase==='correct'?'<b>'+(g.pendingAuto?'系統代選':esc(name(g.pendingBy))+' 提問')+'：</b> '+mathText(g.questions[g.pending-1]?.text):g.phase==='guess'?(g.trigger?esc(name(g.trigger))+' 已發起同步猜答。':'最後猜答。')+' 已送出 '+g.windowSubmitters.length+' 人。':!canAsk?'等待 '+esc(name(g.turn))+' 選題；你仍可整理圖卡。':'';
  const practice=v05&&!g.solved&&(g.guessMode==='practice'||g.guessMode==null&&g.used>=2),practiceSolved=v05&&(g.guesses||[]).some(x=>x.correct&&x.practiceOnly);
  const scoredUsed=g.scoredUsed??Math.min(g.used,2),lastGuess=(g.guesses||[]).at(-1);
  const waiting=v05?(g.solved?(g.phase==='guess'?(practiceSolved?'練習解密成功（不計分）！':'你已成功解密！')+'等待回合結束，暫時不要公布答案。'+(g.waveScoring&&!practiceSolved?' 得分將於揭曉公布。':''):(practiceSolved?'練習解密成功（不計分）！':'你已成功解密！')+'請繼續完成自己的提問，暫時不要公布答案。'+(g.waveScoring&&!practiceSolved?' 得分將於揭曉公布。':'')):paused?'比賽已暫停。':g.guessMode==='wait'?'本線索階段已計分作答，請等待新線索。':g.used>=16?'全部圖卡已作答，等待揭曉。':practice?'練習作答待揭曉。':'請繼續整理線索。'):g.windowSubmitted&&g.phase==='guess'?'已送出，等待同步結算。':g.used>=2?'兩次猜答機會已用完。':paused?'比賽已暫停。':'等待主持人回答，你仍可整理圖卡。';
  right='<article class="detective-controls">'+status+(v05?banner:'<div class="panel-heading"><h2>'+(g.phase==='guess'?'同步猜答':canAsk?'輪到你提問':'提問取得線索')+'</h2><span class="count-pill">已知 '+g.log.length+' / 8</span></div>')+menu+(v05&&g.phase==='guess'?'':askPanel({canAsk,selected:!!picked,text:picked?mathText(picked.text):'',note:picked?.note?mathText(picked.note):'',button:act,waiting:v05?(g.phase==='answer'||g.phase==='correct'?watching:g.windowSubmitters.length?'已有 '+g.windowSubmitters.length+' 位偵探送出過猜答；'+(g.phase==='guess'?'請完成最後推理。':'提問照常進行。'):''):watching}))+guessPanel({open:local.guessDraft.open,selectedCode:local.guessDraft.choice===null?'':code(local.guessDraft.choice),claim:local.guessDraft.claim,remaining:g.solved&&v05?0:Math.max(0,2-scoredUsed),wrong:hasGuessed(local.guessDraft.choice),canGuess,button:act,waiting,practice,submitLabel:practice?'送出練習答案':'送出答案',feedback:practice?(lastGuess?.practiceOnly?'已送出・揭曉時檢核':'揭曉時公布正誤'):v05&&g.used>0&&!g.solved?'上次答錯，可再次作答':'',pass:!v05&&live&&g.phase==='guess'&&!g.windowSubmitted&&g.used<2})+'</article>';
 }
 if(!content)content='<div class="game-shell '+(isResult?'result-shell':isPrep||host?'host-shell':'detective-shell')+'"><div class="match-layout">'+left+right+'</div></div>';
 app.innerHTML=content;
 const ws=app.querySelector?.('.host-workspace, .detective-workspace');if(ws)ws.scrollTop=restoreScroll??workspaceScroll;restoreScroll=null;
 lastKnown=g.log.length;const known=app.querySelector?.('.known-questions');if(known)known.scrollTop=knownScroll;
 const menu=app.querySelector?.(v05?'.pending-questions':'.question-menu');
 if(menu){menu.scrollTop=oldScroll;const chosen=menu.querySelector('.chosen');if(chosen){const m=menu.getBoundingClientRect(),c=chosen.getBoundingClientRect();if(c.bottom>m.bottom)menu.scrollTop+=c.bottom-m.bottom;if(c.top<m.top)menu.scrollTop-=m.top-c.top}}

 const on=(sel,fn)=>app.querySelectorAll(sel).forEach(b=>b.onclick=()=>fn(b));
 const redraw=()=>{save();render()};
 const record=(kind,value)=>{if(live&&active&&!isPrep)try{track(kind,value)}catch{}};
 on('[data-act]',b=>{if(!live||b.disabled)return;send(b.dataset.act)});
 if(!live)app.querySelectorAll('[data-act]').forEach(b=>b.disabled=true);
 on('[data-a]',b=>{
  if(b.disabled)return;const a=b.dataset.a;
  if(a==='view-0'||a==='view-1'){if(local.rep==='image'){const v=Number(a.at(-1));if(v!==local.view){local.view=v;record('view',v)}}redraw()}
  else if(['rep-image','rep-eq','rep-points'].includes(a)){if(a==='rep-points'&&!isPrep&&!host)return;const rep=a.slice(4);if(rep!==local.rep){local.rep=rep;record('representation',rep)}redraw()}
  else if(a==='zoom-open'){if(selected(g)){setFocus(app,'card');record('zoom','card:'+code(local.selected));redraw()}}
  else if(a==='zoom-secret'){if(isPrep||host){setFocus(app,'secret');record('zoom','secret');redraw()}}
  else if(a.startsWith('zoom-card-')){const i=Number(a.slice(10));if(g.cards?.[i-1]&&visibleCard(i)){local.selected=i;setFocus(app,'card');record('zoom','card:'+code(local.selected));redraw()}}
  else if(a.startsWith('zoom-sheet-')){const v=a.slice(11);if(local.drafts[v]&&(v!=='space'||!isPrep&&!host||local.rep!=='image')){setFocus(app,'sheet:'+v);record('zoom','sheet:'+v);redraw()}}
  else if(a==='zoom-prev'||a==='zoom-next'){const i=neighboringCard(g,a==='zoom-prev'?-1:1);if(i!==null){local.selected=i;record('zoom','card:'+code(i))}redraw()}
  else if(a==='zoom-close'){setFocus(app,null);redraw()}
  else if(a==='red'||a==='blue'){local.pen=+(a==='blue');Object.values(local.drafts).forEach(b=>b.pending=null);redraw()}
  else if(a.startsWith('sketch-tool-')){local.tool=a.slice(12);Object.values(local.drafts).forEach(b=>b.pending=null);redraw()}
  else if(a.startsWith('sketchundo-')){const v=a.slice(11),d=local.drafts[v];if(d.pending)d.pending=null;else if(d.items.length){d.items.pop();record('draft_undo',v)}redraw()}
  else if(a.startsWith('sketchclear-')){const v=a.slice(12),d=local.drafts[v];if(d.items.length)record('draft_clear',v);d.items=[];d.pending=null;redraw()}
  else if(['all','keep','exclude'].includes(a)){if(local.filter!==a){local.filter=a;record('filter',a)}redraw()}
  else if(a==='undo'){if(local.undo.length){local.marks=local.undo.pop();record('undo',markSnapshot(local.marks))}redraw()}
  else if(a==='guess-open'){
   if(!canGuess)return;local.guessDraft={...freshGuessDraft(),open:true};local.guessAtUsed=g.used;focusMode=null;restoreScroll=0;redraw();
   app.querySelector?.('#detective-cards')?.scrollIntoView?.({block:'nearest'});
  }
  else if(a==='guess-cancel'){local.guessDraft=freshGuessDraft();redraw()}
  else if(a==='guess-pick-view'){chooseAnswer(local.selected);setFocus(app,null);redraw()}
  else if(a==='luck'||a==='reason'){if(canGuess&&local.guessDraft.open&&local.guessDraft.choice!==null){local.guessDraft.claim=a;redraw()}}
  else if(live){
   if(a==='confirmAsk')send('ask',{p_choice:local.selectedQ});
   else if(a==='guess'){const d=local.guessDraft;if(canGuess&&d.open&&d.choice!==null&&d.claim&&!hasGuessed(d.choice))send('guess',{p_choice:d.choice,p_claim:d.claim})}
   else if(a==='yes'||a==='no')send(g.phase==='correct'?'correct':'answer',{p_answer:a==='yes'});
   else if(a==='ready')send('prepare');
   else send(a);
  }
 });
 on('[data-q]',b=>{if(b.disabled)return;local.selectedQ=Number(b.dataset.q);redraw()});
 on('[data-select]',b=>{if(b.disabled)return;local.selected=Number(b.dataset.select);chooseAnswer(local.selected);redraw();if(local.guessDraft.open)app.querySelector?.('.guess-panel')?.scrollIntoView?.({block:'nearest'})});
 on('[data-mark]',b=>{mark(Number(b.dataset.i),b.dataset.mark);record('mark',code(Number(b.dataset.i))+':'+markSnapshot(local.marks));redraw()});
 app.querySelectorAll('[data-pt]').forEach(b=>b.onclick=e=>{
  if(!active)return;const v=b.dataset.plane,d=local.drafts[v];if(!d)return;
  const p=b.dataset.pt.split(',').map(Number);if(d.items.length>=160&&local.tool==='point')return;
  const before=d.items.length;draftClick(d,p,local.pen,local.tool);if(d.items.length>before)record('draft_draw',v);if(d.items.length>160)d.items.shift();redraw();
  if(e?.detail===0)app.querySelector?.('[data-plane="'+v+'"][data-pt="'+b.dataset.pt+'"]')?.focus?.({preventScroll:true});
 });

}
