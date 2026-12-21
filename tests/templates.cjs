'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'), vm=require('node:vm');

// A galeria cria o PNG no aparelho. Simule só o suporte gráfico e a janela.
function gallery(accept=true) {
  const buttons=[], projects=[], tabs=[],filters=[];
  const list={append:b=>buttons.push(b),replaceChildren:()=>{buttons.length=0}};
  const panel={querySelector:selector=>selector==='.tpl-grid'?list:{children:filters,append:b=>filters.push(b)}};
  const dialog={
    setAttribute(){}, hasAttribute(){return false}, removeAttribute(){},
    querySelector(selector){return selector==='.tpl-body'?panel:{}},
    classList:{remove(){}},
    showModal(){this.open=true}, close(){this.open=false}
  };
  const drawing=new Proxy({measureText:()=>({width:40})},{get:(obj,key)=>obj[key]??(()=>{})});
  const document={
    body:{append(){}},
    createElement(type){
      if(type==='dialog')return dialog;
      if(type==='button')return {querySelector:()=>({}),setAttribute(){},firstChild:{append(){}}};
      if(type==='canvas')return {setAttribute(){},getContext:()=>drawing,toDataURL:()=> 'data:image/png;base64,QUJD'};
      throw Error(type);
    }
  };
  const env=vm.createContext({
    document,Path2D:class {},images:new Map(),fontsLoaded:Promise.resolve(),$:()=>null,
    Library:{start:async p=>{projects.push(p);return accept}},
    changeTab:name=>tabs.push(name)
  });
  for (const file of ['samples','layers','engine','batch','templates','partyedit'])
    vm.runInContext(fs.readFileSync('dist/'+file+'.js','utf8'),env);
  vm.runInContext('Templates.open()',env);
  return {buttons:buttons.filter(b=>b.className!=='tpl-kit'),all:buttons,filters,projects,tabs,dialog,
   layout:env.layout,readSaved:env.readSaved,Batch:vm.runInContext('Batch',env),Templates:vm.runInContext('Templates',env),
   PartyEdit:vm.runInContext('PartyEdit',env)};
}

test('Cada modelo cria um projeto independente, editável e com uma folha completa',async()=>{
  const {buttons,projects,tabs,layout}=gallery();
  assert.equal(buttons.length,20);
  for (const button of buttons) {
    await button.onclick();
    const project=projects.at(-1), grid=layout(project);
    assert.equal(grid.error,'');
    assert.equal(grid.pages,1);
    assert.equal(grid.total,grid.per);
    const [art]=project.arts;
    assert.equal(art.src,'data:image/png;base64,QUJD');
    assert.ok(art.layers.length>=2&&art.layers.every(l=>l.type==='text'&&l.text&&!l.hidden));
  }
  assert.equal(new Set(projects.map(p=>p.name)).size,buttons.length);
  assert.deepEqual(tabs,buttons.map(()=>'layers'));
  projects[0].arts[0].layers[0].text='Outro nome';
  await buttons[0].onclick();
  assert.notEqual(projects.at(-1).arts[0].layers[0].text,'Outro nome');
});

test('Planilha respeita as posições disponíveis no modelo ao importar e ao editar',async()=>{
  const {buttons,projects,layout,Batch}=gallery();
  for(const b of buttons)await b.onclick();
  const book=projects.find(p=>p.name==='Biblioteca');
  const school=projects.find(p=>p.name==='Material escolar');
  const csv=Batch.parseCSV('Nome;Turma;Sala\nLia;3º A;B12');
  const two=Batch.mapData(csv,[0,1],-1),three=Batch.mapData(csv,[0,1,2],-1);
  const grid=layout(book);
  assert.throws(()=>Batch.makeArt(three,book.arts[0],grid),/Faltam camadas/);
  const art=Batch.makeArt(two,book.arts[0],grid);
  assert.throws(()=>Batch.makeArt(three,art,grid,two),/Falta espaço/);
  const regular=Batch.makeArt(two,school.arts[0],layout(school));
  assert.equal(regular.layers.at(-1).text,'{Nome}');
  const blank=Batch.makeArt(three,null,grid);
  assert.equal(blank.layers.length,3);
  for(let i=1;i<3;i++)assert.ok(blank.layers[i].y-blank.layers[i-1].y>blank.layers[i-1].size);
});

test('Cancelar a troca na biblioteca mantém a galeria e o projeto atual',async()=>{
  const {buttons,tabs,dialog}=gallery(false);
  await buttons[0].onclick();
  assert.equal(dialog.open,true);
  assert.equal(tabs.length,0);
});

