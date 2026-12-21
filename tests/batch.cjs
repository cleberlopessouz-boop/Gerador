'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const env=vm.createContext({window:{},Blob});
for(const file of ['samples','qr','layers','engine','batch','pdf','library']){
 vm.runInContext(fs.readFileSync('dist/'+file+'.js','utf8'),env,{filename:file+'.js'});
}
const {Batch,LibraryArchive}=vm.runInContext('({Batch,LibraryArchive})',env);
const {layout,example,readSaved,blankProject}=env;
const copy=x=>JSON.parse(JSON.stringify(x));
const roundTrip=project=>readSaved({matriz:3,project:copy(project)});
const data=Batch.parseCSV('\uFEFFNome;Turma;Quantidade\r\n"Ana; Lima";"3º ""B""";2\r\nJoão;4º A;1\r\nCecília;4º C;3\r\n');
const list=Batch.mapData(data,[0,1],2);
function project(batch=list){
 const base=blankProject();
 return {...base,arts:[Batch.makeArt(batch,null,layout(base))],batch};
}
test('A primeira folha pula somente as posições anteriores à escolhida em todas as ordens',()=>{
 const ref=layout(example());
 for(const order of ['group','mix','repeat'])for(const skip of [0,1,7,24,49]){
  const p={...example(),order,skip};
  const grid=layout(p),cells=grid.cells(0),more=grid.cells(1);
  assert.equal(grid.pages,skip?2:1);
  assert.equal(cells.length,50-skip);
  assert.equal(more.length,skip);
  assert.equal(cells[0].x,ref.cells(0)[skip].x);
  assert.equal(cells[0].y,ref.cells(0)[skip].y);
  if(skip)assert.equal(more[0].x,ref.x);
  for(const id of [0,1])assert.equal([...cells,...more].filter(c=>c.id===id).length,25);
  if(order==='repeat')assert.ok(Math.abs(cells.filter(c=>!c.id).length-cells.length/2)<=.5);
  assert.equal(roundTrip(p).skip,skip);
 }
});
test('Posições fora da grade não imprimem e projetos anteriores começam na primeira etiqueta',()=>{
 const old=example();delete old.skip;
 assert.equal(roundTrip(old).skip,0);
 assert.match(layout({...old,skip:50}).error,/posição inicial/);
 assert.match(layout({...old,skip:49,arts:[{qty:12500}]}).error,/250/);
 for(const skip of [-1,1.7,10000,'3'])assert.throws(()=>roundTrip({...old,skip}));
});
test('Listas CSV e TSV preservam zeros, vírgulas, aspas, células vazias e acentos',()=>{
 assert.deepEqual(copy(list.rows[0]),{values:['Ana; Lima','3º "B"'],qty:2});
 assert.equal(Batch.total(list),6);
 assert.deepEqual(copy(Batch.parseCSV('A\tB\r\n001\tum\r\n002\t').rows),[['001','um'],['002','']]);
 assert.deepEqual(copy(Batch.parseCSV('sep=,\nA,B\n"texto,\nextra","5,99"').rows),[['texto, extra','5,99']]);
 const saved=Batch.serialize(list);
 assert.deepEqual(copy(Batch.mapData(Batch.parseCSV(saved),[0,1],2)),copy(list));
});
test('O CSV baixado tem BOM, ponto e vírgula, acentos, CRLF, quantidades e uma linha por registro',async()=>{
 const original=copy(list),{file,title,numericIds,protectedCount}=Batch.exportCSV(list);
 assert.equal(title,'Cópias');assert.equal(numericIds,false);assert.equal(protectedCount,0);
 assert.equal(file.type,'text/csv;charset=utf-8');
 const text=Buffer.from(await file.arrayBuffer()).toString('utf8');
 assert.equal(text,'\uFEFF"Nome";"Turma";"Cópias"\r\n"Ana; Lima";"3º ""B""";"2"\r\n"João";"4º A";"1"\r\n"Cecília";"4º C";"3"\r\n');
 assert.deepEqual(copy(Batch.mapData(Batch.parseCSV(text),[0,1],2)),original);
 assert.deepEqual(copy(list),original);
});
test('O CSV protege fórmulas nos títulos e nos valores sem inserir tabulações no projeto',async()=>{
 const values=['=1+2','+55','-12,05','@Ana','＝1','＋2','－3','＠Nome','\u200B=2','='+'a'.repeat(179)];
 const batch={fields:['=A','Mensagem'],rows:values.map((v,i)=>({values:[v,i?'':'texto";"+1; 🍓'],qty:1}))};
 const original=copy(batch);
 const {file,protectedCount}=Batch.exportCSV(batch),text=await file.text();
 assert.equal(protectedCount,values.length+1);
 assert.ok(text.startsWith('"\t=A";'));assert.ok(text.includes('"texto"";""+1; 🍓"'));
 for(const v of values)assert.ok(text.includes('"\t'+v+'";'));
 assert.deepEqual(copy(Batch.mapData(Batch.parseCSV(text),[0,1],2)),original);
 assert.deepEqual(batch,original);assert.ok(!Batch.serialize(batch).includes('\t'));
 const spaced=Batch.exportCSV({fields:['A'],rows:[{values:['  =3'],qty:1},{values:['\r\nX'],qty:1}]});
 assert.equal(spaced.protectedCount,2);assert.ok((await spaced.file.text()).includes('"\t  =3";'));
});
test('O CSV mantém zeros e números longos em texto literal e recusa dados que perderiam informação',async()=>{
 for(const value of ['0000123','1234567890123456']){
  const {file,numericIds,protectedCount}=Batch.exportCSV({fields:['Nº'],rows:[{values:[value],qty:10000}]});
  assert.equal(numericIds,true);assert.equal(protectedCount,0);
  assert.equal(await file.text(),'"Nº";"Cópias"\r\n"'+value+'";"10000"\r\n');
 }
 assert.throws(()=>Batch.exportCSV({...list,fields:['Item',' Item ']}),/diferente/);
 for(const v of ['X\0','Y\uD800'])assert.throws(()=>Batch.exportCSV({fields:['A'],rows:[{values:[v],qty:1}]}),/inválido/);
 assert.throws(()=>Batch.exportCSV({...list,rows:[]}),/registros/);
});
test('Rejeita linhas inválidas, quantidades não inteiras e listas acima dos limites',()=>{
 for(const csv of ['A,A\n1,2','A;B\n2','A;B\n1;"dois','A','A\n'+'1\n'.repeat(1001)])assert.throws(()=>Batch.parseCSV(csv));
 for(const v of ['-1','3,2','1e2','0','10001','']){
  assert.throws(()=>Batch.mapData(Batch.parseCSV('A;Qtd\nAna;'+v),[0],1));
 }
 assert.throws(()=>Batch.mapData(data,[0,0],2));
 assert.throws(()=>Batch.mapData(data,[0,2],2));
 assert.throws(()=>roundTrip({...example(),batch:list}));
 assert.throws(()=>roundTrip({...project(),arts:[{...project().arts[0],qty:1}]}));
});
test('1.000 linhas usam uma arte, preservam os índices acima de 255 e reabrem na ordem original',()=>{
 const csv='Pessoa\n'+Array.from({length:1000},(_,i)=>'Pessoa '+i).join('\n');
 const p=roundTrip(project(Batch.mapData(Batch.parseCSV(csv),[0],-1)));
 const grid=layout(p);
 assert.equal(grid.pages,20);assert.equal(p.arts.length,1);
 assert.equal(grid.cells(19)[49].id,999);
 assert.equal(Batch.forRow(p.arts[0],p.batch,999,grid).layers[0].text,'Pessoa 999');
});
test('O primeiro campo ocupa o título do modelo e editar a lista mantém textos personalizados',()=>{
 const p=project(),art=p.arts[0],grid=layout(p);
 art.layers.reverse();
 const next=Batch.makeArt(list,art,grid);
 assert.equal(next.layers.at(-1).text,'{Nome}');
 next.layers.at(-1).text='Aluno · {Nome}';
 const modified={...list,fields:['Aluno','Classe']};
 const updated=Batch.makeArt(modified,next,grid,list);
 const preview=Batch.forRow(updated,modified,1,grid);
 assert.equal(preview.layers.at(-1).text,'Aluno · João');
 assert.equal(updated.layers.at(-1).text,'Aluno · {Aluno}');
});
// Exercite o botão da janela de importação com o próprio exemplo incluído no aplicativo.
function importDialog(p,{editing=false,raw}={}){
 const ids={},projects=[],previews=[],focus=[];
 let markup;
 const node=()=>({isConnected:true,value:'',children:[],firstChild:{},setAttribute(k,v){this[k]=v},add(){},close(){},focus(){this.focused=true;focus.push(this)},
  scrollTop:0,getBoundingClientRect(){return {top:this.top??100}},
  replaceChildren(){this.children=[]},append(...nodes){for(const child of nodes){child.parentElement=this;this.children.push(child)}}});
 const $=id=>ids[id]??=node();
 const ui=vm.createContext({s:p,L:layout(p),selected:()=>p.arts[p.active],$,document:{createElement:node},Option:class{},
  clearTimeout,setTimeout:fn=>fn(),modal(title,html){markup=html},notify(){},images:new Map(p.arts.map(a=>[a.src,{}])),getArt:()=>({}),
  page:0,changeTab(){},update:patch=>projects.push({...p,...patch}),
  Library:{start:async next=>{projects.push(next);return true}},txt:(id,text)=>{$(id).textContent=text}});
 for(const name of ['samples','qr','layers','codes','engine','batch'])
  vm.runInContext(fs.readFileSync('dist/'+name+'.js','utf8'),ui);
 ui.paintLabel=(_canvas,_g,state)=>previews.push(state);
 vm.runInContext('Batch.open('+editing+')',ui);
 if(raw){$('rawCSV').value=raw;$('rawCSV').oninput()}
 else if(!editing)$('demoCSV').onclick();
 function review(){
  $('batchReview').open=true;$('batchReview').ontoggle();
  const row=n=>$('reviewRows').children[n];
  const cell=(r,c)=>row(r).children[c+1].children[0];
  const set=(r,c,text)=>{const el=cell(r,c);el.value=text;el.oninput();el.onchange()};
  const filter=(id,text)=>{const el=$(id);el.value=text;(el.oninput||el.onchange)()};
  const check=(r,value)=>{const el=row(r).children[0].children[0].children[0];el.checked=value;el.onchange()};
  return {cell,set,filter,check};
 }
 return {ids,projects,previews,review,focus,markup};
}
test('Atalhos da planilha permitem ir direto à tabela e atravessar as etapas sem confirmar',async()=>{
 const {ids,projects,focus,markup}=importDialog(blankProject());
 assert.match(markup,/id="batchJumps" role="navigation" aria-label="Atalhos da planilha"/);
 assert.equal((markup.match(/type="button" id="batchJump/g)||[]).length,5);
 for(const [step,id] of [['Table','reviewScroll'],['Columns','batchColumns'],['Preview','sampleBatch'],
  ['Review','batchReviewTitle'],['Entry','batchEntry']]){
  const button=ids['batchJump'+step];
  assert.ok(!button.disabled);
  button.onclick();
  assert.equal(focus.at(-1),ids[id]);
  assert.equal(ids.batchContent.scrollTop,0);
  assert.equal(projects.length,0);
  if(step==='Table'){
   assert.equal(ids.batchReview.open,true);
   assert.equal(ids.reviewRows.children.length,3);
  }
 }
 await ids.makeBatch.onclick();
 assert.equal(projects.length,1);
});
test('Alternar as seções mantém os dados editados, a ordem, a página, os filtros e a marcação',async()=>{
 const raw='Pessoa;Qtd\n'+Array.from({length:12},(_,i)=>'Aluno '+(i+1)+';1').join('\n');
 const {ids,projects,review,previews}=importDialog(blankProject(),{raw});
 const {set,filter,check}=review();
 filter('batchSort','0');filter('batchDirection','desc');filter('batchSearch','aluno');
 filter('dupeColumn','1');
 ids.reviewNext.onclick();
 check(1,false);set(0,1,'3');
 const table=ids.reviewRows.children[0],draft=ids.rawCSV.value,latest=previews.at(-1);
 ids.reviewScroll.scrollTop=27;ids.reviewScroll.scrollLeft=56;
 for(const step of ['Columns','Preview','Entry','Review'])ids['batchJump'+step].onclick();
 assert.equal(ids.reviewRows.children[0],table);assert.equal(ids.reviewScroll.scrollTop,27);
 ids.batchContent.scrollTop=15;ids.batchContent.top=68;ids.reviewScroll.top=400;
 ids.batchJumpTable.onclick();
 assert.equal(ids.batchContent.scrollTop,339);
 assert.equal(ids.reviewScroll.scrollTop,0);assert.equal(ids.reviewScroll.scrollLeft,0);
 assert.equal(ids.reviewRows.children[0],table);
 assert.equal(ids.reviewRange.textContent,'9–12 de 12');
 assert.equal(ids.reviewCount.textContent,'11 de 12');
 assert.equal(ids.batchSearch.value,'aluno');assert.equal(ids.batchDirection.value,'desc');
 assert.equal(ids.dupeColumn.value,'1');assert.equal(ids.rawCSV.value,draft);
 assert.equal(previews.at(-1),latest);assert.equal(projects.length,0);
 await ids.makeBatch.onclick();
 assert.equal(projects[0].batch.rows.length,11);
 assert.deepEqual(copy(projects[0].batch.rows.slice(8,10)),[{values:['Aluno 4'],qty:3},{values:['Aluno 2'],qty:1}]);
});
test('Prévia leva ao erro, Tabela anuncia busca vazia e limpar a entrada bloqueia atalhos antigos',()=>{
 const {ids,projects,review,focus}=importDialog(blankProject(),{raw:'Nome;Quantidade\nAna;0\nJoão;2'});
 const {filter,set}=review();
 ids.batchJumpPreview.onclick();
 assert.equal(focus.at(-1),ids.batchError);assert.equal(ids.makeBatch.disabled,true);
 filter('batchSearch','inexistente');ids.batchJumpTable.onclick();
 assert.equal(focus.at(-1),ids.reviewRange);assert.equal(ids.reviewRange.textContent,'Nenhum resultado');
 filter('batchSearch','');set(0,1,'4');ids.batchJumpPreview.onclick();
 assert.equal(focus.at(-1),ids.sampleBatch);assert.equal(ids.makeBatch.disabled,false);
 ids.rawCSV.value='';ids.rawCSV.oninput();
 ids.batchJumpEntry.onclick();
 for(const step of ['Review','Table','Columns','Preview']){
  const jump=ids['batchJump'+step];assert.equal(jump.disabled,true);jump.onclick();
 }
 assert.equal(focus.at(-1),ids.batchEntry);assert.equal(ids.makeBatch.disabled,true);assert.equal(projects.length,0);
});
test('Teclas de direção percorrem os atalhos sem ativar comandos nem substituir a lista existente',()=>{
 const p=project(),before=copy(p);
 const {ids,projects,focus}=importDialog(p,{editing:true});
 function move(step,key){
  let handled=false;
  ids.batchJumps.onkeydown({target:ids['batchJump'+step],key,preventDefault(){handled=true}});
  assert.equal(handled,true);
  return focus.at(-1);
 }
 assert.equal(move('Entry','ArrowRight'),ids.batchJumpReview);
 assert.equal(move('Review','End'),ids.batchJumpPreview);
 assert.equal(move('Preview','Home'),ids.batchJumpEntry);
 assert.equal(move('Entry','ArrowLeft'),ids.batchJumpPreview);
 assert.ok(!ids.batchReview.open);
 ids.batchJumpPreview.onclick();
 assert.equal(focus.at(-1),ids.sampleBatch);
 assert.equal(projects.length,0);assert.deepEqual(copy(p),before);
});
test('A reimportação distingue a coluna de cópias de campos com nomes de quantidade, mesmo sem acentos',async()=>{
 for(const [fields,title] of [[['Quantidade','Copias','Cópias 2'],'Cópias 3'],[['Quantidade','Qtd','Qty'],'Cópias']]){
  const batch={fields,rows:[{values:['Código A','Nome','Extra'],qty:7}]};
  const csv=Batch.exportCSV(batch);assert.equal(csv.title,title);
  const {ids,projects}=importDialog(blankProject(),{raw:await csv.file.text()});
  assert.equal(ids.fieldMap.children[3].children[0].value,'3');
  await ids.makeBatch.onclick();
  assert.deepEqual(copy(projects[0].batch),batch);
 }
});
test('Exportar CSV usa apenas a lista aplicada com dados editados, ordem e seleção atuais',async()=>{
 const {ids,projects,review}=importDialog(example());
 const {filter,set,check}=review();
 set(0,0,'001');set(0,1,'=2+1');set(0,2,'5');check(1,false);
 filter('batchSort','2');
 await ids.makeBatch.onclick();
 const p=projects[0],before=copy(p),nodes={},downloads=[];
 const $=id=>nodes[id]??={close(){this.closed=true}};
 const ctx=vm.createContext({s:p,$,busy:false,importing:false,Blob,
  modal(){},txt:(id,text)=>{$(id).textContent=text},fileName:()=>'Minha-lista',
  download:(file,name)=>downloads.push({file,name})});
 vm.runInContext(fs.readFileSync('dist/batch.js','utf8')+'\nBatch.init()',ctx);
 $('rawCSV').value='Rascunho\nNão exportar';
 $('batchExport').onclick();
 assert.equal($('csvSummary').textContent,'2 registros · 8 etiquetas');
 assert.equal($('csvFields').textContent,'Nome · Turma · Cópias');
 assert.equal($('csvNumbers').hidden,false);assert.match($('csvProtected').textContent,/1 célula/);
 assert.equal(downloads.length,0);$('csvDownload').onclick();
 assert.equal(downloads.length,1);assert.equal(downloads[0].name,'Minha-lista-lista.csv');
 assert.equal(await downloads[0].file.text(),'"Nome";"Turma";"Cópias"\r\n"Lia Silva";"2º C";"3"\r\n"001";"\t=2+1";"5"\r\n');
 assert.equal($('dialog').closed,true);assert.deepEqual(copy(p),before);
 $('batchExport').onclick();ctx.s=project();$('csvDownload').onclick();
 assert.equal(downloads.length,1);assert.equal($('csvError').hidden,false);
});
test('Ordem crescente e decrescente por quantidade aparece na prévia e na impressão sem mexer no CSV',async()=>{
 const {ids,projects,previews,review}=importDialog(example());
 const {filter,cell}=review(),raw=ids.rawCSV.value;
 assert.equal(ids.batchDirection.disabled,true);
 filter('batchSort','2');
 assert.equal(ids.batchDirection.disabled,false);
 assert.equal(cell(0,0).value,'João Costa');
 assert.equal(cell(0,0)['aria-label'],'Nome do registro 2');
 assert.equal(ids.reviewHead.children[3]['aria-sort'],'ascending');
 filter('batchDirection','desc');
 assert.equal(cell(0,0).value,'Lia Silva');
 assert.equal(ids.reviewHead.children[3]['aria-sort'],'descending');
 assert.equal(ids.rawCSV.value,raw);
 assert.equal(ids.reviewOrder.hidden,false);
 assert.match(ids.reviewOrder.textContent,/impressão.*decrescente.*Quantidade/);
 assert.equal(previews.at(-1).layers[0].text,'Lia Silva');
 await ids.makeBatch.onclick();
 const p=roundTrip(projects[0]),g=layout(p);
 assert.deepEqual(copy(p.batch.rows.map(r=>[r.values[0],r.qty])),[['Lia Silva',3],['Ana Lima',2],['João Costa',1]]);
 assert.deepEqual(Array.from(g.cells(0),c=>Batch.forRow(p.arts[0],p.batch,c.id,g).layers[0].text),
  ['Lia Silva','Lia Silva','Lia Silva','Ana Lima','Ana Lima','João Costa']);
});
test('Ordenar considera números brasileiros, zeros e empates sem converter o conteúdo nem levar os vazios para o início',async()=>{
 const raw='Item;Preço\nA;1.234,50\nB;-0,25\nC;R$ 12,10\nD;00012,1\nE;\nF;0\nG;-3.000,01\nH;2,75';
 const {ids,projects,review}=importDialog(blankProject(),{raw});
 const {filter,cell}=review();
 const order=()=>ids.reviewRows.children.map((_,i)=>cell(i,0).value).join('');
 filter('batchSort','1');
 assert.equal(order(),'GBFHCDAE');
 filter('batchDirection','desc');
 assert.equal(order(),'ACDHFBGE');
 filter('batchSort','');
 assert.equal(order(),'ABCDEFGH');
 assert.equal(ids.batchDirection.disabled,true);assert.equal(ids.reviewOrder.hidden,true);
 filter('batchSort','1');
 assert.equal(order(),'GBFHCDAE');
 await ids.makeBatch.onclick();
 assert.equal(ids.rawCSV.value,raw);
 assert.deepEqual(copy(projects[0].batch.rows.map(r=>r.values[1])),['-3.000,01','-0,25','0','2,75','R$ 12,10','00012,1','1.234,50','']);
});
test('Ordenação natural preserva a sequência original dos empates e usa datas brasileiras em colunas de datas',()=>{
 const raw='Nome;Data\nLote 10;02/01/2025\nÁrea;29/02/2024\nLote 2;31/12/2023\narea;\nÁrea;01/03/2024';
 const {ids,review}=importDialog(blankProject(),{raw});
 const {filter,cell}=review();
 const order=()=>ids.reviewRows.children.map((_,i)=>cell(i,0)['aria-label'].split(' ').at(-1)).join('');
 filter('batchSort','0');assert.equal(order(),'24531');
 filter('batchDirection','desc');assert.equal(order(),'13245');
 filter('batchSort','1');assert.equal(order(),'15234');
 filter('batchDirection','asc');assert.equal(order(),'32514');
 assert.equal(ids.rawCSV.value,raw);
});
test('Ordenação distingue inteiros longos, negativos e decimais de planilhas sem perder precisão',()=>{
 const raw='Código\n9007199254740993\n-14.57\n9007199254740992\n-14.57\n-14.58\n0002\n1.25';
 const {review}=importDialog(blankProject(),{raw});
 const {filter,cell}=review();
 filter('batchSort','0');
 assert.deepEqual(Array.from({length:7},(_,i)=>cell(i,0).value),
  ['-14.58','-14.57','-14.57','1.25','0002','9007199254740992','9007199254740993']);
});
test('Ordenar, pesquisar, desmarcar e editar usa o índice original mesmo com duplicados',async()=>{
 const raw='Nome;Turma;Qtd\nZeca;B;3\nAna;A;1\nAna;A;2\nLia;C;1';
 const {ids,projects,previews,review}=importDialog(blankProject(),{raw});
 const {filter,set,cell,check}=review();
 filter('batchSort','0');filter('batchSearch','ana');
 assert.equal(ids.reviewRows.children.length,2);
 ids.batchOnly.onclick();
 assert.equal(ids.reviewCount.textContent,'2 de 4');
 filter('batchFilter','yes');
 assert.equal(cell(1,0)['aria-label'],'Nome do registro 3');
 set(1,0,'Abel');
 assert.equal(ids.reviewReorder.hidden,false);
 assert.equal(cell(1,0).value,'Abel'); // O campo não deve saltar durante a digitação.
 assert.equal(previews.at(-1).layers[0].text,'Abel');
 assert.deepEqual(copy(Batch.parseCSV(ids.rawCSV.value).rows).map(r=>r[0]),['Zeca','Ana','Abel','Lia']);
 ids.reviewReorder.onclick();
 assert.equal(ids.reviewReorder.hidden,true);assert.equal(cell(0,0).value,'Abel');
 check(1,false);assert.equal(ids.reviewRows.children.length,1);
 set(0,2,'4');
 filter('batchFilter','no');filter('batchSearch','lia');
 check(0,true);
 filter('batchSearch','');filter('batchFilter','yes');
 assert.equal(ids.reviewCount.textContent,'2 de 4');
 await ids.makeBatch.onclick();
 assert.deepEqual(copy(projects[0].batch.rows),[{values:['Abel','A'],qty:4},{values:['Lia','C'],qty:1}]);
});
test('Reordenar no modo de edição conserva o projeto até a confirmação e mantém os erros ligados à origem',async()=>{
 const p=project(),before=copy(p);
 const {ids,projects,review}=importDialog(p,{editing:true});
 const {filter,cell,set}=review();
 filter('batchSort','2');assert.equal(cell(0,0).value,'João');
 set(0,2,'x');
 assert.match(ids.batchError.textContent,/registro 2/);
 set(0,2,'4');
 assert.equal(ids.makeBatch.disabled,false);
 assert.deepEqual(copy(p),before);
 await ids.makeBatch.onclick();
 const next=roundTrip(projects[0]);
 assert.deepEqual(copy(next.batch.rows.map(row=>[row.values[0],row.qty])),[['Ana; Lima',2],['Cecília',3],['João',4]]);
 assert.equal(layout(next).total,9);
});
test('Uma nova planilha reinicia a ordenação e a marcação, mesmo com cabeçalhos iguais',()=>{
 const {ids,review}=importDialog(blankProject()),{filter,check}=review();
 filter('batchSort','0');filter('batchDirection','desc');
 check(0,false);ids.demoCSV.onclick();
 assert.equal(ids.batchSort.value,'');
 assert.equal(ids.batchDirection.disabled,true);
 assert.equal(ids.reviewCount.textContent,'3 de 3');
 assert.equal(ids.reviewOrder.hidden,true);assert.equal(ids.reviewReset.hidden,false);
});
test('A marcação em outra página sobrevive a mudanças de ordenação e aos filtros',async()=>{
 const raw='Número;Quantidade\n'+Array.from({length:1000},(_,i)=>String(i+1).padStart(4,'0')+';'+(i%3+1)).join('\n');
 const {ids,projects,review}=importDialog(blankProject(),{raw});
 const {filter,cell,check}=review();
 ids.batchNone.onclick();
 filter('batchSort','0');filter('batchDirection','desc');
 check(0,true);ids.reviewNext.onclick();
 assert.equal(cell(0,0).value,'0992');
 check(0,true);
 filter('batchFilter','yes');
 assert.equal(cell(1,0).value,'0992');
 filter('batchDirection','asc');
 assert.equal(cell(0,0).value,'0992');
 assert.equal(ids.reviewRange.textContent,'1–2 de 2');
 assert.equal(ids.rawCSV.value,raw);
 await ids.makeBatch.onclick();
 assert.deepEqual(copy(projects[0].batch.rows),[{values:['0992'],qty:2},{values:['1000'],qty:1}]);
});
test('Linha inteira compara todas as colunas, inclusive quantidade, acentos, caixa e zeros de códigos',async()=>{
 const raw='Nome;Código;Qtd\nAna;001;2\nAna;001;2\nAna;001;3\nAna;1;2\nANA;001;2\nAná;001;2\nAna\u0301;001;2';
 const {ids,projects,previews,review}=importDialog(blankProject(),{raw});
 const {filter,cell}=review();
 assert.equal(ids.dupeColumn.value,'');assert.equal(ids.dupeCount.textContent,'2 grupos');
 assert.equal(ids.reviewCount.textContent,'7 de 7');assert.equal(ids.dupeUndo.hidden,true);
 assert.match(ids.dupeStatus.textContent,/desmarcar 2 registros/);
 filter('batchFilter','duplicates');
 assert.equal(ids.reviewRows.children.length,4);
 assert.equal(cell(2,0).value,'Aná');
 assert.equal(ids.reviewRows.children[0].children[0].children[1].textContent,'Grupo 1');
 assert.match(ids.reviewRows.children[3].children[0].children[0].children[0]['aria-label'],/registro 7, grupo 2/);
 assert.equal(previews.at(-1).batch.rows.length,7);
 ids.dupeKeep.onclick();
 assert.equal(ids.reviewCount.textContent,'5 de 7');
 assert.equal(ids.dupeUndo.focused,true);assert.equal(ids.dupeKeep.disabled,true);
 assert.equal(ids.batchFilter.value,'duplicates');assert.equal(ids.reviewRows.children.length,4);
 assert.equal(ids.rawCSV.value,raw);
 assert.equal(projects.length,0);
 await ids.makeBatch.onclick();
 const p=roundTrip(projects[0]);
 assert.deepEqual(copy(p.batch.rows.map(row=>[...row.values,row.qty])),
  [['Ana','001',2],['Ana','001',3],['Ana','1',2],['ANA','001',2],['Aná','001',2]]);
 assert.equal(layout(p).total,11);
});
test('Uma coluna mantém o primeiro marcado na ordem atual, sem tocar fora da busca nem combinar células vazias',async()=>{
 const raw='Nome;Turma;Quantidade\nAna;Leste;9\nAna;Norte;4\nAna;Norte;2\nAna;Norte;7\nBia;Norte;3\nBia;Norte;6\n;Norte;5\n;Norte;1';
 const {ids,projects,previews,review}=importDialog(blankProject(),{raw});
 const {filter,check}=review();
 assert.equal(ids.dupeCount.textContent,'0 grupos');assert.equal(ids.dupeKeep.disabled,true);
 check(3,false);filter('dupeColumn','0');filter('batchSearch','norte');
 filter('batchSort','2');filter('batchDirection','desc');
 assert.equal(ids.dupeCount.textContent,'2 grupos');
 assert.match(ids.dupeRule.textContent,/ignora células vazias/);
 assert.equal(ids.reviewCount.textContent,'7 de 8');
 const quantities=()=>copy(previews.at(-1).batch.rows.map(row=>row.qty));
 assert.deepEqual(quantities(),[9,6,5,4,3,2,1]);
 ids.dupeKeep.onclick();
 assert.deepEqual(quantities(),[9,6,5,4,1]);
 assert.equal(ids.batchSearch.value,'norte');assert.equal(ids.batchDirection.value,'desc');
 assert.equal(ids.dupeUndo.hidden,false);assert.equal(ids.reviewRows.children.length,7);
 ids.dupeUndo.onclick();
 assert.deepEqual(quantities(),[9,6,5,4,3,2,1]);
 assert.equal(ids.dupeUndo.hidden,true);assert.equal(ids.dupeKeep.focused,true);
 ids.dupeKeep.onclick();
 assert.equal(ids.rawCSV.value,raw);
 await ids.makeBatch.onclick();
 const p=roundTrip(projects[0]);
 assert.deepEqual(copy(p.batch.rows.map(row=>[...row.values,row.qty])),
  [['Ana','Leste',9],['Bia','Norte',6],['','Norte',5],['Ana','Norte',4],['','Norte',1]]);
 assert.equal(layout(p).total,25);
});
test('Corrigir um repetido recalcula o grupo sem saltar de célula e a troca da fonte descarta o desfazer anterior',()=>{
 const raw='Nome;Turma;Qtd\nAna;A;1\nAna;A;1\nBia;B;2\nBia;B;2';
 const {ids,review}=importDialog(blankProject(),{raw});
 const {filter,cell,set}=review();
 filter('batchFilter','duplicates');
 const editing=cell(0,0);
 set(0,0,'Lia');
 assert.equal(editing,cell(0,0));assert.equal(ids.dupeCount.textContent,'1 grupo');
 assert.equal(ids.reviewRows.children[0].children[0].children[1].hidden,true);
 assert.equal(ids.dupeKeep.disabled,true);assert.equal(ids.reviewReorder.hidden,false);
 ids.dupeKeep.onclick();assert.equal(ids.reviewCount.textContent,'4 de 4');
 ids.reviewReorder.onclick();
 assert.equal(ids.reviewRows.children.length,2);assert.equal(cell(0,0).value,'Bia');
 ids.dupeKeep.onclick();assert.equal(ids.reviewCount.textContent,'3 de 4');
 assert.equal(ids.dupeUndo.hidden,false);
 ids.demoCSV.onclick();
 assert.equal(ids.dupeUndo.hidden,true);assert.equal(ids.dupeCount.textContent,'0 grupos');
 ids.dupeUndo.onclick();assert.equal(ids.reviewCount.textContent,'3 de 3');
});
test('As correspondências cruzam as páginas e distinguem campos com separadores internos',async()=>{
 const raw='Pessoa;Turma;Qtd\n'+Array.from({length:1000},(_,i)=>i%2?'"Ana;B";C;1':'Ana;"B;C";1').join('\n');
 const {ids,review,projects}=importDialog(blankProject(),{raw});
 const {filter,check}=review();
 filter('batchFilter','yes');
 assert.equal(ids.dupeCount.textContent,'2 grupos');
 check(0,false);check(0,false);
 ids.reviewNext.onclick();
 assert.match(ids.dupeStatus.textContent,/996 registros/);
 ids.dupeKeep.onclick();
 assert.equal(ids.reviewRange.textContent,'1–2 de 2');
 assert.equal(ids.rawCSV.value,raw);
 assert.equal(ids.reviewRows.children[0].children[0].children[0].children[1].textContent,3);
 await ids.makeBatch.onclick();
 assert.deepEqual(copy(projects[0].batch.rows.map(row=>row.values)),[['Ana','B;C'],['Ana;B','C']]);
});
test('Editar uma lista com repetições só substitui o projeto após confirmação',async()=>{
 const p=project(),before=copy(p);
 const {ids,projects,review}=importDialog(p,{editing:true});
 const {filter,set}=review();
 set(1,0,'Ana; Lima');
 filter('dupeColumn','0');ids.dupeKeep.onclick();
 assert.match(ids.reviewNotice.textContent,/desmarcados sairão/);
 assert.deepEqual(copy(p),before);
 assert.equal(projects.length,0);
 await ids.makeBatch.onclick();
 assert.equal(projects[0].batch.rows.length,2);
 assert.deepEqual(copy(projects[0].batch.rows),[before.batch.rows[0],before.batch.rows[2]]);
});
test('Buscar só muda a visualização. Marcar resultados mantém a ordem, cópias e campos originais',async()=>{
 const {ids,projects,previews,review}=importDialog(example());
 const {cell,filter,check}=review();
 assert.equal(ids.reviewCount.textContent,'3 de 3');
 filter('batchSearch','JOAO costa');
 assert.equal(ids.reviewRows.children.length,1);
 assert.equal(cell(0,0).value,'João Costa');
 assert.equal(previews.at(-1).batch.rows.length,3);
 ids.batchOnly.onclick();
 assert.equal(ids.reviewCount.textContent,'1 de 3');
 assert.deepEqual(copy(previews.at(-1).batch.rows),[{values:['João Costa','4º B'],qty:1}]);
 filter('batchSearch','');filter('batchFilter','no');
 assert.equal(ids.reviewRows.children.length,2);
 check(0,true);assert.equal(ids.reviewRows.children.length,1);
 filter('batchFilter','yes');
 assert.equal(cell(0,0).value,'Ana Lima');assert.equal(cell(1,0).value,'João Costa');
 await ids.makeBatch.onclick();
 assert.deepEqual(copy(projects[0].batch.fields),['Nome','Turma']);
 assert.equal(layout(projects[0]).total,3);
});
test('Prévia corrige quantidades, valores com aspas e cabeçalhos sem injetar marcação',async()=>{
 const {ids,projects,review}=importDialog(blankProject(),{raw:'<b>Nome</b>;Qtd;Código\nAna;1;0001\nBia;x;0002'});
 const {cell,set,check}=review();
 assert.equal(ids.reviewHead.children[1].textContent,'<b>Nome</b>');
 assert.equal(ids.makeBatch.disabled,true);
 check(0,false);
 assert.match(ids.batchError.textContent,/registro 2/);
 set(1,1,'4');
 set(1,0,'Bia "Café"; <b>ABC</b>');
 assert.equal(ids.batchError.hidden,true);
 assert.equal(cell(1,2).value,'0002');
 const reread=Batch.parseCSV(ids.rawCSV.value);
 assert.deepEqual(copy(reread.rows[1]),['Bia "Café"; <b>ABC</b>','4','0002']);
 assert.equal(reread.rows.length,2);
 await ids.makeBatch.onclick();
 assert.deepEqual(copy(projects[0].batch.rows),[{values:['Bia "Café"; <b>ABC</b>','0002'],qty:4}]);
});
test('Corrigir o nome pesquisado não perde o registro durante a seleção dos resultados visíveis',async()=>{
 const {ids,projects,review}=importDialog(blankProject());
 const {set,filter}=review();
 filter('batchSearch','joao');
 set(0,0,'José Costa');
 ids.batchOnly.onclick();
 await ids.makeBatch.onclick();
 assert.deepEqual(copy(projects[0].batch.rows),[{values:['José Costa','4º B'],qty:1}]);
});
test('A marcação pode excluir barras inválidas ou corrigi-las e preserva o EAN em cada registro',async()=>{
 const {ids,projects,review}=importDialog(blankProject(),{raw:'EAN;Quantidade\n400638133393;3\nsem código;2\n0036000291452;1'});
 const {set,filter,check}=review();
 filter('batchOutput','ean13');
 check(0,false);
 assert.match(ids.batchError.textContent,/Registro 2 · EAN/);
 check(1,false);assert.equal(ids.makeBatch.disabled,false);
 set(1,0,'7891234567895');
 ids.batchNone.onclick();assert.equal(ids.makeBatch.disabled,true);
 assert.match(ids.batchError.textContent,/Marque/);
 ids.batchAll.onclick();check(0,false);
 await ids.makeBatch.onclick();
 const p=projects[0],l=p.arts[0].layers[0];
 assert.equal(l.field,'EAN');assert.equal(l.kind,'ean13');assert.equal(l.text,'');
 assert.deepEqual(copy(p.batch.rows),[{values:['7891234567895'],qty:2},{values:['0036000291452'],qty:1}]);
});
test('As páginas preservam duplicados e a seleção de um registro entre mil. Outras listas reiniciam a seleção',()=>{
 const raw='Série;Qtd\n'+Array.from({length:1000},(_,i)=>'Igual;'+(i%2+1)).join('\n');
 const {ids,previews,review}=importDialog(blankProject(),{raw});
 const {check,filter}=review();
 ids.batchNone.onclick();
 ids.reviewNext.onclick();
 assert.equal(ids.reviewRange.textContent,'9–16 de 1000');
 check(1,true);
 assert.deepEqual(copy(previews.at(-1).batch.rows),[{values:['Igual'],qty:2}]);
 ids.reviewPrev.onclick();
 filter('batchFilter','yes');
 assert.equal(ids.reviewRange.textContent,'1–1 de 1');
 filter('batchSearch','ausente');assert.equal(ids.batchOnly.disabled,true);
 assert.equal(ids.reviewRows.children.length,0);assert.equal(ids.makeBatch.disabled,false);
 ids.demoCSV.onclick();
 assert.equal(ids.reviewCount.textContent,'3 de 3');
 assert.equal(ids.reviewReset.hidden,false);
});
test('Editar lista avisa antes de remover desmarcados e só grava os dados corrigidos ao atualizar',async()=>{
 const p=project(),before=copy(p);
 const {ids,projects,review}=importDialog(p,{editing:true});
 const {set,check}=review();
 check(0,false);set(1,0,'Joana');
 assert.equal(ids.reviewNotice.hidden,false);assert.match(ids.reviewNotice.textContent,/sairão deste projeto/);
 assert.deepEqual(copy(p),before);
 await ids.makeBatch.onclick();
 assert.deepEqual(copy(projects[0].batch.rows[0]),{values:['Joana','4º A'],qty:1});
 assert.equal(projects[0].arts[0].qty,4);assert.equal(projects[0].batch.rows.length,2);
 assert.deepEqual(copy(p),before);
});
test('Editar e desfazer uma célula mantém o registro atual, trocar de lista ou remover a linha reinicia o seletor',()=>{
 const p=project(copy(list)),ids={};
 const $=id=>ids[id]??={replaceChildren(){this.options=[]},add(option){this.options.push(option)}};
 const state=vm.createContext({s:p,L:layout(p),page:0,changeMode(){},$,txt(){},Option:class{constructor(text){this.text=text}}});
 for(const name of ['samples','engine','batch'])vm.runInContext(fs.readFileSync('dist/'+name+'.js','utf8'),state);
 const api=vm.runInContext('Batch',state);
 const invoke=batch=>{state.s={...p,batch};api.sync();assert.equal(ids.rowPick.value,api.index)};
 const original=p.batch,edited={...original,rows:copy(original.rows)};
 edited.rows[1].values[0]='Outro nome';
 api.sync();api.selectRecord(1);
 invoke(edited);assert.equal(api.index,1);assert.match(ids.rowPick.options[1].text,/Outro nome/);
 invoke(original);assert.equal(api.index,1);assert.match(ids.rowPick.options[1].text,/João/);
 invoke(edited);assert.equal(api.index,1);
 invoke({...edited,rows:edited.rows.slice(0,1)});assert.equal(api.index,0);
 invoke(original);api.selectRecord(2);invoke(copy(original));assert.equal(api.index,0);
 api.selectRecord(1);state.s={...p,batch:null};api.sync();assert.equal(api.index,0);
});
test('Tocar em um registro repetido na folha mantém a página. Navegar pelo seletor vai à primeira cópia',()=>{
 const p=project(copy(list));p.batch.rows[0].qty=120;p.arts[0].qty=124;
 const modes=[],state=vm.createContext({s:p,L:layout(p),page:2,changeMode:value=>modes.push(value)});
 for(const name of ['samples','engine','batch'])vm.runInContext(fs.readFileSync('dist/'+name+'.js','utf8'),state);
 const api=vm.runInContext('Batch',state);
 api.selectRecord(0,true);assert.equal(state.page,2);assert.equal(api.index,0);
 api.selectRecord(0);assert.equal(state.page,0);
 api.selectRecord(1);assert.equal(state.page,2);assert.equal(api.index,1);
 assert.deepEqual(modes,['one','one','one']);
});
test('Usar exemplo cria duas linhas e seis etiquetas mesmo sem textos visíveis suficientes',async()=>{
 const base=project().arts[0].layers;
 for(const layers of [[],[base[0]],[base[0],{...base[1],hidden:true}]]){
  const p=example();p.arts[0].layers=layers;
  const before=copy(p);
  const {ids,projects,previews}=importDialog(p);
  assert.equal(ids.batchError.hidden,true,ids.batchError.textContent);
  assert.equal(ids.makeBatch.disabled,false);
  assert.equal(ids.useLabel.checked,false);assert.equal(ids.useLabel.disabled,true);
  assert.match(ids.artInfo.textContent,/2 linhas/);
  assert.deepEqual(copy(previews[0].layers.map(l=>l.text)),['Ana Lima','3º A']);
  await ids.makeBatch.onclick();
  assert.equal(projects.length,1,ids.batchError.textContent);
  const result=roundTrip(projects[0]);
  assert.equal(result.arts[0].src,blankProject().arts[0].src);
  assert.deepEqual(copy(result.arts[0].layers.map(l=>l.text)),['{Nome}','{Turma}']);
  assert.equal(layout(result).total,6);assert.equal(result.w,p.w);
  assert.deepEqual(copy(p),before);
 }
});
test('A seleção das colunas volta a habilitar o modelo quando cabe e respeita a escolha manual',async()=>{
 const p=example();p.arts[0].layers=project().arts[0].layers.slice(0,1);
 const {ids,projects,previews}=importDialog(p);
 const second=ids.fieldMap.children[1].children[0];
 second.value='-1';second.onchange();
 assert.equal(ids.useLabel.disabled,false);assert.equal(ids.useLabel.checked,true);
 assert.equal(previews.at(-1).src,p.arts[0].src);
 ids.useLabel.checked=false;ids.useLabel.onchange();
 second.value='1';second.onchange();
 second.value='-1';second.onchange();
 assert.equal(ids.useLabel.checked,false);
 await ids.makeBatch.onclick();
 assert.equal(projects[0].arts[0].src,blankProject().arts[0].src);
 const ready=example();ready.arts[0].layers=project().arts[0].layers;
 const ok=importDialog(ready);
 assert.equal(ok.ids.useLabel.checked,true);
 await ok.ids.makeBatch.onclick();
 assert.equal(ok.projects[0].arts[0].src,ready.arts[0].src);
});
test('Adicionar uma coluna redistribui as linhas automáticas e preserva os ajustes manuais',()=>{
 const one=Batch.mapData(data,[0],2),grid=layout(project());
 const base=Batch.makeArt(one,null,grid);
 const updated=Batch.makeArt(list,base,grid,one);
 assert.ok(updated.layers[0].y<0&&updated.layers[1].y>0);
 base.layers[0].x=3;
 assert.throws(()=>Batch.makeArt(list,base,grid,one),/Falta espaço/);
 base.layers.push({...base.layers[0],y:6,text:'{Turma}'});
 assert.equal(Batch.makeArt(list,base,grid,one).layers[0].x,3);
});
test('Mudanças de coluna preservam travas, estilos e campos posicionados pelo usuário',()=>{
 const one=Batch.mapData(data,[0],2),grid=layout(project()),base=Batch.makeArt(one,null,grid);
 base.layers[0].locked=true;
 assert.throws(()=>Batch.makeArt(list,base,grid,one),/travada/);
 base.layers[0].locked=false;
 const two=Batch.makeArt(list,base,grid,one);
 two.layers[1].locked=true;
 const fewer=Batch.makeArt(one,two,grid,list);
 assert.equal(fewer.layers[1].locked,true);
 assert.equal(fewer.layers[1].y,two.layers[1].y);
 base.layers[0].shadow='#000000';
 assert.throws(()=>Batch.makeArt(list,base,grid,one),/Falta espaço/);
 delete base.layers[0].shadow;
 base.layers.push({...base.layers[0],text:'{Turma}',locked:true,y:6});
 const custom=Batch.makeArt(list,base,grid,one);
 assert.equal(custom.layers.length,2);assert.equal(custom.layers[1].y,6);assert.equal(custom.layers[1].locked,true);
});
test('Backup restaura lista, QR e posição na mesma arte',async()=>{
 const p=project();p.skip=48;
 p.arts[0].layers.push({type:'image',file:'QR Code',qrText:'Exemplo',hidden:false,size:10,x:0,y:0,angle:0,src:p.arts[0].src});
 const backup=LibraryArchive.builder();
 backup.add({matriz:3,project:p},'');
 env.decode=async()=>({});
 const [entry]=await LibraryArchive.read(backup.finish(),()=>{});
 assert.deepEqual(copy(entry.project),copy(p));
});
test('PDF da lista processa cada arte uma vez e mantém as cópias nas folhas corretas',async()=>{
 const g=layout({...project(),skip:47});
 assert.deepEqual(copy(g.cells(0).map(c=>c.id)),[0,0,1]);
 assert.deepEqual(copy(g.cells(1).map(c=>c.id)),[2,2,2]);
 const calls=[],canvas={width:12,height:12,toBlob:fn=>fn(new Blob(['arte'+calls.at(-1)],{type:'image/jpeg'}))};
 const pdf=await env.window.makePDF({width:g.width,height:g.height,pages:[g.cells(0),g.cells(1)],renderArtwork:id=>{calls.push(id);return canvas}});
 const text=await pdf.text();
 assert.deepEqual(calls,[0,1,2]);
 assert.equal(text.match(/\/Subtype \/Image/g).length,3);
 assert.equal(text.match(/ Do Q/g).length,6);
 assert.match(text,/\/Count 2/);
});

// Primeira folha 3 × 2, com os lugares 2, 4 e 5 livres na numeração da interface.
const slots={grid:'manual',cols:3,rows:2,slotCols:3,slotRows:2,omit:[0,2,5]};
test('Posições avulsas afetam só a primeira página e preservam as três ordens de distribuição',()=>{
 const p={...example(),...slots};
 p.arts[0].qty=8;p.arts[1].qty=5;
 const ref=layout({...p,omit:[]}).cells(0);
 const orders={
  group:[[0,0,0],[0,0,0,0,0,1],[1,1,1,1]],
  mix:[[0,1,0],[1,0,1,0,1,0],[1,0,0,0]],
  repeat:[[0,0,1],[0,0,0,0,1,1],[0,0,1,1]]
 };
 for(const [order,ids] of Object.entries(orders)){
  const g=layout(roundTrip({...p,order}));
  assert.equal(g.error,'');assert.equal(g.skip,3);assert.equal(g.pages,3);
  const positions=[[1,3,4],[0,1,2,3,4,5],[0,1,2,3]];
  for(const page of [2,0,1]){
   const expected=positions[page].map((slot,i)=>({...ref[slot],id:ids[page][i]}));
   assert.deepEqual(copy(g.cells(page)),expected);
  }
  assert.equal(g.cells(3).length,0);
 }
});

test('O arquivo exige índices crescentes a partir de zero, grade válida e pelo menos um lugar livre',()=>{
 const p={...example(),...slots};
 for(const omit of ['1',{},[-1],[6],[1.5],['1'],[1,1],[2,1],[0,1,2,3,4,5]]){
  assert.throws(()=>roundTrip({...p,omit}));
 }
 for(const key of ['slotCols','slotRows']){
  for(const value of [undefined,'3',0,-1,1.5,101])assert.throws(()=>roundTrip({...p,[key]:value}));
 }
 assert.throws(()=>roundTrip({...p,skip:1}));
 const reset=roundTrip({...p,skip:2,omit:[],slotCols:0,slotRows:0});
 assert.equal(layout(reset).skip,2);assert.equal(layout(reset).cells(0).length,4);
 const large=roundTrip({...blankProject(),size:'custom',pw:500,ph:500,w:5,h:5,mx:0,my:0,gx:0,gy:0,
  grid:'manual',cols:100,rows:100,slotCols:100,slotRows:100,omit:Array.from({length:9999},(_,i)=>i)});
 const g=layout(large);
 assert.equal(g.skip,9999);
 assert.deepEqual(copy(g.cells(0)),[{id:0,x:495,y:495,w:5,h:5}]);
 assert.equal(g.cells(1).length,49);
});

test('Uma mudança de grade bloqueia a impressão mesmo com a mesma capacidade, até revisar ou limpar',()=>{
 const p=roundTrip({...example(),...slots,cols:2,rows:3});
 const stale=layout(p);
 assert.equal(stale.staleSlots,true);assert.match(stale.error,/grade mudou/);
 assert.equal(stale.cells(0).length,0);assert.equal(stale.cells(1).length,0);
 assert.equal(layout({...p,cols:3,rows:2}).error,'');
 assert.equal(layout({...p,omit:[]}).cells(0).length,6);
 const boundary={...blankProject(),...slots};
 boundary.arts[0].qty=1497;
 assert.equal(layout(boundary).pages,250);assert.equal(layout(boundary).error,'');
 boundary.arts[0].qty++;
 assert.match(layout(boundary).error,/250/);
});

test('Backup e PDF mantêm o registro dividido entre folhas e os espaços vazios nas coordenadas certas',async()=>{
 const p={...project(),...slots,omit:[0,2,3,4,5]};
 const backup=LibraryArchive.builder();
 backup.add({matriz:3,project:p},'');
 env.decode=async()=>({});
 const [entry]=await LibraryArchive.read(backup.finish(),()=>{});
 assert.deepEqual(copy(entry.project),copy(p));
 const g=layout(entry.project),pages=[g.cells(0),g.cells(1)];
 assert.deepEqual(pages.map(page=>copy(page.map(c=>c.id))),[[0],[0,1,2,2,2]]);
 const calls=[],canvas={width:12,height:12,toBlob:fn=>fn(new Blob(['arte'],{type:'image/jpeg'}))};
 const pdf=await env.window.makePDF({width:g.width,height:g.height,pages,renderArtwork:id=>{calls.push(id);return canvas}});
 assert.deepEqual(calls,[0,1,2]);
 const text=await pdf.text();
 assert.match(text,/\/Count 2/);
 const ref=layout({...p,omit:[]}).cells(0);
 const points=mm=>+(mm*72/25.4).toFixed(5);
 const coords=[...text.matchAll(/^q [\d.]+ 0 0 [\d.]+ ([\d.]+) ([\d.]+) cm \/Im\d+ Do Q$/gm)];
 assert.deepEqual(coords.map(m=>[+m[1],+m[2]]),[1,0,1,2,3,4].map(i=>[
  points(ref[i].x),points(g.height-ref[i].y-ref[i].h)
 ]));
});
