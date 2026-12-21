'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const context=vm.createContext({});
for(const file of ['samples','layers','engine','presets'])
 vm.runInContext(fs.readFileSync('dist/'+file+'.js','utf8'),context);
const {example,layout,readSaved}=context;
const {search,patchFor}=vm.runInContext('const fmt=n=>String(n).replace(".",","); Presets',context);
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-6,actual+' ≠ '+expected);

test('As grades locais cabem no papel, salvam no formato atual e respeitam os passos até a última posição',()=>{
 const sheets=search(''),codes=new Set();
 assert.equal(sheets.length,24);
 for(const item of sheets){
  for(const code of item.codes){
   assert.ok(!codes.has(code));
   codes.add(code);
   assert.equal(search(item.brand+' '+code)[0],item);
  }
  const patch=patchFor(item);
  const original={...example(),...patch};
  original.arts[0].qty=patch.rows*patch.cols;
  original.arts[1].qty=0;
  const project=readSaved({matriz:3,project:JSON.parse(JSON.stringify(original))});
  const g=layout(project);
  assert.equal(g.error,'',item.codes[0]);
  assert.equal(g.pages,1);
  assert.equal(g.per,patch.rows*patch.cols);
  assert.equal(g.maxC,g.cols);
  assert.equal(g.maxR,g.rows);
  assert.equal(project.guide,false);
  const cells=g.cells(0);
  assert.equal(cells.length,g.per);
  near(cells[0].x,patch.mx);
  near(cells[0].y,patch.my);
  near(cells.at(-1).x+g.w,g.width-patch.mx);
  near(cells.at(-1).y+g.h,g.height-patch.my);
 }
 assert.equal(codes.size,64);
});

test('APLI e OnlineLabels cobrem o A4 integral sem margens ou intervalos',()=>{
 for(const [query,n] of [['APLI 01281',1],['OnlineLabels EU30033',2]]){
  const g=layout({...example(),...patchFor(search(query)[0])});
  assert.equal(g.per,n*n);
  near(g.x,0);near(g.y,0);
  near(g.w,210/n);near(g.h,297/n);
  near(g.cells(0).at(-1).x,210-g.w);
  near(g.cells(0).at(-1).y,297-g.h);
 }
});

test('Pimaco e Avery de 30 etiquetas mantêm larguras e passos distintos',()=>{
 for(const [code,w,x,pitch] of [['6180',66.7,4.8,69.8],['5160',66.68,4.76,69.85]]){
  const g=layout({...example(),...patchFor(search(code)[0])});
  const cells=g.cells(0);
  assert.equal(g.per,30);
  near(g.width,215.9);near(g.height,279.4);
  near(g.w,w);near(g.h,25.4);
  near(g.x,x);near(g.y,12.7);
  near(cells[1].x-cells[0].x,pitch);
  near(cells[3].y-cells[0].y,25.4);
 }
});

test('A busca reconhece marca, aliases, vírgula e ponto decimal e não escolhe códigos desconhecidos',()=>{
 const [item]=search('pimaco a4-260');
 assert.equal(item,search(' A4060 ')[0]);
 assert.equal(item,search('A4 63,5 x 38.1')[0]);
 assert.equal(search('8160')[0],search('Avery 5160')[0]);
 assert.equal(search('99999999').length,0);
 const g=layout({...example(),...patchFor(item)});
 assert.equal(g.per,21);near(g.x,7.15);near(g.y,15.15);
 near(g.cells(0)[1].x-g.x,66.1);
});

test('Trocar gabarito limpa as posições, preserva o projeto e respeita os limites de calibração e de páginas',()=>{
 const project={...example(),shiftX:1.3,shiftY:-.2,omit:[0,2],slotCols:5,slotRows:10};
 const saved=JSON.stringify(project);
 const applied={...project,...patchFor(search('A4255')[0])};
 const g=layout(applied);
 assert.equal(g.error,'');
 assert.equal(g.skip,0);
 assert.equal(g.per,27);
 assert.equal(g.pages,2);
 near(g.cells(0)[0].x,8.45);near(g.cells(0)[0].y,8.8);
 assert.equal(applied.arts,project.arts);
 assert.equal(JSON.stringify(project),saved);
 const whole=patchFor(search('5165')[0]);
 assert.match(layout({...project,...whole}).error,/calibração/);
 const large={...example(),...whole};
 large.arts[0].qty=251;
 assert.match(layout(large).error,/250/);
});
