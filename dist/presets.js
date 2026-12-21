'use strict';
const Presets=(()=>{
 // Dados locais em milímetros. Medidas dos fabricantes e arredondamentos em docs/gabaritos.md.
 // Marca, papel, códigos equivalentes, colunas, linhas, largura, altura, intervalo X, raio.
 const catalog=[
  ['Pimaco','A4','A4255 A4055 A4355',3,9,63.5,31,2.6],
  ['Pimaco','A4','A4248 A4048 A4348',6,16,31,17,2],
  ['Pimaco','A4','A4249 A4049 A4349',7,18,26,15,2],
  ['Pimaco','A4','A4250 A4050 A4350',2,5,99,55.8,2.6],
  ['Pimaco','A4','A4251 A4051 A4351',5,13,38.2,21.2,2.5],
  ['Pimaco','A4','A4254 A4054 A4354 A4054R',2,11,99,25.4,2.6],
  ['Pimaco','A4','A4256 A4056 A4356 A4056R',3,11,63.5,25.4,2.6],
  ['Pimaco','A4','A4260 A4060 A4360',3,7,63.5,38.1,2.6],
  ['Pimaco','A4','A4261 A4361',3,6,63.5,46.5,2.6],
  ['Pimaco','A4','A4262 A4062 A4362',2,8,99,33.9,2.6],
  ['Pimaco','A4','A4263 A4063 A4363 A4063R',2,7,99,38.1,2.6],
  ['Pimaco','A4','A4264 A4364',3,4,63.5,71.9,2.6],
  ['Pimaco','A4','A4265 A4365',2,4,99,67.8,2.6],
  ['Pimaco','A4','A4267 A4067 A4367',1,1,200,288.5],
  ['Pimaco','A4','A4268 A4368',1,2,199.9,143.4],
  ['Pimaco','Carta','6180 6080 6280 62580',3,10,66.7,25.4,3.1],
  ['Pimaco','Carta','6187 6087 6287',4,20,44.4,12.7,3.1],
  ['Pimaco','Carta','6286 6086',1,2,212.7,138.1],
  ['Pimaco','Carta','6288 6088',2,2,106.4,138.1],
  ['Avery','Carta','5160 5260 8160',3,10,66.68,25.4,3.17,2.54],
  ['Avery','Carta','5126 8126',1,2,215.9,139.7],
  ['Avery','Carta','5165 8165',1,1,215.9,279.4],
  ['APLI','A4','01281',1,1,210,297],
  ['OnlineLabels','A4','EU30033',2,2,105,148.5]
 ].map(([brand,size,codes,cols,rows,w,h,gx=0,radius=0])=>{
  const [width,height]=paperSizes[size];
  const mx=+((width-cols*w-(cols-1)*gx)/2).toFixed(2),my=+((height-rows*h)/2).toFixed(2);
  const grid={size,orientation:'portrait',shape:'rect',grid:'manual',cols,rows,w,h,mx,my,gx,gy:0,radius};
  return {brand,codes:codes.split(' '),grid};
 });
 const dimensions=g=>fmt(g.w)+' × '+fmt(g.h)+' mm';
 const icon=name=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[name]+'"/></svg>';
 const current=()=>catalog.find(({grid})=>Object.keys(grid).every(k=>grid[k]===s[k]));
 function search(query){
  const tokens=query.toUpperCase().replace(/(\d)\.(\d)/g,'$1,$2').split(/[\s×xX/-]+/).filter(Boolean);
  return catalog.filter(({brand,codes,grid:g})=>{
   const label=[brand,...codes,g.size,dimensions(g),g.cols*g.rows].join(' ').toUpperCase();
   return tokens.every(token=>label.includes(token));
  });
 }
 function patchFor(item){
  return {...item.grid,mixed:false,guide:false,edgeMarks:false,skip:0,omit:[],slotCols:0,slotRows:0};
 }
 const storageKey='matriz.gabaritos.v1',maxGrids=50,maxBytes=64*1024;
 // Só ficam as medidas do papel e das etiquetas. Exclui arte, dados, posições usadas e calibração.
 function customGrid(p){
  if(p.mixed)throw Error('Para salvar um gabarito, use uma única medida de etiqueta.');
  const fields=['size','orientation','shape','grid','cols','rows','w','h','radius','mx','my','gx','gy'];
  if(p.size==='custom')fields.push('pw','ph');
  const grid=Object.fromEntries(fields.map(k=>[k,p[k]]));
  const sample=blankProject();
  sample.arts[0].qty=1;
  const checked=readSaved({matriz:3,project:{...sample,...grid}});
  if(layout(checked).error)throw Error('Confira as medidas da folha antes de salvar.');
  return grid;
 }
 function gridName(value){
  if(typeof value!=='string'||!value.trim()||value.length>48||/[\u0000-\u001f\u007f-\u009f]/.test(value))
   throw Error('Use um nome de até 48 caracteres, em uma linha.');
  return value.trim();
 }
 const nameKey=name=>name.normalize('NFC').replace(/\s+/g,' ').toLocaleLowerCase('pt-BR');
 const entry=item=>({name:gridName(item?.name),grid:customGrid(item.grid)});
 function savedGrids(){
  try{
   const list=JSON.parse(localStorage.getItem(storageKey)||'[]');
   if(!Array.isArray(list))return [];
   const result=[];
   for(const item of list.slice(0,maxGrids))try{result.push(entry(item))}catch{}
   return result;
  }catch{return []}
 }
 // O arquivo é independente dos projetos. A lista de campos de customGrid
 // vale também para arquivos gerados ou alterados fora do editor.
 function gridFile(items){
  if(!items.length||items.length>maxGrids)throw Error('Confira os gabaritos salvos.');
  const data={matrizGabaritos:1,gabaritos:items.map(entry)};
  const file=new Blob([JSON.stringify(data)],{type:'application/json'});
  if(file.size>maxBytes)throw Error('O arquivo ultrapassa 64 KB.');
  return file;
 }
 async function readFile(file){
  if(file.size>maxBytes)throw Error('O arquivo de gabaritos pode ter até 64 KB.');
  try{
   const data=JSON.parse((await file.text()).replace(/^\ufeff/,''));
   if(data?.matrizGabaritos!==1||!Array.isArray(data.gabaritos)||!data.gabaritos.length)throw Error();
   return data.gabaritos;
  }catch{throw Error('Escolha um arquivo .matriz-gabaritos.json exportado em Meus gabaritos.')}
 }
 function planImport(incoming,existing){
  const names=new Set(existing.map(item=>nameKey(item.name)));
  const plan={add:[],invalid:0,duplicate:0,full:0};
  for(const raw of incoming){
   if(typeof raw?.name!=='string'||!raw.grid||typeof raw.grid!=='object'){plan.invalid++;continue}
   let item;
   try{item=entry(raw)}catch{plan.invalid++;continue}
   const key=nameKey(item.name);
   if(names.has(key)){plan.duplicate++;continue}
   names.add(key);
   if(existing.length+plan.add.length>=maxGrids){plan.full++;continue}
   plan.add.push(item);
  }
  plan.ignored=incoming.length-plan.add.length;
  return plan;
 }
 function localSnapshot(){
  try{
   const raw=localStorage.getItem(storageKey)||'[]',items=JSON.parse(raw);
   if(!Array.isArray(items)||items.length>maxGrids)throw Error();
   return {raw,items:items.map(entry)};
  }catch{throw Error('Não foi possível conferir os gabaritos salvos neste navegador. Nada foi importado.')}
 }
 let reader;
 function importFile(file){
  if(!file)return;
  if(!$('dialog').open)return manage(file);
  if($('gridHome')&&reader)return reader(file);
  notify('Feche a janela atual para abrir o arquivo de gabaritos.');
 }
 function manage(source){
  modal('Meus gabaritos','<div class="presetPanel" id="gridManager"><div id="gridHome">'+
   '<p>Guarde ou transfira as medidas da folha e das etiquetas. Fotos, textos, posições usadas e calibração ficam de fora.</p>'+
   '<form id="saveGrid"><label class="input"><input id="gridName" aria-label="Nome do gabarito" placeholder="Ex. Adesivo redondo 30 mm" required maxlength="48"></label>'+
   '<button class="outline">Salvar medidas atuais</button></form>'+
   '<div class="toolsRow"><button class="outline" id="gridExport">'+icon('download')+'Exportar</button>'+
   '<button class="outline" id="gridImport">'+icon('upload')+'Importar</button></div>'+
   '<input type="file" hidden id="gridFile" accept=".json,application/json">'+
   '<small id="gridCapacity"></small></div>'+
   '<div id="gridReview" hidden><h3 tabindex="-1" id="gridReviewTitle">Conferir gabaritos</h3>'+
   '<p id="gridSummary" role="status"></p><p id="gridReasons"></p><ul id="gridIncoming" aria-label="Gabaritos a importar"></ul>'+
   '<p>Os seus gabaritos e o projeto aberto serão mantidos.</p>'+
   '<div class="toolsRow"><button id="gridCancel" class="outline">Voltar</button>'+
   '<button id="gridConfirm" class="primary">Confirmar importação</button></div></div>'+
   '<p id="gridStatus" role="status"></p><div id="savedGrids"></div></div>');
  const list=$('savedGrids'),name=$('gridName');
  const home=$('gridHome'),review=$('gridReview'),fileInput=$('gridFile'),confirmImport=$('gridConfirm');
  let pending;
  function store(items){
   try{localStorage.setItem(storageKey,JSON.stringify(items));render();return true}
   catch{txt('gridStatus','O navegador não conseguiu guardar os gabaritos. Confira o espaço disponível.');return false}
  }
  function render(){
   list.replaceChildren();
   const items=savedGrids();
   $('gridExport').disabled=!items.length;
   txt('gridCapacity',items.length+' de '+maxGrids+' salvos · Arquivo JSON de até 64 KB');
   if(!items.length)return;
   const info=document.createElement('p');
   info.textContent='Aplicar preserva as artes e a calibração, libera as posições usadas e desativa as linhas de corte.';
   list.append(info);
   for(const item of items){
    const patch=patchFor(item),g=layout({...s,...patch}),card=document.createElement('div');
    card.className='myGrid';
    card.innerHTML='<strong></strong><span></span><div class="toolsRow"><button class="outline">Excluir</button><button class="primary">Aplicar</button></div>';
    card.querySelector('strong').textContent=item.name;
    card.querySelector('span').textContent=fmt(g.width)+' × '+fmt(g.height)+' mm · '+dimensions(g)+' · '+g.cols+' × '+g.rows+(g.error?' · '+g.error:'');
    const [remove,apply]=card.querySelectorAll('button');
    remove.setAttribute('aria-label','Excluir '+item.name);
    remove.onclick=()=>{
     if(confirm('Excluir o gabarito “'+item.name+'” deste navegador?')&&store(savedGrids().filter(i=>i.name!==item.name)))txt('gridStatus','Gabarito excluído.');
    };
    apply.setAttribute('aria-label','Aplicar '+item.name);
    apply.disabled=!!g.error;
    apply.onclick=()=>{
     $('dialog').close();page=0;update(patch);changeMode('sheet');
     notify('Medidas aplicadas. Confira a folha antes de imprimir.');
    };
    list.append(card);
   }
  }
  $('saveGrid').onsubmit=e=>{
   e.preventDefault();
   let label;
   try{label=gridName(name.value)}catch(error){return txt('gridStatus',error.message)}
   const items=savedGrids();
   if(items.some(i=>nameKey(i.name)===nameKey(label)))return txt('gridStatus','Já existe um gabarito com esse nome. Escolha outro.');
   if(items.length>=maxGrids)return txt('gridStatus','Há 50 gabaritos salvos. Exclua um para guardar outro.');
   let grid;
   try{grid=customGrid(s)}catch{return txt('gridStatus','Confira as medidas da folha antes de salvar.')}
   if(store([{name:label,grid},...items])){name.value='';txt('gridStatus','Medidas salvas neste navegador.')}
  };
  $('gridExport').onclick=()=>{
   try{
    const file=gridFile(savedGrids());
    download(file,'Gerador-'+new Date().toISOString().slice(0,10)+'.matriz-gabaritos.json');
    txt('gridStatus','Arquivo gerado. No outro aparelho, abra Meus gabaritos e toque em Importar.');
   }catch{txt('gridStatus','Não foi possível exportar. Confira os gabaritos salvos e tente novamente.')}
  };
  function showReview(incoming,previous){
   const plan=planImport(incoming,previous.items);
   pending={incoming,previous,plan};
   home.hidden=list.hidden=true;review.hidden=false;
   confirmImport.disabled=!plan.add.length;
   txt('gridSummary',plan.add.length+' de '+incoming.length+' para importar · '+plan.ignored+(plan.ignored===1?' ignorado':' ignorados'));
   const reasons=[];
   if(plan.duplicate)reasons.push('Nomes repetidos · '+plan.duplicate);
   if(plan.invalid)reasons.push('Nomes ou medidas inválidos · '+plan.invalid);
   if(plan.full)reasons.push('Sem vaga no limite de 50 · '+plan.full);
   txt('gridReasons',reasons.join(' / '));
   const preview=$('gridIncoming');
   preview.hidden=!plan.add.length;
   preview.replaceChildren();
   for(const item of plan.add){
    const li=document.createElement('li'),title=document.createElement('strong'),summary=document.createElement('span');
    const g=layout({...blankProject(),...item.grid});
    title.textContent=item.name;
    const shape={circle:'Redonda',rect:'Retangular',oval:'Oval'}[item.grid.shape];
    summary.textContent=shape+' · '+fmt(g.w)+' × '+fmt(g.h)+' mm · Grade '+g.cols+' × '+g.rows+
     ' · Folha '+fmt(g.width)+' × '+fmt(g.height)+' mm';
    li.append(title,summary);preview.append(li);
   }
   preview.scrollTop=0;
   $('dialog').scrollTop=0;
   $('gridReviewTitle').focus({preventScroll:true});
  }
  function finishReview(text){
   pending=null;review.hidden=true;home.hidden=list.hidden=false;
   txt('gridStatus',text);
   $('gridImport').focus({preventScroll:true});
  }
  $('gridImport').onclick=()=>fileInput.click();
  async function inspectFile(file){
   if(!file||home.inert)return;
   if(pending)return txt('gridStatus','Conclua a importação ou toque em Voltar antes de escolher outro arquivo.');
   home.inert=true;
   txt('gridStatus','Conferindo gabaritos…');
   try{
    const incoming=await readFile(file);
    if(!review.isConnected||!$('dialog').open)return;
    showReview(incoming,localSnapshot());
    txt('gridStatus','');
   }catch(error){
    if(review.isConnected&&$('dialog').open)txt('gridStatus',error.message);
   }finally{home.inert=false}
  }
  reader=inspectFile;
  $('dialog').addEventListener('close',()=>{if(reader===inspectFile)reader=null},{once:true});
  fileInput.onchange=()=>{
   const file=fileInput.files[0];
   fileInput.value='';
   return inspectFile(file);
  };
  $('gridCancel').onclick=()=>{render();finishReview('')};
  confirmImport.onclick=()=>{
   if(!pending||!pending.plan.add.length)return;
   const {incoming,previous,plan}=pending;
   let latest;
   try{latest=localSnapshot()}catch(error){return txt('gridStatus',error.message)}
   if(latest.raw!==previous.raw){
    showReview(incoming,latest);
    return txt('gridStatus','A lista mudou em outra aba. Confira a prévia atualizada antes de confirmar.');
   }
   if(store([...plan.add,...latest.items]))finishReview(plan.add.length+(plan.add.length===1?' importado':' importados')+
    ' · '+plan.ignored+(plan.ignored===1?' ignorado':' ignorados'));
  };
  render();
  if(source)return inspectFile(source);
 }
 function preview(g,grid){
  let cells='';
  for(let r=0;r<g.rows;r++)for(let c=0;c<g.cols;c++){
   const x=g.x+c*(g.w+grid.gx),y=g.y+r*(g.h+grid.gy);
   cells+='<rect x="'+x+'" y="'+y+'" width="'+g.w+'" height="'+g.h+'" rx="'+g.radius+'"/>';
  }
  return '<svg aria-hidden="true" class="presetSheet" viewBox="0 0 '+g.width+' '+g.height+'">'+cells+'</svg>';
 }
 function open(){
  modal('Gabaritos de folha',
   '<div class="presetPanel"><label class="input">'+icon('tag')+
   '<input id="presetSearch" type="search" aria-label="Buscar por marca, código ou medida" placeholder="Marca, código ou medida" maxlength="60" autocomplete="off"></label>'+
   '<div class="select"><select id="presetList" aria-label="Gabarito"></select>'+icon('down')+'</div>'+
   '<div id="presetInfo" aria-live="polite"></div>'+
   '<button id="presetApply" class="primary">Aplicar gabarito</button></div>');
  const list=$('presetList'),apply=$('presetApply'),input=$('presetSearch');
  function show(){
   const item=catalog[list.value];
   apply.disabled=true;
   if(!item){
    txt('presetInfo','Nenhum gabarito encontrado. Tente um código como 6180 ou 5160.');
    return;
   }
   const project={...s,...patchFor(item)},g=layout(project);
   const summary=g.cols+' × '+g.rows+' · '+g.per+' por folha';
   const result=g.pages+(g.pages===1?' folha':' folhas')+' no projeto.';
   $('presetInfo').innerHTML='<div class="presetCard">'+preview(g,item.grid)+
    '<div><strong>'+dimensions(g)+'</strong><span>'+summary+'</span><span>Intervalos de '+fmt(project.gx)+' × '+fmt(project.gy)+' mm</span>'+
    '<span>Esquerda '+fmt(g.x)+' mm · topo '+fmt(g.y)+' mm</span></div></div>'+
    '<p>'+item.brand+' '+item.codes.join(' / ')+' · '+fmt(g.width)+' × '+fmt(g.height)+' mm</p>'+
    (g.error?'<p class="presetError">'+g.error+'</p>':'<p><strong>'+result+'</strong> Reinicia as posições e desativa as linhas de corte. Mantém artes e calibração.</p>'+
    '<p>Teste em papel comum a 100%.</p>');
   apply.disabled=!!g.error;
  }
  function filter(){
   const items=search(input.value);
   const preferred=catalog[list.value]||current();
   list.replaceChildren();
   for(const item of items){
    const g=item.grid;
    const name=item.brand+' '+item.codes[0]+' · '+g.size+' · '+g.cols*g.rows+' por folha';
    list.add(new Option(name,catalog.indexOf(item),false,item===preferred));
   }
   list.disabled=!items.length;
   show();
  }
  input.oninput=filter;
  list.onchange=show;
  apply.onclick=()=>{
   const item=catalog[list.value];
   if(!item)return;
   const patch=patchFor(item);
   if(layout({...s,...patch}).error)return show();
   $('dialog').close();
   mode='sheet';page=0;zoom=1;offset={x:0,y:0};
   update(patch);
   notify('Gabarito aplicado. Confira a prévia antes de imprimir.');
  };
  filter();
 }
 function sync(){
  const item=current();
  txt('presetLabel',item?item.brand+' '+item.codes.join(' / '):'Escolher por marca ou código');
 }
 function init(){
  $('presets').innerHTML='<h2>Gabaritos de folha</h2><button id="presetOpen" class="compareSummary" aria-haspopup="dialog">'+
   icon('table')+'<span id="presetLabel"></span>'+icon('next')+'</button>'+
   '<p>O gabarito define as medidas e posições das etiquetas. Use o código da embalagem se o papel já vier cortado.</p>'+
   '<button class="link" id="myGrids" aria-haspopup="dialog">Meus gabaritos</button>';
  $('presetOpen').onclick=open;
  $('myGrids').onclick=()=>manage();
 }
 return {init,sync,search,patchFor,customGrid,savedGrids,gridFile,readFile,planImport,importFile};
})();
