'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const env=vm.createContext({window:{},document:{
 createElement:()=>({getContext:()=>({measureText:()=>({width:280})})})
}});
for(const name of ['samples','layers','engine','templates','fill'])
 vm.runInContext(fs.readFileSync('dist/'+name+'.js','utf8'),env,{filename:name+'.js'});
const {Fill,Templates,layout,readSaved,blankProject}=vm.runInContext('({Fill,Templates,layout,readSaved,blankProject})',env);
const copy=value=>JSON.parse(JSON.stringify(value));
const restore=project=>readSaved({matriz:3,project:copy(project)});
function kit(orientation='portrait'){
 const parts=Templates.partyParts({theme:1,name:'Helena',age:5,qty:[1,6,12]});
 return restore({...Templates.kitProject(parts,'Helena',false),orientation});
}
function pair(w,h,qty,w2,h2,qty2){
 const p=kit();
 p.arts=p.arts.slice(0,2);
 p.arts[0]={...p.arts[0],qty,format:{shape:'rect',w,h,radius:0}};
 p.arts[1]={...p.arts[1],qty:qty2,format:{shape:'oval',w:w2,h:h2,radius:0}};
 return restore(p);
}
function withExtras(source,index,extra){
 const project=copy(source);
 project.packing='auto';
 project.arts[index].qty+=extra;
 return project;
}
function verify(source,index,extra,plan){
 assert.ok(plan);
 const {project,sheet}=plan;
 assert.equal(plan.index,index);assert.equal(plan.extra,extra);
 assert.ok(Number.isInteger(extra)&&extra>0);
 assert.notEqual(project,source);assert.notEqual(project.arts,source.arts);
 assert.notEqual(project.arts[index],source.arts[index]);
 const expected=withExtras(source,index,extra);
 assert.deepEqual(copy(project),expected);
 const round=restore(project),grid=layout(round);
 assert.deepEqual(copy(round),expected);
 assert.equal(sheet.error,'');assert.equal(grid.error,'');
 assert.equal(sheet.total,layout(source).total+extra);
 assert.equal(sheet.pages,grid.pages);assert.ok(sheet.pages>0&&sheet.pages<=layout(source).pages);
 assert.equal(sheet.width,grid.width);assert.equal(sheet.height,grid.height);
 const left=source.mx+source.shiftX,top=source.my+source.shiftY;
 const counts=Array(project.arts.length).fill(0),eps=1e-6;
 for(let page=0;page<sheet.pages;page++){
  const cells=sheet.cells(page);
  assert.ok(cells.length);
  assert.deepEqual(copy(cells),copy(grid.cells(page)));
  for(const [i,c] of cells.entries()){
   const f=source.arts[c.id].format;
   counts[c.id]++;
   assert.equal(c.w,f.w);assert.equal(c.h,f.shape==='circle'?f.w:f.h);
   assert.equal(c.shape,f.shape==='rect'?'rect':'circle');
   assert.ok(c.x>=left-eps&&c.y>=top-eps);
   assert.ok(c.x+c.w<=sheet.width-source.mx+source.shiftX+eps&&c.y+c.h<=sheet.height-source.my+source.shiftY+eps);
   for(const d of cells.slice(i+1)){
    assert.ok(c.x+c.w+source.gx<=d.x+eps||d.x+d.w+source.gx<=c.x+eps||
     c.y+c.h+source.gy<=d.y+eps||d.y+d.h+source.gy<=c.y+eps,'Distância insuficiente entre as peças');
   }
  }
 }
 assert.deepEqual(counts,expected.arts.map(art=>art.qty));
}

