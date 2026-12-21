'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const env=vm.createContext({window:{},Blob});
for(const file of ['samples','layers','engine','extras','pdf'])
 vm.runInContext(fs.readFileSync('dist/'+file+'.js','utf8'),env,{filename:file});
const {Extras,blankProject,layout,readSaved}=vm.runInContext('({Extras,blankProject,layout,readSaved})',env);
const {markStatus,cropLines,markPreview,bleed}=Extras;
function project(options={},qty=16){
 const p={...blankProject(),shape:'rect',radius:0,w:54,h:42,gx:6,gy:6,grid:'manual',cols:3,rows:5,
  mx:3.5,my:3.5,bleed:3,edgeMarks:true,guide:false,...options};
 p.arts[0].qty=qty;
 return p;
}

test('Marcas da prévia ficam fora da grade e da sangria nas duas orientações',()=>{
 for(const orientation of ['portrait','landscape']){
  const p=project({orientation,h:30,shiftX:2,shiftY:-1}),g=layout(p),cells=g.cells(0);
  assert.equal(markStatus(p,g),'');
  const segments=cropLines(p,g,cells);
  assert.equal(segments.length,4*(g.cols+g.rows));
  for(const [x,y,u,v] of segments){
   assert.ok(x>=.5&&u<=g.width-.5&&y>=.5&&v<=g.height-.5);
   assert.equal(Math.hypot(u-x,v-y),3);
   if(x===u){
    assert.ok(cells.some(c=>x===c.x||x===c.x+c.w));
    assert.ok(v<=g.y-3.5||y>=g.height-g.bottom+3.5);
   }else{
    assert.equal(y,v);
    assert.ok(cells.some(c=>y===c.y||y===c.y+c.h));
    assert.ok(u<=g.x-3.5||x>=g.width-g.right+3.5);
   }
  }
  const drawn=[];
  markPreview({save(){},beginPath(){},moveTo(x,y){drawn.push([x,y])},
   lineTo(x,y){drawn.at(-1).push(x,y)},stroke(){},restore(){}},segments,4);
  assert.deepEqual(drawn,JSON.parse(JSON.stringify(segments)));
 }
});

test('Margem mínima considera a sangria efetiva e o deslocamento em cada lado da folha',()=>{
 for(const sign of [-1,1])for(const [axis,delta] of [['shiftX',.5],['shiftY',1]]){
  const p=project({w:62,h:52,bleed:9,[axis]:sign*delta}),g=layout(p);
  assert.equal(bleed(p,g),3);
  assert.equal(markStatus(p,g),'');
  const lengths=cropLines(p,g,g.cells(0)).map(([x,y,u,v])=>Math.hypot(u-x,v-y));
  assert.equal(Math.min(...lengths),1.5);
  p[axis]+=sign*.1;
  const tight=layout(p);
  assert.equal(tight.error,'');
  assert.match(markStatus(p,tight),/2,5 mm/);
  assert.equal(cropLines(p,tight,tight.cells(0)).length,0);
 }
});

test('Bordas vizinhas coincidentes recebem apenas um par de marcas',()=>{
 const p=project({gx:0,gy:0,w:50.1,h:39.7}),g=layout(p);
 assert.equal(bleed(p,g),0);
 const lines=cropLines(p,g,g.cells(0));
 assert.equal(lines.length,2*(g.cols+1+g.rows+1));
 assert.equal(new Set(lines.map(line=>line.join(','))).size,lines.length);
});

test('Só as linhas e colunas ocupadas aparecem na folha reaproveitada e na última página',()=>{
 const p=project({omit:[0,1,2,4,7,10,13],slotCols:3,slotRows:5},9),g=layout(p);
 assert.equal(g.pages,2);
 const first=cropLines(p,g,g.cells(0));
 assert.equal(first.length,4*(2+4));
 const [cell]=g.cells(1),last=cropLines(p,g,g.cells(1));
 assert.equal(last.length,8);
 for(const [x,y,u,v] of last){
  if(x===u){
   assert.ok(x===cell.x||x===cell.x+cell.w);
   assert.ok(v<g.y||y>g.height-g.bottom);
  }else{
   assert.ok(y===cell.y||y===cell.y+cell.h);
   assert.ok(u<g.x||x>g.width-g.right);
  }
 }
 assert.equal(cropLines(p,g,[]).length,0);
});

