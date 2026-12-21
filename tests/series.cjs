'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const env=vm.createContext({window:{}});
for(const file of ['samples','qr','layers','engine','batch','series'])
 vm.runInContext(fs.readFileSync('dist/'+file+'.js','utf8'),env,{filename:file+'.js'});
const {Series,Batch,layout,blankProject,readSaved}=vm.runInContext('({Series,Batch,layout,blankProject,readSaved})',env);
const copy=x=>JSON.parse(JSON.stringify(x));
const labels=opts=>copy(Series.generate(opts).rows).map(r=>r.values[0]);
test('De 001 a 1000 mantém os zeros à esquerda, o último número e a ordem depois de salvar',()=>{
 const base=blankProject(),batch=Series.generate({start:'001',end:'1000'});
 const art=Series.makeArt(batch,layout(base));
 const p=readSaved({matriz:3,project:copy({...base,arts:[art],batch})});
 const g=layout(p);
 assert.equal(g.total,1000);assert.equal(g.pages,20);
 assert.equal(p.arts[0].layers[0].text,'{Número}');
 for(let i=0;i<20;i++){
  const cells=g.cells(i);
  for(let j=0;j<50;j++){
   const current=Batch.forRow(p.arts[0],p.batch,cells[j].id,g);
   assert.equal(current.layers[0].text,String(i*50+j+1).padStart(3,'0'));
  }
 }
});
test('Numeração com passo, texto, cópias e números decrescentes respeita o fim informado',()=>{
 assert.deepEqual(labels({start:'0000',end:5,step:'2',prefix:'A-',suffix:'/B'}),['A-0000/B','A-0002/B','A-0004/B']);
 assert.deepEqual(labels({start:12,end:3,step:3,digits:1}),['12','9','6','3']);
 assert.deepEqual(labels({start:0,end:0,digits:1}),['0']);
 const batch=Series.generate({start:3,end:5,copies:2});
 const p=blankProject();
 const g=layout({...p,batch,arts:[Series.makeArt(batch,layout(p))],skip:47});
 assert.deepEqual(copy([...g.cells(0),...g.cells(1)].map(c=>c.id)),[0,0,1,1,2,2]);
});
test('A série cria uma camada ou troca apenas o texto escolhido sem mudar o projeto original',()=>{
 const grid=layout(blankProject()),series=Series.generate({start:1,end:9});
 const original=Series.makeArt(series,grid);
 original.layers[0].text='Lote';original.layers[0].color='#123456';
 const next=Series.makeArt(series,grid,original);
 assert.equal(next.layers.length,2);
 assert.equal(next.layers[1].text,'{Número}');
 const changed=Series.makeArt(series,grid,original,'0');
 assert.equal(changed.layers.length,1);
 assert.equal(changed.layers[0].color,'#123456');
 assert.equal(changed.layers[0].text,'{Número}');
 assert.equal(original.layers[0].text,'Lote');
 assert.throws(()=>Series.makeArt(series,grid,{...original,layers:Array(16).fill(original.layers[0])}));
 assert.throws(()=>Series.makeArt(series,grid,original,'8'));
});
test('A série recusa números inválidos, mais de mil registros ou mais de dez mil cópias',()=>{
 for(const bad of [{start:''},{start:'-1'},{end:'1e2'},{end:1001},{step:0},{step:'1.5'},{digits:11},{copies:0},{end:1000,copies:11}])
  assert.throws(()=>Series.generate({start:1,end:10,...bad}));
 assert.equal(Batch.total(Series.generate({start:1,end:1000,copies:10})),10000);
});

const dates=opts=>copy(Series.generateDates(opts).rows).map(r=>r.values[0]);
test('Datas incluem fevereiro bissexto, virada de ano, prefixo, sufixo e nomes de dias em português',()=>{
 assert.deepEqual(dates({start:'28022024',end:'01032024',weekday:'long',prefix:'A · ',suffix:'!'}),
  ['A · quarta-feira · 28/02/2024!','A · quinta-feira · 29/02/2024!','A · sexta-feira · 01/03/2024!']);
 assert.deepEqual(dates({start:'31/12/2023',end:'01/01/2024',weekday:'short'}),
  ['dom. · 31/12/2023','seg. · 01/01/2024']);
 assert.deepEqual(dates({start:'01/03/2023',end:'27/02/2023'}),['01/03/2023','28/02/2023','27/02/2023']);
 assert.deepEqual(dates({start:'29/02/2000',end:'29/02/2000'}),['29/02/2000']);
 assert.deepEqual(dates({start:'03012024',end:'07012024',step:3}),['03/01/2024','06/01/2024']);
});

