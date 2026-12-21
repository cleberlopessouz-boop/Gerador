'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm');
const env = vm.createContext({Blob,decode:async src => {
  if (src.endsWith('invalida')) throw Error('Imagem ilegível');
}});
for (const file of ['samples','layers','engine','library'])
  vm.runInContext(fs.readFileSync('dist/'+file+'.js','utf8'),env);
const archive = vm.runInContext('LibraryArchive',env);
const json = value => new Blob([JSON.stringify(value)],{type:'application/json'});
const record = project => ({matriz:3,project});
const copy = value => JSON.parse(JSON.stringify(value));
const ignore = () => {};

test('Um backup reúne os projetos, a posição inicial, as artes e as camadas editáveis',async () => {
  const project = env.blankProject(), sample = env.example();
  project.name = 'Café da manhã';
  project.skip = 7;
  const src = project.arts[0].src;
  project.arts[0].layers = [{type:'image',file:'Código.png',src,hidden:false,size:10,
    angle:0,x:0,y:0,qrText:'https://exemplo.com'}];
  const backup = archive.builder();
  assert.equal(backup.add(record(project),src),1);
  assert.equal(backup.add(record(sample),''),2);
  const file = backup.finish();
  assert.equal(file.type,'application/json');
  const progress = [];
  const entries = await archive.read(file,(i,n) => progress.push([i,n]));
  assert.deepEqual(progress,[[1,2],[2,2]]);
  assert.deepEqual(copy(entries),copy([{project,thumb:src},{project:sample,thumb:''}]));
});

test('Falha de leitura de um projeto ou imagem invalida o conjunto antes de restaurar',async () => {
  const original = env.example();
  const badSource = copy(original);
  badSource.arts[0].src = 'data:image/png;base64,invalida';
  for (const data of [
    record(original),{matrizBackup:2,projetos:[record(original)]},
    {matrizBackup:1,projetos:[]},
    {matrizBackup:1,projetos:[record(original),record({...original,active:500})]},
    {matrizBackup:1,projetos:[record(original),record(badSource)]}
  ]) await assert.rejects(archive.read(json(data),ignore));
  await assert.rejects(archive.read(new Blob(['{']),ignore));
});

test('IDs do arquivo e miniaturas externas não são importados e os nomes repetidos ganham sufixo',async () => {
  const entry = {...record(env.blankProject()),id:'externo',thumb:'https://exemplo.com/logo.png'};
  const [restored] = await archive.read(json({matrizBackup:1,projetos:[entry]}),ignore);
  assert.equal(restored.thumb,'');
  assert.equal(restored.id,undefined);
  const used = new Set(['Pote']);
  assert.equal(archive.copyName('Pote',used),'Pote (2)');
  assert.equal(archive.copyName('Pote',used),'Pote (3)');
  const full = 'a'.repeat(60);
  assert.equal(archive.copyName(full,used),full);
  assert.equal(archive.copyName(full,used),'a'.repeat(56)+' (2)');
});
