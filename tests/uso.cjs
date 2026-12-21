'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const fonte=fs.readFileSync('dist/uso.js','utf8');
const site='https://gerador.cleber-lopes-souz.workers.dev';

function abrir({origin=site,nav={},doc={},dados=new Map(),erro,privado,opcoes={}}={}){
 const envios=[],eventos=new Map();
 let instante='2026-07-09T02:59:59Z';
 class Relogio extends Date{constructor(){super(instante)}}
 const localStorage={
  getItem(chave){return dados.get(chave)??null},
  setItem(chave,valor){if(privado)throw Error('sem acesso');dados.set(chave,String(valor))},
  removeItem(chave){dados.delete(chave)}
 };
 const document={
  visibilityState:'visible',referrer:'',prerendering:false,
  addEventListener(nome,fn){eventos.set(nome,fn)},
  removeEventListener(nome,fn){if(eventos.get(nome)===fn)eventos.delete(nome)},
  ...doc
 };
 const navigator={onLine:true,...nav};
 const ambiente={URL,Date:Relogio,navigator,document,location:{origin,href:origin+'/?nome=Privado'},localStorage,
  fetch(rota,pedido){
   envios.push({rota,pedido});
   if(erro==='sincrono')throw Error();
   return erro==='rede'?Promise.reject(Error()):Promise.resolve({ok:!erro});
  },...opcoes};
 vm.runInNewContext(fonte,ambiente);
 return {api:ambiente.GeradorUso,envios,dados,navigator,document,localStorage,
  contar:()=>envios.map(({pedido})=>JSON.parse(pedido.body)),
  disparar:nome=>eventos.get(nome)?.(),agora:data=>{instante=data}};
}

test('Só o domínio publicado pode enviar. Prévias, localhost e arquivos não acessam armazenamento nem rede',()=>{
 for(const origin of ['null','file://','https://localhost','http://127.0.0.1:4174',site+':4000',
  site+'.example.org',site.replace('https:','http:'),site.replace('gerador','abc-gerador')]){
  const h=abrir({origin});
  assert.equal(h.api.disponivel(),false);assert.equal(h.api.habilitado(),false);
  assert.equal(h.api.permitir(true),false);
  h.api.acao('qr');h.disparar('visibilitychange');
  assert.deepEqual(h.envios,[]);assert.equal(h.dados.size,0);
 }
});

test('Uma visita ao ficar visível, sem contar pré-renderização, tráfego oculto ou retomada offline',()=>{
 for(const prerendering of [false,true]){
  const h=abrir({doc:{prerendering,visibilityState:'hidden'}});
  assert.equal(h.envios.length,0);
  if(prerendering)h.api.acao('pdf',4);
  h.document.prerendering=false;h.disparar('prerenderingchange');
  assert.equal(h.envios.length,0);
  h.document.visibilityState='visible';h.disparar('visibilitychange');h.disparar('visibilitychange');
  h.api.acao('visita');
  assert.deepEqual(h.contar(),[{acao:'visita',valor:0,ativo:0,dispositivo:'computador',origem:'direto'}]);
  assert.equal(h.dados.size,0);
 }
 const x=abrir({nav:{onLine:false}});
 x.api.acao('qr');
 assert.equal(x.api.habilitado(),true);
 x.navigator.onLine=true;x.disparar('visibilitychange');x.disparar('online');
 assert.deepEqual(x.envios,[]);x.api.acao('barras');
 assert.deepEqual(x.contar().map(e=>[e.acao,e.ativo]),[['barras',1]]);
});

test('DNT, GPC e armazenamento indisponível prevalecem sobre a preferência',()=>{
 for(const config of [{nav:{doNotTrack:'1'}},{nav:{doNotTrack:'yes'}},{nav:{msDoNotTrack:1}},
  {opcoes:{doNotTrack:'1'}},{nav:{globalPrivacyControl:true}},{privado:true},{opcoes:{localStorage:null}}]){
  const h=abrir(config);
  assert.equal(h.api.disponivel(),false);assert.equal(h.api.habilitado(),false);
  assert.equal(h.api.permitir(true),false);h.api.acao('png');
  assert.deepEqual(h.envios,[]);
 }
});

test('Recusa persistente vale nas demais abas. A opção funciona sem rede e em falha de gravação a recusa local continua',()=>{
 const a=abrir(),b=abrir({dados:a.dados});
 a.navigator.onLine=false;
 assert.equal(a.api.permitir(false),true);assert.equal(b.api.habilitado(),false);
 assert.equal(b.api.disponivel(),true);
 b.api.acao('qr');assert.equal(b.envios.length,1);
 const c=abrir({dados:a.dados});assert.deepEqual(c.envios,[]);
 assert.equal(c.api.permitir('sim'),false);
 assert.equal(c.api.permitir(true),true);assert.equal(b.api.habilitado(),true);
 b.api.acao('png');assert.equal(b.envios.length,2);
 b.localStorage.setItem=()=>{throw Error()};
 assert.equal(b.api.permitir(false),false);assert.equal(b.api.habilitado(),false);
 b.api.acao('png');assert.equal(b.envios.length,2);
});

