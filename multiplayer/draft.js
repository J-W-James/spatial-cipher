import {drawSoloCard,cardProject} from './cards.js';
// Four independent scratch pads. Never derive a planar drawing from a space drawing.
export const DRAFT_VIEWS={space:'空間格網',xy:'投影到 xy 平面',xz:'投影到 zx 平面',yz:'投影到 yz 平面'};
export const freshDraft=()=>Object.fromEntries(Object.keys(DRAFT_VIEWS).map(v=>[v,{items:[],pending:null}]));
const axes={xy:['x','y'],xz:['x','z'],yz:['y','z']};
const color=pen=>pen?'#2563ce':'#dc3b44';
export function draftGeometry(view){
 if(view==='space'){
  const svg=drawSoloCard({lines:[]},0),box=svg.match(/viewBox="([^"]+)"/)[1].split(/\s+/).map(Number),points=[];
  for(let x=0;x<4;x++)for(let y=0;y<4;y++)for(let z=0;z<4;z++)points.push([x,y,z]);
  return {svg,box,points,project:p=>cardProject(p,0)};
 }
 const [a,b]=axes[view],box=[0,0,225,220],project=([x,y])=>[38+49*x,190-49*y],points=[];
 let svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 225 220" width="225" height="220"><rect width="225" height="220" fill="white"/>';
 for(let i=0;i<4;i++){
  const [x,y]=project([i,i]);
  svg+='<path d="M'+x+' 43V190 M38 '+y+'H185" stroke="#bdcdd7" stroke-width="1.2" fill="none"/>';
  svg+='<text x="'+x+'" y="208" font-size="13" text-anchor="middle" fill="#486171">'+i+'</text>';
  if(i)svg+='<text x="26" y="'+(y+4)+'" font-size="13" text-anchor="middle" fill="#486171">'+i+'</text>';
 }
 svg+='<path d="M38 31V190H198" stroke="#516f81" stroke-width="1.8" fill="none"/><path d="M34 36L38 29L42 36 M192 186L199 190L192 194" stroke="#516f81" stroke-width="1.8" fill="none"/><text x="210" y="195" font-size="20" font-family="Cambria Math,serif" font-style="italic" font-weight="bold" fill="#465d73" text-anchor="middle">'+a+'</text><text x="38" y="23" font-size="20" font-family="Cambria Math,serif" font-style="italic" font-weight="bold" fill="#465d73" text-anchor="middle">'+b+'</text>';
 for(let x=0;x<4;x++)for(let y=0;y<4;y++)points.push([x,y]);
 return {svg:svg+'</svg>',box,points,project};
}
export function draftCanvas(view,board,pen){
 const {svg,box:[x0,y0,w,h],points,project}=draftGeometry(view);
 const strokes=board.items.map(l=>{const a=project(l.a);
  if(!l.b)return '<circle class="sketch-mark" cx="'+a[0]+'" cy="'+a[1]+'" r="4.2" fill="'+color(l.pen)+'"/>';
  const b=project(l.b);
  return '<line class="sketch-line" x1="'+a[0]+'" y1="'+a[1]+'" x2="'+b[0]+'" y2="'+b[1]+'" stroke="'+color(l.pen)+'" stroke-width="3.8" stroke-linecap="round"/>';
 }).join('');
 const buttons=points.map((p,i)=>{const a=project(p),chosen=!!board.pending&&String(board.pending)===String(p),drawn=board.items.slice().reverse().find(l=>!l.b&&String(l.a)===String(p));
  return '<button type="button" class="sketch-point'+(chosen?' is-picked '+(pen?'blue-point':'red-point'):drawn?' is-drawn '+(drawn.pen?'blue-point':'red-point'):'')+'" data-pt="'+p.join(',')+'" data-plane="'+view+'" aria-label="'+DRAFT_VIEWS[view]+'格點 '+(i+1)+'" aria-pressed="'+chosen+'" style="left:'+((a[0]-x0)/w*100).toFixed(6)+'%;top:'+((a[1]-y0)/h*100).toFixed(6)+'%"><span aria-hidden="true"></span></button>';
 }).join('');
 return '<div class="scratch-figure"><div class="sketch-canvas '+(view==='space'?'space-canvas':'planar-canvas')+'" data-grid="'+view+'" style="--sketch-ratio:'+(w/h).toFixed(8)+';aspect-ratio:'+w+'/'+h+'">'+svg.replace('</svg>',strokes+'</svg>')+buttons+'</div></div>';
}
export function draftClick(board,p,pen,tool){
 if(tool==='point'){board.items.push({a:p,pen});board.pending=null;return}
 if(board.pending&&String(board.pending)!==String(p)){board.items.push({a:board.pending,b:p,pen});board.pending=null}
 else if(board.pending)board.pending=null;else board.pending=p;
}
