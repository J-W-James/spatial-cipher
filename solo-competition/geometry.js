export const sub=(a,b)=>a.map((x,i)=>x-b[i]);
export const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
export const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export const vector=l=>Array.isArray(l.direction)?l.direction:[0,1,2].map(i=>+(i===l.direction));
export const same=(a,b)=>a.every((x,i)=>Math.abs(x-b[i])<1e-9);
const zero=v=>v.every(x=>x===0);
export function range(l){const v=vector(l);let lo=-Infinity,hi=Infinity;for(let i=0;i<3;i++)if(v[i]){let a=-l.anchor[i]/v[i],b=(3-l.anchor[i])/v[i];lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b))}return [lo,hi]}
export const point=(l,t)=>l.anchor.map((x,i)=>x+t*vector(l)[i]);
export const endpoints=l=>range(l).map(t=>point(l,t));
export const lattice=l=>{let [lo,hi]=range(l),p=[];for(let t=Math.ceil(lo);t<=hi;t++)p.push(point(l,t));return p};
// Present two distinct lattice points, avoiding both clipping endpoints whenever possible.
export function practicePoints(l){
 const ps=lattice(l);if(ps.length<2)throw new Error('line has fewer than two lattice points');
 return [ps.length>=3?ps[1]:ps[0],ps.length>=4?ps[ps.length-2]:ps.at(-1)];
}
export function intersection(card){
 const [a,b]=card.lines,u=vector(a),v=vector(b),n=cross(u,v),w=sub(b.anchor,a.anchor);
 if(zero(n)||dot(w,n)!==0)return null;
 const t=dot(cross(w,v),n)/dot(n,n);return point(a,t)
}
export const relation=c=>zero(cross(...c.lines.map(vector)))?'parallel':intersection(c)?'intersect':'skew';
