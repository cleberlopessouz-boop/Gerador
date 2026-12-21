'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const env=vm.createContext({window:{}});
for(const name of ['samples','layers','engine','wrap'])
 vm.runInContext(fs.readFileSync('dist/'+name+'.js','utf8'),env,{filename:name+'.js'});
const {example,Wrap,readSaved}=vm.runInContext('({example,Wrap,readSaved})',env);
const calc=(values={})=>Wrap.measure({method:'around',unit:'mm',length:'180',height:'45',seam:'gap',offset:'3',...values});
test('Cilindro por diâmetro ou por tira de papel, em cm ou em mm, mais e menos a emenda',()=>{
 assert.equal(calc().w,177);
 assert.equal(calc({method:'diameter',length:'60'}).w,185.5);
 assert.equal(calc({method:'diameter',unit:'cm',length:'6,45',seam:'overlap',offset:'1.25'}).w,203.88);
 assert.equal(calc({unit:'cm',length:' 17,7 ',height:'4.55',seam:'join',offset:''}).h,45.5);
 assert.equal(calc({unit:'cm',length:',5',height:'.5',seam:'join'}).w,5);
 assert.equal(calc({length:'500',offset:0}).w,500);
 assert.equal(calc({length:'178,888',offset:'0,444'}).w,178.44);
});
test('Recusa medidas ambíguas, larguras fora de 5 a 500 mm e emendas maiores que a volta',()=>{
 for(const v of ['',' ','0','11..9','1,000.99','-8','1e2','20 mm','0x20','∞']){
  assert.throws(()=>calc({length:v}));
 }
 for(const v of [{length:7},{length:501,seam:'join'},{height:4.9},{height:500.1},
  {offset:'-2'},{offset:'2e1'},{offset:180},{seam:'overlap',offset:181},{length:400,offset:110,seam:'overlap'}])
  assert.throws(()=>calc(v));
});
test('Sugere trocar o sentido da folha sem alterar o projeto. Mantém formatos e quantidades ao reabrir',()=>{
 const p=example(),before=JSON.stringify(p),size=calc({length:230});
 assert.match(Wrap.plan(p,size,'portrait').error,/não cabe/);
 const {grid,patch,draft}=Wrap.plan(p,size,'landscape');
 assert.equal(JSON.stringify(p),before);
 assert.deepEqual({...patch},{shape:'rect',w:227,h:45,radius:0,orientation:'landscape'});
 assert.equal(grid.per,4);
 assert.equal(grid.total,50);
 assert.equal(grid.pages,13);
 assert.equal(grid.cells(0).length,4);
 const restored=readSaved({matriz:3,project:draft});
 assert.equal(restored.w,227);
 assert.equal(restored.shape,'rect');
 assert.deepEqual(restored.arts.map(a=>a.qty),p.arts.map(a=>a.qty));
});
test('Folha mista altera uma única arte, conserva cores, camadas e dimensões das demais',()=>{
 const p={...example(),mixed:true,packing:'auto',active:1};
 p.arts.forEach((a,i)=>{a.qty=1;a.format={w:30+i,h:18,shape:'oval',radius:3,bg:'#676767'}});
 const before=JSON.stringify(p),{grid,draft}=Wrap.plan(p,calc(),'portrait');
 assert.equal(JSON.stringify(p),before);assert.equal(grid.pages,1);
 assert.equal(draft.arts[0],p.arts[0]);
 assert.equal(draft.arts[1].format.bg,'#676767');
 assert.equal(draft.arts[1].layers,p.arts[1].layers);
 assert.equal(draft.w,p.w);
 assert.equal(grid.cells(0).find(c=>c.id===1).w,177);
 assert.equal(grid.cells(0).find(c=>c.id===0).w,30);
 p.arts[1].qty=0;
 assert.match(Wrap.plan(p,calc({length:230}),'portrait').error,/sem cópias/);
});
test('A calculadora preserva folhas reaproveitadas, grades manuais, adesivos e o limite de PDF',()=>{
 const p=example(),error=changes=>Wrap.plan({...p,...changes},calc(),'portrait').error;
 assert.match(error({skip:1}),/reservadas/);
 assert.match(error({omit:[1]}),/reservadas/);
 assert.match(error({grid:'manual'}),/grade/);
 assert.match(error({arts:[{qty:5000}]}),/250/);
 p.arts[1].sticker=2;
 assert.match(error({}),/Figurinha/);
 assert.ok(Wrap.plan({...p,mixed:true},calc(),'portrait').patch);
});
