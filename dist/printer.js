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

  async function proof() {
    if (L.error) return notify(L.error);
    const {width, height, x, y, cols, rows, w, h, shape, radius} = L;
    // A prova cobre a folha inteira, inclusive se o pedido só ocupa parte dela.
    const grid = L.mixed ? L.cells(page) : Array.from({length:cols * rows}, (_, i) => ({
      x:x + i % cols * (w + s.gx), y:y + Math.floor(i / cols) * (h + s.gy), w, h
    }));
    try {
      const blob = await makePDF({width, height, shape, radius, pages:[grid], proof:true});
      download(blob, 'Matriz-prova-de-impressao.pdf');
      notify('Prova gerada. Imprima em papel comum a 100% e confira a régua.');
    } catch (e) {
      notify(e.message || 'Não foi possível gerar a prova.');
    }
  }

  function sync() {
    if (!initialized) return;
    for (const key of axes) {
      if (document.activeElement !== $(key)) $(key).value = signed(s[key]);
    }
    $('zeroShift').disabled = !s.shiftX && !s.shiftY;
    $('proofPDF').disabled = !!L.error;
    // No papel, a referência desejada continua a mesma depois de compensar o desvio.
    txt('proofHint', L.error || 'Imprima a 100% em papel comum. Confira a régua. O primeiro contorno deve ficar a ' +
      fmt(L.x - s.shiftX) + ' mm da esquerda e ' + fmt(L.y - s.shiftY) + ' mm do topo.');
  }

  function init() {
    if (initialized) return;
    const panel = $('calibration');
    panel.classList.add('group');
    panel.innerHTML = `
      <div class="title"><h2>Calibrar impressora</h2><button class="link" id="zeroShift">Zerar</button></div>
      <p>Mova a grade inteira. Se a impressão saiu 1 mm à direita, use −1 em X.</p>
      <div class="pair">
        <div><label class="numberLabel" for="shiftX">X · + à direita</label>
          <label class="input"><input id="shiftX" aria-label="Correção horizontal em milímetros" type="text" maxlength="8" autocomplete="off">mm</label></div>
        <div><label class="numberLabel" for="shiftY">Y · + para baixo</label>
          <label class="input"><input id="shiftY" aria-label="Correção vertical em milímetros" type="text" maxlength="8" autocomplete="off">mm</label></div>
      </div>
      <button class="outline" id="proofPDF"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/></svg>Baixar prova sem imagens</button>
      <p id="proofHint"></p>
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

  return {init, sync};
})();
