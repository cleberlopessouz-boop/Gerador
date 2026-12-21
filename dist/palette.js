'use strict';
const Palette=(()=>{
 const key='matriz.cores.v1',limit=12;
 function parseHex(input){
  if(typeof input!=='string')return null;
  const hex=input.trim().replace(/^#/,'').toLowerCase();
  if(!/^(?:[a-f0-9]{3}|[a-f0-9]{6})$/.test(hex))return null;
  return '#'+(hex.length===3?hex.replace(/./g,'$&$&'):hex);
 }
 const hexOf=(r,g,b)=>'#'+((r<<16)|(g<<8)|b).toString(16).padStart(6,'0');
 // Agrupe tons próximos por frequência, usando uma cor real de cada grupo.
 function extract(pixels){
  const bins=new Map();
  for(let i=0;i+3<pixels.length;i+=4){
   const alpha=pixels[i+3];
   if(alpha<32)continue;
   const r=pixels[i],g=pixels[i+1],b=pixels[i+2];
   const bin=(r>>4)*256+(g>>4)*16+(b>>4);
   if(!bins.has(bin))bins.set(bin,{r,g,b,count:0});
   bins.get(bin).count+=alpha;
  }
  const result=[];
  for(const c of [...bins.values()].sort((a,b)=>b.count-a.count)){
   if(result.some(p=>(p.r-c.r)**2+(p.g-c.g)**2+(p.b-c.b)**2<42**2))continue;
   result.push(c);
   if(result.length===6)break;
  }
  return result.map(c=>hexOf(c.r,c.g,c.b));
 }
 function colorsOf(source){
  const scale=Math.min(1,112/Math.max(source.width,source.height));
  const c=surface(source.width*scale,source.height*scale);
  const ctx=c.getContext('2d',{willReadFrequently:true});
  ctx.imageSmoothingEnabled=false;
  ctx.drawImage(source,0,0,c.width,c.height);
  return extract(ctx.getImageData(0,0,c.width,c.height).data);
 }
 // Um único pixel da origem, mesmo quando a miniatura é reduzida no celular.
 function sample(ctx,source,u,v){
  const ix=(ratio,n)=>Math.min(n-1,Math.max(0,Math.floor(ratio*n)));
  ctx.clearRect(0,0,1,1);
  ctx.imageSmoothingEnabled=false;
  ctx.drawImage(source,ix(u,source.width),ix(v,source.height),1,1,0,0,1,1);
  const [r,g,b,a]=ctx.getImageData(0,0,1,1).data;
  return a?hexOf(r,g,b):null;
 }
 function favorites(){
  const raw=JSON.parse(localStorage.getItem(key)||'[]');
  if(!Array.isArray(raw))throw Error();
  return [...new Set(raw.map(parseHex).filter(Boolean))].slice(0,limit);
 }
 function toggle(color){
  const list=favorites();
  if(list.includes(color))list.splice(list.indexOf(color),1);
  else{
   if(list.length===limit)return null;
   list.unshift(color);
  }
  localStorage.setItem(key,JSON.stringify(list));
  return list;
 }
 function init(){$('paletteOpen').onclick=open}
 function open(){
  const art=selected(),project=s,grid=L;
  modal('Cor de fundo',
   '<form id="paletteForm">'+
    '<div id="paletteBoard" hidden><canvas id="paletteSource" role="button" tabindex="0" aria-label="Conta-gotas" aria-describedby="paletteHelp"></canvas><span id="palettePoint" hidden></span></div>'+
    '<p id="paletteHelp"></p><div class="paletteRow" id="paletteColors"></div>'+
    '<div class="paletteChoice"><div id="paletteChip"><canvas id="palettePreview" width="1" height="1" aria-label="Prévia do fundo" hidden></canvas></div>'+
    '<label>Hexadecimal<input id="paletteHex" type="text" autocomplete="off" spellcheck="false" maxlength="12" aria-describedby="paletteStatus"></label>'+
    '<button class="outline" id="paletteStar" type="button"></button></div>'+
    '<div class="paletteLabel">Favoritas neste navegador</div><div id="paletteSaved" class="paletteRow"></div>'+
    '<p id="paletteHint">Toque em Favoritar para guardar uma cor.</p>'+
    '<p role="status" id="paletteStatus"></p>'+
    '<button class="primary" id="paletteApply"></button></form>');
  const field=$('paletteHex'),apply=$('paletteApply'),star=$('paletteStar'),status=$('paletteStatus');
  const preview=$('palettePreview'),chip=$('paletteChip'),canvas=$('paletteSource'),point=$('palettePoint');
  const board=$('paletteBoard'),help=$('paletteHelp'),dialog=$('dialog'),form=$('paletteForm');
  apply.textContent=s.mixed?'Aplicar nesta arte':s.arts.length>1?'Aplicar em todas as artes':'Aplicar no fundo';
  let list=[];
  const unavailable='Não foi possível acessar as cores favoritas neste navegador.';
  function refresh(){
   const color=parseHex(field.value);
   const saved=list.includes(color);
   field.setAttribute('aria-invalid',String(!color));
   star.setAttribute('aria-pressed',String(saved));
   star.textContent=saved?'Remover':'Favoritar';
   star.title=saved?'Remover das favoritas':'Adicionar às favoritas';
   star.disabled=apply.disabled=!color;
   if(color)chip.style.backgroundColor=color;
   for(const b of form.querySelectorAll('.paletteRow button'))b.setAttribute('aria-pressed',String(color===b.dataset.hex));
   status.textContent=color?'':'Use 3 ou 6 dígitos hexadecimais, como #6743ED.';
  }
  function choose(color){
   field.value=color.toUpperCase();
   point.hidden=true;
   refresh();
  }
  function swatches(id,colors){
   const row=$(id);
   row.replaceChildren();
   for(const color of colors){
    const button=document.createElement('button'),dot=document.createElement('span');
    button.type='button';button.dataset.hex=color;button.title=color.toUpperCase();
    button.setAttribute('aria-label',(id==='paletteSaved'?'Favorita ':'Amostra ')+button.title);
    dot.style.backgroundColor=color;
    button.append(dot);button.onclick=()=>choose(color);row.append(button);
   }
   if(id==='paletteSaved')$('paletteHint').hidden=!!colors.length;
  }
  function picker(source,original){
   const colors=colorsOf(source);
   if(!colors.length&&source.width===1&&source.height===1)return;
   const scale=512/Math.max(source.width,source.height);
   canvas.width=Math.max(1,Math.round(source.width*scale));
   canvas.height=Math.max(1,Math.round(source.height*scale));
   const ctx=canvas.getContext('2d');
   ctx.imageSmoothingEnabled=scale<1;
   ctx.drawImage(source,0,0,canvas.width,canvas.height);
   const pixel=surface(1,1).getContext('2d',{willReadFrequently:true});
   let x=.5,y=.5;
   function pick(u,v){
    const box=canvas.getBoundingClientRect(),frame=board.getBoundingClientRect();
    x=Math.max(0,Math.min(1,u));y=Math.max(0,Math.min(1,v));
    let color;
    try{color=sample(pixel,source,x,y)}
    catch{status.textContent='Não foi possível ler a cor. Escolha uma amostra ou digite o código.';return}
    if(color)choose(color);
    status.textContent=color?'Cor capturada · '+color.toUpperCase():'Área transparente. Toque em um ponto colorido.';
    point.style.left=(box.left-frame.left+box.width*x)+'px';
    point.style.top=(box.top-frame.top+box.height*y)+'px';
    point.hidden=false;
   }
   canvas.onclick=e=>{
    const r=canvas.getBoundingClientRect();
    if(!r.width||!r.height)return;
    pick((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height);
   };
   canvas.onkeydown=e=>{
    if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' ','Enter'].includes(e.key))return;
    e.preventDefault();
    const step=e.shiftKey?10:1;
    pick(x+(Number(e.key==='ArrowRight')-Number(e.key==='ArrowLeft'))*step/source.width,
     y+(Number(e.key==='ArrowDown')-Number(e.key==='ArrowUp'))*step/source.height);
   };
   swatches('paletteColors',colors);
   help.textContent='Toque '+(original?'na imagem':'na arte')+' para capturar uma cor ou use as setas do teclado.';
   board.hidden=false;
  }
  help.textContent='Escolha uma cor pelo código ou use uma favorita.';
  if(ready()){
   try{
    const im=getArt(art),usesBase=art.src!==blankImage&&Layers.baseVisible(art.layers);
    const scale=512/Math.max(grid.w,grid.h);
    const source=surface(grid.w*scale,grid.h*scale);
    const settings={...s,...formatOf(s),...Batch.forRow(art,s.batch,Batch.index,grid),bg:'transparent',guide:false,sticker:0};
    paintLabel(source,grid,settings,im);
    const ratio=64/Math.max(source.width,source.height);
    preview.width=Math.max(1,Math.round(source.width*ratio));
    preview.height=Math.max(1,Math.round(source.height*ratio));
    preview.getContext('2d').drawImage(source,0,0,preview.width,preview.height);
    preview.hidden=false;
    if(usesBase)picker(im,true);
    else if(art.layers.some(l=>!l.hidden))picker(source,false);
   }catch{help.textContent='A imagem está indisponível. Digite a cor ou use uma favorita.'}
  }
  if(art.sticker)help.textContent+=' O fundo só aparece ao desativar Figurinha.';
  field.oninput=()=>{point.hidden=true;refresh()};
  star.onclick=()=>{
   const color=parseHex(field.value);
   if(!color)return;
   try{
    const next=toggle(color);
    if(!next){status.textContent='Você já tem 12 favoritas. Selecione uma cor e toque em Remover para liberar espaço.';return}
    list=next;swatches('paletteSaved',list);refresh();
    status.textContent=list.includes(color)?'Cor adicionada às favoritas.':'Cor removida das favoritas.';
   }catch{status.textContent=unavailable}
  };
  form.onsubmit=e=>{
   e.preventDefault();
   const color=parseHex(field.value);
   if(!color){refresh();return}
   if(s!==project||selected()!==art||busy||importing){
    status.textContent='Aguarde o carregamento e abra a ferramenta novamente.';return;
   }
   dialog.close();
   update({bg:color});
  };
  try{list=favorites()}catch{$('paletteHint').textContent=unavailable}
  swatches('paletteSaved',list);choose(setting('bg'));
  dialog.addEventListener('close',()=>{form.remove()},{once:true});
 }
 return {init,parseHex,extract,sample,favorites,toggle};
})();
