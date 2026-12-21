'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
const vm = require('node:vm');
const path = require('node:path');
const fs = require('node:fs');

const env = vm.createContext({images:new Map()});
for (const file of ['samples.js','layers.js','engine.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist',file),'utf8'), env, {filename:file});
}
const {Layers,blankProject,example,layout,readSaved,paintLabel,blankImage,sourcesOf,projectWeight} =
  vm.runInContext('({Layers,blankProject,example,layout,readSaved,paintLabel,blankImage,sourcesOf,projectWeight})',env);
const copy = obj => JSON.parse(JSON.stringify(obj));
const base = {type:'base',hidden:true};
const text = {type:'text',hidden:false,x:0,y:-2.15,angle:25,size:3.2,text:'Açaí',color:'#efddbb',bold:true,arc:'straight',radius:10.5};
const image = {type:'image',hidden:false,x:1,y:2,angle:-5,size:6,file:'Logo.png',src:blankImage};

test('Projetos v3 preservam a arte, as camadas ocultas, sua ordem e suas posições', () => {
  const p = example();
  p.arts[0].layers = [base,text,image,{...text,arc:'bottom',hidden:true}];
  const next = readSaved(copy({matriz:3,project:p}));
  assert.deepEqual(copy(next),copy(p));
  assert.equal(Layers.baseVisible(next.arts[0].layers),false);
  assert.equal(Layers.baseVisible(next.arts[1].layers),true);
  assert.deepEqual(copy(sourcesOf(next.arts[0])),[p.arts[0].src,image.src]);
  assert.equal(projectWeight(next.arts),p.arts[0].src.length+p.arts[1].src.length+blankImage.length);
  assert.deepEqual(copy(readSaved({matriz:3,project:blankProject()})),copy(blankProject()));
});

test('Dados incompletos, medidas inválidas, excesso de camadas e imagens externas são rejeitados', () => {
  for (const invalid of [null,{},[base,base],[text,base],[{...text,size:0}],
    [{...text,x:NaN}],[{...text,angle:200}],[{...text,radius:-1}],[{...text,color:42}],
    [{...text,arc:'invalid'}],[{...image,src:'https://example.com/logo.png'}],
    [{...image,src:'data:text/plain;base64,YQ=='}],Array(17).fill(text)]) {
    assert.throws(() => Layers.validate(invalid));
  }
  assert.equal(Layers.validate([base,...Array(16).fill(text)]).length,17);
});

function drawing() {
  const events = [];
  let depth = 0;
  const context = {
    save(){ depth++; }, restore(){ depth--; assert.ok(depth >= 0); },
    translate(x,y){ events.push(['move',x,y]); },
    rotate(a){ events.push(['rotate',a]); },
    measureText(){ return {width:36}; },
    fillText(t){ events.push(['text',t]); },
    drawImage(im,x,y,w,h){ events.push(['image',im.name,w,h]); },
    clearRect(){}, fillRect(){}, scale(){}, beginPath(){}, clip(){}, ellipse(){}
  };
  return {canvas:{width:360,height:360,getContext:() => context},events,depth:() => depth};
}
test('Prévia e impressão têm a mesma composição com base oculta e imagem proporcional', () => {
  const p = example(), grid = layout(p);
  const art = {...p,...p.arts[0],guide:false,layers:[base,text,image,{...text,hidden:true}]};
  const original = {width:20,height:20,name:'original'};
  env.images.set(image.src,{width:12,height:4,name:'logo'});
  for (const pdf of [true,false]) {
    const d = drawing();
    paintLabel(d.canvas,grid,art,original,pdf);
    assert.deepEqual(d.events.filter(e => e[0] === 'text' || e[0] === 'image'),
      [['text','Açaí'],['image','logo',6,2]]);
    assert.equal(d.depth(),0);
  }
});

test('Os arcos superior e inferior orientam letras em sentidos opostos e mantêm a leitura', () => {
  for (const arc of ['top','bottom']) {
    const d = drawing();
    Layers.paint(d.canvas.getContext(),{w:28,h:28},[{...text,arc}],env.images);
    assert.equal(d.events.filter(e => e[0] === 'text').map(e => e[1]).join(''),text.text);
    const angles = d.events.filter(e => e[0] === 'rotate').slice(1).map(e => e[1]);
    assert.equal(angles.length,4);
    assert.equal(angles[0] < angles[3],arc === 'top');
    assert.equal(d.depth(),0);
  }
});
