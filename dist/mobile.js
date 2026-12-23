'use strict';
// Na tela pequena, movemos os próprios comandos para preservar foco, atalhos e estado.
const MobileEditor=(()=>{
 let media,side,root,main,tray,tabs,grip,toggle,header,shade,history,drag;
 let level=1,last=1,suppress=false;
 const compact=()=>!!media?.matches;
 const filesOpen=()=>toggle.getAttribute('aria-expanded')==='true';
 function showFiles(show=true){
  if(!compact()&&show||show===filesOpen())return;
  if(!show)closeMenu();
  toggle.setAttribute('aria-expanded',String(show));
  toggle.setAttribute('aria-label',show?'Fechar menu do projeto':'Abrir projeto e baixar PDF');
  shade.hidden=!show;
  root.classList.toggle('filesOpen',show);
  main.inert=show;
  if(show)header.scrollTop=0;
  else if(header.contains(document.activeElement))toggle.focus({preventScroll:true});
 }
 // A altura inclui as abas e a área segura. Mesmo na posição alta, a arte
 // permanece visível para que os controles tenham retorno imediato.
 function stops(height,nav){
  const reserved=Math.min(222,Math.round(height*.45));
  const top=Math.max(nav,Math.min(Math.round(height*.68),height-reserved));
  const normal=Math.min(top,Math.max(266,Math.round(height*.43)));
  return [nav,normal,top];
 }
 function heights(){return stops(main.clientHeight,tabs.offsetHeight)}
 function resize(){
  if(!compact()||drag)return;
  tray.style.height=side.matches?'':heights()[level]+'px';
 }
 function controls(){
  for(const b of tabs.children){
   const on=b.dataset.tab===tab;
   active(b,on&&(!compact()||level>0));
   if(compact()){
    b.setAttribute('aria-expanded',String(on&&level>0));
    b.setAttribute('aria-controls',b.dataset.tab);
   }else{
    b.removeAttribute('aria-expanded');
    b.removeAttribute('aria-controls');
   }
  }
 }
 function setLevel(next){
  if(next)last=next;
  level=next;
  root.classList.toggle('trayClosed',!next);
  root.classList.toggle('trayTall',next===2);
  grip.setAttribute('aria-label',next===2?'Diminuir painel de edição':'Ampliar painel de edição');
  if(!next&&tray.contains(document.activeElement))tabs.querySelector('[data-tab="'+tab+'"]').focus({preventScroll:true});
  resize();controls();
 }
 function reveal(){
  if(!compact())return;
  showFiles(false);
  if(!level)setLevel(last);
 }
 function toggleTab(t){
  if(!compact()||t!==tab)return false;
  // Alternar a gaveta nunca muda o zoom nem volta ao começo dos controles.
  setLevel(level?0:last);
  return true;
 }
 function sync(){
  if(!compact()||Inspect.opened())return;
  const label=L.total+(L.total===1?' etiqueta':' etiquetas');
  txt('drawerTotal',label);
  $('distribution').classList.toggle('mixedLayout',!!s.mixed);
  const measure=mode==='sheet'?(s.size==='custom'?'':s.size+' · ')+$('dimensions').textContent:$('dimensions').textContent;
  const many=mode==='sheet'&&L.pages>1&&!L.error;
  txt('percent',zoom===1&&!many?measure:Math.round(zoom*100)+'%');
  $('percent').title=measure+' · Restaurar visualização';
  $('percent').setAttribute('aria-label','Restaurar visualização · '+measure+' · '+Math.round(zoom*100)+'%');
  controls();
 }
 function arrange(){
  drag=null;tray.classList.remove('dragging');
  showFiles(false);
  root.classList.toggle('phone',compact());
  root.classList.toggle('phoneWide',compact()&&side.matches);
  if(compact()){
   $('top').prepend(history);
   header.append($('offlineBadge'),$('info'));
   setLevel(level);
  }else{
   $('library').after(history);
   $('closeWork').before($('offlineBadge'),$('info'));
   tray.style.height='';
   root.classList.remove('trayClosed','trayTall');
   $('percent').setAttribute('aria-label','Restaurar visualização');
   $('percent').title='Restaurar visualização';
   controls();
  }
  txt('percent',Math.round(zoom*100)+'%');
  sync();requestDraw();
 }
 function init(){
  media=matchMedia('(max-width:760px), (max-width:960px) and (max-height:500px) and (orientation:landscape)');
  side=matchMedia('(min-width:560px) and (max-height:500px) and (orientation:landscape)');
  root=document.documentElement;main=document.querySelector('main');tray=main.querySelector('aside');
  tabs=$('tabs');grip=$('drawerGrip');header=$('filePanel');history=header.querySelector('.history');
  toggle=$('fileToggle');shade=$('fileShade');
  toggle.onclick=()=>showFiles(!filesOpen());
  shade.onclick=()=>showFiles(false);
  header.addEventListener('click',e=>{
   const button=e.target.closest('button');
   if(button&&button.id!=='menu')showFiles(false);
  });
  document.addEventListener('keydown',e=>{
   if(e.key!=='Escape'||!compact()||document.querySelector('dialog[open]'))return;
   if(filesOpen())showFiles(false);
   else if(level&&!e.target.matches('input,textarea,select'))setLevel(0);
  });
  grip.onpointerdown=e=>{
   if(e.button!==0||drag||side.matches)return;
   suppress=false;
   drag={id:e.pointerId,y:e.clientY,height:tray.offsetHeight,stops:heights()};
   grip.setPointerCapture(e.pointerId);
   tray.classList.add('dragging');
  };
  grip.onpointermove=e=>{
   if(drag?.id!==e.pointerId)return;
   const diff=drag.y-e.clientY;
   if(!suppress&&Math.abs(diff)<5)return;
   suppress=true;
   tray.style.height=clamp(drag.height+diff,drag.stops[0],drag.stops[2])+'px';
  };
  function release(e){
   if(drag?.id!==e.pointerId)return;
   const {stops:values}=drag;
   drag=null;tray.classList.remove('dragging');
   const h=tray.offsetHeight;
   if(suppress&&e.type==='pointerup'){
    const nearest=values.reduce((a,b)=>Math.abs(b-h)<Math.abs(a-h)?b:a);
    setLevel(values.indexOf(nearest));
   }else resize();
  }
  grip.onpointerup=grip.onpointercancel=grip.onlostpointercapture=release;
  grip.onclick=e=>{
   if(!suppress||!e.detail)setLevel(level===2?1:2);
   suppress=false;
  };
  media.addEventListener('change',arrange);
  side.addEventListener('change',arrange);
  new ResizeObserver(resize).observe(main);
  arrange();
 }
 return {init,compact,sync,reveal,toggleTab,showFiles,stops};
})();
