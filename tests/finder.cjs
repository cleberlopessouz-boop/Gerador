'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const read=file=>fs.readFileSync('dist/'+file,'utf8');
const source=read('finder.js');

// O DOM mínimo usa os IDs reais do editor. Seletores inválidos não criam alvos fictícios.
function harness(){
  const nodes=new Map(),events={},calls=[],tabs=[],messages=[];
  let focus,other=false;
  class Element{
    constructor(name,id){
      this.tagName=name.toUpperCase();this.children=[];this.attrs={};
      this.classList={add(){},remove(){}};this.tabIndex=-1;
      if(id){this.id=id;nodes.set(id,this)}
    }
    set innerHTML(html){register(html)}
    append(...items){for(const el of items){el.parentElement=this;this.children.push(el)}}
    replaceChildren(){this.children=[]}
    get firstElementChild(){return this.children[0]}
    get lastElementChild(){return this.children.at(-1)}
    get previousElementSibling(){const siblings=this.parentElement.children;return siblings[siblings.indexOf(this)-1]}
    get nextElementSibling(){const siblings=this.parentElement.children;return siblings[siblings.indexOf(this)+1]}
    setAttribute(key,value){this.attrs[key]=value}
    addEventListener(){}
    click(){
      if(this.onclick)return this.onclick({stopPropagation(){}});
      assert.ok(!dialog.open,'A janela de busca deve ser fechada antes da ação.');
      if(this.id==='menu')$('options').hidden=!$('options').hidden;
      calls.push(this.id);
    }
    focus(){focus=this}
    scrollIntoView(){this.scrolled=true}
    showModal(){assert.ok(!other);this.opener=focus;this.open=true}
    close(){this.open=false;focus=this.opener}
    closest(query){assert.equal(query,'[hidden]');return this.hidden?this:null}
    querySelector(q){
      if(this.id==='preflight'&&q==='button')return new Element('button','checkQuality');
      if(this.tagName==='DETAILS'&&q==='summary')return new Element('summary',this.id+'-title');
      throw Error(q);
    }
  }
  function register(html){
    for(const [,name,id] of html.matchAll(/<(\w+)\b[^>]*\bid="([\w-]+)"/g))new Element(name,id);
    for(const [,id] of html.matchAll(/data-slider="(\w+)"/g))new Element('input','r-'+id);
  }
  for(const file of ['index.html','layers.js','printer.js','presets.js'])register(read(file));
  const $=id=>nodes.get(id),body=new Element('body');
  $('options').hidden=true;
  const document={
    body,createElement:name=>new Element(name),get activeElement(){return focus||body},
    addEventListener(key,callback){events[key]=callback},
    querySelector(q){
      if(q==='dialog[open]')return other||dialog.open;
      if(q==='[data-key=guide]')return new Element('input','guide');
      if(q.startsWith('[data-tab='))return new Element('button','tab');
      throw Error(q);
    }
  };
  const env=vm.createContext({$,document,changeTab:id=>tabs.push(id),closeMenu:()=>{$('options').hidden=true},
    notify:text=>messages.push(text),s:{mixed:false},busy:false,importing:false});
  vm.runInContext(source+'\nFinder.init()',env);
  const dialog=body.firstElementChild,input=$('finderQuery'),list=$('finderResults');
  const key=(key,props={},handler=dialog.onkeydown)=>{
    const e={key,target:focus||body,preventDefault(){this.defaultPrevented=true},...props};
    handler(e);
    return !!e.defaultPrevented;
  };
  function query(value){
    input.value=value;input.oninput();
    return list.children.map(button=>button.firstElementChild.textContent);
  }
  return {$,calls,tabs,messages,dialog,input,list,env,key,query,get focus(){return focus},
    open:()=>$('finderMenu').click(),block:state=>{other=state},shortcut:props=>key('k',props,events.keydown)};
}

