'use strict';
// A imagem PNG acompanha o projeto. O texto permite editar o código sem conexão.
const QRLabel = (() => {
  const pixels = 8, max = 500;
  const valid = text => typeof text === 'string' && text.length <= 2*max &&
    text.trim().length > 0 && Array.from(text).length <= max;
  function draw(canvas,text) {
    if (!valid(text)) throw Error('Digite um texto ou link de até '+max+' caracteres.');
    const {size,data} = encodeQR(text,{border:4,ecc:'M',boostEcc:true});
    canvas.width = canvas.height = size * pixels;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.fillStyle = '#000';
    data.forEach((row,y) => row.forEach((dark,x) => {
      if (dark) ctx.fillRect(x*pixels,y*pixels,pixels,pixels);
    }));
  }
  // Verifique os quatro cantos da margem branca na etiqueta já girada e deslocada.
  function clipped(layer,layout) {
    const a = layer.angle * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a);
    const w = layout.w / 2, h = layout.h / 2, r = layout.radius;
    const offsets = [-layer.size/2,layer.size/2];
    return offsets.some(dx => offsets.some(dy => {
      const x = Math.abs(layer.x + cos*dx - sin*dy);
      const y = Math.abs(layer.y + sin*dx + cos*dy);
      if (layout.shape === 'circle') return (x/w)**2 + (y/h)**2 > 1;
      return Math.hypot(Math.max(0,x-w+r),Math.max(0,y-h+r)) > r;
    }));
  }
  function hint(layer,layout,image,factor=1) {
    if (clipped(layer,layout)) return 'A margem branca sai da etiqueta. Centralize ou diminua o QR Code.';
    if (image && layer.size*factor < image.width / pixels * .35)
      return 'A leitura pode ficar difícil. Amplie o QR Code ou encurte o conteúdo.';
    return 'Preserve a margem branca e teste a leitura na etiqueta impressa.';
  }
  return {max,valid,draw,hint};
})();

