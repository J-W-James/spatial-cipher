// Pre-pilot observational logging. Does not call or modify game actions.
export const pilotSchema='spatial-cipher-prepilot-1';
const pad=n=>String(n).padStart(2,'0');
export const markSnapshot=marks=>Array.from({length:16},(_,i)=>marks[i+1]==='O'?'O':marks[i+1]==='X'?'X':'-').join('');
const newId=()=>globalThis.crypto?.randomUUID?.()??(Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)+'-'+Math.random().toString(36).slice(2));
const qkey=(room,alias)=>'sc-pilot-1-'+room+'-'+alias;
const validEvent=e=>e&&typeof e.id==='string'&&Number.isInteger(e.match)&&typeof e.kind==='string'&&typeof e.value==='string';
export const PILOT_SEND_TIMEOUT_MS=15000;
export function createPilotQueue(storage,send,{timeoutMs=PILOT_SEND_TIMEOUT_MS}={}){
 let current=null,working=false,queue=[],dropped=0;
 function save(){if(!current)return;try{storage.setItem(current.key,JSON.stringify({queue,dropped}))}catch{}}
 function attach(room,alias){
  const key=room?.pilot_enabled&&Number.isInteger(alias)?qkey(room.id,alias):null;
  if((current?.key??null)===key)return;
  current=key?{key,room:room.id,alias}:null;queue=[];dropped=0;
  if(current)try{const data=JSON.parse(storage.getItem(key)||'null');queue=(data?.queue||[]).filter(validEvent).slice(-800);dropped=Number(data?.dropped)||0}catch{}
 }
 function add(room,g,kind,value){
  if(!room?.pilot_enabled||!current||current.room!==room.id||g.alias!==current.alias||room.status!=='running'||
     !['question','answer','correct','guess'].includes(g.phase)||g.matchNo!==room.match_no)return false;
  queue.push({id:newId(),match:g.matchNo,group:g.group,round:g.round,step:g.step,clues:g.log.length,kind,value:String(value),ms:Date.now()});
  if(queue.length>800){queue.shift();dropped++}
  save();return true;
 }
 // Retain events until acknowledged; a late response from an expired
 // request cannot erase the queue. Stable event IDs make retry safe.
 async function sendBatch(scope,batch){
  const controller=new AbortController();
  let timer;
  try{
   const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>{
    reject(new Error('Pilot upload timeout'));controller.abort();
   },timeoutMs)});
   await Promise.race([Promise.resolve().then(()=>send(scope.room,batch,controller.signal)),timeout]);
  }finally{clearTimeout(timer)}
 }
 async function flush({drain=()=>false,onProgress=()=>{}}={}){
  if(working||!current||!queue.length)return;
  const scope=current;
  working=true;
  try{
   do{
    const batch=queue.slice(0,40),ids=new Set(batch.map(e=>e.id));
    await sendBatch(scope,batch);
    if(current?.key===scope.key){queue=queue.filter(e=>!ids.has(e.id));save()}
    else{ // A room switch while sending must not erase a new queue.
     try{const data=JSON.parse(storage.getItem(scope.key)||'null');if(data){data.queue=data.queue.filter(e=>!ids.has(e.id));storage.setItem(scope.key,JSON.stringify(data))}}catch{}
    }
    try{onProgress()}catch{}
    // In active play keep the one-batch cadence; at the final page
    // drain successful batches immediately. Failure stops this pass.
   }while(current===scope&&queue.length&&drain());
  }catch{}finally{working=false}
 }
 return {attach,add,flush,status:()=>({queued:queue.length,dropped})};
}