test('A entrada oferece três prévias da galeria sem alterar a edição',()=>{
  const {Templates,projects}=gallery();
  const featured=Templates.featured();
  assert.equal(featured.length,3);
  assert.ok(featured.every(c=>c.width>0&&c.height>0));
  assert.equal(projects.length,0);
});

test('As seis categorias oferecem projetos reais, cartões, tags e adesivos de contorno livre',async()=>{
  const {all,projects,filters}=gallery();
  assert.deepEqual(filters.map(b=>b.textContent),['Todos','Etiquetas','Adesivos','Escolar','Festas','Cartões','Organização']);
  for(const b of filters.slice(1)){
    b.onclick();
    const models=all.filter(btn=>btn.className!=='tpl-kit');
    assert.ok(models.length>=3,b.textContent);
    assert.equal(all.length-models.length,b.textContent==='Festas'?1:0);
    for(const model of models)await model.onclick();
  }
  assert.equal(new Set(projects.map(p=>p.name)).size,20);
  assert.equal(projects.filter(p=>p.arts[0].sticker===1.5).length,4);
  for(const name of ['Cartão de visita','Agradecimento','Tag de presente','Lápis e canetas','Temperos'])
    assert.ok(projects.some(p=>p.name===name));
});

test('Cada tema de festa gera três artes editáveis e coordenadas em uma folha A4 mista',()=>{
  const {Templates,layout,readSaved}=gallery();
  for(const theme of Templates.partyThemes.keys()){
    const parts=Templates.partyParts({theme,name:'Caio',age:1,qty:[1,6,6]});
    const kit=Templates.kitProject(parts,'Caio'),p=readSaved({matriz:3,project:JSON.parse(JSON.stringify(kit))});
    const g=layout(p);
    assert.equal(g.error,'');assert.equal(g.pages,1);assert.equal(g.total,13);
    assert.equal(g.mixed,true);assert.equal(p.size,'A4');
    assert.deepEqual(Array.from(p.arts,a=>a.format.w),[100,38,55]);
    assert.deepEqual(Array.from(p.arts,a=>a.format.h),[100,38,32]);
    for(const a of p.arts){
      assert.equal(a.format.bg,p.bg);
      assert.ok(a.layers.some(l=>l.text==='Caio'));assert.ok(a.layers.some(l=>l.text==='1 ano'));
    }
    const cells=g.cells(0);
    for(const [i,a] of cells.entries()){
      assert.ok(a.x+a.w<=g.width&&a.y+a.h<=g.height);
      for(const b of cells.slice(0,i))
        assert.ok(a.x>=b.x+b.w||a.y>=b.y+b.h||b.x>=a.x+a.w||b.y>=a.y+a.h);
    }
  }
});

test('Os IDs dos kits preservam os quatro temas originais e cada peça pode ser reaberta sozinha',()=>{
  const {Templates,layout,readSaved}=gallery();
  assert.deepEqual(Array.from(Templates.partyThemes),[
    'Arco-íris','Espaço','Jardim','Fundo do mar','Dinossauro','Borboletas','Futebol','Balão de ar quente'
  ]);
  assert.ok(Object.isFrozen(Templates.partyThemes));
  const backgrounds=new Set();
  for(const theme of Templates.partyThemes.keys()){
    const parts=Templates.partyParts({theme,name:'Ágata Teresa',age:120,qty:[1,1,1]});
    backgrounds.add(parts[0].bg);
    for(const [i,d] of parts.entries()){
      assert.equal(d.theme,theme);
      assert.equal(d.bg,parts[0].bg);
      const kit=Templates.kitProject([d],'Ágata Teresa');
      const p=readSaved({matriz:3,project:JSON.parse(JSON.stringify(kit))});
      assert.equal(layout(p).total,1);
      const [a]=p.arts;
      assert.equal(a.file,['Topo de bolo.png','Adesivo.png','Tag de lembrança.png'][i]);
      assert.equal(a.layers.at(-1).font,'Fredoka');
      assert.deepEqual(Array.from(a.layers,l=>l.text),[...(i===2?['COM CARINHO']:[]),'120 anos','Ágata Teresa']);
      assert.ok(a.layers.every(l=>l.type==='text'&&!l.hidden));
    }
  }
  assert.equal(backgrounds.size,Templates.partyThemes.length);
});

test('Os novos temas desenham a ilustração localmente em todos os formatos sem incorporar as letras ao PNG',()=>{
  const {Templates}=gallery();
  for(const theme of [4,5,6,7]){
    const parts=Templates.partyParts({theme,name:'Lia',age:7,qty:[1,2,3]});
    for(const d of parts){
      let depth=0;
      const colors=new Set();
      const drawing=new Proxy({
        save(){depth++},restore(){assert.ok(depth>0);depth--},
        fill(){colors.add(this.fillStyle)},
        fillText(){assert.fail('A personalização precisa ficar em camadas editáveis')},
        drawImage(){assert.fail('O desenho do kit deve funcionar sem arquivos externos')}
      },{get:(o,k)=>o[k]??(()=>{})});
      d.draw(drawing);
      assert.equal(depth,0);assert.ok(colors.size>=5,Templates.partyThemes[theme]+' · '+d.name);
    }
  }
});

