import {DEFAULT_TIMING,validTiming} from './timing.js';
const ms=s=>s*1000;
const shuffled=(a,rng)=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
export function createRound(bank,scope,role,now=Date.now(),timing=DEFAULT_TIMING,rng=Math.random){
 if(!validTiming(timing)||!['host','detective'].includes(role))throw Error('Invalid configuration');
 const available=bank.filter(b=>b.scope===scope);if(!available.length)throw Error('No board');
 const b=available[Math.floor(rng()*available.length)],target=b.eligible[Math.floor(rng()*b.eligible.length)]-1;
 const cards=shuffled(b.cards.map((c,i)=>({card:c,truth:b.truth[i],id:i})),rng);
 const qs=shuffled(b.questions.map((q,i)=>({...q,id:i})),rng);
 // Eight questions simulate two passes in a five-player group. Computer
 // selection/answering are instantaneous; no preliminary research timer.
 let s={version:2,fairGuess:true,role,scope,boardId:b.id,cards,qs,target:cards.findIndex(c=>c.id===target),timing:{...timing},started:now,phase:null,phaseStarted:now,deadline:null,roundDeadline:now+ms(role==='host'?qs.length*timing.answer:qs.length*timing.ask+timing.final),log:[],events:[],guesses:[],penalties:0,helpUsed:false,correctionUsed:false,pending:null,marks:{},undo:[],done:null};
 next(s,now);
 return s;
}
export function candidates(s){return s.cards.map((c,i)=>i).filter(i=>s.log.every(l=>s.cards[i].truth[s.qs[l.q].id]===String(+l.answer)))}
const truth=(s,q)=>s.cards[s.target].truth[s.qs[q].id]==='1';
const unasked=s=>s.qs.map((q,i)=>i).filter(i=>!s.log.some(l=>l.q===i));
function event(s,kind,at,extra={}){s.events.push({kind,at,elapsed:Math.max(0,at-s.phaseStarted),...extra})}
function phase(s,p,at,deadline){s.phase=p;s.phaseStarted=at;s.deadline=deadline}
function finish(s,at,reason,score){
 // Blind practice receives its truth only after the game is over.
 for(const g of s.guesses)if(g.practiceOnly&&g.correct===null)g.correct=g.card===s.target;
 s.done={reason,score,elapsed:at-s.started,playElapsed:Math.max(0,at-s.started),candidateCount:candidates(s).length};
 phase(s,'done',at,null);
}
const earned=s=>s.guesses.find(g=>g.correct&&!g.practiceOnly)?.points??0;
export const HOST_TIMEOUT_GUARD_MS=600;
export function hostInputLocked(s,now=Date.now()){
 return !!(s&&s.role==='host'&&['answer','correct'].includes(s.phase)&&now<(s.inputLockUntil??0));
}
export const scoredUsed=s=>s.guesses.filter(g=>!g.practiceOnly).length;
export function guessMode(s){
 if(s.role!=='detective'||!['ask','final'].includes(s.phase)||s.guesses.some(g=>g.correct&&!g.practiceOnly)||s.guesses.length>=s.cards.length)return 'none';
 if(scoredUsed(s)>=2)return 'practice';
 const last=s.guesses.filter(g=>!g.practiceOnly).at(-1);
 if(!last||last.clueCount<s.log.length)return 'score';
 return s.phase==='final'?'practice':'wait';
}
export function canGuess(s){return ['score','practice'].includes(guessMode(s))}
function final(s,at){
 if(s.role==='host'){finish(s,at,candidates(s).length===1?'computer_solved':'time_limit',Math.max(0,10-s.penalties));return}
 if(s.guesses.some(g=>g.correct&&!g.practiceOnly)){finish(s,at,'solved',earned(s)-s.penalties);return}
 if(s.guesses.length>=s.cards.length){finish(s,at,'attempts_exhausted',earned(s)-s.penalties);return}
 phase(s,'final',at,at+ms(s.timing.final));
}
function next(s,at){
 if(!unasked(s).length){final(s,at);return}
 if(s.role==='host'){
  const cs=candidates(s);
  const best=unasked(s).map(q=>{const y=cs.filter(i=>s.cards[i].truth[s.qs[q].id]==='1').length;return {q,split:Math.max(y,cs.length-y)}}).sort((a,b)=>a.split-b.split||a.q-b.q)[0];
  s.pending=best.q;phase(s,'answer',at,at+ms(s.timing.answer));
 }else phase(s,'ask',at,at+ms(s.timing.ask));
}
function publish(s,q,at,outcome){s.log.push({q,answer:truth(s,q),outcome,at});s.pending=null;next(s,at)}
export function tick(s,now=Date.now(),rng=Math.random){
 for(let guard=0;s.phase!=='done'&&s.deadline!==null&&now>=s.deadline&&guard<1000;guard++){
  const at=s.deadline;
  if(s.phase==='ask'){
   const remaining=unasked(s),q=remaining[Math.floor(rng()*remaining.length)];
   s.penalties++;event(s,'ask_timeout',at,{q,penalty:1});publish(s,q,at,'auto');
  }else if(s.phase==='answer'||s.phase==='correct'){
   event(s,'answer_timeout',at,{q:s.pending});if(s.phase==='answer')s.penalties++;publish(s,s.pending,at,'timeout');
   // Protect the *new* question for 600 ms from the actual timeout detection.
   // The 12-second deadline itself is unchanged.
   if(s.phase==='answer')s.inputLockUntil=now+HOST_TIMEOUT_GUARD_MS;
  }else if(s.phase==='final'){event(s,'guess_timeout',at);finish(s,at,'time_limit',earned(s)-s.penalties)}
  else throw Error('Unknown phase');
 }
 return s;
}
export function move(s,action,value,now=Date.now()){
 const before=s.phase,started=s.phaseStarted;tick(s,now);
 if(s.phase==='done'||hostInputLocked(s,now)||(action!=='guess'&&(before!==s.phase||started!==s.phaseStarted)))return false;
 if(action==='ask'&&s.role==='detective'&&s.phase==='ask'&&unasked(s).includes(value)){event(s,'ask',now,{q:value});publish(s,value,now,'computer');return true}
 if(s.role==='host'&&['answer','correct'].includes(s.phase)){
  if(action==='help'&&s.phase==='answer'&&!s.helpUsed){s.helpUsed=true;s.penalties++;event(s,'help',now,{q:s.pending});publish(s,s.pending,now,'help');return true}
  if(action==='reveal'&&s.phase==='correct'){event(s,'reveal',now,{q:s.pending});publish(s,s.pending,now,'revealed');return true}
  if(action==='answer'&&typeof value==='boolean'){
   const ok=value===truth(s,s.pending),wasCorrect=s.phase==='correct';
   event(s,wasCorrect?'correction':'answer',now,{q:s.pending,answer:value,correct:ok});
   if(ok){publish(s,s.pending,now,wasCorrect?'corrected':'correct');return true}
   s.penalties++;
   if(!wasCorrect&&!s.correctionUsed){s.correctionUsed=true;s.phase='correct';return true}
   publish(s,s.pending,now,'revealed');return true;
  }
 }
 if(action==='guess'&&canGuess(s)&&Number.isInteger(value?.card)&&value.card>=0&&value.card<s.cards.length&&['reason','luck'].includes(value.claim)&&!s.guesses.some(g=>g.card===value.card)){
  const count=candidates(s).length,practiceOnly=guessMode(s)==='practice',correct=practiceOnly?null:value.card===s.target,points=correct&&!practiceOnly?((count===1)===(value.claim==='reason')?10:5):0;
  s.guesses.push({...value,count,correct,points,practiceOnly,clueCount:s.log.length,at:now});event(s,'guess',now,{card:value.card,practiceOnly});
  // Blind practice cannot solve early or supply a truth oracle.
  if(s.phase==='final'&&(correct||s.guesses.length>=s.cards.length))finish(s,now,correct?'solved':'attempts_exhausted',points-s.penalties);
  return true;
 }
 return false;
}
export function mark(s,i,v){if(s.role!=='detective'||s.phase==='done'||!['O','X'].includes(v))return;s.undo.push({...s.marks});if(s.marks[i]===v)delete s.marks[i];else s.marks[i]=v}
export function undo(s){if(s.undo.length)s.marks=s.undo.pop()}
