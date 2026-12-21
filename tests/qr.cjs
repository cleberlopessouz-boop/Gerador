'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm'), path = require('node:path');
const env = vm.createContext({});
for (const file of ['samples','qr','layers','engine']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist',file+'.js'),'utf8'),env,{filename:file});
}
const {QRLabel,Layers,blankProject,blankImage,readSaved,layout} =
  vm.runInContext('({QRLabel,Layers,blankProject,blankImage,readSaved,layout})',env);
const qr = {type:'image',file:'QR Code',src:blankImage,hidden:false,angle:0,x:0,y:0,size:18,
  qrText:'Café ☕\nhttps://exemplo.com/cardápio'};

test('QR Code é gerado localmente em preto e branco e reserva quatro módulos de margem', () => {
  const marks = [];
  const ctx = {fillRect(x,y,w,h) {marks.push([this.fillStyle,x,y,w,h]);}};
  const canvas = {getContext:() => ctx};
  QRLabel.draw(canvas,'123456');
  assert.equal(canvas.width,canvas.height);
  assert.deepEqual(marks.shift(),['#fff',0,0,canvas.width,canvas.width]);
  const unit = canvas.width / 29; // Versão 1, 21 módulos e duas margens.
  assert.ok(Number.isInteger(unit));
  assert.ok(marks.length > 150);
  for (const [color,x,y,w,h] of marks) {
    assert.equal(color,'#000');
    assert.deepEqual([w,h],[unit,unit]);
    for (const offset of [x,y]) {
      assert.equal(offset % unit,0);
      assert.ok(offset / unit >= 4 && offset / unit < 25);
    }
  }
  for (const text of [qr.qrText,'🍓'.repeat(500)]) assert.doesNotThrow(() => QRLabel.draw(canvas,text));
  for (const text of [' ','a'.repeat(501)]) assert.throws(() => QRLabel.draw(canvas,text));
});

test('Projeto mantém o conteúdo editável, a posição e a rotação do QR Code', () => {
  const p = blankProject();
  p.arts[0].layers = [{...qr,x:1.1,angle:30}];
  const next = readSaved(JSON.parse(JSON.stringify({matriz:3,project:p})));
  assert.deepEqual({...next.arts[0].layers[0]},p.arts[0].layers[0]);
  for (const qrText of [null,{},'   ','a'.repeat(501)]) {
    assert.throws(() => Layers.validate([{...qr,qrText}]));
  }
  const grid = layout(p);
  assert.match(QRLabel.hint({...qr,x:9},grid),/margem branca sai/);
  assert.match(QRLabel.hint({...qr,size:5},grid,{width:264}),/amplie/i);
  assert.match(QRLabel.hint(qr,grid,{width:264}),/etiqueta impressa/);
});

test('QR Code dispensa suavização e a largura máxima do texto só se aplica quando definida', () => {
  const texts = [], ctx = {
    save(){},restore(){},scale(){},translate(){},rotate(){},
    drawImage(){assert.equal(this.imageSmoothingEnabled,false);},
    fillText(...args){texts.push(args);}
  };
  const text = {type:'text',arc:'straight',text:'João',size:3,x:0,y:0,angle:0};
  Layers.paint(ctx,layout(blankProject()),[qr,text,{...text,maxWidth:10}],new Map([[qr.src,{width:232,height:232}]]));
  assert.deepEqual(texts,[['João',0,0],['João',0,0,320]]);
});
