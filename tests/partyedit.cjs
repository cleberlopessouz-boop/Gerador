'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const env=vm.createContext({window:{},document:{createElement:()=>({getContext:()=>({measureText:str=>({width:str.length*50})})})}});
for(const f of ['samples','layers','engine','templates','partyedit']){
 vm.runInContext(fs.readFileSync('dist/'+f+'.js','utf8'),env,{filename:f+'.js'});
}
const {layout,Templates,PartyEdit,readSaved,example}=vm.runInContext('({layout,Templates,PartyEdit,readSaved,example})',env);
const clone=p=>JSON.parse(JSON.stringify(p));
const restore=p=>readSaved({matriz:3,project:clone(p)});
function kit(qty=[1,6,12],theme=0){
 const options={theme,name:'Helena',age:5,qty};
 return restore(Templates.kitProject(Templates.partyParts(options),options.name,false));
}
const apply=(p,patch={},sel=new Set([0,1,2]))=>PartyEdit.change(p,{name:'Miguel',age:1,months:true,...patch},sel,(l,t)=>t.length*.5);
test('O kit nasce em meses ou sem idade e continua personalizável ao abrir a cópia',()=>{
 for(const unit of ['months','hide']){
  const parts=Templates.partyParts({name:'Íris',age:1,theme:4,unit,qty:[1,1,1]});
  const p=restore(Templates.kitProject(parts,'Íris',false));
  const rows=PartyEdit.items(p);
  assert.equal(rows.length,3);
  for(const row of rows){
   assert.equal(row.age.hidden,unit==='hide');
   assert.equal(row.age.months,unit==='months');
   assert.equal(row.age.value,1);
  }
  const after=apply(p,{age:3,months:false}).patch.arts;
  assert.ok(after.every(a=>a.layers.at(-2).text==='3 anos'&&!a.layers.at(-2).hidden));
 }
});
test('Uma edição muda o nome e o mês nas três peças de cada tema e mantém quantidades e encaixe',()=>{
 for(let id=0;id<(Templates.partyThemes?.length||4);id++){
  const p=kit(undefined,id),before=clone(p);
  const {patch,changed}=apply(p);
  assert.deepEqual(clone(changed),[0,1,2]);
  assert.deepEqual(clone(p),before);
  const after=restore({...p,...patch});
  assert.equal(after.name,'Kit de festa · Miguel');
  assert.deepEqual(clone(layout(after).cells(0)),clone(layout(p).cells(0)));
  assert.deepEqual(clone(after.arts.map(a=>a.qty)),[1,6,12]);
  for(const [i,a] of after.arts.entries()){
   assert.equal(a.layers.at(-1).text,'Miguel');assert.equal(a.layers.at(-2).text,'1 mês');
   assert.equal(a.src,p.arts[i].src);
  }
  assert.equal(after.arts[2].layers[0].text,'COM CARINHO');
 }
});
test('A edição parcial preserva a peça desmarcada, o nome do projeto, a posição e os textos adicionados',()=>{
 const p=kit(),custom={...p.arts[1].layers[0],text:'Com amor',y:-3};
 p.arts[1].layers.push(custom);p.arts[1].layers[1].x=-.8;
 const changed=apply(p,{age:7},new Set([1]));
 assert.equal(changed.patch.arts[0],p.arts[0]);
 assert.equal(changed.patch.name,undefined);
 const altered=changed.patch.arts[1].layers;
 assert.equal(altered[0].text,'7 meses');assert.equal(altered[1].x,-.8);
 assert.equal(altered[2],custom);
 const customName=apply({...p,name:'Convite especial'});
 assert.equal(customName.patch.name,undefined);
});
test('É possível ocultar a idade e exibi-la novamente em um kit com uma só peça',()=>{
 const p=kit([0,0,4]);assert.ok(!p.mixed);
 const hidden=restore({...p,...apply(p,{hide:true,age:NaN}).patch});
 assert.ok(hidden.arts[0].layers[1].hidden);assert.equal(hidden.arts[0].layers[1].text,'5 anos');
 const q=restore({...hidden,...apply(hidden,{months:false}).patch});
 assert.ok(!q.arts[0].layers[1].hidden);
 assert.equal(q.arts[0].layers[1].text,'1 ano');
 assert.equal(PartyEdit.wording(120,false),'120 anos');
});
test('Um nome comprido encolhe sem mexer em tamanhos travados nem desfazer reduções manuais',()=>{
 const p=kit();
 p.arts[0].layers[1].locked=true;
 p.arts[1].layers[1].size=1.8;
 const old=p.arts[2].layers[2];
 const after=apply(p,{name:'Maria Carolina de Oliveira'}).patch.arts;
 assert.equal(after[0].layers[1].size,14);assert.equal(after[1].layers[1].size,1.8);
 assert.ok(after[2].layers[2].size<old.size);
 const back=apply({...p,arts:after},{name:'Ana'}).patch;
 assert.equal(back.arts[2].layers[2].size,5.8);
});
test('Ignora outras artes, planilhas e pares ambíguos. Bloqueia entrada inválida e reconhece edição vazia',()=>{
 assert.equal(PartyEdit.items(example()).length,0);
 const p=kit();assert.equal(PartyEdit.items({...p,batch:{}}).length,0);
 assert.equal(apply(p,{name:'Helena',age:5,months:false}).changed.length,0);
 for(const options of [{name:' '},{name:'x'.repeat(29)},{age:0},{age:121},{age:1.2}])assert.throws(()=>apply(p,options));
 p.arts[0].layers.push({...p.arts[0].layers[1]});
 p.arts[1].file='Outra arte.png';
 p.arts[2].layers[1].text='Obrigado';
 assert.equal(PartyEdit.items(p).length,0);
});
