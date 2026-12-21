'use strict';
// Conferência local da lista. Cada registro tem uma prévia, mesmo quando se repete na folha.
const Records=(()=>{
 const fold=value=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
 const entry=({values,qty},index,pages=[])=>({
  index,qty,name:values.filter(Boolean).join(' · '),search:fold(values.join(' ')),pages
 });
 function indexRows(batch,sheet){
  const rows=batch.rows.map((row,i)=>entry(row,i));
  // Cortar e empilhar pode distribuir um único nome em folhas não consecutivas.
  if(sheet&&!sheet.error)for(let p=0;p<sheet.pages;p++){
   for(const {id} of sheet.cells(p)){
    const pages=rows[id].pages;
    if(pages[pages.length-1]!==p+1)pages.push(p+1);
   }
  }
  return rows;
 }
 function pageText(pages){
  const parts=[];
  for(let i=0;i<pages.length;i++){
   const first=pages[i];
   while(pages[i+1]===pages[i]+1)i++;
   parts.push(first===pages[i]?String(first):first+'–'+pages[i]);
  }
  return (pages.length===1?'Folha ':'Folhas ')+parts.join(', ');
 }
 function windowOf(items,query,start,size){
  const term=fold(query),pick=/^#(\d+)$/.exec(term);
  const matches=pick?items.filter(a=>a.index+1===Number(pick[1])):
   term?items.filter(a=>a.search.includes(term)):items;
  const length=matches.length;
  const from=Math.max(0,Math.floor(Math.min(length-1,start)/size)*size);
  return {length,from,rows:matches.slice(from,from+size)};
 }
 function draw(canvas,state,sheet,index,base){
  const art=Batch.forRow(state.arts[0],state.batch,index,sheet);
  const scale=352/Math.max(sheet.w,sheet.h);
  canvas.width=Math.max(1,Math.round(sheet.w*scale));
  canvas.height=Math.max(1,Math.round(sheet.h*scale));
  paintLabel(canvas,sheet,{...state,...formatOf(state),...art},base);
  canvas.cutPaths=null;
  // Mesmos limites e medidas da revisão do PDF, só para o registro visível.
  return Preflight.inspect(state,sheet,images,()=>base,undefined,new Set([index]));
 }
 // Copie só a linha em edição. A lista original ainda pertence ao histórico.
 function editBatch(project,index,values){
  const batch=project.batch,original=batch?.rows[index];
  if(!Number.isInteger(index)||!original||!Array.isArray(values)||values.length!==batch.fields.length)
   throw Error('Abra o registro novamente para editar.');
  const edited=Array.from(values,(value,i)=>{
   if(typeof value!=='string'||/[\0\uD800-\uDFFF]/u.test(value))throw Error('Confira os caracteres do campo “'+batch.fields[i]+'”.');
   return value===original.values[i]?value:value.trim().replace(/[\r\n\t]+/g,' ');
  });
  if(edited.every((v,i)=>v===original.values[i]))return batch;
  const row={...original,values:edited};
  Batch.validate({fields:batch.fields,rows:[row]},[index]);
  const next={...batch,rows:batch.rows.slice()};
  next.rows[index]=row;
  Codes.validateProject({...project,batch:next});
  return next;
 }
 function editor(project,sheet,row,image,saved){
  const {index,qty}=row,original=project.batch,values=original.rows[index].values;
  const box=document.createElement('dialog');
  box.id='recordEditor';
  box.setAttribute('aria-labelledby','recordEditorTitle');
  box.setAttribute('aria-describedby','recordScope');
  box.innerHTML='<form><h2 id="recordEditorTitle">Editar registro #'+(index+1)+'</h2>'+
   '<p id="recordScope">'+(qty===1?'A mudança vale só para esta etiqueta.':'A mudança vale para as '+qty+' cópias deste registro.')+' O arquivo original continua igual.</p>'+
   '<div class="recordDraft"><div class="recordSample"><canvas id="recordPreview" role="img" aria-label="Prévia da etiqueta"></canvas>'+
   '<p id="recordError" role="alert"></p></div><div id="recordFields"></div></div>'+
   '<details hidden><summary></summary><ul></ul></details>'+
   '<div class="recordButtons"><button type="button" class="outline" id="recordCancel">Cancelar</button>'+
   '<button type="submit" class="primary" id="recordSave" disabled>Salvar</button></div></form>';
  const find=selector=>box.querySelector(selector),form=find('form'),save=find('#recordSave');
  const preview=find('canvas'),error=find('#recordError'),notes=find('details'),list=find('ul');
  const inputs=original.fields.map((field,i)=>{
   const label=document.createElement('label'),input=document.createElement('input');
   label.textContent=field;
   input.id='recordField'+i;input.type='text';input.autocomplete='off';input.autocapitalize='off';
   input.value=values[i];input.defaultValue=input.value;
   input.setAttribute('aria-describedby','recordError');
   label.append(input);find('#recordFields').append(label);return input;
  });
  let frame;
  function refresh(){
   cancelAnimationFrame(frame);
   save.disabled=true;notes.hidden=true;
   if(!box.open)return;
   try{
    if(s!==project||s.batch!==original||busy||importing)throw Error('A lista mudou. Feche a galeria e abra o registro novamente.');
    const batch=editBatch(project,index,inputs.map((el,i)=>el.value===el.defaultValue?values[i]:el.value));
    const warnings=draw(preview,{...project,batch},sheet,index,image());
    error.textContent='';preview.hidden=false;
    list.replaceChildren();
    if(warnings.length){
     find('summary').textContent=warnings.length+(warnings.length===1?' aviso de impressão':' avisos de impressão');
     for(const {title,message} of warnings){
      const li=document.createElement('li');
      li.textContent=title+' · '+message;list.append(li);
     }
     notes.hidden=false;
    }
    save.disabled=batch===original;
    return batch;
   }catch(e){
    error.textContent=e.message;preview.hidden=true;
   }
  }
  form.oninput=()=>{
   cancelAnimationFrame(frame);
   frame=requestAnimationFrame(refresh);
  };
  form.onsubmit=e=>{
   e.preventDefault();
   const batch=refresh();
   if(!batch||batch===original)return;
   update({batch});
   box.close();saved(index,original,batch);
  };
  find('#recordCancel').onclick=()=>box.close();
  box.addEventListener('close',()=>{cancelAnimationFrame(frame);box.remove()},{once:true});
  document.body.append(box);box.showModal();
  Promise.resolve(fontsLoaded).then(refresh);
 }
 function open(){
  if(!s.batch||busy||importing||!ready())return;
  let project=s;
  const sheet=L,items=indexRows(project.batch,sheet);
  const dialog=document.createElement('dialog');
  dialog.id='records';
  dialog.setAttribute('aria-labelledby','recordsTitle');
  dialog.innerHTML='<div class="title"><h2 id="recordsTitle">Conferir etiquetas</h2><button autofocus class="exitRecords">Fechar</button></div>'+
   '<input type="search" placeholder="Buscar dados ou nº (#12)" aria-label="Buscar nas etiquetas" maxlength="180" autocomplete="off">'+
   '<div class="recordNotice"><p role="status">Toque na arte para abrir o registro ou em Editar para corrigir os dados.</p>'+
   '<button type="button" hidden id="recordUndo">Desfazer</button></div>'+
   '<div class="recordPages"><button class="outline">Anteriores</button><strong role="status"></strong><button class="outline">Próximas</button></div>'+
   '<div class="recordGrid" role="list" aria-label="Prévia dos registros"></div>';
  const search=dialog.querySelector('input'),grid=dialog.querySelector('.recordGrid');
  const [close,undo,previous,next]=dialog.querySelectorAll('button');
  const count=dialog.querySelector('.recordPages strong'),notice=dialog.querySelector('.recordNotice p');
  const size=matchMedia('(max-width:600px)').matches?4:8;
  let start=Batch.index,version=0,base,frame;
  function el(tag,parent,text){
   const child=document.createElement(tag);
   if(text!==undefined)child.textContent=text;
   parent.append(child);return child;
  }
  const image=()=>base??=getArt(project.arts[0]);
  function refreshRow(index,message){
   // As quantidades e posições permanecem iguais. Reaplique a busca com os dados atuais.
   items[index]=entry(project.batch.rows[index],index,items[index].pages);
   const scroll=grid.scrollTop;
   show();grid.scrollTop=scroll;
   const edit=grid.querySelector('#recordEdit'+index);
   notice.textContent=message+(!edit?' Fora desta página ou busca.':'');
   (edit||(!undo.hidden?undo:search)).focus({preventScroll:true});
   if(edit)edit.scrollIntoView({block:'nearest'});
  }
  function saved(index,before,after){
   undo.hidden=false;
   undo.onclick=()=>{
    undo.hidden=true;
    if(s!==project||s.batch!==after||back.at(-1)?.batch!==before){
     notice.textContent='A lista mudou. Abra a galeria novamente.';return;
    }
    travel(back,forward);project=s;
    refreshRow(index,'Alteração do registro #'+(index+1)+' desfeita.');
   };
   refreshRow(index,'Registro #'+(index+1)+' salvo.');
  }
  function show(){
   const request=++version;
   cancelAnimationFrame(frame);
   const {length,from,rows}=windowOf(items,search.value,start,size);
   start=from;
   count.textContent=length===1?'1 resultado':length?(start+1)+'–'+(start+rows.length)+' de '+length:'0 de '+items.length;
   previous.disabled=!start;next.disabled=start+rows.length>=length;
   grid.replaceChildren();grid.scrollTop=0;
   if(!length){
    el('p',grid,'Nenhum registro encontrado. Tente outro texto ou use # seguido do número do registro.');
    return;
   }
   const jobs=rows.map(row=>{
    const card=el('div',grid);
    card.setAttribute('role','listitem');
    const button=el('button',card);
    if(row.index===Batch.index)button.setAttribute('aria-current','true');
    button.onclick=()=>{
     dialog.close();
     if(project===s)Batch.selectRecord(row.index);
    };
    const heading=el('span',button);
    el('b',heading,'#'+(row.index+1));
    el('span',heading,'× '+row.qty);
    const canvas=el('canvas',button);
    canvas.setAttribute('aria-hidden','true');
    const name=el('strong',button,row.name);
    name.title=row.name;
    if(row.pages.length){
     const label=el('small',button,pageText(row.pages));
     label.id='recordPages'+row.index;
     button.setAttribute('aria-describedby',label.id);
    }
    button.setAttribute('aria-label','Abrir registro '+(row.index+1)+' · '+row.name+' × '+row.qty);
    const edit=el('button',card,'Editar');
    edit.className='recordEdit';edit.id='recordEdit'+row.index;
    edit.setAttribute('aria-label','Editar registro '+(row.index+1));
    edit.onclick=()=>editor(project,sheet,row,image,saved);
    return ()=>{
     try{
      const warnings=draw(canvas,project,sheet,row.index,image());
      if(warnings.length){
       const details=el('details',card);
       el('summary',details,warnings.length+(warnings.length===1?' aviso':' avisos'));
       for(const {title,message} of warnings){
        const note=el('p',details);
        el('b',note,title);el('span',note,message);
       }
      }
     }catch{
      canvas.hidden=true;
      el('small',button,'Abra o registro para conferir.');
     }
    };
   });
   // Não bloqueie o teclado ao montar listas grandes. Descarte a busca anterior.
   function paint(){
    if(!dialog.open||request!==version)return;
    jobs.shift()();
    if(jobs.length)frame=requestAnimationFrame(paint);
   }
   Promise.resolve(fontsLoaded).then(()=>{
    if(dialog.open&&request===version)frame=requestAnimationFrame(paint);
   });
  }
  previous.onclick=()=>{start-=size;show();if(previous.disabled)next.focus()};
  next.onclick=()=>{start+=size;show();if(next.disabled)previous.focus()};
  search.oninput=()=>{start=0;show()};
  close.onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{
   version++;cancelAnimationFrame(frame);dialog.remove();
  },{once:true});
  document.body.append(dialog);
  dialog.showModal();show();
 }
 return {open,indexRows,windowOf,pageText,draw,editBatch};
})();
