// PDF em medidas físicas. Cada arte é codificada uma vez e compartilhada pelas páginas.
;(() => {
  'use strict';
  const pt = 72 / 25.4;
  const mm = v => String(+(v * pt).toFixed(5));
  const xy = (x, y) => mm(x) + ' ' + mm(y);
  const jpeg = (canvas, quality) => new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob && blob.type === 'image/jpeg') resolve(blob);
      else reject(new Error('Não foi possível converter a imagem para impressão.'));
    }, 'image/jpeg', quality);
  });

  // Contorno inscrito no retângulo da etiqueta, já com a origem no canto inferior esquerdo.
  function guide(x, y, w, h, shape, radius, stroke) {
    x += stroke / 2;
    y += stroke / 2;
    w -= stroke;
    h -= stroke;
    if (w <= 0 || h <= 0) throw new Error('A linha de corte é larga demais para a etiqueta.');
    const rx = shape === 'circle' ? w / 2 : Math.max(0, Math.min(radius - stroke / 2, w / 2, h / 2));
    const ry = shape === 'circle' ? h / 2 : rx;
    if (!rx) return xy(x, y) + ' ' + xy(w, h) + ' re S\n';
    const a = x + w, b = y + h;
    const dx = rx * 0.552284749831, dy = ry * 0.552284749831;
    return [
      xy(x + rx, y), 'm', xy(a - rx, y), 'l',
      xy(a - rx + dx, y), xy(a, y + ry - dy), xy(a, y + ry), 'c',
      xy(a, b - ry), 'l',
      xy(a, b - ry + dy), xy(a - rx + dx, b), xy(a - rx, b), 'c',
      xy(x + rx, b), 'l',
      xy(x + rx - dx, b), xy(x, b - ry + dy), xy(x, b - ry), 'c',
      xy(x, y + ry), 'l',
      xy(x, y + ry - dy), xy(x + rx - dx, y), xy(x + rx, y), 'c h S\n'
    ].join(' ');
  }

  // Na prova, procure uma faixa livre para a régua, inclusive entre colunas.
  // Em grades sem espaços, a régua cruza o miolo das etiquetas sem apagar linhas.
  function ruler(width, height, page) {
    function strip(size, key, span) {
      const starts = [...new Set(page.map(c => c[key]))].sort((a, b) => a - b);
      let pos = 4;
      for (const start of [...starts, size - 4]) {
        if (start - pos >= 9) return (pos + start) / 2;
        pos = Math.max(pos, start + span);
      }
      return null;
    }
    const y = strip(height, 'y', page[0].h);
    const x = strip(width, 'x', page[0].w);
    const vertical = (width < 110 && height > width) || (y === null && x !== null && height >= 110);
    const side = vertical ? height : width;
    const length = [100, 50, 20, 10].find(n => side >= n + 10);
    const distance = c => Math.hypot(c.x + c.w / 2 - width / 2, c.y + c.h / 2 - height / 2);
    const middle = page.reduce((a, b) => distance(a) <= distance(b) ? a : b);
    const clear = (vertical ? x : y) !== null;
    const cx = middle.x + middle.w / 2, cy = middle.y + middle.h / 2;
    const cross = vertical ? x ?? cx : height - (y ?? cy);
    const center = Math.max(4, Math.min((vertical ? width : height) - 4, cross));
    const start = (side - length) / 2;
    const transform = vertical ? '0 1 -1 0 ' + xy(center, start) : '1 0 0 1 ' + xy(start, center);
    let out = 'q ' + transform + ' cm 0 G 0 g [] 0 d ' + mm(0.2) + ' w\n';
    out += xy(0, -1) + ' m ' + xy(length, -1) + ' l S\n';
    for (let n = 0; n <= length; n += 10) {
      const h = n === 0 || n === length ? (clear ? 1.7 : 1.1) : 0.6;
      out += xy(n, -1 - h) + ' m ' + xy(n, -1 + h) + ' l S\n';
    }
    const label = length + ' mm' + (clear && length >= 50 ? '   /   Imprima a 100%' : '');
    const textX = clear ? 0 : Math.max(0, Math.min(length - 9, (vertical ? height - cy : cx) - start - 4));
    out += 'BT /F1 ' + (clear && length >= 50 ? '8' : '6') + ' Tf ' +
      xy(textX, clear ? 1.3 : 0.45) + ' Td (' + label + ') Tj ET\nQ\n';
    return out;
  }

  window.makePDF = async function makePDF({
    width, height, pages, shape = 'circle', radius = 0, line = 0,
    color = '#666666', dash = false, artworks, renderArtwork, proof = false,
    pad = 0, mirror = false, contours, outlinesOnly = false, marks
  }) {
    if (!(width > 0 && height > 0 && pages.length)) throw new Error('Confira o tamanho e o conteúdo da folha.');
    // Os trechos de sintaxe do PDF contêm somente ASCII. Os bytes das fotos ficam em Blobs.
    const objects = [null, null, null]; // 1 = catálogo, 2 = árvore de páginas
    function stream(dict, data) {
      const len = typeof data === 'string' ? data.length : data.size;
      return objects.push(['<< ' + dict + ' /Length ' + len + ' >>\nstream\n', data, '\nendstream']) - 1;
    }
    const images = new Map();
    // A prova é vetorial e dispensa o carregamento ou a conversão das fotos.
    let font;
    if (proof) {
      if (Math.min(width, height) < 20 || pages.length !== 1 || !pages[0].length) throw new Error('Confira a folha de prova.');
      font = objects.push(['<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']) - 1;
      line = 0.12;
      color = '#666666';
      dash = false;
    } else if (!outlinesOnly) for (const page of pages) {
      for (const {id} of page) {
        // Uma planilha reutiliza a mesma tela para todas as linhas. Só os JPEGs ficam na memória.
        if (renderArtwork && images.has(id)) continue;
        const canvas = renderArtwork ? renderArtwork(id) : artworks.get(id);
        if (!canvas) throw new Error('Uma arte está ausente. Confira as imagens da folha.');
        if (!renderArtwork && images.has(canvas)) continue;
        const data = await jpeg(canvas,renderArtwork ? .94 : 1);
        const ref = stream('/Type /XObject /Subtype /Image /Width ' + canvas.width +
          ' /Height ' + canvas.height + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode', data);
        images.set(renderArtwork ? id : canvas, ref);
      }
    }
    const rgb = (/^#[0-9a-f]{6}$/i.test(color) ? color : '#666666').slice(1)
      .match(/../g).map(c => (parseInt(c, 16) / 255).toFixed(5)).join(' ');
    const kids = [];
    for (const page of pages) {
      const used = new Set();
      let art = '', outlines = '';
      for (const cell of page) {
        const {x, w, h, id} = cell, y = height - cell.y - h;
        if (![x, y, w, h].every(Number.isFinite) || w <= 0 || h <= 0) throw new Error('Confira as medidas das etiquetas.');
        if (!proof && !outlinesOnly) {
          const ref = images.get(renderArtwork ? id : artworks.get(id));
          used.add(ref);
          art += 'q ' + mm(w + 2*pad) + ' 0 0 ' + mm(h + 2*pad) + ' ' + xy(x-pad, y-pad) + ' cm /Im' + ref + ' Do Q\n';
        }
        if (line > 0) {
          const paths=contours?.get(id);
          if(paths?.length){
            for(const path of paths) {
              for(let j=0;j<path.length;j++)outlines+=xy(x+path[j][0],y+h-path[j][1])+(j?' l\n':' m\n');
              outlines+='h S\n';
            }
          }else outlines += guide(x, y, w, h, cell.shape??shape, cell.radius??radius, line);
        }
      }
      if (outlines) art += rgb + ' RG ' + mm(line) + ' w ' +
        (dash ? '[' + xy(1, 0.7) + '] 0 d' : '[] 0 d') + '\n' + outlines;
      const lines=marks?.[kids.length];
      if (lines?.length) {
        art+='q 0.2 G [] 0 d '+mm(.15)+' w\n';
        for(const [x1,y1,x2,y2] of lines)art+=xy(x1,height-y1)+' m '+xy(x2,height-y2)+' l S\n';
        art+='Q\n';
      }
      if (mirror) art='q -1 0 0 1 '+mm(width)+' 0 cm\n'+art+'Q\n';
      if (proof) art += ruler(width, height, page);
      const contents = stream('', art);
      const resources = proof ? '/Font << /F1 ' + font + ' 0 R >>' :
        '/XObject << ' + [...used].map(i => '/Im' + i + ' ' + i + ' 0 R').join(' ') + ' >>';
      const ref = objects.push(['<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + xy(width, height) +
        '] /Resources << ' + resources + ' >> /Contents ' + contents + ' 0 R >>']) - 1;
      kids.push(ref + ' 0 R');
    }
    objects[1] = ['<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>'];
    objects[2] = ['<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + kids.length + ' >>'];
    const parts = ['%PDF-1.7\n%', new Uint8Array([226, 227, 207, 211, 10])];
    let offset = parts[0].length + parts[1].length;
    let xref = 'xref\n0 ' + objects.length + '\n0000000000 65535 f \n';
    for (let i = 1; i < objects.length; i++) {
      xref += String(offset).padStart(10, '0') + ' 00000 n \n';
      for (const part of [i + ' 0 obj\n', ...objects[i], '\nendobj\n']) {
        parts.push(part);
        offset += typeof part === 'string' ? part.length : part.size;
      }
    }
    parts.push(xref, 'trailer\n<< /Size ' + objects.length + ' /Root 1 0 R >>\nstartxref\n' + offset + '\n%%EOF\n');
    return new Blob(parts, {type: 'application/pdf'});
  };
})();
