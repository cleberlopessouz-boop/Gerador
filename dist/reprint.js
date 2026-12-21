'use strict';
// Uma tiragem independente. Os índices originais associam cada cópia à sua arte ou linha.
const Reprint=(()=>{
 function plan(source,counts,respectSlots=true){
  const list=source.batch?.rows||source.arts;
  if(counts.length!==list.length||counts.some(n=>!Number.isInteger(n)||n<0||n>10000))
   throw Error('Use quantidades inteiras entre 0 e 10.000.');
  const total=counts.reduce((a,b)=>a+b,0);
  if(!total)throw Error('Indique as cópias desejadas. Deixe as outras em zero.');
  if(total>10000)throw Error('Escolha até 10.000 etiquetas por vez.');
  const numbered=list.map((item,i)=>({...item,qty:counts[i]}));
  const project=source.batch?
   {...source,arts:[{...source.arts[0],qty:total}],batch:{...source.batch,rows:numbered}}:
   {...source,arts:numbered};
  if(!respectSlots){
   project.skip=0;
   for(const key of ['omit','slotCols','slotRows'])delete project[key];
  }
  const sheet=layout(project);
  if(sheet.error)throw Error(sheet.error);
  return {project,sheet};
 }
 function open(exportPDF){
  if(busy||importing||!ready())return;
  const source=s,active=source.batch?Batch.index:source.active;
  const names=source.batch?source.batch.rows.map(r=>r.values.filter(Boolean).join(' · ')):source.arts.map(artName);
  const indexed=Records.indexRows({rows:names.map(name=>({values:[name],qty:1}))});
  const copies=names.map(()=>0);
  const occupied=!!(source.skip||source.omit?.length);
  modal('Reimprimir etiquetas',
   '<div class="reprint"><p>Monte um novo PDF com as cópias escolhidas. A lista e as quantidades do projeto ficam como estão.</p>'+
   '<input type="search" id="rpFind" placeholder="Buscar ou ir ao nº (#12)" aria-label="Buscar para reimprimir" autocomplete="off" maxlength="180">'+
   '<div class="rpTools"><button id="rpCurrent">1 da atual (#'+(active+1)+')</button><button id="rpClear">Limpar</button></div>'+
   '<div id="rpList" aria-label="Cópias para reimprimir" role="group"></div>'+
   '<div class="rpPages" id="rpPages"><button aria-label="Anteriores" id="rpPrev">‹</button><span id="rpCount"></span><button aria-label="Próximas" id="rpNext">›</button></div>'+
   '<label id="rpSlots"><input type="checkbox" id="rpExisting" checked> Pular as posições marcadas em Folha</label>'+
   '<p id="rpNote"></p><div role="status" id="rpTotal"></div>'+
   '<button class="primary" id="rpGo">Baixar PDF de reimpressão</button></div>');
  const search=$('rpFind'),list=$('rpList'),go=$('rpGo'),slots=$('rpExisting');
  search.hidden=names.length<2;
  $('rpSlots').hidden=!occupied;
  let start=active,visible,job;
  const size=6;
  function update(){
   const selected=copies.filter(n=>n!==0).length;
   const hidden=selected-visible.filter(r=>copies[r.index]!==0).length;
   $('rpClear').disabled=!selected;
   txt('rpNote',hidden?hidden+(hidden===1?' item da seleção está fora desta tela.':' itens da seleção estão fora desta tela.'):'');
   $('rpNote').hidden=!hidden;
   try{
    job=plan(source,copies,slots.checked);
    const {total,pages}=job.sheet;
    txt('rpTotal',total+(total===1?' etiqueta':' etiquetas')+' · '+pages+(pages===1?' folha':' folhas')+
     (occupied&&slots.checked?' · Posições preservadas':' · Folha nova'));
    go.disabled=false;
   }catch(err){
    go.disabled=true;job=null;txt('rpTotal',err.message);
   }
  }
  function render(){
   const {from,rows,length}=Records.windowOf(indexed,search.value,start,size);
   visible=rows;start=from;
   list.replaceChildren();list.scrollTop=0;
   $('rpPages').hidden=length<=size;
   $('rpPrev').disabled=from===0;$('rpNext').disabled=from+size>=length;
   txt('rpCount',(start+1)+'–'+(start+rows.length)+' de '+length);
   if(!rows.length)list.textContent='Nenhum resultado. Confira o nome ou o número.';
   for(const {index:i,name} of rows){
    const row=document.createElement('div'),id=i+1;
    row.innerHTML='<span></span><button>−</button><input inputmode="numeric" maxlength="5" autocomplete="off"><button>+</button>';
    const [title,minus,field,plus]=row.children;
    title.textContent='#'+id+' · '+name;
    title.title=name;
    field.setAttribute('aria-label','Cópias de '+id+' · '+name);
    minus.setAttribute('aria-label','Diminuir cópias de '+id);
    plus.setAttribute('aria-label','Aumentar cópias de '+id);
    function sync(){
     const n=copies[i];
     row.classList.toggle('chosen',n>0);
     field.setAttribute('aria-invalid',!Number.isInteger(n)||n>10000?'true':'false');
     minus.disabled=!n;plus.disabled=n>=10000;
    }
    function set(n){
     field.value=copies[i]=n;sync();update();
    }
    field.value=Number.isNaN(copies[i])?'':copies[i];
    field.oninput=()=>{
     copies[i]=/^\d*$/.test(field.value)?Number(field.value):NaN;
     sync();update();
    };
    field.onfocus=()=>field.select();
    field.onblur=()=>{if(field.value==='')field.value='0'};
    plus.onclick=()=>set((copies[i]||0)+1);
    minus.onclick=()=>set(Math.max(0,(copies[i]||0)-1));
    sync();list.append(row);
   }
   update();
  }
  $('rpCurrent').onclick=()=>{
   copies[active]=1;search.value='';start=active;render();
  };
  $('rpClear').onclick=()=>{copies.fill(0);render()};
  $('rpNext').onclick=()=>{start+=size;render()};
  $('rpPrev').onclick=()=>{start-=size;render()};
  slots.onchange=update;
  search.oninput=()=>{start=0;render()};
  go.onclick=()=>{
   if(!job||source!==s||busy||importing)return;
   $('dialog').close();exportPDF(null,job);
  };
  render();
 }
 return {plan,open};
})();
