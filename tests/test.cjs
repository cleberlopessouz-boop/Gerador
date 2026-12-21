'use strict';
// Execute "node tests/test.cjs" na pasta que contém dist/.
// Não baixa dependências, não precisa de navegador e não cria arquivos.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');

const ctx = vm.createContext({ window: {}, Blob });
for (const f of ['dist/samples.js', 'dist/layers.js', 'dist/engine.js', 'dist/pdf.js']) {
  vm.runInContext(fs.readFileSync(f, 'utf8'), ctx, { filename: f });
}
const { example, layout, initial, portion, readSaved } = vm.runInContext(
  '({example, layout, initial, portion, readSaved})', ctx
);
const { makePDF } = ctx.window;
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 0.00001,
  'Esperado ' + expected + ', recebido ' + actual);
test('Reenquadramento girado respeita a caixa para Ajustar e não deixa cantos vazios em Preencher',()=>{
 const im={width:600,height:240},g={w:40,h:20};
 const old={angle:90,scale:100,fit:'contain'};
 near(ctx.imageRatio(g,old,im),40/600);
 near(ctx.imageRatio(g,{...old,fitRotated:true},im),20/600);
 for(let angle=-180;angle<=180;angle+=5){
  const rotated={angle,fitRotated:true,scale:100};
  const co=Math.abs(Math.cos(angle*Math.PI/180)),si=Math.abs(Math.sin(angle*Math.PI/180));
  const fit=ctx.imageRatio(g,{...rotated,fit:'contain'},im);
  assert.ok((im.width*co+im.height*si)*fit<=g.w+1e-6);
  assert.ok((im.width*si+im.height*co)*fit<=g.h+1e-6);
  const fill=ctx.imageRatio(g,{...rotated,fit:'cover'},im,1);
  assert.ok(im.width*fill>=(g.w+2)*co+(g.h+2)*si-1e-6);
  assert.ok(im.height*fill>=(g.w+2)*si+(g.h+2)*co-1e-6);
 }
});
test('Giros de 90 graus completam uma volta, as inversões são independentes por arte e persistem',()=>{
 const p=example(),item=p.arts[0];
 item.angle=52;item.flipX=true;item.flipY=false;
 for(let i=0;i<4;i++)Object.assign(item,ctx.quarterTurn(item,-90));
 assert.equal(item.angle,52);assert.equal(item.fitRotated,true);
 const restored=readSaved({matriz:3,project:p});
 assert.equal(restored.arts[0].flipX,true);
 assert.equal(restored.arts[0].flipY,false);
 assert.equal(restored.arts[1].flipX,undefined);
 for(const key of ['flipX','flipY','fitRotated']){
  const v=item[key];item[key]='sim';assert.throws(()=>readSaved({matriz:3,project:p}));item[key]=v;
 }
});
function project(qtys, extra = {}) {
  const p = example();
  p.arts = qtys.map((qty, i) => ({ ...p.arts[i % p.arts.length], qty }));
  return Object.assign(p, extra);
}
function pages(grid) {
  return Array.from({ length: grid.pages }, (_, i) => Array.from(grid.cells(i)));
}
function roundTrip(p, matriz = 2) {
  return readSaved(JSON.parse(JSON.stringify({ matriz, project: p })));
}

test('A4 mantém os 50 círculos e as posições do modelo impresso', () => {
  const p = example();
  assert.match(p.arts[0].file, /hortelã/i);
  assert.match(p.arts[1].file, /café/i);
  const g = layout(p);
  assert.equal(g.error, '');
  assert.deepEqual([g.width, g.height, g.w, g.h, g.cols, g.rows, g.per, g.pages],
    [210, 297, 28.28, 28.28, 5, 10, 50, 1]);
  const [cells] = pages(g);
  assert.equal(cells.length, 50);
  cells.forEach((cell, i) => {
    assert.equal(cell.id, i < 25 ? 0 : 1);
    near(cell.x, 9.34 + 40.76 * (i % 5));
    near(cell.y, 3.5 + 29.08 * Math.floor(i / 5));
    near(cell.w, 28.28);
    near(cell.h, 28.28);
  });
});

