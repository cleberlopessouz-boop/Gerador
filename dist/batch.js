'use strict';
// A planilha associa dados a uma única arte editável. As linhas ficam no projeto local.
const Batch=(()=>{
 const MAX_ROWS=1000, MAX_SIZE=2000000;
 const total=batch=>batch.rows.reduce((n,row)=>n+row.qty,0);
 function validate(batch,source){
  const {fields,rows}=batch;
  if(!Array.isArray(fields)||!fields.length||fields.length>3||
    fields.some(h=>typeof h!=='string'||!h.trim()||/[{}\r\n\t]/.test(h)||h.length>40)||
    new Set(fields).size!==fields.length)throw Error('Escolha até três colunas diferentes com títulos de até 40 caracteres, sem chaves.');
  if(!Array.isArray(rows)||!rows.length||rows.length>MAX_ROWS)throw Error('Use de 1 a 1.000 registros.');
  const checked=rows.map((row,i)=>{
   const {values,qty}=row,where='registro '+((source?.[i]??i)+1);
   if(!Array.isArray(values)||values.length!==fields.length||!values.every(v=>typeof v==='string'&&v.length<=180)||
      !values.some(v=>v.trim()))throw Error('Confira o '+where+'. Preencha algum campo e use até 180 caracteres por célula.');
   if(!Number.isInteger(qty)||qty<1||qty>10000)throw Error('Use uma quantidade inteira de 1 a 10.000 no '+where+'.');
   return {values:[...values],qty};
  });
  if(total(batch)>10000)throw Error('O limite é de 10.000 etiquetas por lista.');
  return {fields:[...fields],rows:checked};
 }
 function parseCSV(text){
  if(text.length>MAX_SIZE)throw Error('A planilha ultrapassa 2 MB.');
  text=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/^\n+|\n+$/g,'');
  const directive=/^sep=([;,\t])\n/i.exec(text);
  if(directive)text=text.slice(directive[0].length);
  const head=text.split('\n',1)[0].replace(/"(?:[^"]|"")*"/g,'');
  const delimiter=directive?.[1]||['\t',';',','].sort((a,b)=>head.split(b).length-head.split(a).length)[0];
  const rows=[];
  let row=[],cell='',quoted=false,closed=false;
  for(let i=0;i<=text.length;i++){
   const c=text[i]??'\n';
   if(quoted){
    if(c!=='"')cell+=c;
    else if(text[i+1]==='"'){cell+='"';i++}
    else{quoted=false;closed=true}
   }else if(c===delimiter||c==='\n'){
    row.push(cell.trim().replace(/[\n\t]+/g,' '));cell='';closed=false;
    if(row.length>80)throw Error('Mantenha até 80 colunas na planilha.');
    if(c==='\n'){
     if(row.some(Boolean))rows.push(row);
     if(rows.length>MAX_ROWS+1)throw Error('Divida a lista em arquivos de até 1.000 registros.');
     row=[];
    }
   }else if(closed){
    if(c!==' ')throw Error('Confira as aspas no registro '+(rows.length+1)+'.');
   }else if(c==='"'&&!cell.trim()){cell='';quoted=true}
   else cell+=c;
  }
  if(quoted)throw Error('Faltam aspas no final de uma célula.');
  const headers=rows.shift();
  if(!headers||!rows.length)throw Error('Use a primeira linha para os nomes das colunas e as demais para os dados.');
  if(headers.some(h=>!h)||new Set(headers).size!==headers.length)throw Error('Dê um nome diferente a cada coluna na primeira linha.');
  const bad=rows.findIndex(r=>r.length!==headers.length);
  if(bad!==-1)throw Error('A linha '+(bad+2)+' deve ter '+headers.length+' colunas. Confira o separador e as aspas.');
  return {headers,rows};
 }
 function mapData(data,cols,amount,source){
  const fields=cols.map(c=>data.headers[c]);
  if(cols.includes(amount))throw Error('Use uma coluna separada para a quantidade.');
  const picked=source?source.map(i=>data.rows[i]):data.rows;
  if(!picked.length)throw Error('Marque pelo menos um registro em “Revisar registros”.');
  const rows=picked.map(r=>({values:cols.map(c=>r[c]),qty:amount<0?1:/^\d+$/.test(r[amount])?Number(r[amount]):NaN}));
  return validate({fields,rows},source);
 }
 function tokens(batch){return batch.fields.map(h=>'{'+h+'}')}
 function forRow(art,batch,index,grid){
  if(!batch)return art;
  const row=batch.rows[index]||batch.rows[0];
  const layers=art.layers.map(layer=>{
   if(layer.type==='code')return Codes.forRow(layer,batch,row);
   if(layer.type!=='text')return layer;
   let matched=false;
   const text=layer.text.replace(/\{([^{}]+)\}/g,(str,h)=>{
    const i=batch.fields.indexOf(h);
    if(i<0)return str;
    matched=true;return row.values[i];
   });
   if(!matched)return layer;
   const ratio=grid.shape==='circle'?Math.sqrt(Math.max(.01,1-(2*layer.y/grid.h)**2)):1;
   const maxWidth=Math.max(.5,grid.w*ratio*.87-2*Math.abs(layer.x));
   return {...layer,text,maxWidth};
  });
  return {...art,layers};
 }
 function makeArt(batch,base,grid,previous=null){
  const art=base||blankProject().arts[0];
  const values=tokens(batch);
  const layers=art.layers.slice();
  let next=0;
  if(previous){
   for(const [i,l] of layers.entries())if(l.type==='code')layers[i]=Codes.remap(l,previous,batch);
   if(values.length!==previous.fields.length&&art.src===blankImage){
    const original=makeArt(previous,null,grid).layers;
    // Uma trava ou um estilo aplicado depois da geração também conta como edição.
    const intact=original.every((l,i)=>{
     const current=layers[i];
     return current&&Object.keys(l).every(k=>l[k]===current[k])&&
      Object.keys(current).every(k=>Object.hasOwn(l,k)||(k==='locked'&&current.locked===false));
    })&&!layers.slice(original.length).some(l=>l.type==='text'&&values.some(field=>l.text.includes(field)));
    if(intact){
     layers.splice(0,original.length,...makeArt(batch,null,grid).layers);
     if(layers.length>16)throw Error('Remova uma camada antes de adicionar outra linha.');
     return {...art,layers,qty:total(batch)};
    }
   }
   // Mantenha textos personalizados, posição e estilo ao atualizar os dados da lista.
   for(const [i,l] of layers.entries()){
    if(l.type!=='text')continue;
    const text=l.text.replace(/\{([^{}]+)\}/g,(token,key)=>{
     const pos=previous.fields.indexOf(key);
     return pos<0?token:values[pos]||'';
    });
    if(text.length>180)throw Error('Encurte os títulos ou os textos das camadas.');
    layers[i]={...l,text};
   }
   for(const field of values.slice(previous.fields.length)){
    if(!layers.some(l=>l.type==='text'&&!l.hidden&&l.text.includes(field))){
     const note=layers.some(l=>l.type==='text'&&l.locked)?' Há texto com posição travada. Para redistribuir as linhas originais, destrave-o.':'';
     throw Error('Falta espaço para '+field+'.'+note+' Em Camadas, posicione um texto com esse campo ou escolha “Não usar” para a linha extra.');
    }
   }
   next=values.length;
  }else{
   // A primeira camada na lista visível é a última na pilha de desenho.
   for(let i=layers.length-1;i>=0&&next<values.length;i--){
    if(layers[i].type==='text'&&!layers[i].hidden)layers[i]={...layers[i],text:values[next++]};
   }
   if(base&&next<values.length){
    throw Error('Faltam camadas de texto para os campos escolhidos. Adicione um texto em Camadas, escolha menos linhas ou desative “Usar a arte selecionada”.');
   }
  }
  const count=values.length;
  const size=Math.min(grid.h*([0,.29,.22,.17][count]),grid.w*.14);
  const round=n=>+n.toFixed(2);
  for(;next<count;next++){
   layers.push({type:'text',hidden:false,angle:0,arc:'straight',radius:10,x:0,
    y:round((next-(count-1)/2)*size*1.45),size:round(size*(next ? .8 : 1)),
    text:values[next],bold:!next,color:next?'#545068':'#231e39'});
  }
  if(layers.filter(l=>l.type!=='base').length>16)throw Error('Remova algumas camadas ou use um fundo em branco.');
  return {...art,file:base?base.file:'Planilha',qty:total(batch),layers};
 }
 function codeArt(batch,kind,grid){
  const layer=Codes.create(kind,grid,'',batch.fields[0]);
  const art={...blankProject().arts[0],file:layer.file,qty:total(batch),layers:[layer]};
  Codes.validateProject({arts:[art],batch});
  return art;
 }
 const csvLine=row=>row.map(value=>'"'+String(value).replaceAll('"','""')+'"').join(';');
 const byName=new Intl.Collator('pt-BR',{numeric:true,sensitivity:'base'});
 function copyTitle(fields){
  let name='Cópias',i=2;
  while(fields.some(field=>byName.compare(field.trim(),name)===0))name='Cópias '+i++;
  return name;
 }
 function serialize(batch){
  const matrix=[[...batch.fields,copyTitle(batch.fields)],...batch.rows.map(row=>[...row.values,row.qty])];
  return matrix.map(csvLine).join('\n');
 }
 function exportCSV(batch){
  const {fields,rows}=validate(batch),title=copyTitle(fields);
  if(new Set(fields.map(h=>h.trim())).size!==fields.length)throw Error('Dê um nome diferente a cada coluna antes de exportar.');
  let protectedCount=0,numericIds=false;
  function asText(value){
   if(/[\0\uD800-\uDFFF]/u.test(value))throw Error('A lista contém um caractere inválido. Revise os dados antes de exportar.');
   const check=value.normalize('NFKC');
   if(/^\s*[+-]?(?:0\d|\d{16})/.test(check))numericIds=true;
   // Apenas no arquivo. A tabulação dentro das aspas evita fórmulas no Excel
   // e é descartada por parseCSV ao reabrir a lista no Gerador.
   if(/^[\t\r\n]|^[\s\p{Cf}\p{Cc}]*[=+@-]/u.test(check)){
    protectedCount++;return '\t'+value;
   }
   return value;
  }
  const lines=[csvLine([...fields.map(asText),title])];
  for(const {values,qty} of rows)lines.push(csvLine([...values.map(asText),qty]));
  const file=new Blob(['\uFEFF',lines.join('\r\n'),'\r\n'],{type:'text/csv;charset=utf-8'});
  if(file.size>MAX_SIZE)throw Error('A lista ultrapassa 2 MB. Divida os dados antes de exportar.');
  return {file,title,protectedCount,numericIds};
 }
 function exportList(){
  const batch=s.batch;
  if(!batch)return;
  if(busy||importing)return notify('Aguarde a operação atual e tente de novo.');
  let csv;
  try{csv=exportCSV(batch)}catch(e){notify(e.message);return}
  const count=batch.rows.length,copies=total(batch);
  modal('Exportar lista em CSV',
   '<div class="batchBox csvExport"><strong id="csvSummary"></strong>'+
   '<p>O arquivo inclui apenas os dados aplicados ao projeto, na ordem atual. Cada registro ocupa uma linha.</p>'+
   '<p class="csvFields">Colunas do arquivo<br><strong id="csvFields"></strong></p>'+
   '<p id="csvProtected" hidden></p>'+
   '<p id="csvNumbers" hidden>Para manter zeros à esquerda e números longos no Excel, use <b>Dados → De Texto/CSV → Transformar Dados</b> e defina essas colunas como <b>Texto</b>.</p>'+
   '<p>CSV em UTF-8 com BOM, separado por ponto e vírgula. As artes ficam no projeto.</p>'+
   '<p id="csvError" role="alert" hidden></p><button id="csvDownload" class="primary">Baixar CSV</button></div>');
  txt('csvSummary',count+(count===1?' registro':' registros')+' · '+copies+(copies===1?' etiqueta':' etiquetas'));
  txt('csvFields',[...batch.fields,csv.title].join(' · '));
  $('csvNumbers').hidden=!csv.numericIds;
  if(csv.protectedCount){
   $('csvProtected').hidden=false;
   txt('csvProtected',csv.protectedCount+(csv.protectedCount===1?' célula parece uma fórmula e receberá':' células parecem fórmulas e receberão')+
    ' uma tabulação no início para o Excel ler como texto. Outros programas podem mostrar esse espaço.');
  }
  $('csvDownload').onclick=()=>{
   if(s.batch!==batch||busy||importing){
    txt('csvError','Aguarde e abra a exportação novamente para conferir a lista atual.');
    $('csvError').hidden=false;return;
   }
   try{download(csv.file,fileName()+'-lista.csv');$('dialog').close()}
   catch{txt('csvError','Não foi possível baixar o CSV. Confira os downloads do navegador e tente de novo.');$('csvError').hidden=false}
  };
 }
 function dayKey(value){
  const m=/^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  if(!m||!+m[3])return null;
  const date=new Date(0);
  date.setUTCFullYear(+m[3],+m[2]-1,+m[1]);
  return date.getUTCMonth()+1===+m[2]&&date.getUTCDate()===+m[1]?+date:null;
 }
 function numberKey(value){
  // Compare as partes decimais como texto para preservar códigos longos e zeros.
  if(value.length>180)return null;
  const raw=value.replace(/^R\$\s*/i,'');
  let text;
  if(/^[+-]?(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d+)?$/.test(raw))text=raw.replaceAll('.','').replace(',','.');
  else if(/^[+-]?\d+\.\d+$/.test(raw))text=raw; // Decimais sem máscara vindos do Excel.
  else return null;
  const [whole,fraction='']=text.replace(/^[+-]/,'').split('.');
  const integer=whole.replace(/^0+/,'');
  const digits=fraction.replace(/0+$/,'');
  return {integer,digits,negative:text.startsWith('-')&&!!(integer||digits)};
 }
 function compareNumbers(a,b){
  if(a.negative!==b.negative)return a.negative?-1:1;
  const compare=(x,y)=>x===y?0:x<y?-1:1;
  const delta=a.integer.length-b.integer.length||compare(a.integer,b.integer)||compare(a.digits,b.digits);
  return a.negative?-delta:delta;
 }
 function sortedRows(data,indices,column,descending){
  if(column==='')return indices;
  const text=data.rows.map(row=>row[column]),empty=text.map(value=>!value);
  // Um critério para a coluna inteira evita resultados inconsistentes em tipos mistos.
  const keysFor=parse=>{
   const keys=text.map((v,i)=>empty[i]?null:parse(v));
   return keys.every((value,i)=>empty[i]||value!==null)?keys:null;
  };
  const days=keysFor(dayKey),numbers=days?null:keysFor(numberKey);
  const compare=days?(a,b)=>days[a]-days[b]:numbers?(a,b)=>compareNumbers(numbers[a],numbers[b]):
   (a,b)=>byName.compare(text[a],text[b]);
  return indices.slice().sort((a,b)=>{
   if(empty[a]||empty[b])return Number(empty[a])-Number(empty[b])||a-b;
   return (descending?-1:1)*compare(a,b)||a-b;
  });
 }
 // O filtro só muda a visualização. A seleção usa índices da planilha original,
 // inclusive quando dois registros têm os mesmos valores.
 function reviewRows(area,previous,configure){
  const box=$('batchReview'),search=$('batchSearch'),mode=$('batchFilter'),list=$('reviewRows');
  const all=$('batchAll'),none=$('batchNone'),only=$('batchOnly'),notice=$('reviewNotice');
  const pageSize=8,fold=value=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const sort=$('batchSort'),direction=$('batchDirection'),orderInfo=$('reviewOrder'),reorder=$('reviewReorder');
  const compare=$('dupeColumn'),keep=$('dupeKeep'),undo=$('dupeUndo');
  const badges=new Map();
  let keys,groups,previousMarks;
  let data,indices,ordered,marked,encoded,hits=[],offset=0;
  // Preserve acentos, caixa e zeros de códigos. A linha inteira também considera
  // quantidade e colunas que não foram mapeadas para a arte.
  function rowKey(i){
   const row=data.rows[i];
   return (compare.value===''?JSON.stringify(row):row[compare.value]).normalize('NFC');
  }
  function groupRows(edited){
   if(edited===undefined)keys=indices.map(rowKey);
   else keys[edited]=rowKey(edited);
   const rowsByKey=new Map();
   for(const i of indices){
    const key=keys[i];
    if(!key)continue;
    if(!rowsByKey.has(key))rowsByKey.set(key,[]);
    rowsByKey.get(key).push(i);
   }
   groups=new Map();
   let n=0;
   for(const rows of rowsByKey.values())if(rows.length>1){
    n++;
    for(const i of rows)groups.set(i,n);
   }
   txt('dupeCount',n+(n===1?' grupo':' grupos'));
   txt('dupeRule',(compare.value===''?'Compara todas as colunas, inclusive a quantidade.':
    'Compara só a coluna escolhida e ignora células vazias. Os outros dados podem ser diferentes.')+
    ' Maiúsculas, acentos e zeros à esquerda contam.');
  }
  function badge(i){
   const {tag,check}=badges.get(i),group=groups.get(i);
   tag.hidden=!group;
   tag.textContent=group?'Grupo '+group:'';
   check.setAttribute('aria-label','Incluir registro '+(i+1)+(group?', grupo '+group:''));
  }
  // Use toda a busca na ordem da impressão, nunca apenas a página atual.
  function extras(){
   const seen=new Set(),skip=new Set();
   for(const i of hits){
    const group=groups.get(i);
    if(!group||!marked.has(i))continue;
    if(seen.has(group))skip.add(i);else seen.add(group);
   }
   return skip;
  }
  function dupeStatus(){
   const count=extras().size;
   keep.disabled=!count||!reorder.hidden;
   undo.hidden=!previousMarks;
   const changed=previousMarks?previousMarks.size-marked.size:0;
   txt('dupeStatus',!reorder.hidden?'Atualize a tabela para conferir os resultados.':
    !groups.size?'Nenhum registro repetido na lista.':
    count?'A seleção vai desmarcar '+count+(count===1?' registro.':' registros.'):
    changed?changed+(changed===1?' registro desmarcado.':' registros desmarcados.'):
    'Não há dois marcados do mesmo grupo nos resultados.');
  }
  function updateOrder(){
   direction.disabled=orderInfo.hidden=sort.value==='';
   if(direction.disabled)direction.value='asc';
   const desc=direction.value==='desc';
   ordered=sortedRows(data,indices,sort.value,desc);
   if(!orderInfo.hidden)orderInfo.textContent='A prévia, o projeto e a impressão usam os marcados em ordem '+
    (desc?'decrescente':'crescente')+' por “'+data.headers[sort.value]+'”. Valores vazios ficam no fim.';
  }
  function load(parsed){
   const lost=marked&&marked.size<indices.length;
   const sorted=!!sort.value;
   data=parsed;indices=data.rows.map((_,i)=>i);marked=new Set(indices);
   encoded=null;offset=0;mode.value=search.value='';
   previousMarks=null;badges.clear();
   compare.replaceChildren();compare.add(new Option('Linha inteira',''));
   data.headers.forEach((header,i)=>compare.add(new Option('Coluna · '+header,String(i))));
   compare.value='';groupRows();
   sort.replaceChildren();sort.add(new Option('Ordem original',''));
   data.headers.forEach((header,i)=>sort.add(new Option(header,String(i))));
   sort.value='';updateOrder();
   $('reviewReset').hidden=!lost&&!sorted;
   txt('reviewReset','Os dados mudaram. Todos os registros voltaram a ficar marcados na ordem original.');
   draw();
  }
  function matches(){
   const terms=fold(search.value.trim()).split(/\s+/);
   return ordered.filter(i=>{
    if(mode.value==='duplicates'&&!groups.has(i))return false;
    if(mode.value==='yes'&&!marked.has(i)||mode.value==='no'&&marked.has(i))return false;
    if(!terms[0])return true;
    const text=fold(data.rows[i].join(' '));
    return terms.every(word=>text.includes(word));
   });
  }
  function selectedRows(){
   const count=marked.size,total=indices.length;
   txt('reviewCount',count+' de '+total);
   all.disabled=count===total;none.disabled=!count;
   if(box.open)dupeStatus();
   notice.hidden=!previous;
   if(previous)notice.textContent=count<total?'Ao atualizar, os registros desmarcados sairão deste projeto. O arquivo original não muda.':
    count<previous.rows.length?'A nova lista tem menos registros. Ao atualizar, ela substituirá a lista deste projeto. O arquivo original não muda.':
    'As alterações serão aplicadas a esta lista quando você clicar em “Atualizar lista”. O arquivo original não muda.';
   return ordered.filter(i=>marked.has(i));
  }
  function changeCell(input,i,j){
   if(!encoded)encoded=[csvLine(data.headers),...data.rows.map(csvLine)];
   data.rows[i][j]=input.value.trim().replace(/[\n\t]+/g,' ');
   encoded[i+1]=csvLine(data.rows[i]);
   area.value=encoded.join('\n');
   if(sort.value===String(j))updateOrder();
   if(compare.value===''||compare.value===String(j)){
    groupRows(i);
    for(const id of badges.keys())badge(id);
   }
   // Mantenha o foco da célula até a pessoa pedir para atualizar a tabela.
   const current=matches();
   reorder.hidden=current.length===hits.length&&current.every((id,pos)=>hits[pos]===id);
   configure();
  }
  function draw(){
   if(!data||!box.open)return;
   reorder.hidden=true;
   hits=matches();
   dupeStatus();badges.clear();
   const n=hits.length;
   offset=Math.min(Math.max(0,offset),Math.max(0,Math.floor((n-1)/pageSize)*pageSize));
   const end=Math.min(n,offset+pageSize);
   only.hidden=!search.value.trim()&&!mode.value;only.disabled=!n;
   txt('reviewRange',n?(offset+1)+'–'+end+' de '+n:'Nenhum resultado');
   $('reviewPrev').disabled=!offset;$('reviewNext').disabled=end===n;
   $('reviewTable').hidden=!n;
   const head=$('reviewHead');head.replaceChildren();list.replaceChildren();
   for(const [n,title] of ['Incluir',...data.headers].entries()){
    const h=document.createElement('th');h.scope='col';h.textContent=title;
    if(sort.value===String(n-1))h.setAttribute('aria-sort',direction.value==='desc'?'descending':'ascending');
    head.append(h);
   }
   for(const i of hits.slice(offset,end)){
    const tr=document.createElement('tr'),th=document.createElement('th'),label=document.createElement('label');
    const check=document.createElement('input'),number=document.createElement('span');
    th.scope='row';check.type='checkbox';check.checked=marked.has(i);number.textContent=i+1;
    const tag=document.createElement('small');
    tag.className='dupeTag';
    badges.set(i,{tag,check});badge(i);
    check.onchange=()=>{
     previousMarks=null;
     if(check.checked)marked.add(i);else marked.delete(i);
     if(mode.value==='yes'||mode.value==='no')draw();
     configure();
    };
    label.append(check,number);th.append(label,tag);tr.append(th);
    for(const [j,value] of data.rows[i].entries()){
     const cell=document.createElement('td'),input=document.createElement('input');
     input.type='text';input.value=value;input.spellcheck=false;
     input.setAttribute('aria-label',data.headers[j]+' do registro '+(i+1));
     input.oninput=()=>changeCell(input,i,j);
     input.onchange=()=>{input.value=data.rows[i][j]};
     cell.append(input);tr.append(cell);
    }
    list.append(tr);
   }
   $('reviewScroll').scrollTop=0;
  }
  function choose(rows,restore=null){
   previousMarks=restore;marked=new Set(rows);offset=0;draw();configure();
  }
  box.ontoggle=draw;
  compare.onchange=()=>{offset=0;groupRows();draw()};
  keep.onclick=()=>{
   if(keep.disabled)return;
   const skip=extras();
   if(!skip.size)return;
   choose([...marked].filter(i=>!skip.has(i)),marked);
   undo.focus();
  };
  undo.onclick=()=>{
   if(!previousMarks)return;
   choose(previousMarks);
   (keep.disabled?compare:keep).focus();
  };
  sort.onchange=direction.onchange=()=>{offset=0;updateOrder();draw();configure()};
  reorder.onclick=()=>{draw();sort.focus()};
  all.onclick=()=>choose(indices);none.onclick=()=>choose([]);
  // Uma correção pode mudar a palavra pesquisada. Mantenha os resultados
  // exibidos até a ação da pessoa, sem remover o campo enquanto ela digita.
  only.onclick=()=>{if(hits.length){mode.value=search.value='';choose(hits)}};
  search.oninput=mode.onchange=()=>{offset=0;draw()};
  $('reviewPrev').onclick=()=>{offset-=pageSize;draw()};
  $('reviewNext').onclick=()=>{offset+=pageSize;draw()};
  function expand(){
   if(!box.open){box.open=true;draw()}
  }
  return {load,selectedRows,expand};
 }
 // Os atalhos só deslocam o foco. O rascunho, as seleções e a prévia ficam
 // no mesmo formulário, e só o botão no final confirma a lista.
 function batchNavigation(review){
  const bar=$('batchJumps'),map=$('mapBatch'),content=$('batchContent');
  const targets=[
   ['batchJumpEntry','batchEntry'],['batchJumpReview','batchReviewTitle'],
   ['batchJumpTable','reviewScroll'],['batchJumpColumns','batchColumns'],['batchJumpPreview','sampleBatch']
  ];
  const buttons=targets.map(([id])=>$(id));
  function showData(visible){
   map.hidden=!visible;
   for(const b of buttons.slice(1))b.disabled=!visible;
  }
  showData(false);
  buttons.forEach((b,i)=>{
   b.onclick=()=>{
    if(b.disabled)return;
    let id=targets[i][1];
    if(id==='batchReviewTitle'||id==='reviewScroll')review.expand();
    if(id==='reviewScroll'&&$('reviewTable').hidden)id='reviewRange';
    if(id==='sampleBatch'&&!$('batchError').hidden)id='batchError';
    const target=$(id);
    target.focus({preventScroll:true});
    // A tabela rola dentro do formulário. Ao pedi-la, mostre o cabeçalho
    // e o primeiro registro da página sem deslocar o diálogo ou os atalhos.
    if(id==='reviewScroll'){target.scrollTop=0;target.scrollLeft=0}
    const distance=target.getBoundingClientRect().top-content.getBoundingClientRect().top;
    content.scrollTop=Math.max(0,content.scrollTop+distance-8);
   };
  });
  bar.onkeydown=e=>{
   if(e.ctrlKey||e.altKey||e.metaKey||e.shiftKey)return;
   const enabled=buttons.filter(b=>!b.disabled),index=enabled.indexOf(e.target);
   if(index<0||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
   e.preventDefault();
   const next=e.key==='Home'?0:e.key==='End'?enabled.length-1:index+(e.key==='ArrowLeft'?-1:1);
   enabled[(next+enabled.length)%enabled.length].focus();
  };
  return showData;
 }
 const demo='Nome;Turma;Quantidade\nAna Lima;3º A;2\nJoão Costa;4º B;1\nLia Silva;2º C;3';
 function open(edit=false,file=null){
  const previous=edit?s.batch:null;
  modal(previous?'Editar lista':'Importar planilha',
   '<div class="batchBox"><div id="batchJumps" role="navigation" aria-label="Atalhos da planilha">'+
   '<button type="button" id="batchJumpEntry" aria-controls="batchEntry">Entrada</button>'+
   '<button type="button" id="batchJumpReview" aria-controls="batchReview">Revisar</button>'+
   '<button type="button" id="batchJumpTable" aria-controls="reviewScroll">Tabela</button>'+
   '<button type="button" id="batchJumpColumns" aria-controls="batchColumns">Colunas</button>'+
   '<button type="button" id="batchJumpPreview" aria-controls="sampleBatch batchError makeBatch" aria-label="Prévia e confirmação">Prévia</button></div>'+
   '<div id="batchContent"><div id="batchEntry" role="group" tabindex="-1" aria-label="Entrada da planilha">'+
   '<p>Use Excel (.xlsx), CSV ou cole as células. A primeira linha dá nome às colunas.</p>'+
   '<div class="batchTools"><button id="pickCSV" class="outline">Escolher arquivo</button><button id="demoCSV" class="link">Usar exemplo</button>'+
   '<input hidden id="csvFile" type="file" accept=".xlsx,.csv,.tsv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv,text/tab-separated-values,text/plain"></div>'+
   '<label class="batchSelect" id="sheetLine" hidden>Aba do Excel<select id="sheetChoice"></select></label>'+
   '<p id="sheetNote" hidden>Fórmulas usam os resultados salvos no arquivo. Confira datas, valores e zeros à esquerda.</p>'+
   '<textarea id="rawCSV" spellcheck="false" maxlength="2000000" aria-label="Dados da planilha" placeholder="Nome;Turma;Quantidade&#10;Ana Lima;3º A;2"></textarea></div>'+
   '<div id="mapBatch" hidden><details id="batchReview"><summary id="batchReviewTitle">Revisar registros <strong id="reviewCount"></strong></summary>'+
   '<div class="reviewFind"><input type="search" id="batchSearch" maxlength="120" placeholder="Buscar na lista" aria-label="Buscar em todas as colunas">'+
   '<select id="batchFilter" aria-label="Mostrar registros"><option value="">Todos</option><option value="yes">Marcados</option><option value="no">Desmarcados</option><option value="duplicates">Repetidos</option></select></div>'+
   '<div class="reviewFind reviewSort"><label>Ordenar por<select id="batchSort"></select></label>'+
   '<label>Sentido<select id="batchDirection" aria-label="Sentido da ordenação" disabled><option value="asc">Crescente</option><option value="desc">Decrescente</option></select></label></div>'+
   '<details id="reviewDuplicates"><summary>Registros repetidos <strong id="dupeCount"></strong></summary>'+
   '<label for="dupeColumn">Comparar por</label><select id="dupeColumn" aria-describedby="dupeRule"></select>'+
   '<p id="dupeRule"></p><p id="dupeScope">Em cada grupo, fica o primeiro marcado na ordem atual. Vale para todas as páginas dos resultados. Não soma quantidades nem altera a planilha original.</p>'+
   '<p id="dupeStatus" role="status"></p><div class="dupeActions">'+
   '<button id="dupeKeep" class="outline" aria-describedby="dupeScope dupeStatus" disabled>Manter 1 por grupo</button>'+
   '<button id="dupeUndo" class="link" hidden>Desfazer seleção</button></div></details>'+
   '<div class="reviewActions"><button id="batchAll" class="link">Marcar todos</button><button id="batchNone" class="link">Limpar seleção</button>'+
   '<button id="batchOnly" class="outline" hidden>Marcar só os resultados</button></div>'+
   '<p>Toque para editar e deslize para ver as colunas. Os números indicam os registros de origem. A busca só filtra a tela. A ordem vale para todos os marcados na impressão.</p>'+
   '<div id="reviewScroll" role="region" tabindex="0" aria-label="Tabela de registros"><table id="reviewTable" aria-label="Registros da planilha"><thead><tr id="reviewHead"></tr></thead><tbody id="reviewRows"></tbody></table></div>'+
   '<button id="reviewReorder" class="outline" hidden>Atualizar tabela</button>'+
   '<div class="reviewNav"><button id="reviewPrev" class="outline" aria-label="Registros anteriores">‹</button>'+
   '<span id="reviewRange" role="status" tabindex="-1"></span><button id="reviewNext" class="outline" aria-label="Próximos registros">›</button></div></details>'+
   '<p id="reviewReset" role="status" hidden></p><p id="reviewOrder" role="status" hidden></p>'+
   '<h3 id="batchColumns" tabindex="-1">Dados das etiquetas</h3>'+
   '<label class="batchSelect" id="outputLine">Criar com<select id="batchOutput"><option value="">Textos da lista</option><option value="qr">QR Code por registro</option>'+
   '<option value="code128">Code 128 por registro</option><option value="ean13">EAN-13 por registro</option></select></label><div id="fieldMap"></div>'+
   '<label class="toggle" id="useLabelLine"><span>Usar a arte selecionada</span><input type="checkbox" id="useLabel" aria-describedby="artInfo"></label>'+
   '<p id="artInfo"></p><div id="sampleBatch" role="group" tabindex="-1" aria-labelledby="rowTitle" aria-describedby="previewBatch"><canvas id="batchCanvas" aria-label="Exemplo da primeira etiqueta"></canvas>'+
   '<div><strong id="rowTitle"></strong><p id="previewBatch"></p></div></div><p id="reviewNotice" role="status" hidden></p></div>'+
   '<p role="alert" id="batchError" tabindex="-1" hidden></p>'+
   '<button id="makeBatch" class="primary" disabled>'+(previous?'Atualizar lista':'Criar projeto com a lista')+'</button></div></div>');
  const area=$('rawCSV'),error=$('batchError'),button=$('makeBatch'),controls=$('fieldMap'),use=$('useLabel');
  const editingArt=selected(),output=$('batchOutput'),sheet=$('sheetChoice');
  const review=reviewRows(area,previous,configure);
  const showData=batchNavigation(review);
  const slots=editingArt.layers.filter(l=>l.type==='text'&&!l.hidden).length;
  let wantsArt=!s.batch;
  $('outputLine').hidden=!!previous;
  $('demoCSV').hidden=!!previous;
  $('useLabelLine').hidden=!!previous||!!s.batch;
  let parsed,prepared,inputs,sourceName='Etiquetas da planilha',timer,readId=0,workbook;
  function fail(msg){
   error.hidden=false;error.textContent=msg;button.disabled=true;prepared=null;
   $('sampleBatch').hidden=true;
  }
  function configure(){
   if(!area.isConnected||!inputs||$('mapBatch').hidden)return;
   const source=review.selectedRows();
   txt('artInfo','');
   try{
    if(area.value.length>MAX_SIZE)throw Error('A planilha ultrapassa 2 MB após a edição. Encurte os valores ou divida a lista.');
    const kind=output.value;
    $('useLabelLine').hidden=!!previous||!!s.batch||!!kind;
    for(let i=1;i<=2;i++)inputs[i].parentElement.hidden=!!kind;
    const title=kind?'Coluna do código':'Linha 1';
    inputs[0].parentElement.firstChild.textContent=title;
    inputs[0].setAttribute('aria-label',title);
    const cols=inputs.slice(0,kind?1:3).map(e=>+e.value).filter(n=>n>=0);
    // Reavalie ao mudar as colunas. Nunca sobrescreva a arte ou descarte dados
    // só para encaixar uma lista nova em menos camadas de texto.
    const short=!s.batch&&!kind&&slots<cols.length;
    use.disabled=short;
    use.checked=!!previous||(wantsArt&&!short&&!kind);
    const custom=use.checked;
    const batch=mapData(parsed,cols,+inputs[3].value,source);
    const art=kind?codeArt(batch,kind,L):makeArt(batch,custom?editingArt:null,L,previous);
    delete art.format;
    const next={...s,...formatOf(s),mixed:false,arts:[art],batch,active:0,order:'group',bg:custom?formatOf(s).bg:'#ffffff',name:previous?s.name:sourceName};
    if(!kind)Codes.validateProject(next);
    const g=layout(next);
    if(g.error)throw Error(g.error);
    if(!images.has(art.src)&&custom)throw Error('Aguarde a imagem carregar ou desative a arte selecionada.');
    const canvas=$('batchCanvas'),q=320/Math.max(g.w,g.h);
    canvas.width=Math.round(g.w*q);canvas.height=Math.round(g.h*q);
    const base=custom?getArt(art):surface(1,1),first=forRow(art,batch,0,g);
    paintLabel(canvas,g,{...next,...first},base);
    txt('artInfo',kind?(Codes.warning(first.layers[0],g)||'Cada registro terá seu próprio código. Confira a leitura após imprimir.'):
     previous?'Os campos seguem a ordem das linhas. Os ajustes da arte serão mantidos.':
     short?'O novo projeto terá uma etiqueta em branco com '+(cols.length===1?'1 linha de texto':cols.length+' linhas de texto')+
      ' e as mesmas medidas. '+(slots?'Para usar sua arte, escolha “Não usar” nas linhas extras.':'Sua arte atual não tem textos visíveis.'):
     (custom?'Os textos visíveis são substituídos de cima para baixo. ':'O projeto começa em branco. ')+
     'Para combinar textos e códigos, adicione QR Code ou Barras em Camadas e escolha uma coluna.');
    txt('rowTitle',batch.rows.length+(batch.rows.length===1?' registro':' registros'));
    txt('previewBatch',g.total+(g.total===1?' etiqueta em ':' etiquetas em ')+g.pages+(g.pages===1?' folha':' folhas'));
    $('sampleBatch').hidden=false;error.hidden=true;button.disabled=false;prepared=next;
   }catch(e){
    // Os códigos são validados na lista já filtrada. Mostre o número da tabela de origem.
    fail(e.message.replace(/^Registro (\d+) · /,(_,id)=>'Registro '+(source[+id-1]+1)+' · '));
   }
  }
  function loadData(){
   clearTimeout(timer);showData(false);
   if(!area.value.trim()){error.hidden=true;button.disabled=true;return}
   try{
    const data=parseCSV(area.value);
    review.load(data);
    if(inputs&&data.headers.length===parsed.headers.length&&data.headers.every((h,i)=>h===parsed.headers[i])){
     parsed=data;showData(true);configure();return;
    }
    parsed=data;
    // A lista exportada pode já ter um campo de texto chamado “Quantidade” ou “Cópias”.
    const qty=parsed.headers.length>1&&parsed.headers.at(-1)===copyTitle(parsed.headers.slice(0,-1))?parsed.headers.length-1:
      parsed.headers.findIndex(h=>/^(quantidade|quant|qtde|qtd|c[oó]pias|qty)$/i.test(h));
    const textCols=parsed.headers.map((_,i)=>i).filter(i=>i!==qty);
    controls.replaceChildren();
    inputs=['Linha 1','Linha 2','Linha 3','Quantidade'].map((label,i)=>{
     const wrap=document.createElement('label'),sel=document.createElement('select');
     wrap.textContent=label;sel.setAttribute('aria-label',label);
     if(i!==0)sel.add(new Option(i===3?'Uma por linha':'Não usar','-1'));
     parsed.headers.forEach((h,c)=>sel.add(new Option(h,String(c))));
     sel.value=String(i===3?qty:(textCols[i]??(i===0?0:-1)));
     sel.onchange=configure;wrap.append(sel);controls.append(wrap);return sel;
    });
    showData(true);configure();
   }catch(e){fail(e.message)}
  }
  function resetSheet(){
   workbook=null;sheet.replaceChildren();$('sheetLine').hidden=$('sheetNote').hidden=true;
  }
  async function showSheet(){
   if(!workbook)return;
   const id=++readId;
   clearTimeout(timer);prepared=null;button.disabled=true;error.hidden=true;
   showData(false);area.value='';
   try{
    const data=await workbook.sheet(+sheet.value);
    if(!area.isConnected||id!==readId)return;
    area.value=data;inputs=undefined;loadData();
   }catch(e){if(area.isConnected&&id===readId)fail(e.message)}
  }
  async function read(file){
   if(!file)return;
   const id=++readId;
   clearTimeout(timer);prepared=null;button.disabled=true;resetSheet();showData(false);
   try{
    if(file.size>MAX_SIZE)throw Error('Use um arquivo de até 2 MB.');
    const bytes=await file.arrayBuffer();
    if(!area.isConnected||id!==readId)return;
    const fileName=file.name.replace(/\.[^.]*$/,'').trim().slice(0,60)||sourceName;
    if(/\.xlsx$/i.test(file.name)){
     const book=await Workbook.open(bytes);
     if(!area.isConnected||id!==readId)return;
     workbook=book;sourceName=fileName;
     book.names.forEach((name,i)=>sheet.add(new Option(name,String(i))));
     $('sheetLine').hidden=book.names.length<2;$('sheetNote').hidden=false;
     return showSheet();
    }
    let data;
    try{data=new TextDecoder('utf-8',{fatal:true}).decode(bytes)}
    catch{data=new TextDecoder('windows-1252').decode(bytes)}
    if(data.includes('\0')||data.startsWith('PK\u0003\u0004'))throw Error('Salve a planilha como .xlsx ou CSV antes de importar.');
    sourceName=fileName;
    area.value=data;loadData();
   }catch(e){if(area.isConnected&&id===readId)fail(e.message)}
  }
  $('pickCSV').onclick=()=>$('csvFile').click();
  $('csvFile').onchange=e=>{read(e.target.files[0]);e.target.value=''};
  $('demoCSV').onclick=()=>{readId++;resetSheet();output.value='';sourceName='Etiquetas da planilha';area.value=demo;loadData()};
  area.oninput=()=>{
   readId++;button.disabled=true;prepared=null;clearTimeout(timer);showData(false);
   timer=setTimeout(()=>{if(area.isConnected)loadData()},140);
  };
  use.onchange=()=>{wantsArt=use.checked;configure()};
  output.onchange=configure;
  sheet.onchange=showSheet;
  button.onclick=async()=>{
   if(!prepared||button.disabled)return;
   button.disabled=true;
   try{
    const project=readSaved({matriz:3,project:prepared});
    if(previous){
     if(editingArt!==selected())throw Error('Abra a lista novamente.');
     page=0;recordIndex=0;update({arts:project.arts,batch:project.batch});
     changeTab('image');
    }else if(!await Library.start(project)){button.disabled=false;return}
    $('dialog').close();notify('Lista pronta. Confira a folha e edite os campos em Camadas.');
    globalThis.GeradorUso?.acao('planilha');
   }catch(e){fail(e.message||'Confira os dados da lista.')}
  };
  if(previous){area.value=serialize(previous);loadData()}
  if(file)read(file);
 }
 let recordIndex=0,currentBatch;
 function selectRecord(idx,keepPage=false){
  recordIndex=clamp(idx,0,s.batch.rows.length-1);
  if(!keepPage){
   let offset=0;
   for(let i=0;i<recordIndex;i++)offset+=s.batch.rows[i].qty;
   page=L.pageOf(offset);
  }
  changeMode('one');
 }
 function syncBatch(){
  const batch=s.batch;
  $('artOrder').hidden=$('collection').hidden=!!batch;
  $('batchSummary').hidden=!batch;
  txt('counts',batch?'Editar lista':'Editar por imagem');
  if(batch!==currentBatch){
   // Edição de célula e desfazer mantêm a coleção de campos da mesma lista.
   if(!batch||batch.fields!==currentBatch?.fields||!batch.rows[recordIndex])recordIndex=0;
   currentBatch=batch;
   const select=$('rowPick');select.replaceChildren();
   if(batch){
    batch.rows.forEach(({values,qty},i)=>select.add(new Option((i+1)+'. '+values.filter(Boolean).join(' · ').slice(0,72)+' × '+qty,String(i))));
    txt('batchStats',batch.rows.length+(batch.rows.length===1?' registro':' registros')+' · '+total(batch)+(total(batch)===1?' etiqueta':' etiquetas'));
    txt('batchHelp','Em Camadas, use '+tokens(batch).join(', ')+' nos textos ou escolha uma coluna ao criar um QR Code ou código de barras.');
   }
  }
  if(batch){
   $('rowPick').value=recordIndex;
   $('prevRow').disabled=!recordIndex;$('nextRow').disabled=recordIndex===batch.rows.length-1;
  }
 }
 function setSlots(skip,omit=[]){
  page=0;mode='sheet';zoom=1;offset={x:0,y:0};
  if(skip===s.skip&&!omit.length&&!s.omit?.length){sync();return}
  update({skip,omit,slotCols:omit.length?L.cols:0,slotRows:omit.length?L.rows:0});
 }
 function position(){
  const {per,cols,rows,total}=L;
  if(!per)return;
  modal('Posições da primeira folha',
   '<div class="slotPicker"><div class="segments"><button id="slotStart">Começar em</button><button id="slotCustom">Escolher posições</button></div>'+
   '<p id="slotPrompt"></p><label id="slotLabel">Posição inicial <input id="slotNum" type="number" inputmode="numeric" min="1" step="1"></label>'+
   '<div class="batchTools" id="slotTools"><button class="link" id="slotAll">Marcar todas</button><button class="link" id="slotNone">Limpar seleção</button></div>'+
   '<div id="slotMap" aria-label="Posições da primeira folha"></div>'+
   '<div id="slotNav"><button id="slotPrev" class="outline" aria-label="Linhas anteriores">‹</button><span id="slotRange"></span><button id="slotNext" class="outline" aria-label="Próximas linhas">›</button></div>'+
   '<p role="status" id="slotText"></p><button id="applyStart" class="primary">Aplicar posições</button></div>');
  const input=$('slotNum'),map=$('slotMap'),apply=$('applyStart');
  let custom=!!s.omit?.length,changedStart=false;
  const omitted=new Set(L.staleSlots?[]:s.omit);
  input.max=per;input.value=s.skip<per?s.skip+1:1;
  if(!custom)for(let i=0;i<input.value-1;i++)omitted.add(i);
  // Grades grandes são apresentadas em grupos de linhas inteiras.
  const chunk=cols*Math.max(1,Math.floor(600/cols));
  let block=-1;
  const buttons=new Map();
  map.style.gridTemplateColumns='repeat('+cols+',minmax('+(per>999?52:40)+'px,1fr))';
  function showBlock(index){
   if(block===index)return;
   block=index;
   const start=block*chunk,end=Math.min(start+chunk,per);
   map.replaceChildren();buttons.clear();
   for(let i=start;i<end;i++){
    const el=document.createElement('button');el.textContent=i+1;
    el.setAttribute('aria-label','Posição '+(i+1));
    el.onclick=()=>{
     if(custom){
      if(omitted.has(i))omitted.delete(i);else omitted.add(i);
     }else{input.value=i+1;changedStart=true}
     refresh();
    };
    buttons.set(i,el);map.append(el);
   }
   map.scrollTop=0;
   $('slotNav').hidden=per<=chunk;
   $('slotPrev').disabled=!block;$('slotNext').disabled=end===per;
   txt('slotRange','Linhas '+(start/cols+1)+' a '+end/cols);
  }
  function refresh(){
   const start=+input.value-1;
   const count=custom?per-omitted.size:per-start;
   const valid=custom?count>0:Number.isInteger(start)&&start>=0&&start<per;
   apply.disabled=!valid;
   buttons.forEach((b,i)=>{
    const used=custom?omitted.has(i):valid&&i<start;
    b.classList.toggle('used',used);
    b.setAttribute('aria-pressed',custom?!used:valid&&i===start);
   });
   const first=Math.min(total,count),rest=total-first;
   txt('slotText',!valid?(custom?'Marque pelo menos uma posição.':'Escolha um número de 1 a '+per+'.'):
    count+' de '+per+' posições disponíveis. '+first+' nesta folha'+(rest?' e '+rest+' nas próximas, a partir da posição 1.':'.'));
  }
  function choose(multiple){
   if(multiple&&changedStart&&input.value&&input.validity.valid){
    omitted.clear();
    for(let i=0;i<input.value-1;i++)omitted.add(i);
    changedStart=false;
   }
   custom=multiple;
   active($('slotCustom'),custom);active($('slotStart'),!custom);
   $('slotLabel').hidden=custom;$('slotTools').hidden=!custom;
   txt('slotPrompt',custom?'Toque para marcar ou desmarcar. Só os espaços roxos ficam disponíveis na primeira folha.':
    'Escolha onde começar. Os espaços anteriores ficarão vazios.');
   showBlock(custom?0:clamp(Math.floor((+input.value-1)/chunk),0,Math.ceil(per/chunk)-1));
   refresh();
  }
  $('slotStart').onclick=()=>choose(false);
  $('slotCustom').onclick=()=>choose(true);
  $('slotAll').onclick=()=>{omitted.clear();refresh()};
  $('slotNone').onclick=()=>{for(let i=0;i<per;i++)omitted.add(i);refresh()};
  $('slotPrev').onclick=()=>{showBlock(block-1);refresh()};
  $('slotNext').onclick=()=>{showBlock(block+1);refresh()};
  input.oninput=()=>{
   changedStart=true;
   const i=+input.value-1;
   if(Number.isInteger(i)&&i>=0&&i<per){
    showBlock(Math.floor(i/chunk));
    // Ao deslizar, role apenas a grade, mantendo a barra sob o dedo.
    const cell=buttons.get(i);
    if(cell&&document.activeElement!==input){
     const rect=cell.getBoundingClientRect(),area=map.getBoundingClientRect();
     if(rect.top<area.top)map.scrollTop+=rect.top-area.top;
     else if(rect.bottom>area.bottom)map.scrollTop+=rect.bottom-area.bottom;
    }else cell?.scrollIntoView({block:'nearest',inline:'nearest'});
   }
   refresh();
  };
  input.onkeydown=e=>{if(e.key==='Enter')apply.click()};
  apply.onclick=()=>{
   if(apply.disabled)return;
   $('dialog').close();
   if(custom)setSlots(0,[...omitted].sort((a,b)=>a-b));else setSlots(+input.value-1);
  };
  choose(custom);
  if(!custom)buttons.get(+input.value-1)?.scrollIntoView({block:'nearest',inline:'nearest'});
 }
 function syncUI(){
  syncBatch();
  if(s.mixed){
   $('firstReset').hidden=$('firstCell').disabled=true;
   txt('firstLabel','Grade mista');txt('skipHint','Os espaços individuais exigem uma grade uniforme.');
   return;
  }
  const individual=!!s.omit?.length,invalid=L.staleSlots||L.skip>=L.per;
  $('stackFlow').disabled=$('stackFlow').hidden=!s.batch;
  $('printFlow').value=s.flow||'';
  txt('flowHint',s.flow==='stack'?
   'Coloque a folha 1 por cima e corte o bloco. Descarte os espaços vazios. Junte as pilhas por linha, '+(s.mirror?'da direita para a esquerda.':'da esquerda para a direita.'):
   (s.flow==='column'?'Preenche cada coluna de cima para baixo.':'Preenche uma linha por vez.')+
   (!s.batch?' Para cortar e empilhar, use Nº e datas ou Planilha.':''));
  $('firstReset').hidden=!L.skip;
  $('firstCell').disabled=!L.per;
  txt('firstLabel',!L.per?'Ajustar medidas':invalid?'Revisar posições':individual?(L.per-L.skip)+' de '+L.per+' posições':'Posição '+(s.skip+1)+' de '+L.per);
  txt('skipHint',invalid&&L.skip?'A grade mudou. Escolha outras posições ou reinicie.':
   individual?'Somente as posições marcadas serão usadas na primeira folha. As demais folhas começam na posição 1.':
   s.flow==='column'&&s.skip?(s.skip===1?'A posição 1 fica vazia.':'As primeiras '+s.skip+' posições, contadas por linha, ficam vazias.')+' A impressão segue por coluna nos espaços livres.':
   !s.skip?'Escolha onde começar ou marque os espaços livres de uma folha já usada.':
   'A primeira folha começa na linha '+(Math.floor(s.skip/L.cols)+1)+', coluna '+(s.skip%L.cols+1)+'. Sobram '+(L.per-s.skip)+' lugares.');
 }
 function init(){
  $('openModels').onclick=$('modelsMenu').onclick=()=>Templates.open();
  $('openData').onclick=$('dataMenu').onclick=()=>open();
  $('editBatch').onclick=()=>open(true);
  $('batchExport').onclick=exportList;
  $('nextRow').onclick=()=>selectRecord(recordIndex+1);
  $('prevRow').onclick=()=>selectRecord(recordIndex-1);
  $('rowPick').onchange=e=>selectRecord(+e.target.value);
  $('firstCell').onclick=position;
  $('printFlow').onchange=e=>{
   page=0;update({flow:e.target.value});changeMode('sheet');
  };
  $('firstReset').onclick=()=>setSlots(0);
 }
 return {validate,total,parseCSV,mapData,serialize,exportCSV,makeArt,codeArt,forRow,open,init,selectRecord,sync:syncUI,get index(){return recordIndex}};
})();