test('Busca local por finalidade e sinônimos, sem acentos, sem executar nada ao digitar',()=>{
  const h=harness();h.open();
  assert.equal(h.dialog.attrs['aria-labelledby'],'finderTitle');
  assert.equal(h.focus,h.input);
  for(const [term,title] of [
    ['PREÇO','Calcular custos'],['preco','Calcular custos'],['como alinhar a folha?','Calibrar a impressora'],
    ['excel','Importar planilha ou lista'],['tirar fundo','Remover fundo da imagem'],['fundo','Remover fundo da imagem'],
    ['camadas','Organizar camadas'],['uso offline','Usar offline'],['sem internet','Usar offline'],
    ['salvar','Salvar cópia do projeto'],['imprimir de novo','Reimprimir etiquetas'],
    ['onde fica o qr code?','Criar QR Code'],['dia','Numerar ou gerar datas'],['DPI','Verificar impressão'],
    ['codigo de barras','Criar código de barras'],['mudar cor de fundo','Escolher cor de fundo'],
    ['colar linhas','Colar várias linhas de texto'],['comparar pacotes','Calcular custos'],
    ['estrela','Adicionar formas'],['mudar idade','Personalizar kit de festa'],
    ['almentar etiqueta','Aumentar tamanho da etiqueta'],['tamanho automático','Aumentar tamanho da etiqueta'],
    ['encaixar lista','Encaixar na lista toda'],['amostra real','Testar uma etiqueta'],
    ['só com avisos','Conferir lista em galeria'],['kit com foto','Criar kit de festa'],
    ['usar como modelo','Usar favorito como modelo'],['comparar encaixes','Aproveitar melhor a folha'],
    ['preços','Calcular custos'],['salvar pdf','Baixar PDF para imprimir'],
    ['compartilhar png','Último PDF ou PNG'],['baixar molde','Medir pote ou garrafa']
  ])assert.equal(h.query(term)[0],title,term);
  assert.equal(h.query('nadaencontrado').length,0);
  assert.match(h.$('finderStatus').textContent,/Sem resultados/);
  h.key('Enter');
  assert.equal(h.dialog.open,true);
  assert.deepEqual(h.calls,[]);assert.deepEqual(h.tabs,[]);
});

test('Ctrl+K e Cmd+K respeitam campos de edição, diálogo ativo e teclas do sistema',()=>{
  const h=harness();
  assert.equal(h.$('finderMenu').attrs['aria-keyshortcuts'],'Control+k Meta+k');
  for(const props of [{ctrlKey:false},{altKey:true},{shiftKey:true},{repeat:true},{isComposing:true},
    ...['INPUT','TEXTAREA','SELECT'].map(tagName=>({target:{tagName}})),{target:{isContentEditable:true}}]){
    assert.equal(h.shortcut({ctrlKey:true,...props}),false);
    assert.ok(!h.dialog.open);
  }
  h.block(true);assert.equal(h.shortcut({ctrlKey:true}),false);h.open();assert.ok(!h.dialog.open);h.block(false);
  for(const props of [{ctrlKey:true},{metaKey:true},{ctrlKey:true,target:{tagName:'INPUT',type:'checkbox'}}]){
    assert.equal(h.shortcut(props),true);assert.equal(h.dialog.open,true);
    h.query('nome');
    assert.equal(h.shortcut(props),false);
    assert.equal(h.input.value,'nome');
    h.$('finderClose').click();assert.equal(h.dialog.open,false);
  }
  h.env.busy=true;h.open();assert.equal(h.dialog.open,false);
});

test('Teclado percorre os resultados nos dois sentidos e Enter abre o primeiro',()=>{
  const h=harness();h.open();
  h.query('fundo');
  h.key('ArrowDown');assert.equal(h.focus,h.list.firstElementChild);
  h.key('ArrowDown');assert.equal(h.focus,h.list.children[1]);
  h.key('ArrowUp');assert.equal(h.focus,h.list.firstElementChild);
  h.key('ArrowUp');assert.equal(h.focus,h.input);
  h.key('ArrowUp');assert.equal(h.focus,h.list.lastElementChild);
  h.key('ArrowDown');assert.equal(h.focus,h.input);
  h.query('imprimir de novo');
  assert.equal(h.list.firstElementChild.lastElementChild.textContent,'Corte → Reimprimir etiquetas');
  h.key('Enter',{isComposing:true});assert.equal(h.dialog.open,true);
  h.key('Enter');assert.equal(h.dialog.open,false);
  assert.deepEqual(h.tabs,['cut']);assert.deepEqual(h.calls,['reprintOpen']);
});

test('Download, tema e alterações de projeto ficam em destaque e aguardam uma nova ação',()=>{
  for(const [term,id] of [['salvar','save2'],['baixar pdf','pdf'],['modo escuro','themeMenu'],
    ['novo projeto','new'],['adicionar texto','ly-new'],['alinhar folha','calibration'],['espelhar','mirror'],
    ['sangria','r-bleed'],['só contornos','economy'],['camadas','ly-tips-title']]){
    const h=harness();h.open();h.query(term);h.key('Enter');
    assert.equal(h.focus.id,id,term);
    assert.equal(h.focus.scrolled,true);
    assert.deepEqual(h.calls.filter(id=>id!=='menu'),[]);
    if(h.calls.length)assert.equal(h.$('options').hidden,false);
  }
});

