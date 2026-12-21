'use strict';
// O nome muda com o conteúdo. O navegador ativa a atualização quando as abas antigas fecham.
const prefix='matriz-v3:'+self.registration.scope+':';
const version=prefix+'__RELEASE__';
const files=__FILES__;
const index=new URL('index.html',self.registration.scope).href;
self.addEventListener('install',event=>{
 event.waitUntil(caches.open(version).then(cache=>cache.addAll(
  files.map(file=>new Request(new URL(file,self.registration.scope),{cache:'reload'}))
 )));
});
self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{
  for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==version)await caches.delete(key);
  await self.clients.claim();
 })());
});
self.addEventListener('fetch',event=>{
 const request=event.request;
 if(request.method!=='GET'||!request.url.startsWith(self.registration.scope))return;
 const url=new URL(request.url);
 url.search='';url.hash='';
 const file=url.href.slice(self.registration.scope.length);
 if(file!==''&&!files.includes(file))return;
 event.respondWith((async()=>{
  const cache=await caches.open(version);
  return await cache.match(file?url.href:index)||fetch(request);
 })());
});
