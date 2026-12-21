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

test('Estrelas acompanham só o backup geral, preservando a leitura dos arquivos anteriores',async()=>{
  const p=env.blankProject(), backup=archive.builder();
  backup.add(record(p),'',true);
  backup.add(record(p),'',false);
  const file=backup.finish(), raw=JSON.parse(await file.text());
  assert.equal(raw.matrizBackup,1);
  assert.equal(raw.projetos[0].favorite,true);
  assert.ok(!('favorite' in raw.projetos[0].project));
  const [star,old]=await archive.read(file,ignore);
  assert.equal(star.favorite,true);
  assert.ok(!old.favorite && !('favorite' in old.project));
  raw.projetos[1].favorite='false';
  assert.ok(!(await archive.read(json(raw),ignore))[1].favorite);
});

// Apenas as operações usadas pela biblioteca. As transações executam na ordem
// do pedido e cada leitura devolve uma cópia, como no IndexedDB.
function memoryDB(){
  const tables={list:new Map(),data:new Map(),settings:new Map()};
  return {...tables,transaction(names){
    const operations=[];
    const tx={objectStore(name){
      assert.ok(names.includes(name));
      const items=tables[name];
      function request(get){
        const req={};
        operations.push(()=>{req.result=structuredClone(get());req.onsuccess?.()});
        return req;
      }
      return {
        get:k=>request(()=>items.get(k)),getAll:()=>request(()=>[...items.values()]),
        put:(v,k)=>request(()=>{items.set(k,v)}),delete:k=>request(()=>items.delete(k)),
        add:(v,k)=>request(()=>{assert.ok(!items.has(k));items.set(k,v)}),
        openCursor(range){
          const req={}, entries=[...items].filter(([id])=>!range||id.startsWith('draft:'));
          function next(){
            operations.push(()=>{
              const row=entries.shift();
              req.result=row&&{key:row[0],value:structuredClone(row[1]),continue:next};
              req.onsuccess();
            });
          }
          next();return req;
        }
      };
    }};
    queueMicrotask(()=>{while(operations.length)operations.shift()();tx.oncomplete()});
    return tx;
  }};
}

async function libraryTab(db){
  const nodes=new Map(), warnings=[];
  const node=()=>({
    attrs:{},dataset:{},children:[],value:'',
    setAttribute(k,v){this.attrs[k]=v},getAttribute(k){return this.attrs[k]},removeAttribute(k){delete this.attrs[k]},
    append(c){this.children.push(c)},replaceChildren(){this.children=[]},focus(){this.focused=true},
    showModal(){this.open=true},close(){this.open=false}
  });
  function $(key){if(!nodes.has(key))nodes.set(key,node());return nodes.get(key)}
  const dialog=$('dialog'),rows=$('.lib-rows');
  dialog.querySelector=$;dialog.querySelectorAll=()=>[];
  const document={body:node(),addEventListener:ignore,createElement(type){
    if(type==='dialog')return dialog;
    const buttons=[node(),node(),node(),node()],small=[node(),node()],title=node();
    return {...node(),buttons,title,querySelectorAll:q=>q==='button'?buttons:small,
      querySelector:q=>q==='.lib-star'?buttons[1]:q==='strong'?title:node()};
  }};
  const state=vm.createContext({
    $,Blob,URL,setTimeout,clearTimeout,location:new URL('https://example.org/'),document,
    icons:{download:'',upload:''},window:{addEventListener:ignore},Welcome:{firstVisit:ignore},
    indexedDB:{open(){const req={result:db};queueMicrotask(()=>req.onsuccess());return req}},
    IDBKeyRange:{bound:()=>true},decode:async()=>({}),ready:()=>false,
    activateProject:async p=>{state.s=p;return true},
    notify:m=>warnings.push(m),download:file=>{state.backup=file}
  });
  for(const f of ['samples','layers','engine','library'])
    vm.runInContext(fs.readFileSync('dist/'+f+'.js','utf8'),state);
  const lib=vm.runInContext('Library',state);
  lib.init();
  await new Promise(resolve=>setImmediate(resolve));
  const open=async()=>{dialog.close();await $('library').onclick()};
  const save=async name=>{state.s={...state.s,name};lib.mark();await open()};
  return {lib,state,$,rows,open,save,warnings,star:i=>rows.children[i].buttons[1]};
}

