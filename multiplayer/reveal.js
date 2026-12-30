// Reveal only: classify the original *infinite* space lines, not their displayed projections.
import {vector,sub,cross,dot} from './geometry.js';
const zero=u=>u.every(n=>n===0);
const gcd=(a,b)=>b?gcd(b,a%b):a;
function fraction(n,d){const g=gcd(Math.abs(n),d);return {n:n/g,d:d/g}}
export function classifyRelation(card){
 const [a,b]=card.lines,u=vector(a),v=vector(b),w=sub(b.anchor,a.anchor),n=cross(u,v);
 const directionPerpendicular=dot(u,v)===0;
 if(zero(n))return {kind:zero(cross(w,u))?'coincident':'parallel',directionPerpendicular,perpendicular:false,point:null};
 if(dot(w,n)!==0)return {kind:'skew',directionPerpendicular,perpendicular:false,point:null};
 const d=dot(n,n),t=dot(cross(w,v),n);
 return {kind:'intersect',directionPerpendicular,perpendicular:directionPerpendicular,point:a.anchor.map((x,i)=>fraction(x*d+t*u[i],d))};
}
const mn=n=>'<mn>'+String(n).replace('-','−')+'</mn>';
function pointMath(p){
 const fragments=p.map(({n,d})=>d===1?mn(n):'<mfrac>'+mn(n)+mn(d)+'</mfrac>');
 return '<math aria-label="'+p.map(({n,d})=>d===1?String(n):n+'/'+d).join(', ')+'"><mrow><mo>(</mo>'+fragments.join('<mo>,</mo>')+'<mo>)</mo></mrow></math>';
}
export function relationHTML(card){
 const r=classifyRelation(card);
 let name,description,detail='';
 if(r.kind==='intersect'){
  name=r.perpendicular?'相交於一點，且互相垂直':'相交於一點，但不垂直';
  description='兩條直線共平面，恰有一個共同點。';
  detail='<p class="relation-point">交點 '+pointMath(r.point)+'</p>';
 }else if(r.kind==='parallel'){name='平行';description='兩條相異直線共平面，沒有共同點。'}
 else if(r.kind==='coincident'){name='重合';description='兩條直線具有無限多個共同點。'}
 else {name='歪斜';description='兩條直線不共平面，沒有共同點。';if(r.directionPerpendicular)detail='<p class="relation-note">兩方向向量互相垂直，但直線沒有相交，因此兩直線並不互相垂直。</p>';}
 return '<section class="relation-reveal"><small>紅、藍兩直線的空間關係</small><h3>'+name+'</h3><p>'+description+'</p>'+detail+'</section>';
}
