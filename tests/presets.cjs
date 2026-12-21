'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const context=vm.createContext({Blob});
for(const file of ['samples','layers','engine','presets'])
 vm.runInContext(fs.readFileSync('dist/'+file+'.js','utf8'),context);
const {example,layout,readSaved}=context;
const {search,patchFor}=vm.runInContext('const fmt=n=>String(n).replace(".",","); Presets',context);
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-6,actual+' ≠ '+expected);

test('As grades locais cabem no papel, salvam no formato atual e respeitam os passos até a última posição',()=>{
 const sheets=search(''),codes=new Set();
 assert.equal(sheets.length,24);
 for(const item of sheets){
  for(const code of item.codes){
   assert.ok(!codes.has(code));
   codes.add(code);
   assert.equal(search(item.brand+' '+code)[0],item);
  }
  const patch=patchFor(item);
  const original={...example(),...patch};
  original.arts[0].qty=patch.rows*patch.cols;
  original.arts[1].qty=0;
  const project=readSaved({matriz:3,project:JSON.parse(JSON.stringify(original))});
  const g=layout(project);
  assert.equal(g.error,'',item.codes[0]);
  assert.equal(g.pages,1);
  assert.equal(g.per,patch.rows*patch.cols);
  assert.equal(g.maxC,g.cols);
  assert.equal(g.maxR,g.rows);
  assert.equal(project.guide,false);
  const cells=g.cells(0);
  assert.equal(cells.length,g.per);
  near(cells[0].x,patch.mx);
  near(cells[0].y,patch.my);
  near(cells.at(-1).x+g.w,g.width-patch.mx);
  near(cells.at(-1).y+g.h,g.height-patch.my);
 }
 assert.equal(codes.size,64);
});

test('APLI e OnlineLabels cobrem o A4 integral sem margens ou intervalos',()=>{
 for(const [query,n] of [['APLI 01281',1],['OnlineLabels EU30033',2]]){
  const g=layout({...example(),...patchFor(search(query)[0])});
  assert.equal(g.per,n*n);
  near(g.x,0);near(g.y,0);
  near(g.w,210/n);near(g.h,297/n);
  near(g.cells(0).at(-1).x,210-g.w);
  near(g.cells(0).at(-1).y,297-g.h);
 }
});

test('Pimaco e Avery de 30 etiquetas mantêm larguras e passos distintos',()=>{
 for(const [code,w,x,pitch] of [['6180',66.7,4.8,69.8],['5160',66.68,4.76,69.85]]){
  const g=layout({...example(),...patchFor(search(code)[0])});
  const cells=g.cells(0);
  assert.equal(g.per,30);
  near(g.width,215.9);near(g.height,279.4);
  near(g.w,w);near(g.h,25.4);
  near(g.x,x);near(g.y,12.7);
  near(cells[1].x-cells[0].x,pitch);
  near(cells[3].y-cells[0].y,25.4);
 }
});

test('A busca reconhece marca, aliases, vírgula e ponto decimal e não escolhe códigos desconhecidos',()=>{
 const [item]=search('pimaco a4-260');
 assert.equal(item,search(' A4060 ')[0]);
 assert.equal(item,search('A4 63,5 x 38.1')[0]);
 assert.equal(search('8160')[0],search('Avery 5160')[0]);
 assert.equal(search('99999999').length,0);
 const g=layout({...example(),...patchFor(item)});
 assert.equal(g.per,21);near(g.x,7.15);near(g.y,15.15);
 near(g.cells(0)[1].x-g.x,66.1);
});

test('Trocar gabarito limpa as posições, preserva o projeto e respeita os limites de calibração e de páginas',()=>{
 const project={...example(),edgeMarks:true,shiftX:1.3,shiftY:-.2,omit:[0,2],slotCols:5,slotRows:10};
 const saved=JSON.stringify(project);
 const applied={...project,...patchFor(search('A4255')[0])};
 assert.equal(applied.edgeMarks,false);
 assert.equal(applied.guide,false);
 const g=layout(applied);
 assert.equal(g.error,'');
 assert.equal(g.skip,0);
 assert.equal(g.per,27);
 assert.equal(g.pages,2);
 near(g.cells(0)[0].x,8.45);near(g.cells(0)[0].y,8.8);
 assert.equal(applied.arts,project.arts);
 assert.equal(JSON.stringify(project),saved);
 const whole=patchFor(search('5165')[0]);
 assert.match(layout({...project,...whole}).error,/calibração/);
 const large={...example(),...whole};
 large.arts[0].qty=251;
 assert.match(layout(large).error,/250/);
});

