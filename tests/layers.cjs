'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
const vm = require('node:vm');
const path = require('node:path');
const fs = require('node:fs');

const env = vm.createContext({images:new Map()});
for (const file of ['samples.js','layers.js','engine.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist',file),'utf8'), env, {filename:file});
}
const {Layers,blankProject,example,layout,readSaved,paintLabel,blankImage,sourcesOf,projectWeight} =
  vm.runInContext('({Layers,blankProject,example,layout,readSaved,paintLabel,blankImage,sourcesOf,projectWeight})',env);
const copy = obj => JSON.parse(JSON.stringify(obj));
const base = {type:'base',hidden:true};
const text = {type:'text',hidden:false,x:0,y:-2.15,angle:25,size:3.2,text:'Açaí',color:'#efddbb',bold:true,arc:'straight',radius:10.5};
const image = {type:'image',hidden:false,x:1,y:2,angle:-5,size:6,file:'Logo.png',src:blankImage};

test('A revisão abre a camada original mesmo com a base oculta e recusa camadas de outra arte',()=>{
  const art={layers:[base,text,image]},actions=[];
  const local=vm.createContext({tab:'layers',selected:()=>art,changeMode:m=>actions.push(m),
    $:()=>({getBoundingClientRect:()=>({top:0,bottom:500,height:150})})});
  const api=vm.runInContext(fs.readFileSync('dist/layers.js','utf8')+'\nLayers',local);
  assert.equal(api.selectLayer(image),true);
  assert.equal(api.current(),image);
  assert.equal(api.selectLayer(text),true);
  assert.equal(api.current(),text);
  assert.equal(api.selectLayer(base),false);
  assert.equal(api.selectLayer({...text}),false);
  local.tab='cut';
  assert.equal(api.selectLayer(image),false);
  assert.deepEqual(actions,['one','one']);
  assert.equal(api.current(),text);
});

test('Projetos v3 preservam a arte, as camadas ocultas, sua ordem e suas posições', () => {
  const p = example();
  p.arts[0].layers = [base,text,image,{...text,arc:'bottom',hidden:true}];
  const next = readSaved(copy({matriz:3,project:p}));
  assert.deepEqual(copy(next),copy(p));
  assert.equal(Layers.baseVisible(next.arts[0].layers),false);
  assert.equal(Layers.baseVisible(next.arts[1].layers),true);
  assert.deepEqual(copy(sourcesOf(next.arts[0])),[p.arts[0].src,image.src]);
  assert.equal(projectWeight(next.arts),p.arts[0].src.length+p.arts[1].src.length+blankImage.length);
  assert.deepEqual(copy(readSaved({matriz:3,project:blankProject()})),copy(blankProject()));
});

test('Dados incompletos, medidas inválidas, excesso de camadas e imagens externas são rejeitados', () => {
  for (const invalid of [null,{},[base,base],[text,base],[{...text,size:0}],
    [{...text,x:NaN}],[{...text,angle:200}],[{...text,radius:-1}],[{...text,color:42}],
    [{...text,arc:'invalid'}],[{...image,src:'https://example.com/logo.png'}],
    [{...image,src:'data:text/plain;base64,YQ=='}],Array(17).fill(text)]) {
    assert.throws(() => Layers.validate(invalid));
  }
  assert.equal(Layers.validate([base,...Array(16).fill(text)]).length,17);
});

test('Cópias em outras artes preservam pilha, cor, formato e trava, sem vincular as edições',()=>{
  const p=example(), source={...text,locked:true,font:'Fredoka',shadow:'#004411'};
  p.arts[0].layers=[source];
  p.arts[1].layers=[base,image];
  p.arts.push({...p.arts[1],label:'Variação',layers:[],qty:0},{...p.arts[0],label:'Fora da seleção'});
  const before=copy(p);
  const arts=Layers.copyToArts(p,source,[1,2],'mm');
  assert.deepEqual(copy(p),before);
  assert.equal(arts[0],p.arts[0]);
  assert.equal(arts[3],p.arts[3]);
  assert.equal(arts[2].qty,0);
  assert.deepEqual(copy(arts[1].layers),[base,image,source]);
  assert.deepEqual(copy(arts[2].layers),[source]);
  const project={...p,arts};
  assert.deepEqual(copy(readSaved(copy({matriz:3,project}))),copy(project));
  arts[1].layers.at(-1).text='Novo';
  assert.equal(arts[2].layers.at(-1).text,source.text);
  assert.deepEqual(copy(p),before);
});

test('A cópia proporcional usa a menor razão entre os formatos e compensa a borda da figurinha',()=>{
  const p={...example(),mixed:true};
  const original={...text,arc:'top',size:4,x:-6,y:2,radius:8};
  p.arts[0].layers=[original];
  p.arts[0].format={shape:'rect',w:40,h:20,radius:1};
  p.arts[1].format={shape:'oval',w:30,h:10,radius:0};
  p.arts.push({...p.arts[1],format:{shape:'circle',w:80,h:20,radius:2}});
  const arts=Layers.copyToArts(p,original,[1,2],'fit');
  assert.deepEqual(copy(arts[1].layers[0]),{...original,size:2,x:-3,y:1,radius:4});
  assert.deepEqual(copy(arts[2].layers[0]),{...original,size:8,x:-12,y:4,radius:16});
  p.arts[1].sticker=1;
  const actual=Layers.copyToArts(p,original,[1],'mm')[1].layers[0];
  assert.deepEqual(copy(actual),{...original,size:5,x:-7.5,y:2.5,radius:10});
  p.arts[0].sticker=2;
  assert.deepEqual(copy(Layers.copyToArts(p,original,[1],'mm')[1].layers[0]),original);
});

test('Copia logos e códigos sem perder os valores no arquivo local. Recusa campos de planilha sem vínculo',()=>{
  const {Layers,Codes,readSaved}=placementFixture();
  const p=example(), grid=layout(p);
  for (const l of [{...image,hidden:true},{...image,qrText:'Legado'},
    Codes.create('qr',grid,'Chá'),Codes.create('code128',grid,'A-07'),Codes.create('ean13',grid,'123456789012')]) {
    p.arts[0].layers=[l];
    const arts=Layers.copyToArts(p,l,[1],'mm');
    const project=readSaved(copy({matriz:3,project:{...p,arts}}));
    assert.deepEqual(copy(project.arts[1].layers[0]),copy(l));
    assert.notEqual(arts[1].layers[0],l);
  }
  const linked=Codes.create('qr',grid,'','Nome');
  p.arts[0].layers=[linked];
  assert.throws(()=>Layers.copyToArts(p,linked,[1],'mm'),/coluna/);
});

