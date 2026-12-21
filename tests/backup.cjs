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
              req.result=row&&{key:row[0],value:structuredClone(row[1]),delete:()=>items.delete(row[0]),continue:next};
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
  const nodes=new Map(), warnings=[], confirmations=[];
  const node=()=>({
    attrs:{},dataset:{},children:[],value:'',
    setAttribute(k,v){this.attrs[k]=v},getAttribute(k){return this.attrs[k]},removeAttribute(k){delete this.attrs[k]},
    append(c){this.children.push(c)},replaceChildren(){this.children=[]},focus(){this.focused=true},select(){this.selected=true},
    showModal(){this.open=true},close(){this.open=false}
  });
  function $(key){if(!nodes.has(key))nodes.set(key,node());return nodes.get(key)}
  const dialog=$('dialog'),rows=$('.lib-rows');
  dialog.querySelector=$;dialog.querySelectorAll=()=>[];
  const document={body:node(),addEventListener:ignore,createElement(type){
    if(type==='dialog')return dialog.id?$('libraryTemplate'):dialog;
    const buttons=[node(),node(),node(),node()],small=[node(),node()],title=node(),check=node(),model=node();
    return {...node(),buttons,title,check,model,querySelectorAll:q=>q.startsWith('button')?buttons:small,
      querySelector:q=>q==='.lib-star'?buttons[1]:q==='.lib-use'?model:q==='strong'?title:q==='input'?check:node()};
  }};
  const state=vm.createContext({
    $,Blob,URL,setTimeout,clearTimeout,location:new URL('https://example.org/'),document,
    icons:{download:'',upload:''},window:{addEventListener:ignore},Welcome:{firstVisit:ignore},
    indexedDB:{open(){const req={result:db};queueMicrotask(()=>req.onsuccess());return req}},
    IDBKeyRange:{bound:()=>true},decode:async()=>({}),ready:()=>false,
    confirm:text=>{confirmations.push(text);return state.approve===true},
    activateProject:async p=>{state.s=p;return true},
    notify:m=>warnings.push(m),download:(file,name)=>{state.backup=file;state.filename=name}
  });
  for(const f of ['samples','qr','codes','layers','engine','batch','library'])
    vm.runInContext(fs.readFileSync('dist/'+f+'.js','utf8'),state);
  const lib=vm.runInContext('Library',state);
  lib.init();
  await new Promise(resolve=>setImmediate(resolve));
  const open=async()=>{dialog.close();await $('library').onclick()};
  const save=async name=>{state.s={...state.s,name};lib.mark();await open()};
  const card = name => rows.children.find(c=>c.title.textContent===name);
  const trash = () => $('libraryTrash').onclick();
  const active = () => $('libraryActive').onclick();
  const mark=(name,value=true)=>{const {check}=card(name);check.checked=value;check.onchange()};
  const search=text=>{$('libraryFilter').value=text;$('libraryFilter').oninput()};
  return {lib,state,$,rows,open,save,warnings,star:i=>rows.children[i].buttons[1],card,trash,active,confirmations,mark,search};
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

test('Usar favorito como modelo cria pedido independente com medidas, camadas e uma folha limpa',async()=>{
  const db=memoryDB(), {lib,$,state,star,open,card,save}=await libraryTab(db);
  const original={...env.example(),name:'Kit festa',w:35,h:35,shiftX:-2,shiftY:1,omit:[0,3],slotCols:4,slotRows:8};
  original.arts[0].layers=[{type:'text',text:'Festa',x:0,y:0,size:4,angle:0,radius:10,arc:'straight',bold:true,color:'#010101',hidden:false}];
  await lib.start(original);
  const id=db.settings.get('recent'), saved=copy(db.data.get(id));
  await open();
  assert.ok(!card('Kit festa').innerHTML.includes('Usar como modelo'));
  await star(0).onclick();
  $('libraryFavorites').onclick();
  const button=card('Kit festa').model;
  assert.equal(button.getAttribute('aria-label'),'Usar como modelo · Kit festa');
  await button.onclick();
  assert.equal($('libraryTemplate').open,true);
  assert.equal($('libraryOrderName').value,'Novo pedido');
  assert.equal($('libraryListNote').hidden,true);
  assert.equal($('libraryOneEach').checked,true);
  $('libraryOrderBack').onclick();
  assert.equal(db.list.size,1);
  await button.onclick();
  $('libraryOrderName').value='  Aniversário  ';
  await $('libraryOrder').onsubmit({preventDefault:ignore});
  const nextId=db.settings.get('recent');
  assert.notEqual(nextId,id);
  assert.equal(db.list.size,2);
  assert.equal(db.list.get(id).favorite,true);
  assert.ok(!db.list.get(nextId).favorite);
  const expected=copy(saved.project);
  Object.assign(expected,{name:'Aniversário',shiftX:0,shiftY:0});
  for(const k of ['omit','slotCols','slotRows'])delete expected[k];
  expected.arts.forEach(a=>a.qty=1);
  assert.deepEqual(copy(state.s),expected);
  assert.deepEqual(copy(db.data.get(nextId).project),expected);
  state.s.arts[0].layers[0].text='Outra festa';
  await save('Aniversário');
  assert.deepEqual(copy(db.data.get(id)),saved);
});

