'use strict';
const paperSizes={A4:[210,297],A3:[297,420],A5:[148,210],Carta:[215.9,279.4]};
const initial={name:Samples.title,file:Samples.images[0].file,src:Samples.images[0].src,fit:'contain',scale:91,angle:0,dx:0,dy:0,remove:true,tolerance:31,shape:'circle',w:28.28,h:28.28,radius:3,bg:'#ffffff',full:true,total:50,size:'A4',pw:210,ph:297,orientation:'portrait',grid:'auto',cols:5,rows:10,mx:3.5,my:3.5,gx:12.48,gy:0.8,guide:true,stroke:'solid',color:'#623a30',line:0.05};
const limits={shiftX:[-20,20,.1],shiftY:[-20,20,.1],scale:[5,400,1],angle:[-180,180,1],dx:[-500,500,0.1],dy:[-500,500,0.1],tolerance:[1,95,1],w:[5,500,.01],h:[5,500,.01],radius:[0,100,.1],total:[1,5000,1],pw:[20,500,.1],ph:[20,500,.1],cols:[1,100,1],rows:[1,100,1],mx:[0,200,.01],my:[0,200,.01],gx:[0,200,.01],gy:[0,200,.01],line:[.01,1,.01]};
Object.assign(limits,{safe:[0,10,.1],bleed:[0,10,.1],sticker:[0,5,.1]});
const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
function bounded(k,val){
 const [lo,hi,step]=limits[k];
 return +clamp(val,lo,hi).toFixed(step===1?0:2);
}
function paperChange(size,grid){
 return size==='custom'?{size,pw:grid.width,ph:grid.height}:{size};
}
// A ordem é calculada uma vez por configuração e compartilhada entre prévia e PDF.
// Cada página proporcional divide as posições restantes pelos maiores restos.
function distribution(arts,order,per,total,skip=0){
 const remaining=arts.map(a=>a.qty), ids=new Uint16Array(total);
 let cursor=0;
 const take=(i,n)=>{
  ids.fill(i,cursor,cursor+n);
  cursor+=n;
  remaining[i]-=n;
 };
 if(order==='mix'){
  while(cursor<total)remaining.forEach((n,i)=>{if(n)take(i,1)});
 }else if(order==='repeat'){
  while(cursor<total){
   const left=total-cursor, spots=Math.min(left,cursor?per:per-skip);
   const quota=remaining.map(n=>Math.floor(n*spots/left));
   const free=spots-quota.reduce((n,q)=>n+q,0);
   const ranked=remaining.map((n,i)=>({i,rest:n*spots%left}))
     .sort((a,b)=>b.rest-a.rest||a.i-b.i);
   for(let j=0;j<free;j++)quota[ranked[j].i]++;
   quota.forEach((n,i)=>take(i,n));
  }
 }else remaining.forEach((n,i)=>take(i,n));
 return ids;
}

// Mesmo contorno de outline(), com a origem no centro da etiqueta.
function outsideLabel(grid, x, y, inset=0) {
  const w = grid.w/2-inset, h = grid.h/2-inset;
  if (w<=0||h<=0) return true;
  if (grid.shape === 'circle') return (x/w)**2 + (y/h)**2 > 1 + 1e-7;
  const r = Math.max(0,(grid.radius||0)-inset);
  return Math.hypot(Math.max(0,Math.abs(x)-w+r),Math.max(0,Math.abs(y)-h+r)) > r + 1e-7;
}

