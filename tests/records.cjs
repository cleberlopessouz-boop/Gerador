'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const load=(globals={})=>vm.runInNewContext(fs.readFileSync('dist/records.js','utf8')+'\nRecords',globals);
const data={rows:[{values:['Chá','Verde'],qty:3},{values:['João','3º A'],qty:2},{values:['Maria',''],qty:1}]};
test('Galeria procura por número do registro ou por dados, sem alterar cópias e ordem',()=>{
 const rec=load(),batch=structuredClone(data);
 const items=rec.indexRows(batch,{pages:2,cells:i=>(i?[1,2]:[0,0,0,1]).map(id=>({id}))});
 assert.deepEqual(items.map(x=>[x.name,rec.pageText(x.pages),x.qty]),[['Chá · Verde','Folha 1',3],['João · 3º A','Folhas 1–2',2],['Maria','Folha 2',1]]);
 for(const [query,index] of [['joao',1],[' JOÃO ',1],['#03',2],['cha ve',0],['3º',1]]){
  const page=rec.windowOf(items,query,77,4);
  assert.equal(page.rows[0].index,index);assert.equal(page.length,1);
 }
 assert.deepEqual(batch,data);
 for(const term of ['#0','#4','inexistente']){
  const {rows,length,from}=rec.windowOf(items,term,0,4);
  assert.equal(rows.length+length+from,0);
 }
});
test('Paginação limita o número de telas e considera a distribuição real ao cortar e empilhar',()=>{
 const rec=load(),list={rows:Array.from({length:1000},(_,i)=>({values:['A '+i],qty:10}))};
 const items=rec.indexRows(list,{pages:10,cells:()=>list.rows.map((row,id)=>({id}))});
 for(const size of [4,8])for(const index of [-1,0,3,4,5,8,999,1000]){
  const {rows,from,length}=rec.windowOf(items,'',index,size);
  assert.equal(rows.length,size);assert.equal(length,1000);
  assert.equal(from,Math.floor(Math.max(0,Math.min(index,999))/size)*size);
  assert.equal(rec.pageText(rows[0].pages),'Folhas 1–10');
 }
 assert.equal(rec.pageText([1,2,3,6,8,9]),'Folhas 1–3, 6, 8–9');
 assert.ok(rec.indexRows(list,{error:'Folha pequena'}).every(it=>!it.pages.length));
});
test('A galeria usa a arte variável, o mesmo desenho do editor e só os avisos do registro atual',()=>{
 const base={},sheet={w:22,h:44},batch=structuredClone(data);
 const art={layers:[{type:'text',text:'{Nome}'}]},state={arts:[art],batch},canvas={};
 const globals={images:new Map(),formatOf:()=>({bg:'#f0f'}),Batch:{
  forRow:(a,b,i,l)=>{assert.equal(l,sheet);return {...a,text:b.rows[i].values[0]}}
 },paintLabel:(c,l,settings,im)=>{
  assert.equal(im,base);assert.equal(c,canvas);assert.equal(l,sheet);
  assert.equal(settings.bg,'#f0f');assert.equal(settings.text,'João');
 },Preflight:{inspect:(s,l,images,fetch,ctx,chosen)=>{
  assert.equal(fetch(),base);assert.equal(l,sheet);assert.equal(s,state);
  assert.deepEqual([...chosen],[1]);return ['Aviso'];
 }}};
 assert.deepEqual(load(globals).draw(canvas,state,sheet,1,base),['Aviso']);
 assert.deepEqual([canvas.width,canvas.height],[176,352]);assert.deepEqual(batch,data);
});

