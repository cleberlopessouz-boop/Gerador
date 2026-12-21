'use strict';
// Cenários em 900 × 680 unidades. A simulação é visual e não altera medidas ou calibração.
const Mockups=(()=>{
 const W=900,H=680;
 const objects=[
  {name:'Pote',r:184,top:266,bottom:534,curve:21},
  {name:'Garrafa',r:112,top:294,bottom:561,curve:13},
  {name:'Caixa',left:188,right:591,top:0,bottom:356}
 ];
 const watercolors=[
  ['#d3ae85','#fff2da','#e2bc91','#ffe3bd'],
  ['#82958a','#dfe8d9','#a7b9a9','#dee5d2'],
  ['#bea58d','#f8f2e6','#dbcab3','#f4e5d0']
 ];
 function scene(id,quality){
  const canvas=surface(W*quality,H*quality),c=canvas.getContext('2d');
  c.scale(quality,quality);
  let seed=482;
  const random=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296};
  function grad(x,y,x2,y2,...colors){
   const g=c.createLinearGradient(x,y,x2,y2);
   colors.forEach((col,i)=>{
    if(Array.isArray(col))g.addColorStop(...col);
    else g.addColorStop(i/(colors.length-1),col);
   });
   return g;
  }
  function oval(x,y,w,h,color){
   c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2);c.fillStyle=color;c.fill();
  }
  function box(x,y,w,h,color,r=0){
   c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=color;c.fill();
  }
  function curve(d,color,line=0){
   const p=new Path2D(d);
   if(line){c.lineWidth=line;c.strokeStyle=color;c.stroke(p)}
   else{c.fillStyle=color;c.fill(p)}
  }
  function spot(x,y,w,h,ink,angle=0){
   const g=c.createRadialGradient(0,0,0,0,0,1);
   g.addColorStop(0,ink);g.addColorStop(1,ink.slice(0,7)+'00');
   c.save();c.translate(x,y);c.rotate(angle);c.scale(w,h);oval(0,0,1,1,g);c.restore();
  }
  const [wall,light,ground,edge]=watercolors[id];
  box(0,0,W,H,grad(80,-60,760,400,light,wall));
  box(0,380,W,300,grad(0,380,0,680,ground+'00',ground,edge));
  // Luz de janela em diagonal e sombras suaves das folhas junto à parede.
  for(let i=0;i<3;i++)spot(430+i*260,200,124,820,'#fffbea48',.64);
  for(let i=0;i<27;i++)
   spot(random()*340-90,random()*540-84,48+random()*85,20+random()*30,'#46443521',random()*Math.PI);
  for(let i=0;i<12000;i++){
   c.fillStyle=random()>.5?'#2712050b':'#fffaf919';
   c.fillRect(random()*W,random()*H,1+random()*1.3,1);
  }
  const base=[576,601,560][id];
  spot(552,base-13,369,75,'#371c1085',-.04);
  spot(662,base-30,331,37,'#3d250b59',-.11);
  if(id!==2)spot(457,base,217,36,'#24130cb5');
  function shine(){
   return grad(266,0,634,0,'#00000059',[.055,'#ffffff14'],[.095,'#ffebbed4'],[.13,'#fff7e646'],
    [.16,'#fff7e619'],[.28,'#fff7e600'],[.58,'#fff7e600'],[.845,'#48210b42'],[.91,'#48210b83'],[.97,'#ffebc790'],'#38170288');
  }
  if(id===0){
   // Paredes de vidro, fundo espesso, superfície do mel e reflexos curvos.
   oval(451,572,179,25,'#632b0b92');
   const jar='M296 182 H604 V200 C604 223 634 211 634 261 V550 Q634 578 602 580 Q450 610 298 580 Q266 578 266 550 V261 C266 211 296 223 296 200 Z';
   curve(jar,grad(268,0,634,0,'#806443','#f7e2b4','#fbdeb7','#bc8e55','#ffedcd','#c99969'));
   curve(jar,'#7656347a',3);
   const inner='M275 266 Q272 252 286 245 Q450 227 614 245 Q628 252 625 266 V539 Q625 562 597 565 Q450 594 303 565 Q275 562 275 539 Z';
   curve(inner,grad(275,0,625,0,'#742405','#cc6202','#f59702','#e36b00','#b34600','#7f2905','#ad4801'));
   c.save();c.clip(new Path2D(inner));
   box(270,235,360,360,grad(0,235,0,580,'#49170089','#b1460001','#ee790003','#782d01a6','#ffd6647c'));
   spot(376,446,204,172,'#ffc91cc4');
   for(let i=0;i<550;i++){
    const x=278+random()*350,y=238+random()*334,r=random()**4*2.3+.25;
    oval(x,y,r,r,'#51200048');oval(x+r*.13,y+r*.31,r*.74,r*.5,'#fff7bb89');
   }
   c.restore();
   oval(450,254,176,17,grad(0,238,0,272,'#5c2709','#cc6407','#f9a207','#f8ca65'));
   oval(450,253,170,14,grad(270,0,636,0,'#7f2905','#ea9710','#9d3801'));
   curve('M278 542 Q279 567 450 572 Q621 567 622 542','#febe4c94',3);
   curve('M271 553 Q275 587 450 590 Q625 587 629 553','#fff2cba6',3);
   curve(jar,shine());
   curve('M297 223 Q281 230 280 254 L280 515','#fff9e994',3);
   curve('M311 215 Q286 233 293 263 L293 515','#fffce678',8);
   curve('M601 217 Q622 231 622 255 L622 493','#fff8e761',3);
   for(let i=0;i<3;i++){
    const y=192+i*8;
    curve('M296 '+y+' Q450 '+(y+25)+' 604 '+y,'#4b260374',5);
    curve('M298 '+y+' Q450 '+(y+22)+' 602 '+y,'#fff6e570',1.7);
   }
   const metal=grad(279,0,623,0,'#62441c','#c8964b','#fff0ab','#d39a44','#f9cf74','#bf8639','#76501e','#d8ae67','#76501e');
   curve('M279 148 H621 V188 Q620 213 450 213 Q280 213 279 188 Z',metal);
   curve('M280 182 Q450 223 620 182','#4226069c',4);
   curve('M280 185 Q450 226 620 185','#fff2b986',2);
   for(let x=282;x<620;x+=3.4){
    const h=Math.sqrt(1-((x-450)/170)**2);
    box(x,150+21*h,1,29,'#39210935');box(x+1.1,150+21*h,.9,29,'#fff9d438');
   }
   oval(450,148,172,23,'#724713');
   oval(450,147,171.5,22,grad(304,122,540,179,'#fff5bc','#dcb160','#fff0ad'));
   oval(450,146,159,18,'#b38342');oval(450,147,157,17,metal);
   oval(450,145,151,15,grad(250,125,590,150,'#fff1b5','#d8a04d'));
  }else if(id===1){
   // Garrafa de vidro oliva com cápsula fosca, ombros curvos e base chanfrada.
   oval(452,601,109,14,'#081514a3');
   const body='M408 134 H492 V197 C492 232 562 223 562 294 V571 Q562 600 543 601 Q450 620 357 601 Q338 600 338 571 V294 C338 223 408 232 408 197 Z';
   curve(body,grad(338,0,562,0,'#353115','#60632a','#777537','#47481a','#323210','#191e0c','#0b1608','#33371b','#15170d'));
   curve(body,'#171e12ba',2.2);
   c.save();c.clip(new Path2D(body));
   box(338,133,224,474,grad(0,133,0,607,'#111703ed','#dec06830','#171b1033','#091301c6','#00060007','#09100087'));
   spot(425,208,78,91,'#d8b44b68');spot(361,554,73,65,'#f8ca511f');
   box(410,139,92,77,grad(410,0,492,0,'#111e0e4a','#f0e59d6b','#68712b05','#222509bf','#060a04dc','#f0df8d50'));
   curve('M418 146 L418 203 C418 234 358 235 358 293 L358 561','#fffec145',15);
   curve('M423 152 L423 207 C423 239 371 238 371 295 V566','#fffee142',5);
   curve('M410 218 C403 235 349 235 347 288 L347 564','#fffce88a',2);
   curve('M481 143 L481 200 C481 238 551 228 551 291 L551 532','#fffcda29',9);
   curve('M342 570 Q347 600 450 599 Q553 600 558 570','#152100bf',10);
   curve('M343 580 Q350 599 450 601 Q550 599 557 580','#eeefa977',2);
   spot(370,259,45,19,'#ffffde86',-.67);spot(492,249,55,13,'#ffffde24',.48);
   c.restore();
   const dark=grad(402,0,498,0,'#111717','#414642','#2b302e','#101614','#080c0a','#232724');
   box(402,70,96,81,dark,6);oval(450,148,48,6,dark);
   oval(450,70,47,5,'#48504b');
   for(let x=404;x<498;x+=2.8)box(x,75,1.35,54,'#00000051');
   box(402,125,96,4,grad(402,0,498,0,'#70552b','#f3df9e','#c8b066','#644a21'));
   box(402,131,96,1.6,'#090e0c');box(402,133,96,1.3,'#ffffff25');
  }else{
   // As quatro arestas da frente definem também o plano da etiqueta.
   const front='M188 180 L591 234 V607 L188 526 Z';
   const side='M591 234 L732 154 V494 L591 607 Z';
   const lid='M188 180 L346 111 L732 154 L591 234 Z';
   spot(391,569,250,21,'#43200d91',.2);
   spot(664,555,126,18,'#32160995',-.67);
   c.save();c.shadowColor='#3d230cc0';c.shadowBlur=9*quality;c.shadowOffsetY=4*quality;
   curve('M188 526 L591 607 L732 494 L347 440 Z','#3d250b77');c.restore();
   curve(front,grad(184,210,578,579,'#e7c99d','#d9b68a','#bd9567'));
   curve(side,grad(580,249,747,403,'#91653e','#ad7f55','#996b48'));
   curve(lid,grad(236,106,674,237,'#ffebc4','#ecd2a7','#dcc096'));
   c.save();c.clip(new Path2D(front+' '+side+' '+lid));
   for(let i=0;i<23800;i++){
    const x=random()*546+187,y=random()*501+110;
    c.fillStyle=random()>.54?'#582c0a15':'#fffbd42b';
    c.fillRect(x,y,random()*3.4+.5,random()*.93+.3);
   }
   c.restore();
   curve('M189 182 L590 236 V606','#fff6d887',2);
   curve('M592 234 L731 155 M592 235 V607','#6a422673',2);
   curve('M263 147 L659 195 L660 276','#7e54388c',2);
   curve('M263 149 L658 197 L659 276','#ffebc185',1.5);
   curve('M245 155 L282 139 L679 184 L679 257 L642 282 L642 205 Z','#fff1cd35');
   curve('M194 518 L588 597','#4f320e24',1);
  }
  return canvas;
 }

 // Projete em faixas de um pixel. No cilindro, a largura é medida ao longo do arco,
 // por isso a arte comprime perto das laterais. Na caixa, ela acompanha a face frontal.
 function projection(id,ratio,zoom,dx,dy){
  const obj=objects[id],r=obj.r;
  const span=r?2.93*r:obj.right-obj.left;
  const maxHeight=obj.bottom-obj.top;
  const w=Math.min(span*.94,maxHeight*.96*ratio)*zoom/140,h=w/ratio;
  const center=(span-w)*dx/200;
  const y=obj.top+(maxHeight-h)*(.5+dy/200);
  const left=center-w/2,right=center+w/2;
  const projectX=a=>r?450+r*Math.sin(a/r):obj.left+span/2+a;
  function map(x){
   if(r){
    const theta=Math.asin(Math.max(-1,Math.min(1,(x-450)/r)));
    const t=Math.cos(theta);
    return {u:(theta*r-left)/w,y:y+obj.curve*(t-.5),height:h*(.98+.03*t)};
   }
   const t=(x-obj.left)/span,k=(346+27*t)/maxHeight;
   return {u:(x-obj.left-span/2-left)/w,y:180+54*t+y*k,height:h*k};
  }
  return {left:projectX(left),right:projectX(right),map};
 }
 function decorate(canvas,project,label,{id,zoom,x,y},sheet){
  const ratio=canvas.width/W,ctx=canvas.getContext('2d');
  ctx.drawImage(project,0,0);
  const layer=sheet.getContext('2d');
  layer.clearRect(0,0,sheet.width,sheet.height);
  layer.save();layer.imageSmoothingQuality='high';
  const p=projection(id,label.width/label.height,zoom,x,y);
  const width=label.width;
  for(let px=Math.floor(p.left*ratio);px<Math.ceil(p.right*ratio);px++){
   const a=p.map(px/ratio),b=p.map((px+1)/ratio);
   const u0=Math.max(0,a.u)*width,u1=Math.min(1,b.u)*width;
   if(u1<=u0)continue;
   const top=(a.y+b.y)*ratio/2,height=(a.height+b.height)*ratio/2;
   layer.drawImage(label,u0,0,u1-u0,label.height,px,top,1,height);
  }
  layer.globalCompositeOperation='source-atop';
  const obj=objects[id],start=obj.r?450-obj.r:obj.left,end=obj.r?450+obj.r:obj.right;
  function glaze(stops){
   const g=layer.createLinearGradient(start*ratio,0,end*ratio,0);
   for(const [p,color] of stops)g.addColorStop(p,color);
   layer.fillStyle=g;layer.fillRect(0,0,sheet.width,sheet.height);
  }
  if(obj.r){
   glaze([[0,'#170d0088'],[.15,'#44250014'],[.34,'#00000000'],[.58,'#00000000'],[.9,'#1d160749'],[1,'#160f0693']]);
   glaze([[0,'#fff9e619'],[.09,'#fff9e65d'],[.13,'#fff9e626'],[.33,'#fffef712'],[.62,'#fff9f000'],[1,'#fff9f008']]);
  }else glaze([[0,'#fff9ef16'],[.45,'#fff9ef03'],[1,'#45180513']]);
  layer.restore();
  ctx.save();ctx.shadowColor='#170e074a';ctx.shadowOffsetY=1.5*ratio;ctx.shadowBlur=1.6*ratio;
  ctx.drawImage(sheet,0,0);ctx.restore();
 }
 function labelFor(project,grid,record){
  const art=project.arts[project.active],scale=1050/Math.max(grid.w,grid.h);
  const c=surface(grid.w*scale,grid.h*scale);
  paintLabel(c,grid,{...project,...formatOf(project),...Batch.forRow(art,project.batch,record,grid),guide:false},getArt(art));
  return c;
 }
 async function open(){
  if(!ready()||busy||importing)return notify('Aguarde a imagem terminar de carregar.');
  await fontsLoaded;
  if($('objectGallery')||!ready())return;
  const dialog=document.createElement('dialog');
  dialog.id='objectGallery';dialog.setAttribute('aria-labelledby','objTitle');
  const description=s.batch?'Registro '+(Batch.index+1):artName(selected());
  const field=(id,label,min,max,value)=>'<label>'+label+'<output></output><input id="'+id+'" type="range" min="'+min+
    '" max="'+max+'" value="'+value+'" aria-label="'+label+'"></label>';
  dialog.innerHTML='<div class="title"><h2 id="objTitle">Simular no objeto</h2><button autofocus aria-label="Fechar simulação">×</button></div>'+
   '<div class="obj-body"><canvas width="900" height="680"></canvas><div class="obj-tools">'+
   '<div class="segments" role="group" aria-label="Objeto">'+objects.map(o=>'<button>'+o.name+'</button>').join('')+'</div>'+
   '<p class="obj-copy"></p>'+field('objZoom','Tamanho',35,140,100)+field('objX','Horizontal',-100,100,0)+field('objY','Vertical',-100,100,0)+
   '<button class="link" id="objReset">Restaurar posição e tamanho</button>'+
   '<p role="status">Simulação ilustrativa. A posição e o tamanho aqui não alteram a impressão.</p>'+
   '<button class="primary" id="objSave">Baixar simulação em PNG</button></div></div>';
  const get=q=>dialog.querySelector(q),controls=dialog.querySelectorAll('input');
  const canvas=get('canvas'),sheet=surface(W,H),save=get('#objSave'),buttons=dialog.querySelectorAll('.segments button');
  const label=labelFor(s,L,Batch.index),name=fileName();
  const state={id:0,zoom:100,x:0,y:0};let sceneId=-1,bg,frame=0,shown=false;
  get('.obj-copy').textContent=description+' · '+fmt(L.w)+' × '+fmt(L.h)+' mm';
  function paint(){
   frame=0;
   if(sceneId!==state.id){
    bg=scene(state.id,1);sceneId=state.id;
    canvas.setAttribute('aria-label',description+' em '+objects[state.id].name.toLowerCase());
   }
   decorate(canvas,bg,label,state,sheet);
   if(!shown&&dialog.open){
    shown=true;
    globalThis.GeradorUso?.acao('simulacao');
   }
  }
  function refresh(){
   for(const [i,input] of controls.entries()){
    state[['zoom','x','y'][i]]=+input.value;
    input.style.setProperty('--p',100*(input.value-input.min)/(input.max-input.min)+'%');
    input.previousElementSibling.textContent=input.value+'%';
   }
   buttons.forEach((b,i)=>{b.classList.toggle('active',i===state.id);b.setAttribute('aria-pressed',i===state.id)});
   if(!frame)frame=requestAnimationFrame(paint);
  }
  controls.forEach(input=>input.oninput=refresh);
  buttons.forEach((b,i)=>b.onclick=()=>{state.id=i;refresh()});
  get('#objReset').onclick=()=>{
   controls.forEach(input=>input.value=input.defaultValue);refresh();
  };
  save.onclick=async()=>{
   const current={...state},ticket=LastExport.session();
   save.disabled=true;
   const out=surface(W*2,H*2),overlay=surface(W*2,H*2);
   try{
    decorate(out,scene(current.id,2),label,current,overlay);
    const blob=await new Promise(resolve=>out.toBlob(resolve,'image/png'));
    if(!blob)throw Error();
    if(dialog.open){
     download(blob,name+'-'+objects[current.id].name.toLowerCase()+'.png',ticket);
     get('[role=status]').textContent='Simulação gerada em 1.800 × 1.360 pixels.';
    }
   }catch{get('[role=status]').textContent='Não foi possível gerar a imagem. Feche outras abas e tente de novo.'}
   finally{out.width=overlay.width=1;save.disabled=false}
  };
  get('.title button').onclick=()=>dialog.close();
  dialog.onclose=()=>{
   if(frame)cancelAnimationFrame(frame);
   sheet.width=label.width=canvas.width=1;dialog.remove();
  };
  document.body.append(dialog);dialog.showModal();refresh();
 }
 return {open,scene,projection,decorate,labelFor};
})();
