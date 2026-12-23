'use strict';
const GrowPanel=(()=>{
 const labels={cols:'Colunas',rows:'Linhas',gx:'Entre colunas',gy:'Entre linhas',mx:'Laterais',my:'Topo e base'};
 const spacing=['gx','gy','mx','my'];
 // Somente o rascunho recebe os novos ajustes, mesmo enquanto a pessoa digita.
 function distribute(project,values){
  const {grid,orientation}=values;
  if(!['portrait','landscape'].includes(orientation))throw Error('Escolha a orientação da folha.');
  const next={...project,orientation};
  if(!project.mixed){
   if(!['auto','manual'].includes(grid))throw Error('Escolha a distribuição.');
   next.grid=grid;
  }
  for(const key of !project.mixed&&grid==='manual'?Object.keys(labels):spacing){
   const raw=String(values[key]).trim(),n=Number(raw.replace(',','.'));
   const [lo,hi,step]=limits[key];
   const valid=step===1?/^\d+$/:/^(?:\d+(?:[,.]\d{0,2})?|[,.]\d{1,2})$/;
   if(!valid.test(raw)||bounded(key,n)!==n)
    throw Error('Use '+lo+' a '+hi+(step===1?'':' mm')+' em “'+labels[key]+'”.');
   next[key]=n;
  }
  return next;
 }
 // Uma nova quantidade afeta apenas a imagem selecionada, como na aba Imagens.
 function count(source,value){
  if(source.batch)return source;
  const n=Number(value);
  const min=!source.mixed&&source.arts.some((a,i)=>i!==source.active&&a.qty)?0:1;
  if(!/^\d+$/.test(value)||n<min||n>10000)throw Error('Digite de '+min+' a 10.000 cópias.');
  if(n===source.arts[source.active].qty)return source;
  return {...source,arts:source.arts.map((a,i)=>i===source.active?{...a,qty:n}:a)};
 }
 function draft(source,project,plan,n,cover=false){
  if(!Number.isInteger(n)||n<plan.min||n>plan.max)throw Error('Confira o tamanho escolhido.');
  const size=plan.at(n),warnings=[],patch=GrowArt.resize(project,size,warnings,plan.fill);
  for(const key of ['grid','orientation',...Object.keys(labels)])
   if(source[key]!==project[key])patch[key]=project[key];
  if(project.arts!==source.arts&&!patch.arts)patch.arts=project.arts;
  if(cover&&!project.batch&&!project.mixed&&project.arts.length===1){
   const [photo]=patch.arts||project.arts;
   const framing={fit:'cover',scale:100,dx:0,dy:0,fitRotated:true};
   if(Object.keys(framing).some(key=>framing[key]!==photo[key]))
    patch.arts=[{...photo,...framing}];
  }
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
 function control(key){
  const [lo,hi,step]=limits[key],unit=step===1?'':' em mm';
  return '<div class="growField">'+
   '<label for="grow-'+key+'">'+labels[key]+'</label>'+
   '<div class="stepper"><button aria-label="Diminuir '+labels[key].toLowerCase()+'" id="grow-less-'+key+'">−</button>'+
   '<input id="grow-'+key+'" type="text" inputmode="'+(step===1?'numeric':'decimal')+'" autocomplete="off" maxlength="6">'+
   '<button aria-label="Aumentar '+labels[key].toLowerCase()+'" id="grow-more-'+key+'">+</button></div>'+
   '<input type="range" aria-label="Ajustar '+labels[key].toLowerCase()+unit+'" min="'+lo+'" max="'+hi+'" step="'+step+'" id="grow-slide-'+key+'"></div>';
 }
 function distributionPanel(mixed){
  return '<div id="growDistribution" hidden>'+
   (mixed?'<p>O encaixe da folha mista distribui as peças de tamanhos diferentes.</p>':
    '<div id="growGridOptions"><div class="growSwitch" role="group" aria-label="Distribuição das etiquetas">'+
    '<button id="growAuto">Automática</button><button id="growManual">Manual</button></div>'+
    '<div class="growPair" id="growGridFields">'+control('cols')+control('rows')+'</div></div>')+
   '<h3>Espaçamento (mm)</h3><div class="growPair">'+control('gx')+control('gy')+'</div>'+
   '<h3>Margens mínimas (mm)</h3><div class="growPair">'+control('mx')+control('my')+'</div>'+
   '<h3>Orientação da folha</h3><div class="growSwitch" role="group" aria-label="Orientação da folha">'+
    '<button id="growPortrait">Retrato</button><button id="growLandscape">Paisagem</button></div>'+
   '</div>';
 }
 function open(){
  if(busy||importing||!ready())return;
  const source=s,arts=s.arts,original=L,art=selected(),format=formatOf(source),circle=format.shape==='circle';
  if(source.skip||source.omit?.length){
   modal('Aumentar tamanho da etiqueta','<p>Há posições reservadas. Para mudar o tamanho em uma folha nova, abra <strong>Folha → Posições da primeira folha → Reiniciar</strong>.</p>');
   return;
  }
  modal('Aumentar tamanho da etiqueta',
   '<div id="growBox">'+
    '<figure><div id="growStage"><canvas id="growCanvas" role="img" aria-label="Prévia da folha redimensionada"></canvas></div>'+
     '<figcaption><strong id="growTotal"></strong><span id="growPaper"></span><span id="growGrid"></span>'+
      '<strong id="growLive" hidden></strong></figcaption></figure>'+
    '<div class="growControls">'+
     '<div id="growTabs" class="growSwitch" role="group" aria-label="Ajustes da etiqueta">'+
      '<button id="growSizeTab" aria-pressed="true" aria-controls="growSizes">Tamanho</button>'+
      '<button id="growDistTab" aria-pressed="false" aria-controls="growDistribution">Distribuição</button></div>'+
     '<div id="growScroll">'+
     '<div id="growSingleBox" hidden>'+
      '<label><input type="checkbox" id="growSingle"><span>Uma por folha</span><small id="growSingleLimit"></small></label>'+
      '<label id="growPaperRow" hidden><input type="checkbox" id="growPaperShape"><span>Usar formato da folha</span></label>'+
      '<label id="growCoverRow" hidden><input type="checkbox" id="growCover"><span>Preencher com a foto</span><small>com recorte</small></label>'+
     '</div><div id="growSizes">'+
     '<div id="growCountBlock"><div id="growCountRow"><label for="growCount">Cópias da imagem<small id="growName"></small></label>'+
      '<div class="stepper"><button id="growLess" aria-label="Diminuir cópias">−</button>'+
      '<input type="text" inputmode="numeric" id="growCount" aria-label="Cópias da imagem" autocomplete="off" maxlength="5">'+
      '<button id="growMore" aria-label="Aumentar cópias">+</button></div></div>'+
     '<input type="range" id="growCountRange" step="1" aria-label="Ajustar cópias da imagem"></div>'+
     '<div class="growMeasure"><label for="growRange">'+(circle?'Diâmetro':'Largura × altura')+'</label>'+
      '<strong id="growSize"></strong></div>'+
     '<input type="range" id="growRange" step="1" aria-label="Tamanho da etiqueta" aria-describedby="growHint" disabled>'+
     '<div class="growShortcuts"><button id="growOrig" disabled>Tamanho atual</button>'+
      '<button id="growMax" disabled>'+(source.mixed?'Usar sugestão':'Usar máximo')+'</button></div>'+
     '<p id="growHint"></p></div>'+distributionPanel(source.mixed)+'</div>'+
     '<label id="growOneRow" hidden><input type="checkbox" id="growOne">Caber em uma folha</label>'+
     '<p id="growNote" role="status" hidden></p>'+
     '<div class="growActions"><button class="outline" id="growCancel">Cancelar</button>'+
      '<button class="primary" id="growApply" disabled>Aplicar tamanho</button></div>'+
    '</div></div>');
  const dialog=$('dialog'),apply=$('growApply'),range=$('growRange'),paper=$('growCanvas');
  const amount=$('growCount'),one=$('growOne'),max=$('growMax'),reset=$('growOrig');
  const single=$('growSingle'),paperShape=$('growPaperShape'),cover=$('growCover');
  const canCover=arts.length===1&&!source.batch&&!source.mixed&&!art.sticker&&art.src!==blankImage&&Layers.baseVisible(art.layers);
  $('growSingleBox').hidden=!!source.mixed;
  const previous=$('growLess'),more=$('growMore'),note=$('growNote');
  const current=()=>apply.isConnected&&dialog.open&&s===source&&s.arts===arts&&
   selected()===art&&L===original&&!busy&&!importing&&ready();
  const describe=({w,h})=>(circle?'Ø '+fmt(w):fmt(w)+' × '+fmt(h))+' mm';
  const originalSize=Math.round(100*Math.max(format.w,circle?format.w:format.h));
  const multi=arts.length>1,others=original.total-art.qty,minCount=!source.mixed&&others?0:1;
  const scope=source.batch?'O tamanho vale para toda a lista.':source.mixed?'Só esta imagem muda de tamanho.':
   multi?'Todas as imagens terão o mesmo tamanho.':'A arte acompanha o tamanho da etiqueta.';
  const rest=others?' Outras imagens somam '+others+(others===1?' cópia.':' cópias.'):'';
  txt('growName',artName(art));
  $('growCountBlock').hidden=!!source.batch;
  amount.value=art.qty;
  one.checked=!original.error&&original.pages===1;
  let project,plan,preview,frame=0,replan=true,desired=null,canRestore=false;
  let gridMode=source.grid,orientation=source.orientation;
  const fields=source.mixed?spacing:Object.keys(labels);
  function message(text){
   note.textContent=text;note.hidden=!text;
  }
  function fail(error){
   apply.disabled=true;preview=null;paper.hidden=true;
   txt('growTotal','Confira os ajustes');txt('growPaper','');txt('growGrid','');txt('growLive','');
   message(error.message);
  }
  function draw(){
   frame=0;
   if(!current())return;
   try{
    if(replan){
     replan=false;
     calculate();
    }
    if(!plan||plan.error)return;
    const n=+range.value;
    const progress=(n-plan.min)/Math.max(1,plan.max-plan.min);
    range.style.setProperty('--p',progress*100+'%');
    const measure=describe(plan.at(n));
    txt('growSize',measure);txt('growLive',measure);range.setAttribute('aria-valuetext',measure);
    reset.disabled=!canRestore||(!plan.fill&&n===originalSize);
    max.setAttribute('aria-pressed',n===plan.max);
    const result=draft(source,project,plan,n,canCover&&single.checked&&cover.checked);
    const {grid,next,index,warnings}=result;
    const q=620/Math.max(grid.width,grid.height);
    paper.width=Math.round(grid.width*q);paper.height=Math.round(grid.height*q);
    paintSheet(paper,next,grid,index);
    paper.hidden=false;
    const total=grid.total+(grid.total===1?' etiqueta em ':' etiquetas em ')+grid.pages+(grid.pages===1?' folha':' folhas');
    txt('growTotal',total);
    txt('growPaper',(source.size==='custom'?'Papel':source.size)+' · '+fmt(grid.width)+' × '+fmt(grid.height)+' mm'+
     (grid.pages>1?' · Folha '+(index+1):''));
    txt('growGrid',source.mixed?'Folha mista':grid.cols+(grid.cols===1?' coluna':' colunas')+' × '+grid.rows+(grid.rows===1?' linha':' linhas'));
    apply.disabled=!Object.keys(result.patch).length;
    const limit=n===plan.max;
    const tip=single.checked?(cover.checked?'A foto fica centralizada. Confira o recorte antes de aplicar.':
     plan.fill?'O retângulo acompanha a área útil da folha. A arte mantém a proporção.':
     'Uma cópia por página, com a proporção original. Para ajustar as margens, abra Distribuição.'):
     limit&&!source.mixed&&next.grid==='manual'?'A grade de '+grid.cols+' × '+grid.rows+' limita o tamanho.':
     limit&&n===plan.now&&!source.mixed&&grid.total>1?'Para ampliar mais, use Uma por folha ou reduza as cópias.':'';
    txt('growHint',(tip||scope)+rest);
    if(!source.mixed&&(source.grid==='manual'||gridMode==='manual'))warnings.push('Em papel pré-cortado, mantenha as medidas do gabarito.');
    message(warnings.join(' '));
    preview=result;
   }catch(e){fail(e)}
  }
  function schedule(){
   preview=null;apply.disabled=true;
   if(!frame)frame=requestAnimationFrame(draw);
  }
  function calculate(){
   const row=$('growOneRow');
   plan=null;
   txt('growSingleLimit','');
   $('growPaperRow').hidden=!single.checked||format.shape!=='rect';
   $('growCoverRow').hidden=!single.checked||!canCover;
   if(!source.mixed)$('growGridOptions').hidden=single.checked;
   row.hidden=true;
   try{
    const values={grid:gridMode,orientation};
    for(const key of fields)values[key]=$('grow-'+key).value;
    // A grade original continua disponível ao desmarcar a opção ou cancelar.
    if(single.checked)Object.assign(values,{grid:'manual',cols:1,rows:1});
    project=distribute(count(source,amount.value),values);
    const base=layout(project);
    row.hidden=(!source.mixed&&project.grid==='manual')||(base.pages<=1&&!base.error.includes('250 folhas'));
    if(single.checked&&base.total>250)throw Error('Uma por folha permite até 250 cópias por PDF. Reduza as cópias ou desmarque a opção.');
    plan=Grow.plan(project,!row.hidden&&one.checked,single.checked&&paperShape.checked);
    if(!source.mixed){
     const solo=single.checked?plan:Grow.plan({...project,grid:'manual',cols:1,rows:1});
     if(!solo.error)txt('growSingleLimit','até '+describe(solo.at(solo.max)));
    }
    if(plan.error)throw Error(plan.error);
    // A grade de base ainda usa as medidas originais com a orientação e
    // margens do rascunho. Nunca ofereça restaurar uma medida que não cabe.
    canRestore=!base.error&&base.pages<=plan.pages;
    range.min=plan.min;range.max=plan.max;range.value=clamp(desired??plan.max,plan.min,plan.max);
    range.disabled=plan.min===plan.max;
    max.disabled=false;
   }catch(e){
    range.disabled=reset.disabled=max.disabled=true;
    txt('growSize','—');range.setAttribute('aria-valuetext','Indisponível');
    txt('growHint',scope+rest);fail(e);
   }
  }
  function refresh(){replan=true;schedule()}
  // A barra começa na faixa de uso comum. Ao atingir o fim, ela se estende
  // para chegar também aos limites do editor. A digitação aceita toda a faixa.
  function bind(field,slide,less,plus,[lo,hi,step],start,changed){
   slide.min=lo;slide.max=Math.min(hi,Math.max(start,Number(field.value.replace(',','.'))));
   function sync(){
    const value=Number(field.value.replace(',','.'));
    if(Number.isFinite(value)&&value>+slide.max)slide.max=Math.min(hi,value);
    slide.value=Number.isFinite(value)?value:lo;
    less.disabled=+slide.value<=lo;
    plus.disabled=+slide.value>=hi;
    slide.style.setProperty('--p',100*(+slide.value-lo)/(+slide.max-lo)+'%');
   }
   function set(n){
    field.value=fmt(+clamp(n,lo,hi).toFixed(2));sync();changed();
   }
   field.onfocus=()=>field.select();
   field.onkeydown=e=>{if(e.key==='Enter')field.blur()};
   field.oninput=()=>{sync();changed()};
   slide.oninput=()=>set(+slide.value);
   slide.onchange=()=>{
    if(+slide.value===+slide.max&&+slide.max<hi){slide.max=Math.min(hi,2*slide.max);sync()}
   };
   const delta=step===1?1:.1;
   less.onclick=()=>set(+slide.value-delta);
   plus.onclick=()=>set(+slide.value+delta);
   sync();
   return set;
  }
  const setters={};
  for(const key of fields){
   const field=$('grow-'+key);
   field.value=fmt(source[key]);
   setters[key]=bind(field,$('grow-slide-'+key),$('grow-less-'+key),$('grow-more-'+key),
    limits[key],limits[key][2]===1?20:30,refresh);
  }
  if(!source.batch)bind(amount,$('growCountRange'),previous,more,[minCount,10000,1],100,()=>{
   desired=null;refresh();
  });
  function switchPair(left,right,second,choose){
   function show(value){
    left.setAttribute('aria-pressed',!value);right.setAttribute('aria-pressed',value);
   }
   show(second);
   left.onclick=()=>{show(false);choose(false)};
   right.onclick=()=>{show(true);choose(true)};
  }
  switchPair($('growSizeTab'),$('growDistTab'),false,distribution=>{
   $('growSizes').hidden=distribution;
   $('growDistribution').hidden=$('growLive').hidden=!distribution;
   $('growScroll').scrollTop=0;
  });
  switchPair($('growPortrait'),$('growLandscape'),orientation==='landscape',landscape=>{
   orientation=landscape?'landscape':'portrait';refresh();
  });
  if(!source.mixed){
   $('growGridFields').hidden=gridMode==='auto';
   switchPair($('growAuto'),$('growManual'),gridMode==='manual',manual=>{
    const currentGrid=preview?.grid||original;
    if(manual&&gridMode!=='manual'){
     setters.cols(Math.max(1,currentGrid.cols));
     setters.rows(Math.max(1,currentGrid.rows));
    }
    $('growGridFields').hidden=!manual;
    gridMode=manual?'manual':'auto';refresh();
   });
  }
  one.onchange=()=>{desired=null;refresh()};
  single.onchange=()=>{
   if(!single.checked){paperShape.checked=false;cover.checked=false}
   desired=null;refresh();
  };
  paperShape.onchange=()=>{desired=null;refresh()};
  cover.onchange=schedule;
  range.oninput=()=>{desired=+range.value===plan.max?null:+range.value;schedule()};
  reset.onclick=()=>{
   if(reset.disabled||replan)return;
   desired=originalSize;
   if(plan.fill){paperShape.checked=false;refresh()}
   else{range.value=originalSize;schedule()}
  };
  max.onclick=()=>{desired=null;range.value=plan.max;schedule()};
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
  refresh();
  fontsLoaded.then(()=>{if(current()&&plan&&!plan.error)schedule()});
 }
 return {count,distribute,draft,open};
})();
