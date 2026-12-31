import {esc,mathText} from './math.js';
import {questionMenu} from './competition-ui.js';
const code=i=>String(i).padStart(2,'0');
export function turnBanner(g,name,live=true){
 const per=Math.max(1,g.total-1),slot=Math.max(1,g.questionTurn||1),pass=Math.min(2,Math.ceil(slot/per)),within=(slot-1)%per+1;
 const final=g.phase==='guess',mine=live&&g.phase==='question'&&g.turn===g.alias,answer=g.phase==='answer'||g.phase==='correct',host=g.host===g.alias;
 const title=final?('最後 '+(g.timing?.guess??30)+' 秒・整理線索'):mine?'輪到你選擇問題！':host&&answer?'輪到你回答！':answer?(g.pendingAuto?'系統代選，等待回答':esc(name(g.pendingBy))+' 已提問'):'輪到 '+esc(name(g.turn))+' 選題';
 let subtitle=final?'兩輪提問已完成；依已知問答推理，正確答案在回合結束才會公布。':'第 '+pass+' / 2 輪提問 · '+within+' / '+per+' 位偵探'+(mine?' · 選題倒數在上方':'');
 if(answer&&g.pendingAuto)subtitle+=' · '+esc(name(g.pendingBy))+' 選題逾時'+(g.pendingAutoPenalty?' −'+g.pendingAutoPenalty+' 原始分，系統隨機代選':'，系統代選');
 if(mine&&g.askTimeoutPenalty)subtitle+=' · 逾時 −'+g.askTimeoutPenalty+' 分，隨機代選';
 if(g.windowSubmitters?.length)subtitle+=' · 已猜答：'+g.windowSubmitters.map(a=>esc(name(a))).join('、');
 const finished=final?2*per:slot-1;
 return '<div class="turn-banner '+(mine?'your-turn':host&&answer&&live?'your-answer':final?'final-thinking':'waiting-turn')+'" role="status" aria-live="polite"><strong>'+title+'</strong><small>'+subtitle+'</small><div class="turn-steps" aria-label="已完成 '+finished+' / '+2*per+' 次提問">'+Array.from({length:2*per},(_,i)=>'<span class="'+(i<finished?'done':i===finished&&!final?'current':'')+(i===per?' second-pass':'')+'"></span>').join('')+'</div></div>';
}
export function questionSections(g,selectedQ,canAsk,name){
 const known=new Set(g.log.map(l=>l.q));
 const source=l=>l.outcome==='supplement'?'補充線索・系統公布':l.auto?esc(name(l.by))+' 選題逾時'+(l.askPenalty?' −'+l.askPenalty+' 分・隨機代選':'・系統代選'):esc(name(l.by));
 const rows=[...g.log].reverse().map(l=>'<div class="known-question" title="第 '+code(l.q)+' 題 · '+source(l)+'"><div><small>第 '+code(l.q)+' 題 · '+source(l)+'</small><div>'+mathText(g.questions[l.q-1]?.text)+'</div></div><b class="answer-badge '+(l.answer?'yes':'no')+'">'+(l.answer?'是':'否')+'</b></div>').join('');
 const items=g.questions.map((q,i)=>({id:i+1,code:code(i+1),text:mathText(q.text),selected:selectedQ===i+1,answered:false,disabled:!canAsk||g.pending===i+1})).filter(q=>!known.has(q.id));
 const menu=questionMenu(items).replace('class="question-menu" aria-label="八道命題與已知線索"','class="pending-questions" aria-label="待選問題"');
 return '<div class="two-pass-questions question-menu'+(g.phase==='guess'?' final-clues':'')+'"><div class="question-section-header">已知問答 <b>'+g.log.length+' / 8</b></div><div class="known-questions">'+(rows||'<p class="no-known">尚未公布線索</p>')+'</div>'+(items.length&&g.phase!=='guess'?'<div class="question-section-header available-heading">'+(g.phase==='guess'?'未使用命題':'待選問題')+' <b>'+items.length+'</b></div>'+menu:'')+'</div>';
}
