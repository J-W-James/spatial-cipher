import {freshGuide,guideAction,guideHTML,bindGuide} from './guide.js';
let state=freshGuide();
const app=document.getElementById('app');
function render(){
 app.innerHTML=guideHTML(state,{preview:true});
 bindGuide(app,(action,value,btn)=>{
  const next=guideAction(state,action,value);if(next===state)return;
  const changed=next.step!==state.step;state=next;render();
  if(changed)app.querySelector('.guide-title')?.focus({preventScroll:true});
  else [...app.querySelectorAll('[data-guide-action]')].find(b=>b.dataset.guideAction===btn.dataset.guideAction&&b.dataset.guideValue===btn.dataset.guideValue&&!b.disabled)?.focus({preventScroll:true});
 });
}
render();
