'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const ctx=vm.createContext({window:{}});
for(const name of ['samples','engine','layers','codes','batch','extras','grow','growart','growpanel'])
 vm.runInContext(fs.readFileSync('dist/'+name+'.js','utf8'),ctx,{filename:name+'.js'});
const {example,blankProject,readSaved,Batch,Grow,GrowPanel,layout}=
 vm.runInContext('({example,blankProject,readSaved,Batch,Grow,GrowPanel,layout})',ctx);
function simulate(source,amount,one=false){
 const p=GrowPanel.count(source,amount),plan=Grow.plan(p,one);
 assert.ok(!plan.error,plan.error);
 return {plan,at:n=>GrowPanel.draft(source,p,plan,n)};
}
test('Prévia, arraste e aplicação usam a mesma arte original, mesmo após mudar as cópias',()=>{
 const source=blankProject(),original=JSON.stringify(source);
 const {plan,at}=simulate(source,'2');
 const max=at(plan.max),slide=at(8342),back=at(plan.now);
 assert.deepEqual([max.grid.w,max.grid.pages,max.grid.total],[144.6,1,2]);
 assert.deepEqual([slide.grid.w,slide.grid.h,slide.grid.pages,slide.grid.total],[83.42,83.42,1,2]);
 assert.equal(back.patch.arts[0].qty,2);
 assert.equal(back.next.w,source.w);
 assert.equal(JSON.stringify(source),original);
 const restored=readSaved({matriz:3,project:{...source,...max.patch}});
 assert.deepEqual(layout(restored).cells(0),max.grid.cells(0));
 assert.throws(()=>at(plan.max+1));
 for(const qty of ['','-3','0','1.5','10001','3a','1e3'])assert.throws(()=>GrowPanel.count(source,qty));
});
test('Trocar as cópias da imagem atual respeita as demais, inclusive se uma delas tem zero',()=>{
 const s=example();s.arts[1].qty=2;
 const {plan,at}=simulate(s,'0'),{next,grid}=at(plan.max);
 assert.equal(grid.total,2);assert.equal(grid.w,144.6);
 assert.equal(next.arts[1].qty,2);assert.equal(s.arts[0].qty,25);
 assert.equal(grid.cells(0).every(c=>c.id===1),true);
 const p={...blankProject(),w:185};
 const forced=simulate(p,'2',true);
 assert.equal(forced.at(forced.plan.max).grid.pages,1);
 const many=simulate(p,'1000');
 assert.ok(many.at(many.plan.max).grid.pages<=250);
});
test('A mesma folha da prévia contém a peça selecionada de um kit e preserva todas as outras',()=>{
 const s=example();s.active=1;s.mixed=true;s.gx=2;
 for(const [i,a] of s.arts.entries()){
  a.format={w:i?30:200,h:i?30:285,shape:'rect',radius:1};
  a.qty=1;
 }
 const {plan,at}=simulate(s,'2'),{next,grid,index}=at(plan.max);
 assert.equal(index,1);assert.equal(grid.pages,2);
 assert.ok(grid.cells(index).some(c=>c.id===1));
 assert.equal(next.arts[0],s.arts[0]);assert.equal(next.arts[1].qty,2);
 assert.equal(s.arts[1].qty,1);
});
test('Com planilha, nenhuma alteração avulsa da quantidade afeta a lista',()=>{
 const p=blankProject();
 p.batch={fields:['Nome'],rows:[{values:['Ana'],qty:2},{values:['Bia'],qty:1}]};
 p.arts=[Batch.makeArt(p.batch,null,layout(p))];
 const {plan,at}=simulate(p,'2'),{grid,next}=at(plan.max);
 assert.equal(grid.total,3);assert.equal(next.batch,p.batch);
 assert.equal(Batch.forRow(next.arts[0],next.batch,1,grid).layers[0].text,'Bia');
});
test('Não libera tamanho intermediário incompatível com a calibração',()=>{
 const s={...blankProject(),shiftX:18,shiftY:-10};
 const {plan,at}=simulate(s,'2');
 assert.throws(()=>at(9000),/calibração/);
 assert.equal(at(plan.max).grid.error,'');
});

