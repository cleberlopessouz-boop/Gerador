'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
const vm = require('node:vm'), path = require('node:path'), fs = require('node:fs');

const env = vm.createContext({artName:a=>a.file,window:{},setTimeout});
for (const file of ['samples','qr','codes','layers','engine','batch','extras','preflight']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/'+file+'.js'),'utf8'),env,{filename:file+'.js'});
}
const {Preflight,blankProject,layout,example} =
  vm.runInContext('({Preflight,blankProject,layout,example})',env);

// A mesma composição de matrizes da tela, com uma fonte monoespaçada de teste.
function context() {
  let m = {a:1,b:0,c:0,d:1,e:0,f:0};
  const stack = [];
  return {
    save(){stack.push(m)},
    restore(){m=stack.pop()},
    getTransform(){return m},
    translate(x,y){const {a,b,c,d,e,f}=m;m={a,b,c,d,e:a*x+c*y+e,f:b*x+d*y+f}},
    scale(x,y){const {a,b,c,d}=m;m={...m,a:a*x,b:b*x,c:c*y,d:d*y}},
    rotate(angle){
      const {a,b,c,d}=m, x=Math.cos(angle), y=Math.sin(angle);
      m={...m,a:a*x+c*y,b:b*x+d*y,c:c*x-a*y,d:d*x-b*y};
    },
    measureText(text){
      const height=parseFloat(this.font.split(' ')[1])*.8, width=text.length*height*.75;
      return {width,actualBoundingBoxLeft:width/2,actualBoundingBoxRight:width/2,
        actualBoundingBoxAscent:height/2,actualBoundingBoxDescent:height/2};
    }
  };
}
env.surface = (w,h) => {
  if (w===1) return {getContext:context};
  const data=new Uint8ClampedArray(w*h*4);
  return {getContext:()=>({
    drawImage(im){
      for (let y=0;y<h;y++) for (let x=0;x<w;x++)
        if (!im.transparent || Math.hypot(x-w/2,y-h/2)<w/4) data[(x+w*y)*4+3]=255;
    },
    getImageData(){return {data}}
  })};
};
const loaded = new Map([
  ['photo',{width:300,height:100}],
  ['tiny',{width:32,height:32}],
  ['logo',{width:800,height:800,transparent:true}],
  ['qr',{width:232,height:232}]
]);
function project(layers=[],changes={}) {
  const state = {...blankProject(),shape:'rect',w:40,h:20,radius:0,...changes};
  state.arts[0].layers = layers;
  return state;
}
const inspect = s => Preflight.inspect(s,layout(s),loaded,a=>loaded.get(a.src));
const image = {type:'image',file:'Marca',src:'photo',size:15,angle:0,x:0,y:0,hidden:false};
const qr = {...image,src:'qr',size:11,qrText:'Olá'};
const text = {type:'text',arc:'straight',text:'Texto',size:4,angle:0,radius:7,x:0,y:0,hidden:false};

test('QR e barras consideram a área segura, inclusive com rotação',()=>{
  const Codes=vm.runInContext('Codes',env);
  const state=project([],{w:30,h:30,safe:3});
  const code={...Codes.create('qr',layout(state),'TEST'),size:12,x:8};
  state.arts[0].layers=[code];
  assert.match(inspect(state)[0].message,/área segura/);
  code.x=0;
  assert.equal(inspect(state).length,0);
  code.angle=45;code.x=5;
  assert.match(inspect(state)[0].message,/área segura/);
  state.arts[0].layers=[{...Codes.create('ean13',layout(state),'4006381333931'),size:26}];
  assert.match(inspect(state)[0].message,/área segura/);
});

test('Revisão calcula a largura impressa de QR, QR antigo e barras dentro da figurinha',()=>{
  const Codes=vm.runInContext('Codes',env);
  const state=project([],{w:30,h:30,safe:0});
  for(const code of [{...Codes.create('qr',layout(state),'TEST'),size:12},{...qr,size:12}]){
    state.arts[0].layers=[code];state.arts[0].sticker=0;
    assert.equal(inspect(state).length,0);
    state.arts[0].sticker=5;
    assert.match(inspect(state)[0].message,/15,3 mm/);
  }
  state.w=40;
  state.arts[0].layers=[{...Codes.create('ean13',layout(state),'4006381333931'),size:32}];
  assert.match(inspect(state)[0].message,/largura/);
});

