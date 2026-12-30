import {esc} from './math.js';
export const AWARDS = [
 {kind:'host',name:'金牌主持人',english:'Master Host',desc:'首次回答正確率',minimum:'至少有 3 道已公布的問答；修正、求救、逾時不算首次答對。'},
 {kind:'detective',name:'推理大師',english:'Master Detective',desc:'唯一線索局的完整推理成功率',minimum:'至少 2 個客觀線索已鎖定唯一圖卡的偵探回合；未猜中、未作答均不算成功。'},
 {kind:'question',name:'精準提問者',english:'Master Questioner',desc:'有效提問的加權分割平衡度',minimum:'至少 3 道提問當下尚有兩張以上候選卡的問題；依候選數加權。'}
];
const f=n=>Number(n||0).toLocaleString('zh-TW',{maximumFractionDigits:2});
const name=(room,a)=>room.roster?.find(p=>p.alias_id===a)?.name||'匿名玩家 '+a;
const ranks=[6,5,4,3,2,1];
const rankTimes={match:[1,4,7,10,13,16],final:[12,14,16,19,22,25]};
export function ceremonyFrame(c,now=Date.now()){
 if(!c)return null;
 const seconds=Math.max(0,(now-Date.parse(c.startedAt))/1000)||0;
 const final=c.kind==='final';
 const awardCount=final?(c.revealAll?3:[1,5,9].filter(x=>seconds>=x).length):0;
 const shown=c.revealAll?ranks: ranks.filter((n,i)=>seconds>=rankTimes[final?'final':'match'][i]);
 return {awardCount,shown,done:c.revealAll||seconds>=(final?28:19),key:[c.kind,c.matchNo,c.startedAt,+!!c.revealAll,awardCount,shown.length,c.revealAll||seconds>=(final?28:19)].join(':')};
}
function awardHTML(a,c,room,visible,featured=false){
 if(!visible)return '<div class="award-tile waiting"><span>✦</span><strong>'+a.name+'</strong><small>即將揭曉</small></div>';
 const list=c.payload.awards?.find(x=>x.kind===a.kind)?.winners||[];
 return '<div class="award-tile revealed'+(featured?' featured':'')+'"><small>'+a.english+'</small><h3>'+a.name+'</h3><p>'+a.desc+'</p>'+(list.length?'<div class="award-names">'+list.map(w=>'<div><strong>'+esc(name(room,w.alias))+'</strong><b>'+f(w.rate)+'%</b><small>'+f(w.samples)+' '+(a.kind==='detective'?'回合':'題')+' · '+f(w.numerator)+' / '+f(w.denominator)+'</small></div>').join('')+'</div>':'<p class="award-none">本次無人達獲獎條件</p>')+'</div>';
}
function rankHTML(n,c,room,shown,fresh=false){
 if(!shown)return '<div class="podium-rank rank-'+n+' waiting"><div class="rank-medal">'+n+'</div><span>待揭曉</span></div>';
 const list=(c.payload.ranks||[]).filter(r=>r.rank===n);
 return '<div class="podium-rank rank-'+n+' revealed'+(fresh?' fresh':'')+'"><div class="rank-medal">'+n+'</div>'+(list.length?'<div class="rank-names">'+list.map(r=>'<strong>'+esc(name(room,r.alias))+'</strong>').join('')+'</div><b class="podium-score">'+f(c.kind==='final'?list[0].total:list[0].normalized)+' <small>分</small></b>': '<span class="rank-empty">—</span><small>因並列或人數不足無此名次</small>')+'</div>';
}
export function ceremonyHTML(c,room,now=Date.now()){
 const frame=ceremonyFrame(c,now);if(!frame)return '';
 const final=c.kind==='final',shown=n=>frame.shown.includes(n), count=c.payload.matches||1;
 const allRanks=frame.shown.length===6;
 const focus=final&&!frame.shown.length&&!c.revealAll;
 const current=frame.done||c.revealAll?null:frame.shown.at(-1);
 const awardPanel=final?'<div class="award-grid">'+AWARDS.map((a,i)=>awardHTML(a,c,room,i<frame.awardCount,focus&&i===frame.awardCount-1)).join('')+'</div>':'';
 const stageTitle=focus?'特別獎揭曉':final?'總成績頒獎':'本場前六名';
 return '<section class="ceremony-stage'+(focus?' special-focus':'')+'" aria-label="'+(final?'總頒獎':'本場成績播報')+'"><div class="ceremony-head"><div><span class="ceremony-kicker">SPATIAL CIPHER · '+(final?'FINAL CEREMONY':'MATCH RESULTS')+'</span><h1>'+stageTitle+'</h1><p>'+esc(room.name)+' · '+(final?'已結算 '+count+' 場':'第 '+c.matchNo+' 場')+'</p></div><div class="ceremony-emblem" aria-hidden="true">◇</div></div>'+awardPanel+
 '<div class="ceremony-podium-label">'+(final?'總排名':'本場排名')+'</div><div class="ceremony-podium">'+[2,1,3].map(n=>rankHTML(n,c,room,shown(n),n===current)).join('')+'</div><div class="ceremony-lower">'+[4,5,6].map(n=>rankHTML(n,c,room,shown(n),n===current)).join('')+'</div><div class="ceremony-foot">'+(allRanks?'同分並列，名次不強制拆分。':focus?'三項特別獎依序揭曉。':'成績將依第六名至第一名逐步揭曉。')+'<span>'+ (frame.done?'公布完畢 · 等待教師指令':'播報中')+'</span></div></section>';
}
export function ceremonyControls(data,room){
 if(!data?.matchNo)return '';
 const c=data.ceremony,match=room.status==='running'&&data.allFinished,final=room.status==='ended'&&data.completed?.length>0;
 if(!match&&!final&&!c)return '';
 return '<article class="ceremony-control"><h2>頒獎與轉播</h2><p class="muted">'+(final?'總頒獎包含三項特別獎及累計前六名；未完整完成的場次不計。':'全班已完成，可公布本場前六名。播報結束不會自動開始下一場。')+'</p><div class="row">'+(match?'<button data-ceremony="show_match">'+(c?'重播本場成績':'公布本場成績')+'</button>':'')+(final?'<button data-ceremony="show_final">'+(c?'重播總頒獎':'播放總頒獎')+'</button>':'')+(c?'<button data-ceremony="skip" class="secondary">完整顯示</button><button data-ceremony="close" class="secondary">返回賽事進度</button>':'')+'</div>'+(c?'<p class="ceremony-live"><span class="live-dot"></span> 大螢幕正在顯示'+(c.kind==='final'?'總頒獎':'第 '+c.matchNo+' 場成績')+'</p>':'')+
 (final?'<details><summary>特別獎評選標準</summary>'+AWARDS.map(a=>'<p><strong>'+a.name+'</strong>：'+a.minimum+'</p>').join('')+'<p>百分比取至小數第二位，同分共同獲獎；不另加競賽分數。</p></details>':'')+'</article>';
}
