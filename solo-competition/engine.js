import {DEFAULT_TIMING,validTiming} from './timing.js';
const ms=s=>s*1000;
const shuffled=(a,rng)=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
export function createRound(bank,scope,role,now=Date.now(),timing=DEFAULT_TIMING,rng=Math.random){
 if(!validTiming(timing)||!['host','detective'].includes(role))throw Error('Invalid configuration');
 const available=bank.filter(b=>b.scope===scope);if(!available.length)throw Error('No board');
 const b=available[Math.floor(rng()*available.length)],target=b.eligible[Math.floor(rng()*b.eligible.length)]-1;
 const cards=shuffled(b.cards.map((c,i)=>({card:c,truth:b.truth[i],id:i})),rng);
 const qs=shuffled(b.questions.map((q,i)=>({...q,id:i})),rng);
 let s={version:1,role,scope,boardId:b.id,cards,qs,target:cards.findIndex(c=>c.id===target),timing:{...timing},started:now,phase:'prep',phaseStarted:now,deadline:now+ms(timing.prep),roundDeadline:null,log:[],events:[],guesses:[],penalties:0,helpUsed:false,correctionUsed:false,pending:null,marks:{},undo:[],done:null};
 if(role==='detective')begin(s,now);
 return s;
}
export function candidates(s){return s.cards.map((c,i)=>i).filter(i=>s.log.every(l=>s.cards[i].truth[s.qs[l.q].id]===String(+l.answer)))}
const truth=(s,q)=>s.cards[s.target].truth[s.qs[q].id]==='1';
const unasked=s=>s.qs.map((q,i)=>i).filter(i=>!s.log.some(l=>l.q===i));
const cut=s=>s.roundDeadline-ms(s.timing.guess+s.timing.reveal);
const guessEnd=s=>s.roundDeadline-ms(s.timing.reveal);
function event(s,kind,at,extra={}){s.events.push({kind,at,elapsed:Math.max(0,at-s.phaseStarted),...extra})}
function phase(s,p,at,deadline){s.phase=p;s.phaseStarted=at;s.deadline=deadline}
function finish(s,at,reason,score){
 s.done={reason,score,elapsed:at-s.started,playElapsed:s.roundDeadline===null?0:Math.max(0,at-(s.roundDeadline-ms(s.timing.round))),candidateCount:candidates(s).length};
 phase(s,'done',at,null);
}
function final(s,at){
 if(s.role==='host'){finish(s,at,'time_limit',Math.max(0,10-s.penalties));return}
 phase(s,'final',at,guessEnd(s));
}
function next(s,at){
 if(s.role==='host'&&candidates(s).length===1){finish(s,at,'computer_solved',Math.max(0,10-s.penalties));return}
 if(!unasked(s).length||at>=cut(s)-(s.role==='host'?ms(s.timing.answer):0)){final(s,at);return}
 if(s.role==='host'){
  const cs=candidates(s);
  const best=unasked(s).map(q=>{const y=cs.filter(i=>s.cards[i].truth[s.qs[q].id]==='1').length;return {q,split:Math.max(y,cs.length-y)}}).sort((a,b)=>a.split-b.split||a.q-b.q)[0];
  s.pending=best.q;phase(s,'answer',at,Math.min(at+ms(s.timing.answer),cut(s)));
 }else phase(s,'ask',at,Math.min(at+ms(s.timing.ask),cut(s)));
}
function begin(s,at){s.roundDeadline=at+ms(s.timing.round);next(s,at)}
function publish(s,q,at,outcome){s.log.push({q,answer:truth(s,q),outcome,at});s.pending=null;next(s,at)}
export function tick(s,now=Date.now()){
 for(let guard=0;s.phase!=='done'&&s.deadline!==null&&now>=s.deadline&&guard<1000;guard++){
  const at=s.deadline;
  if(s.phase==='prep'){event(s,'prep_timeout',at);begin(s,at)}
  else if(s.phase==='ask'){event(s,'ask_timeout',at);next(s,at)}
  else if(s.phase==='answer'||s.phase==='correct'){
   event(s,'answer_timeout',at,{q:s.pending});if(s.phase==='answer')s.penalties++;publish(s,s.pending,at,'timeout');
  }else if(s.phase==='final'){event(s,'guess_timeout',at);finish(s,at,'time_limit',0)}
  else throw Error('Unknown phase');
 }
 return s;
}
export function move(s,action,value,now=Date.now()){
 const before=s.phase,started=s.phaseStarted;tick(s,now);
 if(s.phase==='done'||before!==s.phase||started!==s.phaseStarted)return false;
 if(action==='ready'&&s.phase==='prep'){event(s,'ready',now);begin(s,now);return true}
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
 if(action==='guess'&&s.role==='detective'&&['ask','final'].includes(s.phase)&&Number.isInteger(value?.card)&&value.card>=0&&value.card<s.cards.length&&['reason','luck'].includes(value.claim)&&s.guesses.length<2&&!s.guesses.some(g=>g.card===value.card)){
  const count=candidates(s).length,correct=value.card===s.target,points=correct?((count===1)===(value.claim==='reason')?10:5):0;
  s.guesses.push({...value,count,correct,points,at:now});event(s,'guess',now,{card:value.card});
  if(correct||s.guesses.length===2)finish(s,now,correct?'solved':'attempts_exhausted',points);
  return true;
 }
 return false;
}
export function mark(s,i,v){if(s.role!=='detective'||s.phase==='done'||!['O','X'].includes(v))return;s.undo.push({...s.marks});if(s.marks[i]===v)delete s.marks[i];else s.marks[i]=v}
export function undo(s){if(s.undo.length)s.marks=s.undo.pop()}