test('A cópia é atômica diante de limites de memória, medidas e camadas e de destinos inválidos',()=>{
  const p=example();
  p.arts[0].layers=[base,text];
  p.arts[1].layers=[base,...Array(15).fill(text)];
  p.arts.push({...p.arts[1],layers:[base,...Array(16).fill(text)]});
  const original=copy(p);
  assert.equal(Layers.copyToArts(p,text,[1],'mm')[1].layers.length,17);
  for (const ids of [[],[0],[-1],[1,3],[1,1],['1'],[1,2]]) assert.throws(()=>Layers.copyToArts(p,text,ids,'mm'));
  assert.throws(()=>Layers.copyToArts({...p,batch:{}},text,[1],'mm'));
  assert.throws(()=>Layers.copyToArts(p,base,[1],'mm'));
  assert.throws(()=>Layers.copyToArts(p,{...text},[1],'mm'));
  assert.throws(()=>Layers.copyToArts(p,text,[1],'other'));
  assert.deepEqual(copy(p),original);
  // A mesma imagem já ocupa a lista 11 vezes, a nova cópia ultrapassaria o orçamento do projeto.
  const logo={...image,src:'data:image/png;base64,'+'A'.repeat(5000000)};
  p.arts[0].layers=Array(11).fill(logo);
  assert.throws(()=>Layers.copyToArts(p,logo,[1],'mm'),/muito grande/);
  assert.equal(p.arts[1].layers.length,16);
  const full={...text,size:500};
  p.arts[0].layers=[full];
  p.mixed=true;
  p.arts.forEach((a,i)=>a.format={shape:'rect',w:20+i*10,h:20+i*10,radius:0});
  assert.throws(()=>Layers.copyToArts(p,full,[1],'fit'),/limite/);
});

test('Todas as disponíveis mostra as prévias e grava uma operação única para Desfazer',()=>{
  const nodes=new Map(), actions=[], previews=[];
  const element=()=>({
    children:[],style:{},dataset:{},classList:{toggle(){}},queries:{},
    querySelector(key){return this.queries[key]??=element()},
    setAttribute(){},querySelectorAll(){return []},addEventListener(){},add(){},
    append(...children){this.children.push(...children)},close(){this.open=false},
    getBoundingClientRect(){return {top:0,bottom:600,height:500,width:200}}
  });
  const $=key=>{if(!nodes.has(key))nodes.set(key,element());return nodes.get(key)};
  const s=example();
  s.arts.push({...s.arts[1],layers:[],label:'Outra'},{...s.arts[1],layers:Array(16).fill(image)});
  const app=vm.createContext({
    $,document:{createElement:element},window:element(),Option:function(){this.style={}},mode:'one',tab:'layers',
    selected:()=>s.arts[0],s,L:layout(s),changeMode(){},images:new Map(),matchMedia:()=>({matches:false}),
    busy:false,importing:false,ready:()=>true,modal(){ $('dialog').open=true },notify(){},
    txt:(id,v)=>$(id).textContent=v,artName:a=>a.label||a.file,fmt:String,fontsLoaded:Promise.resolve(),
    ArtThumbs:{sync:(list,p)=>previews.push(p)},update:patch=>{
      if (patch.layers) s.arts[0].layers=patch.layers;
      else {actions.push(s.arts);s.arts=patch.arts}
    }
  });
  for (const f of ['samples','layers','engine']) vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/'+f+'.js'),'utf8'),app);
  const api=vm.runInContext('Layers',app);
  api.init();api.add(image,false);
  const initial=s.arts;
  $('ly-share').onclick();
  assert.equal(previews.length,1);
  assert.equal(previews[0].arts.length,3);
  assert.equal($('ly-apply').disabled,true);
  $('ly-all').checked=true;$('ly-all').onchange();
  assert.equal($('ly-targets').children[2].querySelector('input').disabled,true);
  assert.match($('ly-summary').textContent,/2 artes/);
  $('ly-fit').onclick();
  assert.equal(previews.length,2);
  assert.equal($('ly-apply').disabled,false);
  assert.equal(s.arts,initial);
  $('ly-apply').onclick();
  assert.deepEqual(Array.from(s.arts,a=>a.layers.length),[1,1,1,16]);
  assert.equal(actions.length,1);
  s.arts=actions.pop();
  assert.equal(s.arts,initial);
  assert.deepEqual(Array.from(s.arts,a=>a.layers.length),[1,0,0,16]);
});

function drawing() {
  const events = [];
  let depth = 0;
  const context = {
    save(){ depth++; }, restore(){ depth--; assert.ok(depth >= 0); },
    translate(x,y){ events.push(['move',x,y]); },
    rotate(a){ events.push(['rotate',a]); },
    measureText(){ return {width:36}; },
    fillText(t){ events.push(['text',t]); },
    drawImage(im,x,y,w,h){ events.push(['image',im.name,w,h]); },
    clearRect(){}, fillRect(){}, scale(){}, beginPath(){}, clip(){}, ellipse(){}
  };
  return {canvas:{width:360,height:360,getContext:() => context},events,depth:() => depth};
}
test('Prévia e impressão têm a mesma composição com base oculta e imagem proporcional', () => {
  const p = example(), grid = layout(p);
  const art = {...p,...p.arts[0],guide:false,layers:[base,text,image,{...text,hidden:true}]};
  const original = {width:20,height:20,name:'original'};
  env.images.set(image.src,{width:12,height:4,name:'logo'});
  for (const pdf of [true,false]) {
    const d = drawing();
    paintLabel(d.canvas,grid,art,original,pdf);
    assert.deepEqual(d.events.filter(e => e[0] === 'text' || e[0] === 'image'),
      [['text','Açaí'],['image','logo',6,2]]);
    assert.equal(d.depth(),0);
  }
});

test('Os arcos superior e inferior orientam letras em sentidos opostos e mantêm a leitura', () => {
  for (const arc of ['top','bottom']) {
    const d = drawing();
    Layers.paint(d.canvas.getContext(),{w:28,h:28},[{...text,arc}],env.images);
    assert.equal(d.events.filter(e => e[0] === 'text').map(e => e[1]).join(''),text.text);
    const angles = d.events.filter(e => e[0] === 'rotate').slice(1).map(e => e[1]);
    assert.equal(angles.length,4);
    assert.equal(angles[0] < angles[3],arc === 'top');
    assert.equal(d.depth(),0);
  }
});

