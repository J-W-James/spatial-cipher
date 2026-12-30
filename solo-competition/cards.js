import {endpoints,lattice,intersection} from './geometry.js';
const primary=[[-38.713166412352855,30.038154842291416,0.0],[12.867053893779422,16.583055824896228,-44.27687189785268]];
// Alternate fixed oblique azimuth 68°, elevation 54°. Selected by evaluate_views.py.
const a=68*Math.PI/180,e=54*Math.PI/180,scale=Math.hypot(...primary[0]);
const alternate=[[-scale*Math.cos(a),scale*Math.sin(a),0],[scale*Math.sin(a)*Math.sin(e),scale*Math.cos(a)*Math.sin(e),-scale*Math.cos(e)]];
export function cardProject(p,view=0){
 const m=view?alternate:primary;
 return [166+p.reduce((s,x,i)=>s+x*m[0][i],0),174+p.reduce((s,x,i)=>s+x*m[1][i],0)]
}
const f=n=>Number(n.toFixed(3)),xy=p=>p.map(f).join(','),
 add=(p,u,t=1)=>p.map((x,i)=>x+t*u[i]),unit=(a,b)=>{const l=Math.hypot(b[0]-a[0],b[1]-a[1]);return [(b[0]-a[0])/l,(b[1]-a[1])/l]};
const line=(a,b,col,w=1,dash='')=>'<line x1="'+f(a[0])+'" y1="'+f(a[1])+'" x2="'+f(b[0])+'" y2="'+f(b[1])+'" stroke="'+col+'" stroke-width="'+w+'" stroke-linecap="round"'+(dash?' stroke-dasharray="'+dash+'"':'')+'/> ';
const dot=(p,r,col)=>'<circle cx="'+f(p[0])+'" cy="'+f(p[1])+'" r="'+r+'" fill="'+col+'"/>';
function head(a,b,col,l=8){const u=unit(a,b),mid=add(b,u,-l),v=[-u[1],u[0]];return '<polygon points="'+xy(b)+' '+xy(add(mid,v,3.8))+' '+xy(add(mid,v,-3.8))+'" fill="'+col+'"/>';}
const text=(p,t,size=12,italic=false)=>'<text x="'+f(p[0])+'" y="'+f(p[1])+'" text-anchor="middle" dominant-baseline="central" font-family="'+(italic?'STIX Two Math, Cambria Math, Times New Roman, serif':'Arial, sans-serif')+'" font-size="'+size+'" font-weight="700" '+(italic?'font-style="italic"':'')+' fill="#465d73" paint-order="stroke" stroke="white" stroke-width="2.8">'+t+'</text>';
const all=Array.from({length:64},(_,i)=>[Math.floor(i/16),Math.floor(i/4)%4,i%4]);
export function drawSoloCard(card,view=0,annotate=false){
 const P=p=>cardProject(p,view),colors=['#dc3b44','#2563ce'];
 // Fit all cube corners and axis tips; preserve camera and aspect ratio, no cropping labels.
 const bounds=all.map(P).concat([[3.4,0,0],[0,3.4,0],[0,0,3.4]].map(P));
 const x0=Math.floor(Math.min(...bounds.map(v=>v[0]))-26),y0=Math.floor(Math.min(...bounds.map(v=>v[1]))-21);
 const w=Math.ceil(Math.max(...bounds.map(v=>v[0]))+26-x0),h=Math.ceil(Math.max(...bounds.map(v=>v[1]))+23-y0);
 let s='<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+[x0,y0,w,h].join(' ')+'" width="'+w+'" height="'+h+'"><rect x="'+x0+'" y="'+y0+'" width="'+w+'" height="'+h+'" fill="white"/>';
 // Same complete 4×4×4 lattice, with progressively lower visual emphasis.
 // Keep the three coordinate-plane grids legible, make opposite face grids quieter,
 // and put the 12 truly internal guide lines in a faint background layer.
 let interior='',far='',near='',outer='';
 for(let d=0;d<3;d++)for(let i=0;i<4;i++)for(let j=0;j<4;j++){
  const a=[0,0,0],k=[0,1,2].filter(x=>x!==d);a[k[0]]=i;a[k[1]]=j;const b=[...a];b[d]=3;
  const edge=[i,j].every(v=>v===0||v===3);
  if(edge)outer+=line(P(a),P(b),'#9cabb8',1.65);
  else if([i,j].every(v=>v===1||v===2))interior+=line(P(a),P(b),'#e2e9ee',.82,'10 4');
  else if(i===3||j===3)far+=line(P(a),P(b),'#ced8e0',.98,'10 4');
  else near+=line(P(a),P(b),'#9fafbd',1.3,'10 4');
 }
 s+='<g class="grid-guides">'+interior+far+near+'</g><g class="grid-edges">'+outer+'</g><g class="grid-nodes">';
 for(const p of all){
  const internal=p.every(v=>v===1||v===2);
  s+=dot(P(p),internal ? .95 : 1.20,internal?'#c9d5dd':'#8fa0ad');
 }
 s+='</g>';
 for(const l of card.lines){const [a,b]=endpoints(l).map(P);s+=line(a,b,'#ffffff',7.0)}
 const o=P([0,0,0]);
 s+=text(add(o,[-7,16]),'0',18);
 for(let k=0;k<3;k++){
  const v=[0,0,0];v[k]=3.13;s+=line(o,P(v),'#576f84',1.5)+head(o,P(v),'#576f84',6);
  for(let i=1;i<=3;i++){const a=[0,0,0];a[k]=i;const off=k===0?[4,16]:k===1?[-5,16]:[-16,0];s+=text(add(P(a),off),i,19)}
  v[k]=3.4;const off=k===0?[-6,0]:k===1?[9,0]:[0,-1];s+=text(add(P(v),off),['x','y','z'][k],22,true)
 }
 // Treat every line identically. Ordinary occlusion draws the later line above
 // the earlier one; never compute or specially decorate shared points during play.
 for(let i=0;i<card.lines.length;i++){
   const [a,b]=endpoints(card.lines[i]).map(P);
   s+=line(a,b,colors[i],4.6)+head(a,b,colors[i])+head(b,a,colors[i]);
   for(const q of lattice(card.lines[i]))s+=dot(P(q),3.6,colors[i]);
 }
 if(annotate&&card.lines.length===2){const hit=intersection(card);if(hit){const [x,y]=P(hit);s+='<circle cx="'+f(x)+'" cy="'+f(y)+'" r="6.2" fill="white" stroke="#263648" stroke-width="1.8"/>'+dot([x,y],3.2,'#263648')}}
 return s+'</svg>';
}
