import {esc} from './math.js';
export const phaseName={prep:'研究中',question:'選題中',answer:'回答中',correct:'修正中',guess:'猜答中',round_end:'揭曉中',match_end:'已完成',aborted:'已中止'};
export const scopeName={basic:'基本 × 基本',mixed:'基本 × 進階',advanced:'進階 × 進階'};
const fmt=n=>Number(n||0).toLocaleString('zh-TW',{maximumFractionDigits:2});
const name=(room,a)=>room.roster?.find(p=>p.alias_id===a)?.name||'—';
export function currentRanks(groups=[]){
 const list=groups.filter(g=>g.phase==='match_end').flatMap(g=>(g.scores||[]).map(s=>({...s,group:g.group}))).sort((a,b)=>b.normalized-a.normalized||a.alias-b.alias);
 let rank=0;return list.map((s,i)=>{if(i===0||s.normalized!==list[i-1].normalized)rank=i+1;return {...s,rank}});
}
function ranksHTML(rows,room,total,display){
 if(!rows.length)return '<p class="muted">尚無'+(total?'完整場次':'已完成小組')+'的分數。</p>';
 const ranked=display?rows.filter(s=>s.rank<=6):rows;
 return '<table class="rank-table"><thead><tr><th>名次</th><th>玩家</th><th>'+ (total?'完成場數':'組別')+'</th><th>'+ (total?'累計分':'本場分')+'</th></tr></thead><tbody>'+ranked.map(s=>'<tr><td><span class="rank-num">'+s.rank+'</span></td><td>'+esc(name(room,s.alias))+'</td><td>'+(total?s.matches:'第 '+s.group+' 組')+'</td><td><b>'+fmt(total?s.total:s.normalized)+'</b></td></tr>').join('')+'</tbody></table>';
}
export function dashboardHTML(data,room,{display=false}={}){
 if(!data||!data.matchNo)return '';
 const groups=data.groups||[],done=groups.filter(g=>g.phase==='match_end').length,completed=data.completed||[],totals=data.totals||[];
 const progress=groups.map(g=>{
  const complete=g.phase==='match_end',aborted=g.phase==='aborted',finished=complete?g.total:g.phase==='prep'?0:Math.max(0,g.round-(g.phase==='round_end'?0:1));
  const members=(room.roster||[]).filter(p=>p.group===g.group);
  return '<section class="tourney-group '+(complete?'finished':aborted?'aborted':'')+'"><div class="row"><h3>第 '+g.group+' 組</h3><span class="group-phase">'+esc(phaseName[g.phase]||g.phase)+'</span></div><div class="group-progress-label"><strong>'+finished+' / '+g.total+'</strong><span data-group-clock="'+g.group+'">'+(complete?'完成':'—')+'</span></div><div class="progress"><div style="width:'+100*finished/g.total+'%"></div></div><div class="group-names">'+members.map(p=>esc(p.name)).join('・')+'</div></section>';
 }).join('');
 return '<div class="tourney-dashboard"><article><div class="row dashboard-heading"><h2>第 '+data.matchNo+' / '+data.matchLimit+' 場｜小組進度</h2><strong>'+done+' / '+groups.length+' 組完成</strong></div><div class="tourney-groups">'+progress+'</div>'+(data.allFinished?'<p class="match-complete">全班本場已完成！'+(data.matchNo===data.matchLimit?'預定賽程已完成。':'等待教師開始下一場。')+'</p>':'')+'</article><div class="dashboard-ranks"><article><h2>本場'+(display?'前六名':'排名')+'</h2><p class="muted">'+(data.allFinished?'本場已結算':'暫列已完成小組，不代表全班最終名次')+'</p>'+ranksHTML(currentRanks(groups),room,false,display)+'</article><article><h2>累計'+(display?'前六名':'排名')+'</h2><p class="muted">已結算 '+completed.length+' 場 · 每場百分制加總</p>'+ranksHTML(totals,room,true,display)+'</article></div></div>';
}
export function rankingCSV(data,room){
 const history=data.completed||[];
 const quote=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
 const fields=['名次','匿名代號','完成場數','累計分',...history.flatMap(m=>['第'+m.matchNo+'場組別','主持原始分','偵探原始分（扣分後）','選題逾時扣分','第'+m.matchNo+'場百分制'])];
 const rows=(data.totals||[]).map(t=>[t.rank,name(room,t.alias),t.matches,t.total,...history.flatMap(m=>{const s=m.scores.find(s=>s.alias===t.alias);return s?[s.group,s.host,s.detective,s.askPenalty??0,s.normalized]:['','','','','']})]);
 return '\uFEFF'+[fields,...rows].map(r=>r.map(quote).join(',')).join('\r\n');
}
