'use strict';
// A planilha associa dados a uma única arte editável. As linhas ficam no projeto local.
const Batch=(()=>{
 const MAX_ROWS=1000, MAX_SIZE=2000000;
 const total=batch=>batch.rows.reduce((n,row)=>n+row.qty,0);
 function validate(batch){
  const {fields,rows}=batch;
  if(!Array.isArray(fields)||!fields.length||fields.length>3||
    fields.some(h=>typeof h!=='string'||!h.trim()||/[{}\r\n\t]/.test(h)||h.length>40)||
    new Set(fields).size!==fields.length)throw Error('Escolha até três colunas diferentes com títulos de até 40 caracteres, sem chaves.');
  if(!Array.isArray(rows)||!rows.length||rows.length>MAX_ROWS)throw Error('Use de 1 a 1.000 registros.');
  const checked=rows.map((row,i)=>{
   const {values,qty}=row;
   if(!Array.isArray(values)||values.length!==fields.length||!values.every(v=>typeof v==='string'&&v.length<=180)||
      !values.some(v=>v.trim()))throw Error('Confira a linha '+(i+2)+'. Preencha algum campo e use até 180 caracteres por célula.');
   if(!Number.isInteger(qty)||qty<1||qty>10000)throw Error('Use uma quantidade inteira de 1 a 10.000 na linha '+(i+2)+'.');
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
 function mapData(data,cols,amount){
  const fields=cols.map(c=>data.headers[c]);
  if(cols.includes(amount))throw Error('Use uma coluna separada para a quantidade.');
  const rows=data.rows.map(r=>({values:cols.map(c=>r[c]),qty:amount<0?1:/^\d+$/.test(r[amount])?Number(r[amount]):NaN}));
  return validate({fields,rows});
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
    const intact=original.every((l,i)=>Object.keys(l).every(k=>l[k]===layers[i]?.[k]));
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
     throw Error('Falta espaço para '+field+'. Em Camadas, posicione um texto com esse campo ou escolha “Não usar” para a linha extra.');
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
 function serialize(batch){
  const head=[...batch.fields];
  let title='Cópias';while(head.includes(title))title+=' 2';
  const matrix=[[...head,title],...batch.rows.map(row=>[...row.values,row.qty])];
  return matrix.map(row=>row.map(value=>'"'+String(value).replaceAll('"','""')+'"').join(';')).join('\n');
 }
 const demo='Nome;Turma;Quantidade\nAna Lima;3º A;2\nJoão Costa;4º B;1\nLia Silva;2º C;3';
 function open(edit=false,file=null){
  const previous=edit?s.batch:null;
  modal(previous?'Editar lista':'Importar planilha',
   '<div class="batchBox"><p>Use Excel (.xlsx), CSV ou cole as células. A primeira linha dá nome às colunas.</p>'+
   '<div class="batchTools"><button id="pickCSV" class="outline">Escolher arquivo</button><button id="demoCSV" class="link">Usar exemplo</button>'+
   '<input hidden id="csvFile" type="file" accept=".xlsx,.csv,.tsv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv,text/tab-separated-values,text/plain"></div>'+
   '<label class="batchSelect" id="sheetLine" hidden>Aba do Excel<select id="sheetChoice"></select></label>'+
   '<p id="sheetNote" hidden>Fórmulas usam os resultados salvos no arquivo. Confira datas, valores e zeros à esquerda.</p>'+
   '<textarea id="rawCSV" spellcheck="false" maxlength="2000000" aria-label="Dados da planilha" placeholder="Nome;Turma;Quantidade&#10;Ana Lima;3º A;2"></textarea>'+
   '<div id="mapBatch" hidden><h3>Dados das etiquetas</h3>'+
   '<label class="batchSelect" id="outputLine">Criar com<select id="batchOutput"><option value="">Textos da lista</option><option value="qr">QR Code por registro</option>'+
   '<option value="code128">Code 128 por registro</option><option value="ean13">EAN-13 por registro</option></select></label><div id="fieldMap"></div>'+
   '<label class="toggle" id="useLabelLine"><span>Usar a arte selecionada</span><input type="checkbox" id="useLabel" aria-describedby="artInfo"></label>'+
   '<p id="artInfo"></p><div id="sampleBatch"><canvas id="batchCanvas" aria-label="Exemplo da primeira etiqueta"></canvas>'+
   '<div><strong id="rowTitle"></strong><p id="previewBatch"></p></div></div></div>'+
   '<p role="alert" id="batchError" hidden></p>'+
   '<button id="makeBatch" class="primary" disabled>'+(previous?'Atualizar lista':'Criar projeto com a lista')+'</button></div>');
  const area=$('rawCSV'),error=$('batchError'),button=$('makeBatch'),controls=$('fieldMap'),use=$('useLabel');
  const editingArt=selected(),output=$('batchOutput'),sheet=$('sheetChoice');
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
   try{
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
    const batch=mapData(parsed,cols,+inputs[3].value);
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
   }catch(e){fail(e.message)}
  }
  function loadData(){
   clearTimeout(timer);$('mapBatch').hidden=true;
   if(!area.value.trim()){error.hidden=true;button.disabled=true;return}
   try{
    const data=parseCSV(area.value);
    if(inputs&&data.headers.length===parsed.headers.length&&data.headers.every((h,i)=>h===parsed.headers[i])){
     parsed=data;$('mapBatch').hidden=false;configure();return;
    }
    parsed=data;
    const qty=previous&&area.value===serialize(previous)?parsed.headers.length-1:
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
    $('mapBatch').hidden=false;configure();
   }catch(e){fail(e.message)}
  }
  function resetSheet(){
   workbook=null;sheet.replaceChildren();$('sheetLine').hidden=$('sheetNote').hidden=true;
  }
  async function showSheet(){
   if(!workbook)return;
   const id=++readId;
   clearTimeout(timer);prepared=null;button.disabled=true;error.hidden=true;
   $('mapBatch').hidden=true;area.value='';
   try{
    const data=await workbook.sheet(+sheet.value);
    if(!area.isConnected||id!==readId)return;
    area.value=data;inputs=undefined;loadData();
   }catch(e){if(area.isConnected&&id===readId)fail(e.message)}
  }
  async function read(file){
   if(!file)return;
   const id=++readId;
   clearTimeout(timer);prepared=null;button.disabled=true;resetSheet();$('mapBatch').hidden=true;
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
   readId++;button.disabled=true;prepared=null;clearTimeout(timer);$('mapBatch').hidden=true;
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
   }catch(e){fail(e.message||'Confira os dados da lista.')}
  };
  if(previous){area.value=serialize(previous);loadData()}
  if(file)read(file);
 }
 let recordIndex=0,currentBatch;
 function selectRecord(idx){
  recordIndex=clamp(idx,0,s.batch.rows.length-1);
  let offset=L.skip;
  for(let i=0;i<recordIndex;i++)offset+=s.batch.rows[i].qty;
  page=Math.floor(offset/(L.per||1));
  changeMode('one');
 }
 function syncBatch(){
  const batch=s.batch;
  $('artOrder').hidden=$('collection').hidden=!!batch;
  $('batchSummary').hidden=!batch;
  txt('counts',batch?'Editar lista':'Editar por imagem');
  if(batch!==currentBatch){
   currentBatch=batch;recordIndex=0;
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
    buttons.get(i)?.scrollIntoView({block:'nearest',inline:'nearest'});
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
  $('firstReset').hidden=!L.skip;
  $('firstCell').disabled=!L.per;
  txt('firstLabel',!L.per?'Ajustar medidas':invalid?'Revisar posições':individual?(L.per-L.skip)+' de '+L.per+' posições':'Posição '+(s.skip+1)+' de '+L.per);
  txt('skipHint',invalid&&L.skip?'A grade mudou. Escolha outras posições ou reinicie.':
   individual?'Somente as posições marcadas serão usadas na primeira folha. As demais folhas começam na posição 1.':
   !s.skip?'Escolha onde começar ou marque os espaços livres de uma folha já usada.':
   'A primeira folha começa na linha '+(Math.floor(s.skip/L.cols)+1)+', coluna '+(s.skip%L.cols+1)+'. Sobram '+(L.per-s.skip)+' lugares.');
 }
 function init(){
  $('openModels').onclick=$('modelsMenu').onclick=()=>Templates.open();
  $('openData').onclick=$('dataMenu').onclick=()=>open();
  $('editBatch').onclick=()=>open(true);
  $('nextRow').onclick=()=>selectRecord(recordIndex+1);
  $('prevRow').onclick=()=>selectRecord(recordIndex-1);
  $('rowPick').onchange=e=>selectRecord(+e.target.value);
  $('firstCell').onclick=position;
  $('firstReset').onclick=()=>setSlots(0);
 }
 return {validate,total,parseCSV,mapData,serialize,makeArt,codeArt,forRow,open,init,sync:syncUI,get index(){return recordIndex}};
})();
