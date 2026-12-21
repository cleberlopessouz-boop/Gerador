'use strict';
// O primeiro acesso só é solicitado pela biblioteca depois da busca pelos rascunhos.
const Welcome=(()=>{
  let seen=false;
  const preference=()=>'matriz.inicio:'+(location.protocol==='file:'?location.pathname:new URL('.',location.href).pathname);
  const icon=name=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[name]+'"/></svg>';
  const choices=[
    ['photos','image','Usar minhas imagens','Fotos, logos ou ilustrações'],
    ['openData','table','Importar planilha','Excel, CSV ou uma lista colada'],
    ['openSeries','numbers','Numerar ou criar datas','De 001 a 050, dias da semana ou meses'],
    ['new','pen','Começar do zero','Adicione textos, imagens e códigos']
  ];
  function option([dest,key,title,copy]){
    return '<button data-start="'+dest+'"><span class="wc-icon">'+icon(key)+'</span>'+
      '<span><strong>'+title+'</strong><small>'+copy+'</small></span></button>';
  }
  // Prepare todas as fotos antes de abrir um projeto. Cancelar preserva a edição atual.
  async function fromPhotos(files,progress){
    if(!files.length||files.length>12)throw Error('Escolha de 1 a 12 imagens por projeto.');
    const p=blankProject();
    Object.assign(p,{shape:'rect',radius:0,mx:5,my:5,gx:2,gy:2,arts:[]});
    for(const [i,file] of files.entries()){
      if(!progress(i+1))return null;
      const {a,im}=await readPiece(file);
      if(!i){
        p.name=files.length===1?artName(a).trim().slice(0,60)||'Minha imagem':'Minhas imagens';
        const q=50/Math.max(im.width,im.height);
        p.w=bounded('w',Math.max(10,im.width*q));p.h=bounded('h',Math.max(10,im.height*q));
      }
      p.arts.push(a);
      if(projectWeight(p.arts)>60000000)throw Error('O projeto ficou muito grande. Escolha menos imagens.');
    }
    const count=layout(p).per;
    p.arts.forEach((a,i)=>a.qty=portion(count,p.arts.length,i));
    return readSaved({matriz:3,project:p});
  }
  function open(choosePhotos=false){
    if(document.querySelector('dialog[open]'))return false;
    if(busy||importing){notify('Aguarde a operação terminar.');return false}
    const demo=!$('startHere').hidden;
    const d=document.createElement('dialog');
    d.id='welcomeDialog';
    d.setAttribute('aria-labelledby','welcomeTitle');
    d.setAttribute('aria-describedby','welcomeIntro');
    d.innerHTML=
      '<div class="wc-heading"><h2 id="welcomeTitle">Por onde quer começar?</h2>'+
      '<button data-start="close" aria-label="Fechar e voltar ao editor">'+icon('close')+'</button></div>'+
      '<p id="welcomeIntro">Monte sua folha de etiquetas e baixe o PDF para imprimir.</p>'+
      '<button class="wc-feature" data-start="openModels" autofocus>'+
        '<span><strong>Escolher um modelo '+icon('next')+'</strong>'+
        '<small>Personalize etiquetas, adesivos, cartões e kits de festa.</small></span>'+
        '<span class="wc-samples" aria-hidden="true"></span></button>'+
      '<div class="wc-choices">'+choices.map(option).join('')+'</div>'+
      '<div class="wc-existing"><button data-start="library">'+icon('collection')+'Meus projetos</button>'+
        '<button data-start="open">'+icon('folder')+'Abrir arquivo</button>'+
        '<button data-start="editor">'+(demo?'Explorar o exemplo':'Voltar ao editor')+icon('next')+'</button></div>'+
      (globalThis.GeradorUso?'<button class="wc-privacy" data-start="usageSettings">Privacidade e estatísticas de uso</button>':'')+
      '<input type="file" multiple hidden><p class="wc-notice" role="status"></p>';
    const input=d.querySelector('input'),message=d.querySelector('[role=status]');
    const buttons=d.querySelectorAll('[data-start]');
    input.accept=$('upload').accept;
    let reading=false,committing=false;
    function status(text,problem=false){
      message.textContent=text;
      message.classList.toggle('wc-error',problem);
      if(problem)message.scrollIntoView({block:'nearest'});
    }
    input.onchange=async()=>{
      const files=Array.from(input.files);input.value='';
      if(!d.open||!files.length||reading)return;
      reading=true;
      for(const b of buttons)b.disabled=b.dataset.start!=='close';
      try{
        const p=await fromPhotos(files,n=>{
          if(!d.open)return false;
          status('Abrindo imagem '+n+' de '+files.length+'…');
          return true;
        });
        if(!p||!d.open)return;
        committing=true;d.querySelector('[data-start="close"]').disabled=true;
        status('Preparando a folha…');
        if(await Library.start(p)){
          globalThis.GeradorUso?.acao('projeto');
          d.close();
          if($('autoStatus').dataset.state!=='error')
            notify('Imagens prontas. Em Formato, ajuste as medidas da etiqueta.');
        }else status('O projeto anterior continua aberto.');
      }catch(e){
        status(e.message||'Não foi possível abrir estas imagens. Tente PNG, JPG ou WebP.',true);
      }finally{
        reading=committing=false;
        for(const b of buttons)b.disabled=false;
      }
    };
    for(const button of buttons)button.onclick=()=>{
      const dest=button.dataset.start;
      if(committing||reading&&dest!=='close')return;
      if(dest==='photos')return input.click();
      if(dest==='openSeries'&&!ready())return status('Aguarde o carregamento da arte e tente novamente.',true);
      // Feche antes de abrir outra janela. O clique síncrono preserva o seletor de arquivos no celular.
      d.close();
      if(dest!=='editor'&&dest!=='close')$(dest).click();
    };
    d.oncancel=e=>{if(committing)e.preventDefault()};
    d.onclose=()=>d.remove();
    if(document.activeElement===$('welcomeMenu'))$('menu').focus({preventScroll:true});
    document.body.append(d);d.showModal();
    seen=true;
    try{localStorage.setItem(preference(),'1')}catch{}
    fontsLoaded.then(()=>{
      if(!d.open)return;
      const samples=d.querySelector('.wc-samples');
      try{samples.append(...Templates.featured())}catch{samples.hidden=true}
    });
    if(choosePhotos)input.click();
    return true;
  }
  function firstVisit(){
    if(seen||busy||importing||$('startHere').hidden||!$('options').hidden)return false;
    if(document.activeElement&&document.activeElement!==document.body)return false;
    try{if(localStorage.getItem(preference())==='1')return false}catch{}
    return open();
  }
  return {open,firstVisit};
})();
