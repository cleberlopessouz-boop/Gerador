'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),{File}=require('node:buffer');
const source=fs.readFileSync('dist/lastexport.js','utf8');
const pdf=new Blob(['%PDF-1.4\n'],{type:'application/pdf'});
const png=new Blob(['imagem'],{type:'image/png'});

function setup(navigator={}){
 let now=1000,seq=0;
 const nodes=new Map(),events={},timers=new Map(),downloads=[],urls=[],revoked=[],notices=[];
 const $=id=>nodes.get(id);
 function element(id){
  const handlers=new Map();
  const node={id,isConnected:true,children:[],textContent:'',
   addEventListener(type,fn){handlers.set(type,fn)},
   removeEventListener(type,fn){if(handlers.get(type)===fn)handlers.delete(type)},
   close(){this.open=false;this.dispatchClose()},
   dispatchClose(){handlers.get('close')?.()},
   append(child){this.children.push(child)},
   setAttribute(k,v){this[k]=v},
   removeAttribute(k){delete this[k]},
   remove(){
    this.isConnected=false;
    for(const child of this.children)child.remove();
    if(nodes.get(id)===this)nodes.delete(id);
   },
   focus(){this.focused=true}
  };
  if(id)nodes.set(id,node);
  return node;
 }
 for(const id of ['dialog','body','close','lastExport'])element(id);
 $('lastExport').hidden=true;
 function modal(title,html){
  $('dialog').open=true;
  $('body').children=[];
  for(const [,attrs,id] of html.matchAll(/<\w+([^>]*\bid="(\w+)"[^>]*)>/g)){
   const el=element(id);
   for(const [,k,value] of attrs.matchAll(/(\w+)="([^"]+)"/g))el[k]=value;
   el.hidden=/\bhidden\b/.test(attrs);
   if(id==='lastPanel')$('body').append(el);
   else $('lastPanel').append(el);
  }
 }
 function schedule(fn,ms,repeat=false){timers.set(++seq,{time:now+ms,fn,repeat,ms});return seq}
 function advance(ms){
  const end=now+ms;
  for(;;){
   const next=Array.from(timers).sort((a,b)=>a[1].time-b[1].time)[0];
   if(!next||next[1].time>end)break;
   const [id,task]=next;now=task.time;
   if(task.repeat)task.time+=task.ms;
   else timers.delete(id);
   task.fn();
  }
  now=end;
 }
 const api=vm.runInNewContext(source+'\nLastExport',{
  Blob,File,navigator,modal,$,txt:(id,t)=>$(id).textContent=t,
  Date:{now:()=>now},document:{createElement:()=>element()},
  window:{addEventListener:(type,fn)=>events[type]=fn},
  setInterval:(fn,ms)=>schedule(fn,ms,true),setTimeout:schedule,
  clearInterval:id=>timers.delete(id),clearTimeout:id=>timers.delete(id),
  URL:{createObjectURL:blob=>'blob:local-'+urls.push(blob),revokeObjectURL:url=>revoked.push(url)},
  download:(...params)=>downloads.push(params),notify:t=>notices.push(t)
 });
 const remember=(blob=pdf,name='Molde.pdf',ticket=api.session())=>api.remember(blob,name,ticket);
 return {api,$,events,downloads,urls,revoked,timers,remember,advance,sleep:ms=>{now+=ms}};
}

test('Só um PDF ou PNG válido do projeto ativo substitui a última exportação',()=>{
 const {api,remember,$,downloads}=setup();
 assert.equal(api.open(),false);
 const ticket=api.session();
 assert.equal(api.remember(pdf,'Arquivo.pdf'),false);
 assert.equal(remember(),true);
 for(const [blob,name] of [[png,'A.pdf'],[pdf,'A.png'],[pdf,'backup.json'],[png,'Lista.csv'],
  [new Blob([],{type:'application/pdf'}),'A.pdf'],[new Blob(['A'],{type:'application/zip'}),'A.zip'],
  [{type:'image/png',size:1},'A.png'],[pdf,'C:/A.pdf']])assert.equal(remember(blob,name),false);
 assert.equal($('lastExport').hidden,false);
 assert.equal(api.open(),true);
 assert.equal($('lastName').textContent,'Molde.pdf');
 assert.equal($('lastShare').hidden,true);
 assert.equal(downloads.length,0);
 $('lastSave').onclick();
 assert.deepEqual(downloads,[[pdf,'Molde.pdf']]);
 api.clear();
 assert.equal($('dialog').open,false);
 assert.equal($('lastExport').hidden,true);
 assert.equal(remember(png,'Imagem.png',ticket),false);
 assert.equal(remember(png,'Imagem.png'),true);
 api.open();assert.equal($('lastOpen').hidden,true);
 $('lastSave').onclick();
 assert.equal(downloads[1][0],png);
});

