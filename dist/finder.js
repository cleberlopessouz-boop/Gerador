'use strict';
const Finder=(()=>{
  const areas={menu:'Menu do projeto',top:'Barra superior',image:'Imagens',layers:'Camadas',
    shape:'Formato',paper:'Folha',cut:'Corte'};
  // Só janelas de consulta ou configuração recebem cliques. Comandos como baixar,
  // mudar o tema ou adicionar camadas precisam de uma segunda ação da pessoa.
  const tools=[
    ['Criar com um modelo','menu','Modelos prontos','modelsMenu','categoria começar etiquetas prontas exemplo','open'],
    ['Importar planilha ou lista','image','Planilha','openData','excel csv xls xlsx tabela mala direta nomes colar dados variados registros ordenar','open'],
    ['Numerar ou gerar datas','menu','Números e datas','seriesMenu','numeração sequencial série sequência contador calendários dias meses cópias','open'],
    ['Remover fundo da imagem','image','Recorte com IA e borracha','eraseImage','tirar apagar recortar foto fundo transparente branco limpar','open'],
    ['Calcular custos','cut','Calcular custos','costOpen','preço valor gasto tinta custo orçamento pedido quanto custa por etiqueta folha comparar pacotes compra','open'],
    ['Calibrar a impressora','cut','Calibrar impressora','calibration','alinhar folha acertar impressão torta desalinhada ajustar posição corrigir deslocamento margem'],
    ['Reimprimir etiquetas','cut','Reimprimir etiquetas','reprintOpen','imprimir de novo novamente repetir impressão segunda via reposição','open'],
    ['Testar uma etiqueta','cut','Testar uma etiqueta','samplePrint','prova impressão individual imprimir única arte registro amostra real pdf teste','open'],
    ['Salvar cópia do projeto','menu','Baixar cópia do projeto','save2','salvamento guardar arquivo editável exportar json compartilhar'],
    ['Usar offline','menu','Usar offline','offlineHelp','uso sem internet instalar celular aplicativo tela inicial desconectado baixar atualizar','open'],
    ['Organizar camadas','layers','Como usar as camadas','ly-tips','sobrepor mover ordenar esconder alinhamento alinhar travar copiar logo camadas'],
    ['Adicionar texto','layers','Texto','ly-new','escrever letras frase nome fonte curva curvado arco negrito sombra contorno contraste'],
    ['Encaixar na lista toda','layers','Encaixar na lista toda','ly-fit-list','corte texto registro planilha ajustar área segura turma nome variável','open'],
    ['Colar várias linhas de texto','layers','Colar várias linhas','ly-paste','endereço destinatário remetente parágrafo múltiplos textos','open'],
    ['Adicionar formas','layers','Formas','ly-shapes','retângulo círculo oval quadrado coração estrela faixa geometria fundo cor contorno','open'],
    ['Adicionar imagem por cima','layers','Imagem','ly-upload','sobrepor logotipo logo marca d água foto'],
    ['Criar QR Code','layers','QR Code','ly-qr','qrcode código qr link endereço wifi wi fi whatsapp site contato','open'],
    ['Criar código de barras','layers','Barras','ly-barcode','ean ean13 code 128 code128 produto','open'],
    ['Adicionar foto','image','Imagem','quickPhoto','importar inserir carregar arquivo imagem galeria'],
    ['Trocar imagem','image','Trocar','swap','substituir foto manter ajustes'],
    ['Ajustar imagem','image','Ajustar','cropping','enquadrar enquadramento girar rotação tamanho posição escala inverter preencher centralizar'],
    ['Editar imagem','image','Editar imagem','editImage','brilho contraste saturação nitidez efeitos foto sombra','open'],
    ['Copiar ajustes de imagem','image','Copiar ajustes','copyStyle','replicar configurações estilo foto','open'],
    ['Repetir artes por folha','image','Ordem das etiquetas','artOrder','intercalar agrupar misturar distribuir repetir combinação folhas iguais'],
    ['Aproveitar espaços','image','Ordem das etiquetas → Aproveitar espaços','packAuto','folha mista espaço vazio branco livre economizar economia papel encaixe encaixar automático compactar organizar kit festa'],
    ['Cópias extras','image','Cópias extras','fillOpen','folha mista preencher completar sobras aproveitar espaço livre vazio adicionar mais etiquetas quantidades sugerir sugestão sugestões','open'],
    ['Conferir lista em galeria','image','Ver etiquetas','reviewLabels','registros planilha prévia verificar nomes só com avisos','open'],
    ['Exportar lista em CSV','image','Exportar CSV','batchExport','baixar dados excel planilha registros','open'],
    ['Alterar tamanho da etiqueta','shape','Formato da etiqueta','shapeSize','formato medida diâmetro largura altura redonda circular retangular oval mm'],
    ['Aumentar tamanho da etiqueta','shape','Aumentar tamanho da etiqueta','growShape','almentar ampliar reduzir diminuir redimensionar máximo deslizar controle deslizante tamanho automático maior caber folha duas cópias','open'],
    ['Medir pote ou garrafa','shape','Medir pote ou garrafa','wrapOpen','rótulo embalagem cilíndrica frasco diâmetro circunferência volta emenda sobrepor cm baixar molde teste régua','open'],
    ['Último PDF ou PNG','menu','Último PDF ou PNG','lastExport','compartilhar enviar arquivo abrir baixar novamente download recuperar reabrir último','open'],
    ['Escolher cor de fundo','shape','Escolher cor','paletteOpen','cores mudar fundo etiqueta paleta conta gotas','open'],
    ['Adicionar moldura','shape','Molduras','framesOpen','borda desenho decorar enfeite','open'],
    ['Criar figurinha','shape','Figurinha','stickerToggle','adesivo sticker recorte contorno borda branca'],
    ['Editar quantidades','shape','Quantidades','counts','quantidade cópias imagem etiqueta repetir'],
    ['Usar gabarito de folha','paper','Gabaritos de folha','presetOpen','modelo etiqueta adesiva marca código papel template','open'],
    ['Reaproveitar folha usada','paper','Posições da primeira folha','firstCell','reutilizar pular espaços posições já usadas começar meio etiquetas faltando','open'],
    ['Mudar ordem de impressão','paper','Ordem na folha','printFlow','cortar empilhar linhas colunas sequência'],
    ['Definir tamanho do papel','paper','Papel','size','folha a3 a4 a5 carta personalizado paisagem retrato orientação'],
    ['Ajustar margens','paper','Margens mínimas','margins','margem laterais topo base espaço bordas folha'],
    ['Espaçar etiquetas','paper','Distribuição','gridHint','espaçamento distância intervalo linhas colunas grade manual automática folha'],
    ['Misturar tamanhos na folha','paper','Folha mista','mixed','artes vários formatos diferentes juntas'],
    ['Aproveitar melhor a folha','paper','Distribuição → Comparar','compare','quantas cabem encaixes distribuição economizar espaço calcular otimizar alternativas lado a lado','open'],
    ['Verificar impressão','cut','Antes de imprimir','preflight','qualidade nitidez resolução dpi ppp pixelada borrada revisão avisos','open'],
    ['Corrigir pela prova','cut','Calibrar impressora → Corrigir pela prova','adjustByProof','medir teste alinhamento régua','open'],
    ['Guardar perfil de impressora','cut','Perfis de impressão','printerProfiles','exportar importar salvar ajustes calibração'],
    ['Testar sem gastar tinta nas imagens','cut','Só contornos','economy','modo econômico prova impressão teste rascunho'],
    ['Espelhar impressão','cut','Impressão espelhada','mirror','transferência transfer inverter folha sublimação'],
    ['Evitar bordas brancas','cut','Acabamento → Sangria','r-bleed','estender fundo margem sangria corte'],
    ['Proteger o texto do corte','cut','Acabamento → Área segura','r-safe','segurança evitar cortar letras área segura'],
    ['Marcar linhas de corte','cut','Linha de corte','[data-key=guide]','contorno marca recortar guia tesoura tracejada'],
    ['Escolher páginas do PDF','cut','Escolher páginas do PDF','rangeOpen','intervalo imprimir parte algumas folhas','open'],
    ['Baixar PDF para imprimir','top','Baixar PDF','pdf','impressão exportar salvar documento arquivo'],
    ['Exportar PNG','menu','Exportar PNG','pngMenu','baixar imagem individual fundo transparente zip','open'],
    ['Exportar SVG','menu','Exportar SVG','svgMenu','baixar vetor vetorial corte','open'],
    ['Simular aplicação','menu','Simular aplicação','previewMenu','ver produto mockup prévia','open'],
    ['Criar kit de festa','menu','Kit de festa','partyMenu','aniversário lembrancinha foto','open'],
    ['Personalizar kit de festa','image','Personalizar kit','partyEdit','nome idade mudar trocar meses mesversário aniversariante ocultar anos bebê','open'],
    ['Localizar e substituir','menu','Localizar e substituir','replaceMenu','buscar encontrar trocar palavra nome texto','open'],
    ['Meus projetos e backups','menu','Meus projetos','libraryMenu','biblioteca favoritos recentes duplicar salvar automático backup parcial restaurar recuperar excluídos lixeira','open'],
    ['Usar favorito como modelo','menu','Meus projetos → Usar como modelo','libraryMenu','estrela pedido medidas','open'],
    ['Abrir projeto salvo','menu','Abrir projeto','open','importar arquivo matriz json carregar'],
    ['Renomear projeto','menu','Renomear projeto','rename','mudar nome título','open'],
    ['Começar em branco','menu','Novo projeto','new','criar zero limpar'],
    ['Alternar tema claro ou escuro','menu','Modo claro ou escuro','themeMenu','modo noturno dark escurecer'],
    ['Consultar a licença','menu','Uso não comercial','licenseInfo','regras gratuito vender permitido','open'],
    ['Como usar o Gerador','menu','Como usar','help','ajuda tutorial instruções aprender','open']
  ];
  const words=text=>text.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').match(/[a-z0-9]+/g)||[];
  const index=tools.map(([name,area,label,id,aliases,action])=>{
    const path=areas[area]+' → '+label;
    return {name,area,path,id,action,title:words(name),terms:words(path+' '+aliases)};
  });
  const skip=new Set(words('a o as os um uma de do da dos das e em no na nos nas meu minha meus minhas pra para com eu quero como posso faço onde fica'));
  function find(query){
    const parts=words(query).filter(word=>!skip.has(word));
    const score=(tokens,q)=>tokens.includes(q)?2:
      tokens.some(t=>t.startsWith(q)||q===t+'s')?1:0;
    const matches=[];
    for(const tool of index){
      let rank=0;
      for(const q of parts){
        const weight=score(tool.title,q)*3||score(tool.terms,q);
        if(!weight){rank=-1;break}
        rank+=weight;
      }
      if(rank>=0)matches.push({tool,rank});
    }
    return matches.sort((a,b)=>b.rank-a.rank).map(item=>item.tool);
  }
  function point(target){
    if(target.tagName==='DETAILS'){
      target.open=true;
      target=target.querySelector('summary');
    }
    if(target.tabIndex<0)target.tabIndex=-1;
    target.classList.add('finder-target');
    target.addEventListener('blur',()=>target.classList.remove('finder-target'),{once:true});
    target.focus({preventScroll:true});
    target.scrollIntoView({block:'center',inline:'nearest'});
  }
  function visit({area,path,id,action}){
    if(id==='compare'&&s.mixed)id='packOpen';
    if((id==='packAuto'||id==='fillOpen')&&!s.mixed){
      changeTab('paper');
      if(s.batch){
        point($('mixedGroup'));
        notify('Folha mista exige um projeto sem lista de etiquetas.');
      }else{
        point($('mixed'));
        notify('Ative Folha mista. Depois, vá a '+path+'.');
      }
      return;
    }
    const panel=area!=='menu'&&area!=='top';
    if(panel)changeTab(area);
    if(area==='top'&&typeof MobileEditor!=='undefined')MobileEditor.showFiles();
    const target=id.startsWith('[')?document.querySelector(id):$(id);
    if(area==='menu'&&!action&&$('options').hidden)$('menu').click();
    if(!target||target.disabled||(area!=='menu'&&target.closest('[hidden]'))){
      if(panel)point(document.querySelector('[data-tab="'+area+'"]'));
      const hint=id==='reviewLabels'||id==='batchExport'?'Primeiro, importe uma planilha ou crie uma série.':
        id==='ly-fit-list'?'Selecione um texto ligado à lista e deixe a camada visível e destravada.':
        id==='partyEdit'?'Abra um kit de festa com nome e idade do modelo ou crie um em Imagens.':
        id==='rangeOpen'?'Disponível quando o PDF tem mais de uma página.':
        id==='copyStyle'?'Adicione outra imagem para copiar os ajustes.':'Indisponível na configuração atual.';
      notify(path+'. '+hint);
      return;
    }
    if(action==='open'){
      const button=id==='preflight'?target.querySelector('button'):target;
      if(panel)point(button);
      button.click();
    }else point(target);
  }
  function init(){
    const dialog=document.createElement('dialog');
    dialog.id='finderDialog';
    dialog.setAttribute('aria-labelledby','finderTitle');
    dialog.innerHTML='<div class="title"><h2 id="finderTitle">Buscar ferramentas</h2><kbd>Ctrl+K / ⌘+K</kbd>'+
      '<button id="finderClose" aria-label="Fechar busca">×</button></div>'+
      '<input id="finderQuery" type="search" autofocus autocomplete="off" spellcheck="false" maxlength="100" '+
      'aria-label="O que você quer fazer?" aria-controls="finderResults" placeholder="Ex.: preço, Excel, tirar fundo">'+
      '<p id="finderStatus" role="status"></p><div id="finderResults" role="group" aria-label="Ferramentas"></div>';
    document.body.append(dialog);
    const input=$('finderQuery'),results=$('finderResults'),entry=$('finderMenu');
    function render(){
      const matches=find(input.value);
      $('finderStatus').textContent=!input.value.trim()?'Escolha uma ferramenta ou busque pelo que deseja fazer.':
        !matches.length?'Sem resultados. Tente “fundo”, “salvar” ou “alinhar folha”.':
        matches.length===1?'1 ferramenta encontrada':matches.length+' ferramentas encontradas';
      results.replaceChildren();
      for(const tool of matches){
        const item=document.createElement('button'),title=document.createElement('strong'),path=document.createElement('small');
        title.textContent=tool.name;path.textContent=tool.id==='compare'&&s.mixed?'Folha → Comparar encaixes':tool.path;
        item.append(title,path);
        item.onclick=e=>{
          // Não deixe o clique inicial fechar o menu que acabou de ser aberto.
          e.stopPropagation();
          if(!dialog.open)return;
          dialog.close();
          visit(tool);
        };
        results.append(item);
      }
      results.scrollTop=0;
    }
    function open(){
      if(document.querySelector('dialog[open]'))return;
      if(busy||importing)return notify('Aguarde a operação terminar.');
      if(!$('options').hidden||document.activeElement===entry)$('menu').focus({preventScroll:true});
      closeMenu();
      input.value='';
      render();
      dialog.showModal();
      input.focus();
    }
    entry.setAttribute('aria-keyshortcuts','Control+k Meta+k');
    entry.setAttribute('aria-haspopup','dialog');
    entry.title='Buscar ferramentas (Ctrl+K ou ⌘+K)';
    entry.onclick=open;
    $('finderClose').onclick=()=>dialog.close();
    input.oninput=render;
    dialog.onkeydown=e=>{
      if(e.isComposing||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
      const fromInput=e.target===input;
      if(fromInput&&e.key==='Enter'){
        e.preventDefault();
        if(!e.repeat)results.firstElementChild?.click();
      }
      if(!['ArrowDown','ArrowUp'].includes(e.key)||(!fromInput&&e.target.parentElement!==results))return;
      e.preventDefault();
      const next=e.key==='ArrowDown'?(fromInput?results.firstElementChild:e.target.nextElementSibling):
        (fromInput?results.lastElementChild:e.target.previousElementSibling);
      (next||input).focus();
    };
    document.addEventListener('keydown',e=>{
      if(!(e.ctrlKey||e.metaKey)||e.altKey||e.shiftKey||e.key.toLowerCase()!=='k'||
        e.defaultPrevented||e.repeat||e.isComposing||e.target.isContentEditable||
        /^(SELECT|TEXTAREA)$/.test(e.target.tagName)||
        (e.target.tagName==='INPUT'&&!['checkbox','radio','range','button'].includes(e.target.type))||
        document.querySelector('dialog[open]'))return;
      e.preventDefault();
      open();
    });
  }
  return {init};
})();
