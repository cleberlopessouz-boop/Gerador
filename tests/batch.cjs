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
function importDialog(p){
 const ids={},projects=[],previews=[];
 const node=()=>({isConnected:true,value:'',children:[],firstChild:{},setAttribute(){},add(){},close(){},
  replaceChildren(){this.children=[]},append(child){child.parentElement=this;this.children.push(child)}});
 const $=id=>ids[id]??=node();
 const ui=vm.createContext({s:p,L:layout(p),selected:()=>p.arts[p.active],$,document:{createElement:node},Option:class{},
  clearTimeout,modal(){},notify(){},images:new Map(p.arts.map(a=>[a.src,{}])),getArt:()=>({}),
  Library:{start:async next=>{projects.push(next);return true}},txt:(id,text)=>{$(id).textContent=text}});
 for(const name of ['samples','qr','layers','codes','engine','batch'])
  vm.runInContext(fs.readFileSync('dist/'+name+'.js','utf8'),ui);
 ui.paintLabel=(_canvas,_g,state)=>previews.push(state);
 vm.runInContext('Batch.open()',ui);
 $('demoCSV').onclick();
 return {ids,projects,previews};
}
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
