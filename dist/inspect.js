'use strict';
// O diálogo reutiliza a prévia do editor e intercepta os gestos antes de chegar à arte.
const Inspect=(()=>{
 let dialog;
 const opened=()=>!!dialog?.open;
 const zoomLimit=()=>opened()?5:3;
 const midpoint=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
 const span=(a,b)=>Math.max(1,Math.hypot(a.x-b.x,a.y-b.y));
 function viewPoint(origin,from,to,ratio){
  return {x:to.x-(from.x-origin.x)*ratio,y:to.y-(from.y-origin.y)*ratio};
 }
 function init(){
  const open=$('expandWork'),work=$('work'),view=$('view'),close=$('closeWork'),preview=$('preview');
  dialog=$('expandedPreview');
  const markers=new Map();
  let original,drag;
  function start(){
   if(!markers.size){drag=null;return}
   const [a,b]=markers.values();
   drag={offset:{...offset},zoom,center:b?midpoint(a,b):a,span:b?span(a,b):1};
  }
  function move(next,from={x:0,y:0},to=from){
   const value=clamp(next,.5,zoomLimit());
   offset=viewPoint(offset,from,to,value/zoom);
   zoom=value;draw();
  }
  function draw(){
   txt('percent',Math.round(zoom*100)+'%');
   $('less').disabled=zoom<=.5;$('more').disabled=zoom>=zoomLimit();
   requestDraw();
  }
  function point(e){
   const r=view.getBoundingClientRect();
   return {x:e.clientX-r.left-r.width/2,y:e.clientY-r.top-r.height/2};
  }
  open.onclick=()=>{
   if(opened()||busy||importing||gesture||!ready())return;
   original={mode,page,zoom,offset:{...offset}};
   preview.setAttribute('aria-describedby','previewHelp');
   dialog.append(work);
   dialog.showModal();
   changeMode(mode);close.focus({preventScroll:true});
  };
  close.onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{
   if(!original)return;
   markers.clear();drag=null;
   preview.removeAttribute('aria-describedby');
   $('previewAnchor').after(work);
   ({mode,page,zoom,offset}=original);original=null;
   sync();open.focus({preventScroll:true});
  });
  view.addEventListener('pointerdown',e=>{
   if(!opened())return;
   e.preventDefault();e.stopPropagation();
   if(e.button!==0||markers.size>=2)return;
   view.setPointerCapture(e.pointerId);
   markers.set(e.pointerId,point(e));start();
  },true);
  view.addEventListener('pointermove',e=>{
   if(!opened()||!drag||!markers.has(e.pointerId))return;
   e.stopPropagation();markers.set(e.pointerId,point(e));
   const [a,b]=markers.values();
   const center=b?midpoint(a,b):a;
   zoom=clamp(drag.zoom*(b?span(a,b)/drag.span:1),.5,zoomLimit());
   offset=viewPoint(drag.offset,drag.center,center,zoom/drag.zoom);
   draw();
  },true);
  for(const event of ['pointerup','pointercancel','lostpointercapture']){
   view.addEventListener(event,e=>{
    if(!opened())return;
    e.stopPropagation();
    if(markers.delete(e.pointerId))start();
   },true);
  }
  view.addEventListener('wheel',e=>{
   if(!opened()||e.ctrlKey||e.metaKey||!e.deltaY)return;
   e.preventDefault();move(zoom+(e.deltaY<0?.25:-.25),point(e));
  },{passive:false});
  dialog.addEventListener('keydown',e=>{
   if(e.altKey||e.ctrlKey||e.metaKey)return;
   const keys=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','+','-','=','0','PageUp','PageDown'];
   if(!keys.includes(e.key))return;
   e.preventDefault();
   if(e.key==='0')return changeMode(mode);
   if(e.key==='PageDown'||e.key==='PageUp'){
    if(mode==='sheet')$(e.key==='PageDown'?'next':'prev').click();
    return;
   }
   if('+=-'.includes(e.key))return move(zoom+(e.key==='-'?-.25:.25));
   const d=e.shiftKey?100:36;
   const delta={ArrowUp:[0,d],ArrowDown:[0,-d],ArrowLeft:[d,0],ArrowRight:[-d,0]}[e.key];
   offset={x:offset.x+delta[0],y:offset.y+delta[1]};draw();
  });
 }
 return {init,opened,zoomLimit,viewPoint};
})();
