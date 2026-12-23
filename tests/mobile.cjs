'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('dist/index.html','utf8');
const script=new vm.Script(fs.readFileSync('dist/mobile.js','utf8')+'\nMobileEditor',{filename:'mobile.js'});

// Eventos e medidas do editor reduzidos ao necessário para testar sem um navegador.
function editor(phone=true){
 const queries=[];
 let resized;
 class Node{
  constructor(id){
   this.id=id;this.style={};this.dataset={};this.attrs={};this.events={};this.children=[];
   this.classList=new Set();
   this.classList.remove=(...names)=>names.forEach(n=>this.classList.delete(n));
   this.classList.toggle=(n,on)=>on?this.classList.add(n):this.classList.delete(n);
  }
  append(...els){for(const el of els)el.parentElement=this}
  prepend(...els){this.append(...els)}
  before(...els){this.parentElement.append(...els)}
  after(...els){this.parentElement.append(...els)}
  contains(el){return !!el&&(el===this||this.contains(el.parentElement))}
  focus(){document.activeElement=this}
  getAttribute(key){return this.attrs[key]??null}
  setAttribute(key,v){this.attrs[key]=String(v)}
  removeAttribute(key){delete this.attrs[key]}
  addEventListener(key,fn){this.events[key]=fn}
  setPointerCapture(id){this.capture=id}
  get offsetHeight(){return parseInt(this.style.height)||0}
 }
 const nodes=new Map([...html.matchAll(/\bid="([\w-]+)"/g)].map(([,id])=>[id,new Node(id)]));
 const $=id=>{assert.ok(nodes.has(id),id);return nodes.get(id)};
 const main=new Node(),tray=new Node(),history=new Node(),root=new Node(),header=$('filePanel');
 const tabs=$('tabs'),grip=$('drawerGrip'),toggle=$('fileToggle');
 const document=Object.assign(new Node(),{documentElement:root,querySelector:q=>q==='main'?main:document.dialog});
 main.clientHeight=800;main.inert=false;main.querySelector=q=>q==='aside'?tray:null;
 header.querySelector=q=>q==='.history'?history:null;
 header.append(history,$('pdf'),$('library'),$('menu'));
 $('top').append($('closeWork'),$('offlineBadge'),$('info'));
 tray.append(grip,tabs,$('scroll'));tabs.style.height='64px';
 for(const [,tab] of html.matchAll(/data-tab="(\w+)"/g)){
  const b=new Node();b.dataset.tab=tab;tabs.children.push(b);tabs.append(b);
 }
 const button=name=>tabs.children.find(b=>b.dataset.tab===name);
 tabs.querySelector=q=>button(q.match(/data-tab="(\w+)"/)[1]);
 toggle.setAttribute('aria-expanded',false);$('fileShade').hidden=true;
 $('dimensions').textContent='210 × 297 mm';
 const c=vm.createContext({$,document,tab:'image',mode:'sheet',zoom:1,L:{total:54,pages:1},s:{size:'A4'},
  matchMedia(q){
   const query=Object.assign(new Node(),{matches:phone&&q.includes('max-width')});
   queries.push(query);return query;
  },
  ResizeObserver:class{constructor(fn){resized=fn}observe(el){assert.equal(el,main)}},
  txt:(id,v)=>$(id).textContent=v,active:(b,on)=>b.classList.toggle('active',on),
  Inspect:{opened:()=>!!document.dialog},clamp:(v,lo,hi)=>Math.min(hi,Math.max(lo,v)),
  requestDraw(){},closeMenu(){$('options').hidden=true}
 });
 const api=script.runInContext(c);api.init();
 function screen(compact,wide=false){
  queries[0].matches=compact;queries[1].matches=wide;
  queries[0].events.change();
 }
 return {api,$,c,main,tray,header,root,history,grip,button,toggle,document,resized,screen};
}

