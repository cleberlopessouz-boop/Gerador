'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=file=>fs.readFileSync('dist/'+file+'.js','utf8');

function harness({items=new Map(),blocked=false,href='https://example.org/gerador/'}={}){
  const calls=[],projects=[],nodes={options:{hidden:true},startHere:{hidden:false},
    upload:{accept:'image/png'},autoStatus:{dataset:{}}};
  let dialog,otherOpen=false;
  const document={
    body:{append:d=>{dialog=d}},
    get activeElement(){return this.active||this.body},
    querySelector(q){assert.equal(q,'dialog[open]');return dialog?.open||otherOpen},
    createElement(name){
      assert.equal(name,'dialog');
      const attrs={},buttons={},input={click(){calls.push('photos')}},images=[];
      const message={classList:{toggle(){}},scrollIntoView(){}};
      return {
        attrs,buttons,message,input,images,
        setAttribute(k,v){attrs[k]=v},
        set innerHTML(html){
          this.html=html;
          for(const [,start] of html.matchAll(/<button[^>]*data-start="([^"]+)"/g)){
            assert.ok(!buttons[start],start);
            buttons[start]={dataset:{start}};
          }
        },
        querySelector(q){
          if(q==='input')return input;
          if(q==='[role=status]')return message;
          if(q==='.wc-samples')return {append:(...args)=>images.push(...args)};
          if(q==='[data-start="close"]')return buttons.close;
          throw Error(q);
        },
        querySelectorAll(q){assert.equal(q,'[data-start]');return Object.values(buttons)},
        showModal(){assert.ok(!otherOpen);this.open=true},
        close(){this.open=false;this.onclose()},
        remove(){this.removed=true}
      };
    }
  };
  const $=id=>nodes[id]??={
    click(){assert.equal(dialog.open,false,'o diálogo deve fechar antes da próxima ação');calls.push(id)},
    focus(){document.active=nodes[id]}
  };
  const env=vm.createContext({
    $,document,URL,location:new URL(href),busy:false,importing:false,ready:()=>true,
    notify:()=>{},icons:new Proxy({},{get:()=>''}),fontsLoaded:Promise.resolve(),
    localStorage:{
      getItem(k){if(blocked)throw Error('indisponível');return items.get(k)},
      setItem(k,v){if(blocked)throw Error('indisponível');items.set(k,v)}
    },
    Templates:{featured:()=>[1,2,3]},
    Library:{start:async p=>{projects.push(p);return true}},
    artName:a=>a.file.replace(/\.[^.]+$/,''),
    async readPiece(file){
      if(file.fail)throw Error('arquivo inválido');
      const a={...env.blankProject().arts[0],file:file.name,src:'data:image/png;base64,QUJD'};
      return {a,im:{width:file.w??1000,height:file.h??600}};
    }
  });
  for(const file of ['samples','layers','engine','welcome'])vm.runInContext(source(file),env);
  return {env,$,document,items,calls,projects,get d(){return dialog},
    block:value=>{otherOpen=value},welcome:vm.runInContext('Welcome',env)};
}

test('A tela aparece uma vez por pasta, inclusive sem acesso ao armazenamento',async()=>{
  const h=harness();
  assert.ok(h.welcome.firstVisit());
  assert.equal(h.d.attrs['aria-labelledby'],'welcomeTitle');
  assert.equal(h.d.attrs['aria-describedby'],'welcomeIntro');
  assert.match(h.d.html,/Por onde quer começar\?/);
  await Promise.resolve();
  assert.equal(h.d.images.length,3);
  assert.equal(h.welcome.open(),false);
  h.d.buttons.close.onclick();
  assert.equal(h.d.removed,true);
  assert.equal(h.welcome.firstVisit(),false);
  const another=harness({items:h.items});
  assert.equal(another.welcome.firstVisit(),false);
  assert.ok(another.welcome.open());
  assert.ok(harness({items:h.items,href:'file:///gerador.html'}).welcome.firstVisit());
  const offline=harness({blocked:true});
  assert.ok(offline.welcome.firstVisit());
  offline.d.buttons.editor.onclick();
  assert.equal(offline.welcome.firstVisit(),false);
});

