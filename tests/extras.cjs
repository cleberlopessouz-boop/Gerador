'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const env=vm.createContext({window:{},Blob});
for(const f of ['samples','qr','codes','layers','engine','batch','extras','photo','stickers','pdf','preflight','series','png'])
 vm.runInContext(fs.readFileSync('dist/'+f+'.js','utf8'),env,{filename:f});
const {Extras,Photo,Stickers,layout,example,readSaved,tileGrid}=vm.runInContext('({Extras,Photo,Stickers,layout,example,readSaved,tileGrid})',env);
const copy=o=>JSON.parse(JSON.stringify(o));
const load=p=>readSaved({matriz:3,project:copy(p)});
function mixed(){
 const p=example();p.mixed=true;
 p.arts[0].format={shape:'circle',w:48,h:44,radius:0,bg:'#334455'};
 p.arts[1].format={shape:'rect',w:85,h:35,radius:3};
 return p;
}
test('Grades mistas preservam contagem, formatos e limites sem sobrepor as artes',()=>{
 for(const order of ['group','mix'])for(const orientation of ['portrait','landscape']){
  const p=load({...mixed(),order,orientation,mirror:true,safe:1,bleed:2});
  assert.equal(p.mirror,true);assert.equal(p.bleed,2);assert.equal(p.safe,1);
  const g=layout(p);assert.equal(g.error,'');assert.ok(g.pages>=2);
  assert.equal(g.h,48);assert.equal(tileGrid(p,g,1).h,35);
  const qty=[0,0];
  for(let i=0;i<g.pages;i++){
   const cells=g.cells(i);
   for(const [j,c] of cells.entries()){
    qty[c.id]++;
    assert.ok(c.x>=p.mx-1e-6&&c.y>=p.my-1e-6);
    assert.ok(c.x+c.w<=g.width-p.mx+1e-6&&c.y+c.h<=g.height-p.my+1e-6);
    for(const d of cells.slice(0,j))assert.ok(c.x>=d.x+d.w+p.gx-1e-6||c.y>=d.y+d.h+p.gy-1e-6);
   }
  }
  assert.deepEqual(qty,[25,25]);
  assert.deepEqual(copy(layout({...p,active:1}).cells(0)),copy(g.cells(0)));
 }
});
test('Grade mista e ajustes não aceitam dados inconsistentes ou impossíveis de imprimir',()=>{
 const bad=mixed();
 for(const patch of [{skip:1},{order:'repeat'},{mirror:7},{bleed:-1},{safe:20}])assert.throws(()=>load({...bad,...patch}));
 bad.arts[0].format.w=300;assert.match(layout(bad).error,/não cabe/);
 bad.arts[0].format.w=0;assert.throws(()=>load(bad));
 const p=mixed();p.arts[1].qty=10000;assert.match(layout(p).error,/250/);
 p.arts[1].sticker=9;assert.throws(()=>load(p));
});
test('Sangria é limitada por margens, vãos e recorte especial',()=>{
 const p={...example(),bleed:3};
 assert.equal(Extras.bleed(p,layout(p)),.4);
 p.gy=0;assert.equal(Extras.bleed(p,layout(p)),0);
 p.arts[0].sticker=2;p.gy=5;
 assert.equal(Extras.bleed(p,layout(p)),0);
});
test('PDF amplia só a tinta, espelha no eixo da folha e admite contornos vetoriais sem fotos',async()=>{
 const g=layout({...mixed(),order:'mix'}),pages=[g.cells(0).slice(0,2)];
 const base={width:210,height:297,pages,mirror:true,line:.1};
 const test=await env.window.makePDF({...base,outlinesOnly:true});
 const text=await test.text();
 assert.ok(!text.includes('/Subtype /Image'));
 assert.match(text,/-1 0 0 1 595.27559 0 cm/);assert.match(text,/ c h S/);
 const canvas={width:60,height:60,toBlob:f=>f(new Blob(['img'],{type:'image/jpeg'}))};
 const out=await env.window.makePDF({...base,pad:.4,artworks:new Map([[0,canvas],[1,canvas]]),contours:new Map([[1,[[[1,1],[4,2],[3,3]]]]])});
 const data=await out.text();
 assert.match(data,/138\.33071 0 0 138\.33071/);assert.match(data,/ l\nh S/);
});
test('Cálculo separa papel, tinta, folhas de teste e despesas únicas',()=>{
 const r=Extras.estimate([30,100,.8,1,5],9,100);
 assert.equal(r.paper,.3);assert.equal(r.sheet,1.1);assert.equal(r.order,16);assert.equal(r.unit,.16);
 for(const wrong of [[1,0,2,0,0],[3,10,0,-2,0],[5,20,.4,.1,0],[0,1,NaN,0,0]])assert.throws(()=>Extras.estimate(wrong,3,1));
});
test('O papel mais barato por folha pode exigir um desembolso maior pelo pacote',()=>{
 const [a,b]=Extras.costOptions([30,100,.8,1,5,4,10],1,30);
 assert.equal(a.used,2);assert.equal(a.used,b.used);assert.equal(a.inkUsed,1.6);assert.equal(a.inkUsed,b.inkUsed);
 assert.equal(a.left,98);assert.equal(b.left,8);
 assert.equal(a.paperUsed,.6);assert.equal(b.paperUsed,.8);
 assert.equal(a.order,7.2);assert.equal(b.order,7.4);
 assert.equal(a.buy,36.6);assert.equal(b.buy,10.6);
 assert.equal(a.unit,7.2/30);assert.ok(a.order<b.order&&a.buy>b.buy);
});
test('Os totais usam o preço integral do pacote antes de arredondar',()=>{
 const [a,b]=Extras.costOptions([.29,3,.005,0,0,1,6],3,1);
 assert.equal(a.order,.305);assert.equal(a.order,a.buy);
 assert.equal(b.order,.515);assert.equal(b.buy,1.015);
});
test('Provas podem exigir outro pacote e a quantidade de etiquetas independe da sobra',()=>{
 const values=[5,10,.25,1,2,7,11];
 const [a,b]=Extras.costOptions(values,10,200);
 assert.equal(a.packs,2);assert.equal(a.left,9);assert.equal(a.paperBuy,10);
 assert.equal(a.order,10.25);assert.equal(a.buy,14.75);assert.equal(a.unit,10.25/200);
 assert.equal(b.packs,1);assert.equal(b.left,0);assert.equal(b.order,b.buy);assert.equal(b.order,11.75);
 const g=layout(load(mixed()));
 for(const item of Extras.costOptions(values,g.pages,g.total)){
  assert.equal(item.used,g.pages+1);assert.equal(item.unit,item.order/g.total);
 }
 for(const suffix of [[1],[1,0],[1,-3],[4,3.2],[Infinity,3],[null,3],[1,1,1]]){
  assert.throws(()=>Extras.costOptions([...values.slice(0,5),...suffix],1,1));
 }
});
test('Valores antigos abrem sem comparação. B acompanha a escolha salva e só participa se marcado',()=>{
 const nodes={},$=id=>nodes[id]??={value:'',close(){},querySelector(){return {}},setAttribute(k,v){this[k]=v}};
 let saved='[30,100,0.8,1,5]';
 const ctx=vm.createContext({$,all:()=>[],document:{documentElement:{classList:{toggle(){}}}},
  parse:v=>Number(v.replace(',','.')),L:{pages:1,total:30},modal(){},notify(){},txt:(id,v)=>{$(id).textContent=v},
  localStorage:{getItem:k=>k==='matriz.costs'?saved:null,setItem(k,v){assert.equal(k,'matriz.costs');saved=v}}});
 vm.runInContext(fs.readFileSync('dist/extras.js','utf8')+'\nExtras.init()',ctx);
 $('costOpen').onclick();
 assert.equal($('costCompare').checked,false);assert.equal($('costPackageB').hidden,true);
 assert.equal($('costInk').value,'0,8');assert.doesNotMatch($('costSummary').innerHTML,/Pacote B/);
 $('costCompare').checked=true;$('costCompare').onchange();
 assert.equal($('costPackageB').hidden,false);
 $('costPriceB').value='4,00';$('costCountB').value='10';$('costCountB').oninput();
 assert.match($('costSummary').innerHTML,/Pacote B/);assert.match($('costSummary').innerHTML,/10,60/);
 $('rememberCost').onclick();assert.deepEqual(JSON.parse(saved),[30,100,.8,1,5,4,10]);
 $('costMenu').onclick();assert.equal($('costCompare').checked,true);assert.equal($('costCountB').value,'10');
 $('costCountB').value='0';$('costCountB').oninput();assert.equal($('rememberCost').disabled,true);
 assert.match($('costSummary').textContent,/Folhas no pacote B/);assert.equal($('costCountB')['aria-invalid'],'true');
 $('costCompare').checked=false;$('costCompare').onchange();assert.equal($('rememberCost').disabled,false);
 $('rememberCost').onclick();assert.deepEqual(JSON.parse(saved),[30,100,.8,1,5]);
});
test('Modelo local distingue cores de frente e fundo e obedece às amostras manuais',()=>{
 const data=new Uint8ClampedArray(100*100*4);
 for(let i=0;i<10000;i++)data.set(Math.hypot(i%100-50,Math.floor(i/100)-50)<23?[180,50,80,255]:[245,245,242,255],4*i);
 const mask=Photo.segment(data,100,100);
 assert.equal(mask[5050],255);assert.equal(mask[9900],0);
 const marks=new Uint8Array(10000);marks[0]=2;marks[5050]=1;
 const reverse=Photo.segment(data,100,100,marks);
 assert.equal(reverse[9999],255);assert.equal(reverse[5051],0);
});
test('Os ajustes são persistentes, limitados e preservam o canal alfa',()=>{
 const p=example();p.arts[0].fx=Photo.validate({saturation:-100,sharpness:25,shadow:20});
 const fx=load(p).arts[0].fx;
 const img=new Uint8ClampedArray([255,0,0,75]);Photo.adjust(img,1,1,fx);
 assert.equal(img[0],img[2]);assert.equal(img[3],75);assert.equal(fx.shadow,20);
 p.arts[0].fx.brightness=101;assert.throws(()=>load(p));
});
test('O contorno da figurinha acompanha a transparência, expande a silhueta e evita recortes internos',()=>{
 const alpha=new Uint8ClampedArray(60*60*4);
 for(let y=15;y<45;y++)for(let x=15;x<45;x++)if(x<20||x>40||y<20||y>40)alpha[(y*60+x)*4+3]=255;
 const paths=Stickers.trace(alpha,60,60,30,30,2);
 assert.equal(paths.length,1);
 assert.equal(Math.min(...paths[0].map(p=>p[0])),5.5);
 assert.equal(Math.max(...paths[0].map(p=>p[1])),24.5);
});
