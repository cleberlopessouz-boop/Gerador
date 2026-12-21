'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const images=new Map();
const env=vm.createContext({Blob,images,getArt:art=>images.get(art.src),
 artName:a=>a.label||a.file.replace(/\.[^.]+$/,'')||'Imagem'});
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

function pngUI(project={...example(),active:1}){
 project.arts.forEach((a,id)=>images.set(a.src,{id,width:80,height:80}));
 let closed;
 const jobs=[],downloads=[],rendered=[];
 const tab=()=>({classList:{toggle(){}},setAttribute(){}});
 const fields={
  pngPreview:canvas(),pngDpi:{value:'300'},pngPick:{add(){}},pngTransparent:{checked:false},
  pngGuide:{},pngSize:{},pngDownload:{isConnected:true,focus(){}},pngError:{},
  pngOne:tab(),pngMany:tab(),pngSingle:{},pngBatch:{},pngSummary:{},
  pngNameBy:{options:[],add(o){this.options.push(o)}},pngExample:{},pngPrivacy:{},
  pngFirst:{value:'1'},pngLast:{value:'2'},pngAll:{},pngBar:{},pngStatus:{},
  pngProgress:{hidden:true},pngCancel:{focus(){}},
  pngBox:{remove(){fields.pngDownload.isConnected=false}},
  dialog:{open:true,addEventListener(_,fn){closed=fn},close(){this.open=false;closed()}}
 };
 const makeCanvas=()=>{
  const c={...canvas(),toBlob(cb){jobs.push(cb)}};
  rendered.push(c);
  return c;
 };
 Object.assign(env,{s:project,busy:false,importing:false,ready:()=>true,fontsLoaded:Promise.resolve(),
  modal(){},$:id=>fields[id],Option:class{constructor(text,value){Object.assign(this,{text,value})}},fmt:n=>n,fileName:()=>'Teste',
  document:{createElement:makeCanvas},LastExport:{session:()=>4},download(blob,name,ticket){downloads.push({blob,name,ticket})}});
 return {fields,jobs,downloads,rendered};
}
const png=()=>new Blob([Buffer.from(blankImage.split(',')[1],'base64')],{type:'image/png'});

test('O download de uma arte PNG leva a sessão da exportação individual',async()=>{
 const {fields,jobs,downloads}=pngUI();
 await PNGExport.open();
 const pending=fields.pngDownload.onclick();
 jobs[0](png());
 await pending;
 assert.equal(downloads.length,1);
 assert.equal(downloads[0].ticket,4);
 assert.equal(downloads[0].blob.type,'image/png');
 assert.equal(fields.dialog.open,false);
});

test('A prévia começa na arte ativa e fechar durante a geração cancela o download',async()=>{
 const {fields,jobs,downloads,rendered}=pngUI();
 await PNGExport.open();
 assert.equal(fields.pngPick.value,1);
 assert.deepEqual(fields.pngPreview.draws,[[1,true]]);
 const pending=fields.pngDownload.onclick();
 assert.equal(fields.pngDownload.disabled,true);
 fields.dialog.close();
 jobs[0](png());
 await pending;
 assert.equal(downloads.length,0);
 assert.equal(rendered[0].width*rendered[0].height,1);
});

test('Lote tem intervalo, progresso, cancelamento e nova tentativa sem misturar os arquivos',async()=>{
 const {fields:f,jobs,downloads,rendered}=pngUI();
 await PNGExport.open();
 f.pngMany.onclick();
 assert.equal(f.pngBatch.hidden,false);
 assert.equal(f.pngSingle.hidden,true);
 assert.equal(f.pngDownload.textContent,'Baixar ZIP');
 assert.match(f.pngSummary.textContent,/2 PNGs/);
 f.pngFirst.value='3';f.pngFirst.oninput();
 assert.equal(f.pngDownload.disabled,true);
 f.pngAll.onclick();
 assert.equal(f.pngDownload.disabled,false);
 const interrupted=f.pngDownload.onclick();
 assert.equal(f.pngProgress.hidden,false);
 assert.equal(f.pngBar.max,2);
 f.pngCancel.onclick();jobs[0](png());
 await interrupted;
 assert.equal(downloads.length,0);assert.equal(rendered.length,1);
 assert.equal(f.pngProgress.hidden,true);assert.equal(f.pngDownload.disabled,false);
 assert.match(f.pngError.textContent,/cancelada/);
 f.pngFirst.value='2';f.pngFirst.oninput();
 const retry=f.pngDownload.onclick();
 jobs[1](png());await retry;
 assert.equal(downloads.length,1);
 assert.equal(downloads[0].name,'Teste-artes-2-2.zip');
 assert.equal(downloads[0].ticket,undefined);
 assert.equal(downloads[0].blob.type,'application/zip');
 assert.equal(f.pngBar.value,1);
 assert.equal(f.dialog.open,false);
});

