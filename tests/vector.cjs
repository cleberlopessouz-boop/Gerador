'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = file => fs.readFileSync(path.join(__dirname,'../dist',file));
const grid = {w:30,h:20,shape:'rect',radius:2};
const base = {type:'base',hidden:true};
const text = {type:'text',text:'Café',hidden:false,font:'Dancing',size:4,x:0,y:1,angle:12,
  color:'#202020',bold:true,radius:7,arc:'straight'};
const png = 'data:image/png;base64,YQ==';
function canvas() {
  let angle = 0, scale = 1, y = 0;
  const stack = [], ctx = {
    save(){stack.push([angle,scale,y])}, restore(){[angle,scale,y]=stack.pop()},
    scale(x){scale*=x}, translate(x,dy){y+=dy*scale}, rotate(a){angle+=a},
    getTransform(){const a=scale*Math.cos(angle),b=scale*Math.sin(angle);return {a,b,c:-b,d:a,e:0,f:y}},
    measureText(t){return {width:t.length*70}}, drawImage(){}
  };
  return {getContext:()=>ctx,toDataURL:()=>png};
}
function project(portable=false) {
  const requests = [];
  const face = (family,weight,data) => ({
    style:{getPropertyValue:key=>({'font-family':family,'font-weight':weight,src:'url("'+data+'")'})[key]}
  });
  const document = {
    createElement:canvas,
    getElementById:id=>id==='font-license' && portable ? {textContent:'SIL <OFL> & fontes'} : null,
    styleSheets:[{cssRules:[face('DM','','data:font/ttf;base64,YQ=='),
      face('DM','700','data:font/ttf;base64,Yg=='),face('Dancing','400 700','data:font/woff2;base64,Yw==')]}]
  };
  const env = vm.createContext({
    Blob,TextEncoder,document,images:new Map(),
    async fetch(url){
      requests.push(url);
      assert.match(url,/^\.\/(400Regular\.ttf|700Bold\.ttf|Dancing\.woff2|OFL\.txt|Fonts\.txt)$/);
      return new Response(read(url.slice(2)));
    },
    dataURL:async blob=>'data:'+blob.type+';base64,'+Buffer.from(await blob.arrayBuffer()).toString('base64')
  });
  for(const file of ['samples','engine','layers','qr','codes','batch','vector']){
    vm.runInContext(read(file+'.js').toString(),env,{filename:file+'.js'});
  }
  const {Batch,Vector,blankProject} = vm.runInContext('({Batch,Vector,blankProject})',env);
  const p = blankProject();
  return {state:{...p,...p.arts[0],line:.2,stroke:'dash'},env,requests,Batch,build:Vector.build};
}

test('SVG gira e inverte a imagem de base sem espelhar o texto nem alterar o recorte',async()=>{
 const {build,state,env}=project();
 const im={width:100,height:40,src:'cafe.png'};
 Object.assign(state,{src:im.src,scale:100,angle:90,flipX:true,fitRotated:true,layers:[text]});
 const svg=await build(state,grid,im,env.images);
 assert.match(svg,/id="base" transform="translate\(15 10\) rotate\(90\) scale\(-1 1\)"><image x="-10" y="-4" width="20" height="8"/);
 assert.match(svg,/id="camada1" transform="translate\(15 11\) rotate\(12\)"/);
});
test('SVG usa medidas físicas, corte interno opcional, imagens locais e ignora camadas ocultas',async()=>{
  const {build,state,env,requests} = project();
  const im = {width:100,height:40,src:'cafe.png'};
  state.src = im.src;
  state.name = 'A </title><script> & "Café"\x01';
  state.fx = {shadow:30};
  state.layers = [{...text,hidden:true},{type:'image',src:png,x:1,y:-2,size:8,angle:90}];
  env.images.set(png,{width:30,height:60,src:png});
  const svg = await build(state,grid,im,env.images);
  assert.match(svg,/width="30mm" height="20mm" viewBox="0 0 30 20"/);
  assert.match(svg,/x="0.1" y="0.1" width="29.8" height="19.8" rx="1.9" id="corte"/);
  assert.match(svg,/stroke-dasharray="1 .7"/);
  assert.match(svg,/id="fundo" fill="#ffffff"/);
  assert.match(svg,/flood-opacity="0.3"/);
  assert.match(svg,/transform="translate\(16 8\) rotate\(90\)"><image x="-2" y="-4" width="4" height="8"/);
  assert.match(svg,/&lt;script&gt; &amp; &quot;Café&quot;�/);
  assert.equal(svg.split('xlink:href="'+png+'"').length,3);
  assert.doesNotMatch(svg,/<script|<text|cafe\.png|\x01/);
  assert.deepEqual(requests,[]);
  state.layers = [base];
  const oval = await build(state,{...grid,shape:'circle'},im,env.images,{transparent:true,guide:false});
  assert.match(oval,/<ellipse cx="15" cy="10" rx="15" ry="10"/);
  assert.doesNotMatch(oval,/id="fundo"|id="corte"|<image|<filter/);
});

