'use strict';
// Mede com o mesmo encaixe do PDF. Uma estimativa de área sozinha não garante que a peça cabe.
const Fill=(()=>{
 function eligible(source,index){
  return !!source?.mixed&&!source.batch&&Array.isArray(source.arts)&&Number.isInteger(index)&&!!source.arts[index];
 }
 function attempt(source,index,extra,before){
  const art=source.arts[index];
  if(before.error||!Number.isInteger(extra)||extra<1||art.qty+extra>10000)return null;
  const arts=source.arts.slice();
  arts[index]={...art,qty:art.qty+extra};
  const project={...source,packing:'auto',arts},sheet=layout(project);
  return sheet.error||sheet.pages>before.pages?null:{project,sheet,index,extra};
 }
 function plan(source,index,extra){
  return eligible(source,index)?attempt(source,index,extra,layout(source)):null;
 }
 function suggest(source,index,before){
  if(!eligible(source,index))return null;
  before??=layout(source);
  if(before.error)return null;
  const area=source.arts.map((_,i)=>{
   const {w,h}=tileGrid(source,before,i);
   return (w+source.gx)*(h+source.gy);
  });
  const occupied=source.arts.reduce((sum,a,i)=>sum+a.qty*area[i],0);
  const available=(before.width-2*source.mx+source.gx)*(before.height-2*source.my+source.gy)*before.pages;
  let high=Math.min(10000-source.arts[index].qty,Math.floor((available-occupied+1e-5)/area[index]));
  const probe=n=>attempt(source,index,n,before);
  if(high<1)return null;
  // O arranjo pode mudar com a quantidade. Em kits pequenos tente cada valor, do maior ao menor.
  if(high<=32&&before.total<500){
   for(let n=high;n;n--){const option=probe(n);if(option)return option}
   return null;
  }
  // Em projetos extensos, limite o trabalho e só ofereça uma sugestão efetivamente testada.
  let best=probe(1),low=2;
  if(before.total>=10000)return best;
  while(low<=high){
   const mid=Math.floor((low+high)/2),option=probe(mid);
   if(option){best=option;low=mid+1}else high=mid-1;
  }
  return best;
 }
 function preview(canvas,job,p){
  const {sheet,project,index}=job;
  const k=420/Math.max(sheet.width,sheet.height);
  canvas.width=Math.round(sheet.width*k);canvas.height=Math.round(sheet.height*k);
  const ctx=canvas.getContext('2d');
  ctx.scale(k,k);
  if(project.mirror){ctx.translate(sheet.width,0);ctx.scale(-1,1)}
  for(const c of sheet.cells(p)){
   ctx.save();ctx.translate(c.x,c.y);outline(ctx,c,0);
   ctx.fillStyle=c.id===index?'#dcd3ff':'#eff0f5';
   ctx.strokeStyle=c.id===index?'#6443dc':'#818598';
   ctx.lineWidth=.9/k;ctx.fill();ctx.stroke();ctx.restore();
  }
 }
 function open(){
  if(busy||importing||!s.mixed||s.batch)return;
  if(L.error)return notify(L.error);
  const source=s,before=L,cache=new Map();
  modal('Cópias extras',
   '<div class="fillCopies"><p>Escolha uma peça para usar as sobras do papel. O encaixe automático pode mudar a posição das artes.</p>'+
   '<label>Peça<select id="fillPiece"></select></label>'+
   '<div class="fillInputs"><label>Quantas a mais?<input id="fillNumber" inputmode="numeric" maxlength="5" autocomplete="off"></label>'+
   '<button id="fillSuggest" class="outline">Sugerir</button></div>'+
   '<div id="fillMessage" role="status"></div>'+
   '<div id="fillDiagram"><canvas aria-hidden="true"></canvas><p>Em roxo, todas as cópias da peça escolhida.</p>'+
   '<div id="fillPager"><button aria-label="Folha anterior" id="fillPrev">‹</button><span id="fillPage"></span><button aria-label="Próxima folha" id="fillNext">›</button></div></div>'+
   '<button id="fillConfirm" class="primary">Adicionar cópias</button></div>');
  const choice=$('fillPiece'),input=$('fillNumber'),confirm=$('fillConfirm'),suggestion=$('fillSuggest');
  const diagram=$('fillDiagram'),canvas=diagram.querySelector('canvas');
  let job,previewPage=0;
  source.arts.forEach((art,i)=>{
   const {w,h}=tileGrid(source,before,i);
   choice.add(new Option((i+1)+'. '+artName(art)+' · '+fmt(w)+' × '+fmt(h)+' mm',String(i)));
  });
  function draw(){
   preview(canvas,job,previewPage);
   $('fillPager').hidden=job.sheet.pages===1;
   $('fillPrev').disabled=!previewPage;
   $('fillNext').disabled=previewPage+1>=job.sheet.pages;
   txt('fillPage','Folha '+(previewPage+1)+' de '+job.sheet.pages);
  }
  function show(option,reason){
   job=option;confirm.disabled=!job;diagram.hidden=!job;
   if(!job){
    txt('fillMessage',reason);
    confirm.textContent='Adicionar cópias';
    return;
   }
   const {index,extra,project,sheet}=job;
   previewPage=sheet.pages-1;
   txt('fillMessage',artName(project.arts[index])+' · '+source.arts[index].qty+' → '+project.arts[index].qty+
    ' · Total de '+sheet.total+' peças em '+sheet.pages+(sheet.pages===1?' folha.':' folhas.'));
   confirm.textContent='Adicionar '+extra+(extra===1?' cópia':' cópias');
   draw();
  }
  function propose(){
   const i=+choice.value;
   const answer=cache.has(i)?attempt(source,i,cache.get(i),before):suggest(source,i,before);
   cache.set(i,answer?.extra||0);
   input.value=answer?.extra||'';
   show(answer,'Não encontramos espaço para esta peça. Experimente outra ou ajuste a quantidade.');
  }
  input.oninput=()=>{
   const n=/^\d+$/.test(input.value)?Number(input.value):0;
   show(attempt(source,+choice.value,n,before),!n?'Informe uma quantidade inteira maior que zero.':
    source.arts[+choice.value].qty+n>10000?'Limite de 10.000 cópias por arte.':'Essa quantidade exigiria mais papel. Tente um valor menor.');
  };
  input.onfocus=()=>input.select();
  choice.onchange=suggestion.onclick=propose;
  $('fillPrev').onclick=()=>{if(job&&previewPage){previewPage--;draw()}};
  $('fillNext').onclick=()=>{if(job&&previewPage+1<job.sheet.pages){previewPage++;draw()}};
  confirm.onclick=()=>{
   if(!job||source!==s||busy||importing)return;
   $('dialog').close();
   page=previewPage;
   update({arts:job.project.arts,packing:'auto'});
   changeMode('sheet');
   notify('Quantidade atualizada. Use Desfazer para voltar.');
   globalThis.GeradorUso?.acao('extras');
  };
  // Comece pela peça de menor área para encontrar sobras também em kits com topo grande.
  const area=i=>{const box=tileGrid(source,before,i);return box.w*box.h};
  choice.value=String(source.arts.reduce((id,_,i)=>area(i)<area(id)?i:id,source.active));
  propose();
 }
 return {plan,suggest,open};
})();
