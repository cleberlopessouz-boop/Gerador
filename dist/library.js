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
  let listing = [], lastFailure = '';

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
      if (old?.version === version) return done({id:slot.id});
      // Se outra aba atualizou ou apagou este projeto, preserve o trabalho das duas.
      const fork = (old?.version || null) !== slot.version && old?.writer !== writer;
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
      if (!record || token !== generation) return;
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
  async function exportBackup() {
    report('Preparando o backup…','progress');
    const savedHere = await flush();
    const archive = LibraryArchive.builder();
    let count = 0, activeFavorite = false;
    try {
      // A leitura usa uma única transação, mesmo se outra aba editar a biblioteca.
      if (db) await transaction(['list','data'],false,store => {
        const request = store('data').openCursor();
        request.onsuccess = () => {
          const cursor = request.result;
          if (!cursor) return;
          const item = store('list').get(cursor.key);
          item.onsuccess = () => {
            if (cursor.key === current.id) activeFavorite = item.result?.favorite;
            count = archive.add(cursor.value,item.result?.thumb,item.result?.favorite);
            report('Preparando o backup · ' + quantity(count),'progress');
            cursor.continue();
          };
        };
      });
      // Em caso de cota cheia, preserve também a edição que ficou só na memória.
      const onlyCurrent = !count;
      if (onlyCurrent || !savedHere) count = archive.add({matriz:3,project:s},preview(),activeFavorite);
      const date = new Date().toISOString().slice(0,10);
      download(archive.finish(),'Gerador-' + date + '.matriz-backup.json');
      report(onlyCurrent ? 'Backup do projeto aberto. Nenhum outro projeto disponível neste navegador.' :
        'Backup gerado com ' + quantity(count) + (savedHere ? '.' : ', incluindo a edição pendente.'),'ok');
    } catch {
      report('Não foi possível gerar o backup completo. Use “Baixar cópia” para guardar o projeto aberto.');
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

  async function remove(item) {
    const here = isCurrent(item);
    const warning = here ? ' O editor voltará ao exemplo inicial.' : '';
    if (!confirm('Excluir “' + item.name + '” deste navegador?' + warning + ' Esta ação não pode ser desfeita.')) return;
    const deleted = await transaction(['list','data','settings'], true, (store,done) => {
      const list = store('list'), prefs = store('settings');
      const previous = list.get(item.id), recent = prefs.get('recent');
      recent.onsuccess = () => {
        if (previous.result?.version !== item.version) return done(false);
        list.delete(item.id);
        store('data').delete(item.id);
        if (recent.result === item.id) prefs.delete('recent');
        done(true);
      };
    });
    if (deleted && here) {
      current = blank();
      saved = edits;
      status('Salva no navegador ao editar');
      await activateProject(example());
    }
    await refresh();
    report(deleted ? 'Projeto excluído.' : 'O projeto mudou em outra aba. A lista foi atualizada.');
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
        if (!latest || latest.version !== item.version) return done(false);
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
  function showRows() {
    const query = plain($('libraryFilter').value);
    const favorites = $('libraryFavorites').getAttribute('aria-pressed') === 'true';
    const alphabetical = $('librarySort').value === 'name';
    const shown = listing.filter(item => (!favorites || item.favorite) && plain(item.name).includes(query));
    shown.sort((a,b) => (alphabetical && byName.compare(a.name,b.name)) ||
      b.updated-a.updated || Number(isCurrent(b))-Number(isCurrent(a)));
    rows.replaceChildren();
    for (const item of shown) {
      const card = document.createElement('article');
      const here = isCurrent(item);
      card.dataset.id = item.id;
      card.className = 'lib-card' + (here ? ' lib-current' : '');
      card.innerHTML = '<button class="lib-open"><span class="lib-thumb"></span><span class="lib-meta"><strong></strong><small></small><small></small></span></button>'+
        '<button class="lib-star">'+starIcon+'</button><div class="lib-actions"><button>Duplicar</button><button>Excluir</button></div>';
      const [open,star,duplicate,erase] = card.querySelectorAll('button');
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
      const [count,date] = card.querySelectorAll('small');
      card.querySelector('strong').textContent = item.name;
      count.textContent = (here ? 'Aberto · ' : '') + item.count + (item.count === 1 ? ' etiqueta' : ' etiquetas') + (item.paper === 'custom' ? '' : ' · ' + item.paper);
      date.textContent = stamp.format(item.updated);
      if (item.thumb) {
        const img = document.createElement('img');
        img.src = item.thumb;
        img.alt = '';
        card.querySelector('.lib-thumb').append(img);
      }
      [open,duplicate,erase].forEach((button,i) => {
        button.setAttribute('aria-label', ['Abrir','Duplicar','Excluir'][i] + ' ' + item.name);
        button.onclick = () => action(async () => {
          if (button === erase) return remove(item);
          if (button === open && here) return dialog.close();
          const record = await read(item.id);
          if (!record) return refresh();
          const project = readSaved(record.file);
          if (button === duplicate) project.name = ('Cópia de ' + project.name).slice(0,60);
          if (await switchTo(project,button === open ? record.meta : null)) {
            dialog.close();
            if (!lastFailure) notify(button === open ? 'Projeto aberto.' : 'Cópia aberta para edição.');
          }
        });
      });
      rows.append(card);
    }
    if (!shown.length) rows.textContent = query ? 'Nenhum projeto encontrado com esse nome.' :
      favorites ? 'Marque a estrela de um projeto para vê-lo nos favoritos.' :
      'Seus projetos aparecerão aqui assim que começar a editar.';
  }
  async function refresh() {
    await connection;
    listing = await transaction(['list'],false,(store,done) => {
      const request = store('list').getAll();
      request.onsuccess = () => done(request.result);
    });
    $('librarySearch').hidden = !listing.length;
    $('libraryKeep').hidden = listing.some(isCurrent) && !lastFailure;
    $('libraryKeep').textContent = lastFailure ? 'Tentar salvar novamente' : 'Guardar projeto atual';
    report(lastFailure || '');
    showRows();
  }
  async function action(fn) {
    if (dialog.getAttribute('aria-busy') === 'true') return;
    dialog.setAttribute('aria-busy','true');
    rows.inert = true;
    const buttons = dialog.querySelectorAll('.lib-end button,.lib-tools button,#libraryClose,#librarySearch > *');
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
    }
  }
  function openLibrary(backup) {
    if (dialog.open) return;
    ++generation;
    resetFilters();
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
      '<p>Seus projetos ficam apenas neste navegador. Baixe o backup de todos antes de limpar os dados ou trocar de aparelho.</p>' +
      '<div class="lib-tools">' +
      '<button id="libraryExport"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons.download+'"/></svg>Baixar backup</button>' +
      '<button id="libraryImport"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons.upload+'"/></svg>Restaurar backup</button>' +
      '<input id="libraryFile" type="file" accept=".json,application/json" hidden></div>' +
      '<div id="librarySearch" hidden><input id="libraryFilter" type="search" aria-label="Pesquisar pelo nome do projeto" placeholder="Pesquisar por nome">' +
      '<button id="libraryFavorites" aria-pressed="false" aria-label="Mostrar apenas favoritos">'+starIcon+'Favoritos</button>'+
      '<select id="librarySort" aria-label="Ordenar projetos"><option value="recent">Recentes</option><option value="name">Nome A–Z</option></select></div>' +
      '<p class="lib-message" role="status"></p><div class="lib-rows"></div>' +
      '<div class="lib-end"><button id="libraryBackup" class="outline">Baixar só este projeto</button><button class="primary" id="libraryKeep" hidden>Guardar projeto atual</button></div>';
    document.body.append(dialog);
    rows = dialog.querySelector('.lib-rows');
    message = dialog.querySelector('.lib-message');
    $('libraryClose').onclick = () => dialog.close();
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