test('O SVG portátil mantém o texto editável, o arco e os três efeitos sem buscar fontes na rede',async()=>{
  const {build,state,requests} = project(true);
  state.layers = [{...text,arc:'top',gradient:'#ffffff',shadow:'#111111',outline:'#000000'},
    {...text,font:'DM',text:'A & <B>',maxWidth:10}, {...text,font:'DM',bold:false}];
  const svg = await build(state,grid);
  assert.deepEqual(requests,[]);
  assert.match(svg,/SIL &lt;OFL&gt; &amp; fontes/);
  for (const data of ['ttf;base64,YQ==','ttf;base64,Yg==','woff2;base64,Yw==']) assert.ok(svg.includes(data));
  assert.equal(svg.match(/<text /g).length,10);
  assert.equal(svg.match(/opacity="\.65"/g).length,4);
  assert.equal(svg.match(/stroke-width="10.24"/g).length,4);
  assert.equal(svg.match(/fill="url\(#cor0\)"/g).length,4);
  assert.equal(svg.match(/<linearGradient/g).length,1);
  assert.equal(new Set(svg.match(/matrix\([^)]+\)/g)).size,5);
  assert.match(svg,/textLength="320" lengthAdjust="spacingAndGlyphs"/);
  assert.match(svg,/A &amp; &lt;B&gt;/);
  await assert.rejects(build({...state,layers:[{...text,font:'inexistente'}]},grid),/Fonte/);
});

test('Na versão instalada o SVG inclui cada fonte usada uma vez e guarda as licenças locais',async()=>{
  const {build,state,requests} = project();
  state.layers = [text,{...text,arc:'bottom',bold:false},{...text,font:'DM'}];
  const svg = await build(state,grid);
  assert.deepEqual(requests.sort(),['./700Bold.ttf','./Dancing.woff2','./Fonts.txt','./OFL.txt']);
  assert.ok(svg.includes(read('Dancing.woff2').toString('base64')));
  assert.ok(svg.includes(read('700Bold.ttf').toString('base64')));
  assert.match(svg,/SIL OPEN FONT LICENSE/);
  assert.doesNotMatch(svg,/url\((?!data:|#)|href="https?:/);
});

test('Texto e códigos vetoriais do SVG correspondem apenas ao registro selecionado',async()=>{
  const {build,state,Batch} = project(true);
  const batch = {fields:['nome','id'],rows:[{values:['Lia','AB']},{values:['Eva & João','A<&>']}]};
  const code = {type:'code',size:10,x:0,y:2,angle:30,field:'id',text:'',hidden:false};
  state.layers = [{...text,text:'{nome}'},{...code,kind:'qr',ink:'#07513d'},{...code,kind:'code128'}];
  const svg = await build(Batch.forRow(state,batch,1,grid),grid);
  assert.match(svg,/Eva &amp; João/);
  assert.doesNotMatch(svg,/Lia|\{nome\}|<image/);
  assert.match(svg,/A&lt;&amp;&gt;/);
  assert.match(svg,/fill="#07513d"/);
  assert.equal(svg.match(/<path d=/g).length,2);
});

test('Figurinha mantém camada de texto editável, borda e corte com a mesma silhueta',async()=>{
  const {build,state,env} = project(true);
  env.paintLabel = c=>{c.cutPaths=[[[0,0],[12,0],[12,4]],[[3,5],[6,5],[6,7]]]};
  state.sticker = 2;
  state.layers = [text];
  const svg = await build(state,grid);
  assert.equal(svg.split('M0 0L12 0L12 4ZM3 5L6 5L6 7Z').length,3);
  assert.match(svg,/translate\(3 2\) scale\(0.8\)/);
  assert.match(svg,/<text /);
  assert.doesNotMatch(svg,/id="fundo"|<image/);
  const clean = await build(state,grid,null,null,{guide:false});
  assert.match(clean,/id="borda"/);
  assert.doesNotMatch(clean,/id="corte"/);
});
