'use strict';
// Contadores opcionais da edição web. Nenhum identificador, fila ou reenvio.
globalThis.GeradorUso=(()=>{
 const site='https://gerador.cleber-lopes-souz.workers.dev';
 const escolha='matriz.uso',ultimoDia='matriz.uso.dia';
 const ferramentas=new Set([
  'pdf','amostra','reimpressao','png','zip','svg','recorte','foto_editada','qr','barras',
  'kit','modelo','planilha','numeracao','datas','custos','simulacao','prova','molde','rotulo',
  'encaixe','galeria','extras','formas','revisao','calibracao','figurinha','moldura',
  'planilha_ajuste','modelo_favorito','projeto','backup'
 ]);
 let testado=false,bloqueado=false,calendario;
 function disponivel(){
  try{
   if(location.origin!==site||navigator.globalPrivacyControl||
    [navigator.doNotTrack,navigator.msDoNotTrack,globalThis.doNotTrack].some(v=>/^(1|yes)$/i.test(v)))return false;
   // Alguns modos privados permitem ler, mas recusam a gravação da preferência.
   if(!testado){
    const chave=escolha+'.teste';
    localStorage.setItem(chave,'1');
    testado=localStorage.getItem(chave)==='1';
    localStorage.removeItem(chave);
   }
   return testado;
  }catch{return false}
 }
 function habilitado(){
  try{
   return !bloqueado&&disponivel()&&[null,'1'].includes(localStorage.getItem(escolha));
  }catch{return false}
 }
 function permitir(valor){
  if(typeof valor!=='boolean')return false;
  if(!valor)bloqueado=true; // Respeite a recusa nesta aba mesmo se o armazenamento falhar.
  try{
   if(!disponivel())return false;
   const opcao=valor?'1':'0';
   localStorage.setItem(escolha,opcao);
   if(localStorage.getItem(escolha)!==opcao)return false;
   bloqueado=false;return true;
  }catch{return false}
 }
 function origem(){
  if(!document.referrer)return 'direto';
  try{
   const url=new URL(document.referrer);
   if(url.origin===site)return 'interno';
   const host=url.hostname;
   if(/(^|\.)github\.com$/.test(host))return 'github';
   if(/(^|\.)(google\.com(\.br)?|google\.pt|bing\.com|duckduckgo\.com|search\.yahoo\.com)$/.test(host))return 'busca';
   if(/(^|\.)((facebook|instagram|linkedin|pinterest|whatsapp|twitter|x|youtube|tiktok)\.com|t\.co|wa\.me|t\.me)$/.test(host))return 'social';
  }catch{}
  return 'outro';
 }
 function dispositivo(){
  const ua=navigator.userAgent||'';
  if(/iPad|Tablet|Android(?!.*Mobile)/i.test(ua)||(/Macintosh/i.test(ua)&&navigator.maxTouchPoints>1))return 'tablet';
  return /Mobile|iPhone|iPod/i.test(ua)||navigator.userAgentData?.mobile?'celular':'computador';
 }
 function primeiraAcao(){
  calendario??=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'});
  const hoje=calendario.format(new Date());
  if(localStorage.getItem(ultimoDia)===hoje)return 0;
  localStorage.setItem(ultimoDia,hoje);
  return 1;
 }
 function enviar(acao,valor){
  if(!navigator.onLine||!habilitado())return;
  const ativo=acao==='visita'?0:primeiraAcao();
  const body=JSON.stringify({acao,valor,ativo,dispositivo:dispositivo(),origem:origem()});
  fetch('/api/uso',{method:'POST',headers:{'Content-Type':'application/json'},body,
   mode:'same-origin',cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'origin',keepalive:true
  }).catch(()=>{});
 }
 function acao(tipo,numero){
  try{
   if(!ferramentas.has(tipo)||!navigator.onLine||!habilitado()||document.prerendering)return;
   let valor=0;
   if(tipo==='kit'||tipo==='modelo'){
    if(!Number.isInteger(numero)||numero<0||numero>(tipo==='kit'?7:19))return;
    valor=numero;
   }else if(tipo==='pdf'||tipo==='amostra'||tipo==='reimpressao'){
    if(!Number.isInteger(numero)||numero<1||numero>(tipo==='amostra'?1:10000))return;
    valor=numero;
   }
   // A trava só protege a data da primeira ação entre abas, sem esperar pela rede.
   if(navigator.locks?.request)navigator.locks.request(ultimoDia,()=>enviar(tipo,valor)).catch(()=>{});
   else enviar(tipo,valor);
  }catch{} // A edição independe da coleta.
 }
 function visita(){
  try{
   if(!document.prerendering&&document.visibilityState==='visible'){
    document.removeEventListener('prerenderingchange',visita);
    document.removeEventListener('visibilitychange',visita);
    enviar('visita',0);
   }
  }catch{}
 }
 try{
  if(location.origin===site&&navigator.onLine&&habilitado()){
   document.addEventListener('prerenderingchange',visita);
   document.addEventListener('visibilitychange',visita);
   visita();
  }
 }catch{}
 return Object.freeze({acao,disponivel,habilitado,permitir});
})();
