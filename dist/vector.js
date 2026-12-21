'use strict';
// Arquivo independente em milímetros. Os elementos ocultos ficam fora da exportação.
const Vector = (() => {
  function n(value) {
    if (!Number.isFinite(value)) throw Error('Confira as medidas da etiqueta.');
    return String(+value.toFixed(8));
  }
  const xml = text => String(text).replace(/[\0-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g,'�')
    .replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
    .replaceAll('"','&quot;').replaceAll("'",'&apos;');
  function color(value) {
    if (!/^#[a-f0-9]{6}$/i.test(value)) throw Error('Confira as cores da etiqueta.');
    return value;
  }
  const move = (x,y,angle=0) => 'translate('+n(x)+' '+n(y)+')'+(angle?' rotate('+n(angle)+')':'');
  function shape(g,attrs='',inset=0) {
    const {w,h,radius} = g;
    if (g.shape === 'circle') return '<ellipse cx="'+n(w/2)+'" cy="'+n(h/2)+'" rx="'+n(w/2-inset)+
      '" ry="'+n(h/2-inset)+'" '+attrs+'/>';
    return '<rect x="'+n(inset)+'" y="'+n(inset)+'" width="'+n(w-2*inset)+'" height="'+n(h-2*inset)+
      '" rx="'+n(Math.max(0,radius-inset))+'" '+attrs+'/>';
  }

  // Em Matriz-publico.html os binários e as licenças já estão no próprio documento.
  // No site instalado, os mesmos arquivos locais são atendidos pelo cache offline.
  async function local(file) {
    const res = await fetch('./'+file);
    if (!res.ok) throw Error('A fonte local não está disponível.');
    return res;
  }
  function embeddedFont(id,weight) {
    for (const sheet of document.styleSheets) {
      if (sheet.href) continue;
      for (const rule of sheet.cssRules) {
        const style = rule.style;
        if (style?.getPropertyValue('font-family').replace(/["']/g,'').trim() !== id) continue;
        const bold = style.getPropertyValue('font-weight') === '700';
        if (id === 'DM' && bold !== (weight === '700')) continue;
        const src = style.getPropertyValue('src').match(/data:font\/(?:ttf|woff2);base64,[A-Za-z0-9+/=]+/);
        if (src) return src[0];
      }
    }
    throw Error('Confira as fontes da cópia portátil.');
  }
  async function fonts(needed) {
    if (!needed.size) return '';
    const portable = document.getElementById('font-license');
    const terms = new Set();
    let css = '';
    for (const [file,{id,weight}] of needed) {
      const dm = id === 'DM';
      const url = portable ? embeddedFont(id,weight) : await dataURL(new Blob(
        [await (await local(file)).arrayBuffer()],{type:dm?'font/ttf':'font/woff2'}));
      terms.add(dm?'OFL.txt':'Fonts.txt');
      css += '@font-face{font-family:'+id+';font-weight:'+weight+';src:url('+url+
        ') format("'+(dm?'truetype':'woff2')+'")}';
    }
    const license = portable ? portable.textContent : (await Promise.all(
      [...terms].map(async file => (await local(file)).text()))).join('\n');
    return '<metadata>'+xml(license)+'</metadata><style>'+css+'</style>';
  }
  function textLayer(l,i,needed,defs) {
    const id = l.font || 'DM', family = Layers.fontName(id);
    if (!family) throw Error('Fonte desconhecida.');
    const weight = l.bold ? '700' : '400';
    if (id === 'DM') needed.set(l.bold?'700Bold.ttf':'400Regular.ttf',{id,weight});
    else needed.set(id+'.woff2',{id,weight:id==='Limelight'?'400':id==='Dancing'?'400 700':'300 700'});
    const context = surface(1,1).getContext('2d');
    let runs = '', gradient = false;
    Layers.paintText(context,l,(ctx,layer,value,max,units) => {
      const {a,b,c,d,e,f} = ctx.getTransform(), size = l.size * units;
      const length = max && ctx.measureText(value).width > max*units ?
        ' textLength="'+n(max*units)+'" lengthAdjust="spacingAndGlyphs"' : '';
      const start = '<text transform="matrix('+[a,b,c,d,e,f].map(n).join(' ')+')" font-size="'+n(size)+'"'+length;
      const end = '>'+xml(value)+'</text>';
      if (l.shadow) {
        const offset = n((l.shadowSize ?? 10)*size/100);
        runs += start+' x="'+offset+'" y="'+offset+'" opacity=".65" fill="'+color(l.shadow)+'"'+end;
      }
      if (l.gradient && !gradient) {
        defs.push('<linearGradient id="cor'+i+'" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="'+
          n(-size*.32)+'" y2="'+n(size*.32)+'"><stop stop-color="'+color(l.color)+'"/>'+
          '<stop offset="1" stop-color="'+color(l.gradient)+'"/></linearGradient>');
        gradient = true;
      }
      const outline = l.outline ? ' stroke="'+color(l.outline)+'" stroke-width="'+n((l.outlineSize ?? 4)*size/50)+
        '" stroke-linejoin="round" paint-order="stroke fill"' : '';
      runs += start+outline+' fill="'+(gradient?'url(#cor'+i+')':color(l.color))+'"'+end;
    });
    return '<g font-family="'+id+', '+family+', Arial, sans-serif" font-weight="'+weight+
      '" text-anchor="middle" dominant-baseline="central" xml:space="preserve">'+runs+'</g>';
  }
  function imageTag(im,scale,sharp=false) {
    const w = im.width * scale, h = im.height * scale;
    // Recrie o bitmap para descartar metadados da câmera e arquivos externos.
    let src;
    if (im.toDataURL) src = im.toDataURL('image/png');
    else {
      const factor = Math.min(1,2400/Math.max(im.width,im.height));
      const c = surface(im.width*factor,im.height*factor);
      c.getContext('2d').drawImage(im,0,0,c.width,c.height);
      src = c.toDataURL(/^data:image\/jpe?g;/i.test(im.src)?'image/jpeg':'image/png',.97);
      c.width = c.height = 1;
    }
    if (!/^data:image\/(?:png|jpeg);base64,[a-z0-9+/]+=*$/i.test(src)) throw Error('Não foi possível incluir uma imagem.');
    return '<image x="'+n(-w/2)+'" y="'+n(-h/2)+'" width="'+n(w)+'" height="'+n(h)+
      '" preserveAspectRatio="none"'+(sharp?' image-rendering="pixelated"':'')+' xlink:href="'+src+'"/>';
  }

  // Apenas a máscara da figurinha é calculada em pixels. O conteúdo continua editável.
  function silhouette(g,state,im) {
    const q = 1000/Math.max(g.w,g.h), c = surface(g.w*q,g.h*q);
    paintLabel(c,g,{...state,guide:false},im);
    c.width = c.height = 1;
    if (!c.cutPaths?.length) throw Error('A figurinha precisa de uma imagem ou camada visível.');
    return c.cutPaths.map(pts => 'M'+pts.map(([x,y]) => n(x)+' '+n(y)).join('L')+'Z').join('');
  }
  async function build(state,g,im,loaded,{guide=state.guide,transparent=false}={}) {
    const {w,h} = g, defs = ['<clipPath id="forma">'+shape(g)+'</clipPath>'], needed = new Map();
    const sticker = state.sticker > 0;
    let content = '';
    if (Layers.baseVisible(state.layers) && state.src !== blankImage) {
      const scale = imageRatio(g,state,im);
      if (state.fx?.shadow) defs.push('<filter id="sombra" x="-100%" y="-100%" width="300%" height="300%">'+
        '<feDropShadow dx="0" dy=".45" stdDeviation=".425" flood-opacity="'+n(state.fx.shadow/100)+'"/></filter>');
      const flip = state.flipX||state.flipY?' scale('+(state.flipX?-1:1)+' '+(state.flipY?-1:1)+')':'';
      const base = '<g id="base" transform="'+move(w/2+state.dx,h/2+state.dy,state.angle)+flip+'">'+imageTag(im,scale)+'</g>';
      content += state.fx?.shadow ? '<g filter="url(#sombra)">'+base+'</g>' : base;
    }
    for (const [i,l] of (state.layers || []).entries()) {
      if (l.hidden || l.type === 'base' || (l.type === 'text' && !l.text)) continue;
      content += '<g id="camada'+(i+1)+'" transform="'+move(w/2+l.x,h/2+l.y,l.angle)+'">';
      if (l.type === 'text') content += textLayer(l,i,needed,defs);
      else if (l.type === 'code') content += Codes.svg(l);
      else if (l.type === 'image') {
        const item = loaded.get(l.src);
        if (!item) throw Error('Aguarde o carregamento da imagem.');
        content += imageTag(item,l.size/Math.max(item.width,item.height),!!l.qrText);
      }
      content += '</g>';
      if (content.length > 60000000) throw Error('O SVG ficou muito grande. Use imagens menores ou exporte em PNG.');
    }
    content = '<g clip-path="url(#forma)">'+content+'</g>';
    let path = '';
    if (sticker) {
      path = silhouette(g,state,im);
      const factor = stickerScale(g,state.sticker);
      content = '<path id="borda" fill="#fff" d="'+path+'"/><g transform="'+
        move(w*(1-factor)/2,h*(1-factor)/2)+' scale('+n(factor)+')">'+content+'</g>';
    } else if (!transparent) content = shape(g,'id="fundo" fill="'+color(state.bg)+'"')+content;
    if (guide) {
      const style = 'id="corte" fill="none" stroke="'+color(state.color)+'" stroke-width="'+n(state.line)+
        '" stroke-linejoin="round"'+(state.stroke === 'dash'?' stroke-dasharray="1 .7"':'');
      content += sticker ? '<path d="'+path+'" '+style+'/>' : shape(g,style,state.line/2);
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="'+
      n(w)+'mm" height="'+n(h)+'mm" viewBox="0 0 '+n(w)+' '+n(h)+'"><title>'+xml(state.name)+
      '</title>'+await fonts(needed)+'<defs>'+defs.join('')+'</defs>'+content+'</svg>';
  }

  async function open() {
    if (busy || importing || !ready()) return notify('Aguarde o carregamento e tente de novo.');
    await fontsLoaded;
    const grid = L, art = selected(), index = s.batch ? Batch.index : s.active;
    const state = {...s,...formatOf(s),...Batch.forRow(art,s.batch,index,grid)};
    const name = fileName()+(s.batch?'-registro-':'-arte-')+(index+1)+'.svg';
    const im = getArt(art);
    modal('Exportar etiqueta em SVG',
      '<div id="vectorBox"><canvas id="vectorPreview" aria-label="Prévia da etiqueta"></canvas>'+
      '<div id="vectorSize"></div><label class="toggle"'+(state.sticker?' hidden':'')+'>'+
      'Fundo transparente<input type="checkbox" id="vectorTransparent"></label>'+
      '<label class="toggle">Incluir contorno de corte<input type="checkbox" id="vectorGuide"></label>'+
      '<p>Formas, textos e novos códigos ficam editáveis. Alguns editores exigem instalar as fontes.</p>'+
      '<p>As imagens ficam em pixels e podem incluir partes fora da etiqueta. Para enviar só o recorte, use PNG.</p>'+
      '<div id="vectorError" role="alert"></div><button class="primary" id="vectorDownload">Baixar SVG</button></div>');
    const box = $('vectorBox'), preview = $('vectorPreview'), error = $('vectorError');
    const button = $('vectorDownload'), guide = $('vectorGuide'), transparent = $('vectorTransparent');
    $('dialog').addEventListener('close',() => box.remove(),{once:true});
    $('vectorSize').textContent = (s.batch?'Registro ':'Arte ')+(index+1)+' · '+fmt(grid.w)+' × '+fmt(grid.h)+' mm';
    guide.checked = state.guide;
    const q = 520/Math.max(grid.w,grid.h);
    preview.width = Math.round(grid.w*q);
    preview.height = Math.round(grid.h*q);
    const refresh = () => paintLabel(preview,grid,{...state,guide:guide.checked,
      bg:transparent.checked?'transparent':state.bg},im);
    guide.onchange = transparent.onchange = refresh;
    refresh();
    button.onclick = async () => {
      button.disabled = guide.disabled = transparent.disabled = true;
      button.textContent = 'Gerando SVG…';
      error.textContent = '';
      try {
        const svg = await build(state,grid,im,images,{guide:guide.checked,transparent:transparent.checked});
        if (!button.isConnected || !$('dialog').open) return;
        download(new Blob([svg],{type:'image/svg+xml;charset=utf-8'}),name);
        globalThis.GeradorUso?.acao('svg');
        $('dialog').close();
      } catch (e) {
        error.textContent = e.message || 'Não foi possível gerar o SVG.';
      } finally {
        button.disabled = guide.disabled = transparent.disabled = false;
        button.textContent = 'Baixar SVG';
      }
    };
  }
  return {open,build};
})();
