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
