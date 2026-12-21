'use strict';
const Amostra=(()=>{
 // Isolar a tiragem mantém os IDs que a revisão e a exportação usam.
 function plan(source,index){
  const items=source.batch?.rows||source.arts;
  if(!Number.isInteger(index)||!items[index])throw Error('Escolha uma etiqueta para o teste.');
  const active=source.batch?0:index;
  const one={...source,...formatOf(source,source.arts[active]),active,mixed:false,
   grid:'manual',cols:1,rows:1,shiftX:0,shiftY:0};
  const job=Reprint.plan(one,items.map((_,i)=>Number(i===index)),false);
  return {...job,sample:true};
 }
 function preview({project,sheet},label,paper){
  const cell=sheet.cells(0)[0],art=project.arts[project.active];
  const state={...project,...Batch.forRow(art,project.batch,cell.id,sheet)};
  const pad=Extras.bleed(project,sheet),width=cell.w+2*pad,height=cell.h+2*pad;
  const scale=560/Math.max(width,height);
  label.width=Math.max(1,Math.round(width*scale));
  label.height=Math.max(1,Math.round(height*scale));
  paintLabel(label,sheet,state,getArt(art),false,pad);
  const ratio=480/Math.max(sheet.width,sheet.height);
  paper.width=Math.round(sheet.width*ratio);paper.height=Math.round(sheet.height*ratio);
  const ctx=paper.getContext('2d');
  ctx.fillStyle='white';ctx.fillRect(0,0,paper.width,paper.height);
  ctx.scale(paper.width/sheet.width,paper.height/sheet.height);
  ctx.drawImage(label,cell.x-pad,cell.y-pad,width,height);
  Extras.markPreview(ctx,Extras.cropLines(project,sheet,[cell]),ratio);
  const size=(w,h)=>fmt(w)+' × '+fmt(h)+' mm';
  txt('sampleLabelSize',size(cell.w,cell.h));
  txt('samplePaperSize',size(sheet.width,sheet.height));
  txt('sampleNote','Uma etiqueta no centro de uma folha nova'+(project.mirror?', com impressão espelhada':'')+
   (pad?'. Sangria de '+fmt(pad)+' mm':'')+'.');
 }
 function open(){
  if(busy||importing||!ready())return;
  const source=s,arts=s.arts,batch=s.batch,grid=L;
  modal('Testar uma etiqueta','<div id="sampleBox">'+
   '<label>'+(batch?'Registro':'Arte')+' para teste<select id="samplePick"></select></label>'+
   '<div id="samplePreview"><figure><canvas id="sampleLabel" role="img" aria-label="Prévia da etiqueta"></canvas>'+
   '<figcaption>Etiqueta<strong id="sampleLabelSize"></strong></figcaption></figure>'+
   '<figure><canvas id="samplePaper" role="img" aria-label="Posição na folha"></canvas>'+
   '<figcaption>Folha<strong id="samplePaperSize"></strong></figcaption></figure></div>'+
   '<p id="sampleNote" role="status"></p>'+
   '<p>Imprima em papel comum a <strong>100%</strong>. A prova ignora posições usadas e deslocamentos da impressora. O projeto continua igual.</p>'+
   '<button class="primary" id="sampleDownload" disabled>Baixar PDF de teste</button></div>');
  const pick=$('samplePick'),go=$('sampleDownload'),box=$('samplePreview');
  const label=$('sampleLabel'),paper=$('samplePaper'),dialog=$('dialog');
  box.classList.toggle('sampleMirror',!!source.mirror);
  const list=batch?.rows||arts;
  list.forEach((item,i)=>{
   const name=batch?item.values.filter(Boolean).join(' · '):artName(item);
   pick.add(new Option((i+1)+' · '+name.slice(0,96),String(i)));
  });
  pick.value=String(batch?Batch.index:source.active);
  const current=()=>source===s&&s.arts===arts&&s.batch===batch&&grid===L&&
   !busy&&!importing&&ready()&&dialog.open&&go.isConnected;
  let job;
  function refresh(){
   job=null;go.disabled=true;box.hidden=true;
   if(!current())return;
   try{
    const next=plan(source,+pick.value);
    preview(next,label,paper);
    job=next;go.disabled=false;box.hidden=false;
   }catch(err){txt('sampleNote',err.message||'Não foi possível preparar o teste.')}
  }
  pick.onchange=refresh;
  go.onclick=()=>{
   if(!job||!current()||go.disabled)return;
   go.disabled=true;
   dialog.close();
   exportPDF(null,job);
  };
  dialog.addEventListener('close',()=>{label.width=paper.width=1},{once:true});
  fontsLoaded.then(refresh);
 }
 return {open,plan};
})();
