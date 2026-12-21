'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=file=>fs.readFileSync('dist/'+file+'.js','utf8');
const env=vm.createContext({window:{},TextEncoder});
for(const file of ['samples','engine','layers','qr','codes','batch','series','replace'])
 vm.runInContext(source(file),env,{filename:file+'.js'});
const {TextReplace:tool,Batch,Series,Codes,blankProject,example,layout,readSaved}=
 vm.runInContext('({TextReplace,Batch,Series,Codes,blankProject,example,layout,readSaved})',env);
const copy=value=>JSON.parse(JSON.stringify(value));
const label=(text,style={})=>({type:'text',text,size:4,hidden:false,bold:true,x:2,y:-2,angle:10,arc:'top',
 color:'#402288',radius:8,font:'Fredoka',gradient:'#ffffff',outline:'#6f6f6f',outlineSize:6,...style});
function simple(text){
 const p=blankProject();
 p.arts[0].layers=[label(text)];
 return p;
}
function run(text,find,replace,options={}){
 return tool.search(simple(text),{find,replace,...options})[0];
}
test('Busca literal não interpreta expressões, comandos de substituição, HTML ou resultados recém-criados',()=>{
 assert.equal(run('A.* (A) .*','.*','$& $1').after,'A$& $1 (A) $& $1');
 assert.equal(run('<i>fora</i>','<i>','<b>').after,'<b>fora</i>');
 assert.equal(run('aaaaa','aa','aaa').after,'aaaaaaa');
 assert.equal(run('ab c',' ','').after,'abc');
 assert.equal(run('Sumir','sumir','').after,'');
 assert.equal(run('Texto','', 'a'),undefined);
 assert.match(run('a','a','a').error,/já está/);
});
test('Acentos, maiúsculas e limites de palavras respeitam letras Unicode e a escrita dos trechos preservados',()=>{
 const input='CAFÉ café Café cafe cafe\u0301 cafeína pré-café. café2 café_ caféé';
 assert.equal(run(input,'café','chá',{whole:true}).after,'chá chá chá cafe chá cafeína pré-chá. café2 café_ caféé');
 assert.equal(run(input,'cafe','chá',{ignoreAccents:true,whole:true,caseSensitive:true}).after,
  'CAFÉ chá Café chá chá cafeína pré-chá. café2 café_ caféé');
 assert.equal(run('Cafe\u0301 + João + AÇÃO','joao','Luís',{ignoreAccents:true}).after,'Cafe\u0301 + Luís + AÇÃO');
 assert.equal(run('çã õ ä','ca','xz',{ignoreAccents:true}).after,'xz õ ä');
 assert.equal(run('café','cafe','x'),undefined);
 assert.equal(run('ação','ACAO','x',{ignoreAccents:true,caseSensitive:true}),undefined);
 assert.equal(run('O chá é bom','é','foi',{whole:true}).after,'O chá foi bom');
 assert.equal(run('🌿🌷🌿','🌿','🍵').after,'🍵🌷🍵');
 assert.equal(run('👩‍🌾','👩','x'),undefined);
 const fallback=vm.runInNewContext(source('replace')+'\nTextReplace',{Intl:{}});
 assert.equal(fallback.search(simple('cafe\u0301'),{find:'Café',replace:'Menta'})[0].after,'Menta');
});
test('Uma única aplicação altera só as camadas marcadas e preserva travas, estilos, códigos e nomes',()=>{
 const p=example(),code=Codes.create('qr',layout(p),'Café'),bar=Codes.create('code128',layout(p),'Cafe');
 p.arts[0].layers=[label('Café',{locked:true}),code,label('Café especial',{hidden:true}),bar];
 p.arts[1].layers=[{type:'base',hidden:true},label('Cafe'),
  {type:'image',hidden:false,size:12,x:0,y:0,angle:0,src:blankProject().arts[0].src,file:'Café',qrText:'Café'}];
 p.arts.push({...p.arts[0],label:'Café',layers:[]});
 const original=copy(p),opts={find:'cafe',ignoreAccents:true,replace:'Bolo'};
 const rows=tool.search(p,opts);
 assert.deepEqual(Array.from(rows,r=>r.key),['0-2','0-0','1-1']);
 assert.equal(rows[0].hidden,true);
 assert.equal(rows[1].locked,true);
 assert.deepEqual(Array.from(tool.search(p,{...opts,scope:1}),r=>r.key),['1-1']);
 const arts=tool.changedArts(p,opts,['0-0','1-1']);
 assert.deepEqual(copy(p),original);
 assert.notEqual(arts[0],p.arts[0]);assert.equal(arts[2],p.arts[2]);
 original.arts[0].layers[0].text='Bolo';
 original.arts[1].layers[1].text='Bolo';
 assert.deepEqual(copy(arts),original.arts);
 assert.deepEqual(copy(readSaved(copy({matriz:3,project:{...p,arts}}))),original);
 assert.throws(()=>tool.changedArts(p,opts,[]));
 assert.throws(()=>tool.changedArts(p,opts,['0-2','0-1']));
});
test('Protege os marcadores da planilha, os números, os dados e as chaves que poderiam virar novos campos',()=>{
 for(const batch of [
  Batch.validate({fields:['Nome','Sala'],rows:[{values:['Nome','Sala'],qty:1}]}),
  Series.generate({start:1,end:2})
 ]){
  const word=batch.fields[0],marker='{'+word+'}',p=simple(word+' '+marker+' '+marker);
  p.batch=batch;p.arts[0].qty=Batch.total(batch);
  const before=copy(batch),opts={find:word,replace:'Ordem'};
  const rows=tool.search(p,opts);
  assert.equal(rows[0].ranges.length,1);
  const arts=tool.changedArts(p,opts,['0-0']);
  assert.equal(arts[0].layers[0].text,'Ordem '+marker+' '+marker);
  assert.deepEqual(copy(p.batch),before);
  assert.deepEqual(copy(readSaved(copy({matriz:3,project:{...p,arts}}))).batch,before);
  for(const find of [marker,word+' {','{','}'])assert.equal(tool.search(p,{...opts,find}).length,0);
  assert.throws(()=>tool.changedArts(p,{...opts,replace:marker},['0-0']),/campos/);
  p.arts[0].layers[0].text='{X'+word+'}';
  assert.throws(()=>tool.changedArts(p,{find:'X',replace:''},['0-0']),/campos/);
 }
 assert.equal(run('{Nome}','Nome','Outra').after,'{Outra}');
});
test('O limite de 180 caracteres bloqueia só as camadas afetadas, sem aplicação parcial em caso de erro',()=>{
 const p=simple('a'.repeat(90));p.arts[0].layers.push(label('a'.repeat(91)));
 const opts={find:'a',replace:'🍵'},rows=tool.search(p,opts);
 assert.match(rows[0].error,/182.*180/);
 assert.equal(rows[1].after.length,180);
 assert.throws(()=>tool.changedArts(p,opts,['0-0','0-1']),/limite/);
 assert.equal(p.arts[0].layers[0].text,'a'.repeat(90));
 const arts=tool.changedArts(p,opts,['0-0']);
 assert.equal(arts[0].layers[1],p.arts[0].layers[1]);
 assert.equal(arts[0].layers[0].text,'🍵'.repeat(90));
 assert.throws(()=>tool.search(p,{...opts,replace:'b'.repeat(181)}));
 assert.throws(()=>tool.search(p,{...opts,find:'b'.repeat(181)}));
});
function fixture(s){
 const elements=new Map(),changes=[];
 function element(){
  const children=[],fields=new Map();
  return {value:'',children,classList:{add(){}},focus(){},remove(){},close(){},addEventListener(){},
   add(item){if(!children.length)this.value=item.value;children.push(item)},
   append(...items){children.push(...items)},replaceChildren(){children.length=0},
   querySelector(key){if(!fields.has(key))fields.set(key,element());return fields.get(key)}};
 }
 const $=key=>{if(!elements.has(key))elements.set(key,element());return elements.get(key)};
 const state=vm.createContext({s,$,document:{createElement:element},Option:function(_,v){this.value=v},
  txt:(key,value)=>$(key).textContent=value,artName:a=>a.label||a.file,notify(){},modal(){},
  busy:false,importing:false,update:patch=>{changes.push(s.arts);s.arts=patch.arts}});
 vm.runInContext(source('replace')+'\nTextReplace.init()',state);
 $('replaceMenu').onclick();
 const input=(id,value)=>{const field=$(id);field.value=value;field.oninput({target:field})};
 const row=i=>$('replaceRows').children[i].querySelector('input');
 return {$,changes,row,input};
}
test('A prévia pagina resultados e preserva a seleção entre páginas e mudanças de substituição. Desfazer usa uma única ação',()=>{
 const p=example();
 p.arts[0].layers=Array.from({length:5},(_,i)=>label('Chá '+i));
 p.arts[1].layers=[label('Chá oculto',{hidden:true}),label('Chá extra')];
 const before=p.arts,{$,row,input,changes}=fixture(p);
 input('replaceFind','Chá');
 assert.equal($('replaceApply').textContent,'Remover trechos');
 assert.equal($('replaceRange').textContent,'1–5 de 7');
 row(0).checked=false;row(0).onchange();
 input('replaceWith','Café');
 assert.equal($('replaceAll').indeterminate,true);
 assert.equal(row(0).checked,false);
 $('replaceNext').onclick();
 assert.equal(row(1).checked,false);
 assert.equal($('replaceRange').textContent,'6–7 de 7');
 assert.match($('replaceStatus').textContent,/5 ocorrências em 5 camadas/);
 assert.equal(p.arts,before);assert.equal(changes.length,0);
 $('replaceApply').onclick();
 assert.equal(changes.length,1);
 assert.deepEqual(Array.from(p.arts[0].layers,l=>l.text),['Café 0','Café 1','Café 2','Café 3','Chá 4']);
 assert.deepEqual(Array.from(p.arts[1].layers,l=>l.text),['Chá oculto','Café extra']);
 p.arts=changes.pop();assert.equal(p.arts,before);
});
test('Selecionar todas inclui camadas ocultas e a confirmação é bloqueada se o projeto mudar',()=>{
 const p=simple('Chá');p.arts[0].layers[0].hidden=true;
 const {$,input,changes}=fixture(p);
 input('replaceFind','Chá');
 assert.equal($('replaceApply').disabled,true);
 $('replaceAll').checked=true;$('replaceAll').onchange();
 assert.equal($('replaceApply').disabled,false);
 p.arts=p.arts.slice();
 $('replaceApply').onclick();
 assert.match($('replaceStatus').textContent,/projeto mudou/);
 assert.equal(changes.length,0);
});
