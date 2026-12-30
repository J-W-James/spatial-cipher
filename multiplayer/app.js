import {config} from './config.js';
const role = new URLSearchParams(location.search).get('role') || 'player';
const app = document.querySelector('#app');
const roles = ['teacher','player','display'];
const root = location.pathname;
const link = r => root+'?role='+r;
const E = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const stateName = {lobby:'等待入場',running:'分組完成',paused:'暫停',ended:'已結束'};
const roomKey='sc-m01-room-'+role;
let db, room, myself, channels=[], poll, pending=false, connection='連線中', notice='', error='', displayURL='', generation=0;
const rpc = async (name,args={}) => {const {data,error}=await db.rpc(name,args);if(error)throw Error(error.message);return data};
const bind=(id,fn)=>{const el=document.getElementById(id);if(el)el.onclick=e=>{e.preventDefault();run(fn)}};
async function run(fn){if(pending)return;pending=true;error='';notice='';try{await fn()}catch(e){error=e.message||String(e)}finally{pending=false;render()}}
function errorHTML(){return (error?'<p class="error" role="alert">'+E(error)+'</p>':'')+(notice?'<p role="status">'+E(notice)+'</p>':'')}
function render(){
 if(!db)return;
 if(!room){
  if(role==='teacher'){
   if(!myself){app.innerHTML='<article><h1>教師賽事管理</h1><p>使用已授權的教師帳號登入。</p>'+errorHTML()+'<form id="login"><label for="email">電子郵件</label><input id="email" type="email" autocomplete="username" required><label for="password">密碼</label><input id="password" type="password" autocomplete="current-password" required><button>登入</button></form><a href="'+link('player')+'">返回學生入口</a></article>';
    document.querySelector('#login').onsubmit=e=>{e.preventDefault();const email=e.target.elements.namedItem("email").value,password=e.target.elements.namedItem("password").value;run(async()=>{const r=await db.auth.signInWithPassword({email,password});if(r.error)throw Error(r.error.message);myself=r.data.user;await loadRooms()})};
   }else{
    app.innerHTML='<div class="layout"><article><h1>建立教室</h1>'+errorHTML()+'<form id="create"><label for="name">班級名稱</label><input id="name" value="課堂同步測試" maxlength="80" required><label for="capacity">最多入場人數</label><input id="capacity" type="number" min="4" max="36" value="30" required><button>開房</button></form><button id="logout" class="secondary">登出教師帳號</button></article><article><h2>我的房間</h2>'+((myself.rooms||[]).map(r=>'<div class="row"><button class="secondary openRoom" data-id="'+E(r.id)+'">'+E(r.name)+' · '+E(r.code)+'</button><span>'+E(stateName[r.status])+'</span></div>').join('')||'<p class="muted">尚未開房</p>')+'</article></div>';
    document.querySelector('#create').onsubmit=e=>{e.preventDefault();const p_name=e.target.elements.namedItem("name").value,p_capacity=Number(e.target.elements.namedItem("capacity").value);run(async()=>await attach(await rpc('sc_create_room',{p_name,p_capacity})))};
    document.querySelectorAll('.openRoom').forEach(b=>b.onclick=()=>run(()=>attach(b.dataset.id)));
    bind('logout',async()=>{await db.auth.signOut();myself=null});
   }
  }else if(role==='player'){
   app.innerHTML='<article><h1>加入空間解密</h1><p>輸入老師給你的六位數房號，系統會分配一個匿名代號。</p>'+errorHTML()+'<form id="join"><label for="code">房號</label><input id="code" pattern="[0-9]{6}" maxlength="6" inputmode="numeric" placeholder="000000" required><button>加入教室</button></form><a href="'+link('teacher')+'">教師管理入口</a></article>';
   document.querySelector('#join').onsubmit=e=>{e.preventDefault();let p_code=e.target.elements.namedItem("code").value.trim();run(async()=>{await anon();await attach(await rpc('sc_join_player',{p_code}))})};
  }else app.innerHTML='<article><h1>教室轉播</h1>'+errorHTML()+'<p>請使用教師管理頁提供的專用轉播連結。</p></article>';
  return;
 }
 const roster=room.roster||[], ready=roster.filter(p=>p.ready).length, groups=[...new Set(roster.map(p=>p.group).filter(Boolean))].sort((a,b)=>a-b);
 const me=roster.find(p=>p.alias_id===myself?.alias_id);
 const nameCard=p=>'<div class="person '+(p.ready?'ready':'')+'"><strong>'+E(p.name)+'</strong><br><small>'+E(p.bio)+' · '+(p.ready?'已準備':'未準備')+'</small></div>';
 const rosterHTML=groups.length?'<div class="grid">'+groups.map(g=>'<div class="group"><h3>第 '+g+' 組</h3>'+roster.filter(p=>p.group===g).map(nameCard).join('')+'</div>').join('')+'</div>':'<div class="grid">'+roster.map(nameCard).join('')+'</div>';
 const overview='<article><div class="row"><h1>'+E(room.name)+'</h1><span class="status">'+E(stateName[room.status])+'</span></div><span class="muted">'+E(connection)+'</span><div class="code">'+E(room.code)+'</div><p class="stat">'+roster.length+' / '+room.capacity+' 人入場 · '+ready+' 人準備</p><div class="progress"><div style="width:'+100*ready/room.capacity+'%"></div></div>'+errorHTML()+'</article>';
 if(role==='teacher'){
  const allowed={lobby:['start','end'],running:['pause','end'],paused:['resume','end'],ended:[]}[room.status];
  const labels={start:'鎖房並隨機分組',pause:'暫停',resume:'繼續',end:'結束房間'};
  app.innerHTML='<div class="layout"><div>'+overview+'<article><h2>賽事控制</h2><div class="row">'+allowed.map(a=>'<button data-action="'+a+'" class="control '+(a==='end'?'danger':'')+'">'+labels[a]+'</button>').join('')+'</div><p class="muted">此版只演練入場、準備、隨機 4～5 人分組與同步狀態，尚未開始答題。</p><div class="row"><button id="project" class="secondary">取得大螢幕連結</button><button id="back" class="secondary">返回房間清單</button></div>'+(displayURL?'<p><a target="_blank" rel="noopener noreferrer" href="'+E(displayURL)+'">在新分頁開啟轉播</a></p><button id="copy" class="secondary">複製轉播連結</button>':'')+'</article></div><article><h2>'+ (groups.length?'已分組':'入場名單')+'</h2>'+rosterHTML+'</article></div>';
  document.querySelectorAll('.control').forEach(b=>b.onclick=()=>{const p_action=b.dataset.action;if(p_action==='end'&&!confirm('確定結束此房間？'))return;run(async()=>{await rpc('sc_control_room',{p_room:room.id,p_action});await refresh()})});
  bind('project',async()=>{let token=await rpc('sc_display_token',{p_room:room.id});displayURL=new URL(link('display')+'#token='+encodeURIComponent(token),location.href).href});
  bind('copy',async()=>{await navigator.clipboard.writeText(displayURL);notice='已複製'});
  bind('back',async()=>{detach();await loadRooms()});
 }else if(role==='display'){
  app.innerHTML=overview+'<article><h2>'+ (groups.length?'分組名單':'入場狀態')+'</h2>'+rosterHTML+'</article>';
 }else{
  app.innerHTML=overview+'<article><h2>你的代號：'+E(me?.name??'')+'</h2><p>'+E(me?.bio??'')+'</p>'+(room.status==='lobby'?'<button id="ready">'+(me?.ready?'取消準備':'我準備好了')+'</button>':room.status==='ended'?'<p>此次演練已結束。</p>': '<h2>第 '+E(me?.group??'—')+' 組</h2><p>請等待教師指示。</p>')+' <button id="back" class="secondary">返回入場頁</button><p class="muted">返回不會移除已加入的名額；要重返房間請輸入原房號。</p></article>'+(groups.length?'<article><h2>同組夥伴</h2><div class="grid">'+roster.filter(p=>p.group===me?.group).map(nameCard).join('')+'</div></article>':'');
  bind('ready',async()=>{await rpc('sc_ready',{p_room:room.id,p_ready:!me.ready});await refresh()});
  bind('back',async()=>detach());
 }
}
async function anon(){const {data,error}=await db.auth.getSession();if(error)throw Error(error.message);if(data.session){if(!data.session.user.is_anonymous)throw Error('此入口需要匿名身分');return}const r=await db.auth.signInAnonymously();if(r.error)throw Error(r.error.message)}
async function loadRooms(){myself.rooms=await rpc('sc_my_rooms')}
function detach(){generation++;for(const c of channels)db.removeChannel(c);channels=[];clearInterval(poll);room=null;displayURL='';localStorage.removeItem(roomKey);connection='連線中'}
async function fetchRoom(id){const {data,error}=await db.from('sc_rooms').select('*').eq('id',id).single();if(error)throw Error(error.message);return data}
async function refresh(){if(!room)return;const id=room.id,g=generation;const next=await fetchRoom(id);if(g===generation&&room?.id===id&&next.revision>=room.revision){room=next;render()}}
async function attach(id){
 const m=await rpc('sc_my_membership',{p_room:id});if(m?.role!==role)throw Error('此身分沒有房間權限');
 const snapshot=await fetchRoom(id);
 detach();myself=m;room=snapshot;localStorage.setItem(roomKey,id);
 const g=generation;
 const c=db.channel('sc-room-'+id+'-'+g).on('postgres_changes',{event:'UPDATE',schema:'public',table:'sc_rooms',filter:'id=eq.'+id},p=>{
  if(g!==generation||!room||p.new.id!==room.id)return;
  if(p.new.revision>=room.revision){room=p.new;render()}
 }).subscribe(async status=>{
  if(g!==generation)return;connection=status==='SUBSCRIBED'?'即時同步':'重新連線中';
  if(status==='SUBSCRIBED'){try{await refresh()}catch(e){error=e.message}}
  render()
 });
 channels=[c];
 poll=setInterval(async()=>{if(g!==generation)return;try{await refresh()}catch(e){connection='同步失敗，請檢查網路';render()}},20000);
 render();
}
async function init(){
 if(!roles.includes(role))throw Error('不支援的入口');
 if(!config.url||!config.publishableKey){
  app.innerHTML='<article><h1>連線版準備中</h1><p>尚未設定 Supabase 專案。完成專案設定後，這裡就能開始同步演練。</p><p>目前只開放 <a href="../">Solo 單人練習</a>。</p></article>';return
 }
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(config.url)||!config.publishableKey.startsWith('sb_publishable_'))throw Error('請設定 Supabase Project URL 及公開 Publishable key；不可使用 Secret key。');
 const {createClient}=await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
 db=createClient(config.url,config.publishableKey,{auth:{storageKey:'sc-m01-auth-'+role,persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
 const {data}=await db.auth.getSession();myself=data.session?.user||null;
 if(role==='display'){
  const token=new URLSearchParams(location.hash.slice(1)).get('token');
  if(token){await anon();await attach(await rpc('sc_join_display',{p_token:token}));history.replaceState(null,'',location.pathname+location.search);return}
 }
 const id=localStorage.getItem(roomKey);
 if(id&&data.session){try{await attach(id);return}catch(e){localStorage.removeItem(roomKey);error=e.message}}
 if(role==='teacher'&&myself)await loadRooms();
 render();
}
init().catch(e=>{app.innerHTML='<article><h1>目前無法連線</h1><p class="error">'+E(e.message)+'</p><a href="'+link(role)+'">返回入口</a></article>'});
