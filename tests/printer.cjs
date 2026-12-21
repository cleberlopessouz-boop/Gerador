'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');

// Não precisa de fotos nem de canvas. A prova é inteiramente vetorial.
const ctx = vm.createContext({ window: {}, Blob });
for (const f of ['dist/samples.js', 'dist/layers.js', 'dist/engine.js', 'dist/pdf.js', 'dist/extras.js', 'dist/printer.js']) {
  vm.runInContext(fs.readFileSync(f, 'utf8'), ctx, { filename: f });
}
const { makePDF } = ctx.window;

test('A prova A4 tem só os 50 contornos corrigidos e uma régua de 100 mm', async () => {
  const grid = ctx.layout({ ...ctx.example(), shiftX: -1.2, shiftY: 0.7, guide: false });
  const proof = await makePDF({ ...grid, pages: [grid.cells(0)], proof: true });
  const data = await proof.text();
  assert.equal(proof.type, 'application/pdf');
  assert.doesNotMatch(data, /\/Image|\/XObject|\/DCTDecode|NaN|undefined/);
  assert.equal((data.match(/\/Type \/Page\b/g) || []).length, 1);
  assert.equal((data.match(/ h S\n/g) || []).length, 50);
  assert.match(data, /\/PrintScaling \/None/);
  assert.match(data, /100 mm.*100%/);
  assert.match(data, /0 -2\.83465 m 283\.46457 -2\.83465 l S/);
  const mm = v => +(v * 72 / 25.4).toFixed(5);
  // O início do primeiro arco fica no ponto inferior do círculo, recuado de meia linha.
  assert.ok(data.includes(mm(9.34 - 1.2 + 14.14) + ' ' + mm(297 - 3.5 - 0.7 - 28.28 + 0.06) + ' m '));
});

test('A régua cabe em papéis pequenos mesmo sem espaço livre entre retângulos', async () => {
  for (const [width, height, measure] of [[20, 20, 10], [45, 32, 20], [55, 80, 50], [140, 90, 100]]) {
    const cell = {x:0, y:0, w:width, h:height};
    const proof = await makePDF({ width, height, pages:[[cell]], shape:'rect', proof:true });
    const data = await proof.text();
    assert.ok(data.includes('(' + measure + ' mm'));
    assert.match(data, / re S/);
    assert.doesNotMatch(data, /\/Image|NaN|undefined/);
  }
  await assert.rejects(makePDF({width:210, height:297, pages:[[]], proof:true}));
});

const {correction,distance,proofCells} = vm.runInContext('Printer',ctx);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' ≠ '+b);
test('O assistente pede a distância sem sinal e em décimos, com vírgula ou ponto',()=>{
  for(const v of ['','0','0,0'])assert.equal(distance(v),0);
  for(const v of ['1.5',' 1,5 ','1,50'])assert.equal(distance(v),1.5);
  assert.equal(distance(',8'),.8);
  for(const v of ['-0,5','+1','1e2','2,2.3','1,21','41','-1','2 mm'])assert.throws(()=>distance(v));
});

test('O desvio é residual. A correção soma a compensação inversa aos valores do projeto',()=>{
  const p={...ctx.example(),shiftX:1.3,shiftY:-.7},orig=JSON.stringify(p),g=ctx.layout(p);
  const plan=correction(p,g,2,1);
  assert.equal(plan.error,'');assert.deepEqual({...plan.patch},{shiftX:-.7,shiftY:-1.7});
  const updated=ctx.layout({...p,...plan.patch});
  assert.equal(updated.error,'');
  for(const [i,k] of ['x','right','y','bottom'].entries()){
    near(plan.before[i],g[k]);near(plan.after[i],updated[k]);
  }
  assert.equal(JSON.stringify(p),orig);
  const exact=ctx.readSaved({matriz:3,project:{...p,shiftX:.24,shiftY:-.39}});
  assert.deepEqual({...correction(exact,ctx.layout(exact),0,-1.2).patch},{shiftX:.24,shiftY:.81});
});

