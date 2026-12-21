'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const env=vm.createContext({});
for(const name of ['samples','qr','layers','codes','engine','batch']){
 vm.runInContext(fs.readFileSync('dist/'+name+'.js','utf8'),env,{filename:name+'.js'});
}
const {Batch,Codes,Layers,layout,blankProject,readSaved}=vm.runInContext('({Batch,Codes,Layers,layout,blankProject,readSaved})',env);
const copy=x=>JSON.parse(JSON.stringify(x));
const paper={...blankProject(),shape:'rect',w:49,h:30,radius:0};
const grid=layout(paper);
const reopen=project=>readSaved({matriz:3,project:copy(project)});
const makeBatch=(header,values)=>Batch.validate({fields:[header],rows:values.map(value=>({values:[value],qty:1}))});

test('EAN-13 calcula e valida o último dígito e conserva as duas margens brancas',()=>{
 for(const ean of ['4006381333931','7891234567895','0036000291452']){
  const layer=Codes.create('ean13',grid,ean.slice(0,12));
  assert.equal(Codes.value('ean13',layer.text),ean);
  const {bars,w,labels}=Codes.drawing(layer);
  assert.equal(w,113);assert.equal(bars.length,30);
  assert.equal(labels.map(a=>a[0]).join(''),ean);
  assert.equal(bars[0][0],11);
  assert.equal(w-bars.at(-1)[0]-bars.at(-1)[2],7);
  assert.equal(bars.filter(a=>a[3]===74).length,6);
  assert.equal(Codes.warning(layer,grid),'');
 }
 for(const bad of ['','4006381333933','40063813339312','12345678901a'])assert.throws(()=>Codes.value('ean13',bad));
});
test('Code 128 usa pares no conjunto C, ASCII no B, verificador conforme os pesos e parada completa',()=>{
 assert.deepEqual(copy(Codes.symbols128('25')),[105,25,27,106]);
 assert.deepEqual(copy(Codes.symbols128('AB')),[104,33,34,102,106]);
 assert.deepEqual(copy(Codes.symbols128('0001')),[105,0,1,4,106]);
 for(let i=32;i<=126;i++){
  const text='A'+String.fromCharCode(i);
  const d=Codes.drawing(Codes.create('code128',grid,text));
  assert.equal(d.bars[0][0],10);
  assert.equal(d.w,10+4*11+13+10);
  assert.equal(d.w-d.bars.at(-1)[0]-d.bars.at(-1)[2],10);
 }
 for(const bad of ['É','\n','teste\0','a'.repeat(49)])assert.throws(()=>Codes.value('code128',bad));
});
test('Código vinculado gera o valor de cada registro e mantém quantidades, cores e camadas no projeto',()=>{
 const batch=makeBatch('Identificador',['Lote A','Lote B','Lote C']);
 batch.rows[1].qty=2;
 const art=Batch.codeArt(batch,'qr',grid);
 art.layers[0].ink='#0a2957';
 const p=reopen({...paper,arts:[art],batch});
 assert.deepEqual(copy(p.arts[0]),copy(art));
 assert.equal(art.layers[0].src,undefined);assert.equal(art.layers[0].text,'');
 const g=layout(p);
 const layers=g.cells(0).map(({id})=>Batch.forRow(p.arts[0],batch,id,g).layers[0]);
 assert.deepEqual(copy(layers.map(l=>l.text)),['Lote A','Lote B','Lote B','Lote C']);
 assert.equal(Codes.svg(layers[1]),Codes.svg(layers[2]));
 assert.notEqual(Codes.svg(layers[0]),Codes.svg(layers[2]));
 assert.match(Codes.svg(layers[0]),/fill="#0a2957"/);
 assert.equal(art.layers[0].text,'');
});
test('Um único desenho atende mil códigos de barras variáveis, com validação de todos os registros',()=>{
 const batch=makeBatch('Código',Array.from({length:1000},(_,i)=>String(i).padStart(12,'0')));
 const art=Batch.codeArt(batch,'ean13',grid);
 const p=reopen({...paper,batch,arts:[art]});
 assert.equal(p.arts.length,1);assert.equal(p.arts[0].layers.length,1);
 assert.equal(Batch.forRow(art,batch,999,grid).layers[0].text,'000000000999');
 assert.throws(()=>reopen({...paper,arts:[art]}),/coluna/);
 batch.rows[899].values[0]='abc';
 assert.throws(()=>reopen({...p,batch}),/Registro 900/);
});
test('Renomear a coluna mantém o código e mudar a ordem preserva a associação pelo nome',()=>{
 const prev=makeBatch('Link',['https://exemplo.com']);
 const next=makeBatch('Página',['https://exemplo.com/novo']);
 const original=Batch.codeArt(prev,'qr',grid);
 const changed=Batch.makeArt(next,original,grid,prev);
 assert.equal(changed.layers[0].field,'Página');
 assert.equal(original.layers[0].field,'Link');
 const reordered={fields:['Nome','Link'],rows:[{values:['Ana','página A'],qty:1}]};
 assert.equal(Codes.remap(original.layers[0],prev,reordered).field,'Link');
 assert.throws(()=>Codes.remap(original.layers[0],prev,{fields:['Nome','Idade']}),/coluna/);
});
test('Pintura e SVG usam as mesmas barras, com texto literal e margem verificada antes de imprimir',()=>{
 const layer=Codes.create('code128',grid,'<g>&"');
 const marks=[];
 const ctx={save(){},restore(){},rotate(){},translate(){},scale(){},fillRect(){},
  beginPath(){},rect(...coords){marks.push(coords)},fill(){},fillText(text){assert.equal(text,layer.text)}};
 Layers.paint(ctx,grid,[layer],new Map());
 assert.deepEqual(marks,copy(Codes.drawing(layer).bars));
 const svg=Codes.svg(layer);
 assert.match(svg,/&lt;g&gt;&amp;"/);assert.doesNotMatch(svg,/<g>&/);
 assert.equal(svg.match(/Z/g).length,marks.length);
 assert.match(Codes.warning({...layer,size:4},grid),/largura/);
 assert.match(Codes.warning({...layer,angle:90},grid),/margem/);
 assert.ok(Codes.height(layer)<layer.size);
 const qr=Codes.create('qr',grid,'Café ☕');
 assert.equal(Codes.height(qr),qr.size);
 assert.match(Codes.warning({...qr,x:50},grid),/margem/);
 for(const invalid of [{kind:'desconhecido'},{ink:'#ffffff'},{field:'Link'},{text:'x'.repeat(501)},{text:'\ud800'}])
  assert.throws(()=>Layers.validate([{...qr,...invalid}]));
});