test('Modelo pode manter as quantidades sem aproveitar o início usado. Duplicar continua exato',async()=>{
  const db=memoryDB(), {lib,$,state,star,open,card}=await libraryTab(db);
  await lib.start({...env.example(),name:'Novo pedido',skip:2,shiftX:3});
  const quantities=state.s.arts.map(a=>a.qty);
  await open();await star(0).onclick();
  await card('Novo pedido').model.onclick();
  assert.equal($('libraryOrderName').value,'Novo pedido (2)');
  $('libraryOneEach').checked=false;
  await $('libraryOrder').onsubmit({preventDefault:ignore});
  assert.equal(state.s.skip,0);
  assert.deepEqual(copy(state.s.arts.map(a=>a.qty)),copy(quantities));
  await open();
  await card('Novo pedido').buttons[2].onclick();
  assert.equal(state.s.name,'Cópia de Novo pedido');
  assert.equal(state.s.skip,2);
  assert.equal(state.s.shiftX,3);
});

test('Modelo de lista substitui registros e quantidades por exemplos válidos para texto, QR, EAN e Code 128',async()=>{
  const db=memoryDB(), {lib,$,state,star,open,card}=await libraryTab(db);
  const p={...env.blankProject(),name:'Encomenda',flow:'stack',batch:{
    fields:['Cliente','Produto','Link'],rows:[
      {values:['NOME_PRIVADO','1234567890128','LINK_PRIVADO'],qty:4},
      {values:['OUTRO_NOME','4006381333931','OUTRO_LINK'],qty:5}
    ]}};
  const art=p.arts[0];
  art.qty=9;
  const codes=vm.runInContext('Codes',state),grid={w:32,h:32,shape:'circle'};
  art.layers=[
    {type:'text',text:'Olá {Cliente}',x:0,y:0,size:4,angle:0,radius:10,arc:'straight',bold:true,color:'#010101',hidden:false},
    codes.create('qr',grid,'','Link'),codes.create('ean13',grid,'','Produto'),
    codes.create('code128',grid,'','Cliente'),codes.create('qr',grid,'Fixo')
  ];
  await lib.start(p);
  const id=db.settings.get('recent');
  await open();await star(0).onclick();await card(p.name).model.onclick();
  assert.equal($('libraryListNote').hidden,false);
  assert.equal($('libraryQuantity').hidden,true);
  await $('libraryOrder').onsubmit({preventDefault:ignore});
  assert.equal(state.s.arts[0].qty,1);
  assert.deepEqual(copy(state.s.batch),{fields:p.batch.fields,rows:[{values:['Exemplo 1','0000000000000','Exemplo 3'],qty:1}]});
  assert.deepEqual(copy(state.s.arts[0].layers),copy(art.layers));
  assert.equal(state.s.flow,'stack');
  const saved=db.data.get(db.settings.get('recent'));
  assert.doesNotMatch(JSON.stringify(saved),/PRIVADO|OUTRO_|1234567890128|4006381333931/);
  assert.doesNotThrow(()=>state.readSaved(saved));
  assert.deepEqual(copy(db.data.get(id).project.batch),copy(p.batch));
});