const {gridFile,readFile,planImport,customGrid}=vm.runInContext('Presets',context);
const gridItem=(name,patch={})=>({name,grid:{...customGrid(example()),...patch}});
const json=data=>new Blob([JSON.stringify(data)],{type:'application/json'});

test('O arquivo contém só nomes e medidas, incluindo papel personalizado e orientação',async()=>{
 const project={...example(),size:'custom',orientation:'landscape',pw:260,ph:324,shiftX:2,shiftY:1,
  skip:5,omit:[1],guide:true,mirror:true,batch:{rows:[]},safe:1.5,bleed:2};
 const file=gridFile([{name:'  Oval grande  ',grid:project,extra:'ignorar'}]);
 assert.equal(file.type,'application/json');
 const parsed=JSON.parse(await file.text());
 assert.equal(parsed.matrizGabaritos,1);
 assert.deepEqual(parsed.gabaritos,JSON.parse(JSON.stringify([{name:'Oval grande',grid:customGrid(project)}])));
 const [record]=await readFile(file);
 assert.equal(record.grid.pw,260);assert.equal(record.grid.ph,324);
 assert.equal(record.grid.orientation,'landscape');
 const reapplied={...project,edgeMarks:true,...patchFor(record)};
 assert.equal(reapplied.edgeMarks,false);
 assert.equal(reapplied.guide,false);
 assert.ok(!('arts' in record.grid)&&!('batch' in record.grid)&&!('shiftX' in record.grid));
 const fifty=Array.from({length:50},(_,i)=>gridItem('Rótulo '+i));
 assert.equal((await readFile(gridFile(fifty))).length,50);
 assert.throws(()=>gridFile([]));assert.throws(()=>gridFile([...fifty,fifty[0]]));
});

test('O leitor recusa arquivos alheios, JSON incompleto e arquivos acima de 64 KB antes da leitura',async()=>{
 for(const data of [null,{},[],{matriz:3,project:example()},{matrizBackup:1,projetos:[example()]},
  {matrizGabaritos:2,gabaritos:[gridItem('X')]},{matrizGabaritos:1,gabaritos:[]}]){
  await assert.rejects(readFile(json(data)),/gabaritos/);
 }
 await assert.rejects(readFile(new Blob(['{'])),/gabaritos/);
 let read=false;
 await assert.rejects(readFile({size:65537,text(){read=true}}),/64 KB/);
 assert.equal(read,false);
});

test('O plano ignora nomes repetidos, valores inválidos e excedentes sem sobrescrever nenhum gabarito',()=>{
 const saved=Array.from({length:48},(_,i)=>gridItem('Gabarito '+i));
 const before=JSON.stringify(saved);
 const bad=[null,{},gridItem(3),gridItem('  '),gridItem('x'.repeat(49)),gridItem('um\ndois'),
  gridItem('Largura',{w:999}),gridItem('Folha',{size:'custom'}),gridItem('Tipo',{shape:'hex'}),
  gridItem('Colunas',{cols:1.1}),gridItem('Espaço',{gx:-1}),gridItem('Misto',{mixed:true}),
  gridItem('Não cabe',{w:500})];
 const incoming=[...bad,gridItem('  GABARITO    0  ',{w:21}),gridItem('Café'),
  gridItem('Cafe\u0301',{w:30}),gridItem('Chá'),gridItem('Flor'),gridItem('Fruta')];
 const plan=planImport(incoming,saved);
 assert.equal(plan.invalid,bad.length);assert.equal(plan.duplicate,2);assert.equal(plan.full,2);
 assert.equal(plan.ignored,incoming.length-2);
 assert.deepEqual(Array.from(plan.add,item=>item.name),['Café','Chá']);
 assert.equal(JSON.stringify(saved),before);
 const full=planImport([gridItem('Novo')],[...saved,...plan.add]);
 assert.equal(full.add.length,0);assert.equal(full.full,1);
});