function stickerScale(g,border=0){
 return 1-2*Math.min(.3,border/Math.min(g.w,g.h));
}
const formatKeys=['shape','w','h','radius','bg'];
function formatOf(s,a=s.arts?.[s.active]){
 return Object.fromEntries(formatKeys.map(k=>[k,(s.mixed?a?.format?.[k]:null)??s[k]]));
}
function tileGrid(s,grid,id){
 if(!s.mixed)return grid;
 const f=formatOf(s,s.arts[id]),w=f.w,h=f.shape==='circle'?w:f.h;
 return {...grid,w,h,bg:f.bg,shape:f.shape==='rect'?'rect':'circle',radius:Math.min(w/2,h/2,f.radius)};
}
// Divide o espaço livre em retângulos sem interseção. Cada peça leva consigo
// uma folga à direita e abaixo, compensada nas duas bordas externas da folha.
function packMixed(s,boxes,usableW,usableH,pages){
 const left=s.mx+s.shiftX,top=s.my+s.shiftY;
 const byHeight=s.packing==='rows',remaining=s.arts.map(a=>a.qty);
 const ids=boxes.map((_,i)=>i).filter(i=>remaining[i]);
 ids.sort((i,j)=>byHeight?boxes[j].h-boxes[i].h||boxes[j].w-boxes[i].w:
  boxes[j].w-boxes[i].w||boxes[j].h-boxes[i].h);
 for(const id of ids)if(boxes[id].w>usableW+1e-6||boxes[id].h>usableH+1e-6)
  return 'A arte '+(id+1)+' não cabe no papel. Revise o formato ou as margens.';
 while(remaining.some(Boolean)){
  if(pages.length>=250)return 'Limite de 250 folhas por PDF. Reduza a quantidade.';
  const free=[{x:left,y:top,w:usableW+s.gx,h:usableH+s.gy}],page=[];
  while(free.length){
   const slot=free.pop(),{x,y}=slot;
   const id=ids.find(i=>remaining[i]&&boxes[i].w+s.gx<=slot.w+1e-6&&boxes[i].h+s.gy<=slot.h+1e-6);
   if(id===undefined)continue;
   const {w,h,shape,radius}=boxes[id],dw=w+s.gx,dh=h+s.gy;
   page.push({id,x,y,w,h,shape,radius});remaining[id]--;
   const below={x,y:y+dh,w:byHeight?slot.w:dw,h:slot.h-dh};
   const right={x:x+dw,y,w:slot.w-dw,h:byHeight?dh:slot.h};
   if(byHeight)free.push(below,right);else free.push(right,below);
  }
  if(!page.length)return 'Revise as medidas do papel e das etiquetas.';
  pages.push(page);
 }
 return '';
}
// Abre uma faixa com a maior altura pendente. Ao lado de uma peça alta,
// empilha peças menores em colunas antes de passar para a faixa seguinte.
function packBands(s,boxes,usableW,usableH,pages,wide){
 const left=s.mx+s.shiftX,top=s.my+s.shiftY,remaining=s.arts.map(a=>a.qty);
 const ids=boxes.map((_,i)=>i).filter(i=>remaining[i]);
 const tall=(i,j)=>boxes[j].h-boxes[i].h||boxes[j].w-boxes[i].w;
 ids.sort(tall);
 for(const id of ids)if(boxes[id].w>usableW+1e-6||boxes[id].h>usableH+1e-6)
  return 'A arte '+(id+1)+' não cabe no papel. Revise o formato ou as margens.';
 while(remaining.some(Boolean)){
  if(pages.length>=250)return 'Limite de 250 folhas por PDF. Reduza a quantidade.';
  let y=0;
  const page=[];
  while(y<usableH){
   const first=ids.find(i=>remaining[i]&&y+boxes[i].h<=usableH+1e-6);
   if(first===undefined)break;
   const height=boxes[first].h;
   // A opção compacta prefere colunas que preenchem a altura da faixa.
   const occupied=i=>Math.min(remaining[i],Math.floor((height+s.gy+1e-6)/(boxes[i].h+s.gy)))*(boxes[i].h+s.gy);
   const order=wide?ids.slice().sort((i,j)=>occupied(j)-occupied(i)||boxes[j].w-boxes[i].w||tall(i,j)):ids;
   let x=0;
   while(x<usableW){
    const id=x===0?first:order.find(i=>remaining[i]&&boxes[i].h<=height+1e-6&&x+boxes[i].w<=usableW+1e-6);
    if(id===undefined)break;
    const {w,h,shape,radius}=boxes[id];
    for(let dy=0;remaining[id]&&dy+h<=height+1e-6;dy+=h+s.gy){
     page.push({id,x:left+x,y:top+y+dy,w,h,shape,radius});
     remaining[id]--;
    }
    x+=w+s.gx;
   }
   y+=height+s.gy;
  }
  if(!page.length)return 'Revise as medidas do papel e das etiquetas.';
  pages.push(page);
 }
 return '';
}
// Compara somente alternativas na orientação escolhida, sem rodar as artes.
// Em empate conserva uma faixa contínua de papel livre ao fim da última folha.
function compactLayout(s,width,height){
 let best,depth=Infinity;
 for(const packing of ['bands','wideBands','rows','columns','']){
  const g=mixedLayout({...s,packing},width,height);
  if(g.error){if(!best)best=g;continue}
  if(!best?.error&&best?.pages<g.pages)continue;
  const used=g.cells(g.pages-1).reduce((v,c)=>Math.max(v,c.y+c.h),0);
  if(!best||best.error||g.pages<best.pages||used<depth-1e-6){
   best=g;depth=used;
  }
 }
 return best;
}
// A distribuição em linhas na ordem da lista continua disponível para projetos antigos.
function mixedLayout(s,width,height){
 if(s.packing==='auto')return compactLayout(s,width,height);
 const total=s.arts.reduce((n,a)=>n+a.qty,0),pages=[];
 const left=s.mx+s.shiftX,top=s.my+s.shiftY;
 const usableW=width-2*s.mx,usableH=height-2*s.my;
 const result={width,height,x:left,y:top,right:s.mx-s.shiftX,bottom:s.my-s.shiftY,
  total,skip:0,staleSlots:false,cols:0,rows:0,maxC:0,maxR:0,mixed:true};
 const boxes=s.arts.map((_,i)=>tileGrid(s,result,i));
 let error='',x=0,y=0,rowH=0,current=[];
 if(!total)error='Escolha pelo menos uma etiqueta em Imagens.';
 else if(s.batch||s.skip||s.omit?.length||s.order==='repeat')error='Desative a grade mista para usar posições, repetição ou lista.';
 else if(Math.min(left,top,result.right,result.bottom)<-1e-6)error='Revise as margens e a calibração da folha mista.';
 else if(s.packing==='bands'||s.packing==='wideBands')error=packBands(s,boxes,usableW,usableH,pages,s.packing==='wideBands');
 else if(s.packing)error=packMixed(s,boxes,usableW,usableH,pages);
 else for(const id of distribution(s.arts,s.order,total,total)){
  const {w,h,shape,radius}=boxes[id];
  if(w>usableW+1e-6||h>usableH+1e-6){error='A arte '+(id+1)+' não cabe no papel. Revise o formato ou as margens.';break}
  if(x+w>usableW+1e-6){x=0;y+=rowH+s.gy;rowH=0}
  if(y+h>usableH+1e-6){
   pages.push(current);current=[];x=y=rowH=0;
   if(pages.length>=250){error='Limite de 250 folhas por PDF. Reduza a quantidade.';break}
  }
  current.push({x:left+x,y:top+y,w,h,shape,radius,id});
  x+=w+s.gx;rowH=Math.max(h,rowH);
 }
 if(current.length)pages.push(current);
 if(error)pages.length=0;
 return {...boxes[s.active],pages:pages.length,per:pages[0]?.length||0,error,cells:i=>pages[i]||[]};
}
// Só a tela principal reutiliza a geometria. Simulações e PDFs avulsos usam layout().
// O cache guarda as posições de uma única folha mista, nunca as imagens ou os textos.
function editorLayout(){
 let previous,grid;
 return project=>{
  if(!project.mixed||project.packing!=='auto'){
   previous=grid=undefined;
   return layout(project);
  }
  const p=project;
  const signature=JSON.stringify([p.size,p.pw,p.ph,p.orientation,p.mx,p.my,p.gx,p.gy,p.shiftX,p.shiftY,p.order,
   !!(p.batch||p.skip||p.omit?.length),p.arts.map(a=>{
    const f=formatOf(p,a);
    return [a.qty,f.w,f.h,f.shape,f.radius];
   })]);
  if(signature!==previous){
   grid=layout(project);
   previous=signature;
  }
  return tileGrid(project,grid,project.active);
 };
}
// Todas as posições usam milímetros. A prévia e o PDF compartilham a mesma grade.
function layout(s){
 const [a,b]=paperSizes[s.size]||[s.pw,s.ph], dims=[Math.min(a,b),Math.max(a,b)];
 const [width,height]=s.orientation==='portrait'?dims:dims.reverse();
 if(s.mixed)return mixedLayout(s,width,height);
 const w=s.w,h=s.shape==='circle'?w:s.h;
 const capacity=(page,margin,gap,size)=>Math.max(0,Math.floor((page-2*margin+gap+1e-6)/(size+gap)));
 const maxC=capacity(width,s.mx,s.gx,w),maxR=capacity(height,s.my,s.gy,h);
 const cols=s.grid==='auto'?maxC:s.cols, rows=s.grid==='auto'?maxR:s.rows;
 const x=(width-cols*w-(cols-1)*s.gx)/2+(s.shiftX||0);
 const y=(height-rows*h-(rows-1)*s.gy)/2+(s.shiftY||0);
 const right=width-x-cols*w-(cols-1)*s.gx,bottom=height-y-rows*h-(rows-1)*s.gy;
 const per=cols*rows;
 const total=s.arts?s.arts.reduce((n,a)=>n+a.qty,0):s.full?per:s.total;
 // A primeira página admite um início contínuo ou uma seleção de posições avulsas.
 // A ordem de impressão usa apenas os lugares livres, inclusive no modo proporcional.
 const start=s.skip??0, omitted=new Set(s.omit||[]);
 const skip=start+omitted.size;
 const staleSlots=omitted.size>0&&(cols!==s.slotCols||rows!==s.slotRows);
 const pages=per&&total?Math.ceil((total+skip)/per):0;
 let error='';
 if(!maxC||!maxR)error='A etiqueta não cabe no papel. Diminua as medidas ou as margens.';
 else if(cols>maxC||rows>maxR)error='Cabem até '+maxC+' colunas e '+maxR+' linhas. Ajuste a grade em Folha.';
 else if(Math.min(x,y,right,bottom)<-1e-6)error='A correção desloca a grade para fora do papel. Revise a calibração em Corte.';
 else if(staleSlots)error='A grade mudou. Em Folha, revise as posições ou toque em Reiniciar.';
 else if(!Number.isInteger(skip)||skip<0||skip>=per)error='Escolha outra posição inicial em Folha. A grade tem '+per+' lugares.';
 else if(pages>250)error='Limite de 250 folhas por PDF. Reduza a quantidade.';
 else if(!total)error='Escolha pelo menos uma etiqueta em Imagens.';
 // As pilhas seguem a posição física. A última folha pode estar incompleta
 // e a primeira pode já ter posições usadas, sem criar páginas em branco.
 const stack=s.flow==='stack'&&!!s.batch, column=s.flow==='column';
 const excluded=i=>i<start||omitted.has(i);
 let piles;
 if(stack&&!error){
  piles=[];
  const last=pages===1?per:total+skip-(pages-1)*per;
  let offset=0;
  for(let i=0;i<per&&offset<total;i++){
   const from=Number(excluded(i)),until=pages-Number(i>=last);
   if(from>=until)continue;
   piles.push({i,from,until,offset});
   offset+=until-from;
  }
 }
 function pageOf(index){
  if(error||!Number.isInteger(index)||index<0||index>=total)return 0;
  if(!stack)return Math.floor((index+skip)/per);
  for(const pile of piles){
   const sheet=pile.from+index-pile.offset;
   if(sheet<pile.until)return sheet;
  }
  return 0;
 }
 let ids;
 const cells=page=>{
  if(error||!Number.isInteger(page)||page<0||page>=pages)return [];
  if(!ids)ids=s.batch?distribution(s.batch.rows,'group',per,total):distribution(s.arts,s.order,per,total,skip);
  const cells=[];
  const put=(i,index)=>cells.push({id:ids[index],x:x+i%cols*(w+s.gx),y:y+Math.floor(i/cols)*(h+s.gy),w,h});
  if(stack){
   for(const {i,from,until,offset} of piles)if(page>=from&&page<until)put(i,offset+page-from);
  }else{
   let cursor=page?page*per-skip:0;
   for(let j=0;j<per&&cursor<total;j++){
    const i=column?(j%rows)*cols+Math.floor(j/rows):j;
    if(!page&&excluded(i))continue;
    put(i,cursor++);
   }
  }
  return cells;
 };
 return {width,height,w,h,x,y,right,bottom,maxC,maxR,cols,rows,per,skip,staleSlots,total,pages,error,cells,pageOf,shape:s.shape==='rect'?'rect':'circle',radius:Math.min(w/2,h/2,s.radius)};
}
function compareSheets(s,gap){
 const choices=[];
 for(const compact of [false,true]){
  for(const orientation of ['portrait','landscape']){
   const patch={orientation,grid:'auto',gx:compact?gap:s.gx,gy:compact?gap:s.gy};
   if(choices.some(c=>c.patch.orientation===orientation&&c.patch.gx===patch.gx&&c.patch.gy===patch.gy))continue;
   const grid=layout({...s,...patch});
   choices.push({patch,grid,compact});
  }
 }
 return choices.sort((a,b)=>Number(!!a.grid.error)-Number(!!b.grid.error)||b.grid.per-a.grid.per||
  Number(a.compact)-Number(b.compact)||Number(b.patch.orientation===s.orientation)-Number(a.patch.orientation===s.orientation));
}
function surface(w,h){
 const c=document.createElement('canvas');c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h));return c;
}
// Percorre apenas pixels ligados à borda. Preserva textos e áreas internas claras.
function transparentEdge(img,value){
 const r=Math.min(1,2300/Math.max(img.width,img.height)),c=surface(img.width*r,img.height*r);
 const w=c.width,h=c.height,ctx=c.getContext('2d',{willReadFrequently:true});
 ctx.drawImage(img,0,0,w,h);
 const raw=ctx.getImageData(0,0,w,h),p=raw.data;
 // Um canto transparente não informa a cor de fundo. Usar seu RGB apagaria tons escuros.
 const pts=[0,w-1,w*(h-1),w*h-1].filter(i=>p[4*i+3]>=8);
 if(!pts.length)return c;
 const sample=j=>{
  const v=pts.map(i=>p[4*i+j]).sort((a,b)=>a-b);
  return (v[Math.floor((v.length-1)/2)]+v[Math.floor(v.length/2)])/2;
 };
 const red=sample(0),green=sample(1),blue=sample(2),t=value*2.55;
 const queue=new Uint32Array(w*h),seen=new Uint8Array(w*h);
 let start=0,end=0;
 function add(i){
  if(seen[i])return;
  seen[i]=1;
  const k=4*i,d=Math.max(Math.abs(p[k]-red),Math.abs(p[k+1]-green),Math.abs(p[k+2]-blue));
  if(p[k+3]<8||d<=t){p[k+3]=0;queue[end++]=i}
  else if(d<t+12)p[k+3]*=(d-t)/12;
 }
 for(let x=0;x<w;x++){add(x);add(w*(h-1)+x)}
 for(let y=0;y<h;y++){add(y*w);add(y*w+w-1)}
 while(start<end){
  const i=queue[start++];
  if(i%w)add(i-1);
  if(i%w!==w-1)add(i+1);
  if(i>=w)add(i-w);
  if(i<w*(h-1))add(i+w);
 }
 ctx.putImageData(raw,0,0);
 return c;
}
function outline(ctx,L,inset=0){
 ctx.beginPath();
 if(L.shape==='circle')ctx.ellipse(L.w/2,L.h/2,L.w/2-inset,L.h/2-inset,0,0,Math.PI*2);
 else ctx.roundRect(inset,inset,L.w-2*inset,L.h-2*inset,Math.max(0,L.radius-inset));
}
function drawGuide(ctx,L,s,min=0){
 if(!s.guide)return;
 ctx.save();
 const line=Math.min(Math.min(L.w,L.h)/2,Math.max(min,s.line));
 outline(ctx,L,line/2);
 ctx.lineWidth=line;ctx.strokeStyle=s.color;
 if(s.stroke==='dash')ctx.setLineDash([1,.7]);
 ctx.stroke();ctx.restore();
}
// Projetos anteriores preservam a escala original até o usuário girar ou reenquadrar.
function imageRatio(g,art,img,pad=0){
 const radians=art.fitRotated?art.angle*Math.PI/180:0;
 const cos=Math.abs(Math.cos(radians)),sin=Math.abs(Math.sin(radians));
 const w=img.width,h=img.height;
 const ratio=art.fit==='cover'?
  Math.max(((g.w+2*pad)*cos+(g.h+2*pad)*sin)/w,((g.w+2*pad)*sin+(g.h+2*pad)*cos)/h):
  Math.min(g.w/(w*cos+h*sin),g.h/(w*sin+h*cos));
 return ratio*art.scale/100;
}
function quarterTurn(art,turn){
 const value=art.angle+turn;
 return {angle:value>180?value-360:value< -180?value+360:value,fitRotated:true};
}
function paintLabel(c,L,s,img,forPDF=false,pad=0){
 if(s.sticker>0)return Stickers.paint(c,L,s,img,forPDF);
 c.cutPaths=null;
 const ctx=c.getContext('2d');
 ctx.clearRect(0,0,c.width,c.height);
 if(forPDF){ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height)}
 const w=L.w+pad*2,h=L.h+pad*2;
 ctx.save();ctx.scale(c.width/w,c.height/h);ctx.translate(pad,pad);
 outline(ctx,L,-pad);ctx.clip();ctx.fillStyle=s.bg;ctx.fillRect(-pad,-pad,w,h);
 const ratio=imageRatio(L,s,img,pad);
 ctx.save();ctx.translate(L.w/2+s.dx,L.h/2+s.dy);ctx.rotate(s.angle*Math.PI/180);
 if(s.flipX||s.flipY)ctx.scale(s.flipX?-1:1,s.flipY?-1:1);
 ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
 if(!s.layers?.length||Layers.baseVisible(s.layers)){
  if(s.fx?.shadow){ctx.shadowOffsetY=.45*c.height/h;ctx.shadowBlur=.85*c.width/w;ctx.shadowColor='rgba(0,0,0,'+s.fx.shadow/100+')'}
  ctx.drawImage(img,-img.width*ratio/2,-img.height*ratio/2,img.width*ratio,img.height*ratio);
 }
 ctx.restore();
 if(s.layers?.length)Layers.paint(ctx,L,s.layers,images);
 if(!forPDF)drawGuide(ctx,L,s,1.15*L.w/c.width);
 ctx.restore();
}

