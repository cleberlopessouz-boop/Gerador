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
  for (const file of ['samples','layers','engine','batch','templates'])
    vm.runInContext(fs.readFileSync('dist/'+file+'.js','utf8'),env);
  vm.runInContext('Templates.open()',env);
  return {buttons:buttons.filter(b=>b.className!=='tpl-kit'),all:buttons,filters,projects,tabs,dialog,
   layout:env.layout,readSaved:env.readSaved,Batch:vm.runInContext('Batch',env),Templates:vm.runInContext('Templates',env)};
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
  for(let theme=0;theme<4;theme++){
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

test('O kit respeita as quantidades, inclusive zero, e não aceita uma folha vazia',()=>{
  const {Templates,layout}=gallery();
  const opts={theme:1,name:'Zoe',age:10,qty:[0,4,0]};
  const kit=Templates.kitProject(Templates.partyParts(opts),opts.name);
  assert.equal(kit.arts.length,1);assert.equal(kit.arts[0].qty,4);
  assert.equal(layout(kit).w,38);assert.equal(layout(kit).pages,1);
  for(const invalid of [{age:0},{age:1.4},{name:'   '},{theme:4},{qty:[0,0,0]},{qty:[1,-1,2]},{qty:[1,2.2,1]}])
    assert.throws(()=>Templates.partyParts({...opts,...invalid}));
});
