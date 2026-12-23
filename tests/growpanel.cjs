'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const ctx=vm.createContext({window:{}});
for(const name of ['samples','engine','layers','codes','batch','extras','grow','growart','growpanel'])
 vm.runInContext(fs.readFileSync('dist/'+name+'.js','utf8'),ctx,{filename:name+'.js'});
const {example,blankProject,readSaved,Batch,Grow,GrowPanel,layout}=
 vm.runInContext('({example,blankProject,readSaved,Batch,Grow,GrowPanel,layout})',ctx);
function simulate(source,amount,one=false){
 const p=GrowPanel.count(source,amount),plan=Grow.plan(p,one);
 assert.ok(!plan.error,plan.error);
 return {plan,at:n=>GrowPanel.draft(source,p,plan,n)};
}
test('Prévia, arraste e aplicação usam a mesma arte original, mesmo após mudar as cópias',()=>{
 const source=blankProject(),original=JSON.stringify(source);
 const {plan,at}=simulate(source,'2');
 const max=at(plan.max),slide=at(8342),back=at(plan.now);
 assert.deepEqual([max.grid.w,max.grid.pages,max.grid.total],[144.6,1,2]);
 assert.deepEqual([slide.grid.w,slide.grid.h,slide.grid.pages,slide.grid.total],[83.42,83.42,1,2]);
 assert.equal(back.patch.arts[0].qty,2);
 assert.equal(back.next.w,source.w);
 assert.equal(JSON.stringify(source),original);
 const restored=readSaved({matriz:3,project:{...source,...max.patch}});
 assert.deepEqual(layout(restored).cells(0),max.grid.cells(0));
 assert.throws(()=>at(plan.max+1));
 for(const qty of ['','-3','0','1.5','10001','3a','1e3'])assert.throws(()=>GrowPanel.count(source,qty));
});
test('Trocar as cópias da imagem atual respeita as demais, inclusive se uma delas tem zero',()=>{
 const s=example();s.arts[1].qty=2;
 const {plan,at}=simulate(s,'0'),{next,grid}=at(plan.max);
 assert.equal(grid.total,2);assert.equal(grid.w,144.6);
 assert.equal(next.arts[1].qty,2);assert.equal(s.arts[0].qty,25);
 assert.equal(grid.cells(0).every(c=>c.id===1),true);
 const p={...blankProject(),w:185};
 const forced=simulate(p,'2',true);
 assert.equal(forced.at(forced.plan.max).grid.pages,1);
 const many=simulate(p,'1000');
 assert.ok(many.at(many.plan.max).grid.pages<=250);
});
test('A mesma folha da prévia contém a peça selecionada de um kit e preserva todas as outras',()=>{
 const s=example();s.active=1;s.mixed=true;s.gx=2;
 for(const [i,a] of s.arts.entries()){
  a.format={w:i?30:200,h:i?30:285,shape:'rect',radius:1};
  a.qty=1;
 }
 const {plan,at}=simulate(s,'2'),{next,grid,index}=at(plan.max);
 assert.equal(index,1);assert.equal(grid.pages,2);
 assert.ok(grid.cells(index).some(c=>c.id===1));
 assert.equal(next.arts[0],s.arts[0]);assert.equal(next.arts[1].qty,2);
 assert.equal(s.arts[1].qty,1);
});
test('Com planilha, nenhuma alteração avulsa da quantidade afeta a lista',()=>{
 const p=blankProject();
 p.batch={fields:['Nome'],rows:[{values:['Ana'],qty:2},{values:['Bia'],qty:1}]};
 p.arts=[Batch.makeArt(p.batch,null,layout(p))];
 const {plan,at}=simulate(p,'2'),{grid,next}=at(plan.max);
 assert.equal(grid.total,3);assert.equal(next.batch,p.batch);
 assert.equal(Batch.forRow(next.arts[0],next.batch,1,grid).layers[0].text,'Bia');
});
test('Não libera tamanho intermediário incompatível com a calibração',()=>{
 const s={...blankProject(),shiftX:18,shiftY:-10};
 const {plan,at}=simulate(s,'2');
 assert.throws(()=>at(9000),/calibração/);
 assert.equal(at(plan.max).grid.error,'');
});