for(const orientation of ['portrait','landscape']){
 const paper=orientation==='portrait'?'em pé':'deitada';
 for(const [index,label] of ['topo de bolo','adesivo','tag'].entries()){
  test('Cópias extras de '+label+' no kit de 19 peças em A4 '+paper+' preservam medidas e o projeto original',t=>{
   const p=kit(orientation),before=copy(p),original=layout(p);
   assert.deepEqual([p.mx,p.my,p.gx,p.gy],[5,5,2,2]);
   assert.deepEqual(Array.from(p.arts,a=>[a.qty,a.format.w,a.format.h]),[[1,100,100],[6,38,38],[12,55,32]]);
   assert.equal(original.pages,1);assert.equal(original.total,19);
   // Enumere todas as quantidades possíveis pela área e uma além do limite.
   // Uma sugestão pode ser válida sem necessariamente ser o máximo teórico.
   const free=200*287-100*100-6*38*38-12*55*32;
   const {w,h}=p.arts[index].format,possible=[];
   for(let n=1;n<=Math.floor(free/(w*h))+1;n++){
    const target=layout(withExtras(p,index,n));
    const result=Fill.plan(p,index,n);
    if(!target.error&&target.pages===1){
     verify(p,index,n,result);possible.push(n);
    }else assert.equal(result,null);
    assert.deepEqual(copy(p),before);
   }
   const suggestion=Fill.suggest(p,index);
   assert.deepEqual(copy(p),before);
   if(possible.length){
    assert.ok(suggestion&&possible.includes(suggestion.extra));
    verify(p,index,suggestion.extra,suggestion);
   }else assert.equal(suggestion,null);
   t.diagnostic('A4 '+paper+' · '+label+' · '+(suggestion?.extra||0)+' cópias extras.');
  });
 }
}
test('A quantidade de folhas de referência vem do encaixe atual, inclusive em projetos antigos',()=>{
 const p=pair(105,220,1,89,69,4);
 delete p.packing;
 Object.assign(p,{shiftX:1.1,shiftY:-1.2,active:1,mirror:true});
 Object.assign(p.arts[0],{angle:13,scale:84,dx:1,dy:-.5,label:'Topo',flipX:true});
 p.arts[0].layers[0].locked=true;
 const before=copy(p);
 assert.equal(layout(p).pages,2);
 assert.equal(layout({...p,packing:'auto'}).pages,1);
 const plan=Fill.plan(p,0,1);
 verify(p,0,1,plan);assert.equal(plan.sheet.pages,2);
 assert.equal(Fill.plan(p,0,2),null);
 const suggestion=Fill.suggest(p,0);
 verify(p,0,1,suggestion);assert.deepEqual(copy(p),before);
});
test('Uma folha cheia até as margens não recebe cópias extras de nenhuma arte',()=>{
 const p=pair(99,287,1,99,287,1),before=copy(p);
 assert.equal(layout(p).pages,1);
 for(const index of [0,1]){
  assert.equal(Fill.plan(p,index,1),null);
  assert.equal(Fill.suggest(p,index),null);
 }
 assert.deepEqual(copy(p),before);
});
test('Sugestões para peças pequenas respeitam os espaços horizontais e verticais distintos e a calibração',()=>{
 const p=pair(13.5,10,3,10,12,4);
 Object.assign(p,{gx:1.25,gy:3.5,shiftX:-1.5,shiftY:2,packing:'columns',order:'mix'});
 const before=copy(p);
 for(const index of [0,1]){
  const suggestion=Fill.suggest(p,index);
  assert.ok(suggestion&&suggestion.extra>0);
  verify(p,index,suggestion.extra,suggestion);
  assert.deepEqual(copy(p),before);
 }
});
test('O limite de 10.000 se aplica por arte, mesmo com espaço físico para mais cópias',()=>{
 const p=pair(10,10,9999,10,10,1),before=copy(p);
 assert.equal(layout(withExtras(p,0,2)).pages,layout(p).pages);
 const result=Fill.plan(p,0,1);
 assert.equal(result.project.arts[0].qty,10000);
 assert.equal(result.sheet.total,10001);
 assert.equal(Fill.suggest(p,0).extra,1);
 assert.equal(Fill.plan(p,0,2),null);
 assert.equal(Fill.plan(result.project,0,1),null);
 assert.equal(Fill.suggest(result.project,0),null);
 assert.deepEqual(copy(p),before);
});
test('Só aceita folha mista válida, índice existente e quantidade adicional inteira e positiva',()=>{
 const p=kit(),before=copy(p);
 for(const n of [0,-1,.5,'1',null,undefined,NaN,Infinity,10001])
  assert.equal(Fill.plan(p,1,n),null,'Quantidade '+String(n));
 for(const index of [-1,3,1.5,'1',null,undefined,NaN]){
  assert.equal(Fill.plan(p,index,1),null);
  assert.equal(Fill.suggest(p,index),null);
 }
 for(const source of [null,undefined,{mixed:true},blankProject(),{...p,mixed:false},{...p,skip:1},{...p,order:'repeat'},
   {...p,batch:{rows:[{qty:19}]}},{...p,shiftX:12},{...p,mx:65}]){
  assert.equal(Fill.plan(source,0,1),null);
  assert.equal(Fill.suggest(source,0),null);
 }
 assert.deepEqual(copy(p),before);
});

test('A prévia reaproveita as posições sem perder a seleção, as cores ou a geometria de outra edição',()=>{
 const use=env.editorLayout(),p=kit(),first=use(p);
 p.active=2;p.arts[2].format.bg='#123456';p.arts[2].dx=1;
 const reused=use(p);
 assert.equal(reused.cells,first.cells);assert.equal(reused.w,55);assert.equal(reused.bg,'#123456');
 for(const change of [
  ()=>p.arts[1].qty++,()=>p.arts[0].format.w++,()=>p.arts[2].format.radius++,
  ()=>p.orientation='landscape',()=>p.gx=.5,()=>p.shiftX=1,()=>p.my=7,
  ()=>p.size='A3',()=>p.omit=[1],()=>delete p.omit,()=>p.packing='columns',()=>p.packing='auto'
 ]){
  const prev=use(p);
  change();
  const g=use(p),fresh=layout(p);
  assert.notEqual(g.cells,prev.cells);
  assert.deepEqual(copy(g),copy(fresh));
  for(let i=0;i<g.pages;i++)assert.deepEqual(copy(g.cells(i)),copy(fresh.cells(i)));
 }
});
