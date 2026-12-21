'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const engine=vm.createContext({});
for(const file of ['samples','layers','engine'])
 vm.runInContext(fs.readFileSync('dist/'+file+'.js','utf8'),engine);
const {example,layout,compareSheets,readSaved,blankProject}=engine;
function setup(values,extra={}){
 const p=example();
 p.arts=values.map((qty,i)=>({...p.arts[i%2],qty}));
 return Object.assign(p,extra);
}
const ids=(g,i)=>Array.from(g.cells(i),c=>c.id);
function compareDialog(s){
 const nodes={},patches=[],views=[];
 const $=id=>nodes[id];
 function modal(title,html){
  nodes.dialog={open:true,close(){this.open=false}};
  for(const [,id] of html.matchAll(/id="([^"]+)"/g)){
   const drawn=[],scales=[];
   const ctx={drawn,save(){},restore(){},translate(){},fillRect(){},fill(){},scale(...args){scales.push(args)}};
   nodes[id]={isConnected:true,options:[],selectedIndex:-1,drawn,scales,
    getContext:()=>ctx,classList:{toggle(){}},append(item){this.options.push(item)},
    replaceChildren(){this.options=[];this.selectedIndex=-1}};
  }
 }
 const scope=vm.createContext({s,L:layout(s),page:2,location:{protocol:'file:'},layout,compareSheets,
  modal,$,txt:(id,value)=>{$(id).textContent=value},fmt:n=>String(n).replace('.',','),
  parse:value=>Number(value.replace(',','.')),bounded:engine.bounded,notify(){},
  document:{querySelector:()=>null,createElement:()=>({})},outline:(ctx,c)=>ctx.drawn.push(c),
  update:patch=>{patches.push(patch);Object.assign(s,patch)},changeMode:value=>views.push(value)});
 for(const file of ['variants','studio'])vm.runInContext(fs.readFileSync('dist/'+file+'.js','utf8'),scope);
 vm.runInContext('Studio.compare()',scope);
 const choose=pattern=>{
  const menu=nodes.compareChoice;
  menu.selectedIndex=menu.options.findIndex(o=>!o.disabled&&pattern.test(o.textContent));
  assert.ok(menu.selectedIndex>=0);
  menu.onchange();
 };
 return {nodes,patches,views,scope,choose};
}
test('Comparação lado a lado preserva a primeira folha, a calibração e o projeto até aplicar',()=>{
 const p=setup([68,68],{shiftX:1,shiftY:-.2,skip:1,mirror:true}),original=JSON.stringify(p);
 const {nodes:n,patches,views,scope,choose}=compareDialog(p);
 assert.equal(n.currentPages.textContent,'3 folhas');
 assert.equal(n.otherPages.textContent,'2 folhas');
 assert.equal(n.compareDelta.textContent,'Economiza 1 folha.');
 assert.equal(n.currentPaper.drawn.length,49);
 assert.equal(n.otherPaper.drawn.length,69);
 assert.ok(n.otherPaper.drawn.every(c=>c.shape==='circle'));
 assert.deepEqual(n.currentPaper.scales.at(-1),[-1,1]);
 choose(/Paisagem.*0,8 mm/);
 assert.match(n.otherType.textContent,/Paisagem/);
 assert.ok(n.otherPaper.width>n.otherPaper.height);
 assert.equal(JSON.stringify(p),original);assert.equal(scope.page,2);
 assert.equal(patches.length,0);
 scope.L=layout(p); // A chegada de uma imagem também pode redesenhar a mesma folha.
 n.compareApply.onclick();
 assert.equal(patches.length,1);assert.equal(scope.page,0);assert.deepEqual(views,['sheet']);
 assert.equal(p.orientation,'landscape');assert.equal(p.gx,.8);
 assert.equal(p.skip,1);assert.equal(p.shiftX,1);
 assert.equal(layout(p).pages,2);
 n.compareApply.onclick();assert.equal(patches.length,1);
});
test('Comparação indica empate ou gasto extra e bloqueia valores inválidos e projeto trocado',()=>{
 const p=setup([70,70],{gx:.8,gy:.8});
 const {nodes:n,scope,patches,choose}=compareDialog(p);
 assert.equal(n.compareDelta.textContent,'Mesmo total de folhas.');
 n.compareGap.value='12,48';n.compareGap.oninput();
 choose(/Retrato.*12,48 mm/);
 assert.equal(n.compareDelta.textContent,'Usa 2 folhas a mais.');
 n.compareGap.value='';n.compareGap.oninput();n.compareGap.onblur();
 assert.equal(n.compareApply.disabled,true);assert.equal(n.otherPaper.hidden,true);
 n.compareApply.onclick();assert.equal(patches.length,0);
 n.compareGap.value='1';n.compareGap.oninput();assert.equal(n.compareApply.disabled,false);
 scope.s=example();n.compareApply.onclick();
 assert.match(n.compareDelta.textContent,/projeto mudou/);assert.equal(patches.length,0);
});
test('Grades incompatíveis ficam bloqueadas e as posições usadas continuam vazias na alternativa',()=>{
 const p=setup([35,35],{gx:.8,gy:.8,omit:[1,3],slotCols:7,slotRows:10});
 const {nodes:n,patches}=compareDialog(p);
 assert.equal(n.compareApply.disabled,true);assert.match(n.compareDelta.textContent,/grade mudou/);
 n.compareGap.value='0,7';n.compareGap.oninput();
 assert.equal(n.compareApply.disabled,false);assert.equal(n.otherPaper.drawn.length,68);
 assert.equal(n.compareChoice.options.filter(o=>!o.disabled).length,1);
 n.compareApply.onclick();assert.equal(patches.length,1);
 assert.deepEqual(p.omit,[1,3]);assert.equal(layout(p).cells(0).length,68);
});
test('Folha mista mostra as duas formas e a economia sem aplicar a opção ao fechar',()=>{
 const p=setup([1,4],{mixed:true,shape:'rect',mx:5,my:5,gx:2,gy:2});
 p.arts[0].format={shape:'rect',w:105,h:220,radius:0};
 p.arts[1].format={shape:'oval',w:89,h:69,radius:0};
 const original=JSON.stringify(p),{nodes:n,patches,choose}=compareDialog(p);
 assert.equal(n.compareGap,undefined);assert.equal(n.currentPages.textContent,'2 folhas');
 assert.equal(n.otherPages.textContent,'1 folha');assert.equal(n.compareDelta.textContent,'Economiza 1 folha.');
 assert.deepEqual(new Set(n.otherPaper.drawn.map(c=>c.shape)),new Set(['rect','circle']));
 choose(/Por altura/);choose(/Automático/);
 n.dialog.close();n.compareApply.onclick();assert.equal(patches.length,0);
 assert.equal(JSON.stringify(p),original);
 const fresh=compareDialog(p);
 fresh.choose(/Automático/);fresh.nodes.compareApply.onclick();
 assert.deepEqual(Object.keys(fresh.patches[0]).sort(),['orientation','packing']);
 assert.equal(p.packing,'auto');assert.equal(layout(p).pages,1);
});
test('Atualização distingue a instalação inicial e só recarrega após ação explícita e gravação',async()=>{
 let change,reloads=0,saved=false;
 const service={controller:null,addEventListener(k,fn){assert.equal(k,'controllerchange');change=fn}};
 const nodes={
  offlineBadge:{classList:{toggle(){}},querySelector:()=>({}),setAttribute(){}},
  upgradePanel:{hidden:true},applyUpdate:{isConnected:true},dialog:{open:true},updateStatus:{}
 };
 const scope=vm.createContext({location:{protocol:'https:',reload(){reloads++}},
  document:{querySelector:()=>({})},$:key=>nodes[key],Library:{prepareReload:async()=>saved},busy:false,importing:false});
 const src=fs.readFileSync('dist/studio.js','utf8').replace('return {sync,init,help,compare};','return {watchUpdates,reloadEditor};');
 const api=vm.runInContext(src+'\nStudio',scope);
 api.watchUpdates(service);
 service.controller={};change();
 assert.equal(nodes.upgradePanel.hidden,true);
 change();assert.equal(nodes.upgradePanel.hidden,true);
 service.controller={};change();
 assert.equal(nodes.upgradePanel.hidden,false);assert.equal(reloads,0);
 await api.reloadEditor();assert.equal(reloads,0);assert.match(nodes.updateStatus.textContent,/Baixar cópia/);
 saved=true;scope.busy=true;
 await api.reloadEditor();assert.equal(reloads,0);
 scope.busy=false;nodes.dialog.open=false;
 await api.reloadEditor();assert.equal(reloads,0);
 nodes.dialog.open=true;nodes.applyUpdate.disabled=false;
 await api.reloadEditor();assert.equal(reloads,1);
});
test('A composição de 90 + 60 se repete como 30 + 20 em cada folha',()=>{
 const g=layout(setup([90,60],{order:'repeat'}));
 assert.equal(g.pages,3);
 for(let i=0;i<3;i++)assert.deepEqual(ids(g,i),[...Array(30).fill(0),...Array(20).fill(1)]);
});
test('Intercalar pula as artes zeradas e não reinicia a sequência a cada página',()=>{
 const g=layout(setup([3,0,1,5],{order:'mix',grid:'manual',cols:2,rows:2}));
 assert.deepEqual(ids(g,0),[0,2,3,0]);
 assert.deepEqual(ids(g,1),[3,0,3,3]);
 assert.deepEqual(ids(g,2),[3]);
});
test('Quantidades e limites se conservam em grades parciais e sobras de até 12 artes',()=>{
 for(let i=1;i<=120;i++){
  const quantities=Array.from({length:i%12+1},(_,j)=>(i*73+j*17)%79);
  for(const order of ['group','repeat','mix']){
   const g=layout(setup(quantities,{order}));
   const totals=quantities.map(()=>0);
   for(let p=0;p<g.pages;p++){
    const entries=ids(g,p);
    assert.equal(entries.length,Math.min(g.per,g.total-p*g.per));
    entries.forEach(id=>totals[id]++);
   }
   assert.deepEqual(totals,quantities);
  }
 }
});
test('Comparador encontra 70 sem mudar as medidas, calibração ou quantidades',()=>{
 const base=setup([70,70],{shiftX:1,shiftY:-.2}), original=JSON.stringify(base);
 const results=compareSheets(base,.8);
 assert.equal(layout(base).pages,3);
 assert.equal(results.length,4);
 const {grid,patch}=results[0];
 assert.equal(grid.per,70);assert.equal(grid.pages,2);
 assert.equal(grid.x.toFixed(2),'4.62');assert.equal(grid.y.toFixed(2),'3.30');
 assert.deepEqual(Object.keys(patch).sort(),['grid','gx','gy','orientation']);
 assert.equal(JSON.stringify(base),original);
 assert.equal(compareSheets(base,0)[0].grid.per,70);
});
test('Calibração desloca todas as posições e rejeita qualquer borda fora do papel',()=>{
 const base=example(),g=layout({...base,shiftX:-1.7,shiftY:.8});
 const cells=layout(base).cells(0);
 g.cells(0).forEach(({x,y},i)=>{
  assert.ok(Math.abs(x-cells[i].x+1.7)<1e-6);assert.ok(Math.abs(y-cells[i].y-.8)<1e-6);
 });
 for(const shifts of [{shiftX:10},{shiftX:-10},{shiftY:4},{shiftY:-4}]){
  const invalid=layout({...base,...shifts});
  assert.match(invalid.error,/fora/);assert.equal(invalid.cells(0).length,0);
 }
});
test('Formato 3 salva texto curvo, correção e ordem. Versão 2 sem campos novos continua válida',()=>{
 const p=blankProject();
 p.order='mix';p.shiftX=-1.1;
 p.arts[0].layers=[{type:'text',text:'Café',bold:true,hidden:false,arc:'top',color:'#123456',size:2,radius:8,x:0,y:1,angle:0}];
 const roundTrip=project=>readSaved({matriz:3,project:JSON.parse(JSON.stringify(project))});
 assert.deepEqual(JSON.parse(JSON.stringify(roundTrip(p))),JSON.parse(JSON.stringify(p)));
 assert.throws(()=>roundTrip({...p,shiftY:100}));
 assert.throws(()=>roundTrip({...p,order:'fora'}));
 const before=example();
 delete before.order;delete before.shiftX;delete before.shiftY;before.arts.forEach(a=>delete a.layers);
 const migrated=readSaved({matriz:2,project:before});
 assert.equal(migrated.order,'group');assert.equal(migrated.shiftX,0);assert.equal(migrated.arts[0].layers.length,0);
});