test('Só envia categorias fechadas e números válidos. POST sem credenciais, caminho, redirecionamentos ou conteúdo',()=>{
 const h=abrir({doc:{referrer:'https://github.com/dono/privado?texto=Privado'}});
 for(const nome of ['kit','modelo','pdf','amostra','reimpressao']){
  const min=['kit','modelo'].includes(nome)?0:1,max=nome==='kit'?7:nome==='modelo'?19:nome==='amostra'?1:10000;
  for(const valor of [undefined,{},'1','Privado',min-1,max+1,.5,NaN,Infinity])h.api.acao(nome,valor);
  h.api.acao(nome,min);h.api.acao(nome,max);
 }
 for(const tipo of ['Visita','visita','__proto__','Privado',null,{toString(){throw Error()}}])h.api.acao(tipo,1);
 const simples='png zip svg recorte foto_editada qr barras planilha numeracao datas custos simulacao prova molde rotulo encaixe galeria extras formas revisao calibracao figurinha moldura planilha_ajuste modelo_favorito projeto backup'.split(' ');
 for(const nome of simples)h.api.acao(nome,{conteudo:'Privado'});
 assert.equal(h.envios.length,11+simples.length);
 assert.deepEqual(h.contar().slice(1,11).map(e=>e.valor),[0,7,0,19,1,10000,1,1,1,10000]);
 assert.deepEqual(h.contar().slice(11).map(e=>e.acao),simples);
 for(const {rota,pedido} of h.envios){
  assert.equal(rota,'/api/uso');assert.equal(pedido.method,'POST');
  assert.equal(pedido.headers['Content-Type'],'application/json');assert.equal(pedido.mode,'same-origin');
  assert.equal(pedido.credentials,'omit');assert.equal(pedido.redirect,'error');
  assert.equal(pedido.referrerPolicy,'origin');assert.equal(pedido.keepalive,true);
  assert.ok(Buffer.byteLength(pedido.body)<=256);
  assert.ok(!JSON.stringify(pedido).includes('Privado'));
  const evento=JSON.parse(pedido.body);
  assert.equal(evento.origem,'github');
  assert.deepEqual(Object.keys(evento).sort(),['acao','ativo','dispositivo','origem','valor']);
 }
 assert.ok(h.contar().slice(11).every(e=>e.valor===0));
});

test('Indicadores amplos de entrada e de dispositivo sem endereço, modelo ou detalhes do navegador',()=>{
 for(const [referrer,origem] of [[site+'/p','interno'],['https://www.google.com.br/a','busca'],
  ['https://m.facebook.com/usuario','social'],['https://github.com.exemplo.org','outro'],['invalido','outro']]){
  const h=abrir({doc:{referrer}});
  assert.equal(h.contar()[0].origem,origem);
 }
 for(const [userAgent,dispositivo] of [['Chrome Windows','computador'],['iPhone','celular'],
  ['Android Mobile','celular'],['Android Tablet','tablet'],['iPad Mobile','tablet'],['Macintosh','tablet']]){
  assert.equal(abrir({nav:{userAgent,maxTouchPoints:5}}).contar()[0].dispositivo,dispositivo);
 }
});

test('Marca só a primeira ação do dia de São Paulo em abas simultâneas, sem ID nem dados da ferramenta no armazenamento',async()=>{
 let fim=Promise.resolve();
 const locks={request(_nome,fn){fim=fim.then(fn);return fim}};
 const a=abrir({nav:{locks}}),b=abrir({nav:{locks},dados:a.dados});
 a.api.acao('kit',7);b.api.acao('pdf',99);
 await fim;
 assert.deepEqual(a.contar().map(e=>e.ativo),[0,1]);
 assert.deepEqual(b.contar().map(e=>e.ativo),[0,0]);
 assert.deepEqual([...a.dados.values()],['2026-07-08']);
 b.agora('2026-07-09T03:00:00Z');
 b.api.acao('revisao');b.api.acao('svg');await fim;
 assert.deepEqual(b.contar().map(e=>e.ativo),[0,0,1,0]);
 assert.deepEqual([...a.dados.values()],['2026-07-09']);
 b.api.acao('svg');a.api.permitir(false);await fim;
 assert.equal(b.envios.length,4);
});

test('Falhas de envio, da trava ou da rede nunca interrompem a edição nem disparam nova tentativa',async()=>{
 for(const erro of ['sincrono','rede','limite']){
  const h=abrir({erro});
  assert.doesNotThrow(()=>h.api.acao('svg'));
  h.navigator.onLine=false;h.api.acao('svg');
  h.navigator.onLine=true;h.disparar('online');
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(h.envios.length,2);
 }
 const h=abrir({nav:{locks:{request:()=>Promise.reject(Error())}}});
 h.api.acao('recorte');await new Promise(resolve=>setImmediate(resolve));
 assert.equal(h.envios.length,1);
});
