'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const ctx=vm.createContext({});
for(const file of ['samples','layers','engine','grow'])
 vm.runInContext(fs.readFileSync('dist/'+file+'.js','utf8'),ctx,{filename:file+'.js'});
const {Grow,layout,example,readSaved}=vm.runInContext('({Grow,layout,example,readSaved})',ctx);
function project(qty=2,changes={}){
 const s=example();
 return {...s,arts:[{...s.arts[0],qty}],...changes};
}
function check(s){
 const original=JSON.stringify(s),plan=Grow.plan(s);
 assert.equal(plan.error,undefined);
 assert.equal(JSON.stringify(s),original);
 for(const n of [plan.min,plan.max]){
  const size=plan.at(n);
  assert.ok(Math.min(size.w,size.h)>=5&&Math.max(size.w,size.h)<=500);
  const g=layout({...s,...size});
  assert.equal(g.error,'');assert.ok(g.pages<=plan.pages);
 }
 const next=layout({...s,...plan.at(plan.max+1)});
 assert.ok(next.error||next.pages>plan.pages);
 return plan;
}
test('Duas redondas ocupam uma folha A4, sem mudar a quantidade nem o projeto',()=>{
 const s=project(),p=check(s);
 assert.deepEqual([p.min,p.now,p.max,p.pages],[500,2828,14460,1]);
 assert.deepEqual({...p.at(p.max)},{w:144.6,h:144.6});
 const changed=readSaved({matriz:3,project:{...s,...p.at(p.max)}});
 const g=layout(changed);
 assert.deepEqual([g.total,g.cols,g.rows,g.pages],[2,1,2,1]);
 assert.equal(g.cells(0).length,2);
 assert.ok(Math.abs(g.x-32.7)<1e-6&&Math.abs(g.y-3.5)<1e-6);
});
test('Mantém a proporção da oval e permite arrastar nos dois sentidos sem acumular erro',()=>{
 const s=project(2,{shape:'oval',w:58,h:36}),p=check(s);
 assert.deepEqual({...p.at(p.max)},{w:203,h:126});
 for(const n of [p.max,p.min,8317,14450,p.now]){
  const d=p.at(n);
  assert.equal(d.w,n/100);
  assert.ok(Math.abs(d.h-d.w*36/58)<=.005001);
 }
 assert.deepEqual({...p.at(p.now)},{w:58,h:36});
 const tall=check(project(2,{shape:'rect',w:36,h:58,orientation:'landscape'}));
 assert.equal(tall.at(tall.max).h,203);
 assert.equal(tall.at(tall.max).w,126);
});
test('Usa a quantidade total das artes e respeita o número de páginas e a grade manual',()=>{
 const same=check(example());
 assert.equal(same.max,same.now);
 const multi=check(project(3,{w:130}));
 assert.equal(multi.pages,2);assert.equal(multi.max,14460);
 const s=project(4,{grid:'manual',cols:2,rows:4,gx:2,gy:3});
 const p=check(s),g=layout({...s,...p.at(p.max)});
 assert.deepEqual([g.w,g.cols,g.rows,g.pages],[70.25,2,4,1]);
});
test('Calibração pode impedir uma medida intermediária e liberar outra maior',()=>{
 const s=project(2,{shiftX:18,shiftY:-10}),p=check(s);
 assert.match(layout({...s,w:90}).error,/calibração/);
 assert.equal(p.max,13810);
 const custom=project(1,{size:'custom',pw:150.23,ph:175.35,mx:6.85,shiftX:-8.1});
 assert.equal(check(custom).max,13403);
});
test('Grade manual usa a capacidade indicada mesmo quando a etiqueta atual excede a nova grade',()=>{
 const s=project(5,{w:180,grid:'manual',cols:2,rows:1});
 assert.match(layout(s).error,/grade/);
 const p=check(s);
 assert.equal(p.max,9526);
 assert.equal(p.pages,3);
 assert.match(Grow.plan(s,true).error,/linhas ou colunas/);
 assert.match(Grow.plan(project(501,{grid:'manual',cols:2,rows:1})).error,/250 folhas/);
});
test('Caber em uma folha parte da quantidade desejada mesmo quando a medida atual ocupa duas',()=>{
 const s=project(2,{w:185}),regular=Grow.plan(s),single=Grow.plan(s,true);
 assert.equal(regular.pages,2);assert.equal(regular.max,20300);
 assert.equal(single.pages,1);assert.equal(single.max,14460);
 s.mixed=true;s.packing='auto';
 s.arts[0].format={shape:'circle',w:185,h:185,radius:0};
 const p=Grow.plan(s,true);
 assert.equal(p.pages,1);assert.equal(p.max,14460);
 s.arts[0].qty=10000;
 assert.ok(Grow.plan(s,true).error);
});
test('Ajusta medida inicial que excede a folha, respeita os extremos e bloqueia posições reservadas',()=>{
 const p=check(project(2,{w:390}));
 assert.ok(p.now>p.max);assert.equal(p.max,14460);
 const large=check(project(1,{size:'custom',pw:500,ph:500,mx:0,my:0,w:5,h:500,shape:'rect'}));
 assert.equal(large.max,50000);
 assert.equal(large.at(large.min).w,5);
 for(const patch of [{skip:1},{omit:[1]}])assert.match(Grow.plan(project(2,patch)).error,/reinicie/);
 assert.match(Grow.plan(project(0)).error,/Imagens/);
 assert.match(Grow.plan(project(2,{mx:150})).error,/margens/);
 assert.ok(Grow.plan(project(1,{shape:'rect',w:500,h:5})).error);
});
test('A proporção da folha usa a área útil após margens e calibração nos dois eixos',()=>{
 const s=project(1,{shape:'rect',w:50,h:50,grid:'manual',cols:1,rows:1,mx:0,my:4.15,shiftX:-7.33,shiftY:2.1});
 const plan=Grow.plan(s,false,true);
 assert.equal(plan.fill,true);
 const size=plan.at(plan.max);
 assert.deepEqual({...size},{w:195.34,h:288.7});
 const grid=layout({...s,...size});
 assert.equal(grid.error,'');
 assert.ok(Math.abs(grid.x)<1e-6&&grid.bottom>0);
 assert.match(Grow.plan({...s,mx:103},false,true).error,/margens/);
 for(const override of [{rows:2},{cols:2},{shape:'circle'},{shape:'oval'},{grid:'auto'}]){
  const other={...s,...override};
  assert.equal(Grow.plan(other,false,true).max,Grow.plan(other).max);
 }
});
test('Sugere uma medida da arte ativa com o encaixe real de cada folha mista',()=>{
 const s=example();
 s.mixed=true;s.active=1;
 s.arts[0].qty=2;s.arts[0].format={shape:'circle',w:46,h:55,radius:3};
 s.arts[1].qty=3;s.arts[1].format={shape:'oval',w:30,h:50,radius:1};
 for(const packing of ['','rows','columns','auto']){
  s.packing=packing;
  const original=JSON.stringify(s),p=Grow.plan(s);
  assert.equal(JSON.stringify(s),original);
  assert.equal(p.now,5000);assert.ok(p.max>p.now);
  for(const n of [p.min,p.max]){
   const arts=[s.arts[0],{...s.arts[1],format:{...s.arts[1].format,...p.at(n)}}];
   const g=layout({...s,arts});
   assert.equal(g.error,'');assert.equal(g.pages,p.pages);
   const cells=g.cells(0);
   assert.equal(cells.length,5);
   assert.equal(cells.filter(c=>c.id===0&&c.w===46&&c.h===46).length,2);
   assert.equal(cells.filter(c=>c.id===1&&c.h===n/100).length,3);
  }
 }
 s.arts[1].qty=0;
 assert.match(Grow.plan(s).error,/sem cópias/);
});