test('Exclui fundo em branco, arte sem cópias e elementos ocultos',()=>{
  const state=project([{...image,src:'tiny',hidden:true},{...text,y:10,hidden:true}]);
  state.arts.push({...state.arts[0],src:'tiny',qty:0,layers:[{...qr,size:4}]});
  assert.equal(inspect(state).length,0);
  state.arts[0].src='tiny';
  state.arts[0].layers.unshift({type:'base',hidden:true});
  assert.equal(inspect(state).length,0);
});

test('O enquadramento e a escala alteram a resolução do fundo, sem alertar pelo preenchimento intencional',()=>{
  const state=project([],{shape:'circle',w:40});
  const art=state.arts[0];
  Object.assign(art,{src:'photo',fit:'contain',angle:17});
  assert.equal(inspect(state).length,0);
  art.fit='cover';
  assert.match(inspect(state)[0].message,/63 ppp/);
  Object.assign(art,{fit:'contain',scale:200});
  assert.match(inspect(state)[0].message,/95 ppp/);
  Object.assign(art,{scale:100,dx:20});
  assert.match(inspect(state)[0].message,/centro da imagem/);
  const samples=example();
  assert.equal(Preflight.inspect(samples,layout(samples),loaded,()=>({width:800,height:800})).length,0);
});

test('Resolução de cada imagem, rotação e transparência da camada',()=>{
  assert.equal(inspect(project([image])).length,0);
  const low=inspect(project([{...image,src:'tiny',size:10}]));
  assert.equal(low.length,1);
  assert.match(low[0].message,/81 ppp/);
  assert.match(inspect(project([{...image,size:21,angle:90}]))[0].message,/sair/);
  assert.equal(inspect(project([{...image,src:'logo',size:18}],{shape:'circle',w:20})).length,0);
  assert.match(inspect(project([{...image,src:'logo',size:18,x:8}],{shape:'circle',w:20}))[0].message,/sair/);
});

test('A rotação, os arcos de texto, a margem e a espessura da linha afetam o aviso',()=>{
  assert.equal(inspect(project([text])).length,0);
  assert.match(inspect(project([{...text,y:8}]))[0].message,/perto/);
  assert.match(inspect(project([{...text,y:9}]))[0].message,/sair/);
  assert.match(inspect(project([{...text,angle:90,y:5}]))[0].message,/sair/);
  for (const arc of ['top','bottom']) {
    assert.equal(inspect(project([{...text,arc,radius:6}])).length,0);
    assert.match(inspect(project([{...text,arc,radius:10}]))[0].message,/sair/);
  }
  assert.equal(inspect(project([{...text,y:7}],{line:1,guide:false})).length,0);
  assert.match(inspect(project([{...text,y:7}],{line:1}))[0].message,/perto/);
});

test('QR Code distingue tamanho, proximidade e corte da margem em retângulos arredondados e ovais',()=>{
  assert.equal(inspect(project([qr])).length,0);
  assert.match(inspect(project([{...qr,size:9}]))[0].message,/10,2 mm/);
  assert.match(inspect(project([{...qr,y:4}]))[0].message,/margem branca.*perto/);
  assert.match(inspect(project([{...qr,x:14,y:4}],{radius:6}))[0].message,/margem branca.*sair/);
  assert.match(inspect(project([{...qr,x:11}],{shape:'oval'}))[0].message,/perto/);
  assert.match(inspect(project([{...qr,x:12}],{shape:'oval'}))[0].message,/sair/);
  assert.match(inspect(project([{...qr,angle:45,y:3}]))[0].message,/sair/);
});