test('Todas as rotas têm destino no editor e só janelas seguras são acionadas',()=>{
  const h=harness();h.env.s.mixed=true;h.open();
  const routes=h.list.children.map(button=>button.firstElementChild.textContent);
  assert.ok(routes.length>30);
  for(const i of routes.keys()){
    if(!h.dialog.open)h.open();
    h.list.children[i].click();
    assert.equal(h.dialog.open,false);
    assert.deepEqual(h.messages,[],routes[i]);
  }
  const allowed=new Set(['menu','modelsMenu','openData','seriesMenu','eraseImage','costOpen','reprintOpen','partyEdit','ly-shapes',
    'offlineHelp','ly-qr','ly-barcode','ly-paste','editImage','copyStyle','reviewLabels','batchExport','paletteOpen',
    'framesOpen','wrapOpen','lastExport','presetOpen','firstCell','packOpen','checkQuality','adjustByProof','rangeOpen','pngMenu',
    'samplePrint','ly-fit-list','growShape',
    'svgMenu','previewMenu','partyMenu','replaceMenu','libraryMenu','rename','licenseInfo','help','fillOpen']);
  for(const id of h.calls)assert.ok(allowed.has(id),'Ação inesperada: '+id);
  for(const id of allowed)assert.ok(h.calls.includes(id),'Janela não alcançada: '+id);
});

test('O comparador respeita o tipo de folha e avisa sobre o texto vinculado oculto',()=>{
  for(const mixed of [true,false]){
    const h=harness();h.env.s.mixed=mixed;h.open();h.query('comparar lado a lado');
    assert.equal(h.list.firstElementChild.lastElementChild.textContent,mixed?'Folha → Comparar encaixes':'Folha → Distribuição → Comparar');
    h.key('Enter');
    h.$('ly-fit-list').hidden=true;h.open();h.query('encaixar lista');h.key('Enter');
    assert.match(h.messages[0],/texto ligado à lista/);
    assert.deepEqual(h.calls,[mixed?'packOpen':'compare']);
  }
});

test('Na folha mista, a busca destaca o encaixe sem alterar a escolha e abre a sugestão de cópias',()=>{
  const h=harness(),toggle=h.$('packAuto');
  h.env.s=Object.freeze({mixed:true});
  for(const term of ['espaço vazio','espaços vazios','economizar papel','economia de papel','aproveitar espaços','encaixar automático']){
    for(const checked of [false,true]){
      toggle.checked=checked;
      h.open();
      assert.equal(h.query(term)[0],'Aproveitar espaços',term);
      assert.equal(h.list.firstElementChild.lastElementChild.textContent,'Imagens → Ordem das etiquetas → Aproveitar espaços');
      h.key('Enter');
      assert.equal(h.focus,toggle);
      assert.equal(toggle.checked,checked);
      assert.deepEqual(h.calls,[]);
    }
  }
  for(const term of ['preencher sobras','cópia extra','cópias extras','completar folha','preencher os espaços vazios','sugestão de quantidades']){
    h.open();assert.equal(h.query(term)[0],'Cópias extras',term);h.key('Enter');
    assert.deepEqual(h.calls.splice(0),['fillOpen']);
  }
  assert.ok(h.tabs.every(tab=>tab==='image'));
  assert.deepEqual(h.messages,[]);
});

test('Fora de uma folha mista, orienta sem mudar o projeto nem tentar habilitar uma lista',()=>{
  for(const batch of [false,true]){
    const h=harness();
    h.env.s=Object.freeze({mixed:false,batch});
    h.$('mixed').disabled=batch;
    for(const term of ['economizar papel','preencher sobras']){
      h.open();h.query(term);h.key('Enter');
      assert.equal(h.focus.id,batch?'mixedGroup':'mixed');
      assert.match(h.messages.at(-1),batch?/sem lista/:/Ative Folha mista.*Imagens/);
    }
    assert.deepEqual(h.calls,[]);assert.deepEqual(h.tabs,['paper','paper']);
  }
});

test('Resultados indisponíveis orientam como prosseguir sem acionar botões ocultos ou desabilitados',()=>{
  const h=harness();h.$('reviewLabels').hidden=true;h.$('rangeOpen').disabled=true;
  h.open();h.query('galeria lista');h.key('Enter');
  assert.match(h.messages[0],/importe uma planilha/);
  h.open();h.query('escolher páginas');h.key('Enter');
  assert.match(h.messages[1],/mais de uma página/);
  assert.deepEqual(h.calls,[]);
});
