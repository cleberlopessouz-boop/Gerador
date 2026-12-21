'use strict';
const TextReplace=(()=>{
 const max=180,perPage=5;
 const segmenter=typeof Intl!=='undefined'&&Intl.Segmenter?new Intl.Segmenter('pt-BR'):null;
 const word=/[\p{L}\p{M}\p{N}\p{Pc}]/u;
 function fold(text,{caseSensitive,ignoreAccents}){
  let value=text.normalize('NFC');
  if(!caseSensitive)value=value.toLowerCase();
  return ignoreAccents?value.normalize('NFD').replace(/[\u0300-\u036f]/gu,''):value;
 }
 // Conserve as posições no texto original mesmo quando o acento ocupa outro caractere.
 function units(text){
  if(segmenter)return Array.from(segmenter.segment(text),g=>g.segment);
  return text.match(/.\p{M}*/gsu)||[];
 }
 function markers(text,fields){
  if(!fields)return [];
  return Array.from(text.matchAll(/\{([^{}]+)\}/gu)).filter(m=>fields.includes(m[1]));
 }
 function findRanges(text,query,options,protectedFields){
  const ranges=[];
  function scan(from,to){
   if(from>=to)return;
   const chars=units(text.slice(from,to)),positions=[from];
   const normalized=chars.map(c=>fold(c,options));
   for(const c of chars)positions.push(positions.at(-1)+c.length);
   for(let i=0;i<=chars.length-query.length;){
    const end=i+query.length;
    if(options.whole&&(word.test(chars[i-1]||'')||word.test(chars[end]||''))||
      !query.every((value,k)=>normalized[i+k]===value)){i++;continue}
    ranges.push([positions[i],positions[end]]);
    i=end;
   }
  }
  let from=0;
  for(const field of protectedFields){
   scan(from,field.index);
   from=field.index+field[0].length;
  }
  scan(from,text.length);
  return ranges;
 }
 function chunks(row,substitute){
  const parts=[];
  let start=0;
  for(const [a,b] of row.ranges){
   parts.push(row.before.slice(start,a),substitute??row.before.slice(a,b));
   start=b;
  }
  parts.push(row.before.slice(start));
  return parts;
 }
 function search(project,options){
  const {find,replace,scope='all'}=options;
  if(typeof find!=='string'||typeof replace!=='string'||find.length>max||replace.length>max)
   throw Error('Use até '+max+' caracteres em cada campo.');
  const query=units(find).map(c=>fold(c,options));
  if(!query.length||query.some(c=>!c))return [];
  const rows=[],fields=project.batch?.fields;
  project.arts.forEach((art,id)=>{
   if(scope!=='all'&&scope!==id)return;
   // A primeira camada no editor fica no fim da pilha de desenho.
   for(let index=art.layers.length-1;index>=0;index--){
    const layer=art.layers[index];
    if(layer.type!=='text')continue;
    const before=layer.text, protectedFields=markers(before,fields);
    const ranges=findRanges(before,query,options,protectedFields);
    if(!ranges.length)continue;
    const row={key:id+'-'+index,id,index,before,ranges,hidden:layer.hidden,locked:layer.locked};
    const length=ranges.reduce((n,[a,b])=>n+replace.length-(b-a),before.length);
    if(length>max)row.error='A troca resultaria em '+length+' caracteres. O limite é '+max+'.';
    else{
     row.after=chunks(row,replace).join('');
     if(row.after===before)row.error='O texto já está assim.';
     // Impede criar campos por acidente, até juntando chaves que já existiam.
     const after=markers(row.after,fields);
     if(after.length!==protectedFields.length||after.some((m,i)=>m[0]!==protectedFields[i][0]))
      row.error='A troca mudaria os campos da lista. Altere somente o texto comum.';
    }
    rows.push(row);
   }
  });
  return rows;
 }
 function changedArts(project,options,keys){
  const selected=new Set(keys),arts=project.arts.slice();
  if(!selected.size)throw Error('Marque pelo menos uma camada.');
  for(const row of search(project,options)){
   if(!selected.delete(row.key))continue;
   if(row.error)throw Error(row.error);
   const {id,index}=row;
   if(arts[id]===project.arts[id])arts[id]={...arts[id],layers:arts[id].layers.slice()};
   arts[id].layers[index]={...arts[id].layers[index],text:row.after};
  }
  if(selected.size)throw Error('Confira novamente as camadas escolhidas.');
  return arts;
 }
 function preview(line,row,substitute){
  const parts=chunks(row,substitute);
  if(!parts.join('').length){line.append('Texto vazio');return}
  parts.forEach((text,i)=>{
   if(!text)return;
   if(i%2){
    const mark=document.createElement('mark');
    mark.textContent=text;
    line.append(mark);
   }else line.append(text);
  });
 }
 function open(){
  if(busy||importing)return notify('Aguarde a operação atual e tente de novo.');
  const original={...s};
  modal('Localizar e substituir',
   '<div id="replaceBox">'+
   '<p>Somente camadas de texto. Imagens e códigos ficam de fora.'+
   (s.batch?' Campos entre chaves e dados da lista são preservados.':'')+'</p>'+
   '<div class="replaceFields">'+
   '<label>Localizar<input type="text" id="replaceFind" maxlength="180" autocomplete="off" spellcheck="false"></label>'+
   '<label>Substituir por<input type="text" id="replaceWith" maxlength="180" autocomplete="off" placeholder="Vazio para apagar"></label></div>'+
   '<label id="replaceWhere">Pesquisar em<select id="replaceScope"></select></label>'+
   '<div class="replaceChecks">'+
   '<label><input id="replaceCase" type="checkbox">Diferenciar maiúsculas</label>'+
   '<label><input id="replaceWhole" type="checkbox">Palavra inteira</label>'+
   '<label><input id="replaceAccents" type="checkbox">Ignorar acentos</label></div>'+
   '<div id="replaceChoices" hidden><div class="replaceNav">'+
   '<label><input id="replaceAll" type="checkbox">Selecionar todas</label>'+
   '<div id="replacePages"><button id="replacePrev" aria-label="Anteriores">‹</button>'+
   '<span id="replaceRange"></span><button id="replaceNext" aria-label="Próximas">›</button></div></div>'+
   '<div role="group" aria-label="Prévia das alterações" id="replaceRows"></div></div>'+
   '<p id="replaceStatus" role="status"></p><button class="primary" id="replaceApply" disabled>Aplicar alterações</button></div>');
  const box=$('replaceBox'),find=$('replaceFind'),replacement=$('replaceWith'),scope=$('replaceScope');
  const all=$('replaceAll'),list=$('replaceRows'),apply=$('replaceApply');
  const hasText=s.arts.some(art=>art.layers.some(l=>l.type==='text'));
  $('replaceWhere').hidden=s.arts.length===1;
  scope.add(new Option('Todas as artes','all'));
  s.arts.forEach((art,i)=>scope.add(new Option((i+1)+' · '+artName(art),String(i))));
  const choices=new Map();
  let rows=[],page=0;
  const options=()=>({find:find.value,replace:replacement.value,scope:scope.value==='all'?'all':Number(scope.value),
   caseSensitive:$('replaceCase').checked,whole:$('replaceWhole').checked,ignoreAccents:$('replaceAccents').checked});
  const selected=row=>!row.error&&(choices.get(row.key)??!row.hidden);
  function status(){
   const usable=rows.filter(row=>!row.error).length;
   const chosen=rows.filter(selected),count=chosen.reduce((n,row)=>n+row.ranges.length,0);
   all.checked=!!usable&&chosen.length===usable;
   all.disabled=!usable;
   all.indeterminate=!!chosen.length&&!all.checked;
   apply.disabled=!chosen.length;
   apply.textContent=find.value&&!replacement.value?'Remover trechos':'Aplicar alterações';
   txt('replaceStatus',!hasText?'Adicione texto em Camadas para usar a busca.':
    !find.value?'Digite o texto que deseja localizar.':
    !rows.length?'Nenhuma ocorrência encontrada.':
    !usable?'Nenhuma alteração disponível. Confira os avisos na prévia.':
    !chosen.length?'Marque as camadas que deseja alterar.':
    count+(count===1?' ocorrência em ':' ocorrências em ')+chosen.length+(chosen.length===1?' camada.':' camadas.')+
     (rows.length>usable?' Confira os itens ignorados.':''));
  }
  function showPage(){
   const start=page*perPage, visible=rows.slice(start,start+perPage);
   $('replaceChoices').hidden=!rows.length;
   $('replacePages').hidden=rows.length<=perPage;
   $('replacePrev').disabled=page===0;
   $('replaceNext').disabled=start+perPage>=rows.length;
   txt('replaceRange',(start+1)+'–'+(start+visible.length)+' de '+rows.length);
   list.replaceChildren();
   for(const row of visible){
    const card=document.createElement('label');
    card.innerHTML='<input type="checkbox"><span><strong></strong><span class="replaceBefore"></span><span class="replaceAfter"></span></span>';
    const input=card.querySelector('input'),title=card.querySelector('strong'),after=card.querySelector('.replaceAfter');
    const art=original.arts[row.id];
    title.textContent=artName(art)+' · Camada '+(art.layers.length-row.index)+
     (row.hidden?' · Oculta':'')+(row.locked?' · Posição travada':'');
    input.checked=selected(row);input.disabled=!!row.error;
    input.onchange=()=>{choices.set(row.key,input.checked);status()};
    const before=card.querySelector('.replaceBefore');
    before.append('Antes · ');preview(before,row);
    if(row.error){after.classList.add('replaceIssue');after.textContent=row.error}
    else{after.append('Depois · ');preview(after,row,replacement.value)}
    list.append(card);
   }
   list.scrollTop=0;
   status();
  }
  function refresh(e){
   if(e?.target!==replacement){choices.clear();page=0}
   rows=search(original,options());
   showPage();
  }
  find.oninput=replacement.oninput=refresh;
  scope.onchange=$('replaceCase').onchange=$('replaceWhole').onchange=$('replaceAccents').onchange=refresh;
  $('replacePrev').onclick=()=>{if(page>0){page--;showPage()}};
  $('replaceNext').onclick=()=>{if((page+1)*perPage<rows.length){page++;showPage()}};
  all.onchange=()=>{for(const row of rows)if(!row.error)choices.set(row.key,all.checked);showPage()};
  apply.onclick=()=>{
   let arts;
   try{
    if(busy||importing||s.arts!==original.arts||s.batch!==original.batch)throw Error('O projeto mudou. Abra a busca novamente.');
    arts=changedArts(original,options(),rows.filter(selected).map(row=>row.key));
   }catch(error){txt('replaceStatus',error.message);return}
   $('dialog').close();
   update({arts});
   notify('Textos atualizados. Use Desfazer para voltar.');
  };
  $('dialog').addEventListener('close',()=>box.remove(),{once:true});
  refresh();
  find.focus({preventScroll:true});
 }
 function init(){$('replaceMenu').onclick=open}
 return {init,search,changedArts};
})();
