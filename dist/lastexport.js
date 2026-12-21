'use strict';
// A sessão identifica o projeto, mesmo quando uma exportação termina depois de abrir outro.
const LastExport=(()=>{
 const lifetime=120000;
 let generation=0,last=null,panel=null;
 const session=()=>generation;
 function release(expired=false){
  if(last){
   clearTimeout(last.timeout);
   if(last.url)URL.revokeObjectURL(last.url);
   last=null;
  }
  $('lastExport').hidden=true;
  if(panel){
   const {box,dispose}=panel;
   const visible=box.isConnected&&$('dialog').open;
   dispose();
   if(visible){
    if(expired){
     const message=document.createElement('p');
     message.setAttribute('role','status');
     message.textContent='A cópia temporária expirou. Gere o arquivo de novo para usar estas opções.';
     $('body').append(message);$('close').focus();
    }else $('dialog').close();
   }
  }
 }
 function clear(){generation++;release()}
 window.addEventListener('pagehide',clear);
 function current(){
  if(last&&Date.now()>=last.expires)release(true);
  return last;
 }
 function remember(blob,name,ticket){
  if(ticket!==generation||!(blob instanceof Blob)||!blob.size||typeof name!=='string'||/[/\\\0\r\n]/.test(name))return false;
  const pdf=blob.type==='application/pdf'&&/\.pdf$/i.test(name);
  if(!pdf&&!(blob.type==='image/png'&&/\.png$/i.test(name)))return false;
  release();
  last={blob,name,pdf,expires:Date.now()+lifetime,timeout:setTimeout(()=>release(true),lifetime)};
  $('lastExport').hidden=false;
  return true;
 }
 function shareData(item){
  try{
   if(typeof navigator.share!=='function'||typeof navigator.canShare!=='function')return;
   const file=new File([item.blob],item.name,{type:item.blob.type});
   const data={files:[file]};
   if(navigator.canShare(data))return data;
  }catch{} // A cópia local continua disponível quando o aparelho não oferece compartilhamento.
 }
 function fileSize(bytes){
  if(bytes<1024)return bytes+' B';
  const mb=bytes>=1048576;
  return (bytes/(mb?1048576:1024)).toLocaleString('pt-BR',{maximumFractionDigits:1})+(mb?' MB':' KB');
 }
 async function share(item){
  const data=shareData(item);
  if(!data){
   $('lastShare').hidden=true;
   txt('lastNotice','Este navegador não permite compartilhar o arquivo. Use Baixar novamente.');
   return;
  }
  item.sharing=true;$('lastShare').disabled=true;
  let message;
  try{
   // O toque deve chegar diretamente ao seletor do aparelho.
   await navigator.share(data);
   message='Arquivo entregue ao compartilhamento do aparelho.';
  }catch(e){
   message=e?.name==='AbortError'?'Compartilhamento cancelado.':
    'Não foi possível compartilhar. Baixe o arquivo e abra pelo aparelho.';
  }finally{
   item.sharing=false;
   if(current()===item&&panel?.box.isConnected&&$('dialog').open){
    $('lastShare').disabled=false;
    txt('lastNotice',message);
   }
  }
 }
 function open(){
  if($('dialog').open)return false;
  panel?.dispose();
  const item=current();
  if(!item){notify('Gere um PDF ou PNG para acessar as opções por dois minutos.');return false}
  modal('Último PDF ou PNG','<div id="lastPanel">'+
   '<div class="lastDetails"><strong id="lastName"></strong><p id="lastSize"></p></div>'+
   '<p>Esta cópia fica disponível por mais <strong id="lastTime" role="timer"></strong> nesta aba. Edições posteriores ficam de fora.</p>'+
   '<button class="primary" id="lastSave" type="button">Baixar novamente</button>'+
   '<a class="outline" id="lastOpen" target="_blank" rel="noopener noreferrer" hidden>Abrir PDF</a>'+
   '<button class="outline" id="lastShare" type="button" hidden>Compartilhar</button>'+
   '<p role="status" id="lastNotice"></p></div>');
  const box=$('lastPanel'),link=$('lastOpen'),send=$('lastShare'),dialog=$('dialog');
  txt('lastName',item.name);
  txt('lastSize',(item.pdf?'PDF':'PNG')+' · '+fileSize(item.blob.size));
  const active=()=>current()===item&&box.isConnected&&dialog.open;
  $('lastSave').onclick=()=>{
   if(!active())return;
   try{download(item.blob,item.name);txt('lastNotice','Download solicitado. Confira os arquivos baixados no aparelho.')}
   catch{txt('lastNotice','Não foi possível baixar. Confira as permissões do navegador.')}
  };
  if(item.pdf){
   try{
    item.url??=URL.createObjectURL(item.blob);
    link.href=item.url;link.hidden=false;
    link.onclick=event=>{if(!active())event.preventDefault()};
   }catch{} // O download e o compartilhamento são independentes da visualização.
  }
  send.hidden=!shareData(item);
  send.disabled=!!item.sharing;
  send.onclick=()=>{if(active()&&!send.hidden&&!item.sharing)return share(item)};
  function tick(){
   if(!active())return;
   const seconds=Math.ceil((item.expires-Date.now())/1000);
   txt('lastTime',Math.floor(seconds/60)+' min '+String(seconds%60).padStart(2,'0')+' s');
  }
  const timer=setInterval(tick,1000);
  // O evento close da janela compartilhada pode chegar após a próxima abertura.
  function closed(){if(!dialog.open||!box.isConnected)dispose()}
  function dispose(){
   clearInterval(timer);
   dialog.removeEventListener('close',closed);
   link.removeAttribute('href');box.remove();
   if(panel?.box===box)panel=null;
  }
  panel={box,dispose};
  dialog.addEventListener('close',closed);
  tick();
  return true;
 }
 return {session,remember,clear,open};
})();
