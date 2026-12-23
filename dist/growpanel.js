'use strict';
const GrowPanel=(()=>{
 // Uma nova quantidade afeta apenas a imagem selecionada, como na aba Imagens.
 function count(source,value){
  if(source.batch)return source;
  const n=Number(value);
  const min=!source.mixed&&source.arts.some((a,i)=>i!==source.active&&a.qty)?0:1;
  if(!/^\d+$/.test(value)||n<min||n>10000)throw Error('Digite de '+min+' a 10.000 cópias.');
  if(n===source.arts[source.active].qty)return source;
  return {...source,arts:source.arts.map((a,i)=>i===source.active?{...a,qty:n}:a)};
 }
 function draft(source,project,plan,n){
  if(!Number.isInteger(n)||n<plan.min||n>plan.max)throw Error('Confira o tamanho escolhido.');
  const size=plan.at(n),warnings=[],patch=GrowArt.resize(project,size,warnings);
  if(project.arts!==source.arts&&!patch.arts)patch.arts=project.arts;
  const next={...source,...patch},grid=layout(next);
  if(grid.error)throw Error(grid.error);
  if(grid.pages>plan.pages)throw Error('Este encaixe exige mais folhas. Deslize um pouco ou volte à sugestão.');
  if(source.edgeMarks&&Extras.markStatus(next,grid))warnings.push('As marcas de corte ficariam sem espaço. Confira as margens.');
  if(source.bleed&&Extras.bleed(next,grid)<source.bleed-1e-6)warnings.push('A sangria fica limitada neste tamanho.');
  // Em kits, a peça escolhida pode estar só na segunda folha.
  let index=0;
  if(source.mixed){
   while(index<grid.pages-1&&!grid.cells(index).some(c=>c.id===source.active))index++;
  }
  return {patch,next,grid,index,size,warnings};
 }
 function open(){
  if(busy||importing||!ready())return;
  const source=s,arts=s.arts,original=L,art=selected(),circle=formatOf(source).shape==='circle';
  if(source.skip||source.omit?.length){
   modal('Aumentar tamanho da etiqueta','<p>Há posições reservadas. Para mudar o tamanho em uma folha nova, abra <strong>Folha → Posições da primeira folha → Reiniciar</strong>.</p>');
   return;
  }
  modal('Aumentar tamanho da etiqueta',
   '<div id="growBox">'+
    '<figure><div id="growStage"><canvas id="growCanvas" role="img" aria-label="Prévia da folha redimensionada"></canvas></div>'+
     '<figcaption><strong id="growTotal"></strong><span id="growPaper"></span></figcaption></figure>'+
    '<div class="growControls">'+
     '<div id="growCountRow"><label for="growCount">Cópias da imagem<small id="growName"></small></label>'+
      '<div class="stepper"><button id="growLess" aria-label="Diminuir cópias">−</button>'+
      '<input type="text" inputmode="numeric" id="growCount" aria-label="Cópias da imagem" autocomplete="off" maxlength="5">'+
      '<button id="growMore" aria-label="Aumentar cópias">+</button></div></div>'+
     '<label id="growOneRow" hidden><input type="checkbox" id="growOne">Caber em uma folha</label>'+
     '<div class="growMeasure"><label for="growRange">'+(circle?'Diâmetro':'Largura × altura')+'</label>'+
      '<strong id="growSize"></strong></div>'+
     '<input type="range" id="growRange" step="1" aria-label="Tamanho da etiqueta" aria-describedby="growHint">'+
     '<div class="growShortcuts"><button id="growOrig">Tamanho atual</button>'+
      '<button id="growMax">'+(source.mixed?'Usar sugestão':'Usar máximo')+'</button></div>'+
     '<p id="growHint"></p><p id="growNote" role="status" hidden></p>'+
     '<div class="growActions"><button class="outline" id="growCancel">Cancelar</button>'+
      '<button class="primary" id="growApply" disabled>Aplicar tamanho</button></div>'+
    '</div></div>');
  const dialog=$('dialog'),apply=$('growApply'),range=$('growRange'),paper=$('growCanvas');
  const amount=$('growCount'),one=$('growOne'),max=$('growMax'),reset=$('growOrig');
  const previous=$('growLess'),more=$('growMore'),note=$('growNote');
  const current=()=>apply.isConnected&&dialog.open&&s===source&&s.arts===arts&&
   selected()===art&&L===original&&!busy&&!importing&&ready();
  const describe=({w,h})=>(circle?'Ø '+fmt(w):fmt(w)+' × '+fmt(h))+' mm';
  const multi=arts.length>1,others=original.total-art.qty,minCount=!source.mixed&&others?0:1;
  const scope=source.batch?'O tamanho vale para toda a lista.':source.mixed?'Só esta imagem muda de tamanho.':
   multi?'Todas as imagens terão o mesmo tamanho.':'A arte acompanha o tamanho da etiqueta.';
  const rest=others?' Outras imagens somam '+others+(others===1?' cópia.':' cópias.'):'';
  txt('growName',artName(art));
  $('growCountRow').hidden=!!source.batch;
  amount.value=art.qty;
  one.checked=!original.error&&original.pages===1;
  let project,plan,preview,frame=0;
  function message(text){
   note.textContent=text;note.hidden=!text;
  }
  function fail(error){
   apply.disabled=true;preview=null;paper.hidden=true;
   txt('growTotal','Confira os ajustes');txt('growPaper','');
   message(error.message);
  }
  function draw(){
   frame=0;
   if(!current()||!plan||plan.error)return;
   try{
    const n=+range.value;
    const progress=(n-plan.min)/Math.max(1,plan.max-plan.min);
    range.style.setProperty('--p',progress*100+'%');
    const measure=describe(plan.at(n));
    txt('growSize',measure);range.setAttribute('aria-valuetext',measure);
    reset.disabled=plan.now>plan.max||plan.now<plan.min||n===plan.now||!!original.error;
    max.setAttribute('aria-pressed',n===plan.max);
    const result=draft(source,project,plan,n);
    const {grid,next,index,warnings}=result;
    const q=620/Math.max(grid.width,grid.height);
    paper.width=Math.round(grid.width*q);paper.height=Math.round(grid.height*q);
    paintSheet(paper,next,grid,index);
    paper.hidden=false;
    const total=grid.total+(grid.total===1?' etiqueta em ':' etiquetas em ')+grid.pages+(grid.pages===1?' folha':' folhas');
    txt('growTotal',total);
    txt('growPaper',(source.size==='custom'?'Papel':source.size)+' · '+fmt(grid.width)+' × '+fmt(grid.height)+' mm'+
     (grid.pages>1?' · Folha '+(index+1):''));
    apply.disabled=!Object.keys(result.patch).length;
    const limit=n===plan.max&&n===plan.now;
    const tip=limit?(source.grid==='manual'&&!source.mixed?'A grade manual limita o tamanho.':
     !source.batch&&grid.total>1?'Para ampliar mais, reduza as cópias.':'A etiqueta já está no tamanho sugerido.'):'';
    txt('growHint',(tip||scope)+rest);
    if(source.grid==='manual'&&!source.mixed)warnings.push('Em papel pré-cortado, mantenha as medidas do gabarito.');
    message(warnings.join(' '));
    preview=result;
   }catch(e){fail(e)}
  }
  function schedule(){
   preview=null;apply.disabled=true;
   if(!frame)frame=requestAnimationFrame(draw);
  }
  function calculate(){
   if(!current())return;
   previous.disabled=+amount.value<=minCount;more.disabled=+amount.value>=10000;
   const row=$('growOneRow');
   plan=null;
   try{
    project=count(source,amount.value);
    const base=project===source?original:layout(project);
    row.hidden=base.pages<=1&&!base.error.includes('250 folhas');
    plan=Grow.plan(project,!row.hidden&&one.checked);
    if(plan.error)throw Error(plan.error);
    range.min=plan.min;range.max=plan.max;range.value=plan.max;
    range.disabled=plan.min===plan.max;
    max.disabled=false;
    schedule();
   }catch(e){
    range.disabled=reset.disabled=max.disabled=true;
    txt('growSize','—');range.setAttribute('aria-valuetext','Indisponível');
    txt('growHint',scope+rest);fail(e);
   }
  }
  amount.onfocus=()=>amount.select();
  amount.oninput=one.onchange=calculate;
  amount.onkeydown=e=>{if(e.key==='Enter')amount.blur()};
  for(const b of [previous,more])b.onclick=()=>{
   amount.value=clamp((Number(amount.value)||0)+(b===more?1:-1),minCount,10000);calculate();
  };
  range.oninput=schedule;
  reset.onclick=()=>{range.value=plan.now;schedule()};
  max.onclick=()=>{range.value=plan.max;schedule()};
  $('growCancel').onclick=()=>dialog.close();
  apply.onclick=()=>{
   if(!current()||!preview||apply.disabled)return;
   const {patch,index,size}=preview;
   dialog.close();page=index;
   mode='sheet';zoom=1;offset={x:0,y:0};
   update(patch);
   notify('Tamanho aplicado · '+describe(size));
  };
  dialog.addEventListener('close',()=>{
   cancelAnimationFrame(frame);paper.width=paper.height=1;
   preview=plan=project=null;
  },{once:true});
  calculate();
  fontsLoaded.then(()=>{if(current()&&plan&&!plan.error)schedule()});
 }
 return {count,draft,open};
})();