function projectContext(){
 const ctx=vm.createContext({window:{},images:new Map()});
 for(const f of ['samples','qr','codes','layers','engine','batch','records'])
  vm.runInContext(fs.readFileSync('dist/'+f+'.js','utf8'),ctx,{filename:f+'.js'});
 const {Batch,Records}=vm.runInContext('({Batch,Records})',ctx);
 const p={...ctx.blankProject(),grid:'manual',cols:2,rows:1,flow:'stack',mirror:true};
 const batch=Batch.validate({fields:['Nome','Turma'],rows:structuredClone(data.rows)});
 p.arts=[Batch.makeArt(batch,null,ctx.layout(p))];p.batch=batch;
 ctx.s=p;ctx.L=ctx.layout(p);
 return {ctx,Batch,Records,p,batch};
}
test('Corrigir uma linha conserva cópias, layout, camadas, ordem e registros não editados',()=>{
 const {ctx,Batch,Records,p,batch}=projectContext();
 const before=JSON.stringify(p),old=Records.indexRows(batch,ctx.L);
 const values=['  Joana 🌷  ','003'];
 const edited=Records.editBatch(p,1,values);
 values[0]='outra alteração';
 assert.equal(JSON.stringify(p),before);
 assert.equal(edited.fields,batch.fields);assert.equal(edited.rows[0],batch.rows[0]);assert.equal(edited.rows[2],batch.rows[2]);
 assert.notEqual(edited.rows[1],batch.rows[1]);assert.equal(edited.rows[1].qty,2);
 assert.deepEqual([...edited.rows[1].values],['Joana 🌷','003']);
 const restored=ctx.readSaved({matriz:3,project:JSON.parse(JSON.stringify({...p,batch:edited}))});
 assert.equal(restored.flow,'stack');assert.equal(restored.mirror,true);
 assert.deepEqual(structuredClone(restored.arts[0].layers),structuredClone(p.arts[0].layers));
 const grid=ctx.layout(restored),items=Records.indexRows(restored.batch,grid);
 assert.equal(grid.total,6);assert.deepEqual(items[1].pages,old[1].pages);
 assert.equal(Records.windowOf(items,'joao',0,4).length,0);
 assert.equal(Records.windowOf(items,'joana',0,4).rows[0].index,1);
 assert.equal(Records.windowOf(items,'#2',0,4).rows[0].name,'Joana 🌷 · 003');
 const layer=Batch.forRow(restored.arts[0],restored.batch,1,grid);
 assert.ok(layer.layers.some(l=>l.text==='Joana 🌷'));
 assert.ok(layer.layers.some(l=>l.text==='003'));
});
test('O rascunho não grava mudanças vazias e recusa índices ou códigos inválidos',()=>{
 const {Records,p,batch}=projectContext();
 assert.equal(Records.editBatch(p,1,[' João ','3º A']),batch);
 for(const v of [[' ',''],['x'],['x',null],['a'.repeat(181),'B'],['\ud800','1'],['123\0','1']])
  assert.throws(()=>Records.editBatch(p,1,v));
 for(const i of [-1,1.5,3,'1'])assert.throws(()=>Records.editBatch(p,i,['x','y']));
 for(const [kind,value,invalid,valid] of [
  ['ean13','4006381333931','4006381333939','400638133393'],
  ['code128','0009','ç','0021'],['qr','item','','Amostra 2']
 ]){
  const coded={...p,batch:{fields:batch.fields,rows:batch.rows.map(a=>({...a,values:[value,'Opcional']}))},
   arts:[{...p.arts[0],layers:[{type:'code',kind,field:'Nome'}]}]};
  assert.throws(()=>Records.editBatch(coded,1,[invalid,'outro']),/Registro 2/);
  assert.equal(Records.editBatch(coded,1,[valid,'outro']).rows[1].values[0],valid);
  assert.equal(coded.batch.rows[1].values[0],value);
 }
});