test('As quatro fontes adicionais são locais e as camadas mantêm os efeitos ao reabrir', () => {
  const licenses = fs.readFileSync(path.join(__dirname,'../dist/Fonts.txt'),'utf8');
  const css = fs.readFileSync(path.join(__dirname,'../dist/layers.css'),'utf8');
  const project = blankProject();
  for (const font of ['Dancing','Fredoka','Cormorant','Limelight']) {
    const file = font+'.woff2', data = fs.readFileSync(path.join(__dirname,'../dist',file));
    assert.equal(data.toString('ascii',0,4),'wOF2');
    assert.equal(data.readUInt32BE(8),data.length);
    assert.ok(licenses.includes(file) && css.includes('url('+file+')'));
    project.arts[0].layers.push({...text,font,gradient:'#ffffff',outline:'#080808',outlineSize:4,
      shadow:'#654321',shadowSize:12});
  }
  assert.deepEqual(copy(readSaved(copy({matriz:3,project}))),copy(project));
  for (const patch of [{font:'Outra'},{font:42},{gradient:null},{shadow:'black'},{outline:'red'},
    {shadowSize:-1},{outlineSize:1.25},{shadowSize:31},{outlineSize:16}]) {
    assert.throws(() => Layers.validate([{...text,...patch}]));
  }
});

test('Sombra, contorno e degradê acompanham o tamanho, o arco e o ajuste do texto variável', () => {
  for (const arc of ['straight','top','bottom']) {
    const d=drawing(), ctx=d.canvas.getContext(), calls=[];
    ctx.fillText=(...args)=>calls.push(['fill',ctx.fillStyle,...args]);
    ctx.strokeText=(...args)=>calls.push(['stroke',ctx.strokeStyle,...args]);
    ctx.createLinearGradient=()=>({stops:[],addColorStop(_,ink){this.stops.push(ink)}});
    const layer={...text,arc,font:'Dancing',outline:'#000000',shadow:'#333333',gradient:'#112233',
      size:4,maxWidth:11,outlineSize:5,shadowSize:10};
    Layers.paint(ctx,{w:36,h:36},[layer],env.images);
    assert.match(ctx.font,/700 128px Dancing/);
    assert.equal(ctx.lineWidth,12.8);
    assert.equal(calls.length,arc==='straight'?3:12);
    for(let i=0;i<calls.length;i+=3){
      assert.equal(calls[i][1],layer.shadow);
      assert.deepEqual(calls[i+1].slice(0,2),['stroke',layer.outline]);
      assert.deepEqual(calls[i+2][1].stops,[text.color,layer.gradient]);
      for(const call of calls.slice(i,i+3))assert.equal(call[5],arc==='straight'?352:undefined);
    }
    assert.equal(d.depth(),0);
  }
});

