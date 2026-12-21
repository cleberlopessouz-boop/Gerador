'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const env=vm.createContext({window:{}});
for(const file of ['samples','qr','layers','engine','batch','series'])
 vm.runInContext(fs.readFileSync('dist/'+file+'.js','utf8'),env,{filename:file+'.js'});
const {Series,Batch,layout,blankProject,readSaved}=vm.runInContext('({Series,Batch,layout,blankProject,readSaved})',env);
const copy=x=>JSON.parse(JSON.stringify(x));
const labels=opts=>copy(Series.generate(opts).rows).map(r=>r.values[0]);
test('De 001 a 1000 mantém os zeros à esquerda, o último número e a ordem depois de salvar',()=>{
 const base=blankProject(),batch=Series.generate({start:'001',end:'1000'});
 const art=Series.makeArt(batch,layout(base));
 const p=readSaved({matriz:3,project:copy({...base,arts:[art],batch})});
 const g=layout(p);
 assert.equal(g.total,1000);assert.equal(g.pages,20);
 assert.equal(p.arts[0].layers[0].text,'{Número}');
 for(let i=0;i<20;i++){
  const cells=g.cells(i);
  for(let j=0;j<50;j++){
   const current=Batch.forRow(p.arts[0],p.batch,cells[j].id,g);
   assert.equal(current.layers[0].text,String(i*50+j+1).padStart(3,'0'));
  }
 }
});
test('Numeração com passo, texto, cópias e números decrescentes respeita o fim informado',()=>{
 assert.deepEqual(labels({start:'0000',end:5,step:'2',prefix:'A-',suffix:'/B'}),['A-0000/B','A-0002/B','A-0004/B']);
 assert.deepEqual(labels({start:12,end:3,step:3,digits:1}),['12','9','6','3']);
 assert.deepEqual(labels({start:0,end:0,digits:1}),['0']);
 const batch=Series.generate({start:3,end:5,copies:2});
 const p=blankProject();
 const g=layout({...p,batch,arts:[Series.makeArt(batch,layout(p))],skip:47});
 assert.deepEqual(copy([...g.cells(0),...g.cells(1)].map(c=>c.id)),[0,0,1,1,2,2]);
});
test('A série cria uma camada ou troca apenas o texto escolhido sem mudar o projeto original',()=>{
 const grid=layout(blankProject()),series=Series.generate({start:1,end:9});
 const original=Series.makeArt(series,grid);
 original.layers[0].text='Lote';original.layers[0].color='#123456';
 const next=Series.makeArt(series,grid,original);
 assert.equal(next.layers.length,2);
 assert.equal(next.layers[1].text,'{Número}');
 const changed=Series.makeArt(series,grid,original,'0');
 assert.equal(changed.layers.length,1);
 assert.equal(changed.layers[0].color,'#123456');
 assert.equal(changed.layers[0].text,'{Número}');
 assert.equal(original.layers[0].text,'Lote');
 assert.throws(()=>Series.makeArt(series,grid,{...original,layers:Array(16).fill(original.layers[0])}));
 assert.throws(()=>Series.makeArt(series,grid,original,'8'));
});
test('A série recusa números inválidos, mais de mil registros ou mais de dez mil cópias',()=>{
 for(const bad of [{start:''},{start:'-1'},{end:'1e2'},{end:1001},{step:0},{step:'1.5'},{digits:11},{copies:0},{end:1000,copies:11}])
  assert.throws(()=>Series.generate({start:1,end:10,...bad}));
 assert.equal(Batch.total(Series.generate({start:1,end:1000,copies:10})),10000);
});
