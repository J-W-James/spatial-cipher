import {MATH} from './math-assets.js';
import {PRINT_MATH} from './print-math.js';
import {drawSoloCard} from './cards.js';
import {practicePoints} from './geometry.js';
export const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let printId=0;
function math(t,print=false){
 const k=t.replace(/\s/g,'').replace(/−/g,'-'),a=MATH[k];
 if(print&&PRINT_MATH[k])return PRINT_MATH[k].replaceAll('__PRINT_MATH_ID__','pm'+(++printId)+'-');
 if(a&&!print)return '<img class="tex" src="'+esc(a.path)+'" alt="'+esc(t)+'" style="width:'+(a.width/20)+'em">';
 return '<math aria-label="'+esc(t)+'"><mrow>'+[...t.matchAll(/[A-Za-z]+|[−-]?\d+(?:\.\d+)?|[^\s]/g)].map(([x])=>{const k=/^[A-Za-z]+$/.test(x)?'mi':/^[−-]?\d/.test(x)?'mn':'mo';return '<'+k+'>'+esc(x.replace(/^-/,'−'))+'</'+k+'>'}).join('')+'</mrow></math>';
}
export function mathText(t,print=false){
 const rx=/(?<![A-Za-z])(?:[xyz](?:\s*[+−-]\s*[xyz])?\s*=\s*(?:[xyz]|[−-]?\d+)|\(\s*(?:[xyz]|[−-]?\d+(?:\.\d+)?)\s*,\s*(?:[xyz]|[−-]?\d+(?:\.\d+)?)(?:\s*,\s*(?:[xyz]|[−-]?\d+(?:\.\d+)?))?\s*\)|xy|xz|yz|zx|[xyz])(?![A-Za-z])/g;
 let out='',i=0;for(const m of String(t??'').matchAll(rx)){out+=esc(String(t).slice(i,m.index))+math(m[0],print);i=m.index+m[0].length}return out+esc(String(t??'').slice(i));
}
export const printMathText=t=>mathText(t,true);
const picture=(card,view=0,annotate=false)=>drawSoloCard(card,view,annotate);
const mt=a=>'<mo>(</mo>'+a.map(v=>'<mn>'+esc(String(v).replace(/^-/,'−'))+'</mn>').join('<mo>,</mo>')+'<mo>)</mo>';
export const eq=card=>'<div class="eq-card">'+card.lines.map((l,i)=>'<div class="eq '+(i?'blue':'red')+'"><b>'+(i?'藍':'紅')+'</b><math><mrow>'+mt(l.anchor)+'</mrow></math><math><mrow><mo>+</mo><mi>'+(i?'s':'t')+'</mi>'+mt(l.direction)+'</mrow></math></div>').join('')+'</div>';

export const twoPoints=card=>'<div class="points-card">'+card.lines.map((l,i)=>'<div class="points-line '+(i?'blue':'red')+'"><b>'+(i?'藍線':'紅線')+'</b>'+practicePoints(l).map(a=>'<math aria-label="'+a.join(',')+'"><mrow>'+mt(a)+'</mrow></math>').join('')+'</div>').join('')+'</div>';