test('Atualização espera o salvamento, recusa alterações concorrentes e erros de armazenamento',async()=>{
 const db=memoryDB(), {lib,state}=await libraryTab(db);
 await lib.start({...env.blankProject(),name:'Versão A'});
 state.s.name='Versão B';lib.mark();
 const checking=lib.prepareReload();
 state.s.name='Versão C';lib.mark();
 assert.equal(await checking,false);
 assert.equal(await lib.prepareReload(),true);
 assert.equal(db.list.get(db.settings.get('recent')).name,'Versão C');
 const save=db.transaction;
 db.transaction=()=>{throw Error('sem espaço')};
 state.s.name='Versão D';lib.mark();
 assert.equal(await lib.prepareReload(),false);
 db.transaction=save;
 assert.equal(await lib.prepareReload(),true);
 assert.equal(db.list.get(db.settings.get('recent')).name,'Versão D');
});

test('A biblioteca filtra pela estrela e pelo nome sem acentos, com ordem cronológica ou natural',async()=>{
  const db=memoryDB(), {lib,$,rows,star,open}=await libraryTab(db);
  let updated=0;
  for(const name of ['Açaí 10','Bolo','Açaí 2']){
    await lib.start({...env.blankProject(),name});
    db.list.get(db.settings.get('recent')).updated=++updated;
  }
  await open();
  const names=()=>rows.children.map(card=>card.title.textContent);
  assert.deepEqual(names(),['Açaí 2','Bolo','Açaí 10']);
  assert.equal(star(0).getAttribute('aria-label'),'Favorito · Açaí 2');
  await star(0).onclick();
  assert.equal(star(0).getAttribute('aria-pressed'),'true');
  assert.equal(star(0).focused,true);
  $('librarySort').value='name';$('librarySort').onchange();
  assert.deepEqual(names(),['Açaí 2','Açaí 10','Bolo']);
  $('libraryFilter').value='   ACAI ';$('libraryFilter').oninput();
  assert.deepEqual(names(),['Açaí 2','Açaí 10']);
  $('libraryFavorites').onclick();
  assert.deepEqual(names(),['Açaí 2']);
  await star(0).onclick();
  assert.deepEqual(names(),[]);
  assert.equal($('libraryFavorites').focused,true);
  $('libraryFavorites').onclick();
  assert.deepEqual(names(),['Açaí 2','Açaí 10']);
});

test('Uma estrela em outra aba sobrevive ao próximo salvamento sem forçar cópia e sem sobrescrever revisões',async()=>{
  const db=memoryDB(), first=await libraryTab(db);
  await first.lib.start({...env.blankProject(),name:'Chá'});
  const second=await libraryTab(db), id=db.settings.get('recent'), original=copy(db.list.get(id));
  await first.open();await second.open();
  await first.star(0).onclick();
  await second.star(0).onclick(); // a segunda aba ainda mostrava a estrela vazia
  assert.deepEqual(db.list.get(id),{...original,favorite:true});
  assert.ok(!('favorite' in db.data.get(id).project));
  await second.save('Chá verde');
  assert.equal(db.data.size,1);
  assert.equal(db.list.get(id).favorite,true);
  await first.star(0).onclick(); // o nome e a versão mudaram enquanto a lista estava aberta
  assert.match(first.$('.lib-message').textContent,/outra aba/);
  assert.equal(db.list.get(id).name,'Chá verde');
  assert.equal(db.list.get(id).favorite,true);
  await first.save('Chá branco');
  assert.equal(db.data.size,2);
  assert.deepEqual([...db.list.values()].map(x=>x.name),['Chá verde','Chá branco']);
  assert.ok([...db.list.values()].every(x=>x.favorite));
});

test('Backup completo e restauração como cópia preservam favoritos sem expor a preferência no projeto',async()=>{
  const db=memoryDB(), {lib,state,$,star,open}=await libraryTab(db);
  await lib.start({...env.blankProject(),name:'Festa'});
  await open();
  const recent=db.settings.get('recent');
  await star(0).onclick();
  await $('libraryExport').onclick();
  assert.equal(JSON.parse(await state.backup.text()).projetos[0].favorite,true);
  await lib.restoreBackup(state.backup);
  assert.equal(db.settings.get('recent'),recent);
  assert.deepEqual([...db.list.values()].map(x=>[x.name,x.favorite]),[['Festa',true],['Festa (2)',true]]);
  assert.ok([...db.data.values()].every(x=>!('favorite' in x.project)));
});