test('Abrir PDF usa o mesmo arquivo com isolamento da aba e libera a URL na substituição e ao sair',()=>{
 const {api,$,events,urls,revoked,timers,remember}=setup();
 const ticket=api.session();
 remember();api.open();
 const link=$('lastOpen');
 assert.equal(link.hidden,false);
 assert.equal(link.target,'_blank');assert.equal(link.rel,'noopener noreferrer');
 assert.equal(link.href,'blob:local-1');assert.equal(urls[0],pdf);
 $('dialog').close();
 assert.equal($('lastPanel'),undefined);assert.equal(link.href,undefined);
 assert.equal(timers.size,1);
 api.open();assert.equal($('lastOpen').href,'blob:local-1');
 remember(pdf,'Novo.pdf');assert.deepEqual(revoked,['blob:local-1']);
 assert.equal($('dialog').open,false);
 api.open();assert.equal($('lastName').textContent,'Novo.pdf');
 events.pagehide();
 assert.deepEqual(revoked,['blob:local-1','blob:local-2']);
 assert.equal(timers.size,0);
 assert.equal($('lastPanel'),undefined);
 assert.equal(remember(pdf,'Antigo.pdf',ticket),false);
});

test('O prazo é contado desde a geração, sem renovação ao ver ou baixar outra vez',()=>{
 const {api,$,timers,remember,advance,downloads,revoked}=setup();
 const ticket=api.session();
 remember();advance(59000);api.open();
 assert.equal($('lastTime').textContent,'1 min 01 s');
 advance(60000);
 assert.equal($('lastTime').textContent,'0 min 01 s');
 const save=$('lastSave');save.onclick();
 advance(1000);
 assert.equal(timers.size,0);
 assert.equal($('lastExport').hidden,true);assert.equal($('lastPanel'),undefined);
 assert.match($('body').children.at(-1).textContent,/expirou/);
 assert.equal($('close').focused,true);
 assert.deepEqual(revoked,['blob:local-1']);
 save.onclick();assert.equal(downloads.length,1);
 // Uma nova tarefa do mesmo projeto pode terminar depois da expiração.
 assert.equal(remember(pdf,'Novo.pdf',ticket),true);
});

test('A aba suspensa não abre arquivo expirado antes dos temporizadores voltarem',()=>{
 const {api,$,remember,sleep,downloads}=setup();
 remember();api.open();
 const link=$('lastOpen');
 sleep(120001);
 let blocked=false;
 link.onclick({preventDefault(){blocked=true}});
 assert.equal(blocked,true);assert.equal(downloads.length,0);
 assert.equal($('lastExport').hidden,true);
});

test('Compartilhar fica oculto se faltar suporte ao arquivo ou se o navegador recusar a consulta',()=>{
 for(const navigator of [{},{share(){}},{canShare:()=>true},{share(){},canShare:()=>false},
  {share(){},canShare(){throw Error()}}]){
  const {api,$,remember,downloads}=setup(navigator);
  remember();api.open();
  assert.equal($('lastShare').hidden,true);
  $('lastSave').onclick();assert.equal(downloads.length,1);
 }
});

test('Um toque abre o seletor nativo uma vez e o cancelamento mantém o download local',async()=>{
 let reject;
 const calls=[];
 const {api,$,remember,downloads}=setup({
  canShare:({files})=>files.length===1&&files[0].type==='image/png',
  share:data=>{calls.push(data);return new Promise((_,no)=>{reject=no})}
 });
 remember(png,'Café.png');api.open();
 assert.equal(calls.length,0);assert.equal($('lastShare').hidden,false);
 const send=$('lastShare'),pending=send.onclick();
 assert.equal(calls.length,1);assert.equal(send.disabled,true);
 send.onclick();assert.equal(calls.length,1);
 assert.deepEqual(Object.keys(calls[0]),['files']);
 const [file]=calls[0].files;
 assert.equal(file.name,'Café.png');assert.equal(file.type,png.type);
 assert.equal(await file.text(),await png.text());
 reject({name:'AbortError'});await pending;
 assert.match($('lastNotice').textContent,/cancelado/);
 assert.equal(send.disabled,false);assert.equal(downloads.length,0);
 $('lastSave').onclick();assert.equal(downloads[0][0],png);
});

test('Erros do compartilhamento não disparam novo envio nem atualizam a janela de outro projeto',async()=>{
 let fail;
 const {api,$,remember,downloads}=setup({
  canShare:()=>true,share:()=>new Promise((_,no)=>{fail=no})
 });
 remember();api.open();
 const first=$('lastShare').onclick();fail(Error());await first;
 assert.match($('lastNotice').textContent,/Não foi possível/);
 const second=$('lastShare').onclick();
 api.clear();remember(png,'Outro.png');api.open();
 fail(Error());await second;
 assert.equal($('lastNotice').textContent,'');
 assert.equal($('lastShare').disabled,false);
 assert.equal(downloads.length,0);
});

test('Reabrir antes do evento de fechamento anterior conserva o novo diálogo e o PDF certo',async()=>{
 const {api,$,timers,remember,downloads}=setup({
  canShare:()=>true,share:async()=>{}
 });
 remember();api.open();
 $('dialog').open=false;
 api.open();$('dialog').dispatchClose();
 assert.equal(timers.size,2);
 await $('lastShare').onclick();
 assert.match($('lastNotice').textContent,/entregue/);
 $('lastSave').onclick();
 assert.equal(downloads[0][0],pdf);
 $('dialog').close();
 assert.equal(timers.size,1);
});