function distribute(source,amount,values,selected){
 const original=JSON.stringify(source);
 const p=GrowPanel.distribute(GrowPanel.count(source,amount),{...source,...values});
 const plan=Grow.plan(p);
 assert.ok(!plan.error,plan.error);
 const result=GrowPanel.draft(source,p,plan,selected??plan.max);
 assert.equal(JSON.stringify(source),original);
 const saved=readSaved({matriz:3,project:JSON.parse(JSON.stringify({...source,...result.patch}))});
 assert.deepEqual(layout(saved).cells(result.index),result.grid.cells(result.index));
 return result;
}
test('Distribuição manual aplica 6 × 9, margens e espaços na mesma alteração que as cópias',()=>{
 const source=blankProject();
 const options={grid:'manual',cols:'6',rows:'9',gx:'2,4',gy:'1.25',mx:'5',my:'8,5'};
 const {grid,patch}=distribute(source,54,options);
 assert.deepEqual([grid.cols,grid.rows,grid.pages,grid.total],[6,9,1,54]);
 assert.deepEqual([patch.grid,patch.cols,patch.rows,patch.gx,patch.gy,patch.mx,patch.my],
  ['manual',6,9,2.4,1.25,5,8.5]);
 const cells=grid.cells(0);
 assert.ok(grid.x>=5&&grid.y>=8.5);
 assert.ok(Math.abs(cells[1].x-cells[0].x-grid.w-2.4)<1e-6);
 assert.ok(Math.abs(cells[6].y-cells[0].y-grid.h-1.25)<1e-6);
 assert.equal(patch.arts[0].qty,54);
});
test('A margem e a distância entre linhas limitam o tamanho automático sem sobrescrever o tamanho escolhido',()=>{
 const source=blankProject();
 const result=distribute(source,2,{my:'10',gy:'3'});
 assert.equal(result.grid.w,137);
 const smaller=distribute(source,2,{my:10,gy:3},12000);
 assert.equal(smaller.grid.w,120);
 assert.equal(smaller.grid.pages,1);
 const landscape=distribute(source,2,{orientation:'landscape',mx:10,gx:'3,00'});
 assert.deepEqual([landscape.grid.width,landscape.grid.height,landscape.grid.cols,landscape.grid.rows],[297,210,2,1]);
 assert.equal(landscape.grid.w,137);
 assert.equal(landscape.patch.orientation,'landscape');
});
test('Medida de partida maior que a nova grade permite encontrar várias páginas manuais',()=>{
 const source={...blankProject(),w:185};
 const {grid}=distribute(source,5,{grid:'manual',cols:2,rows:1});
 assert.deepEqual([grid.pages,grid.total,grid.cols,grid.rows],[3,5,2,1]);
 assert.equal(grid.cells(2).length,1);
 const {next,patch}=distribute({...source,grid:'manual',cols:4,rows:7},2,{grid:'auto',cols:'',rows:'',gy:2});
 assert.equal(patch.grid,'auto');
 assert.deepEqual([next.cols,next.rows],[4,7]);
});
test('O ajuste da folha mista respeita o encaixe e a escala das outras peças',()=>{
 const source={...example(),mixed:true,active:1,packing:'auto'};
 source.arts.forEach((art,i)=>{
  art.qty=i?3:1;
  art.format={shape:'circle',w:i?38:100,h:i?38:100,radius:0};
 });
 const {next,grid}=distribute(source,2,{grid:'manual',cols:3,rows:2,mx:8,my:6,gx:3,gy:2,orientation:'landscape'});
 assert.equal(next.grid,source.grid);assert.equal(next.packing,'auto');
 assert.equal(next.arts[0],source.arts[0]);
 assert.deepEqual([grid.total,grid.width,grid.height,grid.x,grid.y],[3,297,210,8,6]);
});
test('Distribuir uma planilha preserva os dados e as quantidades por registro',()=>{
 const source=blankProject();
 source.batch={fields:['Nome'],rows:[{values:['Ana'],qty:5},{values:['Bia'],qty:2}]};
 source.arts=[Batch.makeArt(source.batch,null,layout(source))];
 const {next,grid}=distribute(source,99,{grid:'manual',cols:'2',rows:'2',mx:7.5});
 assert.equal(next.batch,source.batch);
 assert.equal(next.arts[0].qty,7);
 assert.equal(grid.pages,2);
 assert.deepEqual(Array.from(grid.cells(1),c=>c.id),[0,1,1]);
});
test('Não aplica ajustes vazios, incompletos, fora dos limites ou posições usadas',()=>{
 const source=blankProject();
 for(const extra of [{cols:'1.5'},{rows:0},{rows:101},{mx:'3,555'},{my:'1e2'},{gy:''},{gx:201},{my:-1},
  {orientation:'x'},{grid:'custom'}]){
  assert.throws(()=>GrowPanel.distribute(source,{...source,grid:'manual',...extra}));
 }
 const used=GrowPanel.distribute({...source,skip:3},source);
 assert.match(Grow.plan(used).error,/reinicie/);
});