// Calculations use canonical board rows and original question indices,
// never the displayed (shuffled) card/command number as a canonical index.
export function candidateTrace(board,log){
 let ids=Array.from({length:board?.truth?.length||0},(_,i)=>i+1),valid=true;
 return (log||[]).map((l,i)=>{
  const before=ids.length;
  const truthValid=Number.isInteger(l.q)&&l.q>=1&&typeof l.answer==='boolean'&&Array.isArray(board?.truth)&&board.truth.every(bits=>typeof bits==='string'&&bits.length>=l.q);
  if(!truthValid||!valid){valid=false;return {index:i+1,before:null,after:null}};
  ids=ids.filter(k=>board.truth[k-1][l.q-1]===String(+l.answer));
  return {index:i+1,before,after:ids.length,compatible:ids.slice()};
 });
}
export function pilotTables(data){
 if(data?.schema!==pilotSchema)throw Error('前導試行資料格式不符');
 const rounds=[],clues=[],guesses=[],host=[],tools=[],timeline=[];
 const ctx=(m,r,b)=>({session:data.session,match:m.match_no,complete:m.complete,scope:m.scope,group:r.group_no,round:r.rn,board:r.board_id,host:r.host});
 const safeQ=(b,q)=>b?.questions?.[q-1]?.text??'';
 const nkey=(m,g,r)=>[m,g,r].join(':');
 const roundMap=new Map(), serverMap=new Map();
 // An estimate only when a matching unpaused phase-start is observed.
 const latency=(events,action,phase)=>{
  if(!action)return null;
  const phases=events.filter(e=>e.kind==='phase'&&e.step===action.step&&e.phase===phase&&e.id<action.id);
  if(phases.length!==1||phases[0].detail?.paused_at)return null;
  const start=Date.parse(phases[0].at),stop=Date.parse(action.at);
  return Number.isFinite(start)&&Number.isFinite(stop)&&stop>=start?stop-start:null;
 };
 for(const e of data.serverEvents||[]){const k=nkey(e.match_no,e.group_no,e.rn);if(!serverMap.has(k))serverMap.set(k,[]);serverMap.get(k).push(e)}
 for(const m of data.matches||[]){
  for(const r of m.rounds||[]){
   const b=data.boards?.[r.board_id],c=ctx(m,r,b),g=(m.groups||[]).find(x=>x.group_no===r.group_no);
   roundMap.set(nkey(m.match_no,r.group_no,r.rn),{r,b,c,trace:candidateTrace(b,r.log)});
   const targetSlot=r.card_order?.indexOf(r.target)+1,trace=candidateTrace(b,r.log);
   const se=serverMap.get(nkey(m.match_no,r.group_no,r.rn))||[];
   const first=se.find(e=>e.kind==='phase'&&e.phase==='question');
   const last=se.find(e=>e.kind==='phase'&&e.phase==='round_end');
   const reached=!!first||r.finished||r.pending_q!=null||r.log?.length>0||r.host_events?.length>0||(m.guesses||[]).some(q=>q.group_no===r.group_no&&q.rn===r.rn);
   rounds.push({...c,group_size:g?.players?.length,ask_seconds:g?.ask_seconds,answer_seconds:g?.answer_seconds,final_seconds:g?.final_seconds,target_slot:targetSlot||null,started:reached,finished:r.finished,finish_reason:r.finish_reason,host_points:r.finished?r.host_points:null,host_penalty:r.penalty,help_used:r.help_used,correction_used:r.correction_used,published_clues:r.log?.length??0,started_at:first?.at??null,revealed_at:last?.at??null});
   const selection=new Map(se.filter(e=>e.kind==='question_selected').map(e=>[e.detail.q,e]));
   const publish=new Map(se.filter(e=>e.kind==='clue_published').map(e=>[e.detail.q,e]));
   for(const [i,l] of (r.log||[]).entries()){
    const sel=selection.get(l.q),pub=publish.get(l.q);
    clues.push({...c,clue_index:i+1,question_id:l.q,display_question:r.question_order?.indexOf(l.q)+1,question:safeQ(b,l.q),selector:l.by,answer:l.answer,outcome:l.outcome,automatic:!!l.auto,ask_penalty:l.askPenalty??0,candidates_before:trace[i]?.before,candidates_after:trace[i]?.after,selected_at:sel?.at??null,selection_latency_ms:l.auto?null:latency(se,sel,'question'),published_at:pub?.at??null});
   }
   // Host actions incl. timeout/help/correction; pair same ordered event.
   const he=se.filter(e=>e.kind==='host_event');
   for(const [i,h] of (r.host_events||[]).entries()){
    const e=he.find(e=>e.detail?.event_index===i+1),same=e?.detail?.action===h.action&&e.detail.q===h.q;
    host.push({...c,event_index:i+1,question_id:h.q,question:safeQ(b,h.q),action:h.action,actor:h.action==='ask_timeout'?h.alias:r.host,answer:h.answer??null,correct:h.correct??null,after_wrong:h.afterWrong??null,penalty:h.penalty??null,at:same?e.at:null,response_latency_ms:same&&['answer','help'].includes(h.action)?latency(se,e,'answer'):null});
   }
  }
  for(const q of m.guesses||[]){
   const found=roundMap.get(nkey(m.match_no,q.group_no,q.rn));if(!found)continue;
   guesses.push({...found.c,alias:q.alias,attempt:q.window_no,selected_slot:q.choice,canonical_card:q.choice==null?null:found.r.card_order?.[q.choice-1],claim:q.claim,correct:q.correct,practice_only:q.practice_only??null,clue_count:q.clue_count??null,candidate_count:q.candidate_count,view_candidate_count:q.claim_view_count??null,claim_grace:q.claim_grace??null,score_wave:q.score_wave??null,points:q.points,submitted_at:q.submitted_at});
  }
 }
 for(const e of data.serverEvents||[]){
  const found=roundMap.get(nkey(e.match_no,e.group_no,e.rn));
  timeline.push({session:data.session,match:e.match_no,group:e.group_no,round:e.rn,board:found?.c.board,step:e.step,phase:e.phase,kind:e.kind,alias:e.alias,at:e.at,deadline:e.deadline,question_id:e.detail?.q??null,question:found?safeQ(found.b,e.detail?.q):'',detail:JSON.stringify(e.detail)});
 }
 for(const e of data.clientEvents||[]){
  const found=roundMap.get(nkey(e.match_no,e.group_no,e.rn));const mask=e.kind==='mark'?e.value.split(':')[1]:e.kind==='undo'?e.value:null;
  const slot=found?.r.card_order?.indexOf(found.r.target)+1;
  const compatible=e.clues===0?found?.r.card_order:(found?.trace?.[e.clues-1]?.compatible??null);
  const compatibleSlots=compatible?found.r.card_order.map((card,i)=>compatible.includes(card)?i:-1).filter(i=>i!==-1):null;
  const excluded=mask&&compatibleSlots?compatibleSlots.filter(i=>mask[i]==='X').length:null;
  const kept=mask&&compatibleSlots?[...mask].filter((m,i)=>m==='O'&&!compatibleSlots.includes(i)).length:null;
  tools.push({session:data.session,match:e.match_no,group:e.group_no,round:e.rn,board:found?.c.board,alias:e.alias,role:found?(found.r.host===e.alias?'host':'detective'):null,step:e.step,clues:e.clues,kind:e.kind,value:e.value,marked_out:mask?[...mask].filter(x=>x==='X').length:null,marked_keep:mask?[...mask].filter(x=>x==='O').length:null,target_mark:mask&&slot?mask[slot-1]:null,excluded_compatible:excluded,kept_incompatible:kept,client_ms:e.client_ms,received_at:e.received_at,event_id:e.event_id});
 }
 return {rounds,clues,guesses,host,tools,timeline};
}
export function csv(rows,columns){
 const ks=columns??[...new Set(rows.flatMap(Object.keys))];
 const cell=v=>{if(v===null||v===undefined)return '""';let s=String(v);if(typeof v==='string'&&/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};
 return '\ufeff'+ks.map(cell).join(',')+'\r\n'+rows.map(r=>ks.map(k=>cell(r[k])).join(',')).join('\r\n');
}
// Stable column order even when the table has no records.
const roundContext='session match complete scope group round board host';
export const pilotColumns=Object.freeze(Object.fromEntries(Object.entries({
 rounds:roundContext+' group_size ask_seconds answer_seconds final_seconds target_slot started finished finish_reason host_points host_penalty help_used correction_used published_clues started_at revealed_at',
 clues:roundContext+' clue_index question_id display_question question selector answer outcome automatic ask_penalty candidates_before candidates_after selected_at selection_latency_ms published_at',
 host:roundContext+' event_index question_id question action actor answer correct after_wrong penalty at response_latency_ms',
 guesses:roundContext+' alias attempt selected_slot canonical_card claim correct practice_only clue_count candidate_count view_candidate_count claim_grace score_wave points submitted_at',
 tools:'session match group round board alias role step clues kind value marked_out marked_keep target_mark excluded_compatible kept_incompatible client_ms received_at event_id',
 timeline:'session match group round board step phase kind alias at deadline question_id question detail'
}).map(([name,fields])=>[name,Object.freeze(fields.split(' '))])));
// Only CSV presentation changes; JSON, queue and database still use O/X/-.
export function pilotCSV(data,format){
 if(!Object.hasOwn(pilotColumns,format))throw Error('未知的 CSV 格式');
 const rows=pilotTables(data)[format];
 const output=format==='tools'?rows.map(row=>{
  const mask=row.kind==='undo'&&/^[OX-]{16}$/.test(row.value)
   ||row.kind==='mark'&&/^(0[1-9]|1[0-6]):[OX-]{16}$/.test(row.value);
  return {...row,value:mask?row.value.replaceAll('-','.'):row.value,
   target_mark:row.target_mark==='-'?'.':row.target_mark};
 }):rows;
 return csv(output,pilotColumns[format]);
}
export const pilotOptions=[['json','完整原始資料（JSON）'],['rounds','回合摘要'],['clues','逐題線索與候選卡'],['host','主持人作答歷程'],['guesses','猜答歷程'],['tools','工具操作紀錄'],['timeline','伺服器事件時間軸']];
