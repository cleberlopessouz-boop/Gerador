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