// Exercita os eventos do diálogo com os controles definidos pelo próprio HTML.
function openPanel(source){
 const calls=[],rendered=[];
 const nodes=new Map(),$=id=>nodes.get(id);
 let pending;
 function element(id){
  let value='';
  nodes.set(id,{isConnected:true,checked:false,style:{setProperty(){}},setAttribute(){},
   set value(n){value=String(n)},get value(){return value}});
 }
 element('dialog');
 Object.assign($('dialog'),{addEventListener(name,fn){this.cleanup=fn},close(){this.open=false;this.cleanup()}});
 Object.assign(ctx,{s:source,L:layout(source),fmt:n=>String(n).replace('.',','),selected:()=>source.arts[0],
  busy:false,importing:false,ready:()=>true,artName:()=>'',fontsLoaded:Promise.resolve(),$,
  modal(title,html){
   $('dialog').open=true;
   for(const match of html.matchAll(/\bid="([^"]+)"/g))element(match[1]);
  },
  requestAnimationFrame:fn=>{pending=fn;return 1},cancelAnimationFrame:()=>{pending=null},
  txt:(id,text)=>{$(id).textContent=text},paintSheet:(canvas,p,g)=>rendered.push(g),
  update:patch=>calls.push(patch),notify(){},page:0,mode:'sheet',zoom:1,offset:{}});
 function input(id,value){$(id).value=value;$(id).oninput()}
 function frame(){const fn=pending;pending=null;fn()}
 function check(id,checked){$(id).checked=checked;$(id).onchange();frame()}
 GrowPanel.open();frame();
 return {$,calls,rendered,input,check,frame,latest:()=>rendered.at(-1)};
}
test('Arrastar recalcula a folha sem gravar e confirmar aplica todos os ajustes de uma vez',()=>{
 const source=blankProject(),before=JSON.stringify(source);
 const {$,calls,rendered,input,frame}=openPanel(source);
 input('growCountRange',54);frame();
 assert.equal($('growCount').value,'54');
 $('growDistTab').onclick();
 assert.equal($('growDistribution').hidden,false);
 $('growManual').onclick();frame();
 input('grow-slide-cols',6);input('grow-rows',9);
 input('grow-slide-gx',2.5);input('grow-my','6,5');
 assert.equal($('growApply').disabled,true);
 frame();
 assert.deepEqual([$('grow-cols').value,$('grow-slide-rows').value,$('grow-gx').value,$('grow-slide-my').value],['6','9','2,5','6.5']);
 const last=rendered.at(-1);
 assert.deepEqual([last.cols,last.rows,last.total,last.pages],[6,9,54,1]);
 assert.equal(JSON.stringify(source),before);
 input('grow-gx','');frame();
 assert.equal($('growApply').disabled,true);
 $('growApply').onclick();assert.equal(calls.length,0);
 $('growCancel').onclick();assert.equal(JSON.stringify(source),before);
 GrowPanel.open();frame();
 input('growCount',2);frame();
 input('growRange',12000);frame();
 $('growDistTab').onclick();input('grow-slide-gy',5);frame();
 assert.equal(rendered.at(-1).w,120);
 $('growApply').onclick();
 assert.equal(calls.length,1);
 assert.deepEqual([calls[0].arts[0].qty,calls[0].gy,calls[0].w],[2,5,120]);
});

