'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test'),fs=require('node:fs'),vm=require('node:vm');
const env=vm.createContext({window:{},setTimeout,artName:a=>a.file});
for(const file of ['samples','engine','layers','batch','listfit','preflight'])
 vm.runInContext(fs.readFileSync('dist/'+file+'.js','utf8'),env,{filename:file+'.js'});
const {Batch,Layers,ListFit,Preflight,layout,blankProject}=vm.runInContext('({Batch,Layers,ListFit,Preflight,layout,blankProject})',env);
let measured=0;
// A altura e a largura da tinta variam até em nomes com o mesmo número de letras.
function context(){
 const stack=[];let m={a:1,b:0,c:0,d:1,e:0,f:0};
 return {save(){stack.push(m)},restore(){m=stack.pop()},getTransform(){return m},
  translate(x,y){m={...m,e:m.e+m.a*x+m.c*y,f:m.f+m.b*x+m.d*y}},
  scale(x,y){m={...m,a:m.a*x,b:m.b*x,c:m.c*y,d:m.d*y}},
  rotate(angle){
   const {a,b,c,d}=m,s=Math.sin(angle),k=Math.cos(angle);
   m={...m,a:a*k+c*s,b:b*k+d*s,c:c*k-a*s,d:d*k-b*s};
  },
  measureText(value){
   measured++;
   const h=parseFloat(this.font.split(' ')[1]);
   const w=h*Array.from(value).reduce((n,c)=>n+('1I'.includes(c)?.32:.69),0);
   return {width:w,actualBoundingBoxLeft:w*.49,actualBoundingBoxRight:w*.5,
    actualBoundingBoxAscent:h*.4,actualBoundingBoxDescent:h*(value.includes('B')?.54:.38)};
  }};
}
env.surface=()=>({getContext:context});
function setup(values,extra={},format={}){
 const p={...blankProject(),...format};
 p.batch={fields:['Nome','Turma'],rows:values.map((v,i)=>({values:['Lia',v],qty:i%2+1}))};
 const art=Batch.makeArt(p.batch,null,layout(p));
 p.arts=[art];art.layers=[{...art.layers.find(l=>l.text==='{Turma}'),x:14,...extra}];
 const sheet=layout(p),l=art.layers[0],margin=p.line+Math.min(1,sheet.w*.04);
 const solve=opts=>ListFit.solve(l,p.batch,sheet,margin,1,opts);
 const verify=patch=>{
  const next={...p,arts:[{...art,layers:[{...l,...patch}]}]};
  const issues=Preflight.inspect(next,sheet,new Map(),()=>null);
  assert.equal(issues.length,0,JSON.stringify(issues));
  assert.equal(next.arts[0].layers[0].text,'{Turma}');
 };
 return {l,p,solve,sheet,verify};
}
test('O ajuste comum preserva os dados e cabe mesmo com giro, sombra, contorno e arcos',async()=>{
 for(const style of [{},{shadow:'#001122',outline:'#ffffff',angle:45},{angle:-55},{arc:'top',radius:9},{arc:'bottom',radius:9}]){
  const f=setup(['1A','3B','2C','3B',''],style);
  const before=JSON.stringify(f.p);
  const {bad,patch}=await f.solve();
  assert.ok(patch);assert.equal(patch.size,f.l.size);
  assert.ok(!bad.includes(4));
  assert.equal(JSON.stringify(f.p),before);
  f.verify(patch);
  const other=await setup(['','2C','3B','1A'],style).solve();
  assert.deepEqual(other.patch,patch);
 }
});
test('As letras perto da borda recuperam espaço horizontal e o resultado não exige outro ajuste',async()=>{
 const f=setup(['1A','3B','2C']),plan=await f.solve();
 assert.deepEqual([...plan.bad],[0,1,2]);f.verify(plan.patch);
 Object.assign(f.l,plan.patch);
 const placed=Batch.forRow(f.p.arts[0],f.p.batch,1,f.sheet).layers[0];
 assert.ok(placed.maxWidth>=f.l.size*1.38);
 assert.equal((await f.solve()).patch,null);
});
test('Redução de tamanho só quando a posição não basta e a margem impossível impede a aplicação',async()=>{
 const small=setup(['A','B'],{size:15},{shape:'rect',radius:0,w:45,h:7});
 const {patch}=await small.solve();
 assert.ok(patch.size<15);small.verify(patch);
 assert.equal((await ListFit.solve(small.l,small.p.batch,small.sheet,4)).patch,null);
});
test('Ajuste ignora camadas fixas, ocultas ou travadas e campos todos vazios',async()=>{
 for(const state of [{locked:true},{hidden:true},{type:'image'},{text:'Turma'}])
  assert.equal(await setup(['A','B'],state).solve(),null);
 const empty=await setup(['','  ']).solve();
 assert.equal(empty.bad.length,0);assert.equal(empty.patch,null);
});
test('Mil registros iguais usam uma medida por valor a cada tentativa. Cancelar impede proposta parcial',async()=>{
 const rows=Array(1000).fill('2A'),same=setup(rows);
 measured=0;
 const result=await same.solve();
 assert.equal(result.bad.length,1000);assert.ok(measured<10);
 same.verify(result.patch);
 let n=0,active=true;env.Date={now:()=>++n*20};
 try{
  const many=setup(Array.from({length:1000},(_,i)=>i+'B'));
  const before=JSON.stringify(many.p);
  await assert.rejects(many.solve({active:()=>active,progress(){active=false}}),/cancelada/);
  assert.equal(JSON.stringify(many.p),before);
 }finally{delete env.Date}
});
