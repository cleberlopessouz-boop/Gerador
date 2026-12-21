'use strict';
const PNGExport=(()=>{
 // Uma única superfície grande por vez, com no máximo 32 MB de pixels.
 function dimensions({w,h},dpi){
  const rate=Math.min(dpi/25.4,4096/Math.max(w,h),Math.sqrt(8000000/(w*h)));
  const limited=rate<dpi/25.4,round=limited?Math.floor:Math.round;
  return {width:round(w*rate),height:round(h*rate),dpi:Math.round(rate*25.4),limited};
 }

 // O PNG do canvas costuma ter 96 dpi. Grave a densidade de cada eixo a partir
 // das medidas reais, sem decodificar a imagem ou copiar os blocos de pixels.
 async function withDensity(blob,{width,height},{w,h}){
  const chunk=new Uint8Array(21),view=new DataView(chunk.buffer);
  view.setUint32(0,9);
  chunk.set([112,72,89,115],4); // pHYs
  view.setUint32(8,Math.round(width*1000/w));
  view.setUint32(12,Math.round(height*1000/h));
  chunk[16]=1; // pixels por metro
  let crc=0xffffffff;
  for(const byte of chunk.subarray(4,17)){
   crc^=byte;
   for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
  }
  view.setUint32(17,crc^0xffffffff);
  // O navegador pode omitir pHYs. Insira antes de IDAT ou substitua o existente.
  for(let pos=33;pos+12<=blob.size;){
   const head=new DataView(await blob.slice(pos,pos+8).arrayBuffer());
   const next=pos+head.getUint32(0)+12,type=head.getUint32(4);
   if(type===0x70485973||type===0x49444154){
    const end=type===0x70485973?next:pos;
    return new Blob([blob.slice(0,pos),chunk,blob.slice(end)],{type:'image/png'});
   }
   pos=next;
  }
  throw Error('PNG inválido');
 }

 function paint(canvas,project,grid,{index,transparent,guide}){
  const art=project.arts[project.batch?0:index];
  const state={...project,...formatOf(project,art),...Batch.forRow(art,project.batch,index,grid),guide:false};
  if(transparent)state.bg='transparent';
  paintLabel(canvas,grid,state,getArt(art),!transparent);
  if(guide){
   const ctx=canvas.getContext('2d');
   ctx.save();
   ctx.scale(canvas.width/grid.w,canvas.height/grid.h);
   if(canvas.cutPaths?.length)Stickers.guide(ctx,canvas.cutPaths,{...state,guide:true});
   else drawGuide(ctx,grid,{...state,guide:true});
   ctx.restore();
  }
 }

 let exporting=false;
 async function open(){
  if(exporting||busy||importing||!ready())return notify('Aguarde o carregamento e tente de novo.');
  await fontsLoaded;
  const project=s,baseGrid=layout(project),batch=project.batch;
  let grid=baseGrid;
  modal('Exportar etiqueta em PNG',`
   <div id="pngBox">
    <div class="pngSample"><canvas id="pngPreview" aria-label="Prévia da etiqueta"></canvas></div>
    <div id="pngSize" role="status"></div>
    <label class="pngField">${batch?'Registro':'Arte'}<select id="pngPick"></select></label>
    <label class="pngField">Resolução<select id="pngDpi">
     <option value="150">150 dpi · Tela</option>
     <option value="300" selected>300 dpi · Impressão</option>
     <option value="600">600 dpi · Alta definição</option>
    </select></label>
    <p>DPI indica quantos pontos cabem em uma polegada. Para imprimir, comece com 300 dpi.</p>
    <label class="toggle">Fundo transparente<input type="checkbox" id="pngTransparent"></label>
    <label class="toggle">Incluir contorno de corte<input type="checkbox" id="pngGuide"></label>
    <div id="pngError" role="alert"></div>
    <button class="primary" id="pngDownload">Baixar PNG</button>
   </div>`);
  const pick=$('pngPick'),dpi=$('pngDpi'),transparent=$('pngTransparent'),guide=$('pngGuide');
  const preview=$('pngPreview'),button=$('pngDownload'),error=$('pngError');
  const box=$('pngBox');
  $('dialog').addEventListener('close',()=>box.remove(),{once:true});
  const entries=batch?batch.rows:project.arts;
  entries.forEach((entry,i)=>{
   const label=batch?entry.values.join(' · '):artName(entry);
   pick.add(new Option((i+1)+' · '+label.slice(0,80),i));
  });
  pick.value=batch?Batch.index:project.active;
  guide.checked=project.guide;
  const choice=()=>({index:+pick.value,transparent:transparent.checked,guide:guide.checked});
  const size=()=>dimensions(grid,+dpi.value);
  function refresh(){
   grid=tileGrid(project,baseGrid,+pick.value);
   const q=520/Math.max(grid.w,grid.h);
   preview.width=Math.round(grid.w*q);preview.height=Math.round(grid.h*q);
   const {width,height,dpi,limited}=size();
   $('pngSize').textContent=fmt(grid.w)+' × '+fmt(grid.h)+' mm · '+width+' × '+height+' px'+
    (limited?' · Resolução limitada a '+dpi+' dpi para poupar memória.':'');
   error.textContent='';
   button.disabled=false;
   try{paint(preview,project,grid,choice())}
   catch{error.textContent='Não foi possível exibir esta etiqueta.';button.disabled=true}
  }
  pick.onchange=dpi.onchange=transparent.onchange=guide.onchange=refresh;
  refresh();
  button.onclick=async()=>{
   if(exporting)return;
   exporting=true;
   const controls=[pick,dpi,transparent,guide,button];
   for(const el of controls)el.disabled=true;
   button.textContent='Gerando PNG…';error.textContent='';
   let canvas;
   try{
    const opts=choice(),dims=size();
    const name=fileName()+(batch?'-registro-':'-arte-')+(opts.index+1)+'.png';
    canvas=surface(dims.width,dims.height);
    paint(canvas,project,grid,opts);
    const data=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    if(!data)throw Error();
    const blob=await withDensity(data,dims,grid);
    if(!button.isConnected||!$('dialog').open)return;
    download(blob,name);
    $('dialog').close();
   }catch{
    error.textContent='Não foi possível gerar o PNG. Tente uma resolução menor.';
   }finally{
    if(canvas)canvas.width=canvas.height=1;
    for(const el of controls)el.disabled=false;
    button.textContent='Baixar PNG';
    exporting=false;
   }
  };
 }
 return {open,dimensions,withDensity,paint};
})();