test('A ordem e as quantidades são iguais nas páginas completas e parciais', () => {
  for (const qtys of [[30, 20], [0, 50], [49, 0, 1], [50, 0], [51, 0, 1],
    [0, 0, 75, 26, 0], [1, 120, 14], [17, 17, 16], [0, 1, 0], [100, 100]]) {
    const g = layout(project(qtys));
    const expected = qtys.flatMap((qty, id) => Array(qty).fill(id));
    const sheets = pages(g);
    assert.equal(g.error, '');
    assert.equal(g.total, expected.length);
    assert.equal(g.pages, Math.ceil(expected.length / 50));
    assert.deepEqual(sheets.flat().map(c => c.id), expected);
    sheets.forEach((sheet, i) => {
      assert.equal(sheet.length, Math.min(50, g.total - 50 * i));
      near(sheet[0].x, 9.34);
      near(sheet[0].y, 3.5);
    });
  }
});

test('A divisão igual usa cada posição uma única vez, inclusive quando sobra uma', () => {
  for (const total of [1, 2, 17, 49, 50, 51, 100]) {
    for (let n = 1; n <= 12; n++) {
      const qtys = Array.from({ length: n }, (_, i) => portion(total, n, i));
      assert.ok(qtys.every(q => Number.isInteger(q) && q >= 0));
      assert.equal(qtys.reduce((a, b) => a + b), total);
      assert.ok(Math.max(...qtys) - Math.min(...qtys) <= 1);
      assert.ok(qtys.every((q, i) => !i || q <= qtys[i - 1]));
    }
  }
});

test('Os erros impedem exportar uma grade vazia, impossível ou acima do limite', () => {
  const empty = layout(project([0, 0]));
  assert.ok(empty.error);
  assert.equal(empty.pages, 0);
  assert.equal(empty.cells(0).length, 0);
  assert.ok(layout(project([50], { w: 350 })).error);
  assert.ok(layout(project([50], { grid: 'manual', cols: 6, rows: 10 })).error);
  assert.ok(layout(project([50], { grid: 'manual', cols: 5, rows: 11 })).error);
  const one = { grid: 'manual', cols: 1, rows: 1 };
  assert.equal(layout(project([250], one)).error, '');
  assert.ok(layout(project([251], one)).error);
});

test('Orientação, formatos e margens não deslocam as artes para fora do papel', () => {
  for (const size of ['A3', 'A4', 'A5', 'Carta', 'custom']) {
    for (const orientation of ['portrait', 'landscape']) {
      for (const shape of ['circle', 'oval', 'rect']) {
        const p = project([23, 0, 87], { size, orientation, shape, pw: 145, ph: 180,
          mx: 7, my: 5, gx: 2, gy: 1, w: 32, h: 16, radius: 19 });
        const g = layout(p);
        assert.equal(g.error, '');
        assert.equal(g.width > g.height, orientation === 'landscape');
        assert.equal(g.h, shape === 'circle' ? 32 : 16);
        assert.ok(g.radius <= Math.min(g.w, g.h) / 2);
        for (const cell of pages(g).flat()) {
          assert.ok(cell.x + 1e-6 >= p.mx && cell.y + 1e-6 >= p.my);
          assert.ok(cell.x + cell.w <= g.width - p.mx + 1e-6);
          assert.ok(cell.y + cell.h <= g.height - p.my + 1e-6);
        }
      }
    }
  }
});

test('Projetos antigos abrem com uma arte e mantêm suas quantidades', () => {
  const old = roundTrip(initial, 1);
  assert.equal(old.active, 0);
  assert.equal(old.arts.length, 1);
  assert.equal(old.arts[0].qty, 50);
  assert.equal(old.arts[0].src, initial.src);
  assert.equal(roundTrip({ ...initial, full: false, total: 137 }, 1).arts[0].qty, 137);
  assert.equal(roundTrip({ ...initial, grid: 'manual', rows: 3, cols: 4 }, 1).arts[0].qty, 12);
});

