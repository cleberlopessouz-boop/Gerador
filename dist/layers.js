'use strict';
// As camadas são locais a cada arte. A primeira é a mais ao fundo.
// A marca opcional "base" suprime a arte original sem perder o arquivo.
const Layers = (() => {
  const maxLayers = 16;
  const bounds = {size:[.1,500], radius:[.1,500], x:[-500,500], y:[-500,500], angle:[-180,180]};
  const arcs = ['straight','top','bottom'];
  const baseVisible = layers => layers?.[0]?.type !== 'base';
  const sources = layers => (layers || []).filter(l => l.type === 'image').map(l => l.src);
  const limit = (k,v) => +Math.min(bounds[k][1], Math.max(bounds[k][0], v)).toFixed(2);
  const check = ok => { if (!ok) throw Error('Camada inválida.'); };
  function validate(layers) {
    check(Array.isArray(layers) && layers.length <= maxLayers + (baseVisible(layers) ? 0 : 1));
    return layers.map((l,i) => {
      check(l && typeof l === 'object' && typeof l.hidden === 'boolean');
      const {type,hidden,size,x,y,angle} = l;
      if (type === 'base') {
        check(i === 0 && hidden);
        return {type,hidden};
      }
      for (const k of ['size','x','y','angle']) check(Number.isFinite(l[k]) && limit(k,l[k]) === l[k]);
      const props = {type,hidden,size,x,y,angle};
      if (type === 'image') {
        const {file,src} = l;
        check(typeof file === 'string' && file.length <= 100 && typeof src === 'string' &&
          src.length < 60000000 && /^data:image\/(png|jpg|jpeg|webp|avif);base64,[a-z0-9+/]+=*$/i.test(src));
        return {...props,file,src};
      }
      const {text,color,bold,arc,radius} = l;
      check(type === 'text' && typeof text === 'string' && text.length <= 180 &&
        typeof color === 'string' && /^#[a-f0-9]{6}$/i.test(color) && typeof bold === 'boolean' &&
        arcs.includes(arc) && Number.isFinite(radius) && limit('radius',radius) === radius);
      return {...props,text,color,bold,arc,radius};
    });
  }

  // Medir em unidades maiores evita arredondar o tamanho de uma fonte pequena em mm.
  const units = 32;
  const segmenter = typeof Intl !== 'undefined' && Intl.Segmenter ?
    new Intl.Segmenter('pt-BR',{granularity:'grapheme'}) : null;
  function paintText(ctx,l) {
    ctx.scale(1 / units,1 / units);
    ctx.font = (l.bold ? '700 ' : '400 ') + l.size * units + 'px DM, Arial, sans-serif';
    ctx.fillStyle = l.color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (l.arc === 'straight') {
      ctx.fillText(l.text,0,0);
      return;
    }
    const chars = segmenter ? Array.from(segmenter.segment(l.text), g => g.segment) : Array.from(l.text);
    const widths = chars.map(c => ctx.measureText(c).width);
    const total = widths.reduce((a,b) => a+b,0);
    if (!total) return;
    const radius = l.radius * units, sign = l.arc === 'top' ? 1 : -1;
    // O arco de baixo mantém as letras em pé. Evitar uma segunda volta.
    const fit = Math.min(1, Math.PI * 1.90 * radius / total);
    let offset = -total / 2;
    chars.forEach((c,i) => {
      ctx.save();
      ctx.rotate(sign * (offset + widths[i]/2) * fit / radius);
      ctx.translate(0,-sign * radius);
      ctx.scale(fit,fit);
      ctx.fillText(c,0,0);
      ctx.restore();
      offset += widths[i];
    });
  }
  function paint(ctx,layout,layers,images) {
    for (const l of layers || []) {
      if (l.hidden) continue;
      ctx.save();
      ctx.translate(layout.w/2 + l.x, layout.h/2 + l.y);
      ctx.rotate(l.angle * Math.PI / 180);
      if (l.type === 'text') paintText(ctx,l);
      else if (l.type === 'image') {
        const im = images.get(l.src);
        if (im) {
          const scale = l.size / Math.max(im.width,im.height);
          const w = im.width * scale, h = im.height * scale;
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(im,-w/2,-h/2,w,h);
        }
      }
      ctx.restore();
    }
  }

  let index = -1, owner, loading = false;
  const allLayers = () => selected().layers || [];
  const editable = () => allLayers().filter(l => l.type !== 'base');
  const current = () => editable()[index];
  function commit(list,key = '',showBase = baseVisible(allLayers())) {
    const layers = showBase ? list : [{type:'base',hidden:true},...list];
    update({layers}, key ? 'layer-'+s.active+'-'+index+'-'+key : '');
  }
  function patch(values,key) {
    const list = editable(), layer = list[index];
    if (!layer || Object.keys(values).every(k => values[k] === layer[k])) return;
    list[index] = {...layer,...values};
    commit(list,key);
  }
  function start() {
    const item = current();
    if (!item || item.hidden) return null;
    return {item,index,owner,gesture:performance.now()};
  }
  function drag(origin,dx,dy,scale = 1) {
    if (!origin || origin.owner !== owner || origin.index !== index) return;
    const l = origin.item;
    patch({x:limit('x',l.x + dx), y:limit('y',l.y + dy), size:limit('size',l.size * scale)},
      'drag-'+origin.gesture);
  }

  const paths = {
    text:'M4 6V4h16v2M12 4v16m-4 0h8',
    image:'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2M3 17l4-4 3 3 6-6 5 5M10 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0',
    show:'M2 12Q12-4 22 12Q12 28 2 12M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
    hide:'M3 3l18 18M9 5q7-2 13 7l-3 4M5 8l-3 4q6 9 13 7',
    up:'M6 15l6-6 6 6',down:'M6 9l6 6 6-6',
    copy:'M10 8h9q2 0 2 2v9q0 2-2 2h-9q-2 0-2-2v-9q0-2 2-2M4 16H3V5q0-2 2-2h11v1'
  };
  const icon = name => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[name]+'"/></svg>';
  const numberInput = (k,title,unit = 'mm') =>
    '<label class="input"><input aria-label="'+title+'" data-layer-number="'+k+
    '" type="text" maxlength="8" autocomplete="off" inputmode="'+
    (bounds[k][0] < 0 ? 'text' : 'decimal')+'">'+unit+'</label>';
  const slider = (k,title,unit) =>
    '<div class="slider" id="ly-'+k+'-row"><label for="ly-'+k+'">'+title+'</label>'+
    '<input type="range" id="ly-'+k+'" min="'+bounds[k][0]+'" max="'+bounds[k][1]+'" step="'+
    (k === 'angle' ? 1 : .1)+'">'+numberInput(k,title,unit)+'</div>';
  function init() {
    $('layers').innerHTML = `
      <div class="group ly-stack">
        <div class="title">
          <h2>Camadas</h2>
          <label class="select"><select id="ly-art" aria-label="Arte para editar"></select>${icon('down')}</label>
        </div>
        <div class="ly-add">
          <button class="outline" id="ly-new">${icon('text')}Adicionar texto</button>
          <button class="outline" id="ly-upload">${icon('image')}Imagem</button>
          <input type="file" hidden id="ly-file" accept="image/png,image/jpeg,image/webp,image/avif,image/heic,image/heif">
        </div>
        <div id="ly-list"></div>
        <p id="ly-empty">Adicione texto ou um logotipo a esta arte. Para começar com o fundo vazio, oculte a imagem de base.</p>
      </div>
      <div id="ly-editor" class="group" hidden>
        <div class="title">
          <h2 id="ly-heading"></h2>
          <button class="link" id="ly-copy">${icon('copy')}Duplicar</button>
          <button class="link" id="ly-delete">Excluir</button>
        </div>
        <p id="ly-warning" hidden>Camada oculta na prévia e no PDF. Toque no olho para exibi-la.</p>
        <div id="ly-text-tools">
          <label class="input"><input type="text" id="ly-text" aria-label="Texto da camada" maxlength="180" placeholder="Escreva aqui"></label>
          <div class="ly-style">
            <button class="outline" id="ly-bold" aria-label="Negrito" title="Negrito">N</button>
            <div id="ly-colors"></div>
            <input id="ly-color" type="color" aria-label="Cor personalizada do texto" title="Cor personalizada">
          </div>
          <div class="segments" id="ly-arc">
            <button>Reto</button><button>Arco superior</button><button>Arco inferior</button>
          </div>
        </div>
        ${slider('size','Tamanho')}
        ${slider('radius','Raio')}
        ${slider('angle','Rotação','°')}
        <div class="position"><span>Posição</span><button class="link" id="ly-center">Centralizar</button></div>
        <div class="pair">
          <div><span class="numberLabel">Horizontal</span>${numberInput('x','Posição horizontal da camada')}</div>
          <div><span class="numberLabel">Vertical</span>${numberInput('y','Posição vertical da camada')}</div>
        </div>
        <p id="ly-help"></p>
      </div>`;
    $('ly-art').onchange = () => {
      s.active = Number($('ly-art').value);
      changeMode('one');
    };
    $('ly-new').onclick = () => {
      const d = Math.min(L.w,L.h);
      add({type:'text',size:limit('size',d*.12),hidden:false,x:0,y:0,angle:0,text:'Seu texto',
        color:'#202128',bold:true,arc:'straight',radius:limit('radius',d*.38)});
    };
    $('ly-upload').onclick = () => $('ly-file').click();
    $('ly-file').onchange = addImage;
    $('ly-copy').onclick = () => {
      const l = current();
      if (l) add({...l,x:limit('x',l.x + 1),y:limit('y',l.y + 1),hidden:false});
    };
    $('ly-delete').onclick = () => {
      const list = editable();
      if (!list[index]) return;
      list.splice(index,1);
      index = Math.min(index,list.length-1);
      commit(list);
      notify('Camada excluída. Use Desfazer para recuperar.');
    };
    $('ly-center').onclick = () => patch({x:0,y:0});
    $('ly-text').oninput = e => patch({text:e.target.value},'text');
    $('ly-text').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };
    $('ly-bold').onclick = () => patch({bold:!current().bold});
    $('ly-color').oninput = e => patch({color:e.target.value},'color');
    for (const [name,color] of [['Escuro','#202128'],['Branco','#ffffff'],['Violeta','#6743ed'],
      ['Coral','#df493d'],['Dourado','#e7aa39'],['Verde','#127b68']]) {
      const b = document.createElement('button');
      b.style.backgroundColor = color;
      b.dataset.ink = color;
      b.title = name;
      b.setAttribute('aria-label','Cor do texto · '+name);
      b.onclick = () => patch({color});
      $('ly-colors').append(b);
    }
    Array.from($('ly-arc').children).forEach((b,i) => {
      b.onclick = () => patch({arc:arcs[i]});
    });
    for (const k of ['angle','size','radius']) {
      $('ly-'+k).oninput = e => patch({[k]:limit(k,+e.target.value)},k);
    }
    for (const input of $('layers').querySelectorAll('[data-layer-number]')) {
      const k = input.dataset.layerNumber;
      const value = () => input.value.trim() ? Number(input.value.trim().replace(',','.')) : NaN;
      input.onfocus = () => input.select();
      input.oninput = () => {
        const v = value();
        if (v >= bounds[k][0] && v <= bounds[k][1]) patch({[k]:limit(k,v)},k);
      };
      input.onblur = () => {
        if (!current()) return;
        const v = value();
        if (Number.isFinite(v)) patch({[k]:limit(k,v)},k);
        input.value = fmt(current()[k]);
      };
      input.onkeydown = e => {
        if (e.key === 'Enter') input.blur();
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          const delta = (e.key === 'ArrowDown' ? -1 : 1) * (k === 'angle' || e.shiftKey ? 1 : .1);
          const next = limit(k,current()[k] + delta);
          input.value = fmt(next);
          patch({[k]:next},k);
        }
      };
    }
  }

  function openEditor(focusText = false) {
    changeMode('one');
    if (focusText && matchMedia('(pointer:fine)').matches) {
      $('ly-text').focus({preventScroll:true});
      $('ly-text').select();
    }
    const scroll = $('scroll');
    const box = $('ly-editor').getBoundingClientRect(), frame = scroll.getBoundingClientRect();
    if (box.top + Math.min(240,box.height) > frame.bottom) scroll.scrollTop += box.top - frame.top;
  }
  function add(layer) {
    const list = editable();
    if (list.length >= maxLayers) return notify('Limite de '+maxLayers+' camadas por arte.');
    if (layer.type === 'image') {
      const cost = projectWeight(s.arts);
      if (cost + layer.src.length > 60000000) return notify('Projeto muito grande. Use uma imagem menor.');
    }
    index = list.length;
    commit([...list,layer]);
    $('ly-list').scrollTop = 0;
    openEditor(layer.type === 'text');
    return true;
  }
  async function addImage() {
    const file = $('ly-file').files[0], target = selected();
    $('ly-file').value = '';
    if (!file || loading) return;
    loading = true;
    $('ly-upload').disabled = true;
    try {
      const {a,im} = await readPiece(file);
      if (target !== selected() || tab !== 'layers') throw Error('A arte mudou. Adicione a imagem novamente.');
      const hadImage = images.has(a.src);
      images.set(a.src,im);
      if (!add({type:'image',src:a.src,file:a.file,hidden:false,size:limit('size',Math.min(L.w,L.h)*.42),
        x:0,y:0,angle:0}) && !hadImage) images.delete(a.src);
    } catch (e) {
      notify(e.message);
    } finally {
      loading = false;
      syncUI();
    }
  }

  function button(name,action) {
    const b = document.createElement('button');
    b.title = name;
    b.setAttribute('aria-label',name);
    b.onclick = action;
    return b;
  }
  function makeRow(i) {
    const row = document.createElement('div');
    row.className = 'ly-row';
    const select = button('Editar camada',() => {index = i; openEditor();});
    select.className = 'ly-label';
    const symbol = document.createElement('span'), name = document.createElement('span');
    select.append(symbol,name);
    row.append(select);
    if (i === -1) {
      name.textContent = 'Imagem de base';
      symbol.innerHTML = icon('image');
      select.disabled = true;
      select.removeAttribute('aria-label');
      select.removeAttribute('title');
    } else {
      for (const step of [1,-1]) {
        const move = button(step > 0 ? 'Trazer para frente' : 'Enviar para trás',() => {
          const list = editable(), j = i+step;
          if (!list[j]) return;
          [list[i],list[j]] = [list[j],list[i]];
          index = j;
          commit(list);
          $('ly-list').children[list.length-1-index].scrollIntoView({block:'nearest'});
        });
        move.innerHTML = icon(step > 0 ? 'up' : 'down');
        row.append(move);
      }
    }
    row.append(button('Ocultar',() => {
      if (i === -1) return commit(editable(),'',!baseVisible(allLayers()));
      const list = editable();
      list[i] = {...list[i],hidden:!list[i].hidden};
      commit(list);
    }));
    return row;
  }
  function setPressed(el,selected) {
    el.classList.toggle('active',selected);
    el.setAttribute('aria-pressed',selected);
  }
  function syncRows(list) {
    const stack = $('ly-list');
    if (stack.childElementCount !== list.length+1) {
      stack.replaceChildren();
      for (let i=list.length-1;i>=-1;i--) stack.append(makeRow(i));
    }
    for (let i=list.length-1;i>=-1;i--) {
      const l = list[i], row = stack.children[list.length-1-i];
      const label = row.firstChild, visibility = row.lastChild;
      const hidden = i === -1 ? !baseVisible(allLayers()) : l.hidden;
      if (l) {
        const title = l.type === 'text' ? l.text || 'Texto vazio' : l.file;
        label.lastChild.textContent = title;
        label.title = title;
        label.setAttribute('aria-label','Editar '+title);
        if (label.dataset.type !== l.type) {
          label.dataset.type = l.type;
          label.firstChild.innerHTML = icon(l.type);
        }
        row.children[1].disabled = i === list.length-1;
        row.children[2].disabled = i === 0;
        row.classList.toggle('active',i === index);
        setPressed(label,i === index);
      }
      if (visibility.dataset.hidden !== String(hidden)) {
        visibility.dataset.hidden = String(hidden);
        visibility.innerHTML = icon(hidden ? 'hide' : 'show');
        row.classList.toggle('ly-hidden',hidden);
      }
      visibility.title = (hidden ? 'Exibir ' : 'Ocultar ')+label.lastChild.textContent;
      visibility.setAttribute('aria-label',visibility.title);
    }
  }
  function syncUI() {
    if (tab !== 'layers' || !$('ly-art')) return;
    const list = editable(), art = $('ly-art');
    if (owner !== selected().src || index >= list.length || index < 0) index = list.length-1;
    owner = selected().src;
    while (art.options.length > s.arts.length) art.remove(art.options.length-1);
    s.arts.forEach((a,i) => {
      const option = art.options[i] || art.appendChild(document.createElement('option'));
      option.value = i;
      option.textContent = artName(a);
    });
    art.value = s.active;
    $('ly-new').disabled = $('ly-copy').disabled = list.length >= maxLayers;
    $('ly-upload').disabled = $('ly-new').disabled || loading;
    $('ly-empty').hidden = list.length > 0;
    syncRows(list);
    const l = list[index];
    $('ly-editor').hidden = !l;
    if (!l) return;
    const isText = l.type === 'text', curved = isText && l.arc !== 'straight';
    txt('ly-heading',isText ? 'Texto' : 'Imagem');
    $('ly-warning').hidden = !l.hidden;
    $('ly-text-tools').hidden = !isText;
    $('ly-radius-row').hidden = !curved;
    if (isText) {
      if ($('ly-text').value !== l.text) $('ly-text').value = l.text;
      $('ly-color').value = l.color;
      setPressed($('ly-bold'),l.bold);
      for (const b of $('ly-colors').children) setPressed(b,b.dataset.ink === l.color.toLowerCase());
      Array.from($('ly-arc').children).forEach((b,i) => setPressed(b,l.arc === arcs[i]));
    }
    const d = Math.min(L.w,L.h);
    for (const k of ['angle','size','radius']) {
      if (k === 'radius' && !curved) continue;
      const range = $('ly-'+k);
      if (k !== 'angle') range.max = Math.max(l[k],Math.ceil(d*(k === 'radius' ? .6 : isText ? .5 : 1.5)));
      range.value = l[k];
      range.style.setProperty('--p',100*(l[k] - range.min)/(range.max - range.min)+'%');
    }
    for (const input of $('layers').querySelectorAll('[data-layer-number]')) {
      const k = input.dataset.layerNumber;
      if (k in l && input !== document.activeElement) input.value = fmt(l[k]);
    }
    txt('ly-help','Na prévia da etiqueta, arraste a camada selecionada ou use dois dedos para mudar o tamanho.'+
      (curved ? ' O raio ajusta a curva. Textos longos diminuem para caber em uma volta.' :
      isText ? '' : ' O tamanho indica o maior lado.'));
  }
  return {init,sync:syncUI,validate,sources,paint,baseVisible,start,drag};
})();