function manager(){
 const nodes=new Map(),node=()=>({
  children:[],isConnected:true,addEventListener(){},focus(){this.focused=true},append(...nodes){this.children.push(...nodes)},
  replaceChildren(){this.children=[]},setAttribute(){},querySelector:()=>node(),querySelectorAll:()=>[node(),node()]
 });
 function $(id){if(!nodes.has(id))nodes.set(id,node());return nodes.get(id)}
 const storage={data:'[]',writes:0,getItem(){return this.data},setItem(k,v){this.writes++;this.data=v}};
 const app=vm.createContext({Blob,$,localStorage:storage,document:{createElement:node},icons:{},
  txt:(id,value)=>$(id).textContent=value,fmt:String,
  modal(){ $('dialog').open=true },download:(file,name)=>{app.output={file,name}}
 });
 for(const file of ['samples','layers','engine','presets'])vm.runInContext(fs.readFileSync('dist/'+file+'.js','utf8'),app);
 app.s=app.example();
 const active=JSON.stringify(app.s);
 vm.runInContext('Presets.init()',app);$('myGrids').onclick();
 const choose=file=>{$('gridFile').files=[file];return $('gridFile').onchange()};
 return {app,active,$,storage,choose};
}

test('A janela só grava após a confirmação e refaz a prévia se outra aba mudar a lista',async()=>{
 const {app,active,$,storage,choose}=manager();
 assert.equal($('gridExport').disabled,true);
 const input=gridFile([gridItem('Café'),gridItem('Flor')]);
 await choose(input);
 assert.equal($('gridReview').hidden,false);assert.equal($('gridIncoming').children.length,2);
 assert.equal(storage.writes,0);
 $('gridCancel').onclick();assert.equal(storage.writes,0);assert.equal($('gridReview').hidden,true);
 await choose(input);
 storage.data=JSON.stringify([gridItem('CAFÉ',{w:22})]);
 $('gridConfirm').onclick();
 assert.equal(storage.writes,0);assert.match($('gridStatus').textContent,/outra aba/);
 assert.match($('gridSummary').textContent,/1 de 2.*1 ignorado/);
 assert.equal($('gridIncoming').children[0].children[0].textContent,'Flor');
 $('gridConfirm').onclick();
 assert.equal(storage.writes,1);assert.equal($('gridExport').disabled,false);
 const result=JSON.parse(storage.data);
 assert.deepEqual(result.map(i=>i.name),['Flor','CAFÉ']);assert.equal(result[1].grid.w,22);
 assert.equal(JSON.stringify(app.s),active);
 $('gridExport').onclick();
 assert.match(app.output.name,/\.matriz-gabaritos\.json$/);
 await choose(app.output.file);
 assert.equal($('gridConfirm').disabled,true);assert.match($('gridSummary').textContent,/0 de 2.*2 ignorados/);
 $('gridConfirm').onclick();assert.equal(storage.writes,1);
});

test('Falha de gravação mantém a prévia e arquivos lidos após fechar a janela são descartados',async()=>{
 const {storage,$,choose}=manager();
 const input=gridFile([gridItem('Papel novo')]);
 await choose(input);
 storage.setItem=()=>{throw Error('Quota')};
 $('gridConfirm').onclick();
 assert.equal($('gridReview').hidden,false);assert.match($('gridStatus').textContent,/espaço/);
 assert.equal(storage.data,'[]');
 $('gridCancel').onclick();
 const pending=choose(input);$('dialog').open=false;await pending;
 assert.equal($('gridReview').hidden,true);
});

test('Abertura direta e arquivo solto usam a mesma prévia sem apagar uma confirmação pendente',async()=>{
 const {app,$,storage}=manager();
 const {importFile}=vm.runInContext('Presets',app);
 $('dialog').open=false;
 await importFile(gridFile([gridItem('Etiqueta 1')]));
 assert.equal($('dialog').open,true);
 assert.equal($('gridReview').hidden,false);
 assert.equal(storage.writes,0);
 await importFile(gridFile([gridItem('Etiqueta 2')]));
 assert.match($('gridStatus').textContent,/Voltar/);
 assert.equal($('gridIncoming').children[0].children[0].textContent,'Etiqueta 1');
 $('gridCancel').onclick();
 await importFile(gridFile([gridItem('Etiqueta 2')]));
 $('gridConfirm').onclick();
 assert.deepEqual(JSON.parse(storage.data).map(i=>i.name),['Etiqueta 2']);
});
