'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const env=vm.createContext({window:{},Blob});
for(const name of ['samples','layers','engine','wrap','pdf'])
 vm.runInContext(fs.readFileSync('dist/'+name+'.js','utf8'),env,{filename:name+'.js'});
const {example,Wrap,readSaved}=vm.runInContext('({example,Wrap,readSaved})',env);
const calc=(values={})=>Wrap.measure({method:'around',unit:'mm',length:'180',height:'45',seam:'gap',offset:'3',...values});
test('Cilindro por diâmetro ou por tira de papel, em cm ou em mm, mais e menos a emenda',()=>{
 assert.equal(calc().w,177);
 assert.equal(calc({method:'diameter',length:'60'}).w,185.5);
 assert.equal(calc({method:'diameter',unit:'cm',length:'6,45',seam:'overlap',offset:'1.25'}).w,203.88);
 assert.equal(calc({unit:'cm',length:' 17,7 ',height:'4.55',seam:'join',offset:''}).h,45.5);
 assert.equal(calc({unit:'cm',length:',5',height:'.5',seam:'join'}).w,5);
 assert.equal(calc({length:'500',offset:0}).w,500);
 assert.equal(calc({length:'178,888',offset:'0,444'}).w,178.44);
});
test('Recusa medidas ambíguas, larguras fora de 5 a 500 mm e emendas maiores que a volta',()=>{
 for(const v of ['',' ','0','11..9','1,000.99','-8','1e2','20 mm','0x20','∞']){
  assert.throws(()=>calc({length:v}));
 }
 for(const v of [{length:7},{length:501,seam:'join'},{height:4.9},{height:500.1},
  {offset:'-2'},{offset:'2e1'},{offset:180},{seam:'overlap',offset:181},{length:400,offset:110,seam:'overlap'}])
  assert.throws(()=>calc(v));
});
test('Sugere trocar o sentido da folha sem alterar o projeto. Mantém formatos e quantidades ao reabrir',()=>{
 const p=example(),before=JSON.stringify(p),size=calc({length:230});
 assert.match(Wrap.plan(p,size,'portrait').error,/não cabe/);
 const {grid,patch,draft}=Wrap.plan(p,size,'landscape');
 assert.equal(JSON.stringify(p),before);
 assert.deepEqual({...patch},{shape:'rect',w:227,h:45,radius:0,orientation:'landscape'});
 assert.equal(grid.per,4);
 assert.equal(grid.total,50);
 assert.equal(grid.pages,13);
 assert.equal(grid.cells(0).length,4);
 const restored=readSaved({matriz:3,project:draft});
 assert.equal(restored.w,227);
 assert.equal(restored.shape,'rect');
 assert.deepEqual(restored.arts.map(a=>a.qty),p.arts.map(a=>a.qty));
});
test('Folha mista altera uma única arte, conserva cores, camadas e dimensões das demais',()=>{
 const p={...example(),mixed:true,packing:'auto',active:1};
 p.arts.forEach((a,i)=>{a.qty=1;a.format={w:30+i,h:18,shape:'oval',radius:3,bg:'#676767'}});
 const before=JSON.stringify(p),{grid,draft}=Wrap.plan(p,calc(),'portrait');
 assert.equal(JSON.stringify(p),before);assert.equal(grid.pages,1);
 assert.equal(draft.arts[0],p.arts[0]);
 assert.equal(draft.arts[1].format.bg,'#676767');
 assert.equal(draft.arts[1].layers,p.arts[1].layers);
 assert.equal(draft.w,p.w);
 assert.equal(grid.cells(0).find(c=>c.id===1).w,177);
 assert.equal(grid.cells(0).find(c=>c.id===0).w,30);
 p.arts[1].qty=0;
 assert.match(Wrap.plan(p,calc({length:230}),'portrait').error,/sem cópias/);
});
test('A calculadora preserva folhas reaproveitadas, grades manuais, adesivos e o limite de PDF',()=>{
 const p=example(),error=changes=>Wrap.plan({...p,...changes},calc(),'portrait').error;
 assert.match(error({skip:1}),/reservadas/);
 assert.match(error({omit:[1]}),/reservadas/);
 assert.match(error({grid:'manual'}),/grade/);
 assert.match(error({arts:[{qty:5000}]}),/250/);
 p.arts[1].sticker=2;
 assert.match(error({}),/Figurinha/);
 assert.ok(Wrap.plan({...p,mixed:true},calc(),'portrait').patch);
});
test('Molde de 235 × 45 mm tem uma só peça, régua de escala e duas marcas a uma volta da borda',async()=>{
 const p={...example(),grid:'manual',skip:15,shiftX:20,shiftY:-8,mirror:true},before=JSON.stringify(p);
 const size=calc({length:230,seam:'overlap',offset:5});
 assert.match(Wrap.proofSheet(p,size,'portrait').error,/não cabe/);
 const sheet=Wrap.proofSheet(p,size,'landscape');
 assert.deepEqual([sheet.width,sheet.height],[297,210]);
 assert.deepEqual({...sheet.pages[0][0]},{x:31,y:82.5,w:235,h:45,shape:'rect',radius:0});
 assert.deepEqual(JSON.parse(JSON.stringify(sheet.marks)),[[[261,82.5,261,86.5],[261,127.5,261,123.5]]]);
 const file=await env.window.makePDF(sheet),pdf=await file.text();
 assert.equal(file.type,'application/pdf');
 assert.equal((pdf.match(/\/Type \/Page\b/g)||[]).length,1);
 assert.equal((pdf.match(/ re S\n/g)||[]).length,1);
 assert.match(pdf,/\/PrintScaling \/None/);
 assert.match(pdf,/100 mm.*100%/);
 assert.doesNotMatch(pdf,/\/Image|\/XObject|NaN|undefined|q -1 0 0 1 /);
 const pt=mm=>+(mm*72/25.4).toFixed(5);
 assert.ok(pdf.includes([31.06,82.56,234.88,44.88].map(pt).join(' ')+' re S'));
 assert.ok(pdf.includes(pt(261)+' '+pt(127.5)+' m '+pt(261)+' '+pt(123.5)+' l S'));
 assert.ok(pdf.includes(pt(261)+' '+pt(82.5)+' m '+pt(261)+' '+pt(86.5)+' l S'));
 assert.equal(JSON.stringify(p),before);
});
test('Molde confere margens personalizadas e não marca folga nem arredondamento de diâmetro',async()=>{
 const p={...example(),size:'custom',pw:40,ph:60,mx:3,my:5};
 const sheet=Wrap.proofSheet(p,calc({length:37,height:50}),'portrait');
 assert.deepEqual({...sheet.pages[0][0]},{x:3,y:5,w:34,h:50,shape:'rect',radius:0});
 assert.equal(sheet.marks[0].length,0);
 assert.match(await (await env.window.makePDF(sheet)).text(),/50 mm/);
 for(const size of [calc({length:'37,01',height:50}),calc({length:37,height:'50,01'})])
  assert.match(Wrap.proofSheet(p,size,'portrait').error,/não cabe/);
 const joined=calc({method:'diameter',length:60,seam:'join'});
 assert.ok(joined.w>joined.circumference);
 assert.equal(Wrap.proofSheet(example(),joined,'portrait').marks[0].length,0);
 const tiny=Wrap.proofSheet(p,calc({length:20,height:5,seam:'overlap',offset:.5}),'portrait');
 assert.ok(tiny.marks[0][0][3]<tiny.marks[0][1][3]);
});
function dialog(p){
 const fields={},downloads=[],tickets=[],session={};
 const $=id=>fields[id];
 const ui=vm.createContext({s:p,L:{h:p.h},$,txt:(id,t)=>$(id).textContent=t,fmt:String,
  selected:()=>p.arts[p.active],busy:false,importing:false,ready:()=>true,setting:key=>p[key],
  layout:env.layout,clearTimeout(){},setTimeout(fn){ui.pending=fn},fileName:()=>'Teste',
  LastExport:{session:()=>{tickets.push(session);return session}},
  makePDF:env.window.makePDF,download:(...args)=>downloads.push(args),
  modal(title,html){
   for(const [,id] of html.matchAll(/id="([^"]+)"/g))
    fields[id]={style:{},isConnected:true,setAttribute(k,v){this[k]=v},removeAttribute(k){delete this[k]}};
   fields.dialog={open:true};
   for(const [name,val] of Object.entries({Method:'around',Unit:'mm',Seam:'gap',Offset:'3',Length:''}))
    $('wrap'+name).value=val;
  }
 });
 vm.runInContext(fs.readFileSync('dist/wrap.js','utf8')+'\nWrap.open()',ui);
 const type=value=>{$('wrapLength').value=value;$('wrapLength').oninput()};
 return {ui,$,type,downloads,tickets,proof:$('wrapProof'),apply:$('wrapApply')};
}
test('Molde disponível quando aplicar medidas está bloqueado, sem aplicar nem fechar a janela',async()=>{
 const settings=[{shape:'rect',radius:0,w:177},{skip:1},{omit:[3]},{grid:'manual'},
  {arts:[{qty:5000}]},{arts:[{qty:0}]},{arts:[{qty:3,sticker:1}]}];
 for(const changes of settings){
  const p={...example(),...changes},before=JSON.stringify(p);
  const {proof,apply,type,$,ui,downloads,tickets}=dialog(p);
  assert.ok(proof.disabled);
  type('180');ui.pending();
  assert.ok(apply.disabled);assert.equal(proof.disabled,false);
  const done=proof.onclick();
  assert.equal(proof['aria-busy'],'true');
  assert.equal(tickets.length,1);
  await proof.onclick();await done;
  assert.equal(downloads.length,1);
  assert.equal(downloads[0][0].type,'application/pdf');
  assert.equal(downloads[0][1],'Teste-molde.pdf');
  assert.equal(downloads[0][2],tickets[0]);
  assert.equal($('dialog').open,true);assert.ok(apply.disabled);
  assert.match($('wrapProofStatus').textContent,/PDF gerado.*100%/);
  assert.equal(JSON.stringify(p),before);
 }
});
test('Molde respeita atraso de digitação, troca de orientação, erros e fechamento durante a geração',async()=>{
 const {proof,apply,type,$,ui,downloads}=dialog(example());
 type('230');ui.pending();
 assert.ok(proof.disabled&&apply.disabled);
 assert.match($('wrapFit').textContent,/Paisagem/);
 $('wrapPaper').value='landscape';$('wrapPaper').onchange();
 assert.ok(!proof.disabled&&!apply.disabled);
 type('abc');assert.ok(proof.disabled&&apply.disabled);
 ui.pending();assert.ok(proof.disabled&&apply.disabled);
 type('189');ui.pending();
 ui.makePDF=async()=>{throw Error('falha simulada')};
 await proof.onclick();
 assert.match($('wrapProofStatus').textContent,/Falha/);
 assert.ok(!proof.disabled&&!apply.disabled);
 ui.makePDF=env.window.makePDF;
 const changed=proof.onclick();type('190');await changed;ui.pending();
 const closed=proof.onclick();$('dialog').open=false;await closed;
 assert.equal(downloads.length,0);
});
