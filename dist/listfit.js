'use strict';
// Uma camada com {campos} compartilha as mesmas coordenadas em todos os registros.
// Os cantos da tinta são os mesmos da revisão, incluindo arcos, sombras e contorno.
const ListFit=(()=>{
 // A área de corte é convexa. Para encaixar o conjunto inteiro bastam os
 // pontos da borda externa. Comprima desenhos longos em partes durante a leitura.
 function hull(points){
  if(points.length<3)return points;
  points.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  function side(start,step){
   const out=[];
   for(let i=start;i>=0&&i<points.length;i+=step){
    const p=points[i];
    while(out.length>1&&cross(out[out.length-2],out[out.length-1],p)<=0)out.pop();
    out.push(p);
   }
   out.pop();return out;
  }
  return side(0,1).concat(side(points.length-1,-1));
 }
 const rest=()=>globalThis.scheduler?.yield?globalThis.scheduler.yield():new Promise(resolve=>setTimeout(resolve,0));
 async function solve(layer,batch,grid,margin,factor=1,{active=()=>true,progress=()=>{}}={}){
  if(!layer||layer.type!=='text'||layer.hidden||layer.locked||!batch?.rows.length)return null;
  const at=(item,i)=>Batch.forRow({layers:[item]},batch,i,grid).layers[0];
  if(at(layer,0)===layer)return null;
  const unique=new Map();
  for(let i=0;i<batch.rows.length;i++){
   const text=at(layer,i).text;
   if(!text.trim())continue;
   if(!unique.has(text))unique.set(text,[]);
   unique.get(text).push(i);
  }
  let stamp=Date.now(),passes=0;
  function check(){
   if(!active())throw Error('Revisão cancelada.');
  }
  async function scan(item){
   check();
   const resolved=at(item,0),bad=[];
   let points=[],seen=0,widest=0;
   const measure=width=>{widest=Math.max(width,widest)};
   passes++;
   for(const [text,indices] of unique){
    let risk=false;
    Layers.visitEdges({...resolved,text},null,(x,y)=>{
     points.push([x,y]);
     const px=x+item.x,py=y+item.y;
     if(!risk)risk=outsideLabel(grid,px,py)||outsideLabel(grid,px*factor,py*factor,margin);
    },true,measure);
    if(risk)bad.push(...indices);
    if(points.length>=4096)points=hull(points);
    seen+=indices.length;
    if(Date.now()-stamp>=12){
     progress(passes,seen,batch.rows.length);
     await rest();check();stamp=Date.now();
    }
   }
   return {points:hull(points),bad:bad.sort((a,b)=>a-b),widest};
  }
  const initial=await scan(layer);
  if(!initial.bad.length)return {bad:[],patch:null};
  const curved=layer.arc!=='straight';
  async function trial(size){
   const change={size};
   if(curved)change.radius=Math.max(.1,+(layer.radius*size/layer.size).toFixed(2));
   const base={...layer,...change};
   let measured=size===layer.size?initial:await scan(base);
   if(!measured.bad.length)return change;
   // O limite de largura da planilha varia com x e y. Recalcule a posição
   // com a largura disponível e aceite somente depois de medir todas as linhas.
   const tried=new Set();
   for(let pass=0;pass<6;pass++){
    if(pass===5&&!curved)measured=await scan({...base,x:0,y:0});
    const pos=Layers.nearestPoints(base,grid,margin,factor,measured.points);
    if(!pos)break;
    // A planilha adapta a largura ao espaço lateral. Evite aprovar letras
    // espremidas contra a borda se um pequeno deslocamento já libera a largura.
    if(!curved){
     const full=at({...base,x:0,y:pos.y},0).maxWidth;
     const maxX=Math.max(0,Math.floor((full-measured.widest)*50+1e-6)/100);
     pos.x=Math.max(-maxX,Math.min(pos.x,maxX));
    }
    const key=pos.x+':'+pos.y;
    if(tried.has(key)){
     if(pass<5&&!curved){pass=4;continue}
     break;
    }
    tried.add(key);
    const next=await scan({...base,...pos});
    if(!next.bad.length)return {...change,...pos};
    if(curved)break;
    measured=next;
   }
   return null;
  }
  let patch=await trial(layer.size);
  if(!patch){
   let low=curved?Math.ceil(Math.max(.1,.1*layer.size/layer.radius)*100-1e-6):10;
   let high=Math.round(layer.size*100)-1;
   while(low<=high){
    const mid=Math.floor((low+high)/2),candidate=await trial(mid/100);
    if(candidate){patch=candidate;low=mid+1}
    else high=mid-1;
   }
  }
  check();
  return {bad:initial.bad,patch};
 }
 async function open(){
  const original=s,art=selected(),layer=Layers.current(),batch=s.batch,grid=L;
  if(!batch||layer?.type!=='text'||layer.locked||layer.hidden||busy||importing||!ready())return;
  const index=art.layers.indexOf(layer),total=batch.rows.length;
  if(index<0)return;
  modal('Encaixar na lista toda','<div class="lfPanel">'+
   '<strong id="lfTitle"></strong><p id="lfResult" role="status">Conferindo os textos da lista…</p>'+
   '<div id="lfPreview" hidden><label>Conferir registro<select id="lfRecord"></select></label>'+
   '<div class="lfPair"><figure><canvas id="lfBefore" aria-label="Etiqueta antes do ajuste"></canvas><figcaption>Antes</figcaption></figure>'+
   '<figure><canvas id="lfAfter" aria-label="Etiqueta depois do ajuste"></canvas><figcaption>Depois</figcaption></figure></div>'+
   '<p id="lfChange"></p></div><button class="primary" id="lfApply" hidden>Aplicar à lista</button>'+
   '<button class="outline" id="lfCancel">Cancelar</button></div>');
  const result=$('lfResult'),apply=$('lfApply'),select=$('lfRecord'),cancel=$('lfCancel'),dialog=$('dialog');
  txt('lfTitle',layer.text);
  cancel.onclick=()=>dialog.close();
  const live=()=>dialog.open&&result.isConnected;
  const valid=()=>live()&&s===original&&s.batch===batch&&selected()===art&&layer===Layers.current()&&L===grid&&!importing&&!busy;
  const stale='O projeto mudou. Abra o encaixe de novo.';
  function finish(message){
   if(!live())return;
   result.textContent=message;cancel.textContent='Fechar';apply.hidden=true;$('lfPreview').hidden=true;
  }
  try{
   await fontsLoaded;
   const plan=await solve(layer,batch,grid,(s.safe||Math.min(1,Math.min(grid.w,grid.h)*.04))+(s.guide?s.line:0),stickerScale(grid,art.sticker),{
    active:valid,progress:(pass,i,n)=>{result.textContent=(pass===1?'Conferindo ':'Testando encaixe · ')+i+' de '+n+' registros…'}
   });
   if(!valid())return finish(stale);
   if(!plan||!plan.bad.length)return finish('Texto dentro da área segura em todos os registros. Nenhuma mudança necessária.');
   if(!plan.patch)return finish('Sem espaço para todos os textos. Amplie a etiqueta ou diminua a área segura em Corte.');
   const updated={...layer,...plan.patch},layers=art.layers.slice();
   layers[index]=updated;
   const flagged=new Set(plan.bad);
   result.textContent=total===1?'O novo encaixe afasta o texto do corte.':
    flagged.size+' de '+total+' registros '+(flagged.size===1?'estava':'estavam')+' perto do corte. Todos cabem com o novo encaixe.';
   const choices=document.createDocumentFragment();
   batch.rows.forEach((row,i)=>choices.append(new Option((i+1)+'. '+row.values.filter(Boolean).join(' · ').slice(0,64)+(flagged.has(i)?' · Ajustado':''),String(i))));
   select.append(choices);select.value=String(plan.bad[0]);
   const base=getArt(art),scale=380/Math.max(grid.w,grid.h);
   function show(){
    if(!valid())return finish(stale);
    for(const [id,piece] of [['lfBefore',art],['lfAfter',{...art,layers}]]){
     const tile=$(id);tile.width=Math.max(1,Math.round(grid.w*scale));tile.height=Math.max(1,Math.round(grid.h*scale));
     paintLabel(tile,grid,{...s,...formatOf(s),...Batch.forRow(piece,batch,+select.value,grid)},base);
    }
   }
   select.onchange=show;show();
   txt('lfChange',(updated.size===layer.size?'Tamanho mantido em '+fmt(layer.size)+' mm.':
    'Tamanho de '+fmt(layer.size)+' para '+fmt(updated.size)+' mm.')+
    ' A mesma posição vale para todos. Confira a leitura e a distância dos outros elementos.');
   $('lfPreview').hidden=false;apply.hidden=false;
   apply.onclick=()=>{
    if(!valid())return finish(stale);
    dialog.close();update({layers});notify('Texto ajustado na lista. Use Desfazer para voltar.');
    globalThis.GeradorUso?.acao('planilha_ajuste');
   };
  }catch(e){finish(valid()?'Não foi possível medir a lista. Confira os textos.':stale)}
 }
 return {open,solve};
})();
