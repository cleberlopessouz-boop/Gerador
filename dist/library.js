'use strict';

// A estrela acompanha o backup da biblioteca, sem alterar o projeto compartilhável.
// Cada projeto passa pela mesma validação usada para abrir um arquivo individual.
const LibraryArchive = (() => {
  function builder() {
    const parts = ['{"matrizBackup":1,"projetos":['];
    let count = 0;
    return {
      add(file,thumb,favorite=false) {
        const record = {matriz:3,project:readSaved(file),thumb:thumb || ''};
        if (favorite === true) record.favorite = true;
        if (count) parts.push(',');
        // Evita gerar uma única string com todas as imagens da biblioteca.
        parts.push(new Blob([JSON.stringify(record)]));
        return ++count;
      },
      finish() {
        if (!count) throw Error();
        return new Blob([...parts,']}'],{type:'application/json'});
      }
    };
  }
  async function read(file,progress) {
    const data = JSON.parse(await file.text());
    const entries = data?.projetos;
    if (data?.matrizBackup !== 1 || !Array.isArray(entries) || !entries.length) throw Error();
    for (const [i,entry] of entries.entries()) {
      progress(i+1,entries.length);
      const project = readSaved(entry);
      // Confira inclusive as imagens das camadas antes da primeira gravação.
      for (const src of new Set(project.arts.flatMap(sourcesOf))) await decode(src);
      const thumb = typeof entry.thumb === 'string' && entry.thumb.length <= 100000 &&
        /^data:image\/png;base64,[a-z0-9+/]+=*$/i.test(entry.thumb) ? entry.thumb : '';
      entries[i] = {project,thumb};
      if (entry.favorite === true) entries[i].favorite = true;
    }
    return entries;
  }
  function copyName(name,used) {
    let result = name;
    for (let n = 2; used.has(result); ++n) {
      const suffix = ' (' + n + ')';
      result = name.slice(0,60-suffix.length).trimEnd() + suffix;
    }
    used.add(result);
    return result;
  }
  return {builder,read,copyName};
})();

/* Os arquivos completos ficam separados da lista leve de miniaturas. Cada gravação
   atualiza os dois e o último projeto em uma única transação local. */