test('O kit respeita as quantidades, inclusive zero, e não aceita uma folha vazia',()=>{
  const {Templates,layout}=gallery();
  const opts={theme:1,name:'Zoe',age:10,qty:[0,4,0]};
  const kit=Templates.kitProject(Templates.partyParts(opts),opts.name);
  assert.equal(kit.arts.length,1);assert.equal(kit.arts[0].qty,4);
  assert.equal(layout(kit).w,38);assert.equal(layout(kit).pages,1);
  for(const invalid of [{age:0},{age:1.4},{name:'   '},{theme:-1},{theme:1.1},{theme:Templates.partyThemes.length},{qty:[0,0,0]},{qty:[1,-1,2]},{qty:[1,2.2,1]}])
    assert.throws(()=>Templates.partyParts({...opts,...invalid}));
});

test('O recorte do kit é quadrado, centralizado e não sai da foto nem no limite dos controles',()=>{
  const {photoCrop}=gallery().Templates;
  for(const [width,height] of [[1800,1200],[1200,1800],[900,900],[329,101]]){
    const image={width,height},min=Math.min(width,height);
    const {sx,sy,side}=photoCrop(image,100,0,0);
    assert.deepEqual([sx,sy,side],[(width-min)/2,(height-min)/2,min]);
    for(const zoom of [100,170,300]){
      const low=photoCrop(image,zoom,100,100),high=photoCrop(image,zoom,-100,-100);
      assert.equal(low.side,min*100/zoom);
      assert.deepEqual([low.sx,low.sy],[0,0]);
      assert.ok(Math.abs(high.sx+high.side-width)<1e-8&&Math.abs(high.sy+high.side-height)<1e-8);
    }
  }
});

test('O kit guarda apenas o recorte em camadas independentes e aceita editar os textos ao reabrir',()=>{
  const {Templates,layout,readSaved,PartyEdit}=gallery();
  const src='data:image/png;base64,Rk9UTw==';
  for(const theme of Templates.partyThemes.keys()){
    let encodes=0;
    const photo={toDataURL(type){assert.equal(type,'image/png');encodes++;return src}};
    const opts={name:'Iara',theme,qty:[1,6,12],age:8,unit:'hide'};
    const parts=Templates.partyParts({...opts,photo});
    Templates.kitProject(parts,opts.name,false);
    assert.equal(encodes,0,'A prévia não deve codificar fotos durante o ajuste');
    const kit=Templates.kitProject(parts,opts.name);
    assert.equal(encodes,1);
    assert.notEqual(kit.arts[0].layers[0],kit.arts[1].layers[0]);
    const p=readSaved({matriz:3,project:JSON.parse(JSON.stringify(kit))});
    const plain=Templates.kitProject(Templates.partyParts(opts),opts.name);
    assert.deepEqual(layout(p).cells(0),layout(plain).cells(0));
    assert.equal(PartyEdit.items(p).length,3);
    const after=PartyEdit.change(p,{name:'Ana',age:1,months:true},new Set([0,1,2]),(l,str)=>str.length*.5).patch.arts;
    for(const [i,art] of p.arts.entries()){
      const [crop,...texts]=art.layers;
      assert.deepEqual([crop.type,crop.file,crop.src,crop.hidden],['image','Foto do kit.png',src,false]);
      assert.deepEqual(texts,Array.from(plain.arts[i].layers));
      assert.ok(texts.every(l=>l.type==='text'));
      if(i===2){
        assert.ok(crop.x+crop.size/2<-7,'Preserva a coluna do nome e da idade');
        assert.ok(crop.y-crop.size/2>-7.4&&crop.y+crop.size/2<7.4,'Preserva o furo e a estrela');
      }else{
        assert.ok(crop.y+crop.size/2<0,'A foto fica acima da faixa de texto');
        assert.ok(crop.size/2-crop.y<art.format.h*.43,'A foto fica dentro da moldura');
      }
      assert.equal(after[i].layers[0],crop);
      assert.equal(after[i].layers.at(-1).text,'Ana');
      assert.equal(after[i].layers.at(-2).text,'1 mês');
    }
    const single=Templates.kitProject([parts[2]],opts.name);
    assert.equal(single.arts.length,1);
    assert.equal(single.arts[0].layers[0].src,src);
  }
});