test('As marcas são suspensas em formatos incompatíveis, com figurinha ou grade inválida',()=>{
 const regular=project(),grid=layout(regular),cells=grid.cells(0);
 const sticker=project();
 sticker.arts[0].sticker=1.5;
 for(const p of [project({shape:'oval'}),project({shape:'circle'}),project({mixed:true}),sticker,project({cols:10})]){
  const g=layout(p);
  assert.ok(markStatus(p,g));
  const hidden=cropLines(p,g,cells);
  assert.equal(hidden.length,0);
  markPreview({},hidden,4);
 }
 assert.equal(cropLines({...regular,edgeMarks:false},grid,cells).length,0);
 regular.arts.push({...sticker.arts[0],qty:0});
 assert.equal(markStatus(regular,layout(regular)),'');
});

test('Importação preserva a opção de marcas, admite projetos antigos e rejeita tipo inválido',()=>{
 const load=p=>readSaved({matriz:3,project:JSON.parse(JSON.stringify(p))});
 const saved=load(project({mirror:true}));
 assert.equal(saved.edgeMarks,true);
 assert.equal(saved.mirror,true);
 assert.equal(saved.guide,false);
 for(const edgeMarks of [false,undefined])assert.ok(!load(project({edgeMarks})).edgeMarks);
 for(const edgeMarks of [1,'false',null])assert.throws(()=>load(project({edgeMarks})));
});

const mm=n=>String(+(n*(72/25.4)).toFixed(5));
const commands=(lines,height)=>lines.map(([x,y,u,v])=>
 [mm(x),mm(height-y),'m',mm(u),mm(height-v),'l S\n'].join(' ')).join('');
test('O PDF espelha as marcas e as artes juntas, respeitando as posições de cada página',async()=>{
 const p=project({shiftX:2}),g=layout(p),pages=[g.cells(0),g.cells(1)];
 const marks=pages.map(cells=>cropLines(p,g,cells));
 const art={width:60,height:60,toBlob:cb=>cb(new Blob(['img'],{type:'image/jpeg'}))};
 async function streams(mirror){
  const pdf=await env.window.makePDF({width:g.width,height:g.height,pages,marks,mirror,
   pad:bleed(p,g),artworks:new Map([[0,art]])});
  return [...(await pdf.text()).matchAll(/\nstream\n([\s\S]*?)\nendstream/g)]
   .map(m=>m[1]).filter(s=>s.includes(' cm /Im'));
 }
 const normal=await streams(false),mirrored=await streams(true);
 assert.equal(normal.length,2);
 for(const [i,content] of normal.entries()){
  assert.ok(content.includes(commands(marks[i],g.height)));
  assert.equal((content.match(/ l S\n/g)||[]).length,marks[i].length);
  assert.equal(mirrored[i],'q -1 0 0 1 '+mm(g.width)+' 0 cm\n'+content+'Q\n');
 }
});

test('O botão econômico exporta só a página escolhida com contorno, espelhamento e marcas sem fotos',async()=>{
 const p=project({mirror:true}),g=layout(p),controls={};
 const $=id=>controls[id]??={};
 let saved;
 Object.assign(env,{s:p,L:g,page:1,busy:false,importing:false,ready:()=>true,fontsLoaded:Promise.resolve(),
  $,all:()=>[],makePDF:env.window.makePDF,fileName:()=> 'Teste',sync(){},notify:m=>assert.fail(m),
  LastExport:{session:()=>5},download:(blob,name,ticket)=>{saved={blob,name,ticket}}});
 Extras.init();
 await $('economy').onclick();
 assert.equal(env.busy,false);
 assert.equal(saved.name,'Teste-contornos-2.pdf');
 assert.equal(saved.ticket,5);
 const pdf=await saved.blob.text();
 assert.match(pdf,/\/Count 1\b/);
 assert.doesNotMatch(pdf,/\/Subtype \/Image/);
 assert.equal((pdf.match(/ re S\n/g)||[]).length,1);
 assert.match(pdf,/q -1 0 0 1 /);
 assert.ok(pdf.includes(commands(cropLines(p,g,g.cells(1)),g.height)));
 assert.equal((pdf.match(/ l S\n/g)||[]).length,8);
});
