'use strict';
const Photo=(()=>{
 const fields=[
  ['brightness','Brilho',-100],['contrast','Contraste',-100],['saturation','Saturação',-100],
  ['sharpness','Nitidez',0],['shadow','Sombra',0]
 ];
 const cache=new WeakMap();
 function validate(f){
  if(!f||typeof f!=='object'||Array.isArray(f))throw Error('Ajuste de imagem inválido.');
  return Object.fromEntries(fields.map(([key,,min])=>{
   const n=f[key]??0;
   if(!Number.isInteger(n)||n<min||n>100)throw Error('Valor inválido em '+key+'.');
   return [key,n];
  }));
 }
 function adjust(p,w,h,fx){
  const add=fx.brightness*2.55,contrast=1+fx.contrast/100,sat=1+fx.saturation/100;
  for(let i=0;i<p.length;i+=4){
   const gray=.2126*p[i]+.7152*p[i+1]+.0722*p[i+2];
   for(let j=i;j<i+3;j++)p[j]=((p[j]-gray)*sat+gray-128)*contrast+128+add;
  }
  if(!fx.sharpness)return;
  const raw=new Uint8ClampedArray(p),q=fx.sharpness/125,line=w*4;
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
   const i=y*line+4*x;
   for(let j=i;j<i+3;j++)p[j]=raw[j]+q*(4*raw[j]-raw[j-4]-raw[j+4]-raw[j-line]-raw[j+line]);
  }
 }
 function process(im,fx,max=2400){
  const k=Math.min(1,max/Math.max(im.width,im.height));
  const c=surface(im.width*k,im.height*k),ctx=c.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(im,0,0,c.width,c.height);
  const data=ctx.getImageData(0,0,c.width,c.height);
  adjust(data.data,c.width,c.height,fx);ctx.putImageData(data,0,0);
  return c;
 }
 const filterKey=a=>JSON.stringify([a.remove,a.tolerance,a.fx]);
 function cached(a,im){
  const old=cache.get(im);
  return old&&old.key===filterKey(a)?old.c:null;
 }
 function filter(a,im){
  const existing=cached(a,im);
  if(existing)return existing;
  const key=filterKey(a);
  const c=process(a.remove?transparentEdge(im,a.tolerance):im,a.fx);
  cache.set(im,{key,c});return c;
 }
 function edit(){
  if(!ready()||importing||busy)return notify('Aguarde o carregamento das imagens.');
  const a=selected();
  if(a.src===blankImage)return notify('Troque a imagem em branco por uma foto antes de ajustar.');
  const fx=validate(a.fx||{});
  modal('Editar imagem','<div class="fxBox"><div class="checker"><canvas id="fxPreview" aria-label="Prévia da imagem"></canvas></div>'+
   fields.map(([key,label,min])=>'<label>'+label+'<input type="range" aria-label="'+label+'" min="'+min+'" max="100" id="fx'+key+'" value="'+fx[key]+'"><output></output></label>').join('')+
   '<div class="toolsRow"><button class="outline" id="fxReset">Zerar</button><button class="primary" id="fxApply">Aplicar</button></div></div>');
  const im=images.get(a.src),base=a.remove?transparentEdge(im,a.tolerance):im;
  const preview=$('fxPreview'),q=480/Math.max(L.w,L.h);
  preview.width=Math.round(q*L.w);preview.height=Math.round(q*L.h);
  function refresh(){
   for(const [key,,min] of fields){
    const input=$('fx'+key);
    fx[key]=+input.value;input.nextElementSibling.textContent=fx[key]+'%';
    input.style.setProperty('--p',(fx[key]-min)/(100-min)*100+'%');
   }
   paintLabel(preview,L,{...s,...formatOf(s),...Batch.forRow(a,s.batch,Batch.index,L),fx},process(base,fx,640));
  }
  for(const [key] of fields)$('fx'+key).oninput=refresh;
  $('fxReset').onclick=()=>{for(const [key] of fields)$('fx'+key).value=0;refresh()};
  $('fxApply').onclick=()=>{
   $('dialog').close();
   if(selected()===a){
    const changed=fields.some(([key])=>fx[key]!==(a.fx?.[key]??0));
    update({fx:Object.values(fx).some(Boolean)?fx:undefined});changeMode('one');
    if(changed)globalThis.GeradorUso?.acao('foto_editada');
   }
  };
  refresh();
 }

 // Classificador adaptativo de duas classes. Treina por imagem, sem enviar fotos
 // nem depender de modelos remotos. As pinceladas do usuário têm precedência.
 function train(samples){
  if(!samples.length)throw Error('Pinte uma amostra de fundo e uma da parte que deseja manter.');
  const dist=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2;
  const centers=[samples[0]];
  for(let i=1;i<6;i++){
   let next,best=240;
   for(const color of samples){
    let min=Infinity;
    for(const c of centers)min=Math.min(min,dist(color,c));
    if(min>best){best=min;next=color}
   }
   if(!next)break;
   centers.push(next);
  }
  for(let step=0;step<6;step++){
   const means=centers.map(()=>[0,0,0,0]);
   for(const rgb of samples){
    let id=0,distance=Infinity;
    for(let j=0;j<centers.length;j++){
     const cost=dist(rgb,centers[j]);if(cost<distance){distance=cost;id=j}
    }
    const m=means[id];for(let k=0;k<3;k++)m[k]+=rgb[k];m[3]++;
   }
   for(const [j,m] of means.entries())if(m[3])centers[j]=m.slice(0,3).map(n=>n/m[3]);
  }
  return (p,j)=>{
   let min=Infinity;
   for(const [r,g,b] of centers)min=Math.min(min,(r-p[j])**2+(g-p[j+1])**2+(b-p[j+2])**2);
   return min;
  };
 }
 function segment(raw,w,h,marks){
  const samples=[[],[]],manual=[[],[]],n=w*h;
  const stride=Math.max(1,Math.floor(n/14000));
  for(let i=0;i<n;i++){
   const j=4*i;if(raw[j+3]<15)continue;
   const marked=marks?.[i];
   if(!marked&&i%stride)continue;
   const x=(i%w+.5)/w,y=(Math.floor(i/w)+.5)/h;
   const kind=Math.min(x,y,1-x,1-y)<.055?0:Math.hypot(x-.5,y-.5)<.19?1:-1;
   if(!marked&&kind<0)continue;
   const arr=marked?manual[marked-1]:samples[kind];
   if(arr.length<12000)arr.push([raw[j],raw[j+1],raw[j+2]]);
  }
  const [back,front]=samples.map((set,i)=>train(manual[i].length?manual[i]:set));
  const mask=new Uint8ClampedArray(n);
  for(let i=0;i<n;i++){
   if(marks?.[i]){mask[i]=marks[i]===2?255:0;continue}
   const j=4*i,db=back(raw,j),df=front(raw,j);
   const edge=Math.max(Math.abs((i%w+.5)/w-.5),Math.abs((Math.floor(i/w)+.5)/h-.5));
   const score=(db-df)/(db+df+180)+.42*(.25-edge)-.065;
   mask[i]=255*(score*4+.5);
  }
  const result=new Uint8ClampedArray(mask);
  for(let i=w+1;i<n-w-1;i++){
   if(marks?.[i]||i%w===0||i%w===w-1)continue;
   result[i]=(mask[i]*4+mask[i-1]+mask[i+1]+mask[i-w]+mask[i+w])/8;
  }
  return result;
 }
 function cut(){
  if(!ready()||importing||busy)return notify('Aguarde o carregamento das imagens.');
  const a=selected();
  if(a.src===blankImage)return notify('Escolha uma foto em Imagens → Trocar.');
  modal('Recorte com IA e borracha','<div class="cutBox"><p>Grátis e offline. A foto fica neste aparelho. O modelo aprende as cores da imagem. Para refinar, marque o fundo e o objeto e recalcule.</p>'+
   '<div class="checker"><canvas id="eraseCanvas" aria-label="Área de recorte da imagem"></canvas></div>'+
   '<div class="toolsRow" id="maskModes"><button class="outline">Borracha</button><button class="outline">Restaurar</button><button class="outline">Fundo</button><button class="outline">Objeto</button></div>'+
   '<label>Pincel<input id="brush" type="range" min="1" max="30" value="7"><output></output></label>'+
   '<div class="toolsRow"><button id="maskUndo" class="outline">Desfazer</button><button id="maskReset" class="outline">Recomeçar</button></div>'+
   '<button id="autoMask" class="outline">Remover fundo com IA</button><p id="maskTip" role="status">Use o dedo ou o mouse. A borracha funciona sem IA.</p>'+
   '<button id="maskApply" class="primary">Aplicar recorte</button></div>');
  const im=images.get(a.src),k=Math.min(1,1150/Math.max(im.width,im.height));
  const canvas=$('eraseCanvas'),w=canvas.width=Math.max(1,Math.round(im.width*k)),h=canvas.height=Math.max(1,Math.round(im.height*k));
  const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(im,0,0,w,h);
  const raw=ctx.getImageData(0,0,w,h),dst=ctx.createImageData(w,h);
  const original=new Uint8ClampedArray(w*h).fill(255),stack=[];
  if(a.remove){
   ctx.clearRect(0,0,w,h);ctx.drawImage(transparentEdge(im,a.tolerance),0,0,w,h);
   const alpha=ctx.getImageData(0,0,w,h).data;
   for(let i=0;i<w*h;i++)original[i]=alpha[i*4+3]?255*alpha[i*4+3]/raw.data[i*4+3]:0;
  }
  let mask=original.slice(),marks=new Uint8Array(w*h),tool=0,last,frame;
  const save=()=>{stack.push([mask.slice(),marks.slice()]);if(stack.length>7)stack.shift()};
  const tip=msg=>txt('maskTip',msg);
  function draw(){
   frame=0;if(!canvas.isConnected)return;
   dst.data.set(raw.data);
   for(let i=0;i<w*h;i++){
    const j=i*4;
    dst.data[j+3]*=mask[i]/255;
    if(marks[i]){
     dst.data[j]=marks[i]===1?242:15;dst.data[j+1]=marks[i]===1?73:183;dst.data[j+2]=115;dst.data[j+3]=210;
    }
   }
   ctx.putImageData(dst,0,0);$('maskUndo').disabled=!stack.length;
  }
  const modes=all('#maskModes button');
  function chooseTool(i){
   tool=i;modes.forEach((e,j)=>active(e,i===j));
   tip(['Pinte para apagar.','Pinte para recuperar a imagem original.','Marque o fundo em vermelho e depois recalcule.','Marque o objeto em verde e depois recalcule.'][i]);
  }
  modes.forEach((el,i)=>el.onclick=()=>chooseTool(i));
  const brush=$('brush');brush.oninput=()=>{brush.style.setProperty('--p',(brush.value-1)*100/29+'%');brush.nextElementSibling.textContent=brush.value+'%'};brush.oninput();
  function stroke(e){
   if(!last||e.pointerId!==last.id)return;
   const rect=canvas.getBoundingClientRect(),x=(e.clientX-rect.left)*w/rect.width,y=(e.clientY-rect.top)*h/rect.height;
   const r=Math.max(1,Math.min(w,h)*brush.value/200),steps=last.x===undefined?1:Math.max(1,Math.ceil(Math.hypot(last.x-x,last.y-y)/r*1.7));
   for(let t=1;t<=steps;t++){
    const cx=x+((last.x??x)-x)*(1-t/steps),cy=y+((last.y??y)-y)*(1-t/steps);
    for(let row=Math.max(0,Math.floor(cy-r));row<=Math.min(h-1,cy+r);row++){
     const half=Math.sqrt(Math.max(0,r*r-(row-cy)**2));
     for(let col=Math.max(0,Math.round(cx-half));col<=Math.min(w-1,cx+half);col++){
      const i=row*w+col;
      if(tool<2){mask[i]=tool?255:0;marks[i]=0}else marks[i]=tool-1;
     }
    }
   }
   last={x,y,id:e.pointerId};
   if(!frame)frame=requestAnimationFrame(draw);
  }
  canvas.onpointerdown=e=>{if(last)return;save();canvas.setPointerCapture(e.pointerId);last={id:e.pointerId};stroke(e)};
  canvas.onpointermove=stroke;
  canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{if(last?.id===e.pointerId)last=null};
  $('maskUndo').onclick=()=>{if(stack.length){[mask,marks]=stack.pop();draw()}};
  $('maskReset').onclick=()=>{save();mask.fill(255);marks.fill(0);draw()};
  $('autoMask').onclick=async()=>{
   const btn=$('autoMask');btn.disabled=true;tip('Aprendendo com esta foto…');
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
   if(!canvas.isConnected||!$('dialog').open)return;
   try{
    const next=segment(raw.data,w,h,marks);
    if(!next.some((v,i)=>v>64&&raw.data[4*i+3]>0))throw Error('Marque o objeto em verde e o fundo em vermelho para separar as cores.');
    save();mask=next;marks.fill(0);chooseTool(0);draw();
    tip('Revise os detalhes com a borracha ou com Restaurar. Tudo foi processado neste aparelho.');
   }catch(e){tip(e.message)}
   finally{btn.disabled=false}
  };
  $('maskApply').onclick=async()=>{
   if(marks.some(Boolean))return tip('Use Remover fundo com IA para processar as amostras coloridas.');
   if(!mask.some((v,i)=>v&&raw.data[i*4+3]))return tip('A imagem está vazia. Restaure uma parte antes de aplicar.');
   const button=$('maskApply');button.disabled=true;
   try{
    const alpha=surface(w,h),m=alpha.getContext('2d');
    for(let i=0;i<w*h;i++)dst.data[i*4+3]=mask[i];
    m.putImageData(dst,0,0);
    const out=surface(im.width,im.height),c=out.getContext('2d');c.drawImage(im,0,0);
    c.globalCompositeOperation='destination-in';c.drawImage(alpha,0,0,im.width,im.height);
    const src=out.toDataURL('image/png');out.width=1;
    if(projectWeight(s.arts)-a.src.length+src.length>60000000)throw Error('O projeto ultrapassou o limite de tamanho. Use uma foto menor.');
    const decoded=await decode(src);
    if(!canvas.isConnected||!$('dialog').open||selected()!==a)return;
    images.set(src,decoded);$('dialog').close();update({src,remove:false});changeMode('one');
    notify('Recorte aplicado. Use Desfazer para recuperar a foto anterior.');
    globalThis.GeradorUso?.acao('recorte');
   }catch(e){tip(e.message);button.disabled=false}
  };
  chooseTool(0);draw();
 }
 function init(){$('editImage').onclick=edit;$('eraseImage').onclick=cut}
 return {init,validate,filter,cached,segment,adjust};
})();
