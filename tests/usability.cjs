'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const src=name=>fs.readFileSync('dist/'+name+'.js','utf8');
const ctx=vm.createContext({localStorage:{}});
for(const name of ['samples','layers','engine','extras','presets','preflight','batch'])vm.runInContext(src(name),ctx,{filename:name+'.js'});
const {paperChange,example,blankProject,layout,Presets,Extras,Preflight,transparentEdge}=
 vm.runInContext('({paperChange,example,blankProject,layout,Presets,Extras,Preflight,transparentEdge})',ctx);

test('Personalizado herda a medida e a orientação de cada papel da lista',()=>{
 for(const size of ['A3','A4','A5','Carta'])for(const orientation of ['portrait','landscape']){
  const p={...example(),size,orientation},g=layout(p);
  const next={...p,...paperChange('custom',g)},after=layout(next);
  assert.equal(next.pw,g.width);assert.equal(next.ph,g.height);
  assert.equal(after.width,g.width);assert.equal(after.height,g.height);
  assert.deepEqual(after.cells(0),g.cells(0));
 }
});
test('Gabaritos locais guardam somente medidas válidas e preservam o conteúdo na aplicação',()=>{
 const p={...example(),size:'custom',pw:225,ph:318,gx:3,gy:4,skip:2,shiftX:2};
 const grid=Presets.customGrid(p);
 for(const key of ['arts','active','name','shiftX','skip','batch','bg','guide'])assert.ok(!(key in grid));
 const project=blankProject();project.shiftX=1;
 const after={...project,...Presets.patchFor({grid})};
 assert.equal(after.arts,project.arts);assert.equal(after.pw,225);
 assert.equal(after.shiftX,1);assert.equal(after.skip,0);assert.equal(after.guide,false);
 assert.throws(()=>Presets.customGrid({...p,w:850}));
 assert.throws(()=>Presets.customGrid({...p,mixed:true}));
 ctx.localStorage.getItem=()=>JSON.stringify([{name:'ok',grid},{name:'x',grid:{...grid,shape:'a'}},null]);
 assert.equal(Presets.savedGrids().length,1);
 ctx.localStorage.getItem=()=>{throw Error()};
 assert.equal(Presets.savedGrids().length,0);
});
test('Seleção do PDF preserva ordem, índices e espaços já usados, sem duplicar',()=>{
 const p={...example(),skip:8};p.arts[1].qty=192;
 const g=layout(p),pages=[...Extras.pagesFor('3-4, 1, 4, 3–4',g.pages)];
 assert.deepEqual(pages,[0,2,3]);
 assert.deepEqual(pages.flatMap(i=>g.cells(i)),[...g.cells(0),...g.cells(2),...g.cells(3)]);
 assert.equal(g.cells(0).length,g.per-8);
 for(const s of ['','0','1-6','5-4','1,','1.5','1,,2','1+2','-2','1 2'])assert.throws(()=>Extras.pagesFor(s,5));
});
test('Pré-impressão ignora a arte de uma página excluída',()=>{
 const p=example();p.arts[0].dx=200;
 ctx.artName=a=>a.file;
 const issues=chosen=>Preflight.inspect(p,layout(p),{},()=>({width:800,height:800}),{},new Set(chosen));
 assert.equal(issues([1]).length,0);
 assert.ok(issues([0]).some(i=>i.message.includes('fora')));
});
test('Remoção pelos cantos preserva tons escuros quando o PNG já é transparente',()=>{
 const data=new Uint8ClampedArray(3*3*4);
 data.set([4,9,23,255],16);
 ctx.document={createElement:()=>({getContext:()=>({drawImage(){},getImageData:()=>({data}),putImageData(){}})})};
 transparentEdge({width:3,height:3},31);
 assert.equal(data[19],255);
});
test('Um arrasto longo, mesmo com pausa e pinça, ocupa um único passo no histórico',()=>{
 let now=0;
 const env=vm.createContext({Date:{now:()=>now},s:{arts:[]},back:[],forward:[],historyKey:'',lastChange:0,
  Library:{mark(){}},sync(){},setting(){},applyPatch(){},gesture:{layer:{}},tab:'layers',sliderGesture:null});
 const js=src('app');
 vm.runInContext(js.slice(js.indexOf('function record('),js.indexOf('function travel(')),env);
 env.update({layers:[1]},'a');now+=2000;env.update({layers:[2]},'b');
 assert.equal(env.back.length,1);
 env.gesture={layer:{}};env.update({layers:[3]},'b');
 assert.equal(env.back.length,2);
 env.gesture=null;env.update({layers:[4]},'key');now+=1200;env.update({layers:[5]},'key');
 assert.equal(env.back.length,4);
});