test('Confere todos os registros, respeita a largura ajustada e agrupa repetições por camada',()=>{
  const rows=['A','Texto muito longo','B','Nome muito comprido'].map(name=>({values:[name],qty:2}));
  const state=project([{...text,text:'{Nome}'},{...image,src:'tiny',size:10}],{batch:{fields:['Nome'],rows}});
  state.arts[0].qty=8;
  assert.equal(inspect(state).length,1);
  state.arts[0].layers[0].angle=90;
  const issues=inspect(state);
  assert.equal(issues.length,2);
  assert.equal(issues[0].count,1);
  assert.equal(issues[1].row,2);
  assert.equal(issues[1].count,2);
  assert.match(issues[1].title,/Texto muito longo/);
});

test('Alerta se a própria rasterização do PDF em lote limita a resolução',()=>{
  const rows=[{values:['Ana'],qty:1}];
  const state=project([text],{size:'A3',w:280,h:160,batch:{fields:['Nome'],rows}});
  state.arts[0].qty=1;
  assert.match(inspect(state)[0].title,/Resolução do PDF/);
  delete state.batch;
  assert.equal(inspect(state).length,0);
});

function editor(s) {
  let active;
  const result={events:[],notices:[]},panel={};
  function element(tag){
    const fields = new Map();
    return {
      tag,children:[],classList:{add(){}},tabIndex:-1,
      focus(){result.events.push('focus '+tag)},
      scrollIntoView(){result.events.push('scroll '+tag)},
      append(...children){this.children.push(...children)},
      setAttribute(){},
      querySelector(key){
        if (!fields.has(key)) fields.set(key,element(key));
        return fields.get(key);
      },
      showModal(){active=this;this.open=true},
      close(value){this.returnValue=value;this.open=false;this.onclose?.()},
      remove(){active=null}
    };
  }
  const {Layers,Batch}=vm.runInContext('({Layers,Batch})',env);
  Layers.selectLayer=layer=>{result.selected=layer;result.events.push('layer');return true};
  Object.assign(env,{s,L:layout(s),ready:()=>true,fontsLoaded:Promise.resolve(),page:0,historyKey:'previous',
    $:id=>panel[id]??=element(id),notify:message=>result.notices.push(message),
    changeTab:tab=>result.events.push('tab '+tab),changeMode:mode=>result.events.push('mode '+mode),
    images:loaded,getArt:a=>loaded.get(a.src),document:{createElement:element,body:element('body')}});
  Preflight.init();
  return {result,Batch,get active(){return active},review:()=>panel.preflight.querySelector('button').onclick(),
    jumps:()=>active.querySelector('ul').children.flatMap(li=>li.children.filter(item=>item.className==='print-jump'))};
}

test('Só interrompe o PDF com avisos. Voltar e Esc cancelam, prosseguir autoriza uma exportação',async()=>{
  const s=project([text]), ui=editor(s);
  assert.equal(await Preflight.confirm(),true);
  assert.equal(ui.active,undefined);
  s.arts[0].layers[0]={...text,text:'<img src=x>',y:11};
  for (const choice of ['.outline','escape','.primary']) {
    const answer=Preflight.confirm();
    await new Promise(resolve=>setImmediate(resolve));
    const active=ui.active;
    assert.equal(active.tag,'dialog');
    assert.ok(!active.innerHTML.includes('<img'));
    assert.match(active.querySelector('ul').children[0].children[0].textContent,/<img src=x>/);
    if (choice==='escape') active.close();
    else active.querySelector(choice).onclick();
    assert.equal(await answer,choice==='.primary');
    assert.equal(ui.active,null);
  }
  assert.deepEqual(ui.result.events,[]);
});

test('O atalho cancela o PDF, abre a camada original e o primeiro registro com falha da seleção',async()=>{
  const rows=['A','Texto muito longo','B','Nome muito comprido'].map(name=>({values:[name],qty:2}));
  const layer={...text,text:'{Nome}',angle:90},base={type:'base',hidden:true};
  const s=project([base,layer,text],{batch:{fields:['Nome'],rows}});
  s.arts[0].qty=8;
  const ui=editor(s),before=JSON.stringify(s);
  for(const [chosen,n] of [[undefined,2],[new Set([2,3]),4]]) {
    const answer=Preflight.confirm(chosen);
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(ui.jumps().length,1);
    const [button]=ui.jumps();
    assert.equal(button.textContent,'Ajustar camada · Registro '+n);
    button.onclick();
    assert.equal(await answer,false);
    assert.equal(ui.active,null);
    assert.equal(ui.Batch.index,n-1);
    assert.equal(ui.result.selected,layer);
    assert.deepEqual(ui.result.events.splice(0),['mode one','tab layers','layer','focus ly-heading','scroll ly-heading']);
    assert.equal(JSON.stringify(s),before);
    assert.equal(env.historyKey,'');
  }
});