// As camadas são locais a cada arte. A primeira é a mais ao fundo.
// A marca opcional "base" suprime a arte original sem perder o arquivo.
const Layers = (() => {
  const maxLayers = 16;
  const bounds = {size:[.1,500], radius:[.1,500], x:[-500,500], y:[-500,500], angle:[-180,180]};
  const arcs = ['straight','top','bottom'];
  const fonts = [
    ['DM','DM Sans','Padrão'],
    ['Dancing','Dancing Script','Manuscrita'],
    ['Fredoka','Fredoka','Infantil'],
    ['Cormorant','Cormorant Garamond','Elegante'],
    ['Limelight','Limelight','Decorativa']
  ];
  const effects = [
    ['gradient','Degradê','#9953ef'],
    ['outline','Contorno','#ffffff',4,15],
    ['shadow','Sombra','#15102f',10,30]
  ];
  const loadFonts = () => fonts.slice(1).map(([id]) => document.fonts.load('400 16px '+id));
  const colorValue = value => typeof value === 'string' && /^#[a-f0-9]{6}$/i.test(value);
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
      if (l.locked !== undefined) {
        check(typeof l.locked === 'boolean');
        props.locked = l.locked;
      }
      if (type === 'code') return Codes.validate(l,props);
      if (type === 'image') {
        const {file,src} = l;
        check(typeof file === 'string' && file.length <= 100 && typeof src === 'string' &&
          src.length < 60000000 && /^data:image\/(png|jpg|jpeg|webp|avif);base64,[a-z0-9+/]+=*$/i.test(src));
        if (l.qrText !== undefined) {
          check(QRLabel.valid(l.qrText) && src.startsWith('data:image/png;base64,'));
          props.qrText = l.qrText;
        }
        return {...props,file,src};
      }
      const {text,color,bold,arc,radius} = l;
      check(type === 'text' && typeof text === 'string' && text.length <= 180 &&
        colorValue(color) && typeof bold === 'boolean' &&
        arcs.includes(arc) && Number.isFinite(radius) && limit('radius',radius) === radius);
      if (l.font !== undefined) {
        check(fonts.some(([id]) => id === l.font));
        props.font = l.font;
      }
      for (const [key,,,,max] of effects) {
        if (l[key] !== undefined) {
          check(l[key] === '' || colorValue(l[key]));
          props[key] = l[key];
        }
        const amount = key+'Size';
        if (max && l[amount] !== undefined) {
          check(Number.isInteger(l[amount]) && l[amount] >= 1 && l[amount] <= max);
          props[amount] = l[amount];
        }
      }
      return {...props,text,color,bold,arc,radius};
    });
  }

  // Medir em unidades maiores evita arredondar o tamanho de uma fonte pequena em mm.
  const units = 32;
  const segmenter = typeof Intl !== 'undefined' && Intl.Segmenter ?
    new Intl.Segmenter('pt-BR',{granularity:'grapheme'}) : null;
  function setFont(ctx,l) {
    ctx.font = (l.bold ? '700 ' : '400 ') + l.size * units + 'px '+(l.font || 'DM')+', Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
  }
  // Deslocamentos e espessura seguem a escala da letra, inclusive no PDF e nos arcos.
  function paintRun(ctx,l,value,width) {
    const height = l.size * units;
    const args = width > 0 ? [value,0,0,width*units] : [value,0,0];
    if (l.shadow) {
      const d = (l.shadowSize ?? 10) * height / 100;
      ctx.save();
      ctx.translate(d,d);
      ctx.fillStyle = l.shadow;
      ctx.globalAlpha = .65;
      ctx.fillText(...args);
      ctx.restore();
    }
    if (l.outline) {
      ctx.lineJoin = 'round';
      ctx.lineWidth = (l.outlineSize ?? 4) * height / 50;
      ctx.strokeStyle = l.outline;
      ctx.strokeText(...args);
    }
    if (l.gradient) {
      const fill = ctx.createLinearGradient(0,-height*.32,0,height*.32);
      fill.addColorStop(0,l.color);
      fill.addColorStop(1,l.gradient);
      ctx.fillStyle = fill;
    } else ctx.fillStyle = l.color;
    ctx.fillText(...args);
  }
  // A exportação SVG reutiliza os mesmos avanços e transformações de cada letra.
  function paintText(ctx,l,run = paintRun) {
    ctx.scale(1 / units,1 / units);
    setFont(ctx,l);
    if (l.arc === 'straight') {
      run(ctx,l,l.text,l.maxWidth,units);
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
      run(ctx,l,c,undefined,units);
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
      else if (l.type === 'code') Codes.paint(ctx,l);
      else if (l.type === 'image') {
        const im = images.get(l.src);
        if (im) {
          const scale = l.size / Math.max(im.width,im.height);
          const w = im.width * scale, h = im.height * scale;
          ctx.imageSmoothingEnabled = !l.qrText;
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
    if (layer?.locked) {
      // Mudar o texto ou o conteúdo de um código continua permitido.
      values = {...values};
      for (const k of Object.keys(bounds)) delete values[k];
    }
    if (!layer || Object.keys(values).every(k => values[k] === layer[k])) return;
    list[index] = {...layer,...values};
    commit(list,key);
  }
  // A borda da figurinha reduz todo o desenho em torno do centro. Compense
  // essa redução para que as medidas da cópia sejam as efetivamente impressas.
  function copyPlan(project,layer,mode,grid) {
    const {arts,active} = project, source = arts[active];
    if (project.batch || !layer || layer.type === 'base' || !source?.layers.includes(layer) ||
      !['mm','fit'].includes(mode)) throw Error('Selecione uma camada da arte atual.');
    const [original] = validate([layer]);
    if (original.type === 'code') Codes.validateProject({arts:[{layers:[original]}]});
    const before = tileGrid(project,grid,active);
    const factor = stickerScale(before,source.sticker);
    const destinations = [];
    arts.forEach((art,id) => {
      if (id === active) return;
      const g = tileGrid(project,grid,id), target = {id,g,art};
      destinations.push(target);
      if (art.layers.filter(l => l.type !== 'base').length >= maxLayers) {
        target.error = 'Limite de '+maxLayers+' camadas.';
        return;
      }
      const ratio = mode === 'fit' ? Math.min(g.w/before.w,g.h/before.h) : 1;
      const scale = ratio * factor / stickerScale(g,art.sticker);
      const copy = {...original};
      const keys = ['size','x','y'];
      if (copy.type === 'text' && copy.arc !== 'straight') keys.push('radius');
      for (const k of keys) {
        const n = +(original[k]*scale).toFixed(2);
        if (!Number.isFinite(n) || n !== limit(k,n)) {
          target.error = 'Medida fora do limite. Mude o modo de cópia ou ajuste a camada.';
          return;
        }
        copy[k] = n;
      }
      target.copy = copy;
      target.art = {...art,layers:[...art.layers,copy]};
    });
    return destinations;
  }
  function copyToArts(project,layer,ids,mode,grid = layout(project)) {
    const targets = copyPlan(project,layer,mode,grid);
    if (!Array.isArray(ids) || !ids.length) throw Error('Escolha pelo menos uma arte.');
    const arts = project.arts.slice(), seen = new Set();
    for (const id of ids) {
      const target = targets.find(t => t.id === id);
      if (!target || seen.has(id)) throw Error('Escolha destinos diferentes da arte atual.');
      if (target.error) throw Error(target.error);
      seen.add(id);
      arts[id] = target.art;
    }
    if (projectWeight(arts) > 60000000) throw Error('Projeto muito grande. Escolha menos artes ou use uma imagem menor.');
    return arts;
  }
  function shareLayer() {
    const layer = current(), project = {...s}, grid = L;
    if (!layer || project.batch || project.arts.length < 2) return;
    if (busy || loading || importing || !ready()) return notify('Aguarde o carregamento e tente de novo.');
    modal('Copiar para outras artes',
      '<div id="ly-share-box"><p id="ly-source"></p>'+
      '<div class="segments" role="group" aria-label="Tamanho e posição">'+
      '<button id="ly-mm">Manter em mm</button><button id="ly-fit">Proporcional</button></div>'+
      '<p id="ly-scale-note"></p>'+
      '<label class="ly-check"><input id="ly-all" type="checkbox">Todas as disponíveis</label>'+
      '<div id="ly-targets" class="ly-target-list" role="group" aria-label="Artes de destino"></div>'+
      '<p role="status" id="ly-summary"></p><button id="ly-apply" class="primary">Copiar camada</button></div>');
    const source = layer.type === 'text' ? layer.text.trim() || 'Texto vazio' : layer.file;
    txt('ly-source',artName(selected())+' · '+source+(layer.hidden ? ' · Oculta' : '')+
      (layer.locked ? ' · Posição travada' : ''));
    const box = $('ly-share-box'), list = $('ly-targets'), all = $('ly-all'), apply = $('ly-apply');
    const fields = [], weight = projectWeight(project.arts);
    let mode;
    const selections = () => fields.filter(f => !f.input.disabled && f.input.checked).map(f => f.id);
    function summarize() {
      const n = selections().length, available = fields.filter(f => !f.input.disabled).length;
      all.disabled = !available;
      all.indeterminate = n > 0 && n < available;
      all.checked = n > 0 && n === available;
      const large = layer.type === 'image' && weight + n*layer.src.length > 60000000;
      apply.disabled = !n || large;
      txt('ly-summary',large ? 'Projeto muito grande. Escolha menos artes ou use uma imagem menor.' :
        !available ? 'Nenhuma arte disponível. Confira os avisos acima.' :
        !n ? 'Marque onde copiar. A prévia mostra o resultado em cada arte.' :
        n+(n === 1 ? ' arte selecionada.' : ' artes selecionadas.')+' A cópia fica na frente e pode ser editada separadamente.');
    }
    function preview(value) {
      mode = value;
      setPressed($('ly-mm'),mode === 'mm');
      setPressed($('ly-fit'),mode === 'fit');
      txt('ly-scale-note',mode === 'mm' ?
        'Mantém o tamanho e a distância até o centro da etiqueta em milímetros.' :
        'Ajusta o tamanho e a distância até o centro pela menor proporção entre as medidas, sem esticar.');
      const plan = copyPlan(project,layer,mode,grid);
      plan.forEach(({id,g,art,copy,error},i) => {
        if (!fields[i]) {
          const row = document.createElement('label');
          row.innerHTML = '<input type="checkbox"><canvas width="1" height="1" class="artThumb" aria-hidden="true"></canvas>'+
            '<span><strong></strong><small></small><small class="ly-target-warning"></small></span>';
          const input = row.querySelector('input');
          input.onchange = summarize;
          row.querySelector('strong').textContent = artName(art);
          row.querySelector('small').textContent = fmt(g.w)+' × '+fmt(g.h)+' mm';
          list.append(row);
          fields.push({id,input,warning:row.querySelector('.ly-target-warning')});
        }
        const {input,warning} = fields[i];
        input.disabled = !!error;
        if (error) input.checked = false;
        warning.textContent = error || (copy.hidden ? '' :
          clipped(copy,g,images) ? 'Parte da camada sai da etiqueta.' :
          copy.type === 'code' ? Codes.warning(copy,g,project.safe,stickerScale(g,art.sticker)) : '');
      });
      // A mesma fila de miniaturas do painel Imagens trabalha uma arte por vez.
      ArtThumbs.sync(list,{...project,active:0,arts:plan.map(t => t.art)},grid,fontsLoaded);
      summarize();
    }
    $('ly-mm').onclick = () => preview('mm');
    $('ly-fit').onclick = () => preview('fit');
    all.onchange = () => {
      for (const {input} of fields) if (!input.disabled) input.checked = all.checked;
      summarize();
    };
    apply.onclick = () => {
      const ids = selections();
      let arts;
      try {
        if (project.arts !== s.arts || project.active !== s.active || layer !== current() || busy || importing)
          throw Error('A arte mudou. Abra a opção de copiar novamente.');
        arts = copyToArts(project,layer,ids,mode,grid);
      } catch (error) { txt('ly-summary',error.message); return; }
      $('dialog').close();
      update({arts});
      notify('Camada copiada para '+ids.length+(ids.length === 1 ? ' arte.' : ' artes.')+' Use Desfazer para voltar.');
    };
    $('dialog').addEventListener('close',() => box.remove(),{once:true});
    preview('mm');
  }
  // Compare a aparência efetiva. Projetos antigos podem omitir a fonte, os
  // efeitos desligados e as medidas padrão. A cópia só troca os campos visuais.
  function withTextStyle(target,source) {
    if (target.locked) return target;
    const next = {...target};
    let changed = false;
    function take(key,fallback,enabled=true) {
      const value = l => colorValue(l[key]) ? l[key].toLowerCase() : l[key] ?? fallback;
      if (enabled && value(target) !== value(source)) changed = true;
      if (source[key] === undefined) delete next[key];
      else next[key] = source[key];
    }
    take('font','DM');
    take('bold',false);
    take('color');
    for (const [key,,,initial,max] of effects) {
      take(key,'');
      if (max) take(key+'Size',initial,!!source[key]);
    }
    return changed ? next : target;
  }
  function layerPreview(canvas,grid,art,layers,batch,row) {
    const piece = Batch.forRow({...art,layers},batch,row,grid);
    const ratio = 440/Math.max(grid.w,grid.h);
    canvas.width = Math.max(1,Math.round(grid.w*ratio));
    canvas.height = Math.max(1,Math.round(grid.h*ratio));
    paintLabel(canvas,grid,{...s,...formatOf(s),...piece},getArt(art));
    return piece.layers;
  }
  function copyTextStyle() {
    const art = selected(), initial = allLayers(), source = current();
    if (source?.type !== 'text' || !initial.some(l => l !== source && l.type === 'text')) return;
    if (busy || loading || importing || !ready()) return notify('Aguarde o carregamento e tente de novo.');
    const grid = L, batch = s.batch, row = Batch.index;
    modal('Copiar estilo de texto',
      '<div id="ly-style-box"><p id="ly-style-source"></p>'+
      '<p>Copie fonte, negrito, cor e efeitos. Cada texto mantém seu tamanho, posição e curva.</p>'+
      '<canvas id="ly-style-preview" aria-label="Prévia da etiqueta com o estilo escolhido"></canvas>'+
      '<p id="ly-style-batch" hidden></p>'+
      '<label class="ly-check"><input type="checkbox" id="ly-style-all">Todos os disponíveis</label>'+
      '<div id="ly-style-targets" class="ly-target-list" role="group" aria-label="Textos de destino"></div>'+
      '<p id="ly-style-info" role="status"></p>'+
      '<button class="primary" id="ly-style-apply" disabled>Aplicar estilo</button></div>');
    const list = $('ly-style-targets'), all = $('ly-style-all'), apply = $('ly-style-apply');
    const title = i => (initial.length-i)+' · '+(initial[i].text.trim() || 'Texto vazio');
    txt('ly-style-source','Estilo da camada '+title(initial.indexOf(source)));
    if (batch) {
      $('ly-style-batch').hidden = false;
      txt('ly-style-batch','Prévia do registro '+(row+1)+'. O estilo vale para toda a lista.');
    }
    const fields = [];
    for (let i=initial.length-1;i>=0;i--) {
      const target = initial[i];
      if (target === source || target.type !== 'text') continue;
      const next = withTextStyle(target,source);
      const label = document.createElement('label');
      label.innerHTML = '<input type="checkbox"><span><strong></strong><small></small></span>';
      const input = label.querySelector('input');
      input.disabled = next === target;
      label.querySelector('strong').textContent = title(i);
      const reason = target.locked ? 'Posição travada' : input.disabled ? 'Já tem este estilo' : '';
      label.querySelector('small').textContent = [reason,target.hidden ? 'Oculto' : ''].filter(Boolean).join(' · ');
      list.append(label);
      if (!input.disabled) {
        fields.push({input,i,next});
        input.onchange = preview;
      }
    }
    all.disabled = !fields.length;
    all.onchange = () => {
      for (const {input} of fields) input.checked = all.checked;
      preview();
    };
    let prepared;
    function preview() {
      const checked = fields.filter(f => f.input.checked), n = checked.length;
      all.indeterminate = n > 0 && n < fields.length;
      all.checked = n > 0 && n === fields.length;
      const layers = initial.slice();
      for (const {i,next} of checked) layers[i] = next;
      const canvas = $('ly-style-preview');
      let risk;
      try {
        const rendered = layerPreview(canvas,grid,art,layers,batch,row);
        const margin = safeInset(), factor = stickerScale(grid,art.sticker);
        risk = Math.max(0,...checked.map(({i}) => fitRisk(rendered[i],grid,images,margin,factor)));
        canvas.hidden = false;
      } catch (error) {
        apply.disabled = canvas.hidden = true;
        txt('ly-style-info',error.message || 'Não foi possível mostrar a prévia.');
        return;
      }
      txt('ly-style-info',!fields.length ? 'Nenhum texto disponível. Confira os avisos acima.' :
        !n ? 'Marque os textos para ver o resultado.' :
        n+(n===1 ? ' texto selecionado.' : ' textos selecionados.')+
        (risk===2 ? ' Parte do texto sai da etiqueta.' : risk ? ' Há texto perto do corte.' : ''));
      prepared = layers;
      apply.disabled = !n;
    }
    apply.onclick = () => {
      if (apply.disabled) return;
      if (busy || loading || importing || selected()!==art || allLayers()!==initial || source!==current() ||
        s.batch!==batch || Batch.index!==row || L!==grid) {
        txt('ly-style-info','A arte mudou. Abra a opção de copiar novamente.');
        apply.disabled = true;
        return;
      }
      $('dialog').close();
      update({layers:prepared});
      notify('Estilo aplicado. Use Desfazer para voltar.');
    };
    preview();
  }
  // Cada linha vira uma camada comum. Use a mesma fonte e a mesma medida
  // de tinta da impressão, inclusive nas linhas mais estreitas de uma oval.
  function textLines(value,g,available,margin=0,factor=1,batch=null,row=0) {
    if (value.length>8192) throw Error('Cole até 16 linhas com até 180 caracteres por linha.');
    const lines = value.split(/\r\n?|\n|\u2028|\u2029/).map(line=>line.trim()).filter(Boolean);
    if (!lines.length) throw Error('Digite ou cole pelo menos uma linha de texto.');
    if (lines.length>available) throw Error('Você colou '+lines.length+' linhas. '+
      (available===1 ? 'Só há uma camada livre.' : 'Há '+available+' camadas livres.')+' O limite é de '+maxLayers+' por arte.');
    const long = lines.findIndex(line=>line.length>180);
    if (long!==-1) throw Error('Encurte a linha de texto '+(long+1)+' para até 180 caracteres.');
    const d = Math.min(g.w,g.h), templates = lines.map(text=>({
      type:'text',hidden:false,x:0,y:0,angle:0,size:1,text,bold:false,color:'#202128',arc:'straight',radius:limit('radius',d*.38)
    }));
    // A planilha conserva os marcadores e só troca os valores na medição.
    const actual = batch ? Batch.forRow({layers:templates},batch,row,g).layers : templates;
    function trial(size) {
      const layers = [];
      let last = -Infinity;
      for (const [i,item] of actual.entries()) {
        const y = limit('y',(i-(lines.length-1)/2)*size*1.4);
        const layer = {...templates[i],size,y};
        let bottom = y+size*.5;
        const risk = visitEdges({...layer,text:item.text},null,(x,dy)=>{
          bottom = Math.max(bottom,y+dy);
          return y+dy<last+size*.1 || outsideLabel(g,x,y+dy) || outsideLabel(g,x*factor,(y+dy)*factor,margin);
        });
        if (risk || outsideLabel(g,0,y*factor,margin)) return null;
        last = bottom;
        layers.push(layer);
      }
      return layers;
    }
    let lo = Math.round(bounds.size[0]*100), hi = Math.max(lo,Math.floor(Math.min(8,d*.18)*100)), best;
    while (lo<=hi) {
      const mid = Math.floor((lo+hi)/2), layers = trial(mid/100);
      if (layers) { best=layers; lo=mid+1; }
      else hi=mid-1;
    }
    if (!best) throw Error('O texto não cabe na área segura. Encurte as linhas ou aumente a etiqueta.');
    return best;
  }
  function pasteLines() {
    if (busy || loading || importing || !ready()) return notify('Aguarde o carregamento e tente de novo.');
    const art = selected(), grid = L, batch = s.batch, row = Batch.index;
    const initial = allLayers(), available = maxLayers-editable().length;
    if (!available) return notify('Limite de '+maxLayers+' camadas. Exclua uma para colar texto.');
    const margin = safeInset(), factor = stickerScale(grid,art.sticker);
    const existing = (baseVisible(initial) && art.src!==blankImage) || initial.some(l=>!l.hidden);
    modal('Colar várias linhas',
      '<div id="ly-paste-box"><label for="ly-lines">Uma camada editável por linha</label>'+
      '<p id="ly-line-limit"></p><p id="ly-line-fields" hidden></p>'+
      '<textarea id="ly-lines" rows="4" aria-describedby="ly-line-limit ly-line-fields" placeholder="Ana Silva&#10;Rua das Flores, 12&#10;Curitiba · PR"></textarea>'+
      '<canvas id="ly-line-preview" aria-label="Prévia da etiqueta com os novos textos" hidden></canvas>'+
      '<p id="ly-line-result" role="status"></p><p id="ly-line-warning" hidden>O texto ficará na frente e poderá cobrir a arte. Confira a prévia antes de adicionar.</p>'+
      '<button id="ly-insert" class="primary" disabled>Adicionar textos</button></div>');
    const input = $('ly-lines'), canvas = $('ly-line-preview'), apply = $('ly-insert');
    txt('ly-line-limit',(available===1 ? 'Uma camada livre' : available+' camadas livres')+
      ' de '+maxLayers+'. Até 180 caracteres por linha. Linhas vazias são ignoradas.');
    $('ly-line-warning').hidden = !existing;
    if (batch) {
      $('ly-line-fields').hidden = false;
      txt('ly-line-fields','Use os campos '+batch.fields.map(f=>'{'+f+'}').join(', ')+
        '. O encaixe usa o registro '+(row+1)+'. Confira os demais antes de imprimir.');
    }
    let timer, prepared;
    function preview() {
      if (!input.isConnected || !$('dialog').open) return;
      try {
        const lines = textLines(input.value,grid,available,margin,factor,batch,row);
        // A pilha aparece em ordem inversa no painel. Selecione a primeira linha.
        const layers = [...initial,...lines.reverse()];
        layerPreview(canvas,grid,art,layers,batch,row);
        const size = lines[0].size*factor;
        txt('ly-line-result',lines.length+(lines.length===1 ? ' camada' : ' camadas')+' · Texto de '+fmt(size)+' mm'+
          (size<1.5 ? '. Pode ficar difícil de ler. Encurte o texto ou use menos linhas.' : '.'));
        apply.textContent = lines.length===1 ? 'Adicionar 1 camada' : 'Adicionar '+lines.length+' camadas';
        prepared = layers;
        canvas.hidden = apply.disabled = false;
      } catch (error) {
        txt('ly-line-result',error.message);
        apply.textContent = 'Adicionar textos';
        canvas.hidden = apply.disabled = true;
      }
    }
    input.oninput = () => {
      clearTimeout(timer);
      apply.disabled = true;
      timer = setTimeout(preview,120);
    };
    apply.onclick = () => {
      if (apply.disabled || !prepared) return;
      if (busy || loading || importing || selected()!==art || s.batch!==batch || Batch.index!==row || grid!==L) {
        txt('ly-line-result','A arte mudou. Abra a opção de colar novamente.');
        apply.disabled = true;
        return;
      }
      $('dialog').close();
      index = prepared.length-(baseVisible(prepared) ? 1 : 2);
      update({layers:prepared});
      $('ly-list').scrollTop = 0;
      openEditor();
      notify('Textos adicionados. Use Desfazer para retirar o conjunto.');
    };
    $('dialog').addEventListener('close',()=>clearTimeout(timer),{once:true});
    input.focus();
  }
  const shapes = {
    rect:['Retângulo ou quadrado',1.65],oval:['Círculo ou oval',1],heart:['Coração',1],
    star:['Estrela',1],ribbon:['Faixa',2.7],triangle:['Triângulo',1.1]
  };
  // As medidas informadas já incluem o contorno e a redução da figurinha.
  // Para que nada seja cortado, encaixe a caixa inteira do PNG na área segura.
  function shapePlan(g,margin,factor,options) {
    const {kind,w,h,fill,ink,stroke,radius,hollow} = options;
    if (!Object.hasOwn(shapes,kind) || !colorValue(fill) || !colorValue(ink) ||
      !Number.isInteger(stroke) || stroke<0 || stroke>20 || !Number.isInteger(radius) || radius<0 || radius>50)
      throw Error('Confira a forma e as cores.');
    if (hollow && !stroke) throw Error('Aumente o contorno ou ative o preenchimento.');
    if (![w,h].every(n=>Number.isFinite(n) && n>=.5 && n<=500))
      throw Error('Use largura e altura de 0,5 a 500 mm.');
    const side = Math.max(w,h);
    if (side>80*Math.min(w,h)) throw Error('A forma está muito estreita. Aumente o lado menor.');
    const px = Math.max(384,Math.min(2048,Math.ceil(Math.min(side,Math.max(g.w,g.h))*30)));
    const width = Math.round(px*w/side), height = Math.round(px*h/side);
    const span = halfSpan(g,true,margin,factor);
    const requested = Math.round(100*side/factor);
    let lo = 10, hi = Math.min(50000,requested), best = 0;
    while (lo<=hi) {
      const mid = Math.floor((lo+hi)/2), unit = mid/(200*px);
      if (width*unit<=span(height*unit)+1e-8) { best=mid; lo=mid+1; }
      else hi=mid-1;
    }
    const mm = best*factor/(100*px);
    if (Math.min(width,height)*mm<.2) throw Error('Sem espaço para a forma. Revise as medidas e a área segura.');
    return {...options,width,height,size:best/100,mm,fitted:best<requested};
  }
  function drawShape(plan,maxSide=2048) {
    const {kind,width,height,fill,ink,stroke,radius,hollow} = plan;
    const k = Math.min(1,maxSide/Math.max(width,height));
    const canvas = surface(width*k,height*k), c = canvas.getContext('2d');
    const line = Math.min(width,height)*stroke/100, w = width-line, h = height-line;
    c.scale(canvas.width/width,canvas.height/height);
    c.translate(line/2,line/2);
    c.beginPath();
    if (kind==='rect') {
      const r = Math.min(w,h)*radius/100;
      c.moveTo(r,0); c.arcTo(w,0,w,h,r); c.arcTo(w,h,0,h,r);
      c.arcTo(0,h,0,0,r); c.arcTo(0,0,w,0,r);
    } else if (kind==='oval') c.ellipse(w/2,h/2,w/2,h/2,0,0,2*Math.PI);
    else if (kind==='heart') {
      c.moveTo(w/2,h*.19);
      c.bezierCurveTo(w*.44,h*.07,w*.36,0,w*.25,0);
      c.bezierCurveTo(w*.10,0,0,h*.12,0,h*.29);
      c.bezierCurveTo(0,h*.58,w*.32,h*.78,w*.5,h);
      c.bezierCurveTo(w*.68,h*.78,w,h*.58,w,h*.29);
      c.bezierCurveTo(w,h*.12,w*.90,0,w*.75,0);
      c.bezierCurveTo(w*.64,0,w*.56,h*.07,w*.50,h*.19);
    } else {
      const points = kind==='triangle' ? [[.5,0],[1,1],[0,1]] :
        kind==='ribbon' ? [[0,0],[1,0],[.88,.5],[1,1],[0,1],[.12,.5]] :
        [[.5,0],[.64,.34],[1,.38],[.73,.63],[.81,1],[.5,.81],[.19,1],[.27,.63],[0,.38],[.36,.34]];
      for (const [i,[x,y]] of points.entries()) {
        if (!i) c.moveTo(w*x,h*y); else c.lineTo(w*x,h*y);
      }
    }
    c.closePath();
    if (!hollow) { c.fillStyle=fill; c.fill(); }
    if (line) { c.lineJoin='round'; c.strokeStyle=ink; c.lineWidth=line; c.stroke(); }
    return canvas;
  }
  function openShapes() {
    if (busy || loading || importing || !ready()) return notify('Aguarde o carregamento e tente de novo.');
    const target = selected(), grid = L, list = editable(), row = Batch.index;
    if (list.length>=maxLayers) return notify('Limite de '+maxLayers+' camadas por arte.');
    modal('Formas',
      '<div id="ly-shape-box"><label>Forma<select id="ly-shape-kind">'+
      Object.entries(shapes).map(([key,[name]])=>'<option value="'+key+'">'+name+'</option>').join('')+'</select></label>'+
      '<canvas id="ly-shape-preview" aria-label="Prévia da forma na etiqueta"></canvas>'+
      '<div class="ly-dims"><label>Largura (mm)<input id="ly-shape-w" inputmode="decimal"></label>'+
      '<label>Altura (mm)<input id="ly-shape-h" inputmode="decimal"></label></div>'+
      '<div class="ly-dims"><label>Cor da forma<input id="ly-shape-fill" type="color" value="#7453ed"></label>'+
      '<label>Contorno<input id="ly-shape-ink" type="color" value="#342072"></label></div>'+
      '<label class="ly-check"><input type="checkbox" id="ly-shape-hollow">Só contorno</label>'+
      '<label class="ly-measure">Espessura<input type="range" id="ly-shape-stroke" min="0" max="20" value="4"><output id="ly-shape-width"></output></label>'+
      '<label class="ly-measure" id="ly-shape-corners">Cantos<input type="range" id="ly-shape-radius" min="0" max="50" value="16"><output id="ly-shape-round"></output></label>'+
      '<label class="ly-check" id="ly-shape-position"><input type="checkbox" id="ly-shape-back">Atrás das outras camadas</label>'+
      '<p id="ly-shape-info" role="status"></p><p>A forma vira uma imagem PNG. Depois você pode mover, girar e redimensionar. Escolha as cores agora.</p>'+
      '<button id="ly-shape-add" class="primary" disabled>Adicionar forma</button></div>');
    const field = name=>$('ly-shape-'+name), canvas = field('preview'), apply = field('add');
    const number = name=>{
      const value = field(name).value.trim().replace(',','.');
      return /^(?:\d+\.?\d*|\.\d+)$/.test(value) ? Number(value) : NaN;
    };
    const q = 480/Math.max(grid.w,grid.h);
    canvas.width = Math.max(1,Math.round(grid.w*q)); canvas.height = Math.max(1,Math.round(grid.h*q));
    field('position').hidden = !list.length;
    const position = ()=>field('back').checked ? 0 : list.length;
    let currentPlan, tick;
    function layers(plan,src) {
      const next = list.slice();
      next.splice(position(),0,{type:'image',file:'Forma · '+shapes[plan.kind][0],src,
        hidden:false,size:plan.size,angle:0,x:0,y:0});
      return next;
    }
    function preview() {
      tick = 0;
      if (!apply.isConnected || !$('dialog').open) return;
      try {
        const kind = field('kind').value, hollow = field('hollow').checked;
        field('fill').disabled = hollow;
        field('corners').hidden = kind!=='rect';
        for (const name of ['stroke','radius']) {
          const input = field(name);
          input.style.setProperty('--p',100*+input.value/+input.max+'%');
        }
        txt('ly-shape-width',field('stroke').value+'%');
        txt('ly-shape-round',field('radius').value+'%');
        const plan = shapePlan(grid,safeInset(),stickerScale(grid,target.sticker),{
          kind,w:number('w'),h:number('h'),fill:field('fill').value,ink:field('ink').value,
          stroke:number('stroke'),radius:number('radius'),hollow
        });
        const src = Symbol('forma'), next = layers(plan,src);
        if (!baseVisible(allLayers())) next.unshift(allLayers()[0]);
        const piece = Batch.forRow({...target,layers:next},s.batch,row,grid);
        images.set(src,drawShape(plan,480));
        try { paintLabel(canvas,grid,{...s,...formatOf(s),...piece},getArt(target)); }
        finally { images.delete(src); }
        const size = fmt(plan.width*plan.mm)+' × '+fmt(plan.height*plan.mm)+' mm';
        txt('ly-shape-info',(plan.fitted?'Reduzida para caber na área segura. ':'')+size+
          (25.4/plan.mm<300?' · Pode perder nitidez na impressão.':'')+
          (s.batch?' · Registro '+(row+1)+' da lista.':''));
        currentPlan = plan;
        apply.disabled = canvas.hidden = false;
      } catch (error) {
        txt('ly-shape-info',error.message||'Confira os ajustes da forma.');
        apply.disabled = canvas.hidden = true;
      }
    }
    function refresh() {
      apply.disabled = true;
      if (!tick) tick=requestAnimationFrame(preview);
    }
    function choose() {
      const ratio = shapes[field('kind').value][1], side = Math.min(grid.w*.6,grid.h*.6*ratio);
      field('w').value=fmt(limit('size',side));
      field('h').value=fmt(limit('size',side/ratio));
      refresh();
    }
    field('kind').onchange = choose;
    for (const name of ['w','h','fill','ink','stroke','radius','hollow','back']) field(name).oninput=refresh;
    apply.onclick = () => {
      if (apply.disabled || !currentPlan) return;
      if (busy || loading || importing || selected()!==target || grid!==L || row!==Batch.index) {
        txt('ly-shape-info','A arte mudou. Abra Formas novamente.');
        apply.disabled = true;
        return;
      }
      let png, src, next;
      try {
        png = drawShape(currentPlan);
        src = png.toDataURL('image/png');
        if (!src.startsWith('data:image/png;base64,')) throw Error('Não foi possível criar a imagem.');
        if (projectWeight(s.arts)+src.length>60000000) throw Error('Projeto muito grande. Libere espaço antes de adicionar a forma.');
        next = layers(currentPlan,src);
      } catch (error) { txt('ly-shape-info',error.message||'Não foi possível criar a forma.'); return; }
      apply.disabled = true;
      $('dialog').close();
      if (!images.has(src)) images.set(src,png);
      index = position();
      commit(next);
      openEditor();
      globalThis.GeradorUso?.acao('formas');
    };
    $('dialog').addEventListener('close',()=>{if(tick)cancelAnimationFrame(tick)},{once:true});
    choose();
    field('kind').focus();
  }
  // As guias são elementos da interface. Nunca são pintadas na arte, no PNG ou no PDF.
  let pointer = null;
  const guides = {};
  function hideGuides() {
    for (const line of Object.values(guides)) line.hidden = true;
  }
  function initGuides() {
    const target = $('subject');
    const message = document.createElement('span');
    message.id = 'ly-boundary';
    message.hidden = true;
    message.setAttribute('role','status');
    message.textContent = 'Parte da camada sai da etiqueta';
    $('view').append(message);
    for (const axis of ['x','y']) {
      const line = document.createElement('span');
      line.id = 'ly-guide-'+axis;
      line.hidden = true;
      line.setAttribute('aria-hidden','true');
      target.append(line);
      guides[axis] = line;
    }
    target.addEventListener('pointerdown', e => {
      hideGuides();
      pointer = e.isPrimary && tab === 'layers' && mode === 'one' && e.button === 0 ? e.pointerId : null;
    },true);
    const release = () => { pointer = null; hideGuides(); };
    for (const event of ['pointerup','pointercancel','lostpointercapture'])
      target.addEventListener(event,release);
    window.addEventListener('blur',release);
    $('ly-snap').onchange = release;
  }
  // Distância de cada borda ao ponto de posicionamento, em milímetros.
  function extents(l,ctx,loaded) {
    const a = l.angle * Math.PI / 180;
    const c = Math.abs(Math.cos(a)), sn = Math.abs(Math.sin(a));
    let w = 0, h = 0;
    if (l.type === 'text') {
      // Os textos curvos se alinham pelo centro do círculo.
      if (l.arc === 'straight') {
        setFont(ctx,l);
        const m = ctx.measureText(l.text);
        w = Math.min(l.maxWidth || Infinity,m.width / units);
        h = l.size;
      }
    } else if (l.type === 'image') {
      const image = loaded.get(l.src);
      if (image) {
        const scale = l.size/Math.max(image.width,image.height);
        w = image.width * scale;
        h = image.height * scale;
      }
    } else if (l.type === 'code') {
      w = l.size;
      h = Codes.height(l);
    }
    return {x:(w*c+h*sn)/2,y:(h*c+w*sn)/2};
  }

  const alphaEdges = new WeakMap();
  // Desconsidere cantos transparentes (especialmente de molduras). Leia uma vez por imagem.
  function edges(image) {
    if (alphaEdges.has(image)) return alphaEdges.get(image);
    const size = 96, ctx = surface(size,size).getContext('2d',{willReadFrequently:true});
    ctx.drawImage(image,0,0,size,size);
    const data = ctx.getImageData(0,0,size,size).data, points = [];
    for (let y=0;y<size;y++) {
      let x=0, end=size;
      while (x<size && data[4*(y*size+x)+3]<24) x++;
      if (x===size) continue;
      while (data[4*(y*size+end-1)+3]<24) end--;
      for (const u of [x,end]) for (const v of [y,y+1]) points.push([u/size-.5,v/size-.5]);
    }
    alphaEdges.set(image,points);
    return points;
  }
  let ruler;
  // Coordenadas locais já giradas. O alerta e o alinhamento usam a mesma tinta.
  function visitEdges(l,loaded,test,precise=false,measure) {
    if (!l || l.hidden || l.type === 'base') return false;
    const angle = l.angle*Math.PI/180, c = Math.cos(angle), sn = Math.sin(angle);
    const out = (x,y) => test(c*x-sn*y,sn*x+c*y);
    if (l.type === 'text') {
      if (!l.text.trim()) return false;
      // A pintura fornece a posição de cada letra nos dois arcos e o ajuste da lista.
      const ctx = ruler ??= surface(1,1).getContext('2d');
      let risk = false;
      ctx.save();
      paintText(ctx,l,(t,layer,value,maxWidth) => {
        if (risk || !value.trim()) return;
        const m = t.getTransform(), metrics = t.measureText(value), half = layer.size*units/2;
        if (measure && layer.arc==='straight') measure(metrics.width/units);
        const fit = maxWidth ? Math.min(1,maxWidth*units/metrics.width) : 1;
        const pad = layer.outline ? (layer.outlineSize ?? 4)*half/50 : 0;
        const shadow = layer.shadow ? (layer.shadowSize ?? 10)*half/50 : 0;
        const left = -(metrics.actualBoundingBoxLeft ?? metrics.width/2)*fit-pad;
        const right = (metrics.actualBoundingBoxRight ?? metrics.width/2)*fit+Math.max(pad,shadow);
        const top = -(metrics.actualBoundingBoxAscent ?? half)-pad;
        const bottom = (metrics.actualBoundingBoxDescent ?? half)+Math.max(pad,shadow);
        for (const x of [left,right]) for (const y of [top,bottom]) {
          if (out(m.a*x+m.c*y+m.e,m.b*x+m.d*y+m.f)) risk = true;
        }
      });
      ctx.restore();
      return risk;
    }
    const image = l.type === 'image' && loaded.get(l.src);
    if (l.type === 'image' && !image) return false;
    const scale = image ? l.size/Math.max(image.width,image.height) : 1;
    const w = image ? image.width*scale : l.size, h = image ? image.height*scale : Codes.height(l);
    if (precise && image && !l.qrText) return edges(image).some(([u,v]) => out(u*w,v*h));
    for (const x of [-w/2,w/2]) for (const y of [-h/2,h/2]) {
      if (!out(x,y)) continue;
      if (!image || l.qrText) return true;
      return edges(image).some(([u,v]) => out(u*w,v*h));
    }
    return false;
  }
  function clipped(l,g,loaded) {
    return visitEdges(l,loaded,(x,y) => outsideLabel(g,l.x+x,l.y+y));
  }

  // Uma só medição durante o arraste. O encaixe completo só roda ao tocar no botão.
  function fitRisk(l,g,loaded,margin=0,factor=1) {
    let near = false;
    const outside = visitEdges(l,loaded,(x,y) => {
      x += l.x; y += l.y;
      if (outsideLabel(g,x,y)) return true;
      if (!near && outsideLabel(g,x*factor,y*factor,margin)) near = true;
      return false;
    },true);
    return outside ? 2 : near ? 1 : 0;
  }
  // A interseção respeita os cantos, a área segura e a redução da figurinha.
  function halfSpan(g,horizontal,margin,factor) {
    const a = (horizontal ? g.w : g.h)/2, b = (horizontal ? g.h : g.w)/2;
    const span = (q,inset,scale) => {
      const w = a-inset, h = b-inset, y = Math.abs(q*scale);
      if (w<=0 || h<=0 || y>h+1e-8) return -Infinity;
      if (g.shape === 'circle') return w*Math.sqrt(Math.max(0,1-(y/h)**2))/scale;
      const r = Math.max(0,(g.radius || 0)-inset);
      if (y<=h-r) return w/scale;
      return (w-r+Math.sqrt(Math.max(0,r*r-Math.max(0,y-h+r)**2)))/scale;
    };
    return q => Math.min(span(q,0,1),span(q,margin,factor));
  }
  // O outro eixo fica fixo para os seis botões de alinhamento.
  function alignment(l,g,loaded,axis,direction,margin=0,factor=1) {
    if (!l || l.locked) return null;
    const horizontal = axis === 'x', fixed = horizontal ? l.y : l.x;
    const span = halfSpan(g,horizontal,margin,factor);
    let low = -500, high = 500, min = Infinity, max = -Infinity;
    visitEdges(l,loaded,(x,y) => {
      const u = horizontal ? x : y, v = fixed + (horizontal ? y : x);
      const bound = span(v);
      min = Math.min(min,u); max = Math.max(max,u);
      low = Math.max(low,-bound-u);
      high = Math.min(high,bound-u);
      return low>high+1e-8;
    },true);
    // Arredonde para dentro. Os campos de posição aceitam centésimos de mm.
    low = Math.ceil(low*100-1e-6)/100;
    high = Math.floor(high*100+1e-6)/100;
    if (low>high || !Number.isFinite(min)) return null;
    const center = Math.max(low,Math.min(high,-(min+max)/2));
    return limit(axis,direction<0?low:direction>0?high:center);
  }
  const safeInset = () => (s.safe || Math.min(1,Math.min(L.w,L.h)*.04)) + (s.guide ? s.line : 0);
  const resolved = l => s.batch ? Batch.forRow({layers:[l]},s.batch,Batch.index,L).layers[0] : l;
  // Para cada Y, a tinta delimita um intervalo de X. A região permitida é
  // convexa, portanto a distância mínima por linha tem um só vale.
  function nearest(l,g,loaded,margin,factor) {
    const points=[];
    visitEdges(l,loaded,(x,y)=>{points.push([x,y])},true);
    return nearestPoints(l,g,margin,factor,points);
  }
  function nearestPoints(l,g,margin,factor,points) {
    const span = halfSpan(g,true,margin,factor);
    const width = span(0), height = halfSpan(g,false,margin,factor)(0);
    const ceil = n => Math.ceil(n*100-1e-6), floor = n => Math.floor(n*100+1e-6);
    let left = -50000, right = 50000, top = -50000, bottom = 50000;
    for (const [x,y] of points) {
      left = Math.max(left,ceil(-width-x)); right = Math.min(right,floor(width-x));
      top = Math.max(top,ceil(-height-y)); bottom = Math.min(bottom,floor(height-y));
      if (left>right || top>bottom) return null;
    }
    if (!points.length) return null;
    // Em retângulos sem arredondamento, bastam os limites dos dois eixos.
    const x0 = Math.min(right,Math.max(left,Math.round(l.x*100)))/100;
    const y0 = Math.min(bottom,Math.max(top,Math.round(l.y*100)))/100;
    if (points.every(([x,y]) => Math.abs(x0+x)<=span(y0+y)+1e-8)) return {x:x0,y:y0};
    function slice(row) {
      const y = row/100;
      let low = -500, high = 500;
      for (const [x,v] of points) {
        const bound = span(y+v);
        low = Math.max(low,-bound-x);
        high = Math.min(high,bound-x);
      }
      // Até chegar à faixa viável, minimize o espaço que falta.
      if (low>high+1e-8) return {cost:1e8+low-high};
      const edge = Math.min(high,Math.max(low,l.x));
      return {y,low:ceil(low),high:floor(high),cost:(edge-l.x)**2+(y-l.y)**2};
    }
    let lo = top, hi = bottom;
    while (lo<hi) {
      const mid = Math.floor((lo+hi)/2);
      if (slice(mid).cost<=slice(mid+1).cost) hi = mid;
      else lo = mid+1;
    }
    // Os campos guardam centésimos de milímetro. Confira os vizinhos até
    // que nem a posição sem arredondar possa melhorar o resultado.
    let best = null, distance = 1e8;
    for (const step of [1,-1]) {
      for (let i=step>0?lo:lo-1; i>=top && i<=bottom; i+=step) {
        const row = slice(i);
        if (row.cost>=distance) break;
        if (row.low>row.high) continue;
        const x = Math.min(row.high,Math.max(row.low,Math.round(l.x*100)))/100;
        const d = (x-l.x)**2+(row.y-l.y)**2;
        if (d<distance) { best={x,y:row.y}; distance=d; }
      }
    }
    return best;
  }
  function fitSafe(layer,g,loaded,margin=0,factor=1,resolve=l=>l) {
    if (!layer || layer.locked || layer.hidden || layer.type==='base') return null;
    const curved = layer.type==='text' && layer.arc!=='straight';
    function trial(size) {
      const changes = {size};
      if (curved) changes.radius = limit('radius',layer.radius*size/layer.size);
      let item = resolve({...layer,...changes});
      // Na planilha a largura disponível para o texto varia com a posição.
      for (let i=0;i<5;i++) {
        const pos = nearest(item,g,loaded,margin,factor);
        if (!pos) return null;
        const next = resolve({...layer,...changes,...pos});
        if (!fitRisk(next,g,loaded,margin,factor)) return {...changes,...pos};
        if (next.maxWidth===item.maxWidth) break;
        item = {...next,x:layer.x,y:layer.y};
      }
      return null;
    }
    const original = trial(layer.size);
    if (original) return original;
    let minimum = bounds.size[0];
    if (curved) minimum = Math.max(minimum,bounds.radius[0]*layer.size/layer.radius);
    // Use as larguras de leitura da revisão de impressão.
    if (layer.type==='code') {
      const modules = Codes.drawing(resolve(layer)).w;
      minimum = modules*(layer.kind==='qr' ? .35 : layer.kind==='ean13' ? .264 : .25)/factor;
    } else if (layer.qrText) minimum = (loaded.get(layer.src)?.width || Infinity)/8*.35/factor;
    let low = Math.ceil(minimum*100-1e-6), high = Math.round(layer.size*100)-1, best = null;
    while (low<=high) {
      const mid = Math.floor((low+high)/2), candidate = trial(mid/100);
      if (candidate) { best=candidate; low=mid+1; }
      else high=mid-1;
    }
    return best;
  }
  function fitSelected() {
    const layer = current();
    if (!layer || layer.locked || layer.hidden) return;
    const values = fitSafe(layer,L,images,safeInset(),stickerScale(L,selected().sticker),resolved);
    if (!values) return notify(layer.type==='code' || layer.qrText ?
      'Sem espaço para o código na largura recomendada. Amplie a etiqueta ou reduza a margem.' :
      'A camada não cabe na área segura. Amplie a etiqueta ou reduza a margem.');
    patch(values);
    notify((values.size<layer.size ? 'Camada reduzida para '+fmt(values.size)+' mm.' : 'Camada reposicionada sem reduzir.')+
      (s.batch ? ' Confira os outros registros.' : ' Use Desfazer para voltar.'));
  }
  function align(axis,direction) {
    const layer = current();
    if (!layer || layer.locked || layer.hidden) return;
    const inset = safeInset(), factor = stickerScale(L,selected().sticker);
    const value = alignment(resolved(layer),L,images,axis,direction,inset,factor);
    // A troca de posição pode alterar a largura de um campo da lista.
    const next = value===null ? null : resolved({...layer,[axis]:value});
    if (!next || fitRisk(next,L,images,inset,factor)) {
      notify('Não cabe na área segura nessa posição. Centralize ou diminua a camada e tente novamente.');
      return;
    }
    patch({[axis]:value});
  }

  // Uma pequena máscara transparente e sua soma acumulada permitem consultar
  // muitos lugares sem desenhar a arte novamente a cada tentativa.
  function coverage(g,draw) {
    const n = 160, stride = n+1, data = new Uint32Array(stride*stride);
    const ctx = surface(n,n).getContext('2d',{willReadFrequently:true});
    ctx.scale(n/g.w,n/g.h);
    draw(ctx);
    const rgba = ctx.getImageData(0,0,n,n).data;
    for (let y=0;y<n;y++) {
      let row = 0;
      for (let x=0;x<n;x++) {
        if (rgba[4*(y*n+x)+3]>=24) row++;
        data[(y+1)*stride+x+1] = row+data[y*stride+x+1];
      }
    }
    return (x,y,w,h) => {
      const left = Math.max(0,Math.floor(n*(.5+(x-w)/g.w)));
      const right = Math.min(n,Math.ceil(n*(.5+(x+w)/g.w)));
      const top = Math.max(0,Math.floor(n*(.5+(y-h)/g.h)));
      const bottom = Math.min(n,Math.ceil(n*(.5+(y+h)/g.h)));
      const hit = data[bottom*stride+right]-data[top*stride+right]-data[bottom*stride+left]+data[top*stride+left];
      return hit/Math.max(1,(right-left)*(bottom-top));
    };
  }
  function placement(item,g,list,loaded,art,base) {
    if (item.type === 'code' && !list.length) {
      // Reserve espaço para a próxima legenda sem comprometer a leitura inicial.
      const ratio = Codes.height(item)/item.size;
      const size = limit('size',Math.min(item.size,.56*g.h/ratio));
      const compact = {...item,size};
      if (!Codes.warning(compact,g,0,stickerScale(g,art?.sticker))) item = compact;
    }
    const half = extents(item,surface(1,1).getContext('2d'),loaded);
    const pad = .018*Math.min(g.w,g.h);
    const occupied = list.length ? coverage(g,ctx => paint(ctx,g,list,loaded)) : () => 0;
    const background = base ? coverage(g,ctx => {
      const k = (art.fit === 'cover'?Math.max:Math.min)(g.w/base.width,g.h/base.height)*art.scale/100;
      ctx.translate(g.w/2+art.dx,g.h/2+art.dy);
      ctx.rotate(art.angle*Math.PI/180);
      ctx.drawImage(base,-base.width*k/2,-base.height*k/2,base.width*k,base.height*k);
    }) : () => 0;
    let best, cost = Infinity;
    // Prioridade para não cobrir camadas. Fotos que preenchem a etiqueta inteira
    // admitem uma sobreposição, com aviso. O restante continua onde o usuário pôs.
    for (let step=0;step<=13;step++) {
      const size = limit('size',item.size*(1-step*.05)), k = size/item.size;
      const w = half.x*k, h = half.y*k;
      if (w>g.w/2 || h>g.h/2) continue;
      const dx = Math.max(0,g.w/2-w-pad)/12, dy = Math.max(0,g.h/2-h-pad)/12;
      for (let j=-12;j<=12;j++) for (let i=-12;i<=12;i++) {
        const x = limit('x',i*dx), y = limit('y',j*dy);
        if (outsideLabel(g,Math.abs(x)+w,Math.abs(y)+h)) continue;
        const a = occupied(x,y,w+pad,h+pad), b = background(x,y,w+pad,h+pad);
        const score = (a?1000+a*100:0)+(b?50+b*20:0)+step+Math.hypot(x/g.w,y/g.h);
        if (score<cost) {
          cost = score;
          best = {x,y,size,overlap:!!(a||b)};
        }
      }
      if (cost < 1+step) break;
    }
    return best || {x:0,y:0,size:item.size,overlap:true};
  }

  function references(list,active,ctx,loaded) {
    const half = extents(list[active],ctx,loaded);
    const axes = {x:[{to:0,line:0}],y:[{to:0,line:0}]};
    for (let i=0;i<list.length;i++) {
      const l = list[i];
      if (i === active || l.hidden) continue;
      const other = extents(l,ctx,loaded);
      for (const axis of ['x','y']) {
        axes[axis].push({to:l[axis],line:l[axis]});
        if (!half[axis] || !other[axis]) continue;
        for (const sign of [-1,1]) {
          const line = l[axis] + sign*other[axis];
          axes[axis].push({to:line-sign*half[axis],line});
        }
      }
    }
    return axes;
  }
  function snap(refs,v,tolerance,span) {
    let match, nearest = Infinity;
    for (const {to,line} of refs) {
      const d = Math.abs(to-v);
      if (Math.abs(line) <= span/2 && d <= tolerance && d < nearest && Math.abs(to) <= 500) {
        nearest = d;
        match = {to,line};
      }
    }
    return match;
  }
  function start(previous) {
    const item = current();
    if (!item || item.hidden) return null;
    if (item.locked) {
      if (pointer !== null) notify('Posição travada. Toque em Destravar posição em Camadas.');
      return null;
    }
    const origin = {item,index,owner,gesture:previous?.gesture ?? performance.now()};
    if (pointer !== null && selected().sticker) {
      // A figurinha reserva uma faixa branca antes de desenhar as camadas.
      origin.factor = stickerScale(L,selected().sticker);
    }
    if (pointer !== null && $('ly-snap').checked) {
      const box = $('subject').getBoundingClientRect();
      const list = Batch.forRow(selected(),s.batch,Batch.index,L).layers.filter(l => l.type !== 'base');
      origin.refs = references(list,index,surface(1,1).getContext('2d'),images);
      origin.tolerance = Math.min(2.5,5 * L.w / Math.max(1,box.width)) / (origin.factor || 1);
    }
    return origin;
  }
  function drag(origin,dx,dy,scale = 1) {
    if (!origin || origin.owner !== owner || origin.index !== index || current()?.locked) return;
    const l = origin.item;
    const factor = origin.factor || 1;
    const position = {x:l.x + dx/factor,y:l.y + dy/factor};
    for (const axis of ['x','y']) {
      if (origin.refs && pointer !== null && scale === 1) {
        const span = axis === 'x' ? L.w : L.h;
        const threshold = position[axis] === l[axis] ? .005 : origin.tolerance;
        const match = snap(origin.refs[axis],position[axis],threshold,span);
        guides[axis].hidden = !match;
        if (match) {
          position[axis] = match.to;
          guides[axis].style[axis === 'x' ? 'left' : 'top'] = (50+100*factor*match.line/span)+'%';
        }
      }
      position[axis] = limit(axis,position[axis]);
    }
    patch({...position,size:limit('size',l.size * scale)},'drag-'+origin.gesture);
  }

  const paths = {
    lock:'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3M12 14v3',
    unlock:'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0M12 14v3',
    left:'M4 3v18M8 6h12v4H8zM8 14h7v4H8z',
    middleX:'M12 2v4m0 4v4m0 4v4M3 6h18v4H3zM7 14h10v4H7z',
    right:'M20 3v18M4 6h12v4H4zM9 14h7v4H9z',
    top:'M3 4h18M6 8h4v12H6zM14 8h4v7h-4z',
    middleY:'M2 12h4m4 0h4m4 0h4M6 3h4v18H6zM14 7h4v10h-4z',
    bottom:'M3 20h18M6 4h4v12H6zM14 9h4v7h-4z',
    code:'M3 5v14M6 5v14M10 5v14M12 5v14M16 5v14M21 5v14',
    frame:'M3 3h18v18H3zM7 7h10v10H7zM3 3l4 4M17 17l4 4M3 21l4-4M17 7l4-4',
    text:'M4 6V4h16v2M12 4v16m-4 0h8',
    qr:'M3 3h6v6H3zM15 3h6v6h-6zM3 15h6v6H3zM14 14h3v3h4M14 18v3h3M21 13v1M21 21h-.1',
    image:'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2M3 17l4-4 3 3 6-6 5 5M10 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0',
    show:'M2 12Q12-4 22 12Q12 28 2 12M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
    hide:'M3 3l18 18M9 5q7-2 13 7l-3 4M5 8l-3 4q6 9 13 7',
    up:'M6 15l6-6 6 6',down:'M6 9l6 6 6-6',
    copy:'M10 8h9q2 0 2 2v9q0 2-2 2h-9q-2 0-2-2v-9q0-2 2-2M4 16H3V5q0-2 2-2h11v1'
  };
  const icon = name => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[name]+'"/></svg>';
  const alignTools = [
    ['left','Esquerda','x',-1],['middleX','Centro','x',0],['right','Direita','x',1],
    ['top','Topo','y',-1],['middleY','Meio','y',0],['bottom','Base','y',1]
  ];
  const numberInput = (k,title,unit = 'mm') =>
    '<label class="input"><input aria-label="'+title+'" data-layer-number="'+k+
    '" type="text" maxlength="8" autocomplete="off" inputmode="'+
    (bounds[k][0] < 0 ? 'text' : 'decimal')+'">'+unit+'</label>';
  const slider = (k,title,unit) =>
    '<div class="slider" id="ly-'+k+'-row"><label for="ly-'+k+'">'+title+'</label>'+
    '<input type="range" id="ly-'+k+'" min="'+bounds[k][0]+'" max="'+bounds[k][1]+'" step="'+
    (k === 'angle' ? 1 : .1)+'">'+numberInput(k,title,unit)+'</div>';
  function effectMarkup([key,title,,initial,max]) {
    const id = 'ly-'+key;
    const help = key === 'gradient' ? 'Segunda cor' : key === 'outline' ? 'Espessura' : 'Distância';
    const range = max ?
      '<input type="range" id="'+id+'-size" min="1" max="'+max+'" value="'+initial+'" aria-label="'+help+' em % do tamanho do texto">'+
      '<output id="'+id+'-value" for="'+id+'-size"></output>' : '';
    return '<div class="ly-effect"><label class="ly-check"><input type="checkbox" id="'+id+'">'+title+'</label>'+
      '<div id="'+id+'-tools" hidden><label for="'+id+(max ? '-size' : '-ink')+'">'+help+'</label>'+range+
      '<input type="color" id="'+id+'-ink" aria-label="Cor · '+title+'"></div></div>';
  }
  function init() {
    $('layers').innerHTML = `
      <div class="group ly-stack">
        <div class="title">
          <h2>Camadas</h2>
          <label class="select"><select id="ly-art" aria-label="Arte para editar"></select>${icon('down')}</label>
        </div>
        <div class="ly-add">
          <button class="outline" id="ly-new" aria-label="Adicionar texto">${icon('text')}Texto</button>
          <button class="outline" id="ly-paste" aria-haspopup="dialog">Colar várias linhas</button>
          <button class="outline" id="ly-upload">${icon('image')}Imagem</button>
          <button class="outline" id="ly-shapes" aria-haspopup="dialog">${icon('shape')}Formas</button>
          <button class="outline" id="ly-frames">${icon('frame')}Molduras</button>
          <button class="outline" id="ly-qr">${icon('qr')}QR Code</button>
          <button class="outline" id="ly-barcode" aria-label="Código de barras">${icon('code')}Barras</button>
          <input type="file" hidden id="ly-file" accept="image/png,image/jpeg,image/webp,image/avif,image/heic,image/heif">
        </div>
        <div id="ly-list"></div>
        <p id="ly-empty">Adicione texto, imagem, forma, código ou moldura. Para começar com o fundo vazio, oculte a imagem de base.</p>
        <details id="ly-tips"><summary>Como usar as camadas</summary>
          <p>Toque no nome para editar. A primeira camada da lista fica na frente. Use as setas para mudar a ordem ou o olho para ocultar.</p>
          <p>Arraste na etiqueta para mover e use dois dedos para redimensionar. Se a camada sair da etiqueta, toque em Centralizar. Para posicionar livremente, desative o encaixe.</p>
          <p>Use os atalhos para alinhar na área segura sem mudar o outro eixo. Trave a posição para proteger tamanho, rotação e localização. Você ainda pode editar o conteúdo.</p>
        </details>
        <label id="ly-snap-line" class="ly-check"><input type="checkbox" id="ly-snap" checked>Guias de alinhamento e encaixe</label>
      </div>
      <div id="ly-editor" class="group" hidden>
        <div class="title">
          <h2 id="ly-heading"></h2>
          <button class="link" id="ly-copy">${icon('copy')}Duplicar</button>
          <button class="link" id="ly-delete">Excluir</button>
        </div>
        <p id="ly-warning" hidden>Camada oculta na prévia e no PDF. Toque no olho para exibi-la.</p>
        <button id="ly-fit-safe" class="outline" aria-describedby="ly-warning" hidden>Encaixar na área segura</button>
        <button id="ly-fit-list" class="outline" aria-haspopup="dialog" hidden>Encaixar na lista toda</button>
        <button id="ly-share" class="outline" aria-haspopup="dialog" hidden>${icon('copy')}Copiar para outras artes</button>
        <button id="ly-qr-change" class="outline" hidden>${icon('qr')}Editar conteúdo</button>
        <div id="ly-text-tools">
          <label class="input"><input type="text" id="ly-text" aria-label="Texto da camada" maxlength="180" placeholder="Escreva aqui"></label>
          <label class="select ly-font"><select id="ly-font" aria-label="Fonte do texto"></select>${icon('down')}</label>
          <div class="ly-style">
            <button class="outline" id="ly-bold" aria-label="Negrito" title="Negrito">N</button>
            <div id="ly-colors"></div>
            <input id="ly-color" type="color" aria-label="Cor personalizada do texto" title="Cor personalizada">
          </div>
          <div class="ly-type-tools">
            <button class="outline" id="ly-contrast" aria-haspopup="dialog">Verificar contraste</button>
            <button class="outline" id="ly-style-copy" aria-haspopup="dialog" hidden>${icon('copy')}Copiar estilo</button>
          </div>
          <div class="segments" id="ly-arc">
            <button>Reto</button><button>Arco superior</button><button>Arco inferior</button>
          </div>
          <details id="ly-effects">
            <summary>Efeitos de texto<span id="ly-effect-list"></span></summary>
            ${effects.map(effectMarkup).join('')}
          </details>
        </div>
        ${slider('size','Tamanho')}
        ${slider('radius','Raio')}
        ${slider('angle','Rotação','°')}
        <div class="position" id="ly-position">
          <button class="link" id="ly-lock" aria-pressed="false">${icon('unlock')}Travar posição</button>
          <button class="link" id="ly-center">Centralizar</button>
        </div>
        <div id="ly-align" role="group" aria-label="Alinhar a camada na etiqueta">
          ${alignTools.map(([id,label]) => '<button id="ly-'+id+'" title="Alinhar · '+label+'">'+icon(id)+label+'</button>').join('')}
        </div>
        <small id="ly-inset"></small>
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
    $('ly-paste').onclick = pasteLines;
    $('ly-upload').onclick = () => $('ly-file').click();
    $('ly-file').onchange = addImage;
    const codeTools = {add,patch,current};
    $('ly-qr').onclick = () => Codes.open('qr',null,codeTools);
    $('ly-barcode').onclick = () => Codes.open('code128',null,codeTools);
    $('ly-qr-change').onclick = () => Codes.open(current().kind || 'qr',current(),codeTools);
    $('ly-frames').onclick = () => Frames.open();
    $('ly-shapes').onclick = openShapes;
    initGuides();
    $('ly-share').onclick = shareLayer;
    $('ly-style-copy').onclick = copyTextStyle;
    $('ly-copy').onclick = () => {
      const l = current();
      if (l) add({...l,x:limit('x',l.x + 1),y:limit('y',l.y + 1),hidden:false,locked:false},false);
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
    $('ly-fit-safe').onclick = fitSelected;
    $('ly-fit-list').onclick = () => ListFit.open();
    $('ly-lock').onclick = () => {
      if (!current()) return;
      hideGuides();
      patch({locked:!current().locked});
    };
    for (const [id,,axis,direction] of alignTools) $('ly-'+id).onclick = () => align(axis,direction);
    $('ly-text').oninput = e => patch({text:e.target.value},'text');
    $('ly-text').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };
    $('ly-bold').onclick = () => patch({bold:!current().bold});
    $('ly-color').oninput = e => patch({color:e.target.value},'color');
    for (const [id,name,description] of fonts) {
      const option = new Option(name+' · '+description,id);
      option.style.fontFamily = id+', sans-serif';
      $('ly-font').add(option);
    }
    $('ly-font').onchange = e => patch({font:e.target.value});
    for (const [key,,color,,max] of effects) {
      const id = 'ly-'+key;
      $(id).onchange = e => patch({[key]:e.target.checked ? color : ''});
      $(id+'-ink').oninput = e => patch({[key]:e.target.value},key);
      if (max) $(id+'-size').oninput = e => patch({[key+'Size']:+e.target.value},key+'Size');
    }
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

  // A revisão referencia a camada que inspecionou, inclusive em artes com a base oculta.
  function selectLayer(layer) {
    const next = editable().indexOf(layer);
    if (next < 0 || tab !== 'layers') return false;
    index = next;
    openEditor();
    return true;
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
  function add(layer,auto = true) {
    const list = editable();
    if (list.length >= maxLayers) return notify('Limite de '+maxLayers+' camadas por arte.');
    if (layer.type === 'image') {
      const cost = projectWeight(s.arts);
      if (cost + layer.src.length > 60000000) return notify('Projeto muito grande. Use uma imagem menor.');
    }
    if (auto && (layer.type === 'code' || layer.type === 'text')) {
      const art = Batch.forRow({...selected(),layers:[...list,layer]},s.batch,Batch.index,L);
      const item = art.layers.at(-1), visible = art.layers.slice(0,-1).filter(l => !l.hidden);
      const original = layer.size;
      const base = baseVisible(allLayers()) && selected().src !== blankImage && images.has(selected().src) ?
        getArt(selected()) : null;
      const spot = placement(item,L,visible,images,selected(),base);
      layer = {...layer,x:spot.x,y:spot.y,size:spot.size};
      if (spot.overlap) notify('Sem espaço livre. Arraste a camada ou reduza o tamanho para evitar a sobreposição.');
      else if (item.type === 'code' && spot.size < original) {
        const warning = Codes.warning({...item,...spot},L,s.safe,stickerScale(L,selected().sticker));
        if (warning) notify('Código reduzido para caber. '+warning);
      }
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
        label.setAttribute('aria-label','Editar '+title+(l.locked?' · Posição travada':''));
        const type = l.qrText || l.kind === 'qr' ? 'qr' : l.type;
        const symbol = type+(l.locked?'-locked':'');
        if (label.dataset.type !== symbol) {
          label.dataset.type = symbol;
          label.firstChild.innerHTML = icon(type)+(l.locked?icon('lock'):'');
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
    if (tab !== 'layers' || mode !== 'one') {
      hideGuides();
      $('ly-boundary').hidden = true;
    }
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
    $('ly-new').disabled = $('ly-copy').disabled = $('ly-qr').disabled = list.length >= maxLayers;
    $('ly-shapes').disabled = $('ly-frames').disabled = $('ly-barcode').disabled = $('ly-new').disabled;
    $('ly-upload').disabled = $('ly-new').disabled || loading;
    $('ly-empty').hidden = list.length > 0;
    $('ly-snap-line').hidden = !list.length;
    syncRows(list);
    const l = list[index];
    $('ly-editor').hidden = !l;
    $('ly-share').hidden = !l || !!s.batch || s.arts.length < 2;
    if (!l) { $('ly-boundary').hidden = true; return; }
    const isText = l.type === 'text', curved = isText && l.arc !== 'straight';
    txt('ly-heading',isText ? 'Texto' : l.type === 'code' ? l.file : l.qrText ? 'QR Code' : 'Imagem');
    $('ly-qr-change').hidden = !l.qrText && l.type !== 'code';
    if (!$('ly-qr-change').hidden) $('ly-qr-change').innerHTML =
      icon(l.qrText || l.kind === 'qr' ? 'qr' : 'code')+'Editar conteúdo';
    const locked = !!l.locked, lock = $('ly-lock');
    if (lock.dataset.locked !== String(locked)) {
      lock.dataset.locked = String(locked);
      lock.innerHTML = locked ? icon('lock')+'Destravar posição' : icon('unlock')+'Travar posição';
      setPressed(lock,locked);
    }
    $('ly-center').disabled = locked;
    for (const [id] of alignTools) $('ly-'+id).disabled = locked || l.hidden;
    txt('ly-inset',locked ? 'Posição, rotação e tamanho travados.' :
      'Alinhar na área segura · '+fmt(safeInset())+' mm da borda');
    const actual = resolved(l);
    const risk = fitRisk(actual,L,images,safeInset(),stickerScale(L,selected().sticker));
    $('ly-boundary').hidden = risk!==2 || mode !== 'one';
    $('ly-warning').hidden = !l.hidden && !risk;
    const variableText = isText && s.batch && actual !== l;
    $('ly-fit-list').hidden = !variableText || locked || l.hidden;
    $('ly-fit-safe').hidden = !!variableText || !risk || locked || l.hidden;
    txt('ly-warning',l.hidden ? 'Camada oculta na prévia e na impressão. Toque no olho para exibir.' :
      (risk===2 ? 'Parte da camada sai da etiqueta.' : 'A camada está perto do corte.')+
      (locked ? ' Destrave a posição para corrigir.' : variableText ? ' Confira todos os registros antes de aplicar.' :
        ' O encaixe só reduz se necessário.'+(s.batch ? ' Usa o registro '+(Batch.index+1)+' e altera a camada em toda a lista.' : '')));
    $('ly-text-tools').hidden = !isText;
    $('ly-style-copy').hidden = !isText || !list.some(other => other!==l && other.type==='text');
    $('ly-radius-row').hidden = !curved;
    if (isText) {
      if ($('ly-text').value !== l.text) $('ly-text').value = l.text;
      $('ly-color').value = l.color;
      $('ly-font').value = l.font || 'DM';
      $('ly-font').style.fontFamily = (l.font || 'DM')+', sans-serif';
      const selectedEffects = [];
      for (const [key,title,color,initial,max] of effects) {
        const id = 'ly-'+key;
        $(id).checked = !!l[key];
        $(id+'-tools').hidden = !l[key];
        $(id+'-ink').value = l[key] || color;
        if (l[key]) selectedEffects.push(title);
        if (max) {
          const input = $(id+'-size');
          input.value = l[key+'Size'] ?? initial;
          input.style.setProperty('--p',100*(input.value-1)/(max-1)+'%');
          txt(id+'-value',input.value+'%');
        }
      }
      txt('ly-effect-list',selectedEffects.join(' · '));
      setPressed($('ly-bold'),l.bold);
      for (const b of $('ly-colors').children) setPressed(b,b.dataset.ink === l.color.toLowerCase());
      Array.from($('ly-arc').children).forEach((b,i) => setPressed(b,l.arc === arcs[i]));
    }
    const d = Math.min(L.w,L.h);
    for (const k of ['angle','size','radius']) {
      if (k === 'radius' && !curved) continue;
      const range = $('ly-'+k);
      range.disabled = locked;
      if (k !== 'angle') range.max = Math.max(l[k],Math.ceil(d*(k === 'radius' ? .6 : isText ? .5 : 1.5)));
      range.value = l[k];
      range.style.setProperty('--p',100*(l[k] - range.min)/(range.max - range.min)+'%');
    }
    for (const input of $('layers').querySelectorAll('[data-layer-number]')) {
      const k = input.dataset.layerNumber;
      input.disabled = locked;
      if (k in l && input !== document.activeElement) input.value = fmt(l[k]);
    }
    txt('ly-help',l.type === 'code' ? Codes.hint(l,L) : l.qrText ? QRLabel.hint(l,L,images.get(l.src),stickerScale(L,selected().sticker)) :
      locked ? 'Destrave a posição para mover ou redimensionar esta camada.' :
      'Na prévia da etiqueta, arraste a camada selecionada ou use dois dedos para mudar o tamanho.'+
      (curved ? ' O raio ajusta a curva. Textos longos diminuem para caber em uma volta.' :
      isText ? '' : ' O tamanho indica o maior lado.'));
  }
  const fontName = id => fonts.find(([key]) => key === id)?.[1];
  return {init,sync:syncUI,current,selectLayer,validate,sources,paint,paintText,baseVisible,start,drag,add,loadFonts,fontName,placement,clipped,alignment,fitSafe,fitRisk,visitEdges,nearestPoints,copyToArts,textLines,shapePlan,drawShape};
})();
