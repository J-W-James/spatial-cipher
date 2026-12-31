// Original scripted demonstration. Four sample cards only; never loads a live board.
import {drawSoloCard} from './cards.js';
import {eq,mathText,esc} from './math.js';
import {DEFAULT_TIMING} from './timing-v05.js';

const line=(anchor,direction)=>({anchor,direction});
export const GUIDE_CARDS=Object.freeze([
 {lines:[line([0,1,1],[1,0,0]),line([1,0,1],[0,1,0])]}, // A: x-direction, intersects
 {lines:[line([0,1,1],[1,0,0]),line([1,0,2],[0,1,0])]}, // B: x-direction, skew
 {lines:[line([2,1,0],[0,0,1]),line([0,1,1],[1,0,0])]}, // C: z-direction, intersects
 {lines:[line([0,1,1],[1,0,0]),line([0,2,1],[1,0,0])]}  // D: x-direction, distinct parallel
]);
export const GUIDE_QUESTIONS=Object.freeze([
 {text:'投影到 yz 平面後，紅線的正射影是否為一個點？',note:'垂直於 yz 平面的直線，正射影為一個點。',truth:[true,true,false,true]},
 {text:'紅、藍兩條直線是否相交？',note:'必須在空間中有一個共同點。',truth:[true,false,true,false]}
]);
export const GUIDE_STEPS=Object.freeze(['認識角色','輪流選題','主持人回答','整理線索','送出猜答','準備上場']);
const idOK=x=>Number.isInteger(x)&&x>=0&&x<GUIDE_CARDS.length;
const qOK=x=>Number.isInteger(x)&&x>=0&&x<GUIDE_QUESTIONS.length;
const letter=i=>'ABCD'[i];
export function freshGuide(){
 return {step:0,complete:false,question:null,hostDone:false,hostWrong:0,hostOutcome:'',marks:{},undo:[],view:0,rep:'image',zoom:null,guessOpen:false,selected:null,claim:'',solved:false,feedback:''};
}
export function restoreGuide(raw){
 try{
  const s=typeof raw==='string'?JSON.parse(raw):raw;
  if(!s||!Number.isInteger(s.step)||s.step<0||s.step>=GUIDE_STEPS.length)return freshGuide();
  if(s.step>=2&&!qOK(s.question)||s.step>=3&&!s.hostDone||s.step>=5&&!s.solved)return freshGuide();
  const marks=Object.fromEntries(Object.entries(s.marks||{}).filter(([k,v])=>idOK(Number(k))&&['X','O'].includes(v)));
  return {...freshGuide(),step:s.step,complete:s.complete===true&&s.step===5&&s.solved===true,
   question:qOK(s.question)?s.question:null,hostDone:s.hostDone===true,hostWrong:Math.min(2,Math.max(0,Math.trunc(Number(s.hostWrong)||0))),
   hostOutcome:['correct','corrected','help','revealed'].includes(s.hostOutcome)?s.hostOutcome:'',
   marks,undo:[],view:s.view===1?1:0,rep:s.rep==='eq'?'eq':'image',zoom:null,
   guessOpen:s.guessOpen===true&&s.step===4&&!s.solved,selected:(s.guessOpen===true||s.solved===true)&&idOK(s.selected)?s.selected:null,claim:s.guessOpen===true&&['luck','reason'].includes(s.claim)?s.claim:'',solved:s.solved===true,feedback:''};
 }catch{return freshGuide()}
}
export function guideFirstReady(s){
 if(!qOK(s.question))return false;
 const truth=GUIDE_QUESTIONS[s.question].truth;
 return truth.some((v,i)=>!v&&s.marks[i]==='X')&&!truth.some((v,i)=>v&&s.marks[i]==='X');
}
const wrongMark=s=>qOK(s.question)&&GUIDE_QUESTIONS[s.question].truth.some((v,i)=>v&&s.marks[i]==='X');
export function guideCanNext(s){
 return s.step===0||s.step===2&&s.hostDone||s.step===3&&guideFirstReady(s)||s.step===4&&s.solved||s.step===5;
}
export function guideAction(s,action,value){
 const n={...s,feedback:''};
 if(action==='replay')return freshGuide();
 if(action==='back'&&s.step>0&&!s.complete){n.step--;n.zoom=null;if(n.step<=3){n.solved=false;n.guessOpen=false;n.selected=null;n.claim=''}return n}
 if(action==='next'&&guideCanNext(s)){
  if(s.step===5)n.complete=true;
  else {n.step++;n.zoom=null;if(n.step===4){n.guessOpen=false;n.selected=null;n.claim='';n.solved=false}}
  return n
 }
 if(action==='q'&&s.step===1&&qOK(value)){
  if(value!==s.question)Object.assign(n,{question:value,hostDone:false,hostWrong:0,hostOutcome:'',marks:{},undo:[],guessOpen:false,selected:null,claim:'',solved:false});
  return n
 }
 if(action==='ask'&&s.step===1&&qOK(s.question)){n.step=2;n.zoom=null;return n}
 if(s.step===2&&!s.hostDone&&['yes','no','help'].includes(action)){
  if(action==='yes'){n.hostDone=true;n.hostOutcome=s.hostWrong?'corrected':'correct'}
  else if(action==='help'&&s.hostWrong===0){n.hostDone=true;n.hostOutcome='help'}
  else if(action==='no'){n.hostWrong++;if(n.hostWrong===2){n.hostDone=true;n.hostOutcome='revealed'}else n.feedback='答錯 −1 分。在原倒數內再確認一次。'}
  return n
 }
 if(s.step===2&&s.hostWrong===1&&!s.hostDone&&action==='reveal'){n.hostDone=true;n.hostOutcome='revealed';return n}
 if(s.step===4&&!s.solved&&action==='guess-open'){n.guessOpen=true;n.zoom=null;n.selected=null;n.claim='';return n}
 if(s.step===4&&!s.solved&&action==='guess-cancel'){n.guessOpen=false;n.selected=null;n.claim='';return n}
 if(['view','rep','zoom','unzoom','x','o','undo','select','claim','guess'].includes(action)&&[3,4].includes(s.step)&&!s.solved){
  if(action==='view'&&[0,1].includes(value)){n.view=value;return n}
  if(action==='rep'&&['image','eq'].includes(value)){n.rep=value;n.zoom=null;return n}
  if(action==='zoom'&&idOK(value)){n.zoom=value;return n}
  if(action==='unzoom'){n.zoom=null;return n}
  if((action==='x'||action==='o')&&idOK(value)){
   n.undo=[...s.undo.slice(-31),{...s.marks}];n.marks={...s.marks};
   const v=action.toUpperCase();if(n.marks[value]===v)delete n.marks[value];else n.marks[value]=v;
   return n
  }
  if(action==='undo'&&s.undo.length){n.marks={...s.undo.at(-1)};n.undo=s.undo.slice(0,-1);return n}
  if(action==='select'&&s.step===4&&s.guessOpen&&idOK(value)){n.selected=value;n.claim=s.selected===value?s.claim:'';n.zoom=null;return n}
  if(action==='claim'&&s.step===4&&s.guessOpen&&idOK(s.selected)&&['luck','reason'].includes(value)){n.claim=value;return n}
  if(action==='guess'&&s.step===4&&s.guessOpen&&idOK(s.selected)&&s.claim){
   if(s.selected!==0)n.feedback='這張卡不符合兩條線索，再試一次。';
   else if(s.claim!=='reason')n.feedback='已有唯一答案！請選「完整推理」。';
   else {n.solved=true;n.guessOpen=false;n.feedback='';n.zoom=null}
   return n
  }
 }
 return s
}
const button=(action,label,disabled=false,cls='',v=null,attrs='')=>'<button type="button" data-guide-action="'+action+'"'+(v!==null?' data-guide-value="'+esc(v)+'"':'')+' class="'+cls+'" '+(disabled?'disabled':'')+' '+attrs+'>'+label+'</button>';
const timer=(label,value)=>'<div class="guide-timer"><small>'+label+'</small><strong>00:'+String(value).padStart(2,'0')+'</strong></div>';
const turn=(title,label,n=1)=>'<div class="guide-turn"><div><small>'+label+'</small><strong>'+title+'</strong></div><div class="guide-turn-dots" aria-label="提問進度">'+Array.from({length:8},(_,i)=>'<span class="'+(i<n?'filled':'')+'"'+(i===4?' style="margin-left:7px"':'')+'></span>').join('')+'</div></div>';
const cue=(text,good=false)=>'<div class="guide-cue'+(good?' success':'')+'" role="status">'+text+'</div>';
const clue=q=>'<div class="guide-clue"><span>'+mathText(GUIDE_QUESTIONS[q].text)+'</span><b>是</b></div>';
const figures=GUIDE_CARDS.map(c=>[drawSoloCard(c,0),drawSoloCard(c,1)]);
const eqs=GUIDE_CARDS.map(eq);
const figure=(i,s)=>s.rep==='eq'?eqs[i]:figures[i][s.view];
function guideBoard(s,{mini=false,interactive=false,selectable=false}={}){
 if(interactive&&s.zoom!==null){
  return '<div class="guide-zoom"><div class="guide-board-title"><b>圖卡 '+letter(s.zoom)+'</b>'+button('unzoom','← 返回圖卡',false,'secondary')+'</div><div class="guide-big-card">'+figure(s.zoom,s)+'</div>'+(selectable?button('select','選這張作答',false,'guide-main-action',s.zoom):'')+'</div>'
 }
 const tools=interactive?'<div class="guide-tools"><div class="guide-segments">'+[0,1].map(i=>button('view','視角 '+(i+1),s.rep==='eq','secondary'+(s.view===i?' on':''),i,'aria-pressed="'+(s.view===i)+'"')).join('')+'</div><div class="guide-segments">'+[['image','圖形'],['eq','方程式']].map(([v,l])=>button('rep',l,false,'secondary'+(s.rep===v?' on':''),v,'aria-pressed="'+(s.rep===v)+'"')).join('')+'</div>'+button('undo','↶ 復原',!s.undo.length,'secondary')+'</div>':'';
 return '<div class="guide-board'+(mini?' mini':'')+'">'+tools+'<div class="guide-grid">'+GUIDE_CARDS.map((c,i)=>{
 const m=s.marks[i], selected=s.selected===i;
 return '<div class="guide-card'+(interactive&&m==='X'?' excluded':'')+(interactive&&m==='O'?' kept':'') +((selectable&&selected||s.solved&&i===0)?' selected':'')+'"><div class="guide-card-top">'+(interactive?button('x','×',false,'guide-x'+(m==='X'?' active':''),i,'aria-label="排除圖卡 '+letter(i)+'" aria-pressed="'+(m==='X')+'"'):'<span></span>')+'<b>'+letter(i)+'</b>'+(interactive?button('o','○',false,'guide-o'+(m==='O'?' active':''),i,'aria-label="保留圖卡 '+letter(i)+'" aria-pressed="'+(m==='O')+'"'):'<span></span>')+'</div>'+(selectable?button('select',figure(i,s),false,'guide-picture pick-card',i,'aria-label="選取圖卡 '+letter(i)+'" aria-pressed="'+selected+'"'):'<div class="guide-picture">'+figure(i,s)+'</div>')+(interactive?button('zoom','<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.3"/><path d="m15 15 5 5"/></svg>',false,'guide-loupe',i,'aria-label="放大圖卡 '+letter(i)+'"'):'')+'</div>';
 }).join('')+'</div></div>';
}
function intro(){
 return '<div class="guide-role-pair"><section class="guide-demo-panel host-role"><div class="guide-panel-head"><b>主持人 × 1</b><span class="guide-role-badge">看得到答案</span></div><div class="guide-secret">'+figures[0][0]+'</div><div class="guide-person-action"><b>回答</b><span class="guide-yes">是</span><span class="guide-no">否</span></div></section><section class="guide-demo-panel detective-role"><div class="guide-panel-head"><b>偵探 × 3–4</b><span class="guide-role-badge">尋找同一張卡</span></div>'+guideBoard(freshGuide(),{mini:true})+'<div class="guide-person-action"><b>選題 → 推理 → 猜答</b></div></section></div><div class="guide-rotation"><span class="guide-seat host">A 主持</span><span class="guide-arrow">→</span><span class="guide-seat">B 主持</span><span class="guide-arrow">→</span><span class="guide-seat">C 主持</span><span class="guide-arrow">→</span><span class="guide-seat">D 主持</span><span class="guide-arrow">…</span><b>每場每人主持一次</b></div>';
}
function askPage(s){
 return '<div class="guide-split"><section class="guide-demo-panel"><div class="guide-panel-head"><b>候選圖卡</b><small>示範 4 張・正式 16 張</small></div>'+guideBoard(freshGuide())+'</section><section class="guide-demo-panel guide-side">'+timer('選題時間',DEFAULT_TIMING.ask)+turn('輪到你選擇問題！','第 1 / 2 輪提問')+'<b class="guide-list-head">待選問題</b><div class="guide-q-list">'+GUIDE_QUESTIONS.map((q,i)=>button('q','<span class="guide-q-number">0'+(i+1)+'</span><span class="guide-q-text">'+mathText(q.text)+'</span>',false,'guide-question'+(s.question===i?' chosen':''),i,'aria-pressed="'+(s.question===i)+'"')).join('')+'</div>'+button('ask','確認提問',!qOK(s.question),'guide-main-action')+cue('選一題並確認。逾時 −1 分，系統隨機代選。')+'</section></div>';
}
function hostPage(s){
 const q=GUIDE_QUESTIONS[s.question];
 const correct=s.hostOutcome==='correct'||s.hostOutcome==='corrected';
 return '<div class="guide-split guide-host-page"><section class="guide-demo-panel host-role"><div class="guide-panel-head"><b>秘密圖卡</b><small>只有主持人看得到</small></div><div class="guide-secret large">'+figures[0][0]+'</div></section><section class="guide-demo-panel guide-side">'+timer('回答時間',DEFAULT_TIMING.answer)+turn('輪到你回答！','主持人')+'<div class="guide-asked"><small>偵探剛才問：</small><h3>'+mathText(q.text)+'</h3><small>'+mathText(q.note)+'</small></div>'+(s.hostDone?cue('正確答案：是'+(correct?' ✓':'（系統公布）'),true):'<div class="guide-answer-row">'+button('yes',s.hostWrong?'修正：是':'是',false,'guide-yes')+button('no',s.hostWrong?'修正：否':'否',false,'guide-no')+button(s.hostWrong?'reveal':'help',s.hostWrong?'公布答案':'求救 −1',false,'secondary')+'</div>')+(s.feedback?cue(esc(s.feedback)):'')+'<div class="guide-host-rule"><span>5 人組起始 <b>10 分</b></span><span>答錯、逾時 <b>−1</b></span><span>求救、修正各 1 次</span></div></section></div>';
}
function markPage(s){
 const first=qOK(s.question)?s.question:0;
 return '<div class="guide-split"><section class="guide-demo-panel"><div class="guide-panel-head"><b>候選圖卡</b><small>正式遊戲可放大、切換表徵</small></div>'+guideBoard(s,{interactive:true})+'</section><section class="guide-demo-panel guide-side"><b class="guide-list-head">已知問答</b>'+clue(first)+'<div class="guide-mark-key"><div><b class="guide-x">×</b> 排除</div><div><b class="guide-o">○</b> 保留</div></div>'+cue(wrongMark(s)?'有符合線索的卡被排除了，請再看看。':guideFirstReady(s)?'很好！線索可以縮小範圍。':'按 × 排除至少一張不符合的卡。',guideFirstReady(s))+'<div class="guide-mini-rule"><strong>還有多種可能</strong><div><span class="guide-choice-pill">試試運氣</span> 可自行決定作答時機</div><small>兩次計分機會，每個線索階段限一次。</small></div></section></div>';
}
function guessPage(s){
 const first=qOK(s.question)?s.question:0,second=1-first;
 const selected=idOK(s.selected);
 const draft=s.solved?cue('成功解密！ 第一波 +10 分（示範）',true):!s.guessOpen?button('guess-open','我知道是哪一張了！',false,'guide-main-action'):
 '<div class="guide-guess-head"><b>'+(selected?'已選圖卡 '+letter(s.selected):'選擇答案')+'</b>'+button('guess-cancel','取消',false,'secondary')+'</div>'+
 (selected?'<div class="guide-guess-options">'+button('claim','完整推理<span class="claim-note">已確定唯一答案</span>',false,'secondary'+(s.claim==='reason'?' on':''),'reason','aria-pressed="'+(s.claim==='reason')+'"')+button('claim','試試運氣<span class="claim-note">仍有多種可能</span>',false,'secondary'+(s.claim==='luck'?' on':''),'luck','aria-pressed="'+(s.claim==='luck')+'"')+'</div>'+button('guess','送出答案',!s.claim,'guide-main-action'):cue('請點選左方圖卡。'));
 return '<div class="guide-split"><section class="guide-demo-panel"><div class="guide-panel-head"><b>候選圖卡</b><small>'+(s.guessOpen?'點圖形選取答案':'依線索判斷')+'</small></div>'+guideBoard(s,{interactive:!s.solved,selectable:!s.solved&&s.guessOpen})+'</section><section class="guide-demo-panel guide-side">'+timer('最後推理',DEFAULT_TIMING.final)+'<small class="guide-help">示範只問兩題；正式比賽完成兩輪後才進最後推理。</small><b class="guide-list-head">已知問答</b>'+clue(first)+clue(second)+'<div class="guide-guess">'+draft+'</div>'+(s.feedback?cue(esc(s.feedback)):'')+'</section></div>';
}
function finale(){
 return '<div class="guide-timeline"><div class="guide-timeline-group"><div class="guide-timeline-caption">每位偵探輪流提問兩次</div><div class="guide-timing"><div><small>偵探選題</small><b>'+DEFAULT_TIMING.ask+'<em>秒</em></b></div><span>→</span><div><small>主持人回答</small><b>'+DEFAULT_TIMING.answer+'<em>秒</em></b></div></div><div class="guide-cycle">↻ 兩輪；猜中仍繼續提問</div></div><span class="guide-stage-arrow">→</span><div class="guide-timeline-end"><small>最後推理</small><b>'+DEFAULT_TIMING.final+'<em>秒</em></b></div><span class="guide-stage-arrow">→</span><div class="guide-timeline-end"><small>揭曉、換人</small><b>'+DEFAULT_TIMING.reveal+'<em>秒</em></b></div></div><div class="guide-final-rules"><div><strong>前 2 次計分</strong><span>每個線索階段限一次；練習答案揭曉時檢核。</span></div><div><strong>10 → 8 → 6 → 4 分</strong><span>同一組公開線索下答對，同波同分；宣告不符減半。</span></div><div><strong>預設 2 場比賽</strong><span>每場輪流當主持人；下一場重新分組。</span></div></div><div class="guide-ready-note">示範使用預設秒數，正式比賽請看畫面倒數。</div>';
}
const titles=['一人主持，其他人解密','輪到你，選一道問題','用秘密圖卡回答','用線索縮小範圍','找出唯一答案','準備上場！'];
const nextLabels=['開始示範','', '看線索如何公布','繼續取得線索','查看比賽流程','完成示範'];
export function guideHTML(s,{context='',preview=false,finishLabel='完成示範'}={}){
 const step=s.step;
 if(s.complete)return '<section class="mp-guide guide-completed"><h1>示範完成！</h1><p>你已經準備好開始空間解密。</p>'+button('replay','再玩一次示範',false,'secondary')+'</section>';
 const body=[()=>intro(),()=>askPage(s),()=>hostPage(s),()=>markPage(s),()=>guessPage(s),()=>finale()][step]();
 return '<section class="mp-guide" aria-label="比賽示範"><div class="guide-header"><div><b>空間解密・比賽示範</b><small>・不計分，不倒數</small></div><div class="guide-progress" aria-label="'+(step+1)+' / '+GUIDE_STEPS.length+' 頁">'+GUIDE_STEPS.map((x,i)=>'<span class="'+(i<step?'done':i===step?'current':'')+'" title="'+x+'"></span>').join('')+'<b>'+(step+1)+' / '+GUIDE_STEPS.length+'</b></div></div>'+(context?'<div class="guide-context">'+esc(context)+'</div>':'')+'<h1 tabindex="-1" class="guide-title">'+titles[step]+'</h1><div class="guide-content">'+body+'</div><div class="guide-nav">'+button('back','← 上一步',step===0,'secondary')+'<span>'+GUIDE_STEPS[step]+'</span>'+(step===1?'<span class="guide-nav-spacer"></span>':button('next',step===5?esc(finishLabel):nextLabels[step],!guideCanNext(s),'guide-nav-next'))+'</div></section>';
}
export function bindGuide(container,onAction){
 container.querySelectorAll('[data-guide-action]').forEach(b=>b.onclick=()=>{
  const raw=b.dataset.guideValue;const value=raw===undefined?null:(/^\d+$/.test(raw)?Number(raw):raw);
  onAction(b.dataset.guideAction,value,b)
 })
}
export function guideStorageKey(roomId,aliasId){return 'sc-m051-guide-'+roomId+'-'+aliasId;}
