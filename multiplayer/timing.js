// Shared defaults used by both multiplayer and standalone Solo competition.
export const DEFAULT_TIMING=Object.freeze({prep:60,ask:20,answer:12,guess:10,round:120,reveal:10});
export const TIMING_FIELDS=Object.freeze([
 {key:'prep',label:'全員研究',min:10,max:180},
 {key:'ask',label:'偵探選題',min:5,max:45},
 {key:'answer',label:'主持人回答（含修正）',min:5,max:45},
 {key:'guess',label:'同步猜答',min:5,max:20},
 {key:'round',label:'每位主持人回合總上限',min:60,max:240},
 {key:'reveal',label:'揭曉與換人',min:5,max:20}
]);
export function validTiming(t){return TIMING_FIELDS.every(f=>Number.isInteger(t[f.key])&&t[f.key]>=f.min&&t[f.key]<=f.max)&&t.round>=t.ask+t.answer+t.guess+t.reveal}
export const fmtTime=s=>{s=Math.max(0,Math.ceil(s));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};
export const matchMax=(t,n=5)=>t.prep+n*t.round;