// O encaixe trabalha com os retângulos de corte, inclusive para os círculos.
const kitSizes=[[100,100,'circle',0],[38,38,'circle',0],[55,32,'rect',3.5]];
function checkPartySheet(g,qty,orientation){
  assert.equal(g.error,'');
  assert.deepEqual([g.width,g.height],orientation==='portrait'?[210,297]:[297,210]);
  assert.equal(g.total,qty.reduce((n,x)=>n+x,0));
  const counts=qty.filter(Boolean).map(()=>0),sizes=kitSizes.filter((_,i)=>qty[i]>0);
  for(let page=0;page<g.pages;page++){
    const cells=g.cells(page);
    assert.ok(cells.length,'A folha '+(page+1)+' não pode sair em branco');
    for(const [i,a] of cells.entries()){
      assert.deepEqual([a.w,a.h,a.shape,a.radius],sizes[a.id]);
      counts[a.id]++;
      assert.ok(a.x>=5&&a.y>=5&&a.x+a.w<=g.width-5&&a.y+a.h<=g.height-5,'Peça fora da margem de 5 mm');
      for(const b of cells.slice(0,i))
        assert.ok(a.x+a.w+2<=b.x||b.x+b.w+2<=a.x||a.y+a.h+2<=b.y||b.y+b.h+2<=a.y,'Faltam 2 mm entre peças');
    }
  }
  assert.deepEqual(counts,qty.filter(Boolean));
}
for(const orientation of ['portrait','landscape']){
  const paper=orientation==='portrait'?'retrato':'paisagem';
  test('Kit de festa em A4 '+paper+' usa a lateral do topo e imprime 1 topo, 6 adesivos e 12 tags em uma folha',t=>{
    const {Templates,layout,readSaved}=gallery();
    for(const theme of Templates.partyThemes.keys()){
      const qty=[1,6,12],parts=Templates.partyParts({theme,name:'Helena',age:5,qty});
      const kit={...Templates.kitProject(parts,'Helena'),orientation};
      assert.equal(kit.packing,'auto');
      assert.deepEqual([kit.size,kit.mx,kit.my,kit.gx,kit.gy],['A4',5,5,2,2]);
      const before=JSON.stringify(kit),first=layout(kit);
      assert.equal(JSON.stringify(kit),before);
      const p=readSaved({matriz:3,project:JSON.parse(before)}),g=layout(p);
      assert.equal(p.packing,'auto');
      assert.deepEqual(Array.from(p.arts,a=>[a.format.w,a.format.h,a.format.shape,a.format.radius]),kitSizes);
      assert.ok(p.arts.every(a=>a.angle===0));
      assert.equal(g.pages,1);assert.equal(g.per,19);
      assert.deepEqual(g.cells(0),first.cells(0));
      checkPartySheet(g,qty,orientation);
      const cells=g.cells(0),top=cells.find(c=>c.id===0);
      // Conte apenas a interseção com a faixa de 100 mm à direita do topo.
      const left=top.x+top.w,width=g.width-5-left;
      assert.ok(width>=55+2,'Precisa haver espaço para as tags ao lado do topo');
      const used=cells.reduce((area,c)=>{
        const w=Math.max(0,c.x+c.w-Math.max(left,c.x));
        const h=Math.max(0,Math.min(c.y+c.h,top.y+top.h)-Math.max(c.y,top.y));
        return area+w*h;
      },0);
      const occupied=(100*used/(width*top.h)).toFixed(1);
      assert.ok(used>=width*top.h/2,'O kit usa apenas '+occupied+'% da lateral do topo');
      if(theme===0)t.diagnostic('A4 '+paper+' ocupa '+occupied+'% da área à direita do topo de bolo.');
    }
  });
}
test('O encaixe dos kits preserva cópias, inclusive quando se omite uma peça ou são necessárias várias folhas',()=>{
  const {Templates,layout,readSaved}=gallery();
  for(const orientation of ['portrait','landscape']){
    for(const [theme,qty] of [[1,1,1],[1,6,0],[1,0,12],[0,6,12],[2,19,17],[4,31,42]].entries()){
      const parts=Templates.partyParts({theme,name:'Caio',age:8,qty});
      const project={...Templates.kitProject(parts,'Caio',false),orientation};
      const p=readSaved({matriz:3,project:JSON.parse(JSON.stringify(project))});
      assert.equal(p.packing,'auto');
      const g=layout(p);
      checkPartySheet(g,qty,orientation);
      for(const packing of ['','rows','columns']){
        const other=layout({...p,packing});
        assert.equal(other.error,'');
        assert.ok(g.pages<=other.pages,'O automático usou mais folhas que '+(packing||'a ordem da lista'));
      }
    }
  }
});
