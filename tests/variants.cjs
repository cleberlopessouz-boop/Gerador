'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const env=vm.createContext({window:{}});
for(const name of ['samples','layers','engine','variants','photo','batch','series'])
 vm.runInContext(fs.readFileSync('dist/'+name+'.js','utf8'),env,{filename:name+'.js'});
const {example,layout,Variants,readSaved,Photo}=vm.runInContext('({example,layout,Variants,readSaved,Photo})',env);
const restore=p=>readSaved({matriz:3,project:JSON.parse(JSON.stringify(p))});
const mixed=()=>{
 const p={...example(),mixed:true,shape:'rect',mx:5,my:5,gx:2,gy:2};
 const a=p.arts[0],b=p.arts[1];
 a.format={shape:'rect',w:105,h:220,radius:0};a.qty=1;
 b.format={shape:'oval',w:89,h:69,radius:0};b.qty=4;
 return p;
};
test('Cópia tem nome, formato, camadas, ajustes e quantidade independentes do original',()=>{
 const p=mixed(),a=p.arts[0];
 a.fx=Photo.validate({brightness:25});
 a.layers=[{type:'text',text:'Atenção',x:0,y:0,size:3,angle:0,hidden:false,color:'#111111',bold:true,arc:'straight',radius:10}];
 const patch=Variants.change(p,{duplicate:true,label:'Versão 2.0',position:1,qty:5});
 const q=restore({...p,...patch});
 assert.equal(q.arts[1].label,'Versão 2.0');assert.equal(q.arts[1].qty,5);
 patch.arts[1].layers[0].text='Teste';patch.arts[1].format.w=10;patch.arts[1].fx.brightness=10;
 assert.equal(a.layers[0].text,'Atenção');assert.equal(a.format.w,105);assert.equal(a.fx.brightness,25);
 const reordered=Variants.change(q,{label:'Clara',position:2});
 assert.equal(reordered.arts.length,3);assert.equal(reordered.active,2);
 assert.equal(reordered.arts[2].qty,5);assert.equal(reordered.arts[2].label,'Clara');
});
test('Limites e validação das cópias e nomes são mantidos ao importar e editar',()=>{
 const p=example(),options={duplicate:true,label:'Ok',position:2,qty:1};
 for(const patch of [{position:3},{label:' '},{label:'x'.repeat(61)},{qty:0},{qty:10001},{qty:1.2}])
  assert.throws(()=>Variants.change(p,{...options,...patch}));
 assert.throws(()=>Variants.change({...p,batch:{}},options));
 assert.throws(()=>Variants.change({...p,arts:Array(12).fill(p.arts[0])},options));
 for(const label of [true,{},'',' '.repeat(7),'x'.repeat(61)]){
  p.arts[0].label=label;assert.throws(()=>restore(p));
 }
});
test('Toque no papel respeita posições puladas, página, espelhamento, forma e registros',()=>{
 const p={...example(),skip:3},g=layout(p),first=g.cells(0)[0];
 const tap=(c,i,mirror=false)=>Variants.hit(g,i,mirror,mirror?1-(c.x+c.w/2)/g.width:(c.x+c.w/2)/g.width,(c.y+c.h/2)/g.height);
 assert.equal(tap(first,0),0);assert.equal(tap(g.cells(1)[0],1,true),1);
 assert.equal(Variants.hit(g,0,false,first.x/g.width,first.y/g.height),undefined);
 assert.equal(Variants.hit(g,0,false,(g.x+10)/g.width,(g.y+10)/g.height),undefined);
 const variable=layout({...p,batch:{rows:[{qty:5},{qty:45}]}});
 const cell=variable.cells(0)[5];
 assert.equal(Variants.hit(variable,0,false,(cell.x+5)/variable.width,(cell.y+14)/variable.height),1);
});
test('A comparação encontra uma folha em vez de duas e mantém as dimensões originais',()=>{
 const p=mixed(),original=JSON.stringify(p);
 assert.equal(layout(p).pages,2);
 const plans=Variants.compare(p);
 assert.equal(plans[0].pages,1);assert.equal(plans.length,4);
 assert.deepEqual(Array.from(plans,o=>o.packing).sort(),['','auto','columns','rows']);
 assert.ok(plans.every(o=>o.orientation==='portrait')); // 220 mm não cabem na altura de uma A4 em paisagem.
 assert.equal(plans.filter(v=>v.current).length,1);
 assert.equal(JSON.stringify(p),original);
 assert.throws(()=>restore({...p,packing:'invalid'}));
 const q=restore({...p,packing:plans[0].packing,orientation:plans[0].orientation});
 assert.equal(layout(q).pages,1);
 const chosen=Variants.compare(restore({...p,packing:'auto'})).filter(o=>o.current);
 assert.deepEqual(Array.from(chosen,o=>o.packing),['auto']);
});
test('Encaixes preservam quantidades, distâncias mínimas e calibração em ambas as orientações',()=>{
 for(let i=1;i<=32;i++)for(const packing of ['rows','columns','auto']){
  const p={...mixed(),packing,shiftX:1,shiftY:-1,orientation:i%2?'portrait':'landscape'};
  p.arts=Array.from({length:i%8+2},(_,j)=>({...p.arts[j%2],qty:(i+j*11)%8,
   format:{w:20+(i*13+j*7)%95,h:12+(i*31+j*23)%119,radius:1,shape:['circle','rect','oval'][j%3]}}));
  const g=layout(restore(p)),counts=p.arts.map(()=>0);
  assert.equal(g.error,'');
  if(packing==='auto'){
   assert.equal(restore(p).packing,'auto');
   for(const option of ['','rows','columns']){
    const plan=layout({...p,packing:option});
    assert.equal(plan.error,'');
    assert.ok(g.pages<=plan.pages,'Cenário '+i+' usa mais folhas em automático do que em '+(option||'ordem da lista'));
   }
  }
  for(let k=0;k<g.pages;k++){
   const cells=g.cells(k);
   assert.ok(cells.length);
   for(const [j,c] of cells.entries()){
    const f=p.arts[c.id].format;counts[c.id]++;
    assert.equal(c.w,f.w);assert.equal(c.h,f.shape==='circle'?f.w:f.h);
    assert.ok(c.x>=6&&c.x+c.w<=g.width-4&&c.y>=4&&c.y+c.h<=g.height-6);
    for(const d of cells.slice(j+1))assert.ok(c.x+c.w+2<=d.x||d.x+d.w+2<=c.x||c.y+c.h+2<=d.y||d.y+d.h+2<=c.y);
    assert.equal(Variants.hit(g,k,false,(c.x+c.w/2)/g.width,(c.y+c.h/2)/g.height),c.id);
   }
  }
  assert.deepEqual(counts,p.arts.map(a=>a.qty));
 }
});
test('Encaixes recusam a peça grande demais e limitam o número de folhas',()=>{
 for(const packing of ['rows','columns','auto']){
  const p={...mixed(),packing};p.arts[0].format.w=400;
  assert.match(layout(p).error,/não cabe/);p.arts[0].format.w=120;p.arts[0].qty=251;
  assert.match(layout(p).error,/250/);
 }
});
test('O automático descarta uma opção que excede 250 folhas quando outro encaixe atende ao pedido inteiro',()=>{
 const p=mixed();
 p.arts[0].qty=250;p.arts[1].qty=1000;
 assert.match(layout(p).error,/250/);
 const g=layout(restore({...p,packing:'auto'}));
 assert.equal(g.error,'');assert.equal(g.pages,250);
 for(let page=0;page<g.pages;page++){
  const cells=g.cells(page);
  assert.equal(cells.filter(c=>c.id===0).length,1);
  assert.equal(cells.filter(c=>c.id===1).length,4);
 }
});
const {Series,blankProject}=vm.runInContext('({Series,blankProject})',env);
function series(n,flow='stack',copies=1){
 const p={...blankProject(),grid:'manual',cols:2,rows:2,flow};
 const batch=Series.generate({start:1,end:n,copies});
 return restore({...p,arts:[Series.makeArt(batch,layout(p))],batch});
}
test('Cortar e empilhar numera por pilha e encontra a folha do registro. A última pode ser parcial',()=>{
 const g=layout(series(10));
 assert.deepEqual([0,1,2].map(j=>Array.from(g.cells(j),c=>c.id+1)),[[1,4,7,9],[2,5,8,10],[3,6]]);
 for(let j=0;j<3;j++)for(const c of g.cells(j))assert.equal(g.pageOf(c.id),j);
 assert.throws(()=>restore({...example(),flow:'stack'}));
 assert.throws(()=>restore({...mixed(),flow:'column'}));
 assert.throws(()=>restore({...example(),flow:'ordem'}));
});
test('Empilhamento mantém todas as cópias, folhas ocupadas, intervalos e cartelas usadas',()=>{
 for(let n=1;n<=13;n++)for(const copies of [1,2])for(let mask=0;mask<15;mask++){
  const omit=[0,1,2,3].filter(i=>mask&(1<<i));
  const p=series(n,'stack',copies);
  const g=layout({...p,omit,slotCols:2,slotRows:2});
  const piles=[[],[],[],[]];
  for(let j=0;j<g.pages;j++){
   const cells=g.cells(j);assert.ok(cells.length);
   for(const cell of cells){
    const k=Number(cell.x>g.x)+2*Number(cell.y>g.y);
    if(!j)assert.ok(!omit.includes(k));
    piles[k].push({id:cell.id,j});
   }
  }
  const ordered=piles.flat();
  assert.equal(ordered.length,n*copies);
  ordered.forEach(({id,j},i)=>{assert.equal(id,Math.floor(i/copies));assert.equal(g.pageOf(i),j)});
 }
});
test('Por colunas respeita os lugares usados da primeira folha e a ordem de cópias',()=>{
 const p=series(7,'column'),g=layout({...p,skip:1});
 assert.deepEqual(Array.from(g.cells(0),c=>[c.id,c.x===g.x,c.y===g.y]),[[0,true,false],[1,false,true],[2,false,false]]);
 assert.equal(g.pageOf(3),1);
 assert.deepEqual(Array.from(g.cells(1),c=>c.id),[3,4,5,6]);
 const grouped=layout({...p,flow:'',skip:1});
 assert.deepEqual(Array.from(grouped.cells(0),c=>c.id),[0,1,2]);
});
