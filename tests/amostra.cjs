'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
function load(extra={}){
 const env=vm.createContext({window:{},Blob,...extra});
 for(const f of ['samples','engine','layers','batch','extras','reprint','amostra','pdf'])
  vm.runInContext(fs.readFileSync('dist/'+f+'.js','utf8'),env,{filename:f+'.js'});
 return {env,...vm.runInContext('({example,layout,blankProject,Batch,Extras,Amostra})',env)};
}
const {example,layout,blankProject,Batch,Extras,Amostra,env}=load();
function check(source,index){
 const before=JSON.stringify(source);
 const job=Amostra.plan(source,index),{project,sheet}=job;
 assert.equal(JSON.stringify(source),before);
 assert.equal(job.sample,true);
 assert.equal(sheet.total,1);assert.equal(sheet.pages,1);assert.equal(sheet.per,1);
 const [cell]=sheet.cells(0);
 assert.equal(cell.id,index);
 assert.equal(cell.x,(sheet.width-cell.w)/2);
 assert.equal(cell.y,(sheet.height-cell.h)/2);
 assert.equal(sheet.skip,0);assert.equal(project.omit,undefined);
 assert.equal(project.mirror,source.mirror);assert.equal(project.guide,source.guide);
 return job;
}
test('Folha nova centraliza uma cópia de uma arte sem quantidade e ignora posições e deslocamentos',()=>{
 const p={...example(),skip:9,omit:[10,14],slotRows:10,slotCols:5,grid:'manual',cols:5,rows:10,shiftX:2,shiftY:1};
 p.arts[1].qty=0;
 const job=check(p,1);
 assert.equal(job.sheet.width,210);assert.equal(job.sheet.height,297);
 assert.equal(job.project.arts[1].qty,1);
 assert.equal(job.project.arts[0].qty,0);
 assert.equal(job.project.active,1);
 for(const i of [-1,2,1.2,'1',undefined])assert.throws(()=>Amostra.plan(p,i),/Escolha/);
});
test('Amostra de kit traz as medidas, o fundo e a figurinha da peça escolhida',()=>{
 const p={...example(),mixed:true,packing:'auto',orientation:'landscape',mirror:true,bleed:1};
 p.arts[0].format={w:100,h:100,shape:'circle'};
 p.arts[1].format={w:55,h:32,shape:'rect',bg:'#478534',radius:2};
 p.arts[1].sticker=1.5;
 const {project,sheet}=check(p,1);
 assert.equal(sheet.width,297);assert.equal(sheet.height,210);
 assert.equal(project.bg,'#478534');
 assert.equal(sheet.shape,'rect');assert.equal(sheet.radius,2);
 assert.equal(sheet.w,55);assert.equal(sheet.h,32);
 assert.equal(project.arts[1].sticker,1.5);
 assert.equal(Extras.bleed(project,sheet),0);
 const other=check(p,0);
 assert.equal(other.sheet.w,100);assert.equal(other.sheet.shape,'circle');
 assert.equal(Extras.bleed(other.project,other.sheet),1);
});
test('Amostra de planilha mantém a linha original, as camadas e as medidas da etiqueta oval',()=>{
 const p={...blankProject(),shape:'oval',w:40,h:17,flow:'stack',skip:5,mirror:true};
 const batch={fields:['Aluno'],rows:['Nina','Pedro','Caio'].map(value=>({values:[value],qty:50}))};
 p.arts=[Batch.makeArt(batch,null,layout(p))];p.batch=batch;
 const {project,sheet}=check(p,2);
 const a=project.arts[0];
 assert.equal(a.qty,1);assert.equal(a.layers[0].text,'{Aluno}');
 assert.equal(sheet.w,40);assert.equal(sheet.h,17);assert.equal(sheet.shape,'circle');
 assert.equal(Batch.forRow(a,project.batch,sheet.cells(0)[0].id,sheet).layers[0].text,'Caio');
});
test('Amostra usa margens e papel personalizado, sem reduzir a etiqueta para caber',()=>{
 const p={...example(),size:'custom',pw:80,ph:40,mx:2,my:3,w:36,h:74,shape:'rect'};
 check(p,0);
 assert.throws(()=>Amostra.plan({...p,w:36.01},0),/não cabe/);
 assert.throws(()=>Amostra.plan({...p,h:74.01},0),/não cabe/);
});
test('O PDF usa uma imagem centralizada, escala real, sangria, marcas e espelhamento',async()=>{
 const p={...example(),shape:'rect',w:50,h:30,radius:0,guide:true,edgeMarks:true,bleed:2,mirror:true};
 const {project,sheet}=check(p,1);
 const pad=Extras.bleed(project,sheet),page=sheet.cells(0),marks=Extras.cropLines(project,sheet,page);
 assert.equal(marks.length,8);
 const tile={width:540,height:340,toBlob:cb=>cb(new Blob(['arte'],{type:'image/jpeg'}))};
 const blob=await env.window.makePDF({...sheet,pages:[page],mirror:project.mirror,line:project.line,
  artworks:new Map([[1,tile]]),pad,marks:[marks]});
 const pdf=await blob.text();
 assert.equal((pdf.match(/\/Subtype \/Image/g)||[]).length,1);
 assert.equal((pdf.match(/ re S/g)||[]).length,1);
 assert.match(pdf,/\/Count 1\b/);assert.match(pdf,/\/PrintScaling \/None/);
 const mm=n=>+(n*72/25.4).toFixed(5);
 assert.ok(pdf.includes('q -1 0 0 1 '+mm(210)+' 0 cm'));
 assert.ok(pdf.includes(mm(54)+' 0 0 '+mm(34)+' '+mm(78)+' '+mm(131.5)+' cm /Im'));
});
test('Prévia e envio se referem à mesma peça. Mudança de projeto ou duplo clique não envia outro PDF',async()=>{
 const fields={},sent=[],p={...example(),mixed:true,mirror:true};
 p.arts[1].format={w:45,h:20,shape:'rect'};
 const before=JSON.stringify(p),$=key=>fields[key];
 const {env:ui,Amostra:module}=load({s:p,$,L:layout(p),fontsLoaded:Promise.resolve(),busy:false,importing:false,ready:()=>true,
  exportPDF:(...args)=>sent.push(args),getArt:a=>a.src,fmt:String,txt:(id,text)=>$(id).textContent=text,
  artName:a=>a.file,Option:class{},modal(title,html){
   for(const [,id] of html.matchAll(/id="([^"]+)"/g))fields[id]={isConnected:true};
   fields.dialog={open:true,addEventListener(){},close(){this.open=false}};
   fields.samplePreview.classList={toggle:(key,value)=>{fields.mirror=value}};
   fields.samplePick.add=()=>{};
   fields.samplePaper.getContext=()=>({fillRect(){},scale(){},drawImage(){}});
  }});
 ui.paintLabel=(canvas,grid,state,src)=>{fields.src=src};
 module.open();await ui.fontsLoaded;
 assert.equal(fields.mirror,true);assert.equal(fields.src,p.arts[0].src);
 fields.samplePick.value='1';fields.samplePick.onchange();
 assert.equal(fields.src,p.arts[1].src);assert.equal(fields.sampleLabelSize.textContent,'45 × 20 mm');
 ui.s=example();fields.sampleDownload.onclick();assert.equal(sent.length,0);
 ui.s=p;fields.sampleDownload.onclick();fields.sampleDownload.onclick();
 assert.equal(sent.length,1);assert.equal(sent[0][0],null);assert.equal(sent[0][1].sample,true);
 assert.equal(sent[0][1].sheet.cells(0)[0].id,1);
 assert.equal(JSON.stringify(p),before);
});