const Library = (() => {
  'use strict';
  const key = () => Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
  const session = key();
  const blank = () => ({id:key(), version:null});
  const failed = 'Não foi possível salvar neste navegador. Use “Baixar cópia” para guardar um arquivo.';
  let db, connection, timer, dialog, rows, message, opening = false;
  let current = blank(), edits = 0, saved = 0, generation = 0, queue = Promise.resolve(true);
  let listing = [], lastFailure = '', inTrash = false;
  // null significa backup de todos. Uma seleção vazia nunca inclui o projeto aberto.
  let picked = null, visible = [];

  function status(label, state = '') {
    const el = $('autoStatus');
    el.textContent = label;
    el.dataset.state = state;
    el.title = lastFailure || 'Salvamento local neste navegador. Use Baixar cópia para fazer um backup.';
  }
  function warn(error) {
    const text = error?.name === 'QuotaExceededError'
      ? 'Espaço local insuficiente. Use “Baixar cópia” para guardar um arquivo.'
      : failed;
    if (lastFailure !== text) notify(text);
    lastFailure = text;
    status('Não salvo', 'error');
  }
  function connect() {
    return new Promise((resolve,reject) => {
      // Não misture uma cópia portátil com outra aberta no mesmo perfil.
      const scope = location.protocol === 'file:' ? location.pathname : new URL('.', location.href).pathname;
      const request = indexedDB.open('matriz-projetos:' + scope, 1);
      let unavailable = false;
      const timeout = setTimeout(() => { unavailable = true; reject(Error(failed)) }, 6000);
      request.onupgradeneeded = () => {
        for (const name of ['list','data','settings']) request.result.createObjectStore(name);
      };
      request.onerror = request.onblocked = () => {
        unavailable = true;
        clearTimeout(timeout);
        reject(Error(failed));
      };
      request.onsuccess = () => {
        clearTimeout(timeout);
        if (unavailable) return request.result.close();
        db = request.result;
        db.onversionchange = () => { db.close(); warn() };
        resolve(db);
      };
    });
  }

  // O retorno só é confirmado após o commit, inclusive quando a cota está cheia.
  function transaction(stores, write, fn) {
    return new Promise((resolve,reject) => {
      const tx = db.transaction(stores, write ? 'readwrite' : 'readonly');
      const store = name => tx.objectStore(name);
      let value;
      tx.oncomplete = () => resolve(value);
      tx.onabort = () => reject(tx.error || Error(failed));
      fn(store, result => { value = result });
    });
  }
  function read(id) {
    return transaction(['list','data'], false, (store,done) => {
      const item = store('list').get(id);
      const file = store('data').get(id);
      file.onsuccess = () => done(item.result && file.result && {meta:item.result, file:file.result});
    });
  }
  function preview() {
    try {
      if (!ready()) return '';
      const a = selected(), ratio = 128 / Math.max(L.w,L.h);
      const thumb = surface(L.w*ratio,L.h*ratio);
      paintLabel(thumb,L,{...s,...formatOf(s,a),...Batch.forRow(a,s.batch,0,L)},getArt(a));
      return thumb.toDataURL('image/png');
    } catch { return '' }
  }
  function snapshot() {
    return {slot:current, data:{...s}, thumb:preview(), writer:session, version:session+'-'+edits, updated:Date.now()};
  }
  function metadata(id,data,thumb,version,writer,updated,favorite=false) {
    return {id,version,writer,name:data.name,updated,thumb,...(favorite===true ? {favorite:true} : {}),
      count:data.arts.reduce((sum,a) => sum + a.qty,0), paper:data.size};
  }
  function storeRecord(store, {slot,data,thumb,writer,version,updated}, done) {
    const list = store('list'), previous = list.get(slot.id);
    previous.onsuccess = () => {
      const old = previous.result;
      if (old?.version === version || old?.trash?.revision === version) return done({id:slot.id});
      // Se outra aba atualizou ou apagou este projeto, preserve o trabalho das duas.
      const fork = !!old?.trash || ((old?.version || null) !== slot.version && old?.writer !== writer);
      const id = fork ? key() : slot.id;
      // Leia a estrela no momento do salvamento. Outra aba pode tê-la alterado
      // depois que esta edição entrou na fila ou virou um rascunho.
      list.put(metadata(id,data,thumb,version,writer,updated,old?.favorite),id);
      store('data').put({matriz:3,project:data},id);
      store('settings').put(id,'recent');
      done({id,fork});
    };
  }
  async function write(record) {
    if (!db) await connection;
    const {slot,version} = record;
    const result = await transaction(['list','data','settings'], true, (store,done) => {
      storeRecord(store,record,done);
      store('settings').delete('draft:'+session);
    });
    slot.id = result.id;
    slot.version = version;
    if (result.fork) notify('O projeto mudou em outra aba. Guardamos suas edições em uma cópia.');
  }

  // Em pagehide o navegador pode suspender o JS antes do callback de leitura.
  // Faça um único put síncrono e concilie a versão ao reabrir o editor.
  function emergency() {
    if (!db || edits === saved) return;
    try {
      const tx = db.transaction('settings','readwrite');
      tx.objectStore('settings').put(snapshot(),'draft:'+session);
      tx.commit?.();
    } catch { /* O salvamento normal já foi solicitado em visibilitychange. */ }
  }
  function recentProject() {
    return transaction(['settings','list','data'],true,(store,done) => {
      const prefs = store('settings');
      const drafts = prefs.openCursor(IDBKeyRange.bound('draft:', 'draft:\uffff'));
      drafts.onsuccess = () => {
        const cursor = drafts.result;
        if (cursor) {
          storeRecord(store,cursor.value,() => { cursor.delete(); cursor.continue() });
          return;
        }
        const request = prefs.get('recent');
        request.onsuccess = () => done(request.result);
      };
    });
  }

  let pending = -1, inFlight = false;
  function flush() {
    clearTimeout(timer);
    timer = null;
    if (saved === edits) return Promise.resolve(true);
    if (pending === edits) return queue;
    const slot = current, revision = pending = edits, record = snapshot();
    const run = async () => {
      try {
        await write(record);
        if (slot === current) {
          saved = revision;
          lastFailure = '';
          if (edits === revision) status('Salvo no navegador', 'ok');
        }
        return true;
      } catch (error) {
        if (slot === current) warn(error);
        return false;
      } finally {
        if (pending === revision) pending = -1;
      }
    };
    // Inicie a transação imediatamente se não houver gravação em curso (pagehide).
    queue = inFlight ? queue.then(run) : run();
    const active = queue;
    inFlight = true;
    queue.then(() => { if (queue === active) inFlight = false });
    return queue;
  }
  function mark() {
    ++generation;
    ++edits;
    if (!lastFailure) status('Salvando…','pending');
    // Durante um arraste longo salve também estados intermediários.
    if (!timer) timer = setTimeout(flush, 380);
  }

  async function switchTo(project, item, restoring = false) {
    if (opening) return false;
    const token = ++generation, valid = () => generation === token;
    // Uma ação explícita pode interromper a restauração feita ao iniciar.
    if (!restoring) opening = true;
    try {
      if (!restoring && !await flush() && !confirm('O salvamento automático falhou. Deseja continuar sem guardar as últimas alterações?')) return false;
      if (!valid() || await activateProject(project,valid) === false) return false;
      current = item ? {id:item.id,version:item.version} : blank();
      saved = edits;
      if (item) {
        lastFailure = '';
        status('Salvo no navegador','ok');
        if (!restoring) {
          try {
            await transaction(['settings'], true, store => store('settings').put(item.id,'recent'));
          } catch { notify('Projeto aberto. O navegador não guardou qual projeto reabrir.') }
        }
      } else {
        mark();
        await flush();
      }
      return true;
    } finally { if (!restoring) opening = false }
  }
  async function restore() {
    const token = generation;
    try {
      await connection;
      const id = await recentProject();
      if (token !== generation) return;
      if (!id) { if (token === 0) Welcome.firstVisit(); return }
      const record = await read(id);
      if (!record || record.meta.trash || token !== generation) return;
      await switchTo(readSaved(record.file), record.meta, true);
    } catch (error) {
      if (!db) warn(error);
      else notify('Não conseguimos reabrir o último projeto. Confira a biblioteca.');
    }
  }
  const isCurrent = item => item.id === current.id && item.version === current.version;

  function report(text, state = '') {
    message.dataset.state = state;
    message.textContent = text;
  }
  const quantity = n => n === 1 ? '1 projeto' : n + ' projetos';
  async function changedSelection() {
    await refresh();
    report('A lista mudou. Confira os projetos marcados e tente novamente. Nada foi baixado.');
  }
  async function exportBackup() {
    const requested = picked && new Map(picked);
    if (requested && !requested.size) return report('Marque pelo menos um projeto.');
    report('Preparando o backup…','progress');
    const id = current.id, token = generation;
    const includeCurrent = !requested || (requested.has(id) && requested.get(id) === current.version);
    const savedHere = !includeCurrent || await flush();
    if (requested && includeCurrent && (id !== current.id || token !== generation)) return changedSelection();
    const updated = requested && includeCurrent && savedHere && requested.get(id) !== current.version;
    if (updated) {
      requested.set(id,current.version);
      picked.set(id,current.version);
    }
    const archive = LibraryArchive.builder();
    let count = 0, activeFavorite = false, excluded = 0;
    try {
      // A leitura usa uma única transação, mesmo se outra aba editar a biblioteca.
      if (db) await transaction(['list','data'],false,store => {
        const request = store('list').openCursor();
        request.onsuccess = () => {
          const cursor = request.result;
          if (!cursor) return;
          const item = cursor.value;
          if (item.trash) {
            ++excluded;
            cursor.continue();
            return;
          }
          // A seleção guarda a versão vista pela pessoa, inclusive após filtragem.
          // Se outra aba mudou algo, não escreva um arquivo parcial ou inesperado.
          if (requested && (!requested.has(cursor.key) || requested.get(cursor.key) !== item.version)) {
            cursor.continue();
            return;
          }
          if (requested && !savedHere && cursor.key === id) {
            // A edição marcada em memória substitui a antiga em vez de sair duas vezes.
            count = archive.add({matriz:3,project:s},preview(),item.favorite);
            cursor.continue();
            return;
          }
          const file = store('data').get(cursor.key);
          file.onsuccess = () => {
            if (cursor.key === current.id) activeFavorite = item.favorite;
            count = archive.add(file.result,item.thumb,item.favorite);
            report('Preparando o backup · ' + quantity(count),'progress');
            cursor.continue();
          };
        };
      });
      const date = new Date().toISOString().slice(0,10);
      if (requested) {
        if (count !== requested.size || (includeCurrent && token !== generation)) return changedSelection();
        if (updated) await refresh();
        download(archive.finish(),'Gerador-selecao-'+count+'-'+date+'.matriz-backup.json');
        globalThis.GeradorUso?.acao('backup');
        return report('Backup da seleção com '+quantity(count)+(savedHere?'.':', incluindo a edição pendente.'),'ok');
      }
      // Em caso de cota cheia, preserve também a edição que ficou só na memória.
      const onlyCurrent = !count;
      if (onlyCurrent && savedHere && (excluded || current.version))
        return report('Nenhum projeto ativo. Guarde um projeto ou restaure um item da lixeira antes de baixar o backup.');
      if (onlyCurrent || !savedHere) count = archive.add({matriz:3,project:s},preview(),activeFavorite);
      download(archive.finish(),'Gerador-' + date + '.matriz-backup.json');
      globalThis.GeradorUso?.acao('backup');
      report(onlyCurrent ? 'Backup do projeto aberto. Nenhum outro projeto disponível neste navegador.' :
        'Backup gerado com ' + quantity(count) + (savedHere ? '.' : ', incluindo a edição pendente.'),'ok');
    } catch {
      report(requested ? 'Não foi possível baixar a seleção. Confira os projetos e tente novamente.' :
        'Não foi possível gerar o backup completo. Use “Baixar cópia” para guardar o projeto aberto.');
    }
  }

  async function importBackup(file) {
    if (!db) return report('Para restaurar o backup, use um navegador com armazenamento local disponível.');
    report('Lendo o arquivo de backup…','progress');
    let entries;
    try {
      entries = await LibraryArchive.read(file,(i,n) => report('Conferindo projeto ' + i + ' de ' + n + '…','progress'));
    } catch {
      return report('Não foi possível ler todos os projetos. Escolha um backup .matriz-backup.json válido. Nada foi importado.');
    }
    report('Restaurando ' + quantity(entries.length) + '…','progress');
    try {
      // O conjunto inteiro é confirmado de uma vez. Não altere a preferência “recent”.
      await transaction(['list','data'],true,store => {
        const list = store('list'), data = store('data'), request = list.getAll();
        request.onsuccess = () => {
          const used = new Set(request.result.map(item => item.name));
          for (const {project,thumb,favorite} of entries) {
            project.name = LibraryArchive.copyName(project.name,used);
            const id = key();
            list.add(metadata(id,project,thumb,key(),session,Date.now(),favorite),id);
            data.add({matriz:3,project},id);
          }
        };
      });
    } catch (error) {
      return report((error?.name === 'QuotaExceededError' ? 'Espaço insuficiente.' :
        'Não foi possível gravar o backup neste navegador.') + ' Nenhum projeto foi importado.');
    }
    resetFilters();
    await refresh();
    rows.scrollTop = 0;
    report(entries.length === 1 ? '1 projeto restaurado como cópia.' : quantity(entries.length) + ' restaurados como cópias.','ok');
  }
  function restoreBackup(file) {
    if (!file) return;
    return dialog.open ? action(() => importBackup(file)) : openLibrary(file);
  }

  // A lixeira marca apenas a miniatura e conserva os dados completos no mesmo
  // lugar. Uma nova versão invalida botões antigos e protege edições em outras abas.
  async function move(item, operation) {
    const discard = operation === 'discard', erase = operation === 'erase';
    const here = discard && isCurrent(item);
    if (here && (lastFailure || saved !== edits))
      return report('Guarde as alterações pendentes antes de mover este projeto para a lixeira.');
    if (discard && !confirm('Mover “' + item.name + '” para a lixeira?' + (here ? ' O editor voltará ao exemplo inicial.' : '') +
        ' Você poderá restaurar o projeto em Meus projetos.')) return;
    if (erase && !confirm('Excluir definitivamente “' + item.name + '” deste navegador? Este projeto sairá da lixeira e não poderá ser recuperado por aqui.')) return;
    const changed = await transaction(['list','data','settings'], true, (store,done) => {
      const list = store('list'), prefs = store('settings');
      const previous = list.get(item.id), recent = prefs.get('recent');
      recent.onsuccess = () => {
        const latest = previous.result;
        if (!latest || latest.version !== item.version || !!latest.trash !== !!item.trash) return done(false);
        if (latest.trash?.writer) {
          // Um rascunho idêntico pode ter sido salvo ao fechar a aba de origem.
          // Nunca retire a edição mais nova ou o rascunho de outro projeto.
          const draftId = 'draft:'+latest.trash.writer, draft = prefs.get(draftId);
          const revision = latest.trash.revision;
          draft.onsuccess = () => {
            if (draft.result?.slot?.id === item.id && draft.result.version === revision) prefs.delete(draftId);
          };
        }
        if (erase) {
          list.delete(item.id);
          store('data').delete(item.id);
        } else {
          if (discard) latest.trash = {at:Date.now(),revision:latest.version,writer:latest.writer};
          else delete latest.trash;
          latest.version = key();
          latest.writer = '';
          list.put(latest,item.id);
        }
        if (recent.result === item.id) prefs.delete('recent');
        done(true);
      };
    });
    if (changed && here) {
      current = blank();
      saved = edits;
      status('Salva no navegador ao editar');
      await activateProject(example());
    }
    await refresh();
    if (!changed) return report('O projeto mudou em outra aba. A lista foi atualizada.');
    report(discard ? 'Projeto movido para a lixeira.' : erase ? 'Projeto excluído definitivamente.' :
      'Projeto restaurado. Abra a lista de ativos para editar.', 'ok');
  }

  const stamp = new Intl.DateTimeFormat('pt-BR',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});
  const byName = new Intl.Collator('pt-BR',{numeric:true,sensitivity:'base'});
  const plain = value => value.trim().normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('pt-BR');
  const starIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 3.1 6.4 7 .9-5.1 5 1.2 7L12 18l-6.2 3.3 1.2-7-5.1-5 7-.9Z"/></svg>';
  function resetFilters() {
    $('libraryFilter').value = '';
    $('libraryFavorites').setAttribute('aria-pressed','false');
  }
  async function toggleFavorite(item) {
    // A preferência muda só a lista. A data, a versão e as imagens não mudam,
    // evitando criar uma cópia quando outra aba estiver editando o projeto.
    const ok = await transaction(['list'],true,(store,done) => {
      const list = store('list'), request = list.get(item.id);
      request.onsuccess = () => {
        const latest = request.result;
        if (!latest || latest.trash || latest.version !== item.version) return done(false);
        // Aplique a ação exibida no botão, mesmo se outra aba já a executou.
        if (item.favorite) delete latest.favorite;
        else latest.favorite = true;
        list.put(latest,item.id);
        done(true);
      };
    });
    await refresh();
    if (!ok) report('O projeto mudou em outra aba. A lista foi atualizada. Confira antes de marcar.');
  }
  async function changeRow(card, item, operation) {
    const pos = [...rows.children].indexOf(card), scroll = rows.scrollTop;
    await action(() => move(item,operation));
    if (!dialog.open || rows.children[pos] === card) return;
    rows.scrollTop = scroll;
    const next = rows.children[Math.min(pos,rows.children.length-1)];
    (next?.querySelector('button') || $('libraryActive')).focus({preventScroll:true});
  }
  function selectionStatus() {
    if (!picked) return;
    const n=picked.size, shown=visible.filter(item => picked.has(item.id)).length;
    const total=listing.filter(item => !item.trash).length;
    const pending=saved!==edits && picked.has(current.id) && picked.get(current.id)===current.version;
    $('libraryPickCount').textContent=n+' de '+total+' para o backup'+(n>shown?' · '+(n-shown)+' fora do filtro':'')+
      (pending?' · Inclui a edição aberta de “'+s.name+'”.':'');
    $('librarySelected').textContent='Baixar seleção ('+n+')';
    $('libraryVisible').textContent=shown && shown===visible.length ? 'Desmarcar visíveis' : 'Marcar visíveis';
    const busy=dialog.getAttribute('aria-busy')==='true';
    $('librarySelected').disabled=$('libraryClear').disabled=busy||!n;
    $('libraryVisible').disabled=busy||!visible.length;
  }
  function chooseBackup(select) {
    picked=select ? new Map() : null;
    report(lastFailure);
    showRows();
    rows.scrollTop=0;
    $(select?'libraryFilter':$('libraryChoose').hidden?'libraryActive':'libraryChoose').focus({preventScroll:true});
  }
  async function currentRecord(item, template = false) {
    const record = await read(item.id);
    if (record && !record.meta.trash && record.meta.version === item.version && (!template || record.meta.favorite)) return record;
    await refresh();
    report('O projeto mudou em outra aba. Confira a lista atualizada.');
  }
  function newOrder(file,name,oneEach) {
    // readSaved reconstrói inclusive as camadas, sem editar o projeto ou a miniatura do favorito.
    const project = readSaved(file);
    Object.assign(project,{name,skip:0,shiftX:0,shiftY:0});
    delete project.omit;
    delete project.slotCols;
    delete project.slotRows;
    if (project.batch) {
      const art = project.arts[0];
      // Conserve as ligações por coluna. A linha fictícia precisa servir também aos códigos.
      const values = project.batch.fields.map((field,i) =>
        art.layers.some(l => l.type==='code' && l.field===field && l.kind==='ean13') ? '0000000000000' : 'Exemplo '+(i+1));
      project.batch.rows = [{values,qty:1}];
      art.qty = 1;
      Codes.validateProject(project);
    } else if (oneEach) {
      for (const art of project.arts) art.qty = 1;
    }
    return project;
  }
  function useTemplate(item,button,hasList) {
    const modal = $('libraryTemplate'), name = $('libraryOrderName'), one = $('libraryOneEach');
    $('librarySource').textContent = item.name;
    $('libraryListNote').hidden = !hasList;
    $('libraryQuantity').hidden = hasList;
    name.value = LibraryArchive.copyName('Novo pedido',new Set(listing.map(entry => entry.name)));
    one.checked = true;
    modal.onclose = () => {
      if (dialog.open) (button.isConnected ? button : $('libraryFavorites')).focus({preventScroll:true});
    };
    $('libraryOrder').onsubmit = e => {
      e.preventDefault();
      const title = name.value.trim(), oneEach = one.checked;
      if (!title) return name.focus();
      modal.close();
      return action(async () => {
        // Outra aba pode ter alterado ou descartado o favorito enquanto o formulário estava aberto.
        const record = await currentRecord(item,true);
        if (!record) return;
        const project = newOrder(record.file,title,oneEach);
        if (await switchTo(project,null)) {
          globalThis.GeradorUso?.acao('modelo_favorito');
          dialog.close();
          if (!lastFailure) notify(project.batch ? 'Novo projeto aberto. Troque o exemplo em “Editar lista”.' : 'Novo projeto aberto. O favorito foi mantido.');
        }
      });
    };
    modal.showModal();
    name.select();
  }
  function showRows() {
    const query = plain($('libraryFilter').value);
    const favorites = !inTrash && $('libraryFavorites').getAttribute('aria-pressed') === 'true';
    const alphabetical = $('librarySort').value === 'name';
    const items = listing.filter(item => !!item.trash === inTrash);
    const active = inTrash ? listing.length-items.length : items.length;
    $('libraryActive').textContent = 'Ativos ('+active+')';
    $('libraryTrash').textContent = 'Lixeira ('+(listing.length-active)+')';
    $('libraryActive').setAttribute('aria-pressed',String(!inTrash));
    $('libraryTrash').setAttribute('aria-pressed',String(inTrash));
    $('librarySearch').hidden = !items.length;
    if (!items.length) $('libraryFilter').value = '';
    $('libraryFavorites').hidden = inTrash;
    $('libraryScopes').hidden = !!picked;
    $('libraryTitle').textContent = picked ? 'Backup parcial' : 'Meus projetos';
    $('libraryPickTools').hidden = $('libraryPickEnd').hidden = !picked;
    $('libraryChoose').hidden = !active;
    $('libraryTools').hidden = $('libraryEnd').hidden = inTrash || !!picked;
    $('libraryIntro').textContent = picked ?
      'Marque os projetos para baixar juntos. A seleção continua ao mudar os filtros.' : inTrash ?
      'Os projetos na lixeira ocupam espaço neste navegador e ficam fora do backup. Restaure o que quiser guardar antes de limpar os dados.' :
      'Os projetos ficam neste navegador. Baixe o backup dos ativos antes de limpar os dados ou trocar de aparelho.';
    const shown = items.filter(item => (!favorites || item.favorite) && plain(item.name).includes(query));
    const sortDate = item => item.trash?.at ?? item.updated;
    shown.sort((a,b) => (alphabetical && byName.compare(a.name,b.name)) ||
      sortDate(b)-sortDate(a) || Number(isCurrent(b))-Number(isCurrent(a)));
    visible=shown;
    selectionStatus();
    rows.replaceChildren();
    for (const item of shown) {
      const card = document.createElement('article');
      const here = isCurrent(item);
      card.dataset.id = item.id;
      card.className = 'lib-card' + (here ? ' lib-current' : '');
      const meta = '<span class="lib-thumb"></span><span class="lib-meta"><strong></strong><small></small><small></small></span>';
      card.innerHTML = picked ?
        '<label class="lib-open lib-pick"><input type="checkbox">'+meta+'</label>' : inTrash ?
        '<div class="lib-open">'+meta+'</div><div class="lib-actions"><button>Restaurar</button><button>Excluir de vez</button></div>' :
        '<button class="lib-open">'+meta+'</button><button class="lib-star">'+starIcon+'</button>'+
        '<div class="lib-actions">'+(item.favorite ? '<button class="lib-use">Usar como modelo</button>' : '')+
        '<button>Duplicar</button><button>Lixeira</button></div>';
      const [count,date] = card.querySelectorAll('small');
      card.querySelector('strong').textContent = item.name;
      count.textContent = (here ? 'Aberto · ' : '') + item.count + (item.count === 1 ? ' etiqueta' : ' etiquetas') + (item.paper === 'custom' ? '' : ' · ' + item.paper);
      date.textContent = (inTrash ? 'Movido em ' : '') + stamp.format(sortDate(item));
      if (item.thumb) {
        const img = document.createElement('img');
        img.src = item.thumb;
        img.alt = '';
        card.querySelector('.lib-thumb').append(img);
      }
      rows.append(card);
      if (picked) {
        const check=card.querySelector('input');
        check.setAttribute('aria-label','Incluir '+item.name+' no backup');
        check.checked=picked.has(item.id);
        check.onchange=()=>{
          if(check.checked)picked.set(item.id,item.version);
          else picked.delete(item.id);
          report(lastFailure);
          selectionStatus();
        };
        continue;
      }
      if (inTrash) {
        const [recover,purge] = card.querySelectorAll('button');
        recover.setAttribute('aria-label','Restaurar '+item.name);
        purge.setAttribute('aria-label','Excluir de vez '+item.name);
        recover.onclick = () => changeRow(card,item,'restore');
        purge.onclick = () => changeRow(card,item,'erase');
        continue;
      }
      const [open,star,duplicate,discard] = card.querySelectorAll('button:not(.lib-use)');
      if (item.favorite) {
        card.className += ' lib-favorite';
        const use = card.querySelector('.lib-use');
        use.setAttribute('aria-label','Usar como modelo · '+item.name);
        use.onclick = () => action(async () => {
          const record = await currentRecord(item,true);
          if (record) useTemplate(item,use,!!record.file.project.batch);
        });
      }
      discard.setAttribute('aria-label','Mover para a lixeira '+item.name);
      discard.onclick = () => changeRow(card,item,'discard');
      star.title = item.favorite ? 'Remover dos favoritos' : 'Adicionar aos favoritos';
      star.setAttribute('aria-label','Favorito · '+item.name);
      star.setAttribute('aria-pressed',String(!!item.favorite));
      star.onclick = async () => {
        const pos = [...rows.children].indexOf(card), scroll = rows.scrollTop;
        await action(() => toggleFavorite(item));
        if (!dialog.open) return;
        rows.scrollTop = scroll;
        const replacement = [...rows.children].find(el => el.dataset.id === item.id) ||
          rows.children[Math.min(pos,rows.children.length-1)];
        (replacement?.querySelector('.lib-star') || $('libraryFavorites')).focus({preventScroll:true});
      };
      [open,duplicate].forEach((button,i) => {
        button.setAttribute('aria-label', ['Abrir','Duplicar'][i] + ' ' + item.name);
        button.onclick = () => action(async () => {
          const record = await currentRecord(item);
          if (!record) return;
          if (button === open && here) return dialog.close();
          const project = readSaved(record.file);
          if (button === duplicate) project.name = ('Cópia de ' + project.name).slice(0,60);
          if (await switchTo(project,button === open ? record.meta : null)) {
            dialog.close();
            if (!lastFailure) notify(button === open ? 'Projeto aberto.' : 'Cópia aberta para edição.');
          }
        });
      });
    }
    if (!shown.length) rows.textContent = items.length && query ? 'Nenhum projeto encontrado com esse nome.' :
      inTrash ? 'A lixeira está vazia.' :
      favorites ? 'Marque a estrela de um projeto para vê-lo nos favoritos.' :
      'Seus projetos aparecerão aqui assim que começar a editar.';
  }
  async function refresh() {
    await connection;
    listing = await transaction(['list'],false,(store,done) => {
      const request = store('list').getAll();
      request.onsuccess = () => done(request.result);
    });
    if (picked) {
      const available=new Map(listing.filter(item=>!item.trash).map(item=>[item.id,item.version]));
      for(const [id,version] of picked)if(available.get(id)!==version)picked.delete(id);
    }
    $('libraryKeep').hidden = listing.some(isCurrent) && !lastFailure;
    $('libraryKeep').textContent = lastFailure ? 'Tentar salvar novamente' : 'Guardar projeto atual';
    report(lastFailure || '');
    showRows();
  }
  async function action(fn) {
    if (dialog.getAttribute('aria-busy') === 'true') return;
    dialog.setAttribute('aria-busy','true');
    rows.inert = true;
    const buttons = dialog.querySelectorAll('.lib-end button,.lib-tools button,#libraryClose,#librarySearch > *,#libraryScopes button,#libraryPickTools button');
    for (const button of buttons) button.disabled = true;
    try { await fn() }
    catch {
      if (!rows.children.length) rows.textContent = '';
      report(lastFailure || (db ? 'Não foi possível concluir. Verifique a cópia salva e tente novamente.' : failed));
    }
    finally {
      dialog.removeAttribute('aria-busy');
      rows.inert = false;
      for (const button of buttons) button.disabled = false;
      selectionStatus();
    }
  }
  function openLibrary(backup) {
    if (dialog.open) return;
    ++generation;
    inTrash = false;
    picked = null;
    resetFilters();
    listing = [];
    showRows();
    rows.textContent = 'Carregando projetos…';
    report('');
    $('libraryKeep').hidden = true;
    dialog.showModal();
    return action(async () => {
      await flush();
      await refresh();
      if (backup) await importBackup(backup);
    });
  }
  function init() {
    dialog = document.createElement('dialog');
    dialog.id = 'libraryDialog';
    dialog.setAttribute('aria-labelledby','libraryTitle');
    dialog.innerHTML = '<div class="title"><h2 id="libraryTitle">Meus projetos</h2><button id="libraryClose" aria-label="Fechar biblioteca">×</button></div>' +
      '<div class="segments" id="libraryScopes" role="group" aria-label="Projetos deste navegador">'+
      '<button id="libraryActive" aria-pressed="true">Ativos</button><button id="libraryTrash" aria-pressed="false">Lixeira</button></div>'+
      '<p id="libraryIntro"></p><div id="libraryTools" class="lib-tools">' +
      '<button id="libraryExport"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons.download+'"/></svg>Baixar backup</button>' +
      '<button id="libraryImport"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons.upload+'"/></svg>Restaurar backup</button>' +
      '<button id="libraryChoose" class="link" hidden>Escolher projetos para backup</button>'+
      '<input id="libraryFile" type="file" accept=".json,application/json" hidden></div>' +
      '<div id="librarySearch" hidden><input id="libraryFilter" type="search" aria-label="Pesquisar pelo nome do projeto" placeholder="Pesquisar por nome">' +
      '<button id="libraryFavorites" aria-pressed="false" aria-label="Mostrar apenas favoritos">'+starIcon+'Favoritos</button>'+
      '<select id="librarySort" aria-label="Ordenar projetos"><option value="recent">Recentes</option><option value="name">Nome A–Z</option></select></div>' +
      '<div id="libraryPickTools" hidden><button class="link" id="libraryVisible">Marcar visíveis</button>'+
      '<button class="link" id="libraryClear">Limpar seleção</button><strong id="libraryPickCount" role="status"></strong></div>'+
      '<p class="lib-message" role="status"></p><div class="lib-rows"></div>' +
      '<div id="libraryPickEnd" class="lib-end" hidden><button class="outline" id="libraryBack">Voltar</button>'+
      '<button class="primary" id="librarySelected" disabled>Baixar seleção</button></div>'+
      '<div id="libraryEnd" class="lib-end"><button id="libraryBackup" class="outline">Baixar só este projeto</button><button class="primary" id="libraryKeep" hidden>Guardar projeto atual</button></div>';
    document.body.append(dialog);
    const template = document.createElement('dialog');
    template.id = 'libraryTemplate';
    template.setAttribute('aria-labelledby','libraryOrderTitle');
    template.innerHTML = '<form id="libraryOrder"><h2 id="libraryOrderTitle">Usar como modelo</h2>'+
      '<p>O favorito <strong id="librarySource"></strong> fica intacto. O novo projeto mantém as medidas, as artes e as camadas, com folha nova e ajustes da impressora zerados.</p>'+
      '<label>Nome do novo projeto<input id="libraryOrderName" required maxlength="60" pattern=".*\\S.*" title="Digite o nome do novo projeto" autofocus></label>'+
      '<label id="libraryQuantity"><input type="checkbox" id="libraryOneEach">Começar com uma etiqueta de cada arte</label>'+
      '<p id="libraryListNote">A lista mantém as colunas e troca todos os registros por uma linha de exemplo. Substitua em <strong>Editar lista</strong> antes de imprimir. Textos, imagens e códigos fixos continuam iguais.</p>'+
      '<div class="lib-end"><button type="button" class="outline" id="libraryOrderBack">Cancelar</button>'+
      '<button class="primary" type="submit">Criar projeto</button></div></form>';
    document.body.append(template);
    $('libraryOrderBack').onclick = () => template.close();
    rows = dialog.querySelector('.lib-rows');
    message = dialog.querySelector('.lib-message');
    $('libraryClose').onclick = () => dialog.close();
    for (const [button,trash] of [[$('libraryActive'),false],[$('libraryTrash'),true]]) {
      button.onclick = async () => {
        await action(async () => {
          inTrash = trash;
          resetFilters();
          await refresh();
          rows.scrollTop = 0;
        });
        button.focus({preventScroll:true});
      };
    }
    const filter = () => { showRows(); rows.scrollTop = 0 };
    $('libraryFilter').oninput = $('librarySort').onchange = filter;
    $('libraryFavorites').onclick = () => {
      const button = $('libraryFavorites');
      button.setAttribute('aria-pressed',String(button.getAttribute('aria-pressed') !== 'true'));
      filter();
    };
    $('libraryKeep').onclick = () => action(async () => { mark(); await flush(); await refresh() });
    $('libraryBackup').onclick = () => { dialog.close(); $('save').click() };
    $('libraryExport').onclick = () => action(exportBackup);
    $('libraryChoose').onclick = () => chooseBackup(true);
    $('libraryBack').onclick = () => chooseBackup(false);
    $('librarySelected').onclick = () => picked && action(exportBackup);
    $('libraryVisible').onclick = () => {
      const clear=visible.every(item=>picked.has(item.id));
      for(const item of visible){
        if(clear)picked.delete(item.id);
        else picked.set(item.id,item.version);
      }
      report(lastFailure);
      showRows();
    };
    $('libraryClear').onclick = () => {
      picked.clear();
      report(lastFailure);
      showRows();
      $('libraryFilter').focus({preventScroll:true});
    };
    $('libraryImport').onclick = () => $('libraryFile').click();
    $('libraryFile').onchange = e => {
      const file = e.target.files[0];
      e.target.value = '';
      restoreBackup(file);
    };
    $('library').onclick = $('libraryMenu').onclick = () => openLibrary();
    dialog.oncancel = e => { if (dialog.hasAttribute('aria-busy')) e.preventDefault() };
    status('Salva no navegador ao editar');
    connection = connect();
    restore().finally(() => { $('welcomeMenu').disabled = false });
    document.addEventListener('visibilitychange', () => { if (document.hidden) flush() });
    window.addEventListener('pagehide',emergency);
  }
  async function prepareReload() {
    const token = generation;
    if (opening || !await flush()) return false;
    return !opening && token === generation && saved === edits && !lastFailure;
  }
  return {init, mark, start:project => switchTo(project,null), restoreBackup, prepareReload};
})();
