'use strict';
const Studio=(()=>{
 const orderHelp={
  group:'Termina uma arte antes de começar a próxima, na ordem da lista.',
  mix:'Alterna uma etiqueta de cada arte até completar todas as quantidades.',
  repeat:'Repete a proporção das artes nas folhas cheias. Ajusta as sobras sem mudar os totais.'
 };
 const portable=location.protocol==='file:'||!!globalThis.matrizAssets;
 const webApp=!!document.querySelector('link[rel="manifest"]');
 let gap=.8,installEvent,offlineReady=portable,upgrade=false;
 function repeatPreview(){
  const n=Number($('repeatCount').value);
  txt('repeatPreview',!Number.isInteger(n)||n<2||n>250?'Escolha de 2 a 250 folhas.':
   s.arts.some(a=>a.qty*n>10000)?'Limite de 10.000 etiquetas por imagem.':
   (n*L.total).toLocaleString('pt-BR')+' etiquetas em '+n+' folhas após repetir.');
 }
 function sync(){
  const packed=s.mixed&&s.packing;
  $('packAutoBox').hidden=!s.mixed;
  $('packAuto').checked=packed==='auto';
  document.querySelector('[data-options="order"]').hidden=!!packed;
  txt('orderHelp',packed==='auto'?'Encaixe automático. As peças menores aproveitam o espaço ao lado das maiores.':packed?'A ordem segue o encaixe da folha mista. Em Folha → Comparar encaixes, use “Ordem da lista” para voltar.':orderHelp[s.order]);
  $('startHere').hidden=!(Samples.public&&s.name===Samples.title&&s.arts.length===2&&
   s.arts.every((a,i)=>a.src===samples[i]&&!a.layers.length));
  $('repeatGroup').hidden=!!L.error||!!s.batch||!!L.skip||s.order!=='repeat'||L.total!==L.per;
  if(!$('repeatGroup').hidden)repeatPreview();
  const detail=$('breakdown');
  detail.hidden=!!L.error||L.pages<=1;
  if(!s.batch&&!detail.hidden&&tab==='image'){
   const counts=s.arts.map(()=>0);
   for(const cell of L.cells(page))counts[cell.id]++;
   detail.textContent='Folha '+(page+1)+' de '+L.pages+' · '+counts.map((n,i)=>n?n+' '+artName(s.arts[i]):'').filter(Boolean).join(' · ');
  }
  if(tab==='paper'&&!s.mixed){
   const best=compareSheets(s,gap).find(c=>!c.grid.error);
   let label='Comparar grades e posições do papel';
   if(best){
    label=L.error?'Opção disponível com '+best.grid.per+' lugares':
      best.grid.per>L.per?'De '+L.per+' para '+best.grid.per+' lugares por folha':
      'Até '+best.grid.per+' lugares nas opções comparadas';
   }
   txt('compareHint',label);
  }
 }
 function sheetCount(n){return n+(n===1?' folha':' folhas')}
 function paperName(patch){return patch.orientation==='portrait'?'Retrato':'Paisagem'}
 function layoutName(patch,mixed){
  if(mixed)return {auto:'Automático',rows:'Por altura',columns:'Por largura'}[patch.packing]||'Ordem da lista';
  return (patch.gx===patch.gy?fmt(patch.gx):fmt(patch.gx)+' × '+fmt(patch.gy))+' mm';
 }
 function sheetPreview(side,option,project){
  const canvas=$(side+'Paper');
  canvas.hidden=!option||!!option.error;
  if(canvas.hidden){
   txt(side+'Pages','');txt(side+'Type','');txt(side+'Detail',option?.error||'Sem prévia');
   return;
  }
  const {patch,width,height,pages}=option,first=option.first||option.cells(0);
  txt(side+'Pages',sheetCount(pages));
  txt(side+'Type',paperName(patch)+' · '+layoutName(patch,project.mixed));
  txt(side+'Detail',(project.mixed?'':option.cols+' × '+option.rows+' · ')+first.length+' na primeira');
  const k=560/Math.max(width,height);
  canvas.width=Math.round(width*k);canvas.height=Math.round(height*k);
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.scale(k,k);
  if(project.mirror){ctx.translate(width,0);ctx.scale(-1,1)}
  const colors=['#7855de','#2b9789','#ef9861','#879de8'];
  for(const c of first){
   ctx.save();ctx.translate(c.x,c.y);
   outline(ctx,project.mixed?c:{...c,shape:option.shape,radius:option.radius});
   ctx.fillStyle=colors[(project.batch?0:c.id)%colors.length];ctx.fill();ctx.restore();
  }
 }
 function alternatives(project,grid){
  if(project.mixed)return Variants.compare(project).filter(o=>!o.current).map(o=>({
   patch:{packing:o.packing,orientation:o.orientation},pages:o.pages,width:o.w,height:o.h,first:o.first
  }));
  return compareSheets(project,gap).filter(({grid:g,patch})=>grid.error||g.cols!==grid.cols||g.rows!==grid.rows||
   patch.gx!==project.gx||patch.gy!==project.gy||patch.orientation!==project.orientation)
   .map(({grid,patch,compact})=>({...grid,patch,compact}));
 }
 function compare(){
  const source=s,project={...s},grid=L,mixed=project.mixed;
  function panel(side,label){
   return '<section><strong>'+label+'</strong><b id="'+side+'Pages"></b>'+
    '<canvas aria-hidden="true" id="'+side+'Paper"></canvas><span id="'+side+'Type"></span><small id="'+side+'Detail"></small></section>';
  }
  modal(mixed?'Comparar encaixes':'Aproveitamento da folha',
   '<div class="comparePanel">'+(mixed?'':
    '<label class="gapInput">Espaço para corte nas alternativas <span class="input"><input type="text" id="compareGap" inputmode="decimal" maxlength="6">mm</span></label>')+
   '<label for="compareChoice">Escolha uma alternativa</label><select id="compareChoice"></select>'+
   '<div class="comparePair">'+panel('current','Atual')+panel('other','Alternativa')+'</div>'+
   '<div id="compareDelta" role="status"></div><button id="compareApply" class="primary">Aplicar alternativa</button>'+
   '<p class="compareNote">As prévias mostram a primeira folha. '+(mixed?'O automático aproveita os espaços ao lado das peças maiores sem girar as artes.':
     (grid.skip?'Confira se as posições usadas ainda coincidem com o papel. ':'')+'Em folhas pré-cortadas, siga o gabarito do fabricante. Confira as margens e faça uma prova a 100%.')+'</p></div>');
  const choice=$('compareChoice'),apply=$('compareApply'),delta=$('compareDelta');
  let rows=[];
  function selected(){return rows[choice.selectedIndex]}
  function preview(error=''){
   const row=selected();
   apply.disabled=!row||!!row.error;
   sheetPreview('other',row,project);
   const saved=grid.error||apply.disabled?0:grid.pages-row.pages;
   delta.classList.toggle('savings',saved>0);
   delta.textContent=error||row?.error||(!row?'Nenhuma alternativa disponível. Confira as medidas e margens.':
    grid.error?'A alternativa cabe no papel.':saved>0?'Economiza '+sheetCount(saved)+'.':
    saved<0?'Usa '+sheetCount(-saved)+' a mais.':'Mesmo total de folhas.');
  }
  function results(){
   const previous=selected();
   rows=[];choice.replaceChildren();
   if(!mixed){
    const input=$('compareGap'),value=parse(input.value);
    if(!input.value.trim()||!Number.isFinite(value)||value<0||value>200){
     choice.disabled=true;preview('Use um espaço de 0 a 200 mm.');return;
    }
    gap=bounded('gx',value);
   }
   rows=alternatives(project,grid);
   for(const row of rows){
    const option=document.createElement('option');
    option.textContent=paperName(row.patch)+' · '+layoutName(row.patch,mixed)+' · '+(row.error?'Indisponível':sheetCount(row.pages));
    option.disabled=!!row.error;
    choice.append(option);
   }
   const keep=previous&&!mixed?rows.findIndex(r=>!r.error&&r.compact===previous.compact&&r.patch.orientation===previous.patch.orientation):-1;
   choice.selectedIndex=Math.max(0,keep>=0?keep:rows.findIndex(r=>!r.error));
   choice.disabled=!rows.some(r=>!r.error);
   preview();
  }
  choice.onchange=()=>preview();
  apply.onclick=()=>{
   const row=selected();
   if(apply.disabled||!row||row.error||!apply.isConnected||!$('dialog').open)return;
   if(s!==source||Object.keys(project).some(k=>s[k]!==project[k])){
    apply.disabled=true;delta.textContent='O projeto mudou. Feche e abra a comparação novamente.';return;
   }
   $('dialog').close();page=0;
   update(row.patch);changeMode('sheet');
   globalThis.GeradorUso?.acao('encaixe');
   notify((mixed?'Encaixe aplicado.':'Grade aplicada.')+' As quantidades foram mantidas.');
  };
  if(!mixed){
   const input=$('compareGap');
   input.value=fmt(gap);
   input.oninput=results;
   input.onfocus=()=>input.select();
   input.onblur=()=>{if(rows.length)input.value=fmt(gap)};
   input.onkeydown=e=>{if(e.key==='Enter')input.blur()};
  }
  sheetPreview('current',{...grid,patch:project},project);
  results();
 }
 function help(){
  modal('Matriz 3.0','<p><strong>Comece uma etiqueta.</strong> No menu do nome, escolha Novo projeto. Para usar uma arte pronta, abra Imagens e toque em Trocar. Use Adicionar para misturar até 12 artes.</p>'+
   '<p><strong>Artes.</strong> Toque em uma etiqueta na folha para abrir a arte. Em Imagens, use Duplicar arte para criar uma variação, troque o nome ou mude a posição na lista.</p>'+
   '<p><strong>Modelos e listas.</strong> Em Imagens, escolha uma categoria ou monte um kit de festa. Em Planilha, abra um Excel ou CSV. Use Revisar registros para corrigir, ordenar e marcar as linhas que deseja imprimir.</p>'+
   '<p><strong>Kit de festa.</strong> Ao criar o kit, use Adicionar foto e ajuste o recorte nas prévias. Em Imagens, use Personalizar kit para trocar nome e idade. Aproveitar espaços encaixa peças pequenas ao lado do topo. Cópias extras testa quantas cabem.</p>'+
   '<p><strong>Reutilizar um projeto.</strong> Em Meus projetos, marque a estrela e escolha Usar como modelo. A cópia mantém as artes, os textos fixos e as medidas. Se houver uma lista, troque a linha de exemplo em Editar lista.</p>'+
   '<p><strong>Encontrar uma ferramenta.</strong> Toque no nome do projeto e escolha Buscar ferramentas. No computador, use Ctrl+K ou ⌘+K fora dos campos de texto.</p>'+
   '<p><strong>Conferir a lista.</strong> Em Imagens, abra Ver etiquetas e filtre por Só com avisos ou busque um registro como #12. Em Camadas, selecione o texto ligado à planilha e use Encaixar na lista toda para comparar o antes e o depois. Exportar CSV baixa os dados e as quantidades.</p>'+
   '<p><strong>Conferir a arte.</strong> Abra a prévia em tela cheia pelo rodapé. Use dois dedos ou os botões para ampliar. Arraste para conferir os detalhes sem mover a arte. Se aparecer um aviso de corte, use Encaixar na área segura em Camadas.</p>'+
   '<p><strong>Números e datas.</strong> Em Imagens, toque em Nº e datas e escolha o tipo de sequência. Defina o intervalo e as cópias. Você pode começar em branco, adicionar uma camada ou substituir um texto da arte.</p>'+
   '<p><strong>Revisar textos.</strong> No menu do nome do projeto, use Localizar e substituir para alterar várias artes com prévia. Em Camadas, use Verificar contraste para experimentar texto preto ou branco sobre o fundo atual.</p>'+
   '<p><strong>Camadas.</strong> Coloque textos, códigos ou fotos sobre a arte. Arraste para mover, use a pinça para redimensionar e toque no olho para ocultar. Após alinhar, use Travar posição para evitar movimentos acidentais.</p>'+
   '<p><strong>Rótulos.</strong> Em Formato, use Medir pote ou garrafa. Passe uma tira de papel em volta da parte reta e meça a tira aberta. Informe a volta e a altura do rótulo. Use Baixar molde para teste e imprima em papel comum a 100% antes de aplicar.</p>'+
   '<p><strong>Fotos.</strong> Em Imagens, escolha Editar imagem ou Recorte com IA e borracha. Em Formato, ative Figurinha para seguir a silhueta ou use Simular aplicação.</p>'+
   '<p><strong>Quantidade e ordem.</strong> Em Imagens, informe o total de cada arte. Agrupe, intercale ou repita a proporção por folha. Dividir igualmente substitui os totais para preencher uma folha.</p>'+
   '<p><strong>Etiquetas maiores.</strong> Em Imagens, Formato ou Folha, abra Aumentar tamanho da etiqueta. Confira as cópias, deslize para ajustar ou use a medida sugerida. Confira a prévia e toque em Aplicar tamanho. Em folha mista, apenas a arte selecionada muda.</p>'+
   '<p><strong>Papel.</strong> Em Folha, escolha o gabarito antes de marcar os espaços livres. Para combinar formatos em papel liso, ative Folha mista. Use Comparar ou Comparar encaixes para ver as opções e o consumo de papel antes de aplicar.</p>'+
   '<p><strong>Prova com a arte.</strong> Em Corte, use Testar uma etiqueta para imprimir uma única peça a 100% em papel comum. Para escolher várias cópias, use Reimprimir etiquetas.</p>'+
   '<p><strong>Sequências.</strong> Em Folha, escolha a ordem por linhas ou por colunas. Para listas e números, Cortar e empilhar mantém a sequência ao cortar várias folhas juntas. Deixe a primeira folha em cima e siga a ordem indicada na tela.</p>'+
   '<p><strong>Impressão.</strong> Em Corte, confira a área segura, a sangria, o espelhamento e os avisos. Para cortar retângulos com régua, ative Marcas nas margens. Imprima a prova em tamanho real (100%). Se saiu deslocada, escolha Corrigir pela prova e informe o desvio medido.</p>'+
   '<p><strong>Saída.</strong> Em Formato, exporte PNG ou SVG. Lote (ZIP) gera um PNG por arte ou registro. Em Corte, use Só contornos para testes ou calcule o gasto de material. O menu do projeto oferece o modo escuro.</p>'+
   '<p><strong>Baixar novamente.</strong> Por dois minutos, toque no nome do projeto e escolha Último PDF ou PNG. Para enviar o arquivo, use Compartilhar se o aparelho oferecer essa opção. Ao trocar de projeto, a cópia temporária é descartada.</p>'+
   '<p><strong>Cores e códigos.</strong> Em Formato, use Escolher cor para tirar uma cor da imagem. Em Camadas, crie um QR de contato, telefone, site ou e-mail. Use Copiar para outras artes para repetir uma camada.</p>'+
   '<p><strong>Privacidade.</strong> A edição e o PDF ficam no aparelho. Limpar os dados do navegador pode apagar a biblioteca. Em Meus projetos, baixe todos os ativos ou escolha projetos para o backup. Para incluir um da Lixeira, restaure-o primeiro. Em Corte, exporte os perfis de impressão separadamente.</p>'+
   '<button class="outline" id="showTerms">Licença de uso não comercial</button>');
  $('showTerms').onclick=licenseInfo;
 }
 function licenseInfo(){
  modal('Uso não comercial',
   '<p>O Matriz é gratuito para fins não comerciais. Você pode estudar e adaptar o programa para esses fins. Ao compartilhar uma cópia, inclua os termos ou o endereço oficial da licença e preserve os avisos exigidos.</p>'+
   '<p>O uso comercial do editor requer autorização separada. Um exemplo é usá-lo para produzir etiquetas para venda.</p>'+
   '<p>DM Sans, Dancing Script, Fredoka, Cormorant e Limelight usam a SIL Open Font License. O gerador de QR Code usa uqr de Project Nayuki e Anthony Fu, com licença MIT.</p>'+
   '<details class="terms"><summary>PolyForm Noncommercial 1.0.0</summary><pre></pre></details>');
  $('body').querySelector('.terms pre').textContent=$('software-license').textContent;
 }
 function badge(){
  const button=$('offlineBadge');
  button.classList.toggle('available',offlineReady);
  button.classList.toggle('upgrade',upgrade);
  button.querySelector('span').textContent=upgrade?'Nova versão':offlineReady?'Offline pronto':'Usar offline';
  button.title=upgrade?'Nova versão disponível. Abrir opções de atualização':offlineReady?'Pronto para usar sem internet':'Como usar sem internet';
  button.setAttribute('aria-label',button.title);
  if($('offlineState'))txt('offlineState',offlineReady?'Pronto para usar sem internet neste navegador.':'Aguarde a preparação online. Se necessário, recarregue com internet e verifique se o navegador permite guardar dados.');
  if($('upgradePanel'))$('upgradePanel').hidden=!upgrade;
 }
 function watchUpdates(service){
  let previous=service.controller;
  service.addEventListener('controllerchange',()=>{
   const next=service.controller;
   const changed=!!next&&!!previous&&next!==previous;
   previous=next;
   if(!changed)return;
   offlineReady=true;
   upgrade=true;
   badge();
  });
 }
 async function reloadEditor(){
  const button=$('applyUpdate'),status=$('updateStatus');
  if(!upgrade||button.disabled)return;
  if(busy||importing){
   status.textContent='Aguarde a conclusão da operação atual e tente novamente.';
   return;
  }
  button.disabled=true;
  status.textContent='Conferindo o salvamento no navegador…';
  try{
   const saved=await Library.prepareReload();
   if(!button.isConnected||!$('dialog').open)return;
   if(saved&&!busy&&!importing){location.reload();return}
  }catch{}
  status.textContent='A atualização ficou para depois. Confira o salvamento e use Baixar cópia para guardar seu trabalho.';
  button.disabled=false;
 }
 function offline(){
  modal('Usar sem internet',portable?
   '<p>Esta cópia portátil já inclui o editor, as fontes e as artes de exemplo. Abra o mesmo arquivo no navegador para continuar.</p>':
   webApp?'<div id="upgradePanel" hidden><p role="status" id="updateStatus">A nova versão já está no aparelho. Atualizar salva o projeto e recarrega a página. O histórico de desfazer será limpo. Para continuar editando, feche este aviso.</p><button class="primary" id="applyUpdate">Salvar e atualizar</button></div>'+
    '<p id="offlineState"></p><p>No Android ou computador, abra o menu do navegador e escolha instalar ou adicionar à tela inicial. No iPhone, use Compartilhar no Safari e Adicionar à Tela de Início. Abra o aplicativo uma vez com internet e confira o aviso “Offline pronto”.</p>':
   '<p>Esta é a prévia local de desenvolvimento. Para trabalhar offline, abra Matriz.html ou use a versão instalável do site.</p>');
  $('body').insertAdjacentHTML('beforeend','<p>A biblioteca é local. Para mudar de navegador ou de aparelho, use Baixar cópia e depois Abrir projeto. Guarde uma cópia antes de limpar os dados.</p>');
  if($('applyUpdate'))$('applyUpdate').onclick=reloadEditor;
  badge();
  if(installEvent){
   const button=document.createElement('button');
   button.className='primary';button.textContent='Instalar Matriz';
   button.onclick=async()=>{
    $('dialog').close();
    const event=installEvent;installEvent=null;
    await event?.prompt();
   };
   $('body').append(button);
  }
 }
 function privacy(){
  const uso=globalThis.GeradorUso;
  modal('Privacidade e estatísticas',
   '<p>Suas fotos, textos, planilhas, códigos e projetos ficam no aparelho.</p>'+
   '<p>Com internet, o Gerador conta aberturas, ferramentas usadas, modelos, temas e quantidades de etiquetas em PDFs. A Cloudflare recebe as contagens por categoria de dispositivo, origem da visita e país.</p>'+
   '<p>Para estimar navegadores ativos, guardamos neste navegador apenas a data de uso para essa contagem e sua preferência. As estatísticas não têm identificador pessoal. O uso offline fica fora da contagem.</p>'+
   '<p id="usageStatus" role="status"></p><button class="outline" id="usageToggle"></button>');
  const button=$('usageToggle');
  function render(){
   const enabled=uso.habilitado(),available=uso.disponivel();
   button.hidden=!available;
   button.textContent=enabled?'Desativar estatísticas':'Ativar estatísticas';
   txt('usageStatus',!available?'Envio desativado pelas configurações de privacidade ou armazenamento do navegador.':
    enabled?'Estatísticas ativadas neste navegador.':'Estatísticas desativadas neste navegador.');
  }
  button.onclick=()=>{
   if(uso.permitir(!uso.habilitado()))render();
   else txt('usageStatus','O navegador não conseguiu salvar a escolha.');
  };
  render();
 }
 function init(){
  if(globalThis.GeradorUso){
   $('usageSettings').hidden=false;
   $('usageSettings').onclick=privacy;
  }
  $('licenseInfo').onclick=licenseInfo;
  $('startBlank').onclick=()=>$('new').click();
  $('repeatApply').onclick=()=>{
   const n=Number($('repeatCount').value);
   if(!Number.isInteger(n)||n<2||n>250)return notify('Escolha de 2 a 250 folhas.');
   if(s.arts.some(a=>a.qty*n>10000))return notify('Reduza a quantidade para até 10.000 por imagem.');
   page=0;mode='sheet';zoom=1;
   update({arts:s.arts.map(a=>({...a,qty:a.qty*n}))});
   notify('Composição repetida em '+n+' folhas. Os campos mostram os totais.');
  };
  $('repeatCount').onfocus=e=>e.target.select();
  $('repeatCount').oninput=repeatPreview;
  $('repeatCount').onkeydown=e=>{if(e.key==='Enter')$('repeatApply').click()};
  $('optimize').onclick=$('compare').onclick=compare;
  $('offlineBadge').onclick=$('offlineHelp').onclick=offline;
  badge();
  window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvent=e});
  if(webApp&&'serviceWorker' in navigator){
   watchUpdates(navigator.serviceWorker);
   navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(()=>{
    offlineReady=true;badge();
   }).catch(()=>notify('O modo offline não carregou. Verifique o armazenamento do navegador.'));
  }
 }
 return {sync,init,help,compare};
})();