test('Guias alinham centro, outras camadas e bordas giradas. Pinça, setas e ajuste livre ignoram o encaixe', () => {
  const nodes=new Map();
  const element=()=>({
    children:[],style:{},dataset:{},setAttribute(){},querySelectorAll(){return []},
    addEventListener(k,f){this[k]=f},append(...children){this.children.push(...children)},
    getBoundingClientRect(){return {top:0,bottom:600,height:500,width:200}},add(){}
  });
  const $=key=>{
    if(!nodes.has(key))nodes.set(key,element());
    return nodes.get(key);
  };
  const art={layers:[{...image,x:4,y:3,angle:90,size:8},{...image,hidden:true,x:-6,y:-5}]};
  const app=vm.createContext({
    $,document:{createElement:element},window:element(),Option:function(){this.style={}},mode:'one',tab:'layers',
    selected:()=>art,s:{arts:[art],active:0},L:{w:20,h:20},changeMode(){},matchMedia:()=>({matches:false}),
    Batch:{forRow:a=>a},performance:{now:()=>1},images:new Map([[image.src,{width:100,height:50}]]),
    stickerScale:env.stickerScale,projectWeight:()=>0,surface:()=>drawing().canvas,update:patch=>Object.assign(art,patch)
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/layers.js'),'utf8'),app);
  const layers=vm.runInContext('Layers',app);
  layers.init();layers.add({...image,size:6,angle:0,x:0,y:0});
  const subject=$('subject'),x=subject.children[0],y=subject.children[1];
  $('ly-snap').checked=true;
  function start(){
    subject.pointerdown({isPrimary:true,button:0,pointerId:1});
    return layers.start();
  }
  const pos=()=>[art.layers[2].x,art.layers[2].y];
  const origin=start();
  layers.drag(origin,.25,-.2);
  assert.deepEqual(pos(),[0,0]);
  assert.equal(x.style.left,'50%');assert.equal(y.style.top,'50%');
  layers.drag(origin,4.1,3.2);
  assert.deepEqual(pos(),[4,3]);
  layers.drag(origin,2.8,5.7);
  assert.deepEqual(pos(),[3,5.5]);
  assert.equal(x.style.left,'80%');assert.equal(y.style.top,'85%');
  layers.drag(origin,-6.1,-5.1);
  assert.deepEqual(pos(),[-6.1,-5.1]);
  assert.ok(x.hidden && y.hidden);
  layers.drag(origin,.25,.1);
  assert.ok(!x.hidden && !y.hidden);
  subject.pointercancel();
  assert.ok(x.hidden && y.hidden);
  layers.drag(layers.start(),.1,-.1);
  assert.deepEqual(pos(),[.1,-.1]);
  layers.drag(start(),0,0,1.5);
  assert.deepEqual(pos(),[.1,-.1]);
  assert.equal(art.layers[2].size,9);
  $('ly-snap').checked=false;
  layers.drag(start(),.1,-.1);
  assert.deepEqual(pos(),[.2,-.2]);
  art.sticker=2;
  layers.drag(start(),.8,-.8);
  assert.deepEqual(pos(),[1.2,-1.2]);
  $('ly-snap').checked=true;
  layers.drag(start(),2.24,3.36);
  assert.deepEqual(pos(),[4,3]);
  assert.equal(x.style.left,'66%');assert.equal(y.style.top,'62%');
  assert.equal(layers.start(origin).gesture,origin.gesture);
  subject.pointerup();
  const before=art.layers, gesture=layers.start();
  $('ly-lock').onclick();
  assert.equal(layers.start(),null);
  assert.equal(art.layers[2].locked,true);
  assert.equal(before[2].locked,undefined,'o histórico deve preservar a camada anterior');
  const frozen=art.layers;
  layers.drag(gesture,-7,-7,2);
  $('ly-center').onclick();
  $('ly-right').onclick();
  $('ly-size').oninput({target:{value:100}});
  assert.equal(art.layers,frozen,'arraste, atalhos e campos não podem mover a camada travada');
  $('ly-lock').onclick();
  $('ly-center').onclick();
  assert.deepEqual(pos(),[0,0]);
  assert.ok(layers.start());
  art.layers=frozen; // desfazer até o estado travado
  assert.equal(layers.start(),null);
  $('ly-copy').onclick();
  assert.ok(!art.layers[3].locked && art.layers[2].locked);
  assert.ok(layers.start());
});

// Canvas mínimo para exercitar posicionamento e aviso sem navegadores nem pacotes.
function placementFixture(bindings={}) {
  const state = vm.createContext({images:new Map(),TextEncoder});
  for (const f of ['samples','engine','layers','qr','codes','batch'])
    vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/'+f+'.js'),'utf8'),state);
  state.surface = (w,h) => {
    const pixels = new Uint8ClampedArray(w*h*4), stack = [];
    let m = {a:1,b:0,c:0,d:1,e:0,f:0};
    const fill = (x,y,width,height) => {
      const x0 = Math.max(0,Math.floor(m.a*x+m.e)), y0 = Math.max(0,Math.floor(m.d*y+m.f));
      const x1 = Math.min(w,Math.ceil(m.a*(x+width)+m.e)), y1 = Math.min(h,Math.ceil(m.d*(y+height)+m.f));
      for (let i=x0;i<x1;i++) for (let j=y0;j<y1;j++) pixels[4*(j*w+i)+3]=255;
    };
    const ctx = {
      save(){stack.push(m)},restore(){m=stack.pop()},getTransform(){return m},
      scale(a,d){m={...m,a:m.a*a,b:m.b*a,c:m.c*d,d:m.d*d}},
      translate(x,y){m={...m,e:m.a*x+m.c*y+m.e,f:m.b*x+m.d*y+m.f}},
      rotate(a){
        const c=Math.cos(a),s=Math.sin(a);
        m={...m,a:m.a*c+m.c*s,b:m.b*c+m.d*s,c:m.c*c-m.a*s,d:m.d*c-m.b*s};
      },
      measureText(value){return {width:parseFloat(this.font.split(' ')[1])*.5*value.length}},
      fillText(value){
        const w=this.measureText(value).width, h=parseFloat(this.font.split(' ')[1]);
        fill(-w/2,-h/2,w,h);
      },
      drawImage(im,x,y,width,height){
        if (im.transparent) fill(x+width/4,y+height/4,width/2,height/2);
        else fill(x,y,width,height);
      },
      fillRect:fill,beginPath(){},rect(){},fill(){},
      getImageData:()=>({data:pixels})
    };
    return {getContext:()=>ctx};
  };
  Object.assign(state,bindings);
  return vm.runInContext('({Layers,Codes,images,readSaved,blankProject,outsideLabel,Batch})',state);
}

function styleFixture(s,source) {
  const nodes={},changes=[],previews=[];
  const element=()=>({
    children:[],style:{},dataset:{},queries:{},add(){},addEventListener(){},setAttribute(){},
    querySelector(key){return this.queries[key]??=element()},querySelectorAll(){return []},
    append(...children){this.children.push(...children)},close(){this.open=false},
    getBoundingClientRect:()=>({top:0,bottom:500,height:300})
  });
  const $=key=>nodes[key]??=element();
  const api=placementFixture({$,s,L:layout(s),tab:'layers',mode:'one',window:element(),document:{createElement:element},
    Option:function(){this.style={}},busy:false,importing:false,ready:()=>true,selected:()=>s.arts[s.active],
    matchMedia:()=>({matches:false}),changeMode(){},getArt:()=>({}),notify(){},modal(){$('dialog').open=true},
    txt:(id,value)=>$(id).textContent=value,paintLabel:(_,g,p)=>previews.push(p.layers),
    update:patch=>{changes.push(s.arts[0]);s.arts[0]={...s.arts[0],...patch}}});
  api.Layers.init();api.Layers.add(source,false);changes.length=0;
  const before=copy(s);
  $('ly-style-copy').onclick();
  const inputs=$('ly-style-targets').children.map(label=>label.querySelector('input'));
  return {...api,$,before,changes,previews,inputs,apply:$('ly-style-apply'),all:$('ly-style-all')};
}
test('O estilo preserva as camadas, as medidas e os campos da lista em um só Desfazer',()=>{
  const s=blankProject();
  s.batch={fields:['Nome','Nº'],rows:[{qty:1,values:['Lia','001']},{qty:2,values:['Bia','002']}]};
  const arc={...text,text:'{Nome}',size:3.9,x:-2,y:1,angle:-8,arc:'top',radius:8};
  const hidden={...text,text:'Nº {Nº}',hidden:true,font:'Dancing'};
  const locked={...text,text:'Preço',locked:true};
  const style={font:'Fredoka',bold:false,color:'#123456',outline:'#ffffff',outlineSize:5,
    gradient:'#ff4455',shadow:'#220000',shadowSize:8};
  const source={...text,...style,locked:true};
  s.arts[0]={...s.arts[0],layers:[base,hidden,image,locked,arc],qty:3};
  const {before,inputs,previews,changes,all,apply,readSaved,Batch,$}=styleFixture(s,source);
  assert.equal(inputs.length,3);
  assert.equal(inputs[1].disabled,true);
  assert.equal(apply.disabled,true);
  assert.match($('ly-style-batch').textContent,/toda a lista/);
  inputs[0].checked=true;inputs[0].onchange();
  assert.equal(all.indeterminate,true);
  assert.equal(previews.at(-1)[4].text,'Lia');
  assert.equal(previews.at(-1)[4].color,style.color);
  assert.equal(previews.at(-1)[1].font,'Dancing');
  all.checked=true;all.onchange();
  assert.equal(previews.at(-1)[1].font,'Fredoka');
  assert.equal(previews.at(-1)[3],locked);
  assert.deepEqual(copy(s),before);
  assert.equal(changes.length,0);
  apply.onclick();
  assert.equal($('dialog').open,false);
  assert.equal(changes.length,1);
  assert.deepEqual(copy(s.arts[0].layers),[base,{...hidden,...style},image,locked,{...arc,...style},source]);
  const art=readSaved(copy({matriz:3,project:s})).arts[0];
  assert.deepEqual(copy(art.layers),copy(s.arts[0].layers));
  assert.equal(Batch.forRow(art,s.batch,1,layout(s)).layers[4].text,'Bia');
  s.arts[0]=changes.pop();
  assert.deepEqual(copy(s),before);
});
test('Copiar estilo simples remove os efeitos anteriores, avisa sobre corte e ignora estilos equivalentes',()=>{
  const s=example(),far={...text,x:180,text:'Lote'};
  const same={...text,text:'Igual',color:text.color.toUpperCase(),font:'DM',gradient:'',outlineSize:8,shadow:''};
  s.arts[0].layers=[same,{...far,font:'Dancing',gradient:'#ffffff',outline:'#111111',outlineSize:10,
    shadow:'#202128',shadowSize:18}];
  const {inputs,all,apply,changes,$}=styleFixture(s,text);
  assert.equal(inputs[1].disabled,true);
  all.checked=true;all.onchange();
  assert.match($('ly-style-info').textContent,/sai da etiqueta/);
  all.checked=false;all.onchange();apply.onclick();
  assert.equal(changes.length,0);
  inputs[0].checked=true;inputs[0].onchange();apply.onclick();
  assert.equal(changes.length,1);
  assert.equal(s.arts[0].layers[0],same);
  assert.deepEqual(copy(s.arts[0].layers[1]),far);
});
test('Textos travados ou uma troca de arte impedem a cópia de estilo indevida',()=>{
  const s=example();
  s.arts[0].layers=[{...text,locked:true}];
  const locked=styleFixture(s,{...text,bold:false});
  assert.equal(locked.all.disabled,true);
  assert.equal(locked.apply.disabled,true);
  s.arts[0].layers=[{...text,bold:false}];
  const {all,apply,changes,$}=styleFixture(s,text);
  all.checked=true;all.onchange();
  s.active=1;apply.onclick();
  assert.equal(changes.length,0);
  assert.match($('ly-style-info').textContent,/arte mudou/);
});

test('Colar linhas centraliza e mantém o espaço entre textos dentro de retângulos, ovais e figurinhas',()=>{
  const {Layers,images}=placementFixture();
  const input='  Ana Ferreira  \r\n\r\n Rua do Café, 24 \rSão Paulo · SP\n01001-000\n';
  for(const [shape,w,h,radius,factor] of [['rect',60,24,8,1],['circle',42,18,0,1],['circle',30,30,0,.7],['rect',22,45,4,1]]){
    const g={shape,w,h,radius};
    const layers=Layers.textLines(input,g,4,2,factor);
    assert.deepEqual(Array.from(layers,l=>l.text),['Ana Ferreira','Rua do Café, 24','São Paulo · SP','01001-000']);
    assert.deepEqual(copy(Layers.validate(layers)),copy(layers));
    for(const [i,l] of layers.entries()){
      assert.equal(l.x,0);
      assert.equal(l.size,layers[0].size);
      assert.equal(l.y,-layers.at(-1-i).y);
      if(i)assert.ok(l.y-layers[i-1].y>l.size);
      assert.equal(Layers.fitRisk(l,g,images,2,factor),0);
    }
    layers[0].text='Editado';
    assert.equal(layers[1].text,'Rua do Café, 24');
  }
});
test('A colagem é integral e recusa excesso, textos vazios e uma área segura insuficiente',()=>{
  const {Layers,images}=placementFixture(),g={shape:'circle',w:26,h:17,radius:0};
  assert.throws(()=>Layers.textLines(' \n \r\n',g,2),/pelo menos/);
  assert.throws(()=>Layers.textLines('A\nB',g,1),/uma camada livre/);
  assert.throws(()=>Layers.textLines('A\n'.repeat(17),g,16),/16/);
  assert.throws(()=>Layers.textLines('Cabe\n'+'x'.repeat(181),g,2),/linha de texto 2/);
  assert.throws(()=>Layers.textLines('X',g,1,9),/área segura/);
  assert.throws(()=>Layers.textLines('x'.repeat(180),{...g,w:6},2),/área segura/);
  const layers=Layers.textLines(('x'.repeat(180)+'\n').repeat(16),g,16,1);
  assert.equal(layers.length,16);
  for(const l of layers)assert.equal(Layers.fitRisk(l,g,images,1),0);
});
test('A colagem usa os valores do registro para medir, preserva campos e continua editável no formato v3',()=>{
  const {Layers,Batch,images,readSaved}=placementFixture(),s=blankProject(),g=layout(s);
  const batch=Batch.validate({fields:['Nome','Nº'],rows:[{qty:1,values:['Lia','001']},{qty:2,values:['Maria da Conceição de Oliveira','002']}]});
  const input='Olá, {Nome}\nLote {Nº}',before=copy(batch);
  const layers=Layers.textLines(input,g,16,1,1,batch,1);
  assert.ok(layers[0].size<Layers.textLines(input,g,16,1,1,batch,0)[0].size);
  assert.deepEqual(copy(batch),before);
  s.batch=batch;s.arts[0]={...s.arts[0],layers,qty:3};
  const art=readSaved(copy({matriz:3,project:s})).arts[0];
  assert.deepEqual(Array.from(art.layers,l=>l.text),input.split('\n'));
  const first=Batch.forRow(art,batch,0,g),second=Batch.forRow(art,batch,1,g);
  assert.equal(first.layers[0].text,'Olá, Lia');
  assert.equal(second.layers[1].text,'Lote 002');
  for(const l of second.layers)assert.equal(Layers.fitRisk(l,g,images,1),0);
});
test('A prévia não altera a arte. Adicionar linhas preserva as travas, a base e as demais artes em um único passo',()=>{
  const s=example(),nodes={},changes=[],previews=[];
  const frozen={...text,locked:true};
  s.arts[0].layers=[base,frozen];s.mixed=true;
  s.arts[0].format={shape:'oval',w:45,h:24,radius:0,bg:'#ffffcc'};
  const before=copy(s),L=layout(s);
  const element=()=>({isConnected:true,style:{},dataset:{},children:[],addEventListener(){},setAttribute(){},add(){},
    focus(){},append(){},querySelectorAll(){return []},close(){this.open=false},
    getBoundingClientRect:()=>({top:0,bottom:500,height:300})});
  const $=key=>nodes[key]??=element();
  const {Layers}=placementFixture({$,s,L,tab:'layers',mode:'sheet',window:element(),document:{createElement:element},
    Option:function(){this.style={}},busy:false,importing:false,ready:()=>true,selected:()=>s.arts[0],
    setTimeout:fn=>fn(),clearTimeout(){},changeMode(){},getArt:()=>({}),notify(){},fmt:String,
    modal(){$('dialog').open=true},txt:(id,value)=>$(id).textContent=value,
    paintLabel:(_,g,p)=>previews.push({g,p}),update:patch=>{changes.push(s.arts[0]);s.arts[0]={...s.arts[0],...patch}}});
  Layers.init();$('ly-paste').onclick();
  assert.equal($('ly-line-warning').hidden,false);
  const paste=value=>{$('ly-lines').value=value;$('ly-lines').oninput()};
  paste('1\n'.repeat(16));assert.equal($('ly-insert').disabled,true);
  paste('Nome\nEndereço\nCidade');assert.equal($('ly-insert').disabled,false);
  assert.deepEqual(copy(s),before);assert.equal(changes.length,0);
  assert.equal(previews.length,1);assert.equal(previews[0].g.w,45);assert.equal(previews[0].p.bg,'#ffffcc');
  assert.equal(previews[0].p.layers.length,5);
  $('ly-insert').onclick();
  assert.equal(changes.length,1);assert.equal($('dialog').open,false);
  const layers=s.arts[0].layers;
  assert.equal(layers[0],base);assert.equal(layers[1],frozen);
  assert.deepEqual(Array.from(layers.slice(2).reverse(),l=>l.text),['Nome','Endereço','Cidade']);
  assert.equal(Layers.current(),layers.at(-1));
  s.arts[0]=changes.pop();
  assert.deepEqual(copy(s),before);
});

const shapeOptions={kind:'rect',w:24,h:16,fill:'#765432',ink:'#abcdef',stroke:4,radius:12,hollow:false};
function shapeSurface(w,h) {
  const calls=[];
  const context={};
  for(const name of ['translate','scale','beginPath','moveTo','arcTo','ellipse','lineTo','bezierCurveTo','closePath','fill','stroke']){
    context[name]=(...args)=>calls.push([name,...args]);
  }
  return {width:Math.round(w),height:Math.round(h),calls,getContext:()=>context,toDataURL:type=>'data:'+type+';base64,QUJD'};
}
test('Seis formas usam caminhos locais fechados com cor, contorno opcional e fundo transparente',()=>{
  const {Layers}=placementFixture({surface:shapeSurface});
  const g={w:50,h:50,shape:'rect',radius:0};
  for(const [kind,command] of Object.entries({rect:'arcTo',oval:'ellipse',heart:'bezierCurveTo',star:'lineTo',ribbon:'lineTo',triangle:'lineTo'})){
    const plan=Layers.shapePlan(g,1,1,{...shapeOptions,kind});
    assert.equal(plan.fitted,false);assert.equal(plan.size,24);
    const canvas=Layers.drawShape(plan),ctx=canvas.getContext('2d');
    assert.equal(canvas.width,720);assert.equal(canvas.height,480);
    assert.ok(canvas.calls.some(([name])=>name===command));
    assert.deepEqual(canvas.calls.slice(-3),[['closePath'],['fill'],['stroke']]);
    assert.equal(ctx.fillStyle,shapeOptions.fill);assert.equal(ctx.strokeStyle,shapeOptions.ink);
    assert.equal(ctx.lineWidth,480*.04);
    const hollow=Layers.drawShape({...plan,hollow:true},420);
    assert.equal(hollow.width,420);assert.ok(!hollow.calls.some(([name])=>name==='fill'));
    const solid=Layers.drawShape({...plan,stroke:0});
    assert.ok(!solid.calls.some(([name])=>name==='stroke'));
  }
});
test('A forma cabe na área segura da etiqueta oval ou arredondada e mantém milímetros com a borda da figurinha',()=>{
  const {Layers,outsideLabel}=placementFixture();
  for(const [w,h,shape,radius,factor] of [[28,28,'circle',0,1],[60,22,'circle',0,.8],[30,42,'rect',14,1],[18,15,'rect',3,.4]]){
    const g={w,h,shape,radius};
    const plan=Layers.shapePlan(g,2,factor,{...shapeOptions,w:480,h:340});
    assert.equal(plan.fitted,true);assert.ok(plan.width<=Math.max(384,Math.max(w,h)*30));
    const x=plan.width*plan.mm/2,y=plan.height*plan.mm/2;
    assert.equal(outsideLabel(g,x,y,2),false);assert.equal(outsideLabel(g,x/factor,y/factor),false);
    const small=Layers.shapePlan(g,2,factor,{...shapeOptions,w:4,h:2});
    assert.equal(small.fitted,false);assert.equal(small.width,384);
    assert.ok(Math.abs(small.size*factor-4)<.01);
  }
  assert.equal(Layers.shapePlan({w:480,h:400,shape:'rect'},1,1,{...shapeOptions,w:430,h:300}).width,2048);
});
test('Formas vazias, tamanhos e cores inválidos ou margem impossível são recusados',()=>{
  const {Layers}=placementFixture(),g={w:20,h:20,shape:'rect',radius:0};
  for(const patch of [{kind:'test'},{w:0},{h:Infinity},{w:501},{w:NaN},{w:.5,h:60},{ink:'red'},{fill:'<img>'},
    {stroke:21},{stroke:-1},{radius:51},{hollow:true,stroke:0}]){
    assert.throws(()=>Layers.shapePlan(g,1,1,{...shapeOptions,...patch}));
  }
  assert.throws(()=>Layers.shapePlan(g,10,1,shapeOptions),/área segura/);
});
function shapeDialog(weight=0){
  const s=blankProject(),nodes={},changes=[],previews=[];
  s.batch={fields:['Nome'],rows:[{values:['Lia'],qty:3}]};
  s.arts[0]={...s.arts[0],qty:3,layers:[base,{...text,text:'{Nome}',locked:true}]};
  const element=()=>({isConnected:true,style:{setProperty(){}},dataset:{},children:[],addEventListener(){},setAttribute(){},add(){},
    focus(){},append(){},querySelectorAll(){return []},close(){this.open=false},
    getBoundingClientRect:()=>({top:0,bottom:500,height:300})});
  const $=key=>nodes[key]??=element(),field=key=>$('ly-shape-'+key);
  const {Layers,images,readSaved}=placementFixture({$,s,L:layout(s),tab:'layers',mode:'one',window:element(),document:{createElement:element},
    Option:function(){this.style={}},busy:false,importing:false,ready:()=>true,selected:()=>s.arts[0],
    requestAnimationFrame:fn=>fn(),cancelAnimationFrame(){},changeMode(){},getArt:()=>({}),notify(){},fmt:String,
    modal(){$('dialog').open=true},txt:(id,value)=>$(id).textContent=value,surface:shapeSurface,projectWeight:()=>weight,
    paintLabel:(_,g,p)=>previews.push(p),update:patch=>{changes.push(s.arts[0]);s.arts[0]={...s.arts[0],...patch}}});
  for(const [key,value] of Object.entries({kind:'rect',fill:'#123456',ink:'#000000',stroke:'4',radius:'16'}))
    field(key).value=value;
  field('stroke').max='20';field('radius').max='50';
  Layers.init();$('ly-shapes').onclick();
  return {s,images,readSaved,field,changes,previews,Layers};
}
test('Formas respeitam a base oculta e a lista, inclusive atrás do texto, e admitem um único Desfazer',()=>{
  for(const behind of [true,false]){
    const {s,images,readSaved,field,changes,previews,Layers}=shapeDialog();
    const before=copy(s);
    field('kind').value='ribbon';field('kind').onchange();
    field('w').value='240,5';field('w').oninput();
    field('back').checked=behind;field('back').oninput();
    assert.match(field('info').textContent,/Reduzida/);
    const img=behind?1:2,txt=behind?2:1;
    assert.equal(previews.at(-1).layers[txt].text,'Lia');
    assert.equal(previews.at(-1).layers[img].type,'image');
    assert.equal(images.size,0);assert.equal(changes.length,0);assert.deepEqual(copy(s),before);
    field('add').onclick();
    assert.equal(changes.length,1);assert.equal(images.size,1);
    const layers=s.arts[0].layers;
    assert.deepEqual(copy(layers[0]),base);
    assert.equal(layers[txt].text,'{Nome}');assert.equal(layers[txt].locked,true);
    assert.equal(layers[img].src,'data:image/png;base64,QUJD');assert.equal(layers[img].file,'Forma · Faixa');
    assert.equal(Layers.current(),layers[img]);
    assert.deepEqual(copy(readSaved({matriz:3,project:copy(s)})),copy(s));
    s.arts[0]=changes.pop();assert.deepEqual(copy(s),before);
  }
});
test('Erros de memória, entrada inválida e troca de arte não gravam nenhuma camada de forma',()=>{
  const {s,changes,field,images}=shapeDialog(60000000);
  field('add').onclick();
  assert.match(field('info').textContent,/grande/);
  field('w').value='';field('w').oninput();
  assert.equal(field('add').disabled,true);assert.equal(field('preview').hidden,true);
  field('w').value='8';field('w').oninput();
  s.arts[0]={...s.arts[0]};field('add').onclick();
  assert.match(field('info').textContent,/mudou/);
  assert.equal(images.size,0);assert.equal(changes.length,0);
});

test('Texto e QR usam espaços diferentes nos dois sentidos e preservam o conteúdo existente',()=>{
  const {Layers,Codes,images} = placementFixture();
  for (const shape of ['rect','circle']) {
    const grid={shape,w:30,h:30,radius:2};
    const code=Codes.create('qr',grid,'Café');
    const label={...text,x:0,y:0,angle:0,size:3.6,text:'Seu texto'};
    for (const [first,next] of [[label,code],[code,label],[label,label]]) {
      const existing={...first,...Layers.placement(first,grid,[],images)};
      const before=copy(existing);
      const spot=Layers.placement(next,grid,[existing],images);
      assert.equal(spot.overlap,false);
      assert.equal(Layers.clipped({...next,...spot},grid,images),false);
      assert.ok(Math.hypot(spot.x,spot.y)>0);
      assert.deepEqual(existing,before);
    }
  }
});

test('O encaixe ignora camadas ocultas, desvia de bases pequenas e avisa quando a foto ocupa toda a etiqueta',()=>{
  const {Layers,images} = placementFixture();
  const grid={shape:'rect',w:40,h:20,radius:3};
  const art={fit:'cover',dx:0,dy:0,angle:0,scale:100}, photo={width:200,height:100};
  const label={...text,x:0,y:0,angle:0,size:3};
  const mask=[{...label,hidden:true}];
  assert.deepEqual(copy(Layers.placement(label,grid,mask,images)),{x:0,y:0,size:3,overlap:false});
  const spot=Layers.placement(label,grid,mask,images,{...art,scale:30},photo);
  assert.equal(spot.overlap,false);
  assert.ok(Math.hypot(spot.x,spot.y)>0);
  assert.equal(Layers.placement(label,grid,mask,images,art,photo).overlap,true);
});

test('Aviso de corte acompanha movimento, rotação, efeitos, limite variável, arcos e transparência',()=>{
  const {Layers,Codes,images}=placementFixture();
  const grid={shape:'rect',w:30,h:18,radius:2};
  const label={...text,x:0,y:7,size:4,angle:0};
  const outside=l=>Layers.clipped(l,grid,images);
  assert.equal(outside(label),false);
  assert.equal(outside({...label,shadow:'#000000'}),true);
  assert.equal(outside({...label,outline:'#000000'}),true);
  assert.equal(outside({...label,angle:90}),true);
  assert.equal(outside({...label,x:16}),true);
  assert.equal(outside({...label,x:16,hidden:true}),false);
  assert.equal(outside({...label,text:'Uma frase muito comprida',maxWidth:15,y:0}),false);
  for(const arc of ['top','bottom']) {
    assert.equal(outside({...label,y:0,arc,radius:6}),false);
    assert.equal(outside({...label,y:0,arc,radius:10}),true);
  }
  const oval={...grid,shape:'circle'};
  const code=Codes.create('qr',oval,'Café');
  assert.equal(Layers.clipped(code,oval,images),false);
  assert.equal(Layers.clipped({...code,y:5},oval,images),true);
  images.set(image.src,{width:100,height:100,transparent:true});
  assert.equal(Layers.clipped({...image,x:0,y:0,size:18},oval,images),false);
  assert.equal(Layers.clipped({...image,x:0,y:8,size:18},oval,images),true);
});

test('A trava persiste em texto, imagem, QR antigo e atual, sem alterar projetos anteriores',()=>{
  const {Layers,Codes,readSaved,blankProject}=placementFixture();
  const p=blankProject(), qr=Codes.create('qr',{w:30,h:30,shape:'circle'},'Olá');
  p.arts[0].layers=[text,{...text,locked:true},{...image,locked:true},
    {...image,qrText:'Anterior',locked:false},{...qr,locked:true}];
  assert.deepEqual(copy(readSaved(copy({matriz:3,project:p}))),copy(p));
  for (const locked of ['true',1,0,null,{}]) {
    for (const layer of [text,image,qr]) assert.throws(()=>Layers.validate([{...layer,locked}]));
  }
});

test('Seis atalhos respeitam o eixo, milímetros e margem de segurança de imagens giradas e códigos',()=>{
  const {Layers,Codes,images} = placementFixture();
  const g={shape:'rect',w:40,h:20,radius:0};
  const qr={...Codes.create('qr',g,'A'),size:8,x:2,y:-3};
  const positions=(l,axis,m=1.5)=>[-1,0,1].map(d=>Layers.alignment(l,g,images,axis,d,m));
  assert.deepEqual(positions(qr,'x'),[-14.5,0,14.5]);
  assert.deepEqual(positions(qr,'y'),[-4.5,0,4.5]);
  assert.deepEqual(positions({...qr,locked:true},'x'),[null,null,null]);
  assert.deepEqual(positions({...qr,size:18},'x'),[null,null,null]);
  assert.deepEqual(positions({...qr,y:9},'x'),[null,null,null]);
  images.set(image.src,{width:200,height:100});
  const logo={...image,x:0,y:0,angle:90,size:10};
  assert.deepEqual(positions(logo,'x',1),[-16.5,0,16.5]);
  assert.deepEqual(positions(logo,'y',1),[-4,0,4]);
  images.set(image.src,{width:200,height:100,transparent:true});
  assert.deepEqual(positions(logo,'x',1),[-17.75,0,17.75]);
});

test('Encaixar preserva o tamanho ao mover e só reduz até a maior medida que cabe',()=>{
  const {Layers,images}=placementFixture();
  const g={shape:'rect',w:40,h:20,radius:0};
  const l={...text,text:'CAFE',x:16,y:3.42,size:4,angle:0};
  assert.equal(Layers.fitRisk(l,g,images,1),1);
  assert.deepEqual(copy(Layers.fitSafe(l,g,images,1)),{size:4,x:15,y:3.42});
  assert.equal(Layers.fitRisk({...l,x:22},g,images,1),2);
  const wide={...l,text:'01234567890123456789',size:7,shadow:'#222222',shadowSize:10};
  const before=copy(wide), adjusted=Layers.fitSafe(wide,g,images,1);
  assert.equal(adjusted.size,3.76);
  assert.equal(adjusted.y,wide.y);
  assert.equal(Layers.fitRisk({...wide,...adjusted},g,images,1),0);
  assert.deepEqual(copy(wide),before);
  for(const skip of [{hidden:true},{locked:true},{text:'  '},{type:'base',hidden:true}])
    assert.equal(Layers.fitSafe({...wide,...skip},g,images,1),null);
  assert.equal(Layers.fitSafe(wide,g,images,10),null);
  assert.equal(Layers.fitSafe({...wide,text:'A'.repeat(180)},{...g,w:6},images,1),null);
});

test('Encaixe diagonal em curva busca a posição mais próxima na grade de centésimos de milímetro',()=>{
  const {Layers,Codes,images,outsideLabel}=placementFixture();
  const qr={...Codes.create('qr',{shape:'circle',w:30,h:30},'Café'),size:12,x:18.32,y:-16.18};
  for(const shape of ['circle','rect']){
    const g={shape,w:40,h:30,radius:12};
    const adjusted=Layers.fitSafe(qr,g,images,1);
    assert.equal(adjusted.size,12);
    assert.equal(Layers.fitRisk({...qr,...adjusted},g,images,1),0);
    // Verificação independente dos quatro cantos. No quadrante do QR,
    // o canto externo determina o maior X para cada Y.
    let min=Infinity;
    for(let y=0;y<=800;y++){
      let left=0,right=1300;
      if(outsideLabel(g,6,6+y/100,1))continue;
      while(left<right){
        const x=Math.ceil((left+right)/2);
        if(outsideLabel(g,6+x/100,6+y/100,1))right=x-1;else left=x;
      }
      min=Math.min(min,Math.hypot(left/100-qr.x,-y/100-qr.y));
    }
    assert.ok(Math.abs(min-Math.hypot(adjusted.x-qr.x,adjusted.y-qr.y))<.000001);
  }
});

test('Texto curvo reduz raio e fonte juntos. Imagem girada ignora áreas sem tinta e respeita figurinha',()=>{
  const {Layers,images}=placementFixture(),g={shape:'circle',w:24,h:18,radius:0};
  for(const arc of ['top','bottom']){
    const curved={...text,text:'ADOÇAR O DIA',size:8,angle:32,radius:16,x:-9,y:3,arc,outline:'#ffffff'};
    const adjusted=Layers.fitSafe(curved,g,images,1);
    assert.ok(adjusted.size<8 && adjusted.size>=.1);
    assert.equal(adjusted.radius,adjusted.size*2);
    assert.equal(Layers.fitRisk({...curved,...adjusted},g,images,1),0);
  }
  const art={...image,angle:90,size:12,x:12,y:-18},rect={shape:'rect',w:30,h:20,radius:0};
  images.set(art.src,{width:200,height:100,transparent:true});
  assert.deepEqual(copy(Layers.fitSafe(art,rect,images,2)),{size:12,x:11.5,y:-5});
  assert.deepEqual(copy(Layers.fitSafe(art,rect,images,2,.65)),{size:12,x:12,y:-7});
  assert.equal(Layers.fitSafe(art,rect,new Map(),2),null);
});

test('O encaixe recusa códigos sem espaço de leitura e conserva QR antigo, QR atual, EAN e barras',()=>{
  const {Layers,Codes,images}=placementFixture(), g={shape:'rect',w:62,h:50,radius:1};
  images.set(image.src,{width:232,height:232});
  for(const code of [Codes.create('qr',g,'Olá'),Codes.create('code128',g,'1958'),Codes.create('ean13',g,'123456789012'),
    {...image,qrText:'Antigo',angle:0}]){
    const large={...code,size:90,x:15,y:20};
    const adjusted=Layers.fitSafe(large,g,images,1);
    assert.ok(adjusted.size<90);
    assert.equal(Layers.fitRisk({...large,...adjusted},g,images,1),0);
    if(large.kind)assert.equal(Codes.warning({...large,...adjusted},g,1),'');
    assert.equal(Layers.fitSafe(large,{...g,w:10,h:10},images,1),null);
  }
});

test('O registro escolhido mede a camada variável novamente ao mover e preserva o marcador da planilha',()=>{
  const {Layers,Batch,images}=placementFixture(),g={shape:'circle',w:30,h:30,radius:0};
  const batch=Batch.validate({fields:['Nome'],rows:[{qty:1,values:['I']},{qty:2,values:['Chá de camomila']}]});
  const layer={...text,text:'{Nome}',x:1,y:14,size:5,angle:0};
  const resolve=(l,i=1)=>Batch.forRow({layers:[l]},batch,i,g).layers[0];
  const before=copy(layer),next=Layers.fitSafe(layer,g,images,1,1,resolve);
  assert.ok(next);
  assert.equal(Layers.fitRisk(resolve({...layer,...next}),g,images,1),0);
  assert.equal(({...layer,...next}).text,'{Nome}');
  assert.equal(resolve({...layer,...next},0).text,'I');
  assert.deepEqual(copy(layer),before);
});

test('Alinhamento calcula o espaço em elipses, cantos, figurinhas e texto com sombra ou arco',()=>{
  const {Layers,Codes,images,outsideLabel}=placementFixture();
  const g={shape:'circle',w:40,h:20,radius:6};
  const qr={...Codes.create('qr',g,'A'),size:8,x:0,y:2};
  const right=Layers.alignment(qr,g,images,'x',1,1);
  assert.equal(right,10.16);
  assert.equal(outsideLabel(g,right+4,6,1),false);
  assert.equal(outsideLabel(g,right+4+.01,6,1),true);
  const rect={...g,shape:'rect'};
  assert.equal(Layers.alignment({...qr,y:4},rect,images,'x',1,1),13);
  assert.equal(Layers.alignment({...qr,y:0},rect,images,'x',1,1,.7),16);
  const title={...text,text:'ABCD',size:4,angle:0,x:0,y:0,shadow:'#101010'};
  assert.equal(Layers.alignment(title,rect,images,'x',1,1),14.6);
  for (const arc of ['top','bottom']) {
    const l={...title,arc,radius:6};
    const y=Layers.alignment(l,g,images,'y',0,1);
    assert.ok(arc==='top'?y>0:y<0);
    assert.equal(Layers.clipped({...l,y},g,images),false);
  }
});