// Leitor de teste independente da estrutura que produz o ZIP.
async function zipEntries(blob){
 const bytes=Buffer.from(await blob.arrayBuffer()),end=bytes.length-22;
 const word=p=>bytes.readUInt16LE(p),uint=p=>bytes.readUInt32LE(p);
 assert.equal(uint(end),0x06054b50);
 let pos=uint(end+16),next=0;
 assert.equal(pos+uint(end+12),end);
 const entries=[];
 for(let i=0;i<word(end+10);i++){
  const header=uint(pos+42),size=uint(pos+24),len=word(pos+28);
  assert.equal(header,next);
  assert.equal(uint(pos),0x02014b50);assert.equal(uint(header),0x04034b50);
  assert.equal(word(pos+10),0);assert.equal(word(header+8),0);
  assert.equal(size,uint(pos+20));assert.equal(size,uint(header+22));
  const name=bytes.toString('ascii',pos+46,pos+46+len);
  assert.equal(name,bytes.toString('ascii',header+30,header+30+word(header+26)));
  const start=header+30+len+word(header+28),data=bytes.subarray(start,start+size);
  let sum=0xffffffff;
  for(const b of data){
   sum^=b;
   for(let j=0;j<8;j++)sum=(sum>>>1)^(sum&1?0xedb88320:0);
  }
  assert.equal((sum^0xffffffff)>>>0,uint(pos+16));
  assert.equal(uint(header+14),uint(pos+16));
  entries.push({name,data});
  next=start+size;
  pos+=46+len+word(pos+30)+word(pos+32);
 }
 assert.equal(next,uint(end+16));assert.equal(pos,end);
 return entries;
}

function observePNGs(data=png()){
 const items=[];
 env.document={createElement(){
  const c=canvas();
  c.toBlob=cb=>{items.push({c,w:c.width,h:c.height});cb(data)};
  return c;
 }};
 return items;
}
test('ZIP da folha mista usa o tamanho e a densidade de cada arte sem repetir as quantidades físicas',async()=>{
 const project={...example(),mixed:true};
 project.arts.forEach((a,id)=>{
  a.file='mesmo nome.png';a.qty=10+id;
  a.format={shape:id?'circle':'rect',w:id?25.4:50.8,h:25.4,radius:1,bg:id?'#ffeedd':'#abc123'};
  images.set(a.src,{id,width:80,height:80});
 });
 const items=observePNGs(new Blob([png(),new Uint8Array(300000)]));
 const progress=[];
 const blob=await PNGExport.pack(project,{first:1,last:2,transparent:false,guide:true,dpi:300},
  (done,count)=>progress.push([done,count]));
 assert.deepEqual(progress,[[1,2],[2,2]]);
 const entries=await zipEntries(blob);
 assert.deepEqual(entries.map(x=>x.name),['arte-0001.png','arte-0002.png']);
 assert.deepEqual(items.map(x=>[x.w,x.h]),[[600,300],[300,300]]);
 assert.deepEqual(items.map(x=>x.c.fills),[['white','#abc123'],['white','#ffeedd']]);
 for(const [i,{data}] of entries.entries()){
  assert.equal(data.readUInt32BE(41),11811);
  assert.equal(data.readUInt32BE(45),11811);
  const {c}=items[i];
  assert.equal(c.width*c.height,1);assert.equal(c.strokes.length,1);
  assert.deepEqual(c.draws,[[i,true]]);
 }
});

test('ZIP de registros mantém o número original e o texto certo no intervalo de uma planilha',async()=>{
 const project=blankProject();
 project.batch=Batch.mapData(Batch.parseCSV('Nome;Qtd\nAna;8\nLuiza;4\nRavi;6'),[0],1);
 project.arts=[Batch.makeArt(project.batch,null,layout(project))];
 images.set(project.arts[0].src,{id:'blank',width:1,height:1});
 const items=observePNGs(),before=JSON.stringify(project);
 const opts={first:2,last:3,transparent:true,guide:false,dpi:150};
 const blob=await PNGExport.pack(project,opts);
 assert.deepEqual((await zipEntries(blob)).map(x=>x.name),['registro-0002.png','registro-0003.png']);
 assert.deepEqual(items.map(x=>x.c.texts),[['Luiza'],['Ravi']]);
 assert.ok(items.every(x=>!x.c.strokes.length&&x.c.fills[0]==='transparent'));
 assert.equal(JSON.stringify(project),before);
 for(const [first,last] of [[3,2],[1,4],[0,3],[1.2,3]])await assert.rejects(PNGExport.pack(project,{...opts,first,last}),/intervalo/);
 assert.equal(items.length,2);
});