test('Não libera correção sem movimento, fora da grade, além de 20 mm, sem marcas ou com sangria menor',()=>{
  const p=ctx.example(),g=ctx.layout(p);
  assert.match(correction(p,g,0,0).error,/pelo menos/);
  assert.match(correction(p,g,0,-3.6).error,/fora do papel|sairia do papel/);
  assert.equal(correction(p,g,0,3.5).error,'');
  const q={...p,grid:'manual',cols:1,rows:1,shiftX:19.8};
  assert.match(correction(q,ctx.layout(q),-.3,0).error,/20 mm/);
  assert.equal(correction(q,ctx.layout(q),-.2,0).error,'');
  assert.throws(()=>correction(q,ctx.layout(q),NaN,0));
  assert.throws(()=>correction(q,ctx.layout(q),Infinity,0));
  assert.throws(()=>correction(q,ctx.layout(q),.05,0));
  const marks={...p,shape:'rect',h:p.w,edgeMarks:true};
  assert.match(correction(marks,ctx.layout(marks),0,1.5).error,/marcas de corte/);
  const bleed={...p,bleed:.4};
  assert.match(correction(bleed,ctx.layout(bleed),0,3.4).error,/sangria/);
});

test('A prova desloca todos os contornos pelo inverso físico, com folha mista, espelho, intervalos e paisagem',async()=>{
  for(const orientation of ['portrait','landscape'])for(const mirror of [false,true])for(const packing of [null,'','columns','rows']){
    const p={...ctx.example(),orientation,mirror,mixed:packing!==null,packing:packing||'',
      mx:6,my:6,gx:2,gy:2,shiftX:.7,shiftY:.3};
    if(p.mixed){
      p.arts[0].format={shape:'rect',w:55,h:29,radius:1};
      p.arts[1].format={shape:'oval',w:28,h:72,radius:0};
    }else p.skip=4;
    const g=ctx.layout(p),before=JSON.stringify(g.cells(0));
    const plan=correction(p,g,1.4,-.9);
    assert.equal(plan.error,'');
    near(plan.patch.shiftX,mirror?2.1:-.7);
    const updated=ctx.layout({...p,...plan.patch});
    assert.equal(updated.pages,g.pages);
    near(plan.after[0],mirror?updated.right:updated.x);
    near(plan.after[1],mirror?updated.x:updated.right);
    near(plan.after[2],updated.y);near(plan.after[3],updated.bottom);
    for(let page=0;page<g.pages;page++){
      const orig=proofCells(p,g,page),corrected=proofCells({...p,...plan.patch},updated,page);
      assert.equal(orig.length,p.mixed?g.cells(page).length:g.per);
      assert.equal(orig.length,corrected.length);
      orig.forEach((cell,i)=>{
        const c=corrected[i];
        near(c.x,cell.x-1.4);near(c.y,cell.y+.9);
        for(const k of ['h','w','id','shape','radius'])assert.equal(c[k],cell[k]);
        assert.ok(c.x>=0&&c.y>=0&&c.x+c.w<=updated.width&&c.y+c.h<=updated.height);
      });
      if(page===0){
        const blob=await makePDF({...updated,proof:true,pages:[corrected]});
        const pdf=await blob.text();
        assert.match(pdf,/100 mm/);assert.doesNotMatch(pdf,/NaN|undefined|\/Image/);
      }
    }
    assert.equal(JSON.stringify(g.cells(0)),before);
  }
});

test('A prévia não altera os perfis. Aplicar os dois eixos é uma só entrada no histórico',()=>{
  const fields={},nodes=id=>fields[id]??={value:'',dataset:{},classList:{add(){},toggle(){}},setAttribute(){},
    add(){},replaceChildren(){},addEventListener(){},close(){this.open=false}};
  const initial={...ctx.example(),shiftX:-1.5,shiftY:.1};
  const profile=JSON.stringify([{name:'Oficina',shiftX:2,shiftY:-1}]);
  const state=vm.createContext({$:nodes,document:{},Option:function(){},fmt:String,notify(){},modal(){nodes('dialog').open=true},
    txt:(id,value)=>{nodes(id).textContent=value},localStorage:{getItem:()=>profile,setItem:()=>assert.fail('perfil alterado')},
    L:ctx.layout(initial),s:initial,mode:'sheet',page:0,busy:false,importing:false,gesture:null,sliderGesture:null,
    back:[],forward:[],historyKey:'',lastChange:0,Library:{mark(){}},sync(){state.L=state.layout(state.s)}});
  for(const f of ['samples','layers','engine','printer'])
    vm.runInContext(fs.readFileSync('dist/'+f+'.js','utf8'),state);
  const src=fs.readFileSync('dist/app.js','utf8');
  const part=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)));
  vm.runInContext(part('const selected=','const images=')+part('function applyPatch','function setCount')+
    part('function record(',"$('undo').onclick")+'Printer.init();',state);
  const submit=()=>nodes('adjustForm').onsubmit({preventDefault(){}});
  nodes('adjustByProof').onclick();
  assert.equal(nodes('applyCorrection').disabled,true);
  nodes('observedX').value='2';nodes('observedY').value='1';submit();
  assert.equal(nodes('applyCorrection').disabled,true);
  nodes('driftXPlus').onclick();nodes('driftYPlus').onclick();
  assert.match(nodes('calibMove').textContent,/2 mm para a esquerda e 1 mm para cima/);
  assert.equal(nodes('applyCorrection').disabled,false);
  assert.equal(state.back.length,0);
  submit();assert.equal(state.back.length,1);
  assert.deepEqual([state.s.shiftX,state.s.shiftY],[-3.5,-.9]);
  state.travel(state.back,state.forward);
  assert.deepEqual([state.s.shiftX,state.s.shiftY],[-1.5,.1]);
});

