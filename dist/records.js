'use strict';
// Conferência local da lista. Cada registro tem uma prévia, mesmo quando se repete na folha.
const Records=(()=>{
 const fold=value=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
 function indexRows(batch,sheet){
  const rows=batch.rows.map(({values,qty},index)=>({
   index,qty,name:values.filter(Boolean).join(' · '),search:fold(values.join(' ')),pages:[]
  }));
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
 function open(){
  if(!s.batch||busy||importing||!ready())return;
  const project=s,sheet=L,items=indexRows(project.batch,sheet);
  const dialog=document.createElement('dialog');
  dialog.id='records';
  dialog.setAttribute('aria-labelledby','recordsTitle');
  dialog.innerHTML='<div class="title"><h2 id="recordsTitle">Conferir etiquetas</h2><button autofocus class="exitRecords">Fechar</button></div>'+
   '<input type="search" placeholder="Buscar dados ou nº (#12)" aria-label="Buscar nas etiquetas" maxlength="180" autocomplete="off">'+
   '<p>Toque na arte para abrir o registro. A busca mantém a lista de impressão intacta.</p>'+
   '<div class="recordPages"><button class="outline">Anteriores</button><strong role="status"></strong><button class="outline">Próximas</button></div>'+
   '<div class="recordGrid" role="list" aria-label="Prévia dos registros"></div>';
  const search=dialog.querySelector('input'),grid=dialog.querySelector('.recordGrid');
  const [close,back,next]=dialog.querySelectorAll('button');
  const count=dialog.querySelector('[role=status]');
  const size=matchMedia('(max-width:600px)').matches?4:8;
  let start=Batch.index,version=0,base,frame;
  function el(tag,parent,text){
   const child=document.createElement(tag);
   if(text!==undefined)child.textContent=text;
   parent.append(child);return child;
  }
  function show(){
   const request=++version;
   cancelAnimationFrame(frame);
   const {length,from,rows}=windowOf(items,search.value,start,size);
   start=from;
   count.textContent=length===1?'1 resultado':length?(start+1)+'–'+(start+rows.length)+' de '+length:'0 de '+items.length;
   back.disabled=!start;next.disabled=start+rows.length>=length;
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
    return ()=>{
     try{
      base??=getArt(project.arts[0]);
      const warnings=draw(canvas,project,sheet,row.index,base);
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
  back.onclick=()=>{start-=size;show();if(back.disabled)next.focus()};
  next.onclick=()=>{start+=size;show();if(next.disabled)back.focus()};
  search.oninput=()=>{start=0;show()};
  close.onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{
   version++;cancelAnimationFrame(frame);dialog.remove();
  },{once:true});
  document.body.append(dialog);
  dialog.showModal();show();
 }
 return {open,indexRows,windowOf,pageText,draw};
})();