test('A revisão em Corte abre a arte certa da folha mista e não altera seus dados',async()=>{
  const s=project([],{mixed:true});
  s.arts[0].qty=1;
  const code={...qr,size:5,locked:true};
  s.arts.push({...s.arts[0],src:'tiny',layers:[code],format:{shape:'rect',w:32,h:18}});
  const ui=editor(s),before=JSON.stringify(s.arts);
  for(const [number,label,events] of [
    [0,'Ajustar imagem',['tab image','mode one','focus editing','scroll editing']],
    [1,'Ajustar camada',['tab layers','layer','focus ly-heading','scroll ly-heading']]
  ]) {
    s.active=0;
    const answer=ui.review();
    await new Promise(resolve=>setImmediate(resolve));
    const button=ui.jumps()[number];
    assert.equal(button.textContent,label);
    button.onclick();
    assert.equal(await answer,false);
    assert.equal(s.active,1);
    assert.deepEqual(ui.result.events.splice(0),events);
  }
  assert.equal(ui.result.selected,code);
  assert.equal(JSON.stringify(s.arts),before);
});

test('Uma reimpressão temporária ou uma troca de projeto não permite saltar para outra arte',async()=>{
  const s=project([{...text,y:12}]),ui=editor(s);
  const temporary={...s,arts:s.arts.map(a=>({...a,qty:1}))};
  const answer=Preflight.confirm(new Set([0]),temporary,layout(temporary));
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(ui.jumps().length,0);
  ui.active.querySelector('.outline').onclick();
  assert.equal(await answer,false);
  const pending=Preflight.confirm();
  await new Promise(resolve=>setImmediate(resolve));
  env.s=project([text]);
  ui.jumps()[0].onclick();
  assert.equal(await pending,false);
  assert.deepEqual(ui.result.events,[]);
  assert.match(ui.result.notices[0],/mudou/);
});

test('Avisos gerais apontam para o formato ou para as marcas nas margens',async()=>{
  const s=project([],{shape:'oval',w:280,h:160,size:'A3',edgeMarks:true,
    batch:{fields:['Nome'],rows:[{values:['Lia'],qty:1}]}});
  s.arts[0].qty=1;
  const ui=editor(s);
  for(const [n,label,focus] of [[0,'Ver marcas','edgeMarks'],[1,'Ajustar formato','shapeSize']]){
    const pending=ui.review();
    await new Promise(resolve=>setImmediate(resolve));
    const button=ui.jumps()[n];
    assert.equal(button.textContent,label);
    button.onclick();
    assert.equal(await pending,false);
    assert.deepEqual(ui.result.events.slice(-2),['focus '+focus,'scroll '+focus]);
  }
});

test('Editor e revisão usam os mesmos limites de sombra, contorno e figurinha, inclusive em arcos',()=>{
  const Layers=vm.runInContext('Layers',env);
  const withEffects={...text,shadow:'#121212',shadowSize:15,outline:'#feaa88',outlineSize:10};
  const risks=new Set();
  for(const sticker of [0,3])for(const arc of ['straight','top','bottom'])for(const angle of [0,45,90]){
    for(const x of [0,7,13,17]){
      const layer={...withEffects,arc,angle,x};
      const p=project([layer],{guide:false,safe:1});
      p.arts[0].sticker=sticker;
      const risk=Layers.fitRisk(layer,layout(p),loaded,1,1-sticker/10);
      risks.add(risk);
      const [issue]=inspect(p);
      if(!risk)assert.equal(issue,undefined);
      else assert.match(issue.message,risk===2?/sair da etiqueta/:/perto do corte/);
    }
  }
  assert.deepEqual(risks,new Set([0,1,2]));
  const p=project([{...image,x:12}],{guide:false,safe:1});
  assert.match(inspect(p)[0].message,/perto do corte/);
  p.arts[0].sticker=2;
  assert.equal(inspect(p).length,0);
});