const {profileFile,readFile,mergePlan}=vm.runInContext('Printer',ctx);
const plain=x=>JSON.parse(JSON.stringify(x));
const item=(name,shiftX=-.5,shiftY=1.2)=>({name,shiftX,shiftY});
const portable=(perfis,version=1)=>new Blob([JSON.stringify({matrizImpressoras:version,perfis})]);

test('Backup de impressoras guarda só ajustes, versão e nomes. O leitor aceita o arquivo local com BOM',async()=>{
  const list=[item('Mesa A4 · Papel fosco',-20,20),item('Café',0,0)];
  const file=profileFile(list.map(p=>({...p,projeto:ctx.example(),dados:'privados'})));
  assert.equal(file.type,'application/json');
  assert.deepEqual(JSON.parse(await file.text()),{matrizImpressoras:1,perfis:list});
  assert.deepEqual(plain(await readFile(file)),list);
  assert.deepEqual(plain(await readFile(new Blob(['\ufeff',file]))),list);
  assert.throws(()=>profileFile([]));
});

test('Formato, tamanho, nomes e números de calibração são validados antes da prévia',async()=>{
  const p=item('A');
  for(const file of [new Blob(),new Blob(['{']),new Blob(['null']),new Blob(['{"matriz":3}']),
    new Blob(['{"matrizImpressoras":1,"perfis":[],"extra":true}']),portable([p],2),portable([]),
    portable('oi'),portable({nome:'lista'}),portable([null])])await assert.rejects(readFile(file));
  for(const name of [null,77,'','  ','A\nB','C\u007fD','X\u202e','z'.repeat(51),'\ud800'])
    await assert.rejects(readFile(portable([p,item(name)])),/Perfil 2/);
  for(const bad of [{shiftX:'1.2'},{shiftY:null},{shiftY:20.1},{shiftX:-20.1},{shiftX:.04},{shiftX:false},
    {shiftY:undefined},{id:1},{shiftX:NaN}]){
    await assert.rejects(readFile(portable([p,{...p,...bad}])),/Perfil 2/);
  }
  let touched=false;
  await assert.rejects(readFile({size:262145,text(){touched=true}}),/256 KB/);
  assert.equal(touched,false);
});

test('A mescla reconhece espaços, caixa e acentos equivalentes. O primeiro valor prevalece',()=>{
  const existing=[item('Café de casa',.4,0)],incoming=[
    item('CAFE\u0301 DE  CASA'),item('Mesa',-1,-2),item('mesa',1,2),item('Mesa B')
  ];
  const before=plain({existing,incoming}),plan=mergePlan(incoming,existing);
  assert.deepEqual(plain(plan.add),[incoming[1],incoming[3]]);
  assert.deepEqual(Array.from(plan.rows,r=>r.reason),['Já salvo','','Repetido no arquivo','']);
  assert.deepEqual({existing,incoming},before);
});

function profileUI(initial=[]) {
  const db={raw:JSON.stringify(initial),writes:0,notices:[],updates:[],fail:false};
  function element(){
    return {value:'',children:[],hidden:false,isConnected:true,classList:{add(){}},
      replaceChildren(...c){this.children=c},append(...c){this.children.push(...c)},add(c){this.children.push(c)},
      focus(){this.focused=true},addEventListener(event,callback){this.onclose=callback},
      close(){this.open=false;this.onclose?.()},remove(){this.isConnected=false},querySelector(){return element()}};
  }
  const fields={},$=id=>fields[id]??=element();
  const browser=vm.createContext({$,Blob,Option:function(text,value){return {text,value}},
    document:{createElement:element},fmt:String,notify:msg=>db.notices.push(msg),
    txt:(id,v)=>$(id).textContent=v,confirm:()=>true,mode:'sheet',update:patch=>db.updates.push(plain(patch)),
    modal(){fields.printerReview=element();$('dialog').open=true},
    download:(file,name)=>db.download={file,name},
    s:{...ctx.example(),shiftX:-1.4,shiftY:.6},L:ctx.layout(ctx.example()),
    localStorage:{getItem:()=>db.raw,setItem(key,value){
      if(db.fail)throw Error('sem espaço');
      db.raw=value;db.writes++;
    }}});
  const source=fs.readFileSync('dist/printer.js','utf8');
  const api=vm.runInContext(source+'\nPrinter.init();Printer',browser);
  const chooseFile=async file=>{
    $('printerFile').files=[file];$('printerFile').value='caminho fictício';
    await $('printerFile').onchange();
    assert.equal($('printerFile').value,'');
  };
  return {$,db,browser,api,chooseFile};
}