function squareOnA4(){
 const s=blankProject();
 s.arts[0].qty=1;
 return {...s,shape:'rect',w:100,h:100,radius:0,grid:'manual',cols:1,rows:2,mx:0,my:0,gx:0,gy:0};
}
test('Uma por folha libera a linha vazia da A4 e permite deslizar além de 148,5 mm',()=>{
 const source=squareOnA4(),before=JSON.stringify(source);
 const {$,calls,latest,input,check,frame}=openPanel(source);
 assert.deepEqual([latest().w,latest().h,latest().rows],[148.5,148.5,2]);
 assert.equal($('growSingleBox').hidden,false);
 assert.equal($('growPaperRow').hidden,true);
 check('growSingle',true);
 assert.equal($('growPaperRow').hidden,false);
 assert.equal($('growGridOptions').hidden,true);
 assert.equal(+$('growRange').max,21000);
 assert.deepEqual([latest().w,latest().h,latest().cols,latest().rows],[210,210,1,1]);
 input('growRange',19025);frame();
 assert.deepEqual([latest().w,latest().h],[190.25,190.25]);
 check('growSingle',false);
 assert.equal($('growGridOptions').hidden,false);
 assert.deepEqual([latest().cols,latest().rows,+$('growRange').max],[1,2,14850]);
 check('growSingle',true);
 check('growPaperShape',true);
 assert.deepEqual([latest().w,latest().h],[210,297]);
 $('growOrig').onclick();frame();
 assert.equal($('growPaperShape').checked,false);
 assert.deepEqual([latest().w,latest().h],[100,100]);
 $('growCancel').onclick();
 assert.equal(calls.length,0);
 assert.equal(JSON.stringify(source),before);
});
test('As cópias de uma por folha saem em páginas distintas e voltam iguais após salvar',()=>{
 const source=squareOnA4(),before=JSON.stringify(source);
 const {$,calls,latest,input,check,frame}=openPanel(source);
 check('growSingle',true);
 input('growCount',3);frame();
 assert.deepEqual([latest().w,latest().h,latest().total,latest().pages],[210,210,3,3]);
 assert.equal(calls.length,0);
 $('growApply').onclick();
 assert.equal(calls.length,1);
 assert.equal(JSON.stringify(source),before);
 const g=layout(readSaved({matriz:3,project:{...source,...calls[0]}}));
 assert.deepEqual([g.cols,g.rows,g.pages,g.total],[1,1,3,3]);
 for(let i=0;i<3;i++){
  assert.equal(g.cells(i).length,1);
  assert.deepEqual(g.cells(i),latest().cells(i));
 }
});
test('O formato da folha respeita as margens, a orientação e a proporção original ao desligar',()=>{
 const source=squareOnA4();
 const {$,calls,latest,input,check,frame}=openPanel(source);
 check('growSingle',true);
 check('growPaperShape',true);
 $('growDistTab').onclick();
 input('grow-mx',5);input('grow-my',7);frame();
 assert.deepEqual([latest().w,latest().h],[200,283]);
 $('growLandscape').onclick();frame();
 assert.deepEqual([latest().w,latest().h,latest().x,latest().y],[287,196,5,7]);
 $('growSizeTab').onclick();
 check('growPaperShape',false);
 assert.deepEqual([latest().w,latest().h],[196,196]);
 check('growPaperShape',true);
 $('growApply').onclick();
 assert.equal(calls.length,1);
 const g=layout({...source,...calls[0]});
 assert.deepEqual([g.width,g.height,g.w,g.h,g.x,g.y],[297,210,287,196,5,7]);
});
test('Tamanho atual só restaura a medida exata se ela couber na nova orientação',()=>{
 const source={...squareOnA4(),w:180,h:260,rows:1};
 const {$,check,frame,latest}=openPanel(source);
 check('growSingle',true);
 check('growPaperShape',true);
 $('growLandscape').onclick();frame();
 assert.deepEqual([latest().w,latest().h],[297,210]);
 assert.equal($('growOrig').disabled,true);
 $('growOrig').onclick();
 assert.equal($('growPaperShape').checked,true);
 $('growPortrait').onclick();frame();
 assert.equal($('growOrig').disabled,false);
 $('growOrig').onclick();frame();
 assert.deepEqual([latest().w,latest().h],[180,260]);
 $('growCancel').onclick();
});
test('Preencher com a foto é opcional, centraliza a cópia e preserva o arquivo de origem',()=>{
 const source=squareOnA4();
 Object.assign(source.arts[0],{...example().arts[0],qty:1,fit:'contain',scale:85,dx:2,dy:-3});
 const original=JSON.stringify(source);
 for(const fill of [false,true]){
  const {$,check,calls}=openPanel(source);
  assert.equal($('growCoverRow').hidden,true);
  check('growSingle',true);
  assert.equal($('growCoverRow').hidden,false);
  check('growPaperShape',true);
  check('growCover',true);
  if(!fill)check('growCover',false);
  $('growApply').onclick();
  const saved=readSaved({matriz:3,project:{...source,...calls[0]}});
  const [a]=saved.arts;
  assert.deepEqual([saved.w,saved.h],[210,297]);
  assert.deepEqual([a.fit,a.scale,a.dx,a.dy],fill?['cover',100,0,0]:['contain',85,4.2,-6.3]);
  assert.equal(a.src,source.arts[0].src);
  assert.equal(JSON.stringify(source),original);
 }
});
test('Uma por folha respeita o limite do PDF e mantém redondas sem alteração de formato',()=>{
 const source={...squareOnA4(),shape:'circle'};
 const {$,calls,latest,input,check,frame}=openPanel(source);
 check('growSingle',true);
 assert.equal($('growPaperRow').hidden,true);
 input('growCount',251);frame();
 assert.equal($('growApply').disabled,true);
 assert.match($('growNote').textContent,/250/);
 $('growApply').onclick();
 assert.equal(calls.length,0);
 input('growCount',250);frame();
 assert.equal($('growApply').disabled,false);
 assert.deepEqual([latest().w,latest().h,latest().pages],[210,210,250]);
 $('growCancel').onclick();
});
