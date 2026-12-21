'use strict';
const Printer = (() => {
  const storageKey = 'matriz.printers.v1';
  const axes = ['shiftX', 'shiftY'];
  const signed = n => (n > 0 ? '+' : '') + fmt(n);
  const valid = n => Number.isFinite(n) && Math.abs(n) <= 20 && Number.isInteger(n * 10);
  const normalize = n => Math.min(20, Math.max(-20, Math.round(n * 10) / 10));
  let profiles = [], initialized = false;

  function readProfiles() {
    const saved = JSON.parse(localStorage.getItem(storageKey) || '[]');
    if (!Array.isArray(saved)) throw Error();
    return saved.filter(p => p && typeof p.name === 'string' && p.name.trim() &&
      p.name.length <= 50 && valid(p.shiftX) && valid(p.shiftY));
  }

  function list(selected = '') {
    const select = $('printerSelect');
    select.replaceChildren(new Option('Escolha um perfil', ''));
    for (const p of profiles) {
      select.add(new Option(p.name + ' · X ' + signed(p.shiftX) + ' / Y ' + signed(p.shiftY), p.name));
    }
    select.value = selected;
    $('printerSaved').hidden = !profiles.length;
    select.onchange();
  }

  function writeProfiles(next, name, message) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      profiles = next;
      list(name);
      notify(message);
    } catch {
      notify('Não foi possível gravar os perfis neste navegador. Salve o projeto para manter os ajustes.');
    }
  }

  function save() {
    const name = $('printerName').value.trim();
    if (!name) {
      $('printerName').focus();
      return notify('Dê um nome ao perfil de impressão.');
    }
    const old = profiles.find(p => p.name.toLowerCase() === name.toLowerCase());
    if (old && !confirm('Atualizar os ajustes do perfil “' + old.name + '”?')) return;
    const entry = {name, shiftX:normalize(s.shiftX), shiftY:normalize(s.shiftY)};
    const next = old ? profiles.map(p => p === old ? entry : p) : [...profiles, entry];
    writeProfiles(next, name, 'Perfil salvo neste navegador.');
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
    const grid = proofCells(s,L,page);
    try {
      const blob = await makePDF({width, height, shape, radius, pages:[grid], proof:true});
      download(blob, 'Matriz-prova-de-impressao.pdf');
      notify('Prova gerada. Imprima em papel comum a 100% e confira a régua.');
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
      </details>`;
    for (const key of axes) bindAxis(key);
    $('zeroShift').onclick = () => apply({shiftX:0, shiftY:0});
    $('proofPDF').onclick = proof;
    $('adjustByProof').onclick = assistant;
    $('printerSave').onclick = save;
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
      notify(L.error || 'Ajustes de “' + p.name + '” aplicados.');
    };
    $('printerDelete').onclick = () => {
      const p = selected();
      if (!p || !confirm('Excluir o perfil “' + p.name + '” deste navegador?')) return;
      writeProfiles(profiles.filter(item => item !== p), '', 'Perfil excluído. Ajustes da folha mantidos.');
    };
    try { profiles = readProfiles(); }
    catch { $('printerProfiles').querySelector('p').textContent = 'Perfis indisponíveis. Salve o projeto para manter os ajustes.'; }
    list();
    initialized = true;
    sync();
  }

  return {init, sync, distance, correction, proofCells};
})();