test('Nome da arte é opcional, retira a extensão e preserva o número mesmo com nomes repetidos',async()=>{
 const project=example();
 project.arts[0].file='Café com açúcar.png';
 project.arts[1].label='Café com açúcar';
 const {fields:f,downloads}=pngUI(project);
 await PNGExport.open();
 f.pngMany.onclick();
 assert.equal(f.pngNameBy.value,'');
 assert.equal(f.pngPrivacy.hidden,true);
 assert.equal(f.pngExample.textContent,'Exemplo · arte-0001.png');
 assert.deepEqual(f.pngNameBy.options.map(o=>o.value),['art']);
 f.pngNameBy.value='art';f.pngNameBy.onchange();
 assert.equal(f.pngPrivacy.hidden,false);
 assert.match(f.pngExample.textContent,/arte-0001-Cafe-com-acucar\.png$/);
 observePNGs();
 const pending=f.pngDownload.onclick();
 assert.equal(f.pngNameBy.disabled,true);
 await pending;
 const entries=await zipEntries(downloads[0].blob);
 assert.deepEqual(entries.map(x=>x.name),['arte-0001-Cafe-com-acucar.png','arte-0002-Cafe-com-acucar.png']);
 await assert.rejects(PNGExport.pack(project,{first:1,last:2,dpi:150,nameBy:'0'}),/nomes dos arquivos/);
});

test('A prévia acompanha o intervalo e só usa a coluna escolhida, com aviso ao compartilhar',async()=>{
 const p=blankProject();
 p.batch=Batch.mapData(Batch.parseCSV('Nome;Código\nJoão;015\nÁgata;077'),[0,1],-1);
 p.arts=[Batch.makeArt(p.batch,null,layout(p))];
 const {fields:f,jobs,downloads}=pngUI(p);
 await PNGExport.open();
 f.pngMany.onclick();
 assert.deepEqual(f.pngNameBy.options.map(o=>[o.text,o.value]),[['Nº + Nome','0'],['Nº + Código','1']]);
 assert.equal(f.pngNameBy.value,'');
 assert.equal(f.pngExample.textContent,'Exemplo · registro-0001.png');
 assert.equal(f.pngPrivacy.hidden,true);
 f.pngNameBy.value='0';f.pngNameBy.onchange();
 assert.match(f.pngExample.textContent,/registro-0001-Joao\.png$/);
 assert.equal(f.pngPrivacy.hidden,false);
 f.pngFirst.value='';f.pngFirst.oninput();
 assert.equal(f.pngExample.textContent,'');
 f.pngFirst.value='2';f.pngFirst.oninput();
 assert.match(f.pngExample.textContent,/registro-0002-Agata\.png$/);
 f.pngNameBy.value='';f.pngNameBy.onchange();
 assert.equal(f.pngExample.textContent,'Exemplo · registro-0002.png');
 assert.equal(f.pngPrivacy.hidden,true);
 f.pngNameBy.value='1';f.pngNameBy.onchange();
 assert.match(f.pngExample.textContent,/registro-0002-077\.png$/);
 const pending=f.pngDownload.onclick();
 jobs[0](png());await pending;
 assert.equal(downloads[0].name,'Teste-registros-2-2.zip');
 assert.equal((await zipEntries(downloads[0].blob))[0].name,'registro-0002-077.png');
});

test('ZIP impede caminhos e limita o sufixo a 48 caracteres ASCII, com retorno ao número para campos vazios',async()=>{
 const p=blankProject(),values=['../Açúcar\\Café:*?','Açúcar / Café','👍','', 'É'.repeat(90)];
 p.batch=Batch.validate({fields:['Descrição','Código'],rows:values.map(v=>({values:[v,'X'],qty:2}))});
 p.arts=[Batch.makeArt(p.batch,null,layout(p))];
 images.set(p.arts[0].src,{id:'base',width:1,height:1});
 const items=observePNGs(),opts={first:1,last:values.length,dpi:150,nameBy:'0'};
 const entries=await zipEntries(await PNGExport.pack(p,opts));
 assert.deepEqual(entries.map(x=>x.name),['registro-0001-Acucar-Cafe.png','registro-0002-Acucar-Cafe.png',
  'registro-0003.png','registro-0004.png','registro-0005-'+'E'.repeat(48)+'.png']);
 for(const nameBy of ['art','-1','2','00','../0','__proto__',null,0,false])
  await assert.rejects(PNGExport.pack(p,{...opts,nameBy}),/nomes dos arquivos/);
 assert.equal(items.length,values.length);
});

test('O limite de 50 MB interrompe o lote antes da próxima imagem e libera a superfície',async()=>{
 const project=example();
 project.arts.forEach((a,id)=>images.set(a.src,{id,width:80,height:80}));
 // Um bloco reutilizado em vez de reservar 50 MB no teste.
 const block=new Blob([new Uint8Array(100000)]);
 const items=observePNGs(new Blob([png(),...Array(500).fill(block)]));
 const options={first:1,last:2,dpi:600,transparent:false,guide:false};
 await assert.rejects(PNGExport.pack(project,options),/50 MB/);
 assert.equal(items.length,1);
 assert.equal(items[0].c.width*items[0].c.height,1);
});

test('A troca de projeto durante o processamento impede a entrega de um ZIP incompleto',async()=>{
 const {fields:f,jobs,downloads,rendered}=pngUI();
 await PNGExport.open();
 f.pngMany.onclick();
 const pending=f.pngDownload.onclick();
 env.s=blankProject();
 jobs[0](png());
 await pending;
 assert.equal(rendered.length,1);
 assert.equal(downloads.length,0);
 assert.match(f.pngError.textContent,/projeto mudou/i);
});
