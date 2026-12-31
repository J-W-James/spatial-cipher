// Shared visual templates. Both modes use this module; authoritative game state remains separate.
export function roundStatus({meta,title,nav='',clocks='',notice=''}) {
 return '<div class="game-top round-status"><div class="game-title"><small>'+meta+'</small><h1>'+title+'</h1></div><span class="developer-credit">Designed &amp; Developed by J</span><div class="game-nav"><a class="round-home" href="../" data-home-link aria-label="返回空間解密首頁">← 首頁</a>'+nav+'</div><div class="game-clocks">'+clocks+'</div>'+ (notice?'<div class="round-notice">'+notice+'</div>':'')+'</div>';
}
// Two visible, mutually exclusive options. Switching representation never resets the camera.
export function viewControls({view,rep,host=false}) {
 const segment=(action,label,active,disabled=false)=>'<button type="button" data-a="'+action+'" class="segment'+(active?' is-on':'')+'" aria-pressed="'+active+'" '+(disabled?'disabled':'')+'>'+label+'</button>';
 return '<div class="view-controls"><div class="switch-group" role="group" aria-label="觀察視角">'+segment('view-0','視角 1',view===0,rep!=='image')+segment('view-1','視角 2',view===1,rep!=='image')+'</div><div class="switch-group" role="group" aria-label="數學表徵">'+segment('rep-image','圖形',rep==='image')+segment('rep-eq','方程式',rep==='eq')+(host?segment('rep-points','兩點坐標',rep==='points'):'')+'</div></div>';
}
export function boardTools({button,view,rep,filter,undoAvailable,host=false}){
 return '<div class="board-tools"><div class="row view-tools">'+viewControls({view,rep,host})+'</div>'+(!host?'<div class="row filter-tools">'+button('all','全部',false,filter==='all'?'selected-tool':'secondary')+button('keep','只顯示 O',false,filter==='keep'?'selected-tool':'secondary')+button('exclude','隱藏 X',false,filter==='exclude'?'selected-tool':'secondary')+button('undo','復原',!undoAvailable)+'</div>':'')+'</div>';
}
export function hostBoard({toolbar,eqNote='',figure,rep,space='',tools='',planes=''}){
 return '<article class="host-board host-workspace" data-host-rep="'+rep+'"><div class="panel-heading"><h2>秘密資料</h2><button type="button" class="secondary focus-source-btn" data-a="zoom-secret">⤢ 放大</button>'+toolbar+'</div><div class="host-drawing-tools">'+tools+'</div><div class="host-source-row'+(rep==='image'?' source-image':' source-data')+'"><div class="host-source"><div class="host-figure">'+eqNote+figure+'</div>'+(rep==='image'?'<small class="muted host-note">線條遮蓋不代表空間前後。</small>':'')+'</div>'+space+'</div>'+planes+'</article>';
}
export function boardArea({toolbar,eqNote,items,scratch='',picking=false}){
 return '<article class="board-area detective-workspace"><div class="board-stage" id="detective-cards">'+toolbar+eqNote+'<div class="board-grid'+(picking?' picking-answer':'')+'" aria-label="四乘四候選圖卡">'+items.map(c=>{
  const title=c.code+(c.wrong?'（已猜錯）':c.submitted?'（已送出練習答案）':'');
  return '<div class="board-card '+(c.mark==='X'?'marked-x ':'')+(c.mark==='O'?'marked-o ':'')+(c.selected?'selected ':'')+(c.wrong?'wrong-card ':'')+'"><div class="card-top"><button data-mark="X" data-i="'+c.id+'" aria-label="排除圖卡 '+c.code+'" aria-pressed="'+(c.mark==='X')+'" class="mark mark-x '+(c.mark==='X'?'active':'')+'">×</button><b class="card-number">'+c.code+(c.wrong?'<span class="wrong-indicator">錯</span>':c.submitted?'<span class="submitted-indicator" title="揭曉時檢核">已送</span>':'')+'</b><button data-mark="O" data-i="'+c.id+'" aria-label="保留圖卡 '+c.code+'" aria-pressed="'+(c.mark==='O')+'" class="mark mark-o '+(c.mark==='O'?'active':'')+'">○</button></div><button class="card-image" data-select="'+c.id+'" aria-label="選取圖卡 '+title+'" aria-pressed="'+!!c.selected+'" '+((c.hidden||picking&&(c.wrong||c.submitted))?'disabled':'')+'>'+(c.hidden?'<span class="hidden-card">已篩選</span>':c.html)+'</button><button type="button" class="card-zoom" data-a="zoom-card-'+c.id+'" aria-label="放大圖卡 '+c.code+'" title="放大圖卡 '+c.code+'" '+(c.hidden?'disabled':'')+'><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.3"/><path d="m15 15 5 5"/></svg></button></div>';
 }).join('')+'</div><a class="scratch-jump" href="#detective-scratch">↓ 手繪草稿在圖卡下方</a></div>'+scratch+'</article>';
}
export function prepQuestions(items){
 return '<div class="prep-questions">'+items.map(q=>'<div class="prep-question"><span class="q-number">'+q.code+'</span><span>'+q.text+'</span></div>').join('')+'</div>';
}
export function questionMenu(items){
 return '<div class="question-menu" aria-label="八道命題與已知線索">'+items.map(q=>'<button class="question '+(q.selected?'chosen ':'')+(q.answered?'answered':'')+'" data-q="'+q.id+'" '+(q.disabled||q.answered?'disabled':'')+'><span class="q-number">'+q.code+'</span><span class="q-text">'+q.text+'</span>'+(q.answered?'<b class="answer-badge '+(q.answer?'yes':'no')+'">'+(q.answer?'是':'否')+'</b>':'')+'</button>').join('')+'</div>';
}
export function askPanel({canAsk,selected,text='',note='',button,waiting=''}){
 if(!canAsk)return waiting?'<div class="ask-wait">'+waiting+'</div>':'';
 return '<div class="selected-question'+(!selected?' unselected-question':'')+'"><div class="selected-question-text">'+(selected?'<b>'+text+'</b>'+(note?'<p>'+note+'</p>':''):'先點選上方一道命題。')+'</div>'+button('confirmAsk','確認提問',!selected,'primary confirm-ask')+'</div>';
}
// The draft is private UI state. Merely opening, selecting or cancelling cannot send a move.
export const freshGuessDraft=()=>({open:false,choice:null,claim:''});
export function pickGuess(draft,choice){
 if(!draft.open)return draft;
 return {...draft,choice,claim:draft.choice===choice?draft.claim:''};
}
export function guessPanel({open=false,selectedCode='',claim='',remaining,wrong=false,canGuess=true,button,submitLabel='送出答案',waiting='',feedback='',practice=false,pass=false}){
 const count='<span class="count-pill">'+(practice?'練習作答・不計分':'剩 '+remaining+' / 2 次計分')+'</span>';
 const passButton=pass?button('pass','這次不猜',false,'secondary pass-guess'):'';
 if(!canGuess)return '<section class="guess-panel guess-idle"><div class="guess-heading">'+count+'</div><p class="guess-hint" role="status">'+(waiting||'目前不能作答，請繼續整理線索。')+'</p>'+passButton+'</section>';
 if(!open)return '<section class="guess-panel guess-idle"><div class="guess-heading">'+count+(feedback?'<small class="guess-hint" role="status">'+feedback+'</small>':'')+'</div>'+button('guess-open','我知道是哪一張了！',false,'primary guess-open')+passButton+'</section>';
 const valid=!!selectedCode&&!wrong;
 const cancel=button('guess-cancel','取消',false,'secondary guess-cancel');
 const option=(a,label)=>button(a,label,false,claim===a?'selected-tool':'secondary').replace('data-a="'+a+'"','data-a="'+a+'" aria-pressed="'+(claim===a)+'"');
 return '<section class="guess-panel guess-active"><div class="guess-heading"><b>'+(valid?'已選圖卡 '+selectedCode:'選擇答案')+'</b>'+count+cancel+'</div>'
 +(valid?'<div class="guess-actions">'+option('reason','完整推理<span class="claim-note">已確定唯一答案</span>')+option('luck','試試運氣<span class="claim-note">仍有多種可能</span>')+button('guess',submitLabel,!claim,'primary submit-guess')+'</div>':'<p class="guess-hint" role="status">'+(wrong?'這張已作答，請另選一張。':'請點選左方圖卡（不是 O／X）。')+'</p>')
 +(practice?'<small class="guess-hint">揭曉時公布正誤</small>':'')+passButton+'</section>';
}
export function hostMetrics({score,helpUsed,correctionUsed}){
 return '<div class="host-metrics"><span><small>剩餘分數</small><b>'+score+'</b></span><span><small>求救</small><b>'+(helpUsed?'已使用':'剩 1 次')+'</b></span><span><small>修正</small><b>'+(correctionUsed?'已使用':'剩 1 次')+'</b></span></div>';
}
export function hostQuestion({text,note='',by='',correct=false,button,helpUsed,feedback=''}){
 return '<div class="host-current"><div class="host-question-content"><div class="current-question">'+(by?'<small class="question-by">'+by+'</small>':'')+'<h3>'+text+'</h3>'+(note?'<p>'+note+'</p>':'')+'</div>'+(correct?'<p class="error correction-note">首次答錯，已扣 1 分。請在原倒數內修正。</p>':'')+'</div><div class="host-answer-actions">'+button('yes',correct?'修正：是':'是',false,'answer-yes')+button('no',correct?'修正：否':'否',false,'answer-no')+(correct?button('reveal','公布答案',false,'secondary help-btn'):button('help','主動求救 −1',helpUsed,'secondary help-btn'))+'</div>'+feedback+'</div>';
}
export function resultFigure({code,figure,extra=''}) {
 return '<article class="result-figure-panel"><h2>秘密圖卡 '+code+'</h2><div class="result-figure">'+figure+'</div>'+extra+'</article>';
}
