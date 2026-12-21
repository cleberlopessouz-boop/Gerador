'use strict';
const PNGExport=(()=>{
 // Uma única superfície grande por vez, com no máximo 32 MB de pixels.
 function dimensions({w,h},dpi){
  const rate=Math.min(dpi/25.4,4096/Math.max(w,h),Math.sqrt(8000000/(w*h)));
  const limited=rate<dpi/25.4,round=limited?Math.floor:Math.round;
  return {width:round(w*rate),height:round(h*rate),dpi:Math.round(rate*25.4),limited};
 }

 // PNG e ZIP usam o mesmo CRC-32. Em arquivos grandes, processe por trechos.
 const crcTable=Uint32Array.from({length:256},(_,i)=>{
  for(let j=0;j<8;j++)i=(i>>>1)^((i&1)?0xedb88320:0);
  return i;
 });
 function crc32(bytes,previous=0){
  let crc=previous^0xffffffff;
  for(let i=0;i<bytes.length;i++)crc=(crc>>>8)^crcTable[(crc^bytes[i])&255];
  return (crc^0xffffffff)>>>0;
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
  view.setUint32(17,crc32(chunk.subarray(4,17)));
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

 // A densidade e o contorno são calculados com a medida de cada arte, inclusive na folha mista.
 async function renderPNG(project,baseGrid,opts){
  const grid=tileGrid(project,baseGrid,opts.index),dims=dimensions(grid,opts.dpi);
  const canvas=surface(dims.width,dims.height);
  try{
   paint(canvas,project,grid,opts);
   const data=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
   if(!data)throw Error('Não foi possível gerar o PNG. Tente uma resolução menor.');
   return withDensity(data,dims,grid);
  }finally{canvas.width=canvas.height=1}
 }

 function validRange(first,last,total){
  return Number.isInteger(first)&&Number.isInteger(last)&&first>=1&&last>=first&&last<=total;
 }

 // O índice original evita colisões entre textos iguais, vazios ou abreviados.
 function zipName(project,n,nameBy=''){
  const {batch,arts}=project;
  const base=(batch?'registro-':'arte-')+String(n).padStart(4,'0');
  if(nameBy==='')return base+'.png';
  let text;
  if(batch){
   const index=batch.fields.findIndex((_,i)=>String(i)===nameBy);
   if(index>=0)text=batch.rows[n-1].values[index];
  }else if(nameBy==='art')text=artName(arts[n-1]);
  if(typeof text!=='string')throw Error('Escolha uma opção válida para os nomes dos arquivos.');
  const suffix=text.normalize('NFD').replace(/[\u0300-\u036f]/g,'')
   .replace(/[^a-zA-Z0-9]+/g,'-').replace(/^-/,'').slice(0,48).replace(/-$/,'');
  return base+(suffix?'-'+suffix:'')+'.png';
 }

 // PKWARE APPNOTE §4.3. PNG já vem compactado. O ZIP usa método 0, nomes ASCII
 // numerados e partes Blob para não copiar todas as imagens para a memória do JS.
 async function pack(project,{first,last,nameBy,...opts},progress=()=>{},active=()=>true){
  const total=(project.batch?.rows||project.arts).length;
  if(!validRange(first,last,total))throw Error('Confira o intervalo de etiquetas.');
  const count=last-first+1,baseGrid=layout(project),files=[],directory=[];
  const now=new Date(),time=now.getHours()<<11|now.getMinutes()<<5|now.getSeconds()>>1;
  const date=(now.getFullYear()-1980)<<9|(now.getMonth()+1)<<5|now.getDate();
  let offset=0,dirLength=0;
  for(let n=first;n<=last;n++){
   if(!active())return null;
   const name=zipName(project,n,nameBy);
   const png=await renderPNG(project,baseGrid,{...opts,index:n-1});
   if(!active())return null;
   if(offset+dirLength+30+46+2*name.length+png.size+22>50000000)
    throw Error('O ZIP ultrapassaria 50 MB. Escolha um intervalo menor ou reduza a resolução.');
   let crc=0;
   const chunk=256*1024;
   for(let start=0;start<png.size;start+=chunk){
    const bytes=await png.slice(start,start+chunk).arrayBuffer();
    if(!active())return null;
    crc=crc32(new Uint8Array(bytes),crc);
   }
   const local=new Uint8Array(30+name.length),header=new DataView(local.buffer);
   header.setUint32(0,0x04034b50,true);
   header.setUint16(4,20,true);
   header.setUint16(10,time,true);header.setUint16(12,date,true);
   header.setUint32(14,crc,true);
   header.setUint32(18,png.size,true);header.setUint32(22,png.size,true);
   header.setUint16(26,name.length,true);
   for(let i=0;i<name.length;i++)local[30+i]=name.charCodeAt(i);
   const central=new Uint8Array(46+name.length),record=new DataView(central.buffer);
   record.setUint32(0,0x02014b50,true);
   record.setUint16(4,20,true);
   central.set(local.subarray(4,30),6);
   record.setUint32(42,offset,true);
   central.set(local.subarray(30),46);
   files.push(local,png);directory.push(central);
   offset+=local.length+png.size;dirLength+=central.length;
   progress(n-first+1,count);
  }
  if(!active())return null;
  const end=new DataView(new ArrayBuffer(22));
  end.setUint32(0,0x06054b50,true);
  end.setUint16(8,count,true);end.setUint16(10,count,true);
  end.setUint32(12,dirLength,true);end.setUint32(16,offset,true);
  return new Blob([...files,...directory,end],{type:'application/zip'});
 }

 let exporting=false;
 async function open(){
  if(exporting||busy||importing||!ready())return notify('Aguarde o carregamento e tente de novo.');
  await fontsLoaded;
  const source=s,project={...s},baseGrid=layout(project),batch=project.batch;
  const entries=batch?batch.rows:project.arts;
  let many=false,cancelled=false;
  modal('Exportar etiqueta em PNG',`
   <div id="pngBox">
    <div class="segments" role="group" aria-label="Arquivos para baixar" ${entries.length<2?'hidden':''}>
     <button id="pngOne" class="active" aria-pressed="true">Uma etiqueta</button>
     <button id="pngMany" aria-pressed="false">Lote (ZIP)</button>
    </div>
    <div class="pngSample"><canvas id="pngPreview" aria-label="Prévia da etiqueta"></canvas></div>
    <div id="pngSize" role="status"></div>
    <label class="pngField" id="pngSingle">${batch?'Registro':'Arte'}<select id="pngPick"></select></label>
    <div id="pngBatch" hidden>
     <div class="pngRange">
      <label>De<input id="pngFirst" type="text" inputmode="numeric" maxlength="4" value="1" aria-label="${batch?'Primeiro registro':'Primeira arte'}"></label>
      <label>Até<input id="pngLast" type="text" inputmode="numeric" maxlength="4" value="${entries.length}" aria-label="${batch?'Último registro':'Última arte'}"></label>
      <button id="pngAll" class="link">${batch?'Todos':'Todas'} (${entries.length})</button>
     </div>
     <p id="pngSummary" role="status"></p>
     <label class="pngField">Nomes<select id="pngNameBy" autocomplete="off" aria-describedby="pngExample">
      <option value="">Só número</option>
     </select></label>
     <p id="pngExample" role="status"></p>
     <p id="pngPrivacy" role="status" hidden>Quem receber o ZIP verá os nomes dos arquivos. Confira se há dados pessoais antes de compartilhar.</p>
    </div>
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
    <div id="pngProgress" hidden>
     <progress id="pngBar" aria-label="Progresso da exportação"></progress>
     <div id="pngStatus" role="status"></div>
     <button class="outline" id="pngCancel">Cancelar</button>
    </div>
   </div>`);
  const pick=$('pngPick'),dpi=$('pngDpi'),transparent=$('pngTransparent'),guide=$('pngGuide');
  const preview=$('pngPreview'),button=$('pngDownload'),error=$('pngError');
  const box=$('pngBox'),dialog=$('dialog'),one=$('pngOne'),manyButton=$('pngMany');
  const first=$('pngFirst'),last=$('pngLast'),all=$('pngAll');
  const nameBy=$('pngNameBy'),example=$('pngExample'),privacy=$('pngPrivacy');
  const progress=$('pngProgress'),bar=$('pngBar'),status=$('pngStatus'),cancel=$('pngCancel');
  const controls=[pick,dpi,transparent,guide,one,manyButton,first,last,all,nameBy,button];
  dialog.addEventListener('close',()=>{cancelled=true;box.remove()},{once:true});
  entries.forEach((entry,i)=>{
   const label=batch?entry.values.join(' · '):artName(entry);
   pick.add(new Option((i+1)+' · '+label.slice(0,80),i));
  });
  pick.value=batch?Batch.index:project.active;
  if(batch)batch.fields.forEach((title,i)=>nameBy.add(new Option('Nº + '+title,String(i))));
  else nameBy.add(new Option('Nº + nome da arte','art'));
  nameBy.value='';
  guide.checked=project.guide;
  const number=field=>/^\d+$/.test(field.value.trim())?Number(field.value):NaN;
  const choice=()=>({
   index:many?number(first)-1:+pick.value,first:number(first),last:number(last),
   transparent:transparent.checked,guide:guide.checked,dpi:+dpi.value,nameBy:nameBy.value
  });
  function refresh(){
   const opts=choice();
   button.textContent=many?'Baixar ZIP':'Baixar PNG';
   privacy.hidden=!many||opts.nameBy==='';
   example.textContent='';
   if(many&&!validRange(opts.first,opts.last,entries.length)){
    $('pngSummary').textContent='';
    error.textContent='Escolha um intervalo crescente de 1 a '+entries.length+'.';
    button.disabled=true;
    return;
   }
   const grid=tileGrid(project,baseGrid,opts.index);
   const q=520/Math.max(grid.w,grid.h);
   preview.width=Math.round(grid.w*q);preview.height=Math.round(grid.h*q);
   const {width,height,dpi,limited}=dimensions(grid,opts.dpi);
   $('pngSize').textContent=(many?'Prévia '+opts.first+' · ':'')+
    fmt(grid.w)+' × '+fmt(grid.h)+' mm · '+width+' × '+height+' px'+
    (limited?' · Resolução limitada a '+dpi+' dpi para poupar memória.':'');
   error.textContent='';
   button.disabled=false;
   if(many){
    try{example.textContent='Exemplo · '+zipName(project,opts.first,opts.nameBy)}
    catch(e){error.textContent=e.message;button.disabled=true;return}
    const count=opts.last-opts.first+1;
    const someLimited=project.mixed&&project.arts.slice(opts.first-1,opts.last).some((_,i)=>
     dimensions(tileGrid(project,baseGrid,i+opts.first-1),opts.dpi).limited);
    $('pngSummary').textContent=count+' PNG'+(count>1?'s':'')+' numerado'+(count>1?'s':'')+
     ', um por '+(batch?'registro':'arte')+', sem repetir cópias. Até 50 MB por ZIP.'+
     (someLimited&&!limited?' Algumas artes terão resolução reduzida para poupar memória.':'');
   }
   try{paint(preview,project,grid,opts)}
   catch{error.textContent='Não foi possível exibir esta etiqueta.';button.disabled=true}
  }
  function switchMode(value){
   many=value;
   for(const b of [one,manyButton]){
    const current=(b===manyButton)===many;
    b.classList.toggle('active',current);
    b.setAttribute('aria-pressed',current);
   }
   $('pngSingle').hidden=many;$('pngBatch').hidden=!many;
   refresh();
  }
  one.onclick=()=>switchMode(false);
  manyButton.onclick=()=>switchMode(true);
  first.oninput=last.oninput=refresh;
  all.onclick=()=>{first.value='1';last.value=String(entries.length);refresh()};
  cancel.onclick=()=>{cancelled=true;cancel.disabled=true;status.textContent='Cancelando…'};
  pick.onchange=dpi.onchange=transparent.onchange=guide.onchange=nameBy.onchange=refresh;
  refresh();
  button.onclick=async()=>{
   if(exporting||button.disabled)return;
   exporting=true;cancelled=false;
   for(const el of controls)el.disabled=true;
   error.textContent='';
   const active=()=>!cancelled&&button.isConnected&&dialog.open;
   const report=(done,count)=>{
    bar.max=count;bar.value=done;
    status.textContent='Gerando ZIP · '+done+' de '+count;
   };
   try{
    const opts=choice(),base=fileName(),ticket=many?undefined:LastExport.session();
    const name=base+(many?(batch?'-registros-':'-artes-')+opts.first+'-'+opts.last+'.zip':
     (batch?'-registro-':'-arte-')+(opts.index+1)+'.png');
    if(many){
     button.hidden=true;progress.hidden=false;cancel.disabled=false;
     report(0,opts.last-opts.first+1);cancel.focus();
    }else button.textContent='Gerando PNG…';
    const sameProject=()=>s===source&&s.arts===project.arts&&s.batch===batch;
    const blob=many?await pack(project,opts,report,()=>active()&&sameProject()):
     await renderPNG(project,baseGrid,opts);
    if(!active())return;
    if(!sameProject())throw Error('O projeto mudou. Feche e reabra a exportação.');
    const held=download(blob,name,ticket);
    if(many)globalThis.GeradorUso?.acao('zip');
    else globalThis.GeradorUso?.acao('png');
    dialog.close();
    if(held)notify('PNG gerado.',true);
   }catch(e){
    if(active())error.textContent=e.message||'Não foi possível gerar os arquivos. Tente uma resolução menor.';
   }finally{
    progress.hidden=true;button.hidden=false;
    for(const el of controls)el.disabled=false;
    button.textContent=many?'Baixar ZIP':'Baixar PNG';
    if(cancelled&&button.isConnected&&dialog.open){
     error.textContent='Exportação cancelada.';
     button.focus();
    }
    exporting=false;
   }
  };
 }
 return {open,dimensions,withDensity,paint,pack};
})();
