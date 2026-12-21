'use strict';
const Extras=(()=>{
 function bleed(p,g){
  if(!p.bleed||g.error||p.arts.some(a=>a.sticker&&a.qty))return 0;
  return Math.max(0,Math.min(p.bleed,g.x,g.y,g.right,g.bottom,
   g.mixed||g.cols>1?p.gx/2:Infinity,g.mixed||g.rows>1?p.gy/2:Infinity));
 }
 // Marcas de guilhotina para as extremidades da grade. Devem ficar fora da sangria.
 function markStatus(p,g){
  if(p.mixed||p.shape!=='rect'||p.arts.some(a=>a.sticker&&a.qty))
   return 'As marcas para régua ou guilhotina exigem uma grade uniforme de etiquetas retangulares sem figurinha.';
  if(g.error)return 'Revise as medidas da folha para usar as marcas.';
  if(Math.min(g.x,g.y,g.right,g.bottom)<bleed(p,g)+2.5)
   return 'Reserve no mínimo 2,5 mm além da sangria nas quatro margens. Aumente as margens ou reduza a grade.';
  return '';
 }
 function cropLines(p,g,cells){
  if(!p.edgeMarks||markStatus(p,g))return [];
  const xs=new Set(),ys=new Set(),segments=[];
  for(const {x,y,w,h} of cells){
   xs.add(+x.toFixed(5));xs.add(+(x+w).toFixed(5));
   ys.add(+y.toFixed(5));ys.add(+(y+h).toFixed(5));
  }
  const inset=bleed(p,g)+.5;
  const l=g.x-inset,r=g.width-g.right+inset,t=g.y-inset,b=g.height-g.bottom+inset;
  const before=n=>Math.max(.5,n-3),after=(n,limit)=>Math.min(limit-.5,n+3);
  for(const x of xs)segments.push([x,before(t),x,t],[x,b,x,after(b,g.height)]);
  for(const y of ys)segments.push([before(l),y,l,y],[r,y,after(r,g.width),y]);
  return segments;
 }
 function markPreview(ctx,lines,q){
  if(!lines.length)return;
  ctx.save();ctx.beginPath();ctx.lineWidth=Math.max(.15,1/q);ctx.strokeStyle='#333';
  for(const [x1,y1,x2,y2] of lines){ctx.moveTo(x1,y1);ctx.lineTo(x2,y2)}
  ctx.stroke();ctx.restore();
 }
 function safe(c,g,inset){
  if(!inset)return;
  const b=Math.min(inset,Math.min(g.w,g.h)*.48);
  const ctx=c.getContext('2d');ctx.save();ctx.scale(c.width/g.w,c.height/g.h);
  outline(ctx,g,b);
  ctx.lineWidth=3*g.w/c.width;ctx.strokeStyle='#ffffffbc';ctx.stroke();
  ctx.setLineDash([1.2,.7]);ctx.lineWidth=1.7*g.w/c.width;ctx.strokeStyle='#016e84';ctx.stroke();
  ctx.restore();
 }
 function switchGrid(mixed){
  if(s.batch)return;
  if(mixed&&(s.skip||s.omit?.length||s.grid==='manual'||s.order==='repeat')){
   if(!confirm('A folha mista é para papel sem pré-corte. A grade manual, a repetição e a seleção de posições serão reiniciadas. Continuar?')){
    $('mixed').checked=false;return;
   }
  }
  const f=formatOf(s);
  if(!mixed&&!confirm('Usar as medidas e o fundo da arte selecionada em todas as etiquetas?')){$('mixed').checked=true;return}
  const arts=s.arts.map(a=>{const copy={...a};if(mixed)copy.format={...f};else delete copy.format;return copy});
  page=0;mode='sheet';zoom=1;offset={x:0,y:0};
  update({mixed,packing:'',flow:'',arts,...f,grid:'auto',order:s.order==='repeat'?'group':s.order,skip:0,omit:[],slotCols:0,slotRows:0});
 }
 const fmtCash=(value,digits=2)=>value.toLocaleString('pt-BR',{style:'currency',currency:'BRL',minimumFractionDigits:digits,maximumFractionDigits:digits});
 const validCost=(v,i)=>Number.isFinite(v)&&v>=0&&v<=1000000&&
  (![1,3,6].includes(i)||Number.isInteger(v)&&(i===3||v>=1));
 function estimate(values,pages,total){
  if(!Array.isArray(values)||values.length!==5||!Array.from(values).every(validCost)||
   !Number.isSafeInteger(pages)||pages<1||!Number.isSafeInteger(total)||total<1)throw Error('Informe o número de folhas por pacote e valores válidos, sem negativos.');
  const [,count,,loss]=values;
  // A entrada aceita até quatro casas. Divida o valor do pacote sem arredondar o preço da folha para centavos.
  const scale=10000,pack=Math.round(values[0]*scale),ink=Math.round(values[2]*scale),extra=Math.round(values[4]*scale);
  const used=pages+loss,packs=Math.ceil(used/count),left=packs*count-used;
  const paper=pack/count,paperUsed=pack*used/count,paperBuy=pack*packs,inkUsed=ink*used;
  const order=(paperUsed+inkUsed+extra)/scale,buy=(paperBuy+inkUsed+extra)/scale;
  return {paper:paper/scale,sheet:(paper+ink)/scale,order,unit:order/total,used,packs,left,
   paperUsed:paperUsed/scale,paperBuy:paperBuy/scale,inkUsed:inkUsed/scale,buy};
 }
 // Os cinco valores originais continuam na mesma ordem. Só o preço e a quantidade variam no pacote B.
 function costOptions(values,pages,total){
  if(!Array.isArray(values)||![5,7].includes(values.length))throw Error('Confira os dados dos pacotes.');
  const options=[estimate(values.slice(0,5),pages,total)];
  if(values.length===7)options.push(estimate([...values.slice(5),...values.slice(2,5)],pages,total));
  return options;
 }
 function costTable(options,proof){
  const a=options[0],row=(label,key,digits=2,emphasis=false)=>
   '<tr'+(emphasis?' class="costTotal"':'')+'><th scope="row">'+label+'</th>'+
   options.map(v=>'<td>'+(digits?fmtCash(v[key],digits):v[key].toLocaleString('pt-BR'))+'</td>').join('')+'</tr>';
  return '<table><caption>'+a.used+' folha'+(a.used===1?'':'s')+(proof?' incluindo testes':'')+' · '+fmtCash(a.inkUsed)+' de tinta</caption>'+
   '<thead><tr><th scope="col">Projeto</th><th scope="col">Pacote A</th>'+(options.length>1?'<th scope="col">Pacote B</th>':'')+'</tr></thead><tbody>'+
   row('Papel por folha','paper',4)+row('Folha com tinta','sheet',4)+row('Papel usado','paperUsed')+
   row('Total de uso','order',2,true)+row('Uso por etiqueta','unit',4)+
   '</tbody><tbody>'+row('Pacotes inteiros','packs',0)+row('Folhas que sobram','left',0)+row('Compra de papel','paperBuy')+
   row('Total com compra','buy',2,true)+'</tbody></table>';
 }
 function cost(){
  if(L.error)return notify(L.error);
  const field=(id,label,integer=false)=>'<label>'+label+'<input id="cost'+id+'" maxlength="12" inputmode="'+(integer?'numeric':'decimal')+'"></label>';
  const pack=suffix=>'<fieldset id="costPackage'+(suffix||'A')+'"'+(suffix?' hidden':'')+'><legend>Pacote '+(suffix||'A')+'</legend><div>'+
   field('Price'+suffix,'Preço (R$)')+field('Count'+suffix,'Folhas no pacote',true)+'</div></fieldset>';
  modal('Calculadora de custos','<div class="costBox"><p>'+L.total+' etiqueta'+(L.total===1?'':'s')+' em '+L.pages+' folha'+(L.pages===1?'':'s')+'. Estimativa para uso não comercial.</p>'+
   pack('')+'<label class="costToggle"><input type="checkbox" id="costCompare" aria-controls="costPackageB">Comparar outro pacote</label>'+pack('B')+
   '<div class="costShared">'+field('Ink','Tinta por folha (R$)')+field('Proof','Folhas extras para teste',true)+field('Extra','Outros gastos (R$)')+'</div>'+
   '<div role="status" id="costSummary"></div><p>O <strong>total de uso</strong> conta o papel consumido. O <strong>total com compra</strong> considera pacotes fechados, sem estoque inicial. Ambos incluem tinta e outros gastos.</p>'+
   '<button class="primary" id="rememberCost">Guardar valores neste aparelho</button></div>');
  const compare=$('costCompare'),inputs=['Price','Count','Ink','Proof','Extra','PriceB','CountB'].map(id=>$('cost'+id));
  let prev,counted=false;
  try{
   const saved=JSON.parse(localStorage.getItem('matriz.costs')||'null');
   costOptions(saved,L.pages,L.total);prev=saved;
  }catch{}
  compare.checked=prev?.length===7;
  const values=()=>{
   const data=inputs.slice(0,compare.checked?7:5).map(e=>/^\d+(?:[.,]\d{1,4})?$/.test(e.value.trim())?parse(e.value):NaN);
   const bad=data.findIndex((v,i)=>!validCost(v,i));
   inputs.forEach((el,i)=>el.setAttribute('aria-invalid',String(i===bad)));
   if(bad>=0){
    const name=['Preço do pacote A','Folhas no pacote A','Tinta por folha','Folhas de teste','Outros gastos','Preço do pacote B','Folhas no pacote B'][bad];
    const hint=[1,3,6].includes(bad)?'use um número inteiro de '+(bad===3?0:1)+' a 1.000.000.':'use de 0 a 1.000.000, com até quatro casas decimais.';
    throw Error(name+' — '+hint);
   }
   return data;
  };
  const refresh=(edited=false)=>{
   $('costPackageB').hidden=!compare.checked;
   try{
    const data=values();
    $('costSummary').innerHTML=costTable(costOptions(data,L.pages,L.total),data[3]);
    $('rememberCost').disabled=false;
    // Conte o primeiro cálculo válido, sem registrar valores ou cada tecla.
    if(!counted&&(edited||prev)){
     counted=true;
     globalThis.GeradorUso?.acao('custos');
    }
    return data;
   }catch(e){txt('costSummary',e.message);$('rememberCost').disabled=true}
  };
  inputs.forEach((el,i)=>{
   el.value=String(prev?.[i]??(i===1?100:i<5?0:'')).replace('.',',');
   el.oninput=()=>refresh(true);el.onfocus=()=>el.select();
  });
  compare.onchange=()=>{
   if(compare.checked&&!inputs[5].value&&!inputs[6].value){
    inputs[5].value=inputs[0].value;inputs[6].value=inputs[1].value;
   }
   refresh(true);
  };
  $('rememberCost').onclick=()=>{
   const data=refresh(true);if(!data)return;
   try{localStorage.setItem('matriz.costs',JSON.stringify(data));$('dialog').close();notify('Valores guardados neste navegador.')}
   catch{txt('costSummary','O navegador impediu o salvamento.')}
  };
  refresh();
 }
 function copy(){
  const art=selected();
  modal('Copiar ajustes','<div class="copyPanel"><p>Copie tamanho, posição, rotação, remoção pelos cantos e efeitos. Cada arte mantém seu arquivo, camadas, formato e quantidade.</p><div id="targets"></div><button class="primary" id="applyCopy">Aplicar ajustes</button></div>');
  const targets=[];
  for(const [i,a] of s.arts.entries()){
   if(i===s.active)continue;
   const row=document.createElement('label'),check=document.createElement('input');
   check.type='checkbox';check.checked=true;
   row.append(check,document.createTextNode(artName(a)));
   $('targets').append(row);targets.push([i,check]);
  }
  $('applyCopy').onclick=()=>{
   const ids=new Set(targets.filter(([,el])=>el.checked).map(([i])=>i));
   if(!ids.size)return notify('Marque pelo menos uma arte.');
   const keys=['scale','angle','dx','dy','fit','remove','tolerance','fx',...frameFlags];
   const settings=Object.fromEntries(keys.map(k=>[k,art[k]]));
   $('dialog').close();update({arts:s.arts.map((a,i)=>ids.has(i)?{...a,...settings}:a)});notify('Ajustes copiados. Use Desfazer para voltar.');
  };
 }
 async function economic(){
  if(L.error||!ready()||busy||importing)return;
  const cells=L.cells(page),contours=new Map(),grid=L,project=s,index=page,ticket=LastExport.session(),baseName=fileName();
  busy=true;$('economy').disabled=true;
  try{
   await fontsLoaded;
   for(const cell of cells){
    const a=project.arts[project.batch?0:cell.id];
    if(!a.sticker||contours.has(cell.id))continue;
    const g=tileGrid(project,grid,cell.id),q=600/Math.max(g.w,g.h);
    const tile=surface(g.w*q,g.h*q);
    paintLabel(tile,g,{...project,...Batch.forRow(a,project.batch,cell.id,g),guide:false},getArt(a));
    contours.set(cell.id,tile.cutPaths);tile.width=1;
   }
   const blob=await makePDF({width:grid.width,height:grid.height,pages:[cells],shape:grid.shape,radius:grid.radius,line:.1,color:'#777777',mirror:project.mirror,contours,outlinesOnly:true,marks:[cropLines(project,grid,cells)]});
   if(download(blob,baseName+'-contornos-'+(index+1)+'.pdf',ticket))notify('Contornos gerados. Imprima a 100%.',true);
   globalThis.GeradorUso?.acao('prova');
  }catch(e){notify(e.message||'Falha ao gerar os contornos.')}
  finally{busy=false;sync()}
 }
 function theme(dark){
  document.documentElement.classList.toggle('dark',dark);
  $('themeMenu').querySelector('span').textContent=dark?'Modo claro':'Modo escuro';
 }
 function pagesFor(input,total){
  const pages=new Set();
  for(const part of input.split(',')){
   const m=/^\s*(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?\s*$/.exec(part);
   if(!m)throw Error('Separe páginas com vírgula e intervalos com hífen.');
   const first=+m[1],last=+(m[2]||m[1]);
   if(!first||first>last||last>total)throw Error('Escolha páginas de 1 a '+total+' em intervalos crescentes.');
   for(let i=first;i<=last;i++)pages.add(i-1);
  }
  return [...pages].sort((a,b)=>a-b);
 }
 function pickPages(exportPDF){
  modal('Escolher páginas do PDF','<form id="rangeForm"><p>O projeto tem '+L.pages+' folhas. Use vírgulas e intervalos, como <b>1, 3-5</b>. A numeração e os espaços da folha serão mantidos.</p>'+
   '<div class="toolsRow"><button class="outline" type="button" id="rangeAll">Todas</button><button class="outline" type="button" id="rangeCurrent">Folha atual ('+(page+1)+')</button></div>'+
   '<label class="input"><input aria-label="Páginas do PDF" maxlength="1000" autocomplete="off" id="rangePages" required></label>'+
   '<p id="rangeSummary" role="status"></p><button id="rangeSubmit" class="primary">Baixar páginas escolhidas</button></form>');
  const field=$('rangePages'),submit=$('rangeSubmit');
  function check(){
   try{
    const indices=pagesFor(field.value,L.pages);
    const n=indices.reduce((sum,i)=>sum+L.cells(i).length,0);
    txt('rangeSummary',indices.length+' de '+L.pages+' folhas · '+n+' etiqueta'+(n===1?'':'s')+'.'+
     (s.flow==='stack'&&indices.length<L.pages?' Para manter a sequência ao empilhar, reúna estas folhas com as demais na ordem original.':''));
    submit.disabled=false;
    return indices;
   }catch(e){txt('rangeSummary',e.message);submit.disabled=true}
  }
  field.oninput=check;
  $('rangeAll').onclick=()=>{field.value='1-'+L.pages;check()};
  $('rangeCurrent').onclick=()=>{field.value=String(page+1);check()};
  $('rangeCurrent').click();
  $('rangeForm').onsubmit=e=>{
   e.preventDefault();
   const indices=check();
   if(indices){$('dialog').close();exportPDF(indices)}
  };
 }
 function init(){
  $('themeMenu').onclick=()=>{
   const dark=!document.documentElement.classList.contains('dark');
   theme(dark);try{localStorage.setItem('matriz.theme',dark?'dark':'light')}catch{}
  };
  try{theme(localStorage.getItem('matriz.theme')==='dark')}catch{}
  $('quickPhoto').onclick=()=>$('startHere').hidden?choose(!!s.batch):Welcome.open(true);
  $('party').onclick=$('partyMenu').onclick=()=>Templates.party();
  $('framesOpen').onclick=()=>Frames.open();
  $('costOpen').onclick=$('costMenu').onclick=cost;
  $('previewOpen').onclick=$('previewMenu').onclick=()=>Mockups.open();
  $('svgMenu').onclick=$('svgOpen').onclick=()=>Vector.open();
  $('copyStyle').onclick=copy;
  $('economy').onclick=economic;
  $('mixed').onchange=e=>switchGrid(e.target.checked);
  $('mixedFormat').onclick=()=>changeTab('shape');
  $('formatPick').onchange=e=>{s.active=+e.target.value;changeMode('one')};
  $('mirror').onchange=e=>{update({mirror:e.target.checked});changeMode('sheet')};
  $('edgeMarks').onchange=e=>{
   const edgeMarks=e.target.checked;
   update(edgeMarks?{edgeMarks,guide:false}:{edgeMarks});changeMode('sheet');
   if(edgeMarks)notify('Marcas ativadas. Para incluir também o contorno, ative Linha de corte.');
  };
  $('stickerToggle').onclick=()=>{
   update({sticker:selected().sticker?0:1.5});
   if(selected().sticker)globalThis.GeradorUso?.acao('figurinha');
  };
  for(const key of ['safe','bleed']){
   for(const b of all('[data-range='+key+'],[data-number='+key+']'))b.addEventListener('input',()=>{
    const to=key==='safe'?'one':'sheet';if(mode!==to)changeMode(to);
   });
  }
 }
 function syncUI(){
  const mixed=!!s.mixed;
  $('mixed').disabled=!!s.batch;$('mixed').checked=mixed;
  $('packOpen').hidden=!mixed;
  txt('mixedHint',s.batch?'Uma lista usa a mesma medida para todos os registros.':mixed?
   (s.packing==='auto'?'Encaixe automático. A distribuição se adapta à orientação do papel sem girar as peças.':s.packing?'Encaixe por '+(s.packing==='rows'?'altura':'largura')+'. A ordem muda para aproveitar as sobras.':'Cada arte tem seu formato. A folha é preenchida em linhas, na ordem das imagens.'):
   'Combine tamanhos e formatos no mesmo papel sem pré-corte.');
  for(const id of ['presets','positionGroup','compare','optimize','gridHint','repeatGroup','divide']){
   if(id==='repeatGroup'){if(mixed)$(id).hidden=true;continue}
   $(id).hidden=mixed;
  }
  $('mixedFormat').hidden=!mixed;
  document.querySelector('[data-val="repeat"]').hidden=mixed;
  document.querySelector('[data-options="grid"]').hidden=mixed;
  document.querySelector('[data-num="cols"]').parentElement.hidden=mixed;
  if(mixed)txt('sum',L.total+' etiqueta'+(L.total===1?'':'s')+' em '+L.pages+' folha'+(L.pages===1?'':'s'));
  const choice=$('formatPick');choice.hidden=!mixed;
  if(mixed){
   const names=s.arts.map((a,i)=>(i+1)+' · '+artName(a));
   if(choice.length!==names.length||names.some((v,i)=>choice.options[i].text!==v)){
    choice.replaceChildren(...names.map((v,i)=>new Option(v,String(i))));
   }
   choice.value=s.active;
  }
  $('mirror').checked=!!s.mirror;
  const unavailable=markStatus(s,L);
  $('edgeMarks').checked=!!s.edgeMarks;
  $('edgeMarks').disabled=!!unavailable&&!s.edgeMarks;
  txt('edgeInfo',unavailable?(s.edgeMarks?'Marcas suspensas. ':'')+unavailable:
   'Para cortar com régua ou guilhotina. Ativar desliga o contorno de cada etiqueta. Faça uma prova para conferir as margens da impressora.');
  $('copyStyle').disabled=s.arts.length<2;
  $('economy').disabled=!!L.error||!ready()||busy||importing;
  $('costOpen').disabled=!!L.error;
  const pad=bleed(s,L),stick=selected().sticker;
  $('bleedInfo').hidden=!s.bleed;
  txt('bleedInfo','Sangria aplicada de '+fmt(pad)+' mm por lado.'+(pad+1e-6<s.bleed?' Limitada pelas margens, espaços ou pelo recorte de figurinha.':' Use Preencher para cobrir a borda.'));
  txt('stickerToggle',stick?'Desativar':'Ativar');
  $('stickerInfo').hidden=!stick;
  if(stick)txt('stickerInfo','Borda de '+fmt(Math.min(stick,.3*Math.min(L.w,L.h)))+' mm. A figurinha usa o contorno da arte no lugar do fundo e da sangria.');
  document.querySelector('[data-slider="sticker"]').hidden=!stick;
  $('preview').classList.toggle('checker',!!stick&&mode==='one');
 }
 return {bleed,estimate,costOptions,safe,init,sync:syncUI,pagesFor,pickPages,cropLines,markPreview,markStatus};
})();
