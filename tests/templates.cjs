'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'), vm=require('node:vm');

// A galeria cria o PNG no aparelho. Simule só o suporte gráfico e a janela.
function gallery(accept=true) {
  const buttons=[], projects=[], tabs=[];
  const dialog={
    setAttribute(){}, hasAttribute(){return false}, removeAttribute(){},
    querySelector(selector){return selector==='.tpl-grid'?{append:b=>buttons.push(b),children:buttons}:{}},
    showModal(){this.open=true}, close(){this.open=false}
  };
  const drawing=new Proxy({measureText:()=>({width:40})},{get:(obj,key)=>obj[key]??(()=>{})});
  const document={
    body:{append(){}},
    createElement(type){
      if(type==='dialog')return dialog;
      if(type==='button')return {querySelector:()=>({}),firstChild:{append(){}}};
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
  return {buttons,projects,tabs,dialog,layout:env.layout,Batch:vm.runInContext('Batch',env)};
}

test('Cada modelo cria um projeto independente, editável e com uma folha completa',async()=>{
  const {buttons,projects,tabs,layout}=gallery();
  assert.equal(buttons.length,8);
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
