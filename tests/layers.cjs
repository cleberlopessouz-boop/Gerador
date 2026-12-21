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
function placementFixture() {
  const state = vm.createContext({images:new Map(),TextEncoder});
  for (const f of ['samples','engine','layers','qr','codes'])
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
  return vm.runInContext('({Layers,Codes,images,readSaved,blankProject,outsideLabel})',state);
}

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