test('Exportar, cancelar e confirmar mantêm o projeto. Só o clique em Aplicar perfil calibra a folha',async()=>{
  const saved=item('Já existe'),fresh=item('<b>Outra</b>',-2,1),{$,db,chooseFile}=profileUI([saved]);
  $('printerExport').onclick();
  assert.match(db.download.name,/^Gerador-\d{4}-\d{2}-\d{2}\.matriz-impressoras\.json$/);
  assert.deepEqual(plain(await readFile(db.download.file)),[saved]);
  const source=portable([item('já existe',1,2),fresh]);
  await chooseFile(source);
  assert.equal(db.writes,0);assert.equal($('dialog').open,true);
  assert.match($('printerImportSummary').textContent,/1 de 2/);
  assert.equal($('printerIncoming').children[1].children[0].textContent,fresh.name);
  $('printerCancel').onclick();assert.equal(db.writes,0);
  await chooseFile(source);
  $('printerName').value='Nome ainda sendo digitado';
  $('printerConfirm').onclick();$('printerConfirm').onclick();
  assert.equal(db.writes,1);assert.deepEqual(JSON.parse(db.raw),[saved,fresh]);
  assert.equal($('printerName').value,'Nome ainda sendo digitado');
  assert.equal($('printerSelect').value,'');assert.deepEqual(db.updates,[]);
  await chooseFile(source);assert.equal($('printerConfirm').disabled,true);
  $('printerConfirm').onclick();assert.equal(db.writes,1);
  $('printerCancel').onclick();
  $('printerSelect').value=fresh.name;$('printerSelect').onchange();
  assert.deepEqual(db.updates,[]);
  $('printerApply').onclick();
  assert.deepEqual(db.updates,[{shiftX:-2,shiftY:1}]);
});

test('Duas abas exigem reconferência e falha ao salvar mantém os perfis anteriores',async()=>{
  const {$,db,api}=profileUI(),newer=item('A',2,2);
  assert.equal($('printerExport').disabled,true);
  await api.importFile(portable([item('A'),item('B')]));
  db.raw=JSON.stringify([newer]);
  $('printerConfirm').onclick();assert.equal(db.writes,0);
  assert.match($('printerImportWarning').textContent,/outra aba/);
  assert.match($('printerImportSummary').textContent,/1 de 2/);
  db.fail=true;
  $('printerConfirm').onclick();
  assert.equal(db.writes,0);assert.deepEqual(JSON.parse(db.raw),[newer]);
  assert.match($('printerImportWarning').textContent,/armazenamento/);
  db.fail=false;$('printerConfirm').onclick();
  assert.equal(db.writes,1);assert.deepEqual(JSON.parse(db.raw),[newer,item('B')]);
  assert.equal($('printerExport').disabled,false);assert.deepEqual(db.updates,[]);
  db.raw=JSON.stringify([newer,item('B'),item('Outra aba')]);
  $('printerName').value='Novo perfil';$('printerSave').onclick();
  assert.equal(db.writes,1);assert.match(db.notices.at(-1),/outra aba/);
});

test('A prévia pagina o arquivo e nenhum dado é gravado quando a lista local está corrompida',async()=>{
  const {$,db,api}=profileUI(),source=portable(Array.from({length:13},(_,i)=>item('P'+i)));
  await api.importFile(source);
  assert.equal($('printerIncoming').children.length,8);
  $('printerNext').onclick();assert.equal($('printerIncoming').children.length,5);
  assert.equal($('printerNext').disabled,true);
  $('printerPrevious').onclick();assert.equal($('printerPrevious').disabled,true);
  $('printerCancel').onclick();
  db.raw='[{"name":"X","shiftX":true}]';
  await api.importFile(source);assert.equal($('dialog').open,false);
  assert.equal(db.writes,0);
  assert.match(db.notices.at(-1),/Nenhum dado/);
});
