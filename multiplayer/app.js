import {config} from './config.js';
import {createPilotQueue,pilotCSV,pilotOptions} from './pilot.js';
import {renderGame} from './game-ui.js';
import {dashboardHTML,rankingCSV} from './manager-ui.js';
import {ceremonyHTML,ceremonyFrame,ceremonyControls,awardScrollOffset} from './ceremony-ui.js';
import {DEFAULT_TIMING,TIMING_FIELDS,validTiming,fmtTime,timingHint} from './timing-v05.js';
import {freshGuide,restoreGuide,guideAction,guideHTML,bindGuide,guideStorageKey} from './guide.js';
const role = new URLSearchParams(location.search).get('role') || 'player';
const app = document.querySelector('#app');
const roles = ['teacher','player','display'];
const root = location.pathname;
const link = r => root+'?role='+r;
const E = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const stateName = {lobby:'等待入場',running:'對戰進行',paused:'暫停',ended:'已結束'};
const roomKey='sc-m01-room-'+role;
let db, room, myself, channels=[], poll, pending=false, tickPending=false, connection='連線中', notice='', error='', displayURL='', generation=0;
let gameState=null, gameOverview=[], gameSeq=0, gameQueued, roomQueued, clockOffset=0, tickLast=0, scope='basic', timing={...DEFAULT_TIMING}, overviewOffset=0, tournament=null, planned=2, lastMove=0;
const rpc = async (name,args={}) => {const {data,error}=await db.rpc(name,args);if(error)throw Error(error.message);return data};
const pilot=createPilotQueue(localStorage,async(p_room,p_events,signal)=>{
 const request=db.rpc('sc_mp_pilot_ingest_v0514',{p_room,p_events});
 const {error}=await (typeof request.abortSignal==='function'?request.abortSignal(signal):request);
 if(error)throw Error(error.message);
});
let pilotFormat='json',pilotEndKey=null;
function attachPilot(){
 pilot.attach(role==='player'?room:null,myself?.alias_id);
 const endKey=role==='player'&&room?.pilot_enabled&&room.status==='ended'?room.id+':'+myself?.alias_id:null;
 if(endKey&&endKey!==pilotEndKey){pilotEndKey=endKey;void syncPilot()}
 else pilotEndKey=endKey;
}
function downloadPilot(data,format,code){
 const body=format==='json'?JSON.stringify(data,null,2):pilotCSV(data,format);
 const url=URL.createObjectURL(new Blob([body],{type:format==='json'?'application/json':'text/csv;charset=utf-8'}));
 const a=document.createElement('a');a.href=url;a.download='Spatial-Cipher-Prepilot-'+code+'-'+format+(format==='json'?'.json':'.csv');a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
const bind=(id,fn)=>{const el=document.getElementById(id);if(el)el.onclick=e=>{e.preventDefault();run(fn)}};
const BUSY_NOTICE='上一個操作尚未完成，請稍候再試。';
async function run(fn){if(pending){notice=BUSY_NOTICE;render();return}pending=true;error='';notice='';try{await fn()}catch(e){error=e.message||String(e)}finally{pending=false;if(notice===BUSY_NOTICE)notice='';render()}}
async function backgroundTick(fn){if(tickPending||pending)return;tickPending=true;const g=generation;try{await fn()}catch(e){if(g===generation){error=e.message||String(e);render()}}finally{tickPending=false}}
function errorHTML(){return (error?'<p class="error" role="alert">'+E(error)+'</p>':'')+(notice?'<p role="status">'+E(notice)+'</p>':'')}

// Local onboarding is a rehearsal, not a scored move. The only live RPC
// remains sc_mp_ready_v051 after the player deliberately presses the ready button.
const guideSessions=new Map();
const entryGuideKey='sc-m0510-entry-guide';
function readEntryGuide(){
 try{return restoreGuide(localStorage.getItem(entryGuideKey))}catch{return freshGuide()}
}
let entryGuide=role==='player'?readEntryGuide():freshGuide(),joinCode='',dbInit=null;
function setEntryGuide(state){
 entryGuide=state;
 try{localStorage.setItem(entryGuideKey,JSON.stringify(state))}catch{}
}
const teacherEntry=()=>'<a href="'+link('teacher')+'">教師賽事管理入口</a>';
function renderEntryGuide(){
 document.body.classList.add('guide-active');
 app.innerHTML=guideHTML(entryGuide,{finishLabel:'完成示範，輸入房號'})+
 '<div class="guide-lobby-exit entry-guide-footer"><span>沒有房號也可以先玩示範。</span>'+teacherEntry()+'</div>'+errorHTML();
 bindGuide(app,(action,value,source)=>{
  const before=entryGuide,next=guideAction(before,action,value);
  if(next===before)return;
  setEntryGuide(next);render();
  if(next.complete){app.querySelector('#join-title')?.focus({preventScroll:true});return}
  if(next.step!==before.step)app.querySelector('.guide-title')?.focus({preventScroll:true});
  else [...app.querySelectorAll('[data-guide-action]')].find(b=>b.dataset.guideAction===source.dataset.guideAction&&b.dataset.guideValue===source.dataset.guideValue&&!b.disabled)?.focus({preventScroll:true});
 });
}
const completedGuide=()=>({...freshGuide(),step:5,question:0,hostDone:true,hostOutcome:'correct',solved:true,complete:true});
function getGuide(room,me){
 const id=guideStorageKey(room.id,me.alias_id);
 if(!guideSessions.has(id)){let raw=null;try{raw=localStorage.getItem(id)}catch{}const remembered=raw?restoreGuide(raw):null;guideSessions.set(id,remembered??(me.guideRead===true?completedGuide():freshGuide()))}
 const state=guideSessions.get(id);if(state.complete&&!entryGuide.complete)setEntryGuide(state);
 return {id,state}
}
function setGuide(id,state){guideSessions.set(id,state);try{localStorage.setItem(id,JSON.stringify(state))}catch{}}
function renderLobbyGuide(room,me,guide){
 document.body.classList.add('guide-active');
 app.innerHTML=guideHTML(guide.state,{context:room.name+' · 你的代號：'+me.name})+'<div class="guide-lobby-exit"><span>完成示範後，按「我準備好了」才會送出準備狀態。</span><button id="guideBack" class="secondary">返回入場頁</button></div>'+errorHTML();
 bindGuide(app,(action,value,source)=>{
  if(!room||room.status!=='lobby')return;
  const next=guideAction(guide.state,action,value);
  if(next===guide.state)return;
  setGuide(guide.id,next);if(next.complete&&!entryGuide.complete)setEntryGuide(next);render();
  if(next.complete){app.querySelector('#ready')?.focus();return}
  if(next.step!==guide.state.step)app.querySelector('.guide-title')?.focus({preventScroll:true});
  else {const btn=[...app.querySelectorAll('[data-guide-action]')].find(b=>b.dataset.guideAction===source.dataset.guideAction&&b.dataset.guideValue===source.dataset.guideValue);if(btn&&!btn.disabled)btn.focus({preventScroll:true})}
 });
 bind('guideBack',async()=>detach());
}
function showCeremony(){
 const c=tournament?.ceremony;
 if(role!=='display'||!room||!c||c.matchNo!==room.match_no|| (c.kind==='match'?room.status!=='running':room.status!=='ended'))return false;
 const now=Date.now()+overviewOffset,frame=ceremonyFrame(c,now),key=room.id+':'+frame.key;
 if(app.dataset.ceremonyFrame!==key){app.dataset.ceremonyFrame=key;app.dataset.ceremonyFrameStarted=String(now);app.innerHTML=ceremonyHTML(c,room,now);}
 const elapsed=now-Number(app.dataset.ceremonyFrameStarted||now);
 for(const el of app.querySelectorAll('.award-summary-names,.award-names')){
  const max=el.scrollHeight-el.clientHeight;
  if(max>1)el.scrollTop=awardScrollOffset(max,elapsed);
 }
 document.body.classList.add('ceremony-active');
 return true
}
function render(){
 if(!db&&role!=='player')return;
 document.body.classList.add('role-'+role);
 document.body.classList.remove('guide-active');
 if(showCeremony())return;
 delete app.dataset.ceremonyFrame;delete app.dataset.ceremonyFrameStarted;document.body.classList.remove('ceremony-active');
 document.body.classList.toggle('round-active',!!(role==='player'&&room&&gameState&&room.status!=='ended'&&!['aborted','match_end','round_end'].includes(gameState.phase)));
 if(!room){
  if(role==='teacher'){
   if(!myself){app.innerHTML='<article><h1>教師賽事管理</h1><p>使用已授權的教師帳號登入。<br>如欲在班級舉辦賽事，請聯絡 J 申請教師賽事管理帳號。</p>'+errorHTML()+'<form id="login"><label for="email">電子郵件</label><input id="email" type="email" autocomplete="username" required><label for="password">密碼</label><input id="password" type="password" autocomplete="current-password" required><button>登入</button></form><a href="'+link('player')+'">返回學生入口</a></article>';
    document.querySelector('#login').onsubmit=e=>{e.preventDefault();const email=e.target.elements.namedItem("email").value,password=e.target.elements.namedItem("password").value;run(async()=>{const r=await db.auth.signInWithPassword({email,password});if(r.error)throw Error(r.error.message);myself=r.data.user;await loadRooms()})};
   }else{
    app.innerHTML='<div class="layout"><article><h1>建立教室</h1>'+errorHTML()+'<form id="create"><label for="name">班級名稱</label><input id="name" value="課堂同步測試" maxlength="80" required><label for="capacity">最多入場人數</label><input id="capacity" type="number" min="4" max="36" value="30" required><button>開房</button></form><button id="logout" class="secondary">登出教師帳號</button></article><article><h2>我的房間</h2>'+((myself.rooms||[]).map(r=>'<div class="row"><button class="secondary openRoom" data-id="'+E(r.id)+'">'+E(r.name)+' · '+E(r.code)+'</button><span>'+E(stateName[r.status])+'</span></div>').join('')||'<p class="muted">尚未開房</p>')+'</article></div>';
    document.querySelector('#create').onsubmit=e=>{e.preventDefault();const p_name=e.target.elements.namedItem("name").value,p_capacity=Number(e.target.elements.namedItem("capacity").value);run(async()=>await attach(await rpc('sc_create_room',{p_name,p_capacity})))};
    document.querySelectorAll('.openRoom').forEach(b=>b.onclick=()=>run(()=>attach(b.dataset.id)));
    bind('logout',async()=>{await db.auth.signOut();myself=null});
   }
  }else if(role==='player'){
   if(!entryGuide.complete){renderEntryGuide();return}
   app.innerHTML='<article class="join-card"><span class="guide-ready-check">✓ 已完成比賽示範</span><h1 id="join-title" tabindex="-1">加入連線對戰</h1><p>輸入老師給你的六位數房號，系統會分配一個匿名代號。</p>'+errorHTML()+'<form id="join"><label for="code">房號</label><input id="code" name="code" value="'+E(joinCode)+'" pattern="[0-9]{6}" maxlength="6" inputmode="numeric" placeholder="000000" required><button type="submit">加入教室</button></form><p class="muted">還沒有房號？等老師開房後再加入。</p><p class="muted">答對波次 10／8／6／4 分；同一線索階段答對同分。</p><div class="row join-actions"><button id="entryGuideAgain" class="secondary">重看比賽示範</button>'+teacherEntry()+'</div><p class="muted teacher-access">教師如欲辦理班級賽事，請聯絡 J 申請教師賽事管理帳號。</p></article>';
   const form=document.querySelector('#join');
   form.onsubmit=e=>{
    e.preventDefault();const p_code=e.target.elements.namedItem("code").value.trim();joinCode=p_code;
    if(!/^[0-9]{6}$/.test(p_code)||!entryGuide.complete)return;
    run(async()=>{await ensureDB();await anon();await attach(await rpc('sc_join_player',{p_code}),{fromEntry:true});joinCode=''});
   };
   bind('entryGuideAgain',async()=>{joinCode=document.getElementById('code')?.value||'';setEntryGuide(freshGuide())});
  }else app.innerHTML='<article><h1>教室轉播</h1>'+errorHTML()+'<p>請使用教師管理頁提供的專用轉播連結。</p></article>';
  return;
 }
 if(role==='player'&&gameState&&gameState.matchNo===room.match_no){
  const eventRoom=room,eventGame=gameState;
  renderGame(app,gameState,room,{send:sendMove,render,errorHTML,connection,track:(kind,value)=>pilot.add(eventRoom,eventGame,kind,value)});
  if(room.status==='ended'||gameState.phase==='aborted'){
   if(room.pilot_enabled){
    const tip=document.createElement('p');tip.id='pilot-sync-status';tip.className='muted';app.append(tip);showPilotStatus();
   }
   const b=document.createElement('button');b.className='secondary';b.textContent='返回入場頁';b.onclick=()=>run(async()=>detach());app.append(b)
  }
  updateClock();return
 }
 const roster=room.roster||[], inLobby=room.status==='lobby', isReady=p=>!!p?.ready&&(!inLobby||p.guideRead===true), ready=roster.filter(isReady).length, groups=[...new Set(roster.map(p=>p.group).filter(Boolean))].sort((a,b)=>a-b);
 const me=roster.find(p=>p.alias_id===myself?.alias_id);
 const localGuide=role==='player'&&room.status==='lobby'&&me?getGuide(room,me):null;
 if(localGuide&&!localGuide.state.complete){renderLobbyGuide(room,me,localGuide);return}
 const nameCard=p=>'<div class="person '+(isReady(p)?'ready':'')+'"><strong>'+E(p.name)+'</strong><br><small>'+E(p.bio)+' · '+(isReady(p)?'已準備':inLobby&&!p.guideRead?'尚未完成示範':'未準備')+'</small>'+(role==='teacher'&&inLobby&&!isReady(p)?'<button class="remove-unready secondary" data-alias="'+p.alias_id+'" data-revision="'+room.revision+'">移除</button>':'')+'</div>';
 const rosterHTML=groups.length?'<div class="grid">'+groups.map(g=>'<div class="group"><h3>第 '+g+' 組</h3>'+roster.filter(p=>p.group===g).map(nameCard).join('')+'</div>').join('')+'</div>':'<div class="grid">'+roster.map(nameCard).join('')+'</div>';
 const overview='<article><div class="row"><h1>'+E(room.name)+'</h1><span class="status">'+E(stateName[room.status])+'</span></div><span class="muted">'+E(connection)+'</span><div class="code">'+E(room.code)+'</div><p class="stat">'+roster.length+' / '+room.capacity+' 人入場 · '+ready+' 人準備</p><div class="progress"><div style="width:'+100*ready/room.capacity+'%"></div></div>'+errorHTML()+'</article>';
 if(role==='teacher'){
  const first=room.status==='lobby',advance=room.status==='running'&&tournament?.allFinished&&room.match_no>0&&room.match_no<room.match_limit;
  const configVisible=first||advance;
  const controls=(configVisible?'<button data-action="start" class="control" '+(first&&(ready<roster.length||roster.length<4)?'disabled':'')+'>'+(first?'鎖房並開始第 1 場':'重新分組，開始第 '+(room.match_no+1)+' 場')+'</button>':'')+
   (room.status==='running'&&!tournament?.allFinished?'<button data-action="pause" class="control secondary">暫停</button>':'')+
   (room.status==='paused'?'<button data-action="resume" class="control">繼續</button>':'')+
   (room.status!=='ended'?'<button data-action="end" class="control danger">'+(tournament?.allFinished?'結算並結束賽事':'結束賽事')+'</button>':'');
  const settings=(first?'<label for="planned">預定場數</label><select id="planned">'+[1,2,3,4].map(n=>'<option value="'+n+'" '+(planned===n?'selected':'')+'>'+n+' 場</option>').join('')+'</select>':'')+
    '<a class="guide-teacher-preview" href="./guide-preview.html" target="_blank" rel="noopener">預覽比賽示範 ↗</a><label for="scope">本場直線組合（固定 8 題）</label><select id="scope" class="room-scope">'+[['basic','基本 × 基本'],['mixed','基本 × 進階'],['advanced','進階 × 進階']].map(([v,label])=>'<option value="'+v+'" '+(scope===v?'selected':'')+'>'+label+'</option>').join('')+'</select><div class="timing-fields">'+TIMING_FIELDS.map(f=>'<label>'+f.label+'（秒）<input type="number" min="'+f.min+'" max="'+f.max+'" step="1" data-time="'+f.key+'" value="'+timing[f.key]+'"></label>').join('')+'</div><p class="muted">每位偵探輪流選題兩次；最終推理固定 30 秒。選題逾時扣 1 原始分，系統隨機代選；每輪兩次計分機會，每個線索階段限一次；練習答案揭曉時檢核，搶答不暫停提問。同一線索階段答對同分（10／8／6／4），宣告不符減半。</p><p class="muted" id="match-max">'+E(timingHint(timing,first?planned:room.match_limit))+'</p>'+(first&&ready<roster.length?'<p class="muted">尚有 '+(roster.length-ready)+' 人未完成示範或尚未按下準備。</p>':'');
  const pilotControl=first?'<div class="pilot-controls"><label class="pilot-check"><input type="checkbox" id="pilot-toggle" '+(room.pilot_enabled?'checked':'')+'> 開啟前導試行紀錄</label><small>另記錄選題、作答時間及工具使用（不收姓名、手繪內容）。須在開賽前告知學生；不影響計分。</small></div>':room.pilot_enabled?'<p class="muted">前導試行紀錄已開啟</p>':'';
  const pilotExport=room.status==='ended'&&room.pilot_enabled?'<article class="pilot-export"><h2>前導試行資料</h2><p class="muted">請學生留在結束頁，直到各自顯示「待送工具紀錄：0 筆」再離開；確認後再匯出。可重新匯出，離線資料可能不完整。</p><label for="pilot-format">資料格式</label><select id="pilot-format">'+pilotOptions.map(([v,label])=>'<option value="'+v+'" '+(pilotFormat===v?'selected':'')+'>'+label+'</option>').join('')+'</select><button id="pilot-export">匯出前導試行資料</button><small>完整 JSON 建議先保存；其他格式為分析用 CSV。</small></article>':'';
  app.innerHTML='<div class="tournament-admin"><div>'+overview+'<article><h2>賽事控制</h2>'+(configVisible?settings:'')+pilotControl+'<div class="row">'+controls+'</div><p class="muted">每組 4～5 人，每人輪流主持。每場完成才計入總分；下一場重新隨機分組。</p><div class="row"><button id="project" class="secondary">取得大螢幕連結</button><button id="back" class="secondary">返回房間清單</button>'+(tournament?.completed?.length?'<button id="csv" class="secondary">下載成績 CSV</button>':'')+'</div>'+(displayURL?'<p><a target="_blank" rel="noopener noreferrer" href="'+E(displayURL)+'">在新分頁開啟轉播</a></p><button id="copy" class="secondary">複製轉播連結</button>':'')+'</article>'+pilotExport+ceremonyControls(tournament,room)+'</div><div>'+(tournament?.matchNo?dashboardHTML(tournament,room):'<article><h2>入場名單</h2>'+rosterHTML+'</article>')+'</div></div>';
  const pilotToggle=document.querySelector('#pilot-toggle');
  if(pilotToggle)pilotToggle.onchange=()=>{const enabled=pilotToggle.checked;run(async()=>{await rpc('sc_mp_set_pilot_v0514',{p_room:room.id,p_enabled:enabled});await refresh()})};
  const pilotSelect=document.querySelector('#pilot-format');if(pilotSelect)pilotSelect.onchange=()=>pilotFormat=pilotSelect.value;
  bind('pilot-export',async()=>{const id=room.id,code=room.code,format=pilotFormat;const data=await rpc('sc_mp_pilot_export_v0514',{p_room:id});downloadPilot(data,format,code)});
  const selector=document.querySelector('#scope');if(selector)selector.onchange=()=>scope=selector.value;
  const plans=document.querySelector('#planned');if(plans)plans.onchange=()=>{planned=Number(plans.value);const hint=document.getElementById('match-max');if(hint)hint.textContent=timingHint(timing,planned)};
  document.querySelectorAll('[data-time]').forEach(x=>x.oninput=()=>{timing[x.dataset.time]=Number(x.value);const hint=document.getElementById('match-max');if(hint)hint.textContent=timingHint(timing,first?planned:room.match_limit)});
  document.querySelectorAll('.control').forEach(b=>b.onclick=()=>{const p_action=b.dataset.action;if(p_action==='end'&&!confirm(tournament?.allFinished?'結算並結束此次賽事？':'確定提前結束？未完成的場次不計入累計分。'))return;run(async()=>{if(p_action==='start'){if(!validTiming(timing))throw Error('時間設定不合法');await rpc('sc_mp_start_match_v05',{p_room:room.id,p_expected_match:room.match_no,p_matches:first?planned:room.match_limit,p_scope:scope,p_ask:timing.ask,p_answer:timing.answer,p_reveal:timing.reveal})}else{await rpc('sc_mp_control_v03',{p_room:room.id,p_match:room.match_no,p_action})}await refresh();await refreshGame()})});
  document.querySelectorAll('.remove-unready').forEach(b=>b.onclick=()=>{const p_alias=Number(b.dataset.alias),p_revision=Number(b.dataset.revision),name=roster.find(x=>x.alias_id===p_alias)?.name;if(!confirm('移除尚未準備的 '+name+'？她可以在鎖房前重新入場。'))return;run(async()=>{await rpc('sc_mp_remove_unready_v055',{p_room:room.id,p_alias,p_revision});await refresh()})});
  document.querySelectorAll('[data-ceremony]').forEach(b=>b.onclick=()=>run(async()=>{await rpc('sc_mp_ceremony_control',{p_room:room.id,p_match:room.match_no,p_action:b.dataset.ceremony});await refresh();await refreshGame()}));
  bind('project',async()=>{let token=await rpc('sc_display_token',{p_room:room.id});displayURL=new URL(link('display')+'#token='+encodeURIComponent(token),location.href).href});
  bind('copy',async()=>{await navigator.clipboard.writeText(displayURL);notice='已複製'});
  bind('csv',async()=>{const url=URL.createObjectURL(new Blob([rankingCSV(tournament,room)],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='Spatial-Cipher-'+room.code+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)});
  bind('back',async()=>{detach();await loadRooms()});
 }else if(role==='display'){
  app.innerHTML='<div class="broadcast-header"><div><span class="muted">空間解密｜賽事轉播</span><h1>'+E(room.name)+'</h1></div><div><span class="status">'+E(stateName[room.status])+'</span><strong class="broadcast-code">'+E(room.code)+'</strong></div></div>'+(tournament?.matchNo?dashboardHTML(tournament,room,{display:true}):'<article><div class="code">'+E(room.code)+'</div><p class="stat">'+roster.length+' 人入場 · '+ready+' 人準備</p><div class="broadcast-roster">'+roster.map(p=>'<span class="'+(isReady(p)?'ready':'')+'">'+E(p.name)+(isReady(p)?' ✓':'')+'</span>').join('')+'</div></article>')+errorHTML();
 }else{
  app.innerHTML=overview+'<article><h2>你的代號：'+E(me?.name??'')+'</h2><p>'+E(me?.bio??'')+'</p>'+(room.status==='lobby'&&room.pilot_enabled?'<p class="pilot-student-notice">本房間已開啟前導試行紀錄：教師將以遊戲代號分析答題、時間與工具操作，不收姓名或手繪內容。</p>':'')+(room.status==='lobby'?'<p class="muted">答對波次 10／8／6／4 分，同一線索階段答對同分；宣告不符減半。兩次計分機會，每個線索階段限一次；練習答案揭曉時檢核。</p><div class="guide-lobby-actions"><span class="guide-ready-check">✓ 已完成比賽示範</span><button id="ready" '+(!localGuide?.state.complete&&!isReady(me)?'disabled':'')+'>'+(isReady(me)?'取消準備':'我準備好了')+'</button>'+(!isReady(me)?'<button id="guideAgain" class="secondary">重看比賽示範</button>':'')+'</div>':room.status==='ended'?'<p>此次演練已結束。</p>'+(room.pilot_enabled?'<p id="pilot-sync-status" class="muted"></p>':''): '<h2>第 '+E(me?.group??'—')+' 組</h2><p>正在同步本場題組，請稍候。若一直無法載入，請通知老師。</p>')+' <button id="back" class="secondary">返回入場頁</button><p class="muted">返回不會移除已加入的名額；要重返房間請輸入原房號。</p></article>'+(groups.length?'<article><h2>同組夥伴</h2><div class="grid">'+roster.filter(p=>p.group===me?.group).map(nameCard).join('')+'</div></article>':'');
  showPilotStatus();
  bind('ready',async()=>{if(!me||room.status!=='lobby'||(!isReady(me)&&!getGuide(room,me).state.complete))return;await rpc('sc_mp_ready_v051',{p_room:room.id,p_ready:!isReady(me),p_guide_complete:getGuide(room,me).state.complete});await refresh()});
  bind('guideAgain',async()=>{if(!me||isReady(me)||room.status!=='lobby')return;setGuide(getGuide(room,me).id,freshGuide())});
  bind('back',async()=>detach());
 }
}
async function anon(){const {data,error}=await db.auth.getSession();if(error)throw Error(error.message);if(data.session){if(!data.session.user.is_anonymous)throw Error('此入口需要匿名身分');return}const r=await db.auth.signInAnonymously();if(r.error)throw Error(r.error.message)}
async function loadRooms(){myself.rooms=await rpc('sc_my_rooms')}
function detach(){generation++;gameSeq++;clearTimeout(gameQueued);clearTimeout(roomQueued);gameState=null;gameOverview=[];tournament=null;lastMove=0;for(const c of channels)db.removeChannel(c);channels=[];clearInterval(poll);room=null;attachPilot();displayURL='';localStorage.removeItem(roomKey);connection='連線中'}
async function fetchRoom(id){const {data,error}=await db.from('sc_rooms').select('*').eq('id',id).single();if(error)throw Error(error.message);return data}
function adoptRoom(next){if(room&&next.match_no!==room.match_no){gameSeq++;gameState=null;gameOverview=[];tournament=null;lastMove=0}room=next;attachPilot()}
async function refresh(){if(!room)return;const id=room.id,g=generation;let next;try{next=await fetchRoom(id)}catch(e){if(role==='player'&&g===generation&&room?.id===id){const m=await rpc('sc_my_membership',{p_room:id});if(g===generation&&room?.id===id&&!m){const k=guideStorageKey(id,myself.alias_id);guideSessions.delete(k);try{localStorage.removeItem(k)}catch{}detach();myself=null;error='老師已將你移出入場名單。若尚未開賽，可重新輸入房號加入。';render();return}}throw e}if(g===generation&&room?.id===id&&next.revision>=room.revision){adoptRoom(next);render();queueGame()}}
async function attach(id,{fromEntry=false}={}){
 const m=await rpc('sc_my_membership',{p_room:id});if(m?.role!==role)throw Error('此身分沒有房間權限');
 const snapshot=await fetchRoom(id);
 detach();myself=m;room=snapshot;attachPilot();localStorage.setItem(roomKey,id);
 if(role==='player'&&fromEntry&&entryGuide.complete&&room.status==='lobby'){
  // Copy completion into the actual room only once membership is verified.
  // No readiness RPC is sent here; the player must press ready in the lobby.
  setGuide(guideStorageKey(id,m.alias_id),entryGuide);
 }else if(role==='player'&&!entryGuide.complete&&room.roster?.find(p=>p.alias_id===m.alias_id)?.guideRead===true){
  // An existing version's server-confirmed completion also counts as prior learning.
  setEntryGuide(completedGuide());
 }
 const g=generation;
 const c=db.channel('sc-room-'+id+'-'+g).on('postgres_changes',{event:'UPDATE',schema:'public',table:'sc_rooms',filter:'id=eq.'+id},p=>{
  if(g!==generation||!room||p.new.id!==room.id)return;
  if(p.new.revision>=room.revision){clearTimeout(roomQueued);roomQueued=setTimeout(()=>{if(g===generation)refresh().catch(e=>{error=e.message;render()})},65)}
 }).on('postgres_changes',{event:'*',schema:'public',table:'sc_mp_feed',filter:'room_id=eq.'+id},()=>{if(g===generation)queueGame()}).subscribe(async status=>{
  if(g!==generation)return;connection=status==='SUBSCRIBED'?'即時同步':'重新連線中';
  if(status==='SUBSCRIBED'){try{await refresh();await refreshGame()}catch(e){error=e.message}}
  render()
 });
 channels=[c];
 poll=setInterval(async()=>{if(g!==generation)return;try{await refresh();if(g===generation&&connection==='同步失敗，請檢查網路'){connection='同步正常';render()}}catch(e){if(g===generation){connection='同步失敗，請檢查網路';render()}}},12000);
 render();await refreshGame();
}
function queueGame(){clearTimeout(gameQueued);gameQueued=setTimeout(()=>refreshGame().catch(e=>{error=e.message;render()}),80)}
async function refreshGame(){
 if(!room||room.status==='lobby')return;
 const id=room.id,g=generation,seq=++gameSeq;
 const next=await rpc(role==='player'?'sc_mp_state_v03':'sc_mp_tournament_status',{p_room:id});
 if(g!==generation||seq!==gameSeq||room?.id!==id)return;
 if(next&&next.matchNo!==room.match_no){await refresh();return}
 if(connection==='同步失敗，請檢查網路')connection='同步正常';
 if(role==='player'){
  if(next&&gameState&&next.revision<gameState.revision)return;
  gameState=next;if(next?.serverNow)clockOffset=Date.parse(next.serverNow)-Date.now()
 }else {tournament=next;gameOverview=next?.groups||[];if(next?.serverNow)overviewOffset=Date.parse(next.serverNow)-Date.now()}
 render()
}
function sendMove(a,opt={}){
 if(!gameState||gameState.matchNo!==room.match_no)return;
 if(pending){if(a!=='tick'){notice=BUSY_NOTICE;render()}return;}
 if(a!=='tick'&&Date.now()-lastMove<400)return;
 if(a!=='tick')lastMove=Date.now();
 const p_match=gameState.matchNo,p_round=gameState.round,p_step=gameState.step,p_room=room.id;
 const exec=async()=>{try{return a==='guess'?await rpc('sc_mp_guess_v055',{p_room,p_match,p_round,p_step,p_choice:opt.p_choice,p_claim:opt.p_claim}):await rpc('sc_mp_action_v03',{p_room,p_match,p_action:a,p_round,p_step,...opt})}finally{await refreshGame()}};
 if(a==='tick'){backgroundTick(exec);return}
 run(async()=>{const accepted=await exec();if(a==='guess'&&accepted===false)notice='這次猜答未被記錄（可能已逾時或換回合），未扣除猜答機會。'})
}
function updateClock(){
 if(!room)return;
 if(role==='teacher'||role==='display'){
  if(role==='display'&&showCeremony())return;
  const now=Date.now()+overviewOffset;
  for(const g of gameOverview){
   const el=document.querySelector('[data-group-clock="'+g.group+'"]');
   if(el)el.textContent=g.phase==='match_end'?'完成':room.status==='paused'?'暫停':g.deadline?fmtTime((Date.parse(g.deadline)-now)/1000):'—';
  }
  if(role==='teacher'&&room.status==='running'&&!pending&&!tickPending&&Date.now()-tickLast>1500&&gameOverview.some(g=>g.deadline&&Date.parse(g.deadline)<=now)){
   tickLast=Date.now();backgroundTick(async()=>{await rpc('sc_mp_tick_room',{p_room:room.id});await refreshGame()});
  }return
 }
 if(!gameState||!gameState.deadline)return;
 const now=room.status==='paused'&&gameState.pausedAt?Date.parse(gameState.pausedAt):Date.now()+clockOffset;
 const remain=Math.max(0,Math.ceil((Date.parse(gameState.deadline)-now)/1000));
 const roundRemain=gameState.roundDeadline?Math.max(0,Math.ceil((Date.parse(gameState.roundDeadline)-now)/1000)):null;
 for(const el of document.querySelectorAll('[data-phase-clock]')){el.textContent=room.status==='paused'?'暫停':fmtTime(remain);el.classList.toggle('urgent',room.status!=='paused'&&remain<=5)}
 for(const el of document.querySelectorAll('[data-round-clock]')){el.textContent=roundRemain===null?'—':fmtTime(roundRemain);el.classList.toggle('urgent',room.status!=='paused'&&roundRemain!==null&&roundRemain<=5)}
 if(remain===0&&room?.status==='running'&&!pending&&!tickPending&&Date.now()-tickLast>1500){tickLast=Date.now();sendMove('tick')}
}
setInterval(updateClock,250);
// Separate from the gameplay RPC/clock; never block a scored move on telemetry.
function showPilotStatus(){
 const el=document.getElementById('pilot-sync-status');if(!el)return;
 const {queued,dropped}=pilot.status();
 el.textContent=(queued?'本裝置待送工具紀錄：'+queued+' 筆。請留在此頁，待顯示 0 筆再離開。':'本裝置待送工具紀錄：0 筆，可以離開。')+(dropped?' 先前有 '+dropped+' 筆未能保留。':'');
}
async function syncPilot(){
 if(db&&role==='player'&&room?.pilot_enabled){
  await pilot.flush({drain:()=>room?.status==='ended'||gameState?.phase==='aborted',onProgress:showPilotStatus});
  showPilotStatus();
 }
}
setInterval(syncPilot,5000);
async function ensureDB(){
 if(db)return db;
 if(!dbInit)dbInit=(async()=>{
  if(!config.url||!config.publishableKey)throw Error('連線版尚未設定資料庫。目前仍可玩比賽示範，暫時不能加入房間。');
  if(!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(config.url)||!config.publishableKey.startsWith('sb_publishable_'))throw Error('請設定 Supabase Project URL 及公開 Publishable key；不可使用 Secret key。');
  const {createClient}=await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
  db=createClient(config.url,config.publishableKey,{auth:{storageKey:'sc-m01-auth-'+role,persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
  return db;
 })().catch(e=>{dbInit=null;throw e});
 return dbInit;
}
async function init(){
 if(!roles.includes(role))throw Error('不支援的入口');
 let id=null;try{id=localStorage.getItem(roomKey)}catch{}
 // New students start with the local example, with no external dependency.
 // Existing room sessions are restored first so a live match is never interrupted.
 if(role==='player'&&!id){render();return}
 try{await ensureDB()}catch(e){if(role==='player'){error=e.message;render();return}throw e}
 const {data}=await db.auth.getSession();myself=data.session?.user||null;
 if(role==='display'){
  const token=new URLSearchParams(location.hash.slice(1)).get('token');
  if(token){await anon();await attach(await rpc('sc_join_display',{p_token:token}));history.replaceState(null,'',location.pathname+location.search);return}
 }
 if(id&&data.session){try{await attach(id);return}catch(e){localStorage.removeItem(roomKey);error=e.message}}
 else if(id)localStorage.removeItem(roomKey);
 if(role==='teacher'&&myself)await loadRooms();
 render();
}
init().catch(e=>{app.innerHTML='<article><h1>目前無法連線</h1><p class="error">'+E(e.message)+'</p><a href="'+link(role)+'">返回入口</a></article>'});

document.addEventListener('click',e=>{
 const home=e.target.closest?.('a[data-home-link]');if(!home||!room||!['running','paused'].includes(room.status))return;
 const msg=role==='teacher'?'返回首頁？賽事不會因此暫停或結束，其他玩家仍可進行。請保持教師管理頁在線，以便控時。':role==='player'?'返回首頁？連線比賽不會因此暫停。重新進入連線對戰可用原本的身分同步進度。':'返回首頁？轉播將停止，賽事仍會繼續。';
 if(!window.confirm(msg))e.preventDefault();
});