function batchProject(n=1000){
  const rows=Array.from({length:n},(_,i)=>({values:[i%2?'Nome para testar':'A'],qty:1}));
  const p=project([{...text,text:'{Nome}',angle:90}],{batch:{fields:['Nome'],rows}});
  p.arts[0].qty=n;
  return p;
}

test('Mil registros preservam a contagem e medem cada texto repetido uma só vez por camada',async()=>{
  const p=batchProject(),grid=layout(p),progress=[];
  const Layers=vm.runInContext('Layers',env),measure=Layers.fitRisk;
  let calls=0,yields=0;
  Layers.fitRisk=(...args)=>{calls++;return measure(...args)};
  env.scheduler={async yield(){yields++}};
  try{
    const matches=await Preflight.warningRows(p,grid,loaded,()=>null,(done,total)=>progress.push([done,total]));
    assert.ok(yields>=15);
    assert.equal(calls,2);
    assert.deepEqual(progress.at(-1),[1000,1000]);
    assert.deepEqual([...matches],Array.from({length:500},(_,i)=>i*2+1));
    const [issue]=inspect(p);
    assert.equal(issue.row,2);
    assert.equal(issue.count,500);
    assert.equal(calls,4);
    p.arts[0].layers.push({...image,src:'tiny',size:10});
    assert.equal((await Preflight.warningRows(p,grid,loaded,()=>null)).size,1000);
  }finally{
    Layers.fitRisk=measure;
    delete env.scheduler;
  }
});

test('A busca pode ser cancelada entre blocos sem devolver uma lista parcial',async()=>{
  const p=batchProject(),steps=[];
  const result=await Preflight.warningRows(p,layout(p),loaded,()=>null,n=>steps.push(n),()=>steps.length<2);
  assert.equal(result,null);
  assert.equal(steps.length,2);
  assert.ok(steps.at(-1)<1000);
});

test('Cancelar, Esc e mudança de projeto interrompem a revisão, inclusive antes do PDF',async()=>{
  for(const exit of ['cancel','escape','project']){
    const p=batchProject(),ui=editor(p);
    let resume;
    env.scheduler={yield:()=>new Promise(resolve=>{resume=resolve})};
    try{
      const pending=exit==='escape'?ui.review():Preflight.confirm();
      await new Promise(resolve=>setImmediate(resolve));
      const dialog=ui.active,bar=dialog.querySelector('progress');
      assert.equal(dialog.id,'printScan');
      assert.equal(bar.max,1000);
      assert.ok(bar.value<bar.max);
      assert.equal(await ui.review(),false);
      if(exit==='cancel')dialog.querySelector('button').onclick();
      else if(exit==='escape')dialog.close();
      else env.s=project();
      resume();
      assert.equal(await pending,false);
      assert.equal(ui.active,null);
      assert.deepEqual(ui.result.events,[]);
    }finally{delete env.scheduler}
  }
});

test('O progresso e os avisos em blocos respeitam somente os registros das páginas solicitadas',async()=>{
  const p=batchProject(),ui=editor(p);
  const selection=new Set(Array.from({length:200},(_,i)=>i+400));
  const totals=[];
  env.scheduler={async yield(){totals.push(ui.active.querySelector('progress').max)}};
  try{
    const pending=Preflight.confirm(selection);
    await new Promise(resolve=>setImmediate(resolve));
    assert.ok(totals.length>=3&&totals.every(n=>n===200));
    const [jump]=ui.jumps();
    assert.match(jump.textContent,/Registro 402/);
    assert.match(ui.active.querySelector('ul').children[0].children[0].textContent,/Registro 402 e mais 99/);
    jump.onclick();
    assert.equal(await pending,false);
    assert.equal(ui.Batch.index,401);
    const allSafe=new Set(Array.from({length:500},(_,i)=>i*2));
    assert.equal(await Preflight.confirm(allSafe),true);
    assert.equal(ui.active,null);
  }finally{delete env.scheduler}
});
