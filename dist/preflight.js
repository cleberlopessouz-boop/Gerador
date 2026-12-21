'use strict';
const Preflight = (() => {
  const minPpi = 150;
  const outside=outsideLabel;
  // Nível 1 indica proximidade, 2 indica que parte da caixa sai da etiqueta.
  function edgeRisk(grid, margin, m, x0, y0, x1, y1) {
    let level = 0;
    for (const x of [x0,x1]) for (const y of [y0,y1]) {
      const px = m.a*x + m.c*y + m.e - grid.w/2;
      const py = m.b*x + m.d*y + m.f - grid.h/2;
      if (outside(grid,px,py,0)) return 2;
      if (outside(grid,px,py,margin)) level = 1;
    }
    return level;
  }

  // Desconsidera cantos transparentes de logotipos sem ler a imagem em tamanho real.
  function imageRisk(grid, margin, m, im, x, y, w, h) {
    const risk = edgeRisk(grid,margin,m,x,y,x+w,y+h);
    if (!risk) return 0;
    const side = 96;
    const ctx = surface(side,side).getContext('2d',{willReadFrequently:true});
    ctx.drawImage(im,0,0,side,side);
    const {data} = ctx.getImageData(0,0,side,side);
    let visible = 0;
    // A seção de cada linha dentro do contorno é convexa. Bastam os extremos.
    for (let row=0; row<side; row++) {
      const alpha = col => data[4*(row*side+col)+3];
      let left = 0, right = side-1;
      while (left<side && alpha(left)<24) left++;
      if (left===side) continue;
      while (right>left && alpha(right)<24) right--;
      visible = Math.max(visible,edgeRisk(grid,margin,m,x+w*left/side,y+h*row/side,
        x+w*(right+1)/side,y+h*(row+1)/side));
      if (visible===risk) break;
    }
    return visible;
  }

  // Layers.paint posiciona, gira e comprime o texto, inclusive letra por letra
  // nos arcos. No contexto local medimos os limites em vez de pintar os glifos.
  function textRisk(ctx, grid, margin, layer, loaded) {
    let risk = 0;
    ctx.fillText = (text,x,y,maxWidth) => {
      if (risk===2 || !text.trim()) return;
      const t = ctx.measureText(text);
      const fit = maxWidth && t.width>maxWidth ? maxWidth/t.width : 1;
      // Fallback para navegadores sem medidas de tinta. Layers.paint usa 32 unidades/mm.
      const half = layer.size * 16;
      const left = t.actualBoundingBoxLeft ?? t.width/2;
      const right = t.actualBoundingBoxRight ?? t.width/2;
      const edge=layer.outline?(layer.outlineSize??4)/100*layer.size*32:0;
      risk = Math.max(risk,edgeRisk(grid,margin,ctx.getTransform(),
        x-fit*left-edge,y-(t.actualBoundingBoxAscent ?? half)-edge,
        x+fit*right+edge,y+(t.actualBoundingBoxDescent ?? half)+edge));
    };
    Layers.paint(ctx,grid,[layer],loaded);
    return risk;
  }

  function inspect(state, sheet, loaded, baseImage, ctx=surface(1,1).getContext('2d'),chosen) {
    const issues = new Map();
    if (state.edgeMarks) {
      const reason=Extras.markStatus(state,sheet);
      if(reason)issues.set('marks',{title:'Marcas nas margens suspensas',message:reason,target:{tab:'cut'}});
    }
    const n = chosen&&!state.batch?chosen.size:state.arts.filter(a=>a.qty).length;
    const firstRow = state.batch ? state.batch.rows.findIndex((_,i)=>!chosen||chosen.has(i)) : undefined;
    const pad=state.bleed?Extras.bleed(state,sheet):0;
    const ppi = density => Math.max(1,Math.floor(density*25.4+1e-6));
    state.arts.forEach((art,i) => {
    if (!art.qty || (chosen&&!state.batch&&!chosen.has(i))) return;
    const grid=state.mixed?tileGrid(state,sheet,i):sheet;
    const factor=stickerScale(grid,art.sticker);
    const margin = (state.safe||Math.min(1,Math.min(grid.w,grid.h)*.04)) + (state.guide ? state.line : 0);
    const largest = Math.max(grid.w,grid.h)+2*pad;
    // Tetos de pixels usados ao criar as telas do PDF.
    const output = state.batch ? Math.min(1600/largest,360/25.4) :
      Math.min(3200/largest,Math.sqrt(14000000/n/(grid.w+2*pad)/(grid.h+2*pad)));
    if (ppi(output)<minPpi) issues.set('pdf'+(state.mixed?i:''),{
      title:'Resolução do PDF'+(state.mixed?' · Arte '+(i+1)+' · '+artName(art):''),
      target:{tab:'shape',art:state.mixed?i:state.active,record:firstRow},
      message:'Cerca de '+ppi(output)+' ppp. Reduza a etiqueta ou divida as artes em PDFs menores.'
    });
      const name = 'Arte '+(i+1)+' · '+artName(art);
      const add = (index,code,item,message,row) => {
        const key = i+'-'+index+'-'+code;
        const current = issues.get(key);
        if (current) current.count++;
        else issues.set(key,{title:name+' · '+item,message,row,count:1,
          target:{tab:index<0?'image':'layers',art:i,layer:index,record:row?row-1:firstRow}});
      };
      const resolution = (index,item,density) => {
        if (ppi(density)<minPpi && density<output)
          add(index,'resolution',item,'Baixa resolução no tamanho impresso ('+ppi(density)+
            ' ppp). Reduza a imagem ou use um arquivo maior para atingir '+minPpi+' ppp.');
      };
      if (art.src!==blankImage && Layers.baseVisible(art.layers)) {
        const im = baseImage(art);
        const ratio = imageRatio(grid,art,im,pad);
        resolution(-1,'Imagem de fundo',1/ratio);
        // O fundo pode preencher a etiqueta de propósito. Só destaque deslocamentos graves.
        if (outside(grid,art.dx,art.dy,margin))
          add(-1,'edge','Imagem de fundo','O centro da imagem está na borda ou fora da etiqueta. Confira a posição em Imagens.');
      }
      const rows = state.batch ? state.batch.rows.length : 1;
      let first=true;
      for (let r=0; r<rows; r++) {
        if (chosen&&state.batch&&!chosen.has(r)) continue;
        const current = Batch.forRow(art,state.batch,r,grid);
        current.layers.forEach((layer,j) => {
          const variable = layer!==art.layers[j];
          if (layer.hidden || (!first && !variable)) return;
          const row = variable ? r+1 : undefined;
          let item, risk;
          if(layer.type==='code'){
            const warning=Codes.warning(layer,grid,margin,factor);
            if(warning)add(j,'code',layer.file||'Código',warning,row);
            return;
          }
          if (layer.type==='text') {
            if (!layer.text.trim()) return;
            item = 'Texto “'+layer.text.slice(0,36)+(layer.text.length>36?'…':'')+'”';
            risk = textRisk(ctx,grid,margin,layer,loaded);
          } else {
            const im = loaded.get(layer.src);
            item = layer.qrText ? 'QR Code' : layer.file;
            ctx.drawImage = (image,x,y,w,h) => {
              const m = ctx.getTransform();
              risk = layer.qrText ? edgeRisk(grid,margin,m,x,y,x+w,y+h) :
                imageRisk(grid,margin,m,image,x,y,w,h);
            };
            Layers.paint(ctx,grid,[layer],loaded);
            if (layer.qrText) {
              // QRLabel.draw gera oito pixels por módulo, contando a margem branca.
              const minimum = im.width/8*.35;
              if (layer.size*factor<minimum)
                add(j,'size',item,'O código pode ficar difícil de ler. Amplie para pelo menos '+
                  (Math.ceil(minimum*10/factor)/10).toLocaleString('pt-BR')+' mm ou encurte o conteúdo.');
            } else resolution(j,item,Math.max(im.width,im.height)/layer.size);
          }
          if (risk) {
            const problem = layer.qrText ? 'A margem branca do QR Code' : 'O conteúdo';
            add(j,'edge',item,problem+(risk===2?' pode sair da etiqueta.':' está perto do corte.')+
              ' Mova para o centro ou reduza o tamanho em Camadas.',row);
          }
        });
        first=false;
      }
    });
    return [...issues.values()];
  }

  // Os índices da revisão pertencem ao projeto que gerou os avisos. Uma
  // reimpressão tem seu próprio estado e não deve tentar selecionar itens nele.
  const canNavigate = source => source.project===s && source.arts===s.arts && source.batch===s.batch && source.sheet===L;
  function goToIssue(target,source) {
    if (!canNavigate(source)) return notify('O projeto mudou. Verifique a impressão novamente.');
    const {tab,art,layer,record} = target;
    let focus = 'edgeMarks';
    if (tab !== 'cut') {
      s.active = art;
      historyKey = '';
      if (s.batch) Batch.selectRecord(record);
    }
    changeTab(tab);
    if (tab==='layers') {
      if (!Layers.selectLayer(s.arts[art].layers[layer])) return notify('Verifique a camada novamente.');
      focus = 'ly-heading';
    } else if (tab==='image') {
      changeMode('one');
      focus = 'editing';
    } else if (tab==='shape') focus = 'shapeSize';
    const control = $(focus);
    if (control.tabIndex<0) control.tabIndex=-1;
    control.focus({preventScroll:true});
    control.scrollIntoView({block:'start',inline:'nearest'});
  }

  function report(issues, exporting, source) {
    const dialog = document.createElement('dialog');
    dialog.id = 'printCheck';
    dialog.setAttribute('aria-labelledby','printCheckTitle');
    dialog.setAttribute('aria-describedby','printCheckInfo');
    dialog.innerHTML = '<h2 id="printCheckTitle">Revisão de impressão</h2><p id="printCheckInfo"></p>'+
      '<ul tabindex="0" aria-label="Avisos de impressão"></ul><div class="print-actions">'+
      '<button class="outline" autofocus></button><button class="primary">Gerar PDF mesmo assim</button></div>';
    dialog.querySelector('p').textContent = issues.length ?
      (issues.length===1?'1 aviso para conferir.':issues.length+' avisos para conferir.') :
      'Nenhum aviso de resolução, corte ou tamanho de QR Code. Faça uma prova em papel a 100% e teste a leitura dos códigos.';
    const list = dialog.querySelector('ul');
    list.hidden = !issues.length;
    const actions = {layers:'Ajustar camada',image:'Ajustar imagem',shape:'Ajustar formato',cut:'Ver marcas'};
    let jump;
    for (const issue of issues) {
      const li = document.createElement('li'), title = document.createElement('strong');
      title.textContent = issue.title + (issue.row ? ' · Registro '+issue.row+
        (issue.count>1?' e mais '+(issue.count-1):'') : '');
      li.append(title,issue.message);
      if (issue.target && canNavigate(source)) {
        const adjust = document.createElement('button');
        adjust.type = 'button';
        adjust.className = 'print-jump';
        adjust.textContent = actions[issue.target.tab]+(issue.row?' · Registro '+issue.row:'');
        title.id = 'printIssue'+list.children.length;
        adjust.setAttribute('aria-describedby',title.id);
        adjust.onclick = () => {jump=issue.target;dialog.close()};
        li.append(adjust);
      }
      list.append(li);
    }
    const back = dialog.querySelector('.outline'), proceed = dialog.querySelector('.primary');
    back.textContent = exporting ? 'Voltar e ajustar' : 'Fechar';
    back.onclick = () => dialog.close();
    proceed.hidden = !exporting;
    proceed.onclick = () => dialog.close('continue');
    document.body.append(dialog);
    const result = new Promise(resolve => {
      dialog.onclose = () => {
        dialog.remove();
        resolve(!jump && dialog.returnValue==='continue');
        if (jump) goToIssue(jump,source);
      };
    });
    dialog.showModal();
    return result;
  }

  async function review(exporting,chosen,state=s,sheet=L) {
    const source = {project:state,arts:state.arts,batch:state.batch,sheet};
    await fontsLoaded;
    if (sheet.error || !ready()) {
      notify(sheet.error || 'Aguarde o carregamento das imagens.');
      return false;
    }
    let issues;
    try {
      issues = inspect(state,sheet,images,getArt,undefined,chosen);
    } catch {
      issues = [{title:'Verificação incompleta',message:'Confira a prévia e imprima uma folha de teste antes de usar o papel de etiquetas.'}];
    }
    return exporting && !issues.length ? true : report(issues,exporting,source);
  }
  function init() {
    const panel = $('preflight');
    panel.classList.add('group');
    panel.innerHTML = '<h2>Antes de imprimir</h2>'+
      '<p>Confira a nitidez das imagens, a distância até o corte e o tamanho dos códigos. A resolução é medida em pixels por polegada (ppp).</p>'+
      '<button class="outline" aria-haspopup="dialog">Verificar impressão</button>';
    panel.querySelector('button').onclick = () => review(false);
  }
  return {init,inspect,confirm:(chosen,state,sheet)=>review(true,chosen,state,sheet)};
})();