function galleryUI({rows,inspection}={}){
 const {ctx,Records,p,batch}=projectContext();
 const dialogs={},messages=[],rendered=[];
 if(rows){
  batch.rows=rows;p.arts[0].qty=rows.reduce((sum,row)=>sum+row.qty,0);
  p.grid='auto';ctx.L=ctx.layout(p);
 }
 function node(){
  return {children:[],value:'',parts:{},append(child){this.children.push(child)},replaceChildren(){this.children=[]},
   querySelector(q){
    if(q.startsWith('#recordEdit'))return this.children.flatMap(n=>n.children).find(n=>n.id===q.slice(1));
    return this.parts[q]??=node();
   },
   querySelectorAll(){return this.buttons??=[node(),node(),node(),node()]},
   showModal(){this.open=true},close(){this.open=false},remove(){},focus(){},scrollIntoView(){},setAttribute(){},addEventListener(){}};
 }
 Object.assign(ctx,{busy:false,importing:false,ready:()=>true,gesture:null,sliderGesture:null,
  document:{createElement:node,body:{append(d){dialogs[d.id]=d}}},
  requestAnimationFrame:fn=>fn(),cancelAnimationFrame(){},fontsLoaded:Promise.resolve(),matchMedia:()=>({matches:true}),
  notify:text=>messages.push(text),getArt:()=>({}),Preflight:inspection||{inspect:()=>[]},Library:{mark(){}},sync(){ctx.L=ctx.layout(ctx.s)},
  back:[],forward:[],historyKey:'',lastChange:0});
 ctx.paintLabel=(canvas,sheet,art)=>{canvas.labels=art.layers.map(l=>l.text);rendered.push(canvas.labels)};
 const app=fs.readFileSync('dist/app.js','utf8');
 const part=(a,b)=>app.slice(app.indexOf(a),app.indexOf(b,app.indexOf(a)));
 vm.runInContext(part('const selected=','const images=')+part('function applyPatch','function setCount')+
  part('function record(',"$('undo').onclick"),ctx);
 Records.open();
 const gallery=dialogs.records,find=q=>gallery.querySelector(q),search=find('input'),grid=find('.recordGrid');
 const filter=find('#recordWarnings'),toggle=value=>{filter.checked=value;return filter.onchange()};
 const query=value=>{search.value=value;search.oninput()};
 function draft(value){
  grid.querySelector('#recordEdit1').onclick();
  const box=dialogs.recordEditor,form=box.querySelector('form');
  box.querySelector('#recordFields').children[0].children[0].value=value;form.oninput();
  assert.ok(box.querySelector('canvas').labels.includes(value));
  return box;
 }
 return {ctx,p,batch,find,gallery,grid,search,query,toggle,draft,messages,rendered};
}
test('A galeria mantém a busca ao cancelar, salvar e desfazer com uma única entrada no histórico',()=>{
 const {ctx,p,batch,gallery,grid,search,query,draft}=galleryUI();
 query('joao');
 draft('Joana').querySelector('#recordCancel').onclick();
 assert.equal(p.batch,batch);assert.equal(ctx.back.length,0);
 const box=draft('José');
 box.querySelector('form').onsubmit({preventDefault(){}});
 assert.equal(p.batch.rows[1].values[0],'José');assert.equal(ctx.back.length,1);
 assert.equal(search.value,'joao');assert.equal(grid.querySelector('#recordEdit1'),undefined);
 gallery.buttons[1].onclick();
 assert.equal(ctx.s.batch,batch);assert.equal(ctx.back.length,0);assert.equal(ctx.forward.length,1);
 assert.equal(search.value,'joao');assert.ok(grid.querySelector('#recordEdit1'));
});