test('A gaveta reserva espaço para as abas, a área segura e a prévia em telas pequenas',()=>{
 const {api,main,tray,resized}=editor();
 for(const h of [320,475,568,667,844,1080])for(const nav of [63,96]){
  const [collapsed,normal,tall]=api.stops(h,nav);
  assert.equal(collapsed,nav);assert.ok(collapsed<=normal&&normal<=tall);
  assert.ok(normal-nav>=80);
  assert.ok(h-tall>=Math.min(200,Math.floor(h*.32)));
 }
 main.clientHeight=680;resized();assert.equal(tray.offsetHeight,api.stops(680,64)[1]);
});
test('A mesma aba recolhe e reabre a gaveta sem perder o zoom ou a posição de leitura',()=>{
 const {api,c,$,root,tray,button,document}=editor();
 c.zoom=1.75;$('scroll').scrollTop=97;$('scroll').focus();
 assert.equal(api.toggleTab('image'),true);assert.ok(root.classList.has('trayClosed'));
 assert.equal(document.activeElement,button('image'));assert.equal(tray.offsetHeight,64);
 assert.equal(button('image').getAttribute('aria-expanded'),'false');
 assert.equal(api.toggleTab('image'),true);assert.equal(c.zoom,1.75);assert.equal($('scroll').scrollTop,97);
 assert.equal(button('image').getAttribute('aria-expanded'),'true');
 api.toggleTab('image');assert.equal(api.toggleTab('paper'),false);
 c.tab='paper';api.reveal();api.sync();
 assert.ok(!root.classList.has('trayClosed'));assert.ok(button('paper').classList.has('active'));
 assert.equal(button('paper').getAttribute('aria-controls'),'paper');
 assert.equal(button('image').getAttribute('aria-expanded'),'false');
});
test('A alça limita o arraste, ignora outros dedos e distingue clique, cancelamento e soltura',()=>{
 const {api,grip,tray,root}=editor();
 const down=()=>grip.onpointerdown({pointerId:7,button:0,clientY:300});
 const move=(clientY,pointerId=7)=>grip.onpointermove({clientY,pointerId});
 const finish=()=>grip.onpointerup({type:'pointerup',pointerId:7});
 const [low,normal,high]=api.stops(800,64);
 down();assert.equal(grip.capture,7);move(190,8);move(298);assert.equal(tray.offsetHeight,normal);
 move(-250);assert.equal(tray.offsetHeight,high);finish();grip.onclick({detail:1});
 assert.ok(root.classList.has('trayTall'));assert.ok(!tray.classList.has('dragging'));
 down();move(800);assert.equal(tray.offsetHeight,low);
 grip.onpointercancel({type:'pointercancel',pointerId:7});assert.equal(tray.offsetHeight,high);
 grip.onclick({detail:0});assert.equal(tray.offsetHeight,normal);
 down();move(570);finish();assert.ok(root.classList.has('trayClosed'));
 api.reveal();assert.equal(tray.offsetHeight,normal);
});
test('A seta abre projeto e PDF, bloqueia a edição por trás e devolve o foco ao fechar',()=>{
 const {api,$,main,header,toggle,document}=editor();
 const click=id=>header.events.click({target:{closest:()=>$(id)}});
 const escape=(input=false)=>document.events.keydown({key:'Escape',target:{matches:()=>input}});
 toggle.onclick();assert.ok(main.inert);assert.equal($('fileShade').hidden,false);
 click('menu');assert.equal(toggle.getAttribute('aria-expanded'),'true');
 $('pdf').focus();click('pdf');assert.equal(main.inert,false);assert.equal(document.activeElement,toggle);
 assert.equal($('fileShade').hidden,true);assert.equal($('options').hidden,true);
 api.showFiles();$('fileShade').onclick();assert.equal(main.inert,false);
 api.showFiles();document.dialog=true;escape();assert.ok(main.inert);
 document.dialog=false;escape();assert.equal(main.inert,false);
 escape(true);assert.equal(document.documentElement.classList.has('trayClosed'),false);
 escape();assert.equal(document.documentElement.classList.has('trayClosed'),true);
});
test('Paisagem e computador reposicionam os mesmos botões e removem estados exclusivos do celular',()=>{
 const {api,$,root,main,header,tray,history,grip,button,screen}=editor(false);
 assert.equal(api.compact(),false);assert.equal(api.toggleTab('image'),false);
 api.showFiles();assert.equal(main.inert,false);
 screen(true,true);assert.ok(root.classList.has('phoneWide'));assert.equal(tray.style.height,'');
 assert.equal(history.parentElement,$('top'));assert.equal($('offlineBadge').parentElement,header);
 grip.onpointerdown({button:0,pointerId:7});assert.equal(grip.capture,undefined);
 screen(true);assert.ok(!root.classList.has('phoneWide'));assert.ok(tray.offsetHeight>64);
 api.showFiles();screen(false);assert.equal(main.inert,false);assert.equal(tray.style.height,'');
 assert.equal(history.parentElement,header);assert.equal($('info').parentElement,$('top'));
 assert.equal(button('image').getAttribute('aria-expanded'),null);assert.ok(button('image').classList.has('active'));
});
test('A barra mostra a medida da folha ou da etiqueta, prioriza zoom e respeita a tela cheia',()=>{
 const {api,c,$,document}=editor();
 assert.equal($('drawerTotal').textContent,'54 etiquetas');assert.equal($('percent').textContent,'A4 · 210 × 297 mm');
 c.L.pages=2;api.sync();assert.equal($('percent').textContent,'100%');
 c.mode='one';c.L.total=1;c.s.mixed=true;$('dimensions').textContent='Ø 40 mm';api.sync();
 assert.equal($('drawerTotal').textContent,'1 etiqueta');assert.equal($('percent').textContent,'Ø 40 mm');
 assert.ok($('distribution').classList.has('mixedLayout'));
 c.zoom=1.5;api.sync();assert.equal($('percent').textContent,'150%');
 document.dialog=true;c.zoom=2;api.sync();assert.equal($('percent').textContent,'150%');
});
