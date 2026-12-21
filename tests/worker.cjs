'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const worker=fs.readFileSync('tools/worker.js','utf8')
 .replace('__INTEGRITY__',JSON.stringify({'app.js':'sha256-abc','index.html':'sha256-def'}))
 .replace('__FILES__',JSON.stringify(['app.js','index.html']))
 .replace('__RELEASE__','nova');

function simulate(scope,fail=false){
 let attempts=0;
 const handlers={},events=[],entries=new Map(),prefix='matriz-v3:'+scope+':';
 const keys=new Set([prefix+'antiga','matriz-v3:https://exemplo.test/outra/:ativa','outro-app']);
 const cache={
  async addAll(requests){
   attempts++;
   for(const {url,integrity,cache} of requests){
    assert.equal(integrity,url===scope?'sha256-def':'sha256-abc');
    assert.equal(cache,'reload');
   }
   if(fail==='mixed'&&attempts===1)throw Error('Arquivo de outra versão');
   if(fail===true)throw Error('Sem conexão');
   for(const {url} of requests){
    // Na Cloudflare, /index.html redireciona para a pasta.
    entries.set(url,{url,redirected:url.endsWith('/index.html')});
   }
   events.push('cache');
  },
  async match(url){return entries.get(url)}
 };
 vm.runInNewContext(worker,{
  Request,URL,setTimeout:fn=>fn(),
  self:{registration:{scope},addEventListener:(type,fn)=>{handlers[type]=fn},
   skipWaiting:async()=>{events.push('skipWaiting')},
   clients:{claim:async()=>{events.push('claim')}}},
  caches:{open:async key=>{keys.add(key);return cache},keys:async()=>[...keys],delete:async key=>keys.delete(key)},
  fetch:()=>assert.fail('Uma nova visita deve funcionar sem rede')
 });
 function dispatch(type,request){
  let result;
  const set=promise=>{result=promise};
  handlers[type]({request,waitUntil:set,respondWith:set});
  return result;
 }
 return {dispatch,events,keys,prefix,get attempts(){return attempts}};
}

for(const scope of ['https://exemplo.test/','https://exemplo.test/gerador/']){
 test('A segunda visita usa o HTML sem redirecionamento, mesmo offline em '+scope,async()=>{
  const {dispatch,events,keys,prefix}=simulate(scope);
  await dispatch('install');
  await dispatch('activate');
  for(const path of ['','?origem=atalho','index.html','index.html?rev=2']){
   const response=await dispatch('fetch',new Request(scope+path));
   assert.equal(response.redirected,false);
   assert.equal(response.url,scope);
  }
  const script=await dispatch('fetch',new Request(scope+'app.js?v=2'));
  assert.equal(script.url,scope+'app.js');
  assert.equal(dispatch('fetch',new Request(scope+'fora.js')),undefined);
  assert.deepEqual(events,['cache','skipWaiting','claim']);
  assert.deepEqual(keys,new Set([prefix+'nova','matriz-v3:https://exemplo.test/outra/:ativa','outro-app']));
 });
}

test('Uma falha de instalação preserva a versão anterior',async()=>{
 const {dispatch,events,keys,prefix}=simulate('https://exemplo.test/',true);
 await assert.rejects(dispatch('install'),/Sem conexão/);
 assert.ok(keys.has(prefix+'antiga'));
 assert.deepEqual(events,[]);
});

test('O cache tenta de novo sem ativar componentes de versões diferentes',async()=>{
 const run=simulate('https://exemplo.test/','mixed');
 await run.dispatch('install');
 assert.equal(run.attempts,2);
 assert.deepEqual(run.events,['cache','skipWaiting']);
});
