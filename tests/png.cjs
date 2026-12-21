'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const images=new Map();
const env=vm.createContext({Blob,images,getArt:art=>images.get(art.src)});
for(const file of ['samples','layers','engine','batch','png']){
 vm.runInContext(fs.readFileSync('dist/'+file+'.js','utf8'),env,{filename:file+'.js'});
}
const {PNGExport,Batch,blankImage}=vm.runInContext('({PNGExport,Batch,blankImage})',env);
const {layout,example,blankProject}=env;

test('Escolha de dpi respeita as medidas da etiqueta, inclusive quando a folha não comporta a arte',()=>{
 const project={...example(),w:50.8,h:25.4,shape:'oval'};
 for(const dpi of [150,300,600]){
  const dims=PNGExport.dimensions(layout(project),dpi);
  assert.equal(dims.width,dpi*2);
  assert.equal(dims.height,dpi);
  assert.equal(dims.limited,false);
 }
 for(const [w,h] of [[500,500],[500,5],[5,500],[300,360]]){
  const grid=layout({...project,w,h});
  assert.ok(grid.error);
  const dims=PNGExport.dimensions(grid,600);
  assert.ok(dims.limited&&dims.dpi<600);
  assert.ok(dims.width*dims.height<=8000000);
  assert.ok(Math.max(dims.width,dims.height)<=4096);
  assert.ok(Math.abs(dims.width/w-dims.height/h)<=1/Math.min(w,h));
 }
});

test('Insere ou substitui pHYs com CRC correto e preserva os bytes da imagem PNG',async()=>{
 const raw=Buffer.from(blankImage.split(',')[1],'base64');
 const dims={width:1,height:1},source=new Blob([raw],{type:'image/png'});
 const first=await PNGExport.withDensity(source,dims,{w:1,h:2});
 const header=Buffer.from(await first.arrayBuffer());
 assert.equal(header.readUInt32BE(41),1000);
 assert.equal(header.readUInt32BE(45),500);
 const next=await PNGExport.withDensity(first,dims,{w:25.4/300,h:25.4/300});
 assert.equal(next.type,'image/png');
 const bytes=Buffer.from(await next.arrayBuffer());
 assert.equal(bytes.subarray(33,54).toString('hex'),'000000097048597300002e2300002e230178a53f76');
 assert.deepEqual(Buffer.concat([bytes.subarray(0,33),bytes.subarray(54)]),raw);
});

// Espie o contexto 2D e execute o motor real de desenho, sem dependência de navegador.
function canvas(){
 const fills=[],strokes=[],draws=[],texts=[],shapes=[];
 const ctx={
  clearRect(){},save(){},restore(){},scale(){},rotate(){},translate(){},beginPath(){},clip(){},
  setLineDash(parts){this.dash=parts.join(',')},
  ellipse(){shapes.push('ellipse')},roundRect(){shapes.push('roundRect')},
  fillRect(){fills.push(this.fillStyle)},
  stroke(){strokes.push([this.strokeStyle,this.lineWidth,this.dash])},
  drawImage(img){draws.push([img.id,this.imageSmoothingEnabled])},
  fillText(text){texts.push(text)}
 };
 return {width:600,height:300,getContext:()=>ctx,fills,strokes,draws,texts,shapes};
}

test('A arte escolhida usa o recorte, o fundo opaco ou transparente e o contorno sem alterar o projeto',()=>{
 const p={...example(),shape:'rect',bg:'#ffaa22',guide:false,stroke:'dash'};
 p.arts.forEach((a,id)=>images.set(a.src,{id,width:80,height:80}));
 const before=JSON.stringify(p),opaque=canvas(),transparent=canvas();
 PNGExport.paint(opaque,p,layout(p),{index:1,transparent:false,guide:true});
 assert.deepEqual(opaque.shapes,['roundRect','roundRect']);
 assert.deepEqual(opaque.draws,[[1,true]]);
 assert.deepEqual(opaque.fills,['white',p.bg]);
 assert.deepEqual(opaque.strokes,[[p.color,p.line,'1,0.7']]);
 PNGExport.paint(transparent,p,layout(p),{index:0,transparent:true,guide:false});
 assert.deepEqual(transparent.fills,['transparent']);
 assert.deepEqual(transparent.strokes,[]);
 assert.equal(JSON.stringify(p),before);
});

test('O registro escolhido preenche a camada de texto e conserva o QR, mesmo com a base oculta',()=>{
 const p=blankProject(),grid=layout(p);
 p.batch=Batch.mapData(Batch.parseCSV('Número\n001\n002'),[0],-1);
 p.arts=[Batch.makeArt(p.batch,null,grid)];
 const layers=p.arts[0].layers;
 layers.unshift({type:'base',hidden:true});
 layers.push({type:'image',src:'qr',size:5,x:0,y:0,angle:0,qrText:'abc'});
 images.set(p.arts[0].src,{id:'base',width:1,height:1});
 images.set('qr',{id:'qr',width:200,height:200});
 const c=canvas();
 PNGExport.paint(c,p,grid,{index:1,transparent:true,guide:false});
 assert.deepEqual(c.shapes,['ellipse']);
 assert.deepEqual(c.draws,[['qr',false]]);
 assert.deepEqual(c.texts,['002']);
 assert.equal(layers[1].text,'{Número}');
});

test('A prévia começa na arte ativa e fechar durante a geração cancela o download',async()=>{
 const project={...example(),active:1};
 project.arts.forEach((a,id)=>images.set(a.src,{id,width:80,height:80}));
 let finish,downloaded=false,closed;
 const fields={
  pngPreview:canvas(),pngDpi:{value:'300'},pngPick:{add(){}},pngTransparent:{checked:false},
  pngGuide:{},pngSize:{},pngDownload:{isConnected:true},pngError:{},
  pngBox:{remove(){fields.pngDownload.isConnected=false}},
  dialog:{open:true,addEventListener(_,fn){closed=fn},close(){this.open=false;closed()}}
 };
 const surface={...canvas(),toBlob(cb){finish=cb}};
 Object.assign(env,{s:project,busy:false,importing:false,ready:()=>true,fontsLoaded:Promise.resolve(),
  modal(){},$:id=>fields[id],artName:a=>a.file,Option:class{},fmt:n=>n,fileName:()=>'Teste',
  document:{createElement:()=>surface},download(){downloaded=true}});
 await PNGExport.open();
 assert.equal(fields.pngPick.value,1);
 assert.deepEqual(fields.pngPreview.draws,[[1,true]]);
 const pending=fields.pngDownload.onclick();
 assert.equal(fields.pngDownload.disabled,true);
 fields.dialog.close();
 finish(new Blob([Buffer.from(blankImage.split(',')[1],'base64')]));
 await pending;
 assert.equal(downloaded,false);
 assert.equal(surface.width*surface.height,1);
});
