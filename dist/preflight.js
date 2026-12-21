'use strict';
const Preflight = (() => {
  const minPpi = 150;
  // A galeria consulta uma etiqueta de forma síncrona. Para listas completas,
  // percorremos o mesmo iterador em blocos sem repetir avisos de camadas fixas.
  function* scan(state,sheet,loaded,baseImage,chosen,affected) {
    const issues = new Map();
    if (state.edgeMarks) {
      const reason=Extras.markStatus(state,sheet);
      if(reason)issues.set('marks',{title:'Marcas nas margens suspensas',message:reason,target:{tab:'cut'}});
    }
    const n = chosen&&!state.batch?chosen.size:state.arts.filter(a=>a.qty).length;
    const firstRow = state.batch ? state.batch.rows.findIndex((_,i)=>!chosen||chosen.has(i)) : undefined;
    const pad=state.bleed?Extras.bleed(state,sheet):0;
    const ppi = density => Math.max(1,Math.floor(density*25.4+1e-6));
    let completed=0;
    for (const [i,art] of state.arts.entries()) {
      if (!art.qty || (chosen&&!state.batch&&!chosen.has(i))) continue;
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
        if(row)affected?.add(row-1);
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
        if (outsideLabel(grid,art.dx,art.dy,margin))
          add(-1,'edge','Imagem de fundo','O centro da imagem está na borda ou fora da etiqueta. Confira a posição em Imagens.');
      }
      const rows = state.batch ? state.batch.rows.length : 1;
      // Dentro de uma camada, só o texto resolvido muda entre registros.
      const cache = [];
      let first=true;
      for (let r=0; r<rows; r++) {
        if (chosen&&state.batch&&!chosen.has(r)) continue;
        const current = Batch.forRow(art,state.batch,r,grid);
        for(const [j,layer] of current.layers.entries()){
          const variable = layer!==art.layers[j];
          if (layer.hidden || (!first && !variable)) continue;
          const row = variable ? r+1 : undefined;
          if(layer.type==='text'&&!layer.text.trim())continue;
          if(j&&state.batch)yield completed;
          const saved=variable&&layer.text.length<=256?(cache[j]??=new Map()):null;
          let warning=saved?.get(layer.text);
          if(warning===undefined){
            // O editor e a revisão usam os mesmos contornos de tinta, escala
            // da figurinha, transparência de imagens e margem branca do QR.
            warning=layer.type==='code'?Codes.warning(layer,grid,margin,factor):
              Layers.fitRisk(layer,grid,loaded,margin,factor);
            if(saved&&saved.size<128)saved.set(layer.text,warning);
          }
          if(layer.type==='code'){
            if(warning)add(j,'code',layer.file||'Código',warning,row);
            continue;
          }
          let item;
          if(layer.type==='text'){
            item = 'Texto “'+layer.text.slice(0,36)+(layer.text.length>36?'…':'')+'”';
          }else{
            const im = loaded.get(layer.src);
            item = layer.qrText ? 'QR Code' : layer.file;
            if (layer.qrText) {
              // QRLabel.draw gera oito pixels por módulo, contando a margem branca.
              const minimum = im.width/8*.35;
              if (layer.size*factor<minimum)
                add(j,'size',item,'O código pode ficar difícil de ler. Amplie para pelo menos '+
                  (Math.ceil(minimum*10/factor)/10).toLocaleString('pt-BR')+' mm ou encurte o conteúdo.');
            } else resolution(j,item,Math.max(im.width,im.height)/layer.size);
          }
          if (warning) {
            const problem = layer.qrText ? 'A margem branca do QR Code' : 'O conteúdo';
            add(j,'edge',item,problem+(warning===2?' pode sair da etiqueta.':' está perto do corte.')+
              ' Mova para o centro ou reduza o tamanho em Camadas.',row);
          }
        }
        first=false;
        yield ++completed;
      }
    }
    return [...issues.values()];
  }

  function inspect(state,sheet,loaded,baseImage,_ctx,chosen) {
    const iterator=scan(state,sheet,loaded,baseImage,chosen);
    let step;
    do step=iterator.next();while(!step.done);
    return step.value;
  }

  async function scanList(state,sheet,loaded,baseImage,chosen,progress,active,affected) {
    if(!active())return null;
    const total=chosen?.size??state.batch.rows.length;
    const iterator=scan(state,sheet,loaded,baseImage,chosen,affected);
    let start=Date.now(),from=0;
    while(true){
      const {value,done}=iterator.next();
      if(done){
        progress(total,total);
        return active()?value:null;
      }
      if(value===total||(value-from<64&&Date.now()-start<14))continue;
      progress(value,total);
      if(!active())return null;
      if(globalThis.scheduler?.yield)await globalThis.scheduler.yield();
      else await new Promise(resolve=>setTimeout(resolve,0));
      if(!active())return null;
      start=Date.now();
      from=value;
    }
  }

  async function warningRows(state,sheet,loaded,baseImage,progress=()=>{},active=()=>true) {
    const affected=new Set();
    const issues=await scanList(state,sheet,loaded,baseImage,null,progress,active,affected);
    if(!issues)return null;
    // Avisos do papel, da base e das camadas fixas aparecem em cada miniatura.
    if(issues.some(issue=>!issue.row))return new Set(state.batch.rows.keys());
    return affected;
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

  function progressDialog() {
    const dialog=document.createElement('dialog');
    dialog.id='printScan';
    dialog.setAttribute('aria-labelledby','printScanTitle');
    dialog.innerHTML='<h2 id="printScanTitle">Verificando impressão</h2>'+
      '<p></p><progress aria-label="Registros verificados"></progress>'+
      '<button class="outline" autofocus>Cancelar revisão</button>';
    dialog.querySelector('button').onclick=()=>dialog.close();
    document.body.append(dialog);
    dialog.showModal();
    return dialog;
  }

  const snapshot=(project,sheet)=>({project,arts:project.arts,batch:project.batch,sheet});
  let reviewing=false;
  async function review(exporting,chosen,state=s,sheet=L) {
    if(reviewing)return false;
    reviewing=true;
    const source=snapshot(state,sheet),editor=snapshot(s,L);
    let progress;
    const active=()=>canNavigate(editor)&&(!progress||progress.open);
    const updateProgress=(done,total)=>{
      if(done===total)return;
      progress??=progressDialog();
      const bar=progress.querySelector('progress');
      bar.max=total;bar.value=done;
      progress.querySelector('p').textContent=done+' de '+total+' registros';
    };
    try {
      await fontsLoaded;
      if(!active())return false;
      if (sheet.error || !ready()) {
        notify(sheet.error || 'Aguarde o carregamento das imagens.');
        return false;
      }
      let issues;
      try {
        issues=state.batch?
          await scanList(state,sheet,images,getArt,chosen,updateProgress,active):
          inspect(state,sheet,images,getArt,undefined,chosen);
        if(!exporting&&issues&&active())globalThis.GeradorUso?.acao('revisao');
      } catch {
        if(!active())return false;
        issues = [{title:'Verificação incompleta',message:'Confira a prévia e imprima uma folha de teste antes de usar o papel de etiquetas.'}];
      } finally {
        if(progress?.open)progress.close();
        progress?.remove();
      }
      if(!issues||!canNavigate(editor))return false;
      if(exporting&&!issues.length)return true;
      return await report(issues,exporting,source)&&canNavigate(editor);
    } finally {
      reviewing=false;
    }
  }
  function init() {
    const panel = $('preflight');
    panel.classList.add('group');
    panel.innerHTML = '<h2>Antes de imprimir</h2>'+
      '<p>Confira a nitidez das imagens, a distância até o corte e o tamanho dos códigos. A resolução é medida em pixels por polegada (ppp).</p>'+
      '<button class="outline" aria-haspopup="dialog">Verificar impressão</button>';
    panel.querySelector('button').onclick = () => review(false);
  }
  return {init,inspect,warningRows,confirm:(chosen,state,sheet)=>review(true,chosen,state,sheet)};
})();
