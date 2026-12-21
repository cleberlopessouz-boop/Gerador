'use strict';
// O mesmo desenho de uma etiqueta, em escala reduzida, no botão de cada arte.
const ArtThumbs=(()=>{
 const stamps=new WeakMap(),keys=new WeakMap(),pending=new Map();
 let next=1,fontsWaiting=false,fontsReady=false,scheduled=false;
 // Imagens, camadas e efeitos são substituídos pelo editor a cada alteração.
 // Identificadores fracos evitam copiar ou reter fotos de projetos anteriores.
 function key(value){
  if(!value)return 0;
  if(!keys.has(value))keys.set(value,next++);
  return keys.get(value);
 }
 function base(a,im){
  if((!a.remove&&!a.fx)||!Layers.baseVisible(a.layers))return im;
  const photo=a.fx&&Photo.cached(a,im);
  if(photo)return photo;
  const mask=a.remove&&masks.get(a.src);
  const masked=mask&&mask.tolerance===a.tolerance;
  let src=masked?mask.canvas:im;
  if(masked&&!a.fx)return src;
  // As artes fora da página atual podem não ter filtro em cache. Nesse caso
  // processe só uma amostra, sem refazer o filtro de uma foto de vários MP.
  const ratio=256/Math.max(src.width,src.height);
  if(ratio<1){
   const sample=surface(src.width*ratio,src.height*ratio);
   sample.getContext('2d').drawImage(src,0,0,sample.width,sample.height);
   src=sample;
  }
  if(a.fx)return Photo.filter(masked?{...a,remove:false}:a,src);
  return transparentEdge(src,a.tolerance);
 }
 function clear(canvas){
  stamps.delete(canvas);
  canvas.width=canvas.height=1;
  canvas.cutPaths=null;
 }
 function draw(canvas,{id,g,art,settings,im}){
  const ratio=132/Math.max(g.w,g.h);
  canvas.width=Math.max(1,Math.round(g.w*ratio));
  canvas.height=Math.max(1,Math.round(g.h*ratio));
  paintLabel(canvas,g,settings,base(art,im));
  canvas.cutPaths=null;
  canvas.classList.toggle('round',g.shape==='circle'&&g.w===g.h&&!art.sticker);
  stamps.set(canvas,id);
 }
 function takeOne(){
  scheduled=false;
  if(!pending.size)return;
  const [canvas,job]=pending.entries().next().value;
  pending.delete(canvas);
  if(canvas.isConnected){
   try{draw(canvas,job)}
   catch{clear(canvas)} // Uma miniatura indisponível não impede a edição das demais.
  }
  schedule();
 }
 function schedule(){
  if(!fontsReady||scheduled||!pending.size)return;
  scheduled=true;
  if(typeof requestIdleCallback==='function')requestIdleCallback(takeOne,{timeout:300});
  else setTimeout(takeOne,24);
 }
 function sync(list,project,grid,fonts){
  // Os botões são reaproveitados ao reordenar e trocar de projeto. Só o pedido
  // mais recente de cada linha é válido. Abas ocultas não geram miniaturas.
  pending.clear();
  if(!project||project.batch)return;
  if(!fontsWaiting){
   fontsWaiting=true;
   const start=()=>{fontsReady=true;schedule()};
   Promise.resolve(fonts).then(start,start);
  }
  function enqueue(index){
   const art=project.arts[index],canvas=list.children[index].querySelector('.artThumb');
   const assets=sourcesOf(art).map(src=>images.get(src));
   if(assets.some(im=>!im)){
    if(stamps.has(canvas))clear(canvas);
    return;
   }
   const g=tileGrid(project,grid,index),format=formatOf(project,art);
   const identity=[key(art.layers),...assets.map(key)].join(':');
   const id=[identity,key(art.fx),art.remove,art.tolerance,art.fit,art.scale,art.angle,art.dx,art.dy,art.flipX,art.flipY,art.fitRotated,
    art.sticker,g.shape,g.radius,g.w,g.h,format.bg,project.guide,project.color,project.line,project.stroke].join('|');
   const old=stamps.get(canvas);
   if(old===id)return;
   if(old&&!old.startsWith(identity+'|'))clear(canvas);
   pending.set(canvas,{id,g,art,settings:{...project,...format,...art},im:assets[0]});
  }
  enqueue(project.active);
  for(let i=0;i<project.arts.length;i++)if(i!==project.active)enqueue(i);
  schedule();
 }
 return {sync};
})();
