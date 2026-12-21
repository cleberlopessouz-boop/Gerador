'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const site='https://gerador.cleber-lopes-souz.workers.dev',rota=site+'/api/uso';
const visita={acao:'visita',valor:0,ativo:0,dispositivo:'computador',origem:'direto'};

// Request e Response reais, com apenas a localização e o destino da gravação simulados.
async function enviar(campos={},opcoes={}){
 const {url=rota,method='POST',pais,headers={},raw}=opcoes;
 const body=method==='GET'||method==='HEAD'?undefined:raw??JSON.stringify({...visita,...campos});
 const h=new Headers({'Content-Type':'application/json',Origin:site,'Sec-Fetch-Site':'same-origin'});
 if(body!==undefined)h.set('Content-Length',String(Buffer.byteLength(body)));
 for(const [key,value] of Object.entries(headers))value===null?h.delete(key):h.set(key,value);
 const req=new Request(url,{method,headers:h,body});
 if(pais)req.cf={country:pais,city:'Cidade particular'};
 const pontos=[],env=opcoes.env??{USO:{writeDataPoint:d=>pontos.push(d)}};
 const {default:worker}=await import('../cloudflare/metricas.mjs');
 const resposta=await worker.fetch(req,env);
 assert.equal(resposta.headers.has('Access-Control-Allow-Origin'),false);
 assert.equal(resposta.headers.get('Cache-Control'),'no-store');
 return {resposta,pontos};
}

test('O coletor grava só o evento, sem dados do navegador, cabeçalhos privados ou identificador',async()=>{
 const {resposta,pontos}=await enviar({acao:'pdf',valor:137,ativo:1,dispositivo:'celular',origem:'social'},{
  pais:'BR',headers:{'CF-Connecting-IP':'192.0.2.1','User-Agent':'Aparelho particular',
   Referer:site+'/particular','Cookie':'origem=particular'}
 });
 assert.equal(resposta.status,204);
 assert.equal(await resposta.text(),'');
 assert.equal(pontos.length,1);
 const [p]=pontos;
 assert.match(p.blobs[0],/pdf/i);
 assert.deepEqual(p,{blobs:[p.blobs[0],'celular','social','BR','','pdf'],doubles:[0,1,1,1,137,0],indexes:['pdf']});
 assert.doesNotMatch(JSON.stringify(p),/particular|192\.0\.2\.1/i);
});

test('Visitas, ações e etiquetas têm contadores separados. Kits e modelos usam o catálogo fixo',async()=>{
 for(const [acao,valor,doubles,nome=''] of [
  ['visita',0,[1,0,0,0,0,0]],['pdf',1,[0,0,1,1,1,0]],['amostra',1,[0,0,1,1,1,0]],
  ['reimpressao',10000,[0,0,1,1,10000,0]],['kit',0,[0,0,1,0,0,1],'Arco-íris'],
  ['kit',7,[0,0,1,0,0,1],'Balão de ar quente'],['modelo',0,[0,0,1,0,0,0],'Material escolar'],
  ['modelo',19,[0,0,1,0,0,0],'Temperos']
 ]){
  const {resposta,pontos}=await enviar({acao,valor},{headers:{'Sec-Fetch-Site':null}});
  assert.equal(resposta.status,204,acao);assert.equal(pontos.length,1);
  const [p]=pontos;
  assert.deepEqual(p.blobs.slice(1),['computador','direto','XX',nome,acao]);
  assert.deepEqual(p.doubles,doubles);assert.deepEqual(p.indexes,[acao]);
 }
});

test('Métodos de consulta, origem diferente, prévia, recusa do navegador e dados fora do contrato ficam sem gravação',async()=>{
 for(const opcoes of [
  {method:'GET'},{method:'HEAD'},{method:'OPTIONS'},{method:'PUT'},
  {url:site+'/'},{url:'https://preview.example.org/api/uso'},
  {headers:{Origin:null}},{headers:{Origin:'https://example.org'}},{headers:{'Sec-Fetch-Site':'cross-site'}},
  {headers:{'Content-Type':'text/plain'}},{headers:{'Sec-GPC':'1'}},{headers:{DNT:'1'}},
  {raw:JSON.stringify(visita).padEnd(257)},{raw:'{'},{raw:'null'},{raw:'[]'},{raw:'{}'}
 ]){
  const {pontos}=await enviar({},opcoes);
  assert.deepEqual(pontos,[],JSON.stringify(opcoes));
 }
});

