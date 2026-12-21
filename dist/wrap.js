'use strict';
// Da embalagem cilíndrica para o retângulo de corte. Só a medida final
// é arredondada, na mesma precisão do editor.
const Wrap=(()=>{
 function number(raw){
  const str=String(raw).trim();
  return /^(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(str)?Number(str.replace(',','.')):NaN;
 }
 function measure({method,unit,length,height,seam,offset}){
  const scale=unit==='cm'?10:1,span=number(length)*scale,h=number(height)*scale;
  const delta=seam==='join'?0:number(offset);
  if(!(span>0&&Number.isFinite(span)))throw Error('Informe a medida do pote ou da garrafa.');
  if(!(h>=5&&h<=500))throw Error('Use uma altura entre 5 e 500 mm.');
  const circumference=method==='diameter'?Math.PI*span:span;
  if(!(delta>=0&&delta<circumference))throw Error('A emenda deve ser menor que uma volta completa.');
  const w=circumference+(seam==='overlap'?delta:-delta);
  if(!(w>=5&&w<=500))throw Error('A largura final precisa ficar entre 5 e 500 mm.');
  return {circumference,w:+w.toFixed(2),h:+h.toFixed(2)};
 }
 function plan(source,{w,h},orientation){
  const format={shape:'rect',w,h,radius:0},patch={...format,orientation};
  const active=source.arts[source.active];
  if(source.mixed&&active.sticker||!source.mixed&&source.arts.some(a=>a.sticker))
   return {error:'Desative Figurinha nas artes afetadas para usar o corte retangular.'};
  if(source.skip||source.omit?.length)
   return {error:'Há posições reservadas. Em Folha, reinicie as posições antes de mudar o corte.'};
  // A prévia reproduz applyPatch sem tocar na arte nem na pilha de desfazer.
  const draft=source.mixed?{...source,orientation,arts:source.arts.map(a=>
   a===active?{...a,format:{...a.format,...format}}:a)}:{...source,...patch};
  const grid=layout(draft);
  if(grid.error)return {error:grid.error};
  if(source.mixed&&!active.qty&&(w>grid.width-2*source.mx||h>grid.height-2*source.my))
   return {error:'O rótulo sem cópias não cabe nesta folha.'};
  return {grid,patch,draft};
 }
 // O molde ocupa uma folha nova, mesmo quando o projeto usa gabarito ou
 // posições reservadas. A grade 1 × 1 centraliza o corte e respeita as margens.
 function proofSheet(source,{w,h,circumference},orientation){
  const {width,height,x,y,error}=layout({...source,orientation,shape:'rect',radius:0,w,h,
   grid:'manual',cols:1,rows:1,mixed:false,active:0,arts:[{qty:1}],batch:null,
   skip:0,omit:[],shiftX:0,shiftY:0});
  if(error)return {error};
  // Compare as medidas na precisão do editor para não marcar uma falsa
  // sobreposição quando o diâmetro produz uma volta com várias casas decimais.
  const turn=+circumference.toFixed(2),edge=x+turn,depth=Math.min(4,h/3);
  const ticks=w>turn?[[edge,y,edge,y+depth],[edge,y+h,edge,y+h-depth]]:[];
  return {width,height,proof:true,pages:[[{x,y,w,h,shape:'rect',radius:0}]],marks:[ticks]};
 }
 function open(){
  if(importing||busy||!ready())return;
  const source=s,current=selected();
  modal('Medir pote ou garrafa','<div class="wrapForm">'+
   '<div class="wrapGuide"><svg viewBox="0 0 88 82" aria-hidden="true">'+
    '<g stroke="var(--muted)" fill="var(--panel,#fff)"><path d="M14 16h48v4c0 6 6 6 6 15v32c0 13-60 13-60 0V35c0-9 6-9 6-15z"/>'+
    '<path d="M12 11v6c0 10 52 10 52 0v-6z"/><ellipse cx="38" cy="11" rx="26" ry="7"/></g>'+
    '<path fill="var(--pale)" d="M8 34c0 13 60 13 60 0v28c0 13-60 13-60 0z"/>'+
    '<path d="M76 34h7m-3 0v28m-4 0h7"/>'+
    '<g id="wrapTape"><path d="M4 46c0 16 68 16 68 0"/><path stroke-dasharray="3 4" d="M4 46c0-13 68-13 68 0"/></g>'+
    '<path id="wrapDiameter" d="M12 47h52m-5-4 5 4-5 4m-42-8-5 4 5 4"/></svg>'+
    '<p id="wrapHelp"></p></div>'+
   '<div class="wrapRow"><label>Como mediu?<select id="wrapMethod"><option value="around">Volta completa</option><option value="diameter">Diâmetro</option></select></label>'+
    '<label>Unidade<select id="wrapUnit"><option>mm</option><option>cm</option></select></label></div>'+
   '<div class="wrapRow wrapSplit"><label><span id="wrapLabel">Volta (mm)</span><input inputmode="decimal" id="wrapLength" maxlength="12" placeholder="Ex. 180" aria-describedby="wrapHelp"></label>'+
    '<label><span id="wrapHigh">Altura (mm)</span><input inputmode="decimal" id="wrapHeight" maxlength="12"></label></div>'+
   '<div class="wrapRow"><label>Encontro das pontas<select id="wrapSeam"><option value="gap">Deixar espaço</option><option value="join">Unir pontas</option><option value="overlap">Sobrepor</option></select></label>'+
    '<label id="wrapAdjust"><span id="wrapAmount">Folga (mm)</span><input inputmode="decimal" id="wrapOffset" maxlength="9" value="3"></label></div>'+
   '<label>Orientação da folha<select id="wrapPaper"><option value="portrait">Retrato</option><option value="landscape">Paisagem</option></select></label>'+
   '<div class="wrapResult" role="status"><strong id="wrapSize"></strong><p id="wrapFit"></p></div>'+
   '<p id="wrapTarget"></p><p id="wrapProofStatus" role="status"></p>'+
   '<div class="wrapActions"><button type="button" id="wrapProof" class="outline" aria-describedby="wrapProofStatus" disabled>Baixar molde para teste</button>'+
   '<button id="wrapApply" class="primary" disabled>Aplicar medidas</button></div></div>');
  const method=$('wrapMethod'),unit=$('wrapUnit'),len=$('wrapLength'),height=$('wrapHeight');
  const seam=$('wrapSeam'),offset=$('wrapOffset'),paper=$('wrapPaper'),apply=$('wrapApply');
  const test=$('wrapProof'),status=$('wrapProofStatus');
  height.value=fmt(L.h);paper.value=source.orientation;
  const names={portrait:'Retrato',landscape:'Paisagem'};
  const scope=source.mixed?'Só na arte “'+artName(current)+'”'+(!current.qty?' (sem cópias)':''):
   source.batch?'Em toda a lista':source.arts.length===1?'Na arte atual':'Nas '+source.arts.length+' artes';
  txt('wrapTarget',scope+'. Confira os textos.');
  const hint='Use papel comum a 100%.';
  let timer,preview,proof,working=false,lastUnit=unit.value;
  function refresh(){
   clearTimeout(timer);preview=proof=null;apply.disabled=test.disabled=true;
   if(source!==s||!apply.isConnected)return;
   status.textContent=hint;
   const diameter=method.value==='diameter';
   $('wrapTape').style.display=diameter?'none':'';
   $('wrapDiameter').style.display=diameter?'':'none';
   txt('wrapHelp',diameter?'No cilindro, meça de borda a borda pelo centro da base. Use a altura da parte reta.':
    'Dê uma volta com uma tira de papel na parte reta do cilindro. Meça a tira aberta.');
   txt('wrapLabel',(diameter?'Diâmetro':'Volta')+' ('+unit.value+')');
   txt('wrapHigh','Altura ('+unit.value+')');
   len.placeholder='Ex. '+(diameter?60:180)/(unit.value==='cm'?10:1);
   $('wrapAdjust').hidden=seam.value==='join';
   txt('wrapAmount',seam.value==='gap'?'Folga (mm)':'Sobrepor (mm)');
   txt('wrapSize','Rótulo retangular');
   try{
    const size=measure({method:method.value,unit:unit.value,length:len.value,height:height.value,seam:seam.value,offset:offset.value});
    txt('wrapSize',fmt(size.w)+' × '+fmt(size.h)+' mm');
    const alt=paper.value==='portrait'?'landscape':'portrait';
    const sheet=proofSheet(source,size,paper.value);
    if(sheet.error){
     if(!proofSheet(source,size,alt).error)throw Error('Não cabe nesta orientação. Escolha '+names[alt]+' para encaixar.');
     throw Error(sheet.error);
    }
    proof=sheet;test.disabled=working;
    if(sheet.marks[0].length)status.textContent+=' Os traços indicam a sobreposição.';
    const result=plan(source,size,paper.value);
    if(result.error){
     if(!plan(source,size,alt).error)throw Error('O molde cabe. Para aplicar à folha, escolha '+names[alt]+'.');
     throw Error(result.error);
    }
    const {grid,patch}=result;
    const fit=(grid.mixed?'Folha mista':grid.per+' por folha')+' · '+grid.pages+(grid.pages===1?' folha':' folhas');
    if(!Object.keys(patch).some(key=>setting(key)!==patch[key]))throw Error(fit+'. Essas medidas já estão em uso.');
    txt('wrapFit','Volta de '+fmt(size.circumference)+' mm. '+fit+'.');
    preview=patch;apply.disabled=working;
   }catch(e){txt('wrapFit',e.message)}
  }
  unit.onchange=()=>{
   if(lastUnit!==unit.value){
    for(const field of [len,height]){
     const n=number(field.value);
     if(Number.isFinite(n))field.value=String(+(n*(unit.value==='cm'?.1:10)).toFixed(10)).replace('.',',');
    }
    lastUnit=unit.value;
   }
   refresh();
  };
  method.onchange=()=>{len.value='';refresh();len.focus()};
  paper.onchange=seam.onchange=refresh;
  for(const field of [len,height,offset])field.oninput=()=>{
   clearTimeout(timer);proof=preview=null;apply.disabled=test.disabled=true;timer=setTimeout(refresh,110);
  };
  test.onclick=async()=>{
   if(working)return;
   refresh();if(!proof)return;
   const sheet=proof,ticket=LastExport.session(),tip=status.textContent;
   const currentSheet=()=>sheet===proof&&source===s&&test.isConnected&&$('dialog').open;
   working=apply.disabled=test.disabled=true;
   test.setAttribute('aria-busy','true');status.textContent='Gerando o molde em PDF…';
   try{
    const blob=await makePDF(sheet);
    if(!currentSheet())return;
    download(blob,fileName()+'-molde.pdf',ticket);
    globalThis.GeradorUso?.acao('molde');
    status.textContent='PDF gerado. '+tip;
   }catch{
    if(currentSheet())status.textContent='Falha ao gerar o molde. Confira os dados e tente novamente.';
   }finally{
    working=false;test.removeAttribute('aria-busy');
    test.disabled=!proof;apply.disabled=!preview;
   }
  };
  apply.onclick=()=>{
   if(working)return;
   refresh();if(!preview)return;
   $('dialog').close();update(preview);
   notify('Rótulo ajustado. Use Desfazer para voltar.');
   globalThis.GeradorUso?.acao('rotulo');
  };
  refresh();
 }
 return {measure,plan,proofSheet,open};
})();