test('O projeto preserva os ajustes e a seleção de cada arte ao reabrir', () => {
  const p = project([20, 0, 30], { active: 2 });
  Object.assign(p.arts[2], { angle: -37, scale: 61, dx: 3.5, dy: -1.28, remove: false });
  const copy = roundTrip(p);
  assert.deepEqual(JSON.parse(JSON.stringify(copy)), JSON.parse(JSON.stringify(p)));
  assert.notEqual(copy.arts[0], copy.arts[2]);
});

test('A importação rejeita versões, quantidades, referências e seleções inválidas', () => {
  assert.throws(() => roundTrip(example(), 99));
  for (const p of [project([]), project([1, -1]), project([2.5]), project(['8']),
    project([10001]), project([1], { active: 1 }), project([5], { shape: 'unknown' }),
    project([5], { bg: 'invalid' }), project([5], { w: 0 })]) assert.throws(() => roundTrip(p));
  for (const src of ['https://example.org/image.jpg', '../imagem.png', 'data:text/plain;base64,QQ==']) {
    const p = example();
    p.arts[0].src = src;
    assert.throws(() => roundTrip(p));
  }
});

// Simulação da codificação JPEG do navegador. Verifica o contêiner PDF e as
// referências binárias, sem tentar renderizar os pixels das imagens simuladas.
function fakeCanvas(color) {
  return {
    width: 10, height: 10,
    toBlob(done, type) {
      assert.equal(type, 'image/jpeg');
      done(new Blob([Uint8Array.from([255, 216, color, 255, 217])], { type }));
    }
  };
}
function checkOffsets(text) {
  const index = Number(text.match(/startxref\s+(\d+)\s+%%EOF/)[1]);
  const lines = text.slice(index).split('\n');
  assert.equal(lines[0], 'xref');
  const length = Number(lines[1].split(' ')[1]);
  for (let i = 1; i < length; i++) {
    const offset = Number(lines[i + 2].slice(0, 10));
    assert.ok(text.startsWith(i + ' 0 obj\n', offset));
  }
}
test('O PDF usa a arte certa em cada posição e reutiliza os dois objetos', async () => {
  for (const qtys of [[25, 25], [30, 20], [52, 61]]) {
    const g = layout(project(qtys));
    const blob = await makePDF({ width: g.width, height: g.height, pages: pages(g),
      line: 0.05, dash: true, artworks: new Map([[0, fakeCanvas(1)], [1, fakeCanvas(2)]]) });
    assert.equal(blob.type, 'application/pdf');
    const data = Buffer.from(await blob.arrayBuffer()).toString('latin1');
    assert.ok(data.startsWith('%PDF-'));
    checkOffsets(data);
    assert.equal((data.match(/\/Subtype \/Image\b/g) || []).length, 2);
    assert.equal((data.match(/\/Type \/Page\b/g) || []).length, g.pages);
    assert.equal((data.match(/ h S\n/g) || []).length, g.total);
    assert.ok(data.includes('/PrintScaling /None'));
    assert.ok(data.includes('/MediaBox [0 0 595.27559 841.88976]'));
    const draws = [...data.matchAll(/\/Im(\d+) Do Q/g)].map(m => m[1]);
    assert.notEqual(draws[0], draws[qtys[0]]);
    assert.deepEqual(draws, [...Array(qtys[0]).fill(draws[0]), ...Array(qtys[1]).fill(draws[qtys[0]])]);
  }
});

test('O PDF ignora artes zeradas e rejeita referências ausentes', async () => {
  const g = layout(project([0, 50]));
  const args = { width: g.width, height: g.height, pages: pages(g), line: 0 };
  await assert.rejects(makePDF({ ...args, artworks: new Map() }));
  const data = await (await makePDF({ ...args, artworks: new Map([[1, fakeCanvas(5)]]) })).text();
  assert.equal((data.match(/\/Subtype \/Image\b/g) || []).length, 1);
  assert.equal((data.match(/ Do Q\n/g) || []).length, 50);
  assert.ok(!data.includes(' h S\n'));
});
