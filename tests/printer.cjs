'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');

// Não precisa de fotos nem de canvas. A prova é inteiramente vetorial.
const ctx = vm.createContext({ window: {}, Blob });
for (const f of ['dist/samples.js', 'dist/layers.js', 'dist/engine.js', 'dist/pdf.js']) {
  vm.runInContext(fs.readFileSync(f, 'utf8'), ctx, { filename: f });
}
const { makePDF } = ctx.window;

test('A prova A4 tem só os 50 contornos corrigidos e uma régua de 100 mm', async () => {
  const grid = ctx.layout({ ...ctx.example(), shiftX: -1.2, shiftY: 0.7, guide: false });
  const proof = await makePDF({ ...grid, pages: [grid.cells(0)], proof: true });
  const data = await proof.text();
  assert.equal(proof.type, 'application/pdf');
  assert.doesNotMatch(data, /\/Image|\/XObject|\/DCTDecode|NaN|undefined/);
  assert.equal((data.match(/\/Type \/Page\b/g) || []).length, 1);
  assert.equal((data.match(/ h S\n/g) || []).length, 50);
  assert.match(data, /\/PrintScaling \/None/);
  assert.match(data, /100 mm.*100%/);
  assert.match(data, /0 -2\.83465 m 283\.46457 -2\.83465 l S/);
  const mm = v => +(v * 72 / 25.4).toFixed(5);
  // O início do primeiro arco fica no ponto inferior do círculo, recuado de meia linha.
  assert.ok(data.includes(mm(9.34 - 1.2 + 14.14) + ' ' + mm(297 - 3.5 - 0.7 - 28.28 + 0.06) + ' m '));
});

test('A régua cabe em papéis pequenos mesmo sem espaço livre entre retângulos', async () => {
  for (const [width, height, measure] of [[20, 20, 10], [45, 32, 20], [55, 80, 50], [140, 90, 100]]) {
    const cell = {x:0, y:0, w:width, h:height};
    const proof = await makePDF({ width, height, pages:[[cell]], shape:'rect', proof:true });
    const data = await proof.text();
    assert.ok(data.includes('(' + measure + ' mm'));
    assert.match(data, / re S/);
    assert.doesNotMatch(data, /\/Image|NaN|undefined/);
  }
  await assert.rejects(makePDF({width:210, height:297, pages:[[]], proof:true}));
});