test('Semanas usam dias civis, mesmo nas viradas de horário de verão',()=>{
 assert.deepEqual(dates({start:'03/11/2018',end:'05/11/2018'}),['03/11/2018','04/11/2018','05/11/2018']);
 assert.deepEqual(dates({start:'15/02/2019',end:'18/02/2019'}),['15/02/2019','16/02/2019','17/02/2019','18/02/2019']);
 assert.deepEqual(dates({start:'24/12/2023',end:'22/01/2024',unit:'weeks',step:2}),['24/12/2023','07/01/2024','21/01/2024']);
 assert.deepEqual(dates({start:'07/03/2024',end:'22/02/2024',unit:'weeks'}),['07/03/2024','29/02/2024','22/02/2024']);
});

test('Segunda a sexta pula somente fins de semana nos dois sentidos, mesmo com passos grandes',()=>{
 const unit='weekdays';
 assert.deepEqual(dates({start:'30/12/2023',end:'02/01/2024',unit}),['01/01/2024','02/01/2024']);
 assert.deepEqual(dates({start:'31/12/2023',end:'28/12/2023',unit}),['29/12/2023','28/12/2023']);
 assert.throws(()=>dates({start:'30/12/2023',end:'31/12/2023',unit}),/segunda a sexta/);
 const fmt=t=>new Date(t).toISOString().slice(0,10).split('-').reverse().join('/');
 for(let i=1;i<=7;i++)for(const sign of [1,-1]){
  const initial=Date.UTC(2024,0,i),days=[],last=initial+sign*86400000*45;
  for(let t=initial;sign*(last-t)>=0;t+=sign*86400000){
   if([1,2,3,4,5].includes(new Date(t).getUTCDay()))days.push(fmt(t));
  }
  for(const step of [1,2,3,4,5,6,7,12,16,100]){
   assert.deepEqual(dates({start:fmt(initial),end:fmt(last),unit,step}),days.filter((_,idx)=>idx%step===0));
  }
 }
});

test('Série mensal volta ao dia inicial após mês curto, inclusive em ordem decrescente',()=>{
 const unit='months';
 assert.deepEqual(dates({start:'31/01/2028',end:'31/03/2028',unit}),['31/01/2028','29/02/2028','31/03/2028']);
 assert.deepEqual(dates({start:'31/03/2023',end:'31/12/2022',unit}),
  ['31/03/2023','28/02/2023','31/01/2023','31/12/2022']);
 assert.deepEqual(dates({start:'31/12/2023',end:'30/04/2024',step:2,unit}),['31/12/2023','29/02/2024','30/04/2024']);
 assert.deepEqual(dates({start:'29/02/2024',end:'01/03/2028',step:12,unit}),
  ['29/02/2024','28/02/2025','28/02/2026','28/02/2027','29/02/2028']);
});

test('Rejeita datas inexistentes e opções inválidas. Limita a 1.000 datas e 10.000 etiquetas',()=>{
 const valid={start:'01/01/2024',end:'26/09/2026'};
 for(const bad of [{start:''},{start:'31/04/2024'},{start:'29/02/2025'},{end:'29/02/1900'},
  {start:'00/12/2023'},{start:'01/01/0000'},{end:'10/13/2026'},{end:'09/03/2027'},
  {step:0},{step:-1},{step:'1.5'},{unit:'years'},{weekday:'foo'},{copies:0},{copies:11}]){
  assert.throws(()=>Series.generateDates({...valid,...bad}));
 }
 assert.equal(Batch.total(Series.generateDates({...valid,copies:10})),10000);
 assert.deepEqual(dates({...valid,step:9999999,unit:'months'}),['01/01/2024']);
});