test('Atualização ou remoção da estrela em outra aba cancela o uso do modelo',async()=>{
  for(const edit of [false,true]){
    const db=memoryDB(), first=await libraryTab(db);
    await first.lib.start({...env.blankProject(),name:'Modelo'});
    await first.open();await first.star(0).onclick();
    const other=await libraryTab(db);
    await first.card('Modelo').model.onclick();
    if(edit)await other.save('Alterado');
    else {await other.open();await other.star(0).onclick()}
    await first.$('libraryOrder').onsubmit({preventDefault:ignore});
    assert.equal(db.list.size,1);
    assert.equal(first.$('dialog').open,true);
    assert.match(first.$('.lib-message').textContent,/outra aba/);
  }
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

test('A lixeira conserva dados, data de edição e estrela, sem reabrir o excluído nem expor seu conteúdo no backup',async()=>{
  const db=memoryDB(), t=await libraryTab(db), {lib,state,card,star,$}=t;
  await lib.start({...env.blankProject(),name:'Visível'});
  await lib.start({...env.example(),name:'Café da manhã'});
  const id=db.settings.get('recent'), initial=structuredClone(db.data.get(id)), updated=db.list.get(id).updated;
  await t.open();
  const row=card('Café da manhã');
  await star(t.rows.children.indexOf(row)).onclick();
  assert.equal($('libraryActive').textContent,'Ativos (2)');
  assert.equal($('libraryTrash').textContent,'Lixeira (0)');
  const discard=card('Café da manhã').buttons[3];
  assert.equal(discard.getAttribute('aria-label'),'Mover para a lixeira Café da manhã');
  await discard.onclick();
  assert.equal(db.list.get(id).trash,undefined);
  assert.equal(db.settings.get('recent'),id);
  state.approve=true;
  await discard.onclick();
  assert.match(t.confirmations.at(-1),/Café da manhã/);
  assert.equal(db.settings.has('recent'),false);
  assert.ok(db.list.get(id).trash);
  assert.deepEqual(structuredClone(db.data.get(id)),initial);
  assert.equal(state.s.name,env.example().name);
  assert.equal(card('Café da manhã'),undefined);
  assert.equal($('libraryTrash').textContent,'Lixeira (1)');
  await $('libraryExport').onclick();
  assert.deepEqual(JSON.parse(await state.backup.text()).projetos.map(item=>item.project.name),['Visível']);
  db.settings.set('recent',id); // Referência antiga registrada por outra aba.
  const other=await libraryTab(db);
  assert.equal(other.state.s,undefined);
  await t.trash();
  assert.equal($('libraryTools').hidden,true);
  assert.equal($('libraryFavorites').hidden,true);
  assert.equal($('libraryTrash').getAttribute('aria-pressed'),'true');
  $('libraryFilter').value='inexistente';$('libraryFilter').oninput();
  assert.equal(t.rows.children.length,0);
  $('libraryFilter').value='cafe';$('libraryFilter').oninput();
  assert.equal(t.rows.children.length,1);
  const recover=card('Café da manhã').buttons[0];
  assert.equal(recover.getAttribute('aria-label'),'Restaurar Café da manhã');
  await recover.onclick();
  assert.equal(db.settings.has('recent'),false);
  assert.equal(db.list.get(id).favorite,true);
  assert.equal(db.list.get(id).updated,updated);
  assert.equal(db.list.get(id).trash,undefined);
  assert.deepEqual(structuredClone(db.data.get(id)),initial);
  assert.equal($('libraryTrash').textContent,'Lixeira (0)');
  await t.active();
  $('libraryFavorites').onclick();
  assert.deepEqual(t.rows.children.map(c=>c.title.textContent),['Café da manhã']);
  await card('Café da manhã').buttons[0].onclick();
  assert.equal(state.s.name,'Café da manhã');
  assert.equal(db.settings.get('recent'),id);
});

test('Excluir de vez requer confirmação do item atual e recusa uma versão obsoleta da lixeira',async()=>{
  const db=memoryDB(), first=await libraryTab(db);
  await first.lib.start({...env.blankProject(),name:'Teste'});
  first.state.approve=true;
  await first.open();
  await first.card('Teste').buttons[3].onclick();
  assert.equal(db.data.size,1);
  await first.$('libraryExport').onclick();
  assert.equal(first.state.backup,undefined);
  assert.match(first.$('.lib-message').textContent,/Nenhum projeto ativo/);
  await first.trash();
  const other=await libraryTab(db);
  await other.open();await other.trash();
  const purge=other.card('Teste').buttons[1];
  assert.equal(purge.getAttribute('aria-label'),'Excluir de vez Teste');
  await purge.onclick();
  assert.match(other.confirmations[0],/Excluir definitivamente “Teste”/);
  assert.equal(db.data.size,1);
  await first.card('Teste').buttons[0].onclick();
  await first.active();
  await first.card('Teste').buttons[3].onclick();
  other.state.approve=true;
  await purge.onclick();
  assert.match(other.$('.lib-message').textContent,/outra aba/);
  assert.equal(db.data.size,1);
  await other.card('Teste').buttons[1].onclick();
  assert.equal(db.list.size,0);assert.equal(db.data.size,0);
  assert.equal(other.$('libraryTrash').textContent,'Lixeira (0)');
});

test('Uma aba com projeto descartado salva novas alterações em outra cópia e ignora ações obsoletas',async()=>{
  const db=memoryDB(), first=await libraryTab(db);
  await first.lib.start({...env.example(),name:'Festa'});
  const id=db.settings.get('recent'), second=await libraryTab(db);
  await first.open();await second.open();
  const active=second.card('Festa').buttons;
  first.state.approve=true;
  await first.card('Festa').buttons[3].onclick();
  for(const action of active.slice(0,3)){
    await action.onclick();
    assert.match(second.$('.lib-message').textContent,/outra aba/);
    assert.equal(db.list.size,1);
  }
  await second.save('Festa 2');
  const copy=db.settings.get('recent');
  assert.notEqual(copy,id);
  assert.ok(db.list.get(id).trash);
  assert.equal(db.data.get(id).project.name,'Festa');
  assert.equal(db.data.get(copy).project.name,'Festa 2');
  assert.equal(db.list.get(copy).trash,undefined);
  assert.ok(second.warnings.some(x=>x.includes('cópia')));
  await first.trash();
  await first.card('Festa').buttons[0].onclick();
  assert.equal(db.settings.get('recent'),copy);
  const third=await libraryTab(db);
  assert.equal(third.state.s.name,'Festa 2');
});

test('Uma cópia de emergência já salva e movida para a lixeira não ressuscita ao reabrir',async()=>{
  const db=memoryDB(), first=await libraryTab(db);
  await first.lib.start({...env.blankProject(),name:'Escola'});
  const id=db.settings.get('recent'), {version,writer,updated}=db.list.get(id);
  await first.open();
  first.state.approve=true;
  await first.card('Escola').buttons[3].onclick();
  db.settings.set('draft:old',{slot:{id,version},version,writer,updated,data:db.data.get(id).project,thumb:''});
  const next=await libraryTab(db);
  assert.equal(db.list.size,1);
  assert.equal(db.settings.has('draft:old'),false);
  assert.equal(db.settings.has('recent'),false);
  assert.equal(next.state.s,undefined);
});

test('Falha ao salvar o projeto aberto impede o descarte de suas alterações pendentes',async()=>{
  const db=memoryDB(), t=await libraryTab(db);
  await t.lib.start({...env.example(),name:'Festa'});
  await t.open();
  const id=db.settings.get('recent'), write=db.transaction;
  db.transaction=(names,mode)=>{
    if(mode==='readwrite'&&names.includes('data'))throw Object.assign(Error(),{name:'QuotaExceededError'});
    return write(names,mode);
  };
  t.state.approve=true;
  await t.save('Festa nova');
  db.transaction=write;
  await t.card('Festa').buttons[3].onclick();
  assert.match(t.$('.lib-message').textContent,/pendentes/);
  assert.equal(t.state.s.name,'Festa nova');
  assert.equal(db.list.get(id).trash,undefined);
  assert.equal(await t.lib.prepareReload(),true);
  assert.equal(db.data.get(id).project.name,'Festa nova');
});

test('Excluir de vez remove o rascunho idêntico sem apagar o trabalho mais novo de outra aba',async()=>{
  for (const newer of [false,true]) {
    const db=memoryDB(), t=await libraryTab(db);
    await t.lib.start({...env.example(),name:'Escola'});
    t.state.approve=true;
    const id=db.settings.get('recent'), {version,writer,updated}=db.list.get(id);
    await t.open();
    await t.card('Escola').buttons[3].onclick();
    await t.trash();
    const draft='draft:'+writer, data={...db.data.get(id).project,name:newer?'Escola 2':'Escola'};
    db.settings.set(draft,{slot:{id,version},version:newer?version+'-2':version,writer,updated,data,thumb:''});
    await t.card('Escola').buttons[1].onclick();
    assert.equal(db.settings.has(draft),newer);
    const next=await libraryTab(db);
    assert.equal(next.state.s?.name,newer?'Escola 2':undefined);
    assert.equal(db.list.size,Number(newer));
    assert.equal(db.data.has(id),false);
  }
});

test('Backup parcial mantém a seleção entre filtros e exporta somente os escolhidos, com favoritos',async()=>{
  const db=memoryDB(),t=await libraryTab(db),{$,state,card,mark,search}=t;
  for(const name of ['Chá 1','Chá 2','Café','Privado'])await t.lib.start({...env.blankProject(),name});
  const active=db.settings.get('recent');
  await t.open();
  await card('Café').buttons[1].onclick();
  $('libraryChoose').onclick();
  assert.equal($('libraryTitle').textContent,'Backup parcial');
  assert.equal($('libraryScopes').hidden,true);
  assert.equal($('libraryTools').hidden,true);
  assert.equal($('librarySelected').disabled,true);
  assert.equal($('libraryClear').disabled,true);
  assert.equal(card('Café').check.getAttribute('aria-label'),'Incluir Café no backup');
  await $('librarySelected').onclick();
  assert.equal(state.backup,undefined); // Uma seleção vazia nunca vira um backup de todos.
  mark('Café');
  search('cha');
  assert.equal($('libraryPickCount').textContent,'1 de 4 para o backup · 1 fora do filtro');
  $('libraryVisible').onclick();
  assert.equal($('librarySelected').textContent,'Baixar seleção (3)');
  assert.equal($('libraryVisible').textContent,'Desmarcar visíveis');
  assert.equal(card('Chá 2').check.checked,true);
  $('libraryVisible').onclick();
  assert.equal($('librarySelected').textContent,'Baixar seleção (1)');
  mark('Chá 1');search('');
  $('librarySort').value='name';$('librarySort').onchange();
  assert.equal(card('Chá 1').check.checked,true);assert.equal(card('Privado').check.checked,false);
  $('libraryFavorites').onclick();
  assert.equal($('libraryPickCount').textContent,'2 de 4 para o backup · 1 fora do filtro');
  assert.equal(card('Café').check.checked,true);
  search('não encontrado');assert.equal($('libraryVisible').disabled,true);
  assert.equal($('librarySelected').disabled,false);
  const get=db.data.get.bind(db.data),read=[];
  db.data.get=id=>{read.push(id);return get(id)};
  await $('librarySelected').onclick();
  assert.equal(read.length,2);assert.ok(!read.includes(active));
  assert.match(state.filename,/^Gerador-selecao-2-\d{4}-\d{2}-\d{2}\.matriz-backup\.json$/);
  const entries=await archive.read(state.backup,ignore);
  assert.deepEqual(Array.from(entries,e=>[e.project.name,!!e.favorite]),[['Chá 1',false],['Café',true]]);
  assert.doesNotMatch(await state.backup.text(),/Privado|Chá 2/);
  assert.equal(db.settings.get('recent'),active);
  const target=await libraryTab(memoryDB());
  await target.lib.restoreBackup(state.backup);
  assert.equal(target.rows.children.length,2);
  assert.equal(target.card('Café').buttons[1].getAttribute('aria-pressed'),'true');
  $('libraryClear').onclick();
  assert.equal($('librarySelected').disabled,true);
  assert.equal($('libraryPickCount').textContent,'0 de 4 para o backup');
});

test('Voltar ou reabrir cancela a seleção. O backup normal inclui todos os ativos, mesmo com filtro',async()=>{
  const db=memoryDB(),t=await libraryTab(db),{$,state}=t;
  for(const name of ['Azul','Amarelo','Rascunho'])await t.lib.start({...env.blankProject(),name});
  await t.open();state.approve=true;
  await t.card('Rascunho').buttons[3].onclick();
  $('libraryChoose').onclick();
  assert.equal(t.card('Rascunho'),undefined);
  $('libraryVisible').onclick();
  assert.equal($('librarySelected').textContent,'Baixar seleção (2)');
  t.search('azul');
  $('libraryBack').onclick();
  assert.equal($('libraryTools').hidden,false);assert.equal($('libraryPickEnd').hidden,true);
  await $('libraryExport').onclick();
  assert.equal($('libraryTitle').textContent,'Meus projetos');
  assert.deepEqual(JSON.parse(await state.backup.text()).projetos.map(r=>r.project.name),['Azul','Amarelo']);
  $('libraryChoose').onclick();t.mark('Azul');
  await t.open();
  assert.equal($('libraryTools').hidden,false);
  $('libraryChoose').onclick();
  assert.equal($('librarySelected').disabled,true);
  assert.equal(t.card('Azul').check.checked,false);
});

test('Se outra aba alterar, descartar ou apagar um marcado, a seleção exige revisão antes de baixar',async()=>{
  for(const change of ['editar','descartar','apagar']){
    const db=memoryDB(),t=await libraryTab(db),{$,state}=t;
    for(const name of ['Conservar','Alterado'])await t.lib.start({...env.blankProject(),name});
    const other=await libraryTab(db);
    await t.open();$('libraryChoose').onclick();$('libraryVisible').onclick();
    if(change==='editar')await other.save('Novo conteúdo');
    else{
      await other.open();other.state.approve=true;
      await other.card('Alterado').buttons[3].onclick();
      if(change==='apagar'){await other.trash();await other.card('Alterado').buttons[1].onclick()}
    }
    await $('librarySelected').onclick();
    assert.equal(state.backup,undefined);assert.match($('.lib-message').textContent,/Nada foi baixado/);
    assert.equal($('librarySelected').textContent,'Baixar seleção (1)');
    assert.equal(t.card('Conservar').check.checked,true);
    await $('librarySelected').onclick();
    assert.deepEqual(JSON.parse(await state.backup.text()).projetos.map(r=>r.project.name),['Conservar']);
  }
});

test('Quando o armazenamento falha, a edição pendente só entra se seu projeto estiver marcado e sai uma única vez',async()=>{
  const db=memoryDB(),t=await libraryTab(db),{$,state}=t;
  for(const name of ['Esse sim','Antigo'])await t.lib.start({...env.blankProject(),name});
  const write=db.transaction;
  db.transaction=(names,mode)=>{
    if(mode==='readwrite'&&names.includes('data'))throw Object.assign(Error(),{name:'QuotaExceededError'});
    return write(names,mode);
  };
  await t.save('Alteração privada');
  $('libraryChoose').onclick();
  t.mark('Esse sim');
  assert.doesNotMatch($('libraryPickCount').textContent,/Alteração privada/);
  await $('librarySelected').onclick();
  assert.deepEqual(JSON.parse(await state.backup.text()).projetos.map(r=>r.project.name),['Esse sim']);
  t.mark('Antigo');
  assert.match($('libraryPickCount').textContent,/Alteração privada/);
  await $('librarySelected').onclick();
  assert.deepEqual(JSON.parse(await state.backup.text()).projetos.map(r=>r.project.name),['Esse sim','Alteração privada']);
  assert.match($('.lib-message').textContent,/incluindo a edição pendente/);
  db.transaction=write;
  await $('librarySelected').onclick();
  assert.equal(t.card('Alteração privada').check.checked,true);
  assert.deepEqual(JSON.parse(await state.backup.text()).projetos.map(r=>r.project.name),['Esse sim','Alteração privada']);
});

test('Salvar uma edição feita em paralelo não autoriza baixar o projeto de outra aba',async()=>{
  const db=memoryDB(),t=await libraryTab(db),{$,state}=t;
  await t.lib.start({...env.example(),name:'A'});
  const other=await libraryTab(db);
  await t.open();$('libraryChoose').onclick();t.mark('A');
  await other.save('B');
  state.s={...state.s,name:'C'};t.lib.mark();
  await $('librarySelected').onclick();
  assert.equal(state.backup,undefined);
  assert.match($('.lib-message').textContent,/Nada foi baixado/);
  assert.equal(t.card('B').check.checked,false);
  assert.equal(t.card('C').check.checked,false);
  assert.equal(db.data.size,2);
});