test('Mesmo sem Content-Length o limite considera os bytes reais do corpo',async()=>{
 const headers={'Content-Length':null,'Content-Type':'application/json; charset=utf-8'};
 const raw=JSON.stringify(visita).padEnd(256);
 const permitido=await enviar({},{raw,headers});
 assert.equal(permitido.pontos.length,1);
 const maior=await enviar({},{raw:raw+' ',headers});
 assert.deepEqual(maior.pontos,[]);
 const nenhumaCompressao=await enviar({},{headers:{'Content-Encoding':'gzip'}});
 assert.deepEqual(nenhumaCompressao.pontos,[]);
});

test('Conteúdos dos projetos, texto livre, índices inválidos e contagens indevidas são descartados',async()=>{
 for(const campos of [
  {projeto:'Etiqueta pessoal'},{nome:'Exemplo'},{ativo:1},{origem:'https://example.org/dados'},
  {dispositivo:'Aparelho pessoal'},{acao:'ferramenta desconhecida'},{acao:'qr',valor:4},
  {acao:'kit',valor:8},{acao:'kit',valor:-1},{acao:'modelo',valor:20},{acao:'modelo',valor:1.25},
  {acao:'pdf',valor:'20'},{acao:'pdf',valor:0},{acao:'reimpressao',valor:10001},
  {acao:'amostra',valor:2},{acao:'png',ativo:2},{acao:'png',ativo:true},{acao:'png',valor:null},
  {acao:'png',ativo:undefined},{acao:'png',origem:undefined}
 ]){
  const {pontos}=await enviar(campos);
  assert.deepEqual(pontos,[],JSON.stringify(campos));
 }
});

test('Indisponibilidade do Analytics Engine não expõe detalhes internos',async()=>{
 for(const env of [{},{USO:{writeDataPoint(){throw Error('Detalhe interno')}}}]){
  const {resposta}=await enviar({acao:'png'},{env});
  assert.equal(resposta.status,503);assert.doesNotMatch(await resposta.text(),/Detalhe interno/);
 }
});

test('O coletor aceita as mensagens reais do editor, inclusive quando a primeira ação do dia é um kit',async()=>{
 const dados=new Map(),envios=[];
 const contexto={
  location:{origin:site},navigator:{onLine:true,userAgent:'iPad'},URL,
  document:{visibilityState:'visible',referrer:'https://github.com/privado',addEventListener(){},removeEventListener(){}},
  localStorage:{getItem:k=>dados.get(k)??null,setItem:(k,v)=>dados.set(k,v),removeItem:k=>dados.delete(k)},
  fetch:async(path,init)=>{envios.push({path,init})}
 };
 vm.runInNewContext(fs.readFileSync('dist/uso.js','utf8'),contexto);
 contexto.GeradorUso.acao('kit',3);
 contexto.GeradorUso.acao('pdf',19);
 const nomes='png zip svg recorte foto_editada qr barras planilha numeracao datas custos simulacao prova molde rotulo encaixe galeria extras formas revisao calibracao figurinha moldura planilha_ajuste modelo_favorito projeto backup'.split(' ');
 for(const nome of nomes)contexto.GeradorUso.acao(nome);
 const eventos=[];
 for(const {path,init} of envios){
  const {pontos,resposta}=await enviar({},{url:site+path,raw:init.body,headers:init.headers,method:init.method});
  assert.equal(resposta.status,204,init.body);
  assert.equal(pontos.length,1);
  eventos.push(pontos[0]);
 }
 assert.deepEqual(eventos.map(p=>p.blobs[5]),['visita','kit','pdf',...nomes]);
 assert.ok(eventos.every(p=>p.blobs[1]==='tablet'&&p.blobs[2]==='github'));
 assert.deepEqual(eventos[1].doubles,[0,1,1,0,0,1]);
 assert.deepEqual(eventos[2].doubles,[0,0,1,1,19,0]);
 assert.ok(eventos.slice(3).every(p=>p.doubles.join()==='0,0,1,0,0,0'));
});
