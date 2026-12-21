'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const env=vm.createContext({window:{},Blob});
for(const f of ['samples','layers','engine','batch','records','reprint']){
 vm.runInContext(fs.readFileSync('dist/'+f+'.js','utf8'),env,{filename:f+'.js'});
}
const {layout,blankProject,example,Batch,Reprint}=vm.runInContext('({layout,blankProject,example,Batch,Reprint})',env);
function verify(p,counts,keep=true){
 const before=JSON.stringify(p),job=Reprint.plan(p,counts,keep),{project,sheet}=job;
 const got=counts.map(()=>0);
 for(let page=0;page<sheet.pages;page++){
  const cells=sheet.cells(page);
  assert.ok(cells.length);
  for(const cell of cells)got[cell.id]++;
 }
 assert.deepEqual(got,counts);assert.equal(sheet.total,counts.reduce((a,b)=>a+b,0));
 assert.notEqual(project.arts,p.arts);
 assert.equal(JSON.stringify(p),before);
 return job;
}
test('Reposição mista preserva peças, posições dos IDs, sangria e espelhamento',()=>{
 const p={...example(),mixed:true,packing:'auto',mirror:true,bleed:.25,shiftX:.25};
 p.arts[0].format={w:100,h:100,shape:'circle'};
 p.arts[1].format={w:55,h:32,shape:'rect',radius:3};
 const {project,sheet}=verify(p,[0,2]);
 assert.equal(project.mirror,true);assert.equal(project.bleed,.25);
 assert.equal(sheet.cells(0)[1].w,55);
 assert.equal(sheet.cells(0)[0].x,p.mx+.25);
});
test('Cópias da planilha usam a linha original inclusive ao cortar e empilhar e omitir posições',()=>{
 const batch={fields:['Nome'],rows:['Ana','Lia','João'].map(value=>({values:[value],qty:1}))};
 const p=blankProject(),grid=layout(p);
 p.arts=[Batch.makeArt(batch,null,grid)];p.batch=batch;
 Object.assign(p,{skip:1,omit:[1,2],slotRows:grid.rows,slotCols:grid.cols});
 for(const flow of ['','stack','column']){
  p.flow=flow;
  for(const keep of [true,false]){
   const {sheet,project}=verify(p,[0,0,52],keep);
   assert.equal(sheet.skip,keep?3:0);
   assert.equal(project.arts[0].qty,52);
   assert.equal(Batch.forRow(project.arts[0],project.batch,sheet.cells(0)[0].id,sheet).layers[0].text,'João');
  }
 }
});
test('Uma reposição pequena é possível mesmo quando a lista original excede o limite de folhas',()=>{
 const p={...example(),grid:'manual',cols:1,rows:1};
 p.arts[0].qty=600;assert.ok(layout(p).error);
 verify(p,[1,3]);
 for(const counts of [[0,0],[1],[1,1,0],[0,-1],[0,.5],[NaN,2],[9999,2],[0,251]]){
  assert.throws(()=>Reprint.plan(p,counts));
 }
});
