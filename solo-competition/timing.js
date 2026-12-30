// Two full passes; guesses run in parallel, never stop the question clock.
export const DEFAULT_TIMING=Object.freeze({ask:20,answer:12,final:30,reveal:10});
export const TIMING_FIELDS=Object.freeze([
 {key:'ask',label:'偵探選題',min:5,max:45},
 {key:'answer',label:'主持人回答（含修正）',min:5,max:45},
 {key:'reveal',label:'揭曉與換人',min:5,max:20}
]);
export const validTiming=t=>TIMING_FIELDS.every(f=>Number.isInteger(t[f.key])&&t[f.key]>=f.min&&t[f.key]<=f.max)&&t.final===30;
export const fmtTime=s=>{s=Math.max(0,Math.ceil(s));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};
export const matchMax=(t,n=5)=>n*(2*(n-1)*(t.ask+t.answer)+t.final+t.reveal);
export const timingHint=(t,m=2)=>validTiming(t)?'五人組單場最長 '+fmtTime(matchMax(t))+'；'+m+' 場最多 '+fmtTime(m*matchMax(t))+'（不含入場與頒獎）。實際答得快會提前完成。':'時間設定不合法，請檢查數值。';