const settled=()=>new Promise(resolve=>setImmediate(resolve));
function pendingScan(){
 const requests=[];
 const inspection={inspect:()=>[],warningRows:(_s,_l,_images,_get,progress,active)=>
  new Promise((resolve,reject)=>requests.push({progress,active,resolve,reject}))};
 return {inspection,requests};
}
test('Só com avisos combina busca, número original e páginas sem pintar as mil miniaturas',async()=>{
 const {inspection,requests}=pendingScan();
 const rows=Array.from({length:1000},(_,i)=>({values:['João '+i,'B'],qty:1}));
 const {toggle,grid,find,query,gallery,rendered,p}=galleryUI({rows,inspection});
 const before=JSON.stringify(p);
 await settled();
 assert.equal(requests.length,0);assert.equal(rendered.length,4);
 const pending=toggle(true);
 await settled();
 const {progress,resolve}=requests[0];
 progress(210,1000);assert.equal(find('.recordScan').querySelector('span').textContent,'210 de 1000');
 assert.equal(grid.children.length,0);assert.ok(gallery.buttons[3].disabled);
 query('#1000');
 resolve(new Set([0,8,9,35,999]));await pending;await settled();
 assert.equal(rendered.length,5);
 assert.ok(grid.querySelector('#recordEdit999'));
 assert.equal(find('.recordScan').hidden,true);
 query('#2');assert.match(grid.children[0].textContent,/avisos corresponde/);
 query('joao');assert.equal(grid.children.length,4);
 gallery.buttons[3].onclick();assert.ok(grid.querySelector('#recordEdit999'));
 gallery.buttons[2].onclick();assert.ok(grid.querySelector('#recordEdit8'));
 query('#2');toggle(false);assert.ok(grid.querySelector('#recordEdit1'));
 toggle(true);assert.equal(requests.length,1);assert.match(grid.children[0].textContent,/avisos corresponde/);
 assert.equal(JSON.stringify(p),before);
});
test('Só com avisos inclui e remove o registro após corrigir e desfazer, sem repetir o lote',async()=>{
 let scans=0;
 const inspection={warningRows:async()=>{scans++;return new Set([1])},
  inspect:(project,_l,_im,_base,_ctx,chosen)=>project.batch.rows[[...chosen][0]].values[0]==='João'?
   [{title:'Texto',message:'Verifique o corte.'}]:[]};
 const {toggle,grid,find,query,gallery,draft,ctx,batch}=galleryUI({inspection});
 await toggle(true);query('#2');
 draft('Ana').querySelector('form').onsubmit({preventDefault(){}});
 assert.equal(grid.querySelector('#recordEdit1'),undefined);
 assert.match(grid.children[0].textContent,/Nenhum aviso/);
 assert.match(find('.recordNotice p').textContent,/Sem avisos/);
 gallery.buttons[1].onclick();
 assert.equal(ctx.s.batch,batch);assert.ok(grid.querySelector('#recordEdit1'));
 assert.equal(scans,1);
});
test('Desmarcar, fechar ou substituir a lista cancela a verificação sem exibir resultados atrasados',async()=>{
 for(const reason of ['uncheck','close','change']){
  const {inspection,requests}=pendingScan(),{toggle,ctx,gallery,grid,messages}=galleryUI({inspection});
  const pending=toggle(true);await settled();
  assert.ok(requests[0].active());
  if(reason==='uncheck')toggle(false);
  if(reason==='close')gallery.buttons[0].onclick();
  if(reason==='change')ctx.s.batch=structuredClone(ctx.s.batch);
  assert.equal(requests[0].active(),false);
  requests[0].resolve(new Set([0]));await pending;
  assert.equal(grid.children.length,reason==='uncheck'?3:0);
  assert.equal(gallery.open,reason==='uncheck');
  assert.equal(messages.length,reason==='change'?1:0);
 }
});
test('Erro de leitura de avisos não equivale a uma lista aprovada',async()=>{
 const {inspection,requests}=pendingScan(),{toggle,grid,find}=galleryUI({inspection});
 const pending=toggle(true);await settled();
 requests[0].reject(Error());await pending;
 assert.match(grid.children[0].textContent,/Não foi possível/);
 assert.equal(find('.recordScan').hidden,true);
 toggle(false);assert.equal(grid.children.length,3);
});

test('A galeria recebe os índices da revisão real em blocos e também inclui avisos comuns',async()=>{
 const rows=Array.from({length:180},(_,i)=>({values:[i===131?'Grande':'Pequeno','B'],qty:1}));
 for(const shared of [false,true]){
  const {ctx,toggle,grid,find,p,rendered}=galleryUI({rows});
  let pauses=0;
  ctx.scheduler={yield:async()=>{pauses++}};
  ctx.artName=art=>art.file;
  ctx.Preflight=vm.runInContext(fs.readFileSync('dist/preflight.js','utf8')+'\nPreflight',ctx);
  vm.runInContext('Layers.fitRisk=l=>l.text==="Grande"?1:0',ctx);
  if(shared)p.arts[0].layers.push({type:'text',text:'Grande'});
  await toggle(true);await settled();
  assert.ok(pauses>=2);
  assert.equal(find('.recordPages strong').textContent,shared?'1–4 de 180':'1 resultado');
  assert.ok(grid.querySelector(shared?'#recordEdit0':'#recordEdit131'));
  assert.equal(rendered.length,shared?4:1);
 }
});