const requiredArtKeys=['file','src','fit','scale','angle','dx','dy','remove','tolerance','layers'];
const frameFlags=['flipX','flipY','fitRotated'];
const artKeys=[...requiredArtKeys,...frameFlags];
const artDefaults={...Object.fromEntries(requiredArtKeys.map(k=>[k,initial[k]])),layers:[]};
const pageDefaults={...Object.fromEntries(Object.entries(initial).filter(([k])=>!artKeys.includes(k)&&!['full','total'].includes(k))),
 order:'group',shiftX:0,shiftY:0,skip:0};
const samples=Samples.images.map(a=>a.src);
const blankImage='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR42mNgAAIAAAUAAen63NgAAAAASUVORK5CYII=';
function example(){
 return {...pageDefaults,active:0,arts:Samples.images.map(a=>({...artDefaults,...a,qty:25}))};
}
function blankProject(){
 return {...pageDefaults,name:'Novo projeto',active:0,arts:[{...artDefaults,file:'Etiqueta em branco',src:blankImage,qty:50,remove:false,scale:100}]};
}
function portion(total,n,i){return Math.floor(total/n)+(i<total%n?1:0)}
function sourcesOf(a){
 return [a.src,...(a.layers?.length?Layers.sources(a.layers):[])];
}
function projectWeight(arts){
 return arts.reduce((total,a)=>total+sourcesOf(a).reduce((n,src)=>n+src.length,0),0);
}
function readSaved({matriz,project:p}){
 if(!p||![1,2,3].includes(matriz))throw Error();
 if(matriz<3)p={...p,order:'group',shiftX:0,shiftY:0};
 function validate(obj,defaults){
  const out={};
  for(const k of Object.keys(defaults)){
   if(typeof obj[k]!==typeof defaults[k])throw Error();
   if(k in limits&&(!Number.isFinite(obj[k])||bounded(k,obj[k])!==obj[k]))throw Error();
   out[k]=obj[k];
  }
  return out;
 }
 const next=validate({skip:0,...p},pageDefaults);
 if(matriz===3){
  if(p.mixed&&p.packing!=null){
   if(!['','rows','columns','auto'].includes(p.packing))throw Error();
   if(p.packing)next.packing=p.packing;
  }
  for(const k of ['mixed','mirror','edgeMarks']){
   if(p[k]!==undefined&&typeof p[k]!=='boolean')throw Error();
   if(p[k])next[k]=true;
  }
  for(const k of ['bleed','safe']){
   if(p[k]!==undefined&&(!Number.isFinite(p[k])||p[k]<0||p[k]>10))throw Error();
   if(p[k])next[k]=p[k];
  }
 }
 if(!Number.isInteger(next.skip)||next.skip<0||next.skip>=10000)throw Error();
 if(matriz===3&&p.omit!=null){
  const {omit,slotCols,slotRows}=p;
  if(!Array.isArray(omit)||omit.length>=10000)throw Error();
  if(omit.length){
   if(next.skip||![slotCols,slotRows].every(n=>Number.isInteger(n)&&n>=1&&n<=100)||
     omit.length>=slotCols*slotRows||omit.some((n,i)=>!Number.isInteger(n)||n<0||n>=slotCols*slotRows||(i>0&&n<=omit[i-1])))throw Error();
   Object.assign(next,{omit:[...omit],slotCols,slotRows});
  }
 }
 const allowed={order:['group','mix','repeat'],size:[...Object.keys(paperSizes),'custom'],shape:['circle','rect','oval'],orientation:['portrait','landscape'],grid:['manual','auto'],stroke:['solid','dash']};
 for(const k in allowed)if(!allowed[k].includes(next[k]))throw Error();
 if(![next.bg,next.color].every(c=>/^#[0-9a-f]{6}$/i.test(c))||next.name.length>60)throw Error();
 if(matriz===1){
  const old=validate(p,initial);
  p={...old,active:0,arts:[{...old,qty:old.full?layout(old).per:old.total}]};
 }
 if(!Array.isArray(p.arts)||!p.arts.length||p.arts.length>12||!Number.isInteger(p.active)||!p.arts[p.active])throw Error();
 next.active=p.active;
 next.arts=p.arts.map(item=>{
  const a=validate({...item,layers:[]},artDefaults);
  if(matriz===3)for(const k of frameFlags){
   if(item[k]!==undefined&&typeof item[k]!=='boolean')throw Error();
   if(item[k]!==undefined)a[k]=item[k];
  }
  if(matriz===3)a.layers=Layers.validate(item.layers);
  if(matriz===3&&item.label!=null){
   if(typeof item.label!=='string'||!item.label.trim()||item.label.length>60)throw Error();
   a.label=item.label.trim();
  }
  if(next.mixed){
   const f=validate(item.format,{shape:'rect',w:0,h:0,radius:0});
   if(!allowed.shape.includes(f.shape))throw Error();
   if(item.format.bg!=null){
    if(typeof item.format.bg!=='string'||!/^#[0-9a-f]{6}$/i.test(item.format.bg))throw Error();
    f.bg=item.format.bg;
   }
   a.format=f;
  }
  if(matriz===3&&item.sticker!=null){
   if(!Number.isFinite(item.sticker)||item.sticker<0||item.sticker>5)throw Error();
   if(item.sticker)a.sticker=item.sticker;
  }
  if(matriz===3&&item.fx!=null)a.fx=Photo.validate(item.fx);
  if(!Number.isInteger(item.qty)||item.qty<0||item.qty>10000||a.file.length>100||!['contain','cover'].includes(a.fit))throw Error();
  if(!samples.includes(a.src)&&!/^data:image\/(png|jpg|jpeg|webp|avif);base64,/i.test(a.src))throw Error();
  return {...a,qty:item.qty};
 });
 if(projectWeight(next.arts)>60000000)throw Error();
 if(matriz===3&&p.batch!=null){
  if(next.arts.length!==1)throw Error();
  next.batch=Batch.validate(p.batch);
  if(next.arts[0].qty!==Batch.total(next.batch))throw Error();
 }
 if(matriz===3&&p.flow!==undefined){
  if(!['','column','stack'].includes(p.flow)||(p.flow&&next.mixed)||(p.flow==='stack'&&!next.batch))throw Error();
  if(p.flow)next.flow=p.flow;
 }
 if(next.mixed&&(next.batch||next.skip||next.omit?.length||next.order==='repeat'))throw Error();
 if(typeof Codes!=='undefined')Codes.validateProject(next);
 return next;
}
