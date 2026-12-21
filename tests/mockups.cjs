'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');

function simulate(){
  const painted=[];
  function canvas(){
    const draws=[],gradient={addColorStop(pos){assert.ok(pos>=0&&pos<=1)}};
    const ctx=new Proxy({
      createLinearGradient:()=>gradient,createRadialGradient:()=>gradient,
      drawImage:(...args)=>draws.push(args)
    },{get:(obj,k)=>obj[k]??(()=>{})});
    return {getContext:()=>ctx,draws};
  }
  const env=vm.createContext({
    document:{createElement:canvas},Path2D:class {},getArt:a=>a.src
  });
  for(const file of ['samples','layers','engine','batch','mockups'])
    vm.runInContext(fs.readFileSync('dist/'+file+'.js','utf8'),env);
  env.paintLabel=(...args)=>painted.push(args);
  return {painted,...vm.runInContext('({Mockups,Batch,surface,blankProject,layout})',env)};
}

test('Projeções mantêm a arte inteira, inclusive nos extremos de tamanho e posição',()=>{
  const {Mockups}=simulate();
  for(const id of [0,1,2])for(const ratio of [.01,.35,1,3,100])
    for(const zoom of [35,100,140])for(const offset of [-100,0,100]){
      const p=Mockups.projection(id,ratio,zoom,offset,-offset);
      assert.ok(p.left>=0&&p.right<=900&&p.left<p.right);
      assert.ok(Math.abs(p.map(p.left).u)<1e-8);
      assert.ok(Math.abs(p.map(p.right).u-1)<1e-8);
      let last=-1;
      for(let i=0;i<=20;i++){
        const {u,y,height}=p.map(p.left+(p.right-p.left)*i/20);
        assert.ok(u>last&&height>0&&y>0&&y+height<680);
        last=u;
      }
    }
});

test('Vidro comprime a arte nas bordas e a face frontal da caixa tem perspectiva',()=>{
  const {Mockups}=simulate();
  for(const id of [0,1]){
    const {left:a,right:b,map}=Mockups.projection(id,2,140,0,0);
    assert.ok(map((a+b)/2).y>map(a).y);
    assert.ok(map(a+(b-a)/4).u>.25);
    assert.ok(Math.abs(map(a).height-map(b).height)<1e-8);
  }
  const {left,right,map}=Mockups.projection(2,2,140,0,0);
  assert.ok(map(left).height<map(right).height);
  assert.ok(map(left).y<map(right).y);
});

test('A simulação usa formato, imagem e camadas da seleção, sem guia nem alterações no original',()=>{
  const {Mockups,painted,blankProject,layout,Batch}=simulate();
  const p=blankProject(),a=p.arts[0];
  const format={shape:'rect',w:80,h:40,bg:'#dcedff',radius:1};
  p.arts.push({...a,format,src:'arte selecionada',layers:[{type:'text',text:'Meu mel'}]});
  p.mixed=true;p.active=1;
  const label=Mockups.labelFor(p,layout(p),0);
  assert.deepEqual([label.width,label.height],[1050,525]);
  assert.equal(painted[0][3],p.arts[1].src);
  assert.equal(painted[0][2].bg,format.bg);
  assert.equal(painted[0][2].layers[0].text,'Meu mel');
  assert.equal(painted[0][2].guide,false);
  assert.equal(p.guide,true);
  const q=blankProject();
  q.batch=Batch.mapData(Batch.parseCSV('Nome\nAna\nLara'),[0],-1);
  q.arts=[Batch.makeArt(q.batch,null,layout(q))];
  Mockups.labelFor(q,layout(q),1);
  assert.equal(painted[1][2].layers[0].text,'Lara');
  assert.equal(q.arts[0].layers[0].text,'{Nome}');
});

test('Prévia e PNG cobrem os três objetos sem frestas entre as faixas da etiqueta',()=>{
  const {Mockups,surface}=simulate();
  for(const quality of [1,2])for(const id of [0,1,2]){
    const bg=Mockups.scene(id,quality),w=900*quality,h=680*quality;
    assert.deepEqual([bg.width,bg.height],[w,h]);
    const label=surface(1050,712),out=surface(w,h),sheet=surface(w,h);
    Mockups.decorate(out,bg,label,{id,zoom:100,x:75,y:-20},sheet);
    assert.deepEqual(out.draws.map(call=>call[0]),[bg,sheet]);
    assert.ok(sheet.draws.length>50);
    let cursor=0,prev;
    for(const [src,sx,sy,sw,sh,dx,dy,dw,dh] of sheet.draws){
      assert.equal(src,label);assert.equal(sh,label.height);assert.equal(sy,0);
      assert.ok(Math.abs(cursor-sx)<1e-7&&sw>0);
      assert.ok(dy>0&&dh>0&&dy+dh<h);
      assert.equal(dw,1);
      if(prev!==undefined)assert.equal(dx,prev+1);
      prev=dx;cursor=sx+sw;
    }
    assert.ok(Math.abs(cursor-label.width)<1e-7);
  }
});