test('Datas usam o campo {Data} e preservam cópias e ordem ao reabrir o projeto e empilhar',()=>{
 const base={...blankProject(),flow:'stack',grid:'manual',rows:2,cols:2};
 const batch=Series.generateDates({start:'01/02/2028',end:'05/02/2028',copies:2});
 const art=Series.makeArt(batch,layout(base));
 assert.deepEqual(copy(batch.fields),['Data']);
 assert.equal(art.layers[0].text,'{Data}');
 const original={...art,layers:[{...art.layers[0],locked:true,text:'Data de entrega',color:'#123456'}]};
 const updated=Series.makeArt(batch,layout(base),original,'0');
 assert.equal(original.layers[0].text,'Data de entrega');
 assert.equal(updated.layers[0].text,'{Data}');assert.equal(updated.layers[0].color,'#123456');assert.equal(updated.layers[0].locked,true);
 const p=readSaved({matriz:3,project:copy({...base,batch,arts:[updated]})}),g=layout(p);
 assert.equal(g.total,10);assert.equal(g.pages,3);
 const printed=[0,1,2].map(n=>Array.from(g.cells(n),cell=>Batch.forRow(p.arts[0],p.batch,cell.id,g).layers[0].text));
 assert.deepEqual(printed,[
  ['01/02/2028','02/02/2028','04/02/2028','05/02/2028'],
  ['01/02/2028','03/02/2028','04/02/2028','05/02/2028'],
  ['02/02/2028','03/02/2028']
 ]);
});

test('Alternar os modos mantém entradas e alvos independentes e salva só a série visível',async()=>{
 const project=blankProject(),grid=layout(project),nodes={},box={},saved=[];
 const $=key=>nodes[key]??={value:'',classList:{toggle(){}},setAttribute(){},options:[],
  replaceChildren(){this.options=[]},add(opt){if(!this.options.length)this.value=opt.value;this.options.push(opt)}};
 const txt=(key,text)=>{$(key).textContent=text};
 for(const [id,value] of Object.entries({Start:'1',End:'50',Digits:'3',Step:'1',DateStep:'1',Unit:'days'}))$('series'+id).value=value;
 $('body').querySelector=()=>box;
 $('dialog').close=()=>{};
 const context=vm.createContext({window:{},s:project,L:grid,selected:()=>project.arts[0],importing:false,busy:false,ready:()=>true,
  $,txt,Option:class {constructor(label,value){Object.assign(this,{label,value})}},modal(){},getArt(){},
  Library:{start:async p=>{saved.push(p);return true}},notify(){},changeMode(){}});
 for(const file of ['samples','qr','layers','engine','batch','series'])
  vm.runInContext(fs.readFileSync('dist/'+file+'.js','utf8'),context);
 context.paintLabel=()=>{};context.surface=()=>{};
 vm.runInContext('Series.open()',context);
 $('seriesPrefix').value='Lote-';$('seriesCopies').value='3';$('seriesTarget').value='new';
 $('seriesDates').onclick();
 assert.equal($('seriesCreate').disabled,false);
 assert.equal($('seriesPrefix').value,'');
 $('seriesDateStart').value='31012028';$('seriesDateStart').onblur();
 $('seriesDateEnd').value='31/02/2028';
 $('seriesUnit').value='months';$('seriesUnit').onchange();
 assert.equal($('seriesCreate').disabled,true);assert.match($('seriesError').textContent,/data final/);
 $('seriesDateEnd').value='31/03/2028';$('seriesCopies').value='2';
 box.oninput({target:{tagName:'INPUT'}});
 assert.equal($('seriesDateStart').value,'31/01/2028');assert.match($('seriesSummary').textContent,/3 datas · 6 etiquetas/);
 $('seriesNumbers').onclick();
 assert.equal($('seriesTarget').value,'new');assert.equal($('seriesCopies').value,'3');
 assert.equal($('seriesValues').textContent,'Lote-001 → Lote-050');
 $('seriesDates').onclick();
 assert.equal($('seriesTarget').value,'blank');assert.equal($('seriesCopies').value,'2');
 assert.equal($('seriesValues').textContent,'31/01/2028 → 31/03/2028');
 await $('seriesCreate').onclick();
 assert.equal(saved.length,1);assert.equal(saved[0].batch.rows[1].values[0],'29/02/2028');
 assert.equal(saved[0].arts[0].qty,6);assert.equal(saved[0].arts[0].layers[0].text,'{Data}');
});
