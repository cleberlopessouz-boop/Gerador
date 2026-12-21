'use strict';
const Printer = (() => {
  const storageKey = 'matriz.printers.v1';
  const axes = ['shiftX', 'shiftY'];
  const signed = n => (n > 0 ? '+' : '') + fmt(n);
  const valid = n => Number.isFinite(n) && Math.abs(n) <= 20 && Number.isInteger(n * 10);
  const normalize = n => Math.min(20, Math.max(-20, Math.round(n * 10) / 10));
  const maxFileBytes=256*1024;
  let profiles = [], initialized = false, knownRaw, reading = false;
  const nameKey=name=>name.normalize('NFC').trim().replace(/\s+/g,' ').toLocaleLowerCase('pt-BR');
  const safeName=name=>typeof name==='string'&&name.trim()&&name.length<=50&&
    !/[\x00-\x1f\x7f-\x9f\u2028-\u202e\u2066-\u2069\ud800-\udfff]/u.test(name);
  const validProfile=p=>p&&safeName(p.name)&&valid(p.shiftX)&&valid(p.shiftY);

  function snapshot() {
    try {
      const raw=localStorage.getItem(storageKey)??'[]',items=JSON.parse(raw);
      if(!Array.isArray(items)||!items.every(validProfile))throw Error();
      return {raw,items};
    } catch {
      throw Error('Não foi possível conferir os perfis salvos no navegador. Nenhum dado foi alterado.');
    }
  }

  // Só os três campos que pertencem à calibração saem do navegador.
  function profileFile(items) {
    if(!Array.isArray(items)||!items.length||!items.every(validProfile))throw Error('Confira os perfis salvos.');
    const perfis=items.map(({name,shiftX,shiftY})=>({name,shiftX,shiftY}));
    const file=new Blob([JSON.stringify({matrizImpressoras:1,perfis})],{type:'application/json'});
    if(file.size>maxFileBytes)throw Error('O arquivo de perfis ultrapassa 256 KB.');
    return file;
  }

  async function readFile(file) {
    if(!Number.isInteger(file.size)||file.size<1||file.size>maxFileBytes)throw Error('Escolha um arquivo de perfis de até 256 KB.');
    let data;
    try {
      data=JSON.parse((await file.text()).replace(/^\ufeff/,''));
      if(data?.matrizImpressoras!==1||Object.keys(data).length!==2||
        !Array.isArray(data.perfis)||!data.perfis.length)throw Error();
    } catch {
      throw Error('Escolha um arquivo .matriz-impressoras.json exportado em Perfis de impressão.');
    }
    return data.perfis.map((p,i)=>{
      if(!validProfile(p)||Object.keys(p).length!==3)
        throw Error('Perfil '+(i+1)+' inválido. Confira o nome e os valores de X e Y em décimos de milímetro, de −20 a +20.');
      return {name:p.name.trim(),shiftX:p.shiftX,shiftY:p.shiftY};
    });
  }

  function mergePlan(incoming,existing) {
    const saved=new Set(existing.map(p=>nameKey(p.name))),seen=new Set(),add=[];
    const rows=incoming.map(item=>{
      const key=nameKey(item.name);
      const reason=saved.has(key)?'Já salvo':seen.has(key)?'Repetido no arquivo':'';
      if(!reason){seen.add(key);add.push(item)}
      return {item,reason};
    });
    return {rows,add};
  }

  function list(selected = '') {
    const select = $('printerSelect');
    select.replaceChildren(new Option('Escolha um perfil', ''));
    for (const p of profiles) {
      select.add(new Option(p.name + ' · X ' + signed(p.shiftX) + ' / Y ' + signed(p.shiftY), p.name));
    }
    select.value = selected;
    $('printerSaved').hidden = !profiles.length;
    $('printerExport').disabled = !profiles.length;
    select.onchange();
  }

  function refresh(data) {
    const selection=$('printerSelect').value,draft=$('printerName').value;
    profiles=data.items;knownRaw=data.raw;
    list(profiles.some(p=>p.name===selection)?selection:'');
    $('printerName').value=draft;
  }

  function store(next) {
    const raw=JSON.stringify(next);
    localStorage.setItem(storageKey,raw);
    knownRaw=raw;
    profiles=next;
  }

  function writeProfiles(next, name, message) {
    try {
      const latest=snapshot();
      if(latest.raw!==knownRaw) {
        refresh(latest);
        return notify('A lista de perfis mudou em outra aba. Confira e tente novamente.');
      }
      store(next);
      list(name);
      notify(message);
    } catch {
      notify('Não foi possível gravar os perfis neste navegador. Salve o projeto para manter os ajustes.');
    }
  }

  function save() {
    const name = $('printerName').value.trim();
    if (!safeName(name)) {
      $('printerName').focus();
      return notify('Use um nome de até 50 caracteres em uma linha.');
    }
    const old = profiles.find(p => nameKey(p.name) === nameKey(name));
    if (old && !confirm('Atualizar os ajustes do perfil “' + old.name + '”?')) return;
    const entry = {name, shiftX:normalize(s.shiftX), shiftY:normalize(s.shiftY)};
    const next = old ? profiles.map(p => p === old ? entry : p) : [...profiles, entry];
    writeProfiles(next, name, 'Perfil salvo neste navegador.');
  }

  function exportProfiles() {
    try {
      const latest=snapshot();
      if(knownRaw!==latest.raw)refresh(latest);
      const file=profileFile(latest.items);
      download(file,'Gerador-'+new Date().toISOString().slice(0,10)+'.matriz-impressoras.json');
      notify('Perfis exportados. No outro aparelho, toque em Importar perfis.');
    } catch(e) { notify(e.message||'Não foi possível exportar os perfis.') }
  }

  function reviewProfiles(incoming,previous) {
    modal('Conferir perfis','<div id="printerReview">'+
      '<p id="printerImportSummary" role="status"></p>'+
      '<p>As correções dependem da impressora, do papel e da orientação. Teste uma prova a 100% na impressora certa antes de usar.</p>'+
      '<ul id="printerIncoming" aria-label="Perfis do arquivo" tabindex="0"></ul>'+
      '<div id="printerPages"><button id="printerPrevious">Anterior</button><span id="printerPage" role="status"></span><button id="printerNext">Próxima</button></div>'+
      '<p>Nomes repetidos serão ignorados. Para usar um perfil, escolha-o em Corte e toque em Aplicar perfil.</p>'+
      '<p role="alert" id="printerImportWarning"></p>'+
      '<div class="printerTransfer"><button class="outline" id="printerCancel">Cancelar</button><button class="primary" id="printerConfirm">Confirmar importação</button></div></div>');
    const review=$('printerReview'),dialog=$('dialog'),ul=$('printerIncoming');
    const confirmButton=$('printerConfirm'),step=8;
    let plan,page=0;
    function showPage() {
      const start=page*step,end=Math.min(incoming.length,start+step);
      ul.replaceChildren();
      for(const {item,reason} of plan.rows.slice(start,end)) {
        const li=document.createElement('li'),title=document.createElement('strong'),detail=document.createElement('span');
        title.textContent=item.name;
        detail.textContent='X '+signed(item.shiftX)+' mm · Y '+signed(item.shiftY)+' mm · '+(reason||'Novo');
        li.append(title,detail);ul.append(li);
      }
      ul.scrollTop=0;
      $('printerPages').hidden=incoming.length<=step;
      $('printerPrevious').disabled=page===0;
      $('printerNext').disabled=end>=incoming.length;
      txt('printerPage',(start+1)+'–'+end+' de '+incoming.length);
    }
    function redraw() {
      plan=mergePlan(incoming,previous.items);
      confirmButton.disabled=!plan.add.length;
      const skipped=incoming.length-plan.add.length;
      txt('printerImportSummary',plan.add.length+' de '+incoming.length+' para importar · '+skipped+(skipped===1?' ignorado':' ignorados'));
      page=0;showPage();
    }
    for(const [id,n] of [['printerPrevious',-1],['printerNext',1]])$(id).onclick=()=>{
      page+=n;showPage();ul.focus();
    };
    $('printerCancel').onclick=()=>dialog.close();
    confirmButton.onclick=()=>{
      if(!dialog.open||!review.isConnected||!plan.add.length||confirmButton.disabled)return;
      try{
        const latest=snapshot();
        if(latest.raw!==previous.raw){
          previous=latest;redraw();
          txt('printerImportWarning','Os perfis mudaram em outra aba. Confira a prévia atualizada antes de confirmar.');
          return;
        }
        store([...latest.items,...plan.add]);
      }catch{
        txt('printerImportWarning','Não foi possível guardar os perfis. Confira o armazenamento do navegador e tente novamente.');
        return;
      }
      confirmButton.disabled=true;
      refresh({raw:knownRaw,items:profiles});
      dialog.close();
      notify(plan.add.length+(plan.add.length===1?' perfil importado.':' perfis importados.')+' Calibração atual mantida.');
    };
    dialog.addEventListener('close',()=>review.remove(),{once:true});
    redraw();
  }

  async function importFile(file) {
    if(!file||reading)return;
    if($('dialog').open)return notify('Feche a janela atual antes de importar os perfis.');
    reading=true;
    try {
      const incoming=await readFile(file);
      if($('dialog').open)return notify('Feche a janela atual e selecione o arquivo novamente.');
      reviewProfiles(incoming,snapshot());
    } catch(e) { notify(e.message) }
    finally { reading=false }
  }

  function apply(patch, key) {
    update(patch, key);
    if (mode !== 'sheet') changeMode('sheet');
  }

  function bindAxis(key) {
    const field = $(key);
    function number() {
      const value = field.value.trim().replace(',', '.').replace('−', '-');
      return /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(value) ? Number(value) : NaN;
    }
    field.onfocus = () => field.select();
    field.oninput = () => {
      const n = number();
      if (Math.abs(n) <= 20) apply({[key]:normalize(n)}, key);
    };
    field.onblur = () => {
      const n = number();
      if (Number.isFinite(n)) {
        const value = normalize(n);
        apply({[key]:value}, key);
        if (value !== n) notify('Correção ajustada para ' + signed(value) + ' mm.');
      } else notify('Digite um valor entre −20 e +20 mm.');
      field.value = signed(s[key]);
    };
    field.onkeydown = e => {
      if (e.key === 'Enter') field.blur();
      if (!['ArrowUp', 'ArrowDown'].includes(e.key)) return;
      e.preventDefault();
      const value = normalize(s[key] + (e.key === 'ArrowUp' ? 0.1 : -0.1));
      field.value = signed(value);
      apply({[key]:value}, key);
    };
  }

  function proofCells(project,sheet,index) {
    const {width,x,y,cols,rows,w,h} = sheet;
    // A prova cobre a folha inteira, inclusive se o pedido só ocupa parte dela.
    const grid = sheet.mixed ? sheet.cells(index) : Array.from({length:cols * rows}, (_, i) => ({
      x:x + i % cols * (w + project.gx), y:y + Math.floor(i / cols) * (h + project.gy), w, h
    }));
    // A régua precisa escolher espaço livre nas posições físicas e ficar legível.
    return project.mirror ? grid.map(c=>({...c,x:width-c.x-c.w})) : grid;
  }

  async function proof() {
    if (L.error) return notify(L.error);
    const {width,height,shape,radius} = L;
    const grid = proofCells(s,L,page), ticket = LastExport.session();
    try {
      const blob = await makePDF({width, height, shape, radius, pages:[grid], proof:true});
      const held = download(blob, 'Matriz-prova-de-impressao.pdf', ticket);
      globalThis.GeradorUso?.acao('prova');
      notify('Imprima a prova a 100% e confira a régua.',held);
    } catch (e) {
      notify(e.message || 'Não foi possível gerar a prova.');
    }
  }

  function distance(input) {
    const raw=input.trim().replace(',','.');
    if(!raw)return 0;
    if(!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw))throw Error('Informe a distância sem sinal, como 1,5. Use os botões para indicar o lado.');
    const n=Number(raw);
    if(!Number.isInteger(n*10))throw Error('Use décimos de milímetro, como 1,2.');
    if(n>40)throw Error('Confira a escala da prova e o tamanho do papel. O desvio informado é maior que 40 mm.');
    return n;
  }

  // As distâncias observadas têm os eixos do papel impresso. O PDF espelhado
  // troca o sentido de X. A calibração já aplicada entra na conta uma única vez.
  function correction(project,sheet,dx,dy) {
    if(sheet.error)throw Error(sheet.error);
    if(![dx,dy].every(n=>Number.isFinite(n)&&Math.abs(n)<=40&&Number.isInteger(n*10)))
      throw Error('Confira as distâncias em décimos de milímetro.');
    // Arquivos já salvos podem conter centésimos, mesmo nos eixos sem desvio.
    const adjust=(value,error)=>(Math.round(100*value)-Math.round(100*error))/100;
    const patch={shiftX:adjust(project.shiftX,project.mirror?-dx:dx),shiftY:adjust(project.shiftY,dy)};
    const left=project.mirror?sheet.right:sheet.x,right=project.mirror?sheet.x:sheet.right;
    const before=[left,right,sheet.y,sheet.bottom],after=[left-dx,right+dx,sheet.y-dy,sheet.bottom+dy];
    let error='';
    if(!axes.every(k=>Number.isFinite(patch[k])&&Math.abs(patch[k])<=20))error='A correção final deve ficar entre −20 e +20 mm em cada eixo.';
    else if(Math.min(...after)<-1e-6)error='A grade sairia do papel. Confira o desvio ou aumente as margens em Folha.';
    else if(!dx&&!dy)error='Informe o desvio de pelo menos um eixo.';
    // Só a posição muda. Evita recalcular um projeto misto inteiro a cada tecla.
    const next={...sheet,x:project.mirror?after[1]:after[0],right:project.mirror?after[0]:after[1],
      y:after[2],bottom:after[3]};
    if(!error&&project.edgeMarks&&!Extras.markStatus(project,sheet)&&Extras.markStatus(project,next))
      error='As marcas de corte ficariam sem espaço. Aumente as margens em Folha ou desative Marcas nas margens.';
    if(!error&&project.bleed&&Extras.bleed(project,next)+1e-6<Extras.bleed(project,sheet))
      error='A correção reduziria a sangria. Aumente as margens em Folha ou revise a sangria em Corte.';
    return {patch,before,after,error};
  }

  function assistant() {
    if(L.error)return notify(L.error);
    const project=s,base={...s},sheet=L;
    const axesUI=(axis,label,negative,positive)=>
      '<fieldset><legend>'+label+'</legend><div class="printAxis">'+
      '<div role="group" class="segments" aria-label="Direção do desvio '+label.toLowerCase()+'">'+
      '<button type="button" id="drift'+axis+'Minus" aria-pressed="false">'+negative+'</button>'+
      '<button type="button" id="drift'+axis+'Plus" aria-pressed="false">'+positive+'</button></div>'+
      '<label class="input"><input id="observed'+axis+'" aria-label="Desvio '+label.toLowerCase()+' em milímetros" '+
      'type="text" inputmode="decimal" maxlength="10" autocomplete="off" value="0">mm</label></div></fieldset>';
    modal('Corrigir pela prova','<form id="adjustForm">'+
      '<p>Imprima a prova a 100%. Se a régua não conferir ou o erro variar ao longo da folha, revise a escala e o papel antes de ajustar.</p>'+
      '<button type="button" class="outline" id="adjustProof">Baixar prova atual</button>'+
      '<h3>Para onde a impressão saiu?</h3>'+
      '<p>Compare com a posição desejada. Deixe zero no eixo que já está certo.'+
      (s.mirror?' A folha está espelhada. Meça no papel antes da transferência.':'')+'</p>'+
      axesUI('X','Horizontal','À esquerda','À direita')+axesUI('Y','Vertical','Para cima','Para baixo')+
      '<div id="calibSummary" role="status"><p id="calibMove"></p>'+
      '<div id="calibChanges" hidden><div class="printerShifts"><span id="calibX"></span><span id="calibY"></span></div>'+
      '<h3>Margens da grade no papel · mm</h3><div class="printerMargins">'+
      ['Esquerda','Direita','Topo','Base'].map((side,i)=>'<div>'+side+'<strong id="calibMargin'+i+'"></strong></div>').join('')+
      '</div></div><p id="calibError"></p></div>'+
      '<p>O ajuste vale para todas as páginas deste projeto. Os perfis salvos permanecem iguais.</p>'+
      '<button class="primary" id="applyCorrection" disabled>Aplicar correção</button></form>');
    const form=$('adjustForm'),button=$('applyCorrection'),sign={X:0,Y:0};
    function observed(axis){
      const n=distance($('observed'+axis).value);
      if(n&&!sign[axis])throw Error('Escolha a direção do desvio '+(axis==='X'?'horizontal.':'vertical.'));
      return sign[axis]*n;
    }
    function review(){
      button.disabled=true;
      $('calibChanges').hidden=true;
      txt('calibMove','');txt('calibError','');
      try{
        const dx=observed('X'),dy=observed('Y');
        if(!dx&&!dy){txt('calibMove','Informe o desvio para ver a correção.');return}
        const plan=correction(base,sheet,dx,dy);
        const direction=[];
        if(dx)direction.push(fmt(Math.abs(dx))+' mm para a '+(dx>0?'esquerda':'direita'));
        if(dy)direction.push(fmt(Math.abs(dy))+' mm para '+(dy>0?'cima':'baixo'));
        txt('calibMove','Mover '+direction.join(' e ')+'.');
        $('calibChanges').hidden=false;
        for(const axis of ['X','Y']){
          const k='shift'+axis;
          txt('calib'+axis,axis+' · '+signed(base[k])+' → '+signed(plan.patch[k])+' mm');
        }
        plan.before.forEach((n,i)=>{
          const next=plan.after[i],margin=$('calibMargin'+i);
          margin.textContent=fmt(n)+' → '+fmt(next);
          margin.classList.toggle('printInvalid',next < -1e-6);
        });
        if(plan.error)throw Error(plan.error);
        button.disabled=false;
        return plan.patch;
      }catch(e){txt('calibError',e.message)}
    }
    for(const axis of ['X','Y']){
      const input=$('observed'+axis),pair=[$('drift'+axis+'Minus'),$('drift'+axis+'Plus')];
      input.onfocus=()=>input.select();
      input.oninput=review;
      pair.forEach((choice,i)=>choice.onclick=()=>{
        sign[axis]=i?1:-1;
        for(const item of pair){
          item.classList.toggle('active',item===choice);
          item.setAttribute('aria-pressed',String(item===choice));
        }
        review();
      });
    }
    $('adjustProof').onclick=proof;
    form.onsubmit=e=>{
      e.preventDefault();
      const patch=review();
      if(!patch)return;
      if(project!==s||sheet!==L||busy||importing){
        txt('calibError','A folha mudou ou está ocupada. Abra o assistente novamente.');return;
      }
      const check=layout({...s,...patch});
      if(check.error){txt('calibError',check.error);return}
      $('dialog').close();
      apply(patch);
      globalThis.GeradorUso?.acao('calibracao');
      notify('Correção aplicada. Imprima outra prova para conferir.');
    };
    $('dialog').addEventListener('close',()=>form.remove(),{once:true});
    review();
  }

  function sync() {
    if (!initialized) return;
    for (const key of axes) {
      if (document.activeElement !== $(key)) $(key).value = signed(s[key]);
    }
    $('zeroShift').disabled = !s.shiftX && !s.shiftY;
    $('adjustByProof').disabled = $('proofPDF').disabled = !!L.error;
    txt('printerXAxis',s.mirror?'X · + à esquerda':'X · + à direita');
    // No papel, a referência desejada continua a mesma depois de compensar o desvio.
    txt('proofHint', L.error || 'Imprima a 100% em papel comum. Confira a régua. O primeiro contorno deve ficar a ' +
      fmt(L.x - s.shiftX) + ' mm da ' + (s.mirror?'direita':'esquerda')+' e ' + fmt(L.y - s.shiftY) + ' mm do topo.');
  }

  function init() {
    if (initialized) return;
    const panel = $('calibration');
    panel.classList.add('group');
    panel.innerHTML = `
      <div class="title"><h2>Calibrar impressora</h2><button class="link" id="zeroShift">Zerar</button></div>
      <p>Ajuste a posição da grade à mão ou use a prova para calcular a correção.</p>
      <div class="pair">
        <div><label class="numberLabel" id="printerXAxis" for="shiftX">X · + à direita</label>
          <label class="input"><input id="shiftX" aria-label="Correção horizontal em milímetros" type="text" maxlength="8" autocomplete="off">mm</label></div>
        <div><label class="numberLabel" for="shiftY">Y · + para baixo</label>
          <label class="input"><input id="shiftY" aria-label="Correção vertical em milímetros" type="text" maxlength="8" autocomplete="off">mm</label></div>
      </div>
      <button class="outline" id="proofPDF"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/></svg>Baixar prova sem imagens</button>
      <p id="proofHint"></p>
      <button id="adjustByProof" class="outline" aria-haspopup="dialog">Corrigir pela prova</button>
      <details id="printerProfiles">
        <summary>Perfis de impressão</summary>
        <div id="printerSaved" hidden>
          <div class="select"><select id="printerSelect" aria-label="Perfil salvo"></select><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></div>
          <div class="title"><button id="printerApply">Aplicar perfil</button><button id="printerDelete">Excluir</button></div>
        </div>
        <label class="numberLabel" for="printerName">Salvar os ajustes atuais</label>
        <div class="printer-entry"><label class="input"><input type="text" id="printerName" maxlength="50" autocomplete="off" placeholder="Nome da impressora"></label><button id="printerSave" class="primary">Salvar</button></div>
        <p>Os perfis ficam neste navegador. O projeto guarda os valores de X e Y.</p>
        <div class="printerTransfer">
          <button id="printerExport" class="outline">Exportar perfis</button>
          <button id="printerImport" class="outline" aria-haspopup="dialog">Importar perfis</button>
        </div>
        <input id="printerFile" type="file" hidden accept=".json,application/json">
        <p>O arquivo contém apenas nomes de perfis e correções em milímetros.</p>
      </details>`;
    for (const key of axes) bindAxis(key);
    $('zeroShift').onclick = () => apply({shiftX:0, shiftY:0});
    $('proofPDF').onclick = proof;
    $('adjustByProof').onclick = assistant;
    $('printerSave').onclick = save;
    $('printerExport').onclick = exportProfiles;
    $('printerImport').onclick = ()=>$('printerFile').click();
    $('printerFile').onchange = ()=>{
      const file=$('printerFile').files[0];
      $('printerFile').value='';
      return importFile(file);
    };
    $('printerName').onkeydown = e => { if (e.key === 'Enter') save(); };
    const selected = () => profiles.find(p => p.name === $('printerSelect').value);
    $('printerSelect').onchange = () => {
      const p = selected();
      $('printerName').value = p ? p.name : '';
      $('printerApply').disabled = $('printerDelete').disabled = !p;
    };
    $('printerApply').onclick = () => {
      const p = selected();
      if (!p) return;
      apply({shiftX:p.shiftX, shiftY:p.shiftY});
      if(!L.error)globalThis.GeradorUso?.acao('calibracao');
      notify(L.error || 'Ajustes de “' + p.name + '” aplicados.');
    };
    $('printerDelete').onclick = () => {
      const p = selected();
      if (!p || !confirm('Excluir o perfil “' + p.name + '” deste navegador?')) return;
      writeProfiles(profiles.filter(item => item !== p), '', 'Perfil excluído. Ajustes da folha mantidos.');
    };
    try {
      const data=snapshot();
      profiles=data.items;knownRaw=data.raw;
    }
    catch { $('printerProfiles').querySelector('p').textContent = 'Perfis indisponíveis. Salve o projeto para manter os ajustes.'; }
    list();
    initialized = true;
    sync();
  }

  return {init, sync, distance, correction, proofCells, profileFile, readFile, mergePlan, importFile};
})();
