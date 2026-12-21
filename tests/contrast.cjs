'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
function scope(extra={}){
 const state=vm.createContext({fmt:n=>String(n).replace('.',','),images:new Map(),...extra});
 for(const f of ['samples','layers','engine','batch','contrast'])
  vm.runInContext(fs.readFileSync('dist/'+f+'.js','utf8'),state,{filename:f+'.js'});
 return Object.assign(state,vm.runInContext('({Contrast,Layers,Batch})',state));
}
const {Contrast,Layers,layout,readSaved,blankProject,tileGrid,example}=scope();
const tone=(n,a=255)=>[n,n,n,a];
const text=(patch={})=>({type:'text',x:1,y:-2,size:3,angle:19,arc:'straight',text:'A',hidden:false,
 radius:9,bold:true,color:'#845687',...patch});
test('A estimativa usa luminância sRGB e compara sem arredondar o limite de 4,5',()=>{
 const {current,black,white,best}=Contrast.analyze(tone(255),tone(0));
 assert.equal(current.min,21);assert.equal(white.min,1);assert.equal(black.pass,1);assert.equal(best,'black');
 assert.equal(Contrast.analyze(tone(0),tone(0)).best,'white');
 assert.equal(Contrast.analyze(tone(255),tone(118)).current.pass,1);
 const gray=Contrast.analyze(tone(255),tone(119)).current;
 assert.equal(gray.pass,0);assert.ok(Math.abs(gray.min-4.478089)<.00001);
 assert.equal(Contrast.describe({min:4.49999}),'4,49:1');
 assert.equal(Contrast.describe(current),'21:1');
 const red=Contrast.analyze(tone(0),[255,0,0,255]);
 assert.ok(Math.abs(red.current.min-5.252)<1e-10);
});
test('Em fotos e degradês, a sugestão prioriza cobrir mais letras e exclui áreas ocultas ou transparentes',()=>{
 const bg=[255,240,8,10,12,1,1].flatMap(n=>tone(n));
 const ink=[12,240,120,211,215,211,211].flatMap((n,i)=>tone(n,i===6?50:255));
 const front=[0,0,0,0,255,255,0].flatMap(a=>tone(80,a));
 const score=Contrast.analyze(bg,ink,front);
 assert.equal(score.current.total,4);assert.equal(score.covered,2);
 assert.equal(score.current.min,1);assert.equal(score.black.pass,2);assert.equal(score.white.pass,2);
 assert.ok(score.black.min>score.white.min);
 assert.equal(score.best,'black');
 const noFront=Contrast.analyze(bg,ink);
 assert.equal(noFront.white.pass,4);assert.equal(noFront.current.total,6);assert.equal(noFront.best,'white');
 assert.equal(Contrast.analyze(tone(255),tone(0),tone(255)).best,null);
 assert.equal(Contrast.analyze(tone(255,0),tone(0)).best,null);
});
test('A cor sólida preserva a trava, posição e efeitos. Não altera o projeto de origem',()=>{
 const t=text({locked:true,gradient:'#ab2215',shadow:'#050123',outline:'#69ee77',arc:'top',hidden:true});
 const list=[{type:'base',hidden:true},t,text()],before=JSON.stringify(list);
 const proposed=Contrast.recolor(list,1,'black');
 assert.equal(JSON.stringify(list),before);
 assert.equal(proposed[2],list[2]);assert.equal(proposed[0],list[0]);
 const {gradient,...rest}=t;
 assert.deepEqual({...proposed[1]},{...rest,color:'#000000'});
 assert.equal(Layers.validate(proposed)[1].locked,true);
 assert.throws(()=>Contrast.recolor(list,0,'black'));assert.throws(()=>Contrast.recolor(list,1,'other'));
});
test('Folha mista usa a arte ativa, o fundo local e as medidas corretas',()=>{
 const p={...example(),mixed:true,active:1};
 p.arts[0].format={shape:'rect',w:50,h:28,bg:'#ff9955',radius:0};
 p.arts[1].format={shape:'oval',w:68,h:30,bg:'#123456',radius:1};
 const art=p.arts[1],selected=text({hidden:true});art.layers=[{type:'base',hidden:true},selected];
 const g=tileGrid(p,layout(p),1);
 const {index,settings}=Contrast.scene(p,art,selected,g,0);
 assert.equal(settings.bg,'#123456');assert.equal(g.w,68);assert.equal(g.h,30);
 assert.equal(index,1);assert.equal(settings.layers[1].hidden,false);assert.equal(selected.hidden,true);
 assert.throws(()=>Contrast.scene(p,art,text(),g,0));
});
test('A prévia usa o valor da planilha, mas aplicar salva o campo dinâmico intacto em todos os registros',()=>{
 const p=blankProject(),a=p.arts[0],layer=text({text:'{Nome}',locked:true});
 a.qty=2;a.layers=[layer];
 p.batch={fields:['Nome'],rows:[{values:['A'],qty:1},{values:['B'],qty:1}]};
 const grid=layout(p);
 const {settings,index}=Contrast.scene(p,a,layer,grid,1);
 assert.equal(settings.layers[0].text,'B');assert.ok(settings.layers[0].maxWidth>0);
 a.layers=Contrast.recolor(a.layers,index,'white');
 const cfg=readSaved({matriz:3,project:JSON.parse(JSON.stringify(p))});
 const saved=cfg.arts[0].layers[0];
 assert.equal(saved.text,'{Nome}');assert.equal(saved.locked,true);assert.equal(saved.color,'#ffffff');
 assert.ok(!('maxWidth' in saved));
});
test('O fundo é desenhado antes da tinta sem sombra. A área de trabalho cabe em 512 px',()=>{
 const colors=[tone(245),tone(23),tone(0,0)],paints=[];
 const ctx=new Proxy({getImageData(){return {data:colors.shift()}}},{get:(obj,k)=>obj[k]??(()=>{})});
 const env=scope(),grid={w:200,h:50,radius:0,shape:'rect'},c={getContext:()=>ctx};
 let area;
 env.surface=(w,h)=>{area=[w,h];return Object.assign(c,{width:w,height:h})};
 env.paintLabel=(canvas,grid,settings)=>paints.push(settings);
 env.Layers.paint=(ctx,grid,layers)=>paints.push({layers});
 const first=text(),selected=text({gradient:'#ab2233',shadow:'#030404',outline:'#aaaaaa'}),last=text();
 const settings={bg:'#000000',sticker:2,guide:true,layers:[first,selected,last]};
 const result=env.Contrast.inspect(grid,settings,{},1);
 assert.equal(result.current.pass,1);assert.deepEqual(area,[512,128]);
 assert.equal(paints[0].layers.length,1);assert.equal(paints[0].layers[0],first);
 assert.equal(paints[0].bg,'#ffffff');assert.equal(paints[0].sticker,0);
 assert.equal(paints[1].layers[0].shadow,'');assert.equal(paints[1].layers[0].outline,'');
 assert.equal(paints[1].layers[0].gradient,selected.gradient);assert.equal(paints[2].layers[0],last);
 assert.equal(c.width*c.height,1);
});
