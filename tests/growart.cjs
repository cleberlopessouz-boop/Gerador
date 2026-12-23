'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const env=vm.createContext({window:{}});
for(const name of ['samples','layers','engine','codes','batch','growart'])
 vm.runInContext(fs.readFileSync('dist/'+name+'.js','utf8'),env,{filename:name+'.js'});
const {GrowArt,example,layout,readSaved,Batch,blankProject,imageRatio}=
 vm.runInContext('({GrowArt,example,layout,readSaved,Batch,blankProject,imageRatio})',env);
const restore=p=>readSaved({matriz:3,project:JSON.parse(JSON.stringify(p))});
const text={type:'text',text:'Jardim',x:2,y:-1.5,size:4.15,angle:32,hidden:false,arc:'top',
 radius:8,bold:true,color:'#202014',outline:'#ffffff',outlineSize:4,locked:true};

test('Aumentar preserva o enquadramento, a trava, as quantidades e o original até confirmar',()=>{
 const p={...example(),shape:'rect',w:40,h:25,radius:3,shiftX:1,shiftY:-1,bleed:1,safe:2};
 const [one,two]=p.arts;
 Object.assign(one,{qty:1,dx:1.05,dy:-1.25,angle:20,flipX:true,fitRotated:true,layers:[text]});
 Object.assign(two,{qty:1,sticker:1.5,layers:[{type:'base',hidden:true},
  {type:'image',file:'Foto.png',src:'data:image/png;base64,AAAA',size:12,x:-1,y:1,angle:30,hidden:true}]});
 const before=JSON.stringify(p),warnings=[];
 const patch=GrowArt.resize(p,{w:80,h:50},warnings),next=restore({...p,...patch});
 assert.equal(JSON.stringify(p),before);
 assert.deepEqual(warnings,[]);
 assert.deepEqual([next.w,next.h,next.radius,next.bleed,next.safe,next.shiftX,next.shiftY],[80,50,6,1,2,1,-1]);
 assert.equal(layout(next).total,2);
 const [a,b]=next.arts,im={width:800,height:530};
 assert.equal(imageRatio(layout(next),a,im),2*imageRatio(layout(p),one,im));
 assert.deepEqual([a.dx,a.dy,a.angle,a.flipX,a.src,a.qty],[2.1,-2.5,20,true,one.src,1]);
 assert.deepEqual({...a.layers[0]},{...text,x:4,y:-3,size:8.3,radius:16});
 assert.equal(b.sticker,3);
 assert.deepEqual({...b.layers[0]},{type:'base',hidden:true});
 assert.deepEqual({...b.layers[1]},{...two.layers[1],size:24,x:-2,y:2});
});

test('O retângulo da A4 acomoda o desenho quadrado sem esticar ou deslocar o texto para fora',()=>{
 const s={...blankProject(),w:100,h:100,shape:'rect',radius:0};
 Object.assign(s.arts[0],{dx:5,dy:3,layers:[{...text,x:40,y:-20,size:6}]});
 const patch=GrowArt.resize(s,{w:210,h:297},[],true);
 const {layers,dx,dy}=patch.arts[0];
 assert.deepEqual([patch.w,patch.h,dx,dy],[210,297,10.5,6.3]);
 assert.deepEqual([layers[0].x,layers[0].y,layers[0].size],[84,-42,12.6]);
 assert.equal(s.arts[0].layers[0].x,40);
});
test('Na folha mista só a arte escolhida muda, inclusive quando o diâmetro antigo difere de h',()=>{
 const p={...example(),mixed:true,active:1,packing:'auto'};
 for(const art of p.arts)Object.assign(art,{format:{shape:'circle',w:30,h:140,radius:1,bg:'#ff0088'},qty:1,layers:[text]});
 const patch=GrowArt.resize(p,{w:90,h:90}),draft={...p,...patch};
 assert.equal(draft.arts[0],p.arts[0]);
 assert.equal(draft.w,p.w);
 const next=restore(draft),a=next.arts[1];
 assert.deepEqual({...a.format},{...p.arts[1].format,w:90,h:90});
 assert.equal(a.layers[0].radius,24);
 assert.equal(layout(next).cells(0).find(c=>c.id===1).h,90);
 assert.deepEqual(Object.keys(GrowArt.resize(p,{w:30,h:30})),[]);
});

test('O modelo da planilha cresce com os textos e códigos sem perder vínculos ou duplicar registros',()=>{
 const batch={fields:['Nome'],rows:[{values:['Ana'],qty:1},{values:['Bia'],qty:1}]};
 const p={...blankProject(),shape:'oval',w:30,h:20,batch};
 const art=Batch.makeArt(batch,null,layout(p));
 art.layers.push(Batch.codeArt(batch,'qr',layout(p)).layers[0]);
 p.arts=[art];
 const draft={...p,...GrowArt.resize(p,{w:90,h:60})};
 assert.equal(draft.batch,batch);
 const next=restore(draft),g=layout(next),model=next.arts[0];
 assert.equal(g.total,2);
 assert.equal(model.layers[0].text,'{Nome}');
 assert.equal(model.layers[1].field,'Nome');
 for(let id=0;id<2;id++){
  const row=Batch.forRow(model,next.batch,id,g);
  row.layers.forEach((l,i)=>{
   assert.equal(l.text,batch.rows[id].values[0]);
   assert.equal(l.size,+(art.layers[i].size*3).toFixed(2));
  });
 }
});

test('Os limites de impressão geram um aviso único e o projeto ainda pode ser reaberto',()=>{
 const p={...blankProject(),w:30,h:30},a=p.arts[0],warnings=[];
 Object.assign(a,{sticker:3,qty:2,dx:150,dy:-200,layers:[{...text,x:-140,size:160,radius:200}]});
 const next=restore({...p,...GrowArt.resize(p,{w:144.6,h:144.6},warnings)}),result=next.arts[0];
 assert.equal(warnings.length,1);
 assert.deepEqual([result.dx,result.dy,result.sticker],[500,-500,5]);
 assert.deepEqual([result.layers[0].x,result.layers[0].size,result.layers[0].radius],[-500,500,500]);
 assert.equal(layout(next).pages,1);
 assert.throws(()=>GrowArt.resize(p,{w:NaN}),/medidas/);
 assert.throws(()=>GrowArt.resize(p,{w:501}),/medidas/);
 const smaller=restore({...next,...GrowArt.resize(next,{w:5,h:5})});
 assert.equal(smaller.w,5);
});
