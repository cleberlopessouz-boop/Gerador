'use strict';
const scope=self.registration.scope;
const prefix='matriz-v3:'+scope+':';
const version=prefix+'__RELEASE__';
const files=__FILES__;
// A Cloudflare redireciona index.html para a pasta. Navegações precisam da resposta direta.
const assetURL=file=>file==='index.html'?scope:new URL(file,scope).href;
self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
  const cache=await caches.open(version);
  await cache.addAll(files.map(file=>new Request(assetURL(file),{cache:'reload'})));
  await self.skipWaiting();
 })());
});
self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{
  for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==version)await caches.delete(key);
  await self.clients.claim();
 })());
});
self.addEventListener('fetch',event=>{
 const request=event.request;
 if(request.method!=='GET'||!request.url.startsWith(scope))return;
 const url=new URL(request.url);
 url.search='';url.hash='';
 const file=url.href.slice(scope.length);
 if(file!==''&&!files.includes(file))return;
 event.respondWith((async()=>{
  const cache=await caches.open(version);
  return await cache.match(assetURL(file))||fetch(request);
 })());
});