test('A abertura automática não atropela o projeto atual, menu, diálogo, foco ou uma operação',()=>{
  const h=harness(),start=()=>h.welcome.firstVisit();
  h.$('startHere').hidden=true;assert.equal(start(),false);
  h.$('startHere').hidden=false;h.$('options').hidden=false;assert.equal(start(),false);
  h.$('options').hidden=true;h.block(true);assert.equal(start(),false);
  h.block(false);h.document.active={};assert.equal(start(),false);
  h.document.active=null;h.env.busy=true;assert.equal(start(),false);
  h.env.busy=false;h.env.importing=true;assert.equal(start(),false);
  assert.equal(h.items.size,0);
  h.env.importing=false;h.$('startHere').hidden=true;
  h.document.active=h.$('welcomeMenu');assert.ok(h.welcome.open());
  assert.match(h.d.html,/Voltar ao editor/);
  assert.equal(h.document.active,h.$('menu'));
  h.d.buttons.editor.onclick();
  assert.equal(h.projects.length,0);
});

test('Cada atalho abre o controle correspondente sem empilhar janelas',()=>{
  const h=harness();
  const actions=['openModels','openSeries','openData','new','open','library'];
  for(const a of actions){
    assert.ok(h.welcome.open());h.d.buttons[a].onclick();
  }
  assert.deepEqual(h.calls,actions);
  h.welcome.open();h.env.ready=()=>false;h.d.buttons.openSeries.onclick();
  assert.equal(h.d.open,true);assert.match(h.d.message.textContent,/carregamento/);
  h.env.ready=()=>true;h.d.buttons.openSeries.onclick();
  assert.equal(h.d.open,false);
});

test('Minhas imagens começa uma folha nova sem os exemplos e divide a quantidade',async()=>{
  const h=harness();
  h.welcome.firstVisit();h.d.buttons.photos.onclick();
  assert.equal(h.d.open,true);assert.equal(h.d.input.accept,h.$('upload').accept);
  assert.deepEqual(h.calls,['photos']);
  h.d.input.files=[{name:'bolo.png'},{name:'chá.png'}];
  await h.d.input.onchange();
  assert.equal(h.d.open,false);
  assert.equal(h.projects.length,1);
  const p=h.projects[0],g=h.env.layout(p);
  assert.deepEqual([p.shape,p.w,p.h],['rect',50,30]);
  assert.equal(g.pages,1);assert.equal(g.total,g.per);assert.equal(g.error,'');
  assert.deepEqual(Array.from(p.arts,a=>a.file),['bolo.png','chá.png']);
  assert.ok(Math.abs(p.arts[0].qty-p.arts[1].qty)<=1);
  h.welcome.open();
  h.d.input.files=[{name:'Meu projeto.png',w:1,h:200}];
  await h.d.input.onchange();
  assert.equal(h.projects.at(-1).name,'Meu projeto');
  assert.equal(h.projects.at(-1).w,10);assert.equal(h.projects.at(-1).h,50);
});

test('Cancelar a seleção, fechar durante a leitura ou receber um erro preserva a edição',async()=>{
  const h=harness();
  h.welcome.open();const input=h.d.input;
  input.files=[];await input.onchange();
  assert.equal(h.d.open,true);
  input.files=Array(13).fill({name:'x.png'});await input.onchange();
  assert.match(h.d.message.textContent,/12 imagens/);
  input.files=[{name:'um.png'},{fail:true}];await input.onchange();
  assert.match(h.d.message.textContent,/arquivo inválido/);
  assert.equal(h.d.buttons.photos.disabled,false);
  input.files=[{name:'um.png'}];
  const pending=input.onchange();h.d.buttons.close.onclick();await pending;
  assert.equal(h.d.open,false);
  assert.equal(h.projects.length,0);
});

test('Respeita o cancelamento da biblioteca e não inicia duas trocas simultâneas',async()=>{
  const h=harness();h.welcome.open();
  let resume,entered,calls=0,prevented=false;
  const checkpoint=new Promise(ok=>{entered=ok});
  h.env.Library.start=()=>new Promise(ok=>{resume=ok;calls++;entered()});
  const input=h.d.input;
  input.files=[{name:'café.png'}];
  const pending=input.onchange();
  await checkpoint;
  h.d.oncancel({preventDefault:()=>{prevented=true}});
  assert.ok(prevented);
  assert.equal(h.d.buttons.close.disabled,true);
  await input.onchange();
  assert.equal(calls,1);
  resume(false);await pending;
  assert.ok(h.d.open);
  assert.match(h.d.message.textContent,/anterior continua aberto/);
  assert.equal(h.d.buttons.close.disabled,false);
});
