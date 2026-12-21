'use strict';
// Uma série é uma lista comum. A biblioteca, o PDF e o PNG usam os mesmos registros.
const Series=(()=>{
 function generate({start,end,digits=3,step=1,copies=1,prefix='',suffix=''}){
  function integer(value,min,max){
   if(!/^\d{1,10}$/.test(String(value))||+value<min||+value>max)
    throw Error('Use números inteiros de '+min+' a '+max+'.');
   return Number(value);
  }
  const first=integer(start,0,999999999),last=integer(end,0,999999999);
  const delta=integer(step,1,999999999)*(first>last?-1:1);
  const qty=integer(copies,1,10000);
  const width=Math.max(integer(digits,1,10),/^0/.test(String(start))?String(start).length:1);
  const count=Math.floor((last-first)/delta)+1;
  if(count>1000)throw Error('Use até 1.000 números por série. Divida a sequência ou aumente o passo.');
  if(count*qty>10000)throw Error('Reduza as cópias para ficar em até 10.000 etiquetas.');
  const rows=Array.from({length:count},(_,i)=>({
   values:[prefix+String(first+i*delta).padStart(width,'0')+suffix],qty
  }));
  return Batch.validate({fields:['Número'],rows});
 }
 function makeArt(batch,grid,base=null,target='new'){
  const blank=Batch.makeArt(batch,null,grid);
  if(!base)return {...blank,file:'Numeração'};
  const layers=base.layers.slice();
  if(target==='new'){
   if(layers.filter(l=>l.type!=='base').length>=16)throw Error('Escolha um texto existente ou libere uma camada.');
   layers.push(blank.layers[0]);
  }else{
   const layer=layers[target];
   if(layer?.type!=='text'||layer.hidden)throw Error('Selecione um texto visível.');
   layers[target]={...layer,text:'{Número}'};
  }
  return {...base,layers,qty:blank.qty};
 }
 function open(){
  if(importing||busy||!ready())return notify('Aguarde o carregamento e tente novamente.');
  modal('Numeração automática',
   '<div class="seriesBox"><p>Crie uma sequência em um novo projeto. O original fica guardado.</p>'+
   '<div class="seriesFields">'+
    '<label>Início<input id="seriesStart" inputmode="numeric" maxlength="10" value="1"></label>'+
    '<label>Fim<input id="seriesEnd" inputmode="numeric" maxlength="10" value="50"></label>'+
    '<label>Dígitos mínimos<input id="seriesDigits" inputmode="numeric" maxlength="2" value="3"></label>'+
    '<label>Cópias por número<input id="seriesCopies" inputmode="numeric" maxlength="5" value="1"></label>'+
    '<label>Prefixo<input id="seriesPrefix" maxlength="40" placeholder="Ex. A-"></label>'+
    '<label>Sufixo<input id="seriesSuffix" maxlength="40" placeholder="Opcional"></label>'+
   '</div><label>Onde inserir o número<select id="seriesTarget"></select></label>'+
   '<details><summary>Intervalo entre números</summary><label>Passo<input id="seriesStep" inputmode="numeric" maxlength="9" value="1"></label></details>'+
   '<div id="seriesSample"><canvas id="seriesCanvas" aria-label="Primeira etiqueta da série"></canvas>'+
    '<div><strong id="seriesValues"></strong><p id="seriesSummary" role="status"></p></div></div>'+
   '<p role="alert" id="seriesError" hidden></p><button class="primary" id="seriesCreate" disabled>Criar projeto numerado</button></div>');
  const pick=$('seriesTarget'),base=selected(),submit=$('seriesCreate'),error=$('seriesError');
  const sample=$('seriesSample'),canvas=$('seriesCanvas');
  pick.add(new Option('Etiqueta em branco','blank'));
  // Uma lista anterior só pode ser reutilizada quando já usa exclusivamente a numeração.
  const numbered=s.batch?.fields.length===1&&s.batch.fields[0]==='Número';
  if(!s.batch||numbered){
   if(!numbered)pick.add(new Option('Nova camada na arte selecionada','new'));
   let existing=false;
   for(let i=base.layers.length-1;i>=0;i--){
    const layer=base.layers[i];
    if(layer.type!=='text'||layer.hidden)continue;
    if(numbered&&!layer.text.includes('{Número}'))continue;
    pick.add(new Option('Substituir “'+layer.text.slice(0,45)+'”',String(i)));
    if(!existing&&layer.text.includes('{Número}')){pick.value=String(i);existing=true}
   }
  }
  let prepared;
  function refresh(){
   prepared=null;submit.disabled=true;
   try{
    const batch=generate({start:$('seriesStart').value,end:$('seriesEnd').value,
     digits:$('seriesDigits').value,step:$('seriesStep').value,copies:$('seriesCopies').value,
     prefix:$('seriesPrefix').value,suffix:$('seriesSuffix').value});
    const rows=batch.rows,first=rows[0].values[0],last=rows.at(-1).values[0];
    const use=pick.value!=='blank';
    const art=makeArt(batch,L,use?base:null,pick.value);
    const next={...s,...formatOf(s),mixed:false,arts:[art],batch,active:0,order:'group',bg:use?formatOf(s).bg:'#ffffff',
     name:('Série '+first+(rows.length>1?' a '+last:'')).slice(0,60)};
    const g=layout(next);
    if(g.error)throw Error(g.error);
    const q=360/Math.max(g.w,g.h);
    canvas.width=Math.round(g.w*q);canvas.height=Math.round(g.h*q);
    paintLabel(canvas,g,{...next,...Batch.forRow(art,batch,0,g)},use?getArt(art):surface(1,1));
    txt('seriesValues',rows.length>1?first+' → '+last:first);
    txt('seriesSummary',g.total+(g.total===1?' etiqueta em ':' etiquetas em ')+g.pages+(g.pages===1?' folha':' folhas'));
    sample.hidden=false;error.hidden=true;prepared=next;submit.disabled=false;
   }catch(e){sample.hidden=true;error.hidden=false;error.textContent=e.message}
  }
  $('body').querySelector('.seriesBox').oninput=refresh;
  pick.onchange=refresh;
  submit.onclick=async()=>{
   if(!prepared||submit.disabled)return;
   submit.disabled=true;
   try{
    if(!await Library.start(readSaved({matriz:3,project:prepared}))){submit.disabled=false;return}
    $('dialog').close();changeMode('sheet');
    notify('Série pronta. Ajuste o texto em Camadas ou altere os números em Editar lista.');
   }catch(e){error.hidden=false;error.textContent=e.message||'Revise a série e tente de novo.';submit.disabled=false}
  };
  refresh();
 }
 return {generate,makeArt,open};
})();
