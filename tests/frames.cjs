'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
function create(){
  const data=[],calls=[];
  const ctx=new Proxy({},{
    get(target,k){
      return target[k]??((...args)=>{
        for(const v of args)if(typeof v==='number')assert.ok(Number.isFinite(v),k);
        calls.push(k);
      });
    }
  });
  const context=vm.createContext({images:new Map(),getArt:a=>a.src,document:{
    createElement(tag){
      assert.equal(tag,'canvas');
      const c={getContext:()=>ctx,toDataURL(type){
        assert.equal(type,'image/png');data.push([c.width,c.height]);return 'data:image/png;base64,QUJD';
      }};
      return c;
    }
  }});
  for(const name of ['samples','layers','engine','batch','frames'])
    vm.runInContext(fs.readFileSync('dist/'+name+'.js','utf8'),context);
  return {data,calls,context,...vm.runInContext('({Frames,layout,blankProject,readSaved})',context)};
}
test('As oito molduras desenham em fundo transparente sem dimensões inválidas',()=>{
  const {Frames,layout,blankProject,calls,data}=create();
  assert.equal(Frames.catalog.length,8);
  assert.equal(new Set(Frames.catalog.map(d=>d.style)).size,4);
  for(const [shape,w,h,radius] of [['rect',5,90,0],['circle',44,44,0],['oval',62,12,0],['rect',500,500,100]]){
    const grid=layout({...blankProject(),shape,w,h,radius});
    for(const i of Frames.catalog.keys()){
      calls.length=0;
      const layer=Frames.layer(grid,i,i%2?5:21,'#111122');
      assert.equal(layer.size,Math.max(w,h));
      assert.equal(layer.x,0);assert.equal(layer.y,0);
      assert.equal(calls[0],'clearRect');assert.ok(calls.includes('fill'));assert.ok(!calls.includes('fillRect'));
      const [a,b]=data.at(-1);
      assert.ok(a<=3000&&b<=3000);
      assert.ok(Math.abs(w/h-a/b)<.02);
    }
  }
});
test('Uma moldura decorativa é uma imagem normal que reabre com o projeto',()=>{
  const {Frames,layout,blankProject,readSaved}=create(),p=blankProject();
  const layer=Frames.layer(layout(p),0,10);
  p.arts[0].layers.push(layer);
  const saved=readSaved({matriz:3,project:JSON.parse(JSON.stringify(p))});
  assert.deepEqual(saved.arts[0].layers[0],layer);
});
test('A prévia inclui a moldura no contorno do adesivo e preserva o projeto e o cache',()=>{
  const {Frames,layout,blankProject,context}=create(),p=blankProject(),a=p.arts[0];
  a.sticker=1.5;
  p.mixed=true;a.format={shape:'rect',w:60,h:40,bg:'#fbfedc',radius:0};
  const grid=layout(p);
  let paints=0;
  context.paintLabel=(_canvas,_grid,art)=>{
    paints++;
    assert.equal(art.sticker,1.5);
    assert.equal(art.bg,a.format.bg);
    const frame=art.layers.at(-1);
    assert.equal(frame.size,60);
    assert.ok(context.images.has(frame.src));
  };
  Frames.preview({},p,a,grid,1,10);
  assert.equal(paints,1);
  assert.equal(context.images.size,0);
  assert.equal(a.layers.length,0);
  context.paintLabel=()=>{throw Error('falha na prévia')};
  assert.throws(()=>Frames.preview({},p,a,grid,0,8),/falha na prévia/);
  assert.equal(context.images.size,0);
});
