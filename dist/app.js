'use strict';
const $=id=>document.getElementById(id), all=q=>[...document.querySelectorAll(q)],txt=(id,t)=>$(id).textContent=t;
const icons={
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0M15 15l6 6',
 table:'M3 4h18v16H3zM3 9h18M3 14h18M10 9v11',
 numbers:'M10 3L6 21M18 3l-4 18M4 8h17M3 16h17',
 layers:'M12 3 2 8l10 5 10-5-10-5M2 12l10 5 10-5M2 16l10 5 10-5',
 collection:'M3 4h7v7H3zM14 4h7v7h-7zM3 15h7v6H3zM14 15h7v6h-7z',
 first:'M4 4h16M6 13l6-6 6 6M12 7v14',
 bin:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
 down:'M6 9l6 6 6-6',next:'M9 6l6 6-6 6',prev:'M15 6l-6 6 6 6',
 pen:'m4 16 13-13q1-1 2 0l2 2q1 1 0 2L8 20l-5 1zM15 5l4 4',
 folder:'M3 18V5q0-1 1-1h5l3 3h8q1 0 1 1v2M2 20l2-9h18l-2 9z',
 save:'M5 3h11l5 5v11q0 2-2 2H5q-2 0-2-2V5q0-2 2-2zM7 3v6h9V3M7 21v-7h10v7',
 refresh:'M3 10a9 9 0 1 1 2 8M3 4v6h6',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 4 3q-1 .4-1 2M12 17h.01',
 undo:'M8 4 3 9l5 5M3 9h11a6 6 0 0 1 0 12h-1',redo:'M16 4l5 5-5 5m5-5H10a6 6 0 0 0 0 12h1',
 download:'M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
 upload:'M12 15V3M7 8l5-5 5 5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
 image:'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2M3 17l4-4 3 3 6-6 5 5M10 8a1.6 1.6 0 1 1-3.2 0A1.6 1.6 0 1 1 10 8',
 shape:'M12 3H5q-2 0-2 2v8q0 2 2 2h4M15 9V6M21.5 15a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0',
 paper:'M6 2h9l5 5v13q0 2-2 2H6q-2 0-2-2V4q0-2 2-2M14 2v6h6M8 12h8m-8 4h6',
 cut:'M9 6a3 3 0 1 1-6 0 3 3 0 1 1 6 0M9 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0M8 8l12 12M8 16 20 4',
 swap:'M3 7h17l-4-4M21 17H4l4 4',fit:'M9 4H5q-1 0-1 1v4m11-5h4q1 0 1 1v4M4 15v4q0 1 1 1h4m11-5v4q0 1-1 1h-4M9 9h6v6H9z',
 expand:'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5M4 4l6 6m4 4 6 6M4 20l6-6m4-4 6-6',
 center:'M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0M12 1v6m0 10v6M1 12h6m10 0h6M12 12h.1',
 magic:'M11 4q0 10 9 10-9 0-9 9 0-9-9-9 9 0 9-10M19 1v7m-3.5-3.5h7M4 2v4M2 4h4',
 round:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',rect:'M2 5h20v14H2z',oval:'M23 12a11 7 0 1 1-22 0 11 7 0 0 1 22 0',
 land:'M2 5h20v14H2zM6 10h12M6 14h7',solid:'M1 12h22',dash:'M1 12h4m5 0h4m5 0h4',
 tag:'M3 4q0-1 1-1h8l9 9q1 1 0 2l-7 7q-1 1-2 0l-9-9zM9 8a1 1 0 1 0-2 0 1 1 0 1 0 2 0',
 grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 move:'M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3',
 minus:'M5 12h14',plus:'M5 12h14M12 5v14',close:'M5 5l14 14M19 5 5 19'
};
all('[data-i]').forEach(el=>el.outerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[el.dataset.i]+'"/></svg>');
const fmt=n=>(+n.toFixed(2)).toLocaleString('pt-BR',{maximumFractionDigits:2,useGrouping:false});
const parse=n=>Number(n.trim().replace(',','.'));
const field=(k,label,unit,axis=false)=>'<label class="input">'+(axis?label:'')+'<input type="text" inputmode="'+(['dx','dy','angle'].includes(k)?'text':'decimal')+'" aria-label="'+label+'" data-number="'+k+'" autocomplete="off" maxlength="10">'+unit+'</label>';
for(const el of all('[data-slider]')){
 const {slider:k,label,unit}=el.dataset,[lo,hi,step]=limits[k];
 el.innerHTML='<div class="slider"><label for="r-'+k+'">'+label+'</label><input type="range" id="r-'+k+'" data-range="'+k+'" min="'+lo+'" max="'+hi+'" step="'+step+'">'+field(k,label,unit)+'</div>';
}
for(const el of all('[data-num]')){
 const {num:k,label}=el.dataset,axis=k==='dx'||k==='dy';
 el.innerHTML=(axis?'':'<span class="numberLabel">'+label+'</span>')+field(k,label,['cols','rows','total'].includes(k)?'':'mm',axis);
 if(k==='cols'||k==='rows'){
  const box=document.createElement('div');
  box.className='gridCount';
  const step=delta=>{
   const b=document.createElement('button');
   b.type='button';b.textContent=delta<0?'−':'+';
   b.setAttribute('aria-label',(delta<0?'Diminuir ':'Aumentar ')+label.toLowerCase());
   b.onclick=()=>update({[k]:bounded(k,setting(k)+delta)});
   return b;
  };
  box.append(step(-1),el.querySelector('.input'),step(1));el.append(box);
 }
}
for(const el of all('[data-swatch]')){
 const k=el.dataset.swatch;
 el.className='swatches';
 for(const c of ['#ffffff','#18181b','#623a30','#e35b42','#f8db9e','#74b6a5','#6743ed']){
  const b=document.createElement('button');b.style.background=c;b.title=c;b.dataset.color=c;el.append(b);
 }
 el.insertAdjacentHTML('beforeend','<input type="color" aria-label="Cor personalizada">');
}
const viewLayout=editorLayout();
let s=example(), L=viewLayout(s), tab='image',mode='sheet',zoom=1,page=0,offset={x:0,y:0};
let frame=0,msgTimer,historyKey='',lastChange=0,busy=false,importing=false;
const selected=()=>s.arts[s.active];
const setting=k=>s.mixed&&formatKeys.includes(k)?formatOf(s)[k]:k==='sticker'?selected().sticker||0:
 artKeys.includes(k)||k==='fx'?selected()[k]:['safe','bleed'].includes(k)?s[k]||0:s[k];
const images=new Map(),masks=new Map(),loading=new Set(),failed=new Set();
const resolveImage=src=>globalThis.matrizAssets?.[src]||src;
const ready=()=>s.arts.every(a=>sourcesOf(a).every(src=>images.has(src)));
const artName=a=>a.label||a.file.replace(/\.[^.]+$/,'')||'Imagem';
function applyPatch(patch){
 let piece=null;
 if(patch.angle!==undefined&&patch.fitRotated===undefined)patch={...patch,fitRotated:true};
 for(const [k,v] of Object.entries(patch)){
  if(s.mixed&&patch.mixed===undefined&&formatKeys.includes(k)){
   if(!piece)piece={...selected()};
   piece.format={...piece.format,[k]:v};
  }else if(artKeys.includes(k)||k==='sticker'||k==='fx'){if(!piece)piece={...selected()};piece[k]=v}
  else s[k]=v;
 }
 if(piece)s.arts=s.arts.map((o,i)=>i===s.active?piece:o);
}
function setCount(i,n,key=''){
 if(!s.arts[i]||s.arts[i].qty===n)return;
 if(mode!=='sheet'){zoom=1;offset={x:0,y:0};mode='sheet'}
 update({arts:s.arts.map((a,j)=>j===i?{...a,qty:n}:a)},key);
}
function makeRow(i){
 const row=document.createElement('div');row.className='piece';
 row.innerHTML='<button class="choose"><canvas class="artThumb" width="1" height="1" aria-hidden="true"></canvas><span><strong></strong><small></small></span></button><div class="stepper"><button class="dec"><svg viewBox="0 0 24 24"><path d="'+icons.minus+'"/></svg></button><input inputmode="numeric" type="text" maxlength="5" autocomplete="off"><button class="inc"><svg viewBox="0 0 24 24"><path d="'+icons.plus+'"/></svg></button></div>';
 row.querySelector('.choose').onclick=()=>{s.active=i;historyKey='';changeMode('one')};
 row.querySelector('.dec').onclick=()=>setCount(i,Math.max(0,s.arts[i].qty-1));
 row.querySelector('.inc').onclick=()=>setCount(i,Math.min(10000,s.arts[i].qty+1));
 const input=row.querySelector('input');
 input.onfocus=()=>input.select();
 input.oninput=()=>{
  input.value=input.value.replace(/[^0-9]/g,'');
  if(input.value!=='')setCount(i,Math.min(10000,+input.value),'qty'+i);
 };
 input.onblur=()=>{
  if(!s.arts[i])return;
  if(+input.value>10000)notify('Limite de 10.000 por imagem.');
  input.value=s.arts[i].qty;
 };
 input.onkeydown=e=>{if(e.key==='Enter')input.blur()};
 return row;
}
function listPieces(){
 const list=$('items');
 while(list.childElementCount>s.arts.length)list.lastChild.remove();
 while(list.childElementCount<s.arts.length)list.append(makeRow(list.childElementCount));
 const meter=$('meter');meter.replaceChildren();
 s.arts.forEach((a,i)=>{
  const row=list.children[i],name=artName(a),b=row.querySelector('.choose');
  const on=i===s.active;
  row.classList.toggle('selected',on);
  b.setAttribute('aria-pressed',on);b.setAttribute('aria-label','Editar '+name);b.title=name;
  row.querySelector('strong').textContent=name;
  row.querySelector('small').textContent=on?'Selecionada':'Editar imagem';
  const input=row.querySelector('input');
  input.setAttribute('aria-label','Quantidade de '+name);
  if(document.activeElement!==input)input.value=a.qty;
  const dec=row.querySelector('.dec'),inc=row.querySelector('.inc');
  dec.disabled=!a.qty;inc.disabled=a.qty>=10000;
  dec.setAttribute('aria-label','Diminuir '+name);inc.setAttribute('aria-label','Aumentar '+name);
  const bar=document.createElement('span');meter.append(bar);
  bar.hidden=!a.qty;bar.style.width=(100*a.qty/Math.max(1,L.total,L.per))+'%';
 });
 ArtThumbs.sync(list,tab==='image'&&!s.batch?s:null,L,fontsLoaded);
 const im=images.get(selected().src);
 txt('editing','Ajustar · '+artName(selected()));
 txt('pixels',im?im.width+' × '+im.height+' px':failed.has(selected().src)?'Erro ao abrir a imagem':'Carregando…');
 $('add').disabled=importing||s.arts.length>=12;
 $('cloneArt').disabled=busy||importing||s.arts.length>=12;
 $('nameArt').disabled=busy||importing;
 $('swap').disabled=importing;
 $('remove').disabled=s.arts.length===1;$('moveUp').disabled=!s.active;
 $('divide').disabled=L.staleSlots||L.per<=L.skip||L.cols>L.maxC||L.rows>L.maxR;
 txt('divide',s.arts.length===1?'Preencher folha':'Dividir igualmente');
 txt('sum',L.pages>1?L.total+' em '+L.pages+' folhas':L.total+' de '+Math.max(0,L.per-L.skip)+' lugares');
}
$('divide').onclick=()=>{
 page=0;mode='sheet';zoom=1;
 const available=L.per-L.skip;
 const arts=s.arts.map((a,i)=>({...a,qty:portion(available,s.arts.length,i)}));
 update({arts});notify('Uma folha com '+available+' etiquetas.');
};
$('remove').onclick=()=>{
 if(s.arts.length<=1)return;
 const i=s.active;page=0;
 update({arts:s.arts.filter((_,j)=>i!==j),active:Math.min(i,s.arts.length-2)});
 changeMode('sheet');notify('Imagem removida. Use Desfazer para recuperar.');
};
$('moveUp').onclick=()=>{
 const arts=s.arts.slice();arts.unshift(arts.splice(s.active,1)[0]);page=0;
 update({arts,active:0});changeMode('sheet');
};
$('counts').onclick=()=>s.batch?Batch.open(true):changeTab('image');
const back=[],forward=[];
const active=(b,v)=>{b.classList.toggle('active',v);b.setAttribute('aria-pressed',v)};
function notify(msg,showFile=false){
 const toast=$('toast');
 clearTimeout(msgTimer);toast.textContent=msg;toast.hidden=false;
 if(showFile){
  const action=document.createElement('button');
  action.type='button';action.textContent='Ver arquivo';
  action.setAttribute('aria-haspopup','dialog');
  action.onclick=()=>{
   toast.hidden=true;
   $('menu').focus({preventScroll:true});LastExport.open();
  };
  toast.append(action);
 }
 const dismiss=()=>{
  if(showFile&&toast.contains(document.activeElement)){
   msgTimer=setTimeout(dismiss,1200);return;
  }
  toast.hidden=true;
 };
 msgTimer=setTimeout(dismiss,showFile?7500:3600);
}
let sliderGesture=null;
document.addEventListener('pointerdown',e=>{
 if(e.target.matches('input[type="range"]'))sliderGesture={id:e.pointerId,control:e.target};
},true);
for(const event of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(event,e=>{
 if(e.pointerId===sliderGesture?.id)sliderGesture=null;
},true);
window.addEventListener('blur',()=>{sliderGesture=null});
function record(key=''){
 const time=Date.now();
 // Um gesto dura até soltar o mouse ou o dedo, mesmo quando há uma pausa.
 if(!key||key!==historyKey||(typeof key==='string'&&time-lastChange>650)){
  back.push({...s});
  if(back.length>45)back.shift();
  const sources=new Set();let cost=0;
  for(let i=back.length-1;i>=0;i--){
   for(const a of back[i].arts)for(const src of sourcesOf(a))if(!sources.has(src)){cost+=src.length;sources.add(src)}
   if(cost>80000000){back.splice(0,i+1);break}
  }
 }
 historyKey=key;lastChange=time;forward.length=0;
}
function update(patch,key=''){
 if(!Object.keys(patch).some(k=>setting(k)!==patch[k]))return;
 const movingLayer=gesture?.layer&&tab==='layers'&&patch.layers;
 record(movingLayer?gesture:sliderGesture&&key&&sliderGesture.control.isConnected?sliderGesture:key);
 applyPatch(patch);
 Library.mark();
 sync();
}
function travel(from,to){
 if(!from.length)return;
 historyKey='';to.push({...s});s=from.pop();Library.mark();sync();
}
$('undo').onclick=()=>travel(back,forward);
$('redo').onclick=()=>travel(forward,back);
function sync(){
 L=viewLayout(s);page=clamp(page,0,Math.max(0,L.pages-1));
 const sheet=mode==='sheet';
 txt('name',s.name);listPieces();
 Layers.sync();Printer.sync();Studio.sync();Batch.sync();Presets.sync();Extras.sync();
 $('undo').disabled=!back.length;$('redo').disabled=!forward.length;
 for(const b of all('[data-val]'))active(b,setting(b.parentElement.dataset.options)===b.dataset.val);
 for(const b of all('[data-mode]'))active(b,b.dataset.mode===mode);
 for(const b of all('[data-key]'))b.checked=setting(b.dataset.key);
 $('photoTurns').hidden=selected().src===blankImage||!Layers.baseVisible(selected().layers);
 for(const b of all('[data-flip]'))active(b,!!setting(b.dataset.flip));
 for(const b of all('[data-range]')){
  const k=b.dataset.range;
  if(k==='radius')b.max=Math.min(100,L.w/2,L.h/2);
  b.value=k==='radius'?L.radius:setting(k);b.style.setProperty('--p',100*(b.value-b.min)/(b.max-b.min)+'%');
 }
 for(const b of all('[data-number]')){
  const k=b.dataset.number,auto=(k==='cols'||k==='rows')&&s.grid==='auto';
  b.disabled=auto;
  if(document.activeElement!==b)b.value=fmt(auto?L[k]:k==='radius'?L.radius:setting(k));
  if(k==='cols'||k==='rows'){
   const box=b.closest('.gridCount');
   box.firstChild.disabled=auto||s[k]<=1;
   box.lastChild.disabled=auto||s[k]>=Math.min(limits[k][1],k==='cols'?L.maxC:L.maxR);
  }
 }
 for(const x of all('[data-swatch]')){
  const k=x.dataset.swatch;
  x.querySelector('input').value=setting(k);
  for(const b of x.querySelectorAll('button'))active(b,b.dataset.color===setting(k));
 }
 for(const b of all('#sizes button'))active(b,parse(b.textContent)===L.w);
 $('size').value=s.size;
 $('tolerance').hidden=!selected().remove;$('guides').hidden=!s.guide;$('custom').hidden=s.size!=='custom';
 const circle=setting('shape')==='circle',wd=document.querySelector('[data-num=w]');
 wd.querySelector('span').textContent=circle?'Diâmetro':'Largura';
 wd.querySelector('input').setAttribute('aria-label',circle?'Diâmetro':'Largura');
 wd.style.gridColumn=circle?'1/-1':'';
 document.querySelector('[data-num=h]').hidden=circle;
 $('sizes').hidden=!circle;document.querySelector('[data-slider=radius]').hidden=setting('shape')!=='rect';
 const count=L.total+' etiqueta'+(L.total===1?'':'s'),pages=L.pages+' folha'+(L.pages===1?'':'s');
 const label=s.size==='custom'?'Papel':s.size;
 txt('n',L.error?'—':L.total);
 txt('quantity',L.error?'Revisar medidas':count);
 txt('matrix',s.mixed?'Mista':L.cols+' × '+L.rows);
 txt('paperName',label+' · '+fmt(L.width)+' × '+fmt(L.height)+' mm');
 txt('status',L.error?'Ajuste necessário':pages+' para imprimir');$('status').classList.toggle('bad',!!L.error);
 txt('fits',L.error||(s.mixed?'Editando o formato de '+artName(selected())+'. '+count+' em '+pages+'.':'Cabem '+L.per+' etiquetas por folha com a distribuição atual.'));
 txt('countShape',L.error||count+' em '+pages+'.');
 txt('margins',L.error||(s.shiftX||s.shiftY?
  'Margens em mm · esquerda '+fmt(L.x)+', direita '+fmt(L.right)+', topo '+fmt(L.y)+', base '+fmt(L.bottom)+'.':
  'Margens reais de '+fmt(L.x)+' mm nas laterais e '+fmt(L.y)+' mm no topo e na base.'));
 $('warning').hidden=!L.error;txt('warning',L.error);
 const framing=tab==='image'||tab==='shape';
 $('selection').hidden=sheet||!framing;
 $('measure').hidden=zoom>1.05;
 txt('dimensions',sheet?fmt(L.width)+' × '+fmt(L.height)+' mm':(circle?'Ø '+fmt(L.w):fmt(L.w)+' × '+fmt(L.h))+' mm');
 $('preview').setAttribute('aria-label',sheet?'Prévia da folha':'Prévia da etiqueta');
 document.querySelector('.pager').hidden=!sheet||L.pages<=1||!!L.error;
 document.querySelector('.hint').hidden=sheet?!!L.error:!framing&&tab!=='layers';
 txt('moveHint',sheet?'Toque numa etiqueta para abrir':tab==='layers'?'Arraste a camada selecionada':'Arraste a arte para mover');
 txt('page',(page+1)+' / '+L.pages);$('prev').disabled=page===0;$('next').disabled=page>=L.pages-1;
 txt('percent',Math.round(zoom*100)+'%');$('less').disabled=zoom<=.5;$('more').disabled=zoom>=Inspect.zoomLimit();
 $('expandWork').disabled=busy||importing||!ready();
 $('reviewLabels').disabled=busy||importing||!s.batch||!ready();
 $('reprintOpen').disabled=busy||importing||!ready();
 $('samplePrint').disabled=busy||importing||!ready();
 for(const button of growButtons)button.disabled=busy||importing||!ready();
 $('fillOpen').hidden=!s.mixed;
 $('editKitBar').hidden=!PartyEdit.items(s).length;
 $('partyEdit').disabled=busy||importing||!ready();
 $('fillOpen').disabled=busy||importing||!!L.error;
 loadPieces();
 $('pdf').disabled=!!L.error||!ready()||busy||importing;
 $('rangeOpen').disabled=$('pdf').disabled;
 $('rangeOpen').hidden=L.pages<2||!!L.error;
 MobileEditor.sync();
 NumberSliders.sync();
 requestDraw();
}
function requestDraw(){if(!frame)frame=requestAnimationFrame(()=>{frame=0;render()})}
function getArt(a){
 const im=images.get(a.src);
 if(a.fx)return Photo.filter(a,im);
 if(!a.remove)return im;
 const mask=masks.get(a.src);
 if(mask&&mask.tolerance===a.tolerance)return mask.canvas;
 const canvas=transparentEdge(im,a.tolerance);
 masks.set(a.src,{tolerance:a.tolerance,canvas});
 return canvas;
}
function render(){
 $('subject').style.visibility=ready()?'visible':'hidden';
 if(!ready())return;
 const sheet=mode==='sheet',view=$('view'),box=$('subject'),canvas=$('preview');
 const W=sheet?L.width:L.w,H=sheet?L.height:L.h;
 const vw=view.clientWidth,vh=view.clientHeight;
 if(!vw||!vh)return;
 const small=MobileEditor.compact();
 const wide=Inspect.opened();
 const inset=sheet?0:30;
 const ratio=zoom*Math.min(Math.max(1,vw-(wide?28:small?inset:86))/W,Math.max(1,vh-(wide?24:small?inset:36))/H,(wide?1400:sheet?790:565)/Math.max(W,H));
 const w=W*ratio,h=H*ratio;
 const maxX=Math.max(0,(w-vw)/2+15),maxY=Math.max(0,(h-vh)/2+15);
 offset.x=clamp(offset.x,-maxX,maxX);offset.y=clamp(offset.y,-maxY,maxY);
 Object.assign(box.style,{width:w+'px',height:h+'px',marginLeft:offset.x+'px',marginTop:offset.y+'px'});
 const density=Math.min(2.8,Math.max(2,devicePixelRatio),2850/Math.max(w,h));
 canvas.width=Math.max(1,Math.round(w*density));canvas.height=Math.max(1,Math.round(h*density));
 canvas.style.borderRadius=sheet?'0':L.shape==='circle'?'50%':L.radius*ratio+'px';
 canvas.style.cursor=sheet?(zoom>1?'grab':'pointer'):'move';
 if(!sheet){
  paintLabel(canvas,L,{...s,...formatOf(s),...Batch.forRow(selected(),s.batch,Batch.index,L)},getArt(selected()));
  if(!wide)Extras.safe(canvas,L,s.safe);
  return;
 }
 paintSheet(canvas,s,L,page);
}
// A janela de tamanho desenha o rascunho pela mesma rotina da folha do editor.
function paintSheet(canvas,s,L,page){
 const W=L.width,H=L.height;
 const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);
 if(L.error)return;
 const q=canvas.width/W,tiles=new Map();
 ctx.scale(q,canvas.height/H);
 if(s.mirror){ctx.translate(W,0);ctx.scale(-1,1)}
 const pad=Extras.bleed(s,L);
 const cells=L.cells(page);
 for(const cell of cells){
  if(!tiles.has(cell.id)){
   const a=s.arts[s.batch?0:cell.id],grid=tileGrid(s,L,cell.id);
   const tile=surface((grid.w+2*pad)*q,(grid.h+2*pad)*q);
   paintLabel(tile,grid,{...s,...formatOf(s,a),...Batch.forRow(a,s.batch,cell.id,grid)},getArt(a),false,pad);
   tiles.set(cell.id,tile);
  }
  ctx.drawImage(tiles.get(cell.id),cell.x-pad,cell.y-pad,cell.w+2*pad,cell.h+2*pad);
 }
 Extras.markPreview(ctx,Extras.cropLines(s,L,cells),q);
}
function changeMode(m){mode=m;zoom=1;offset={x:0,y:0};sync()}
function changeTab(t){
 tab=t;
 MobileEditor.reveal();
 // As duas abas compartilham os controles e os eventos da arte selecionada.
 if(tab==='shape')$('shapeSize').after($('cropping'));
 if(tab==='image')$('artOrder').after($('cropping'));
 for(const b of all('[data-tab]')){active(b,b.dataset.tab===tab);$(b.dataset.tab).hidden=b.dataset.tab!==tab}
 $('scroll').scrollTop=0;
 changeMode(tab==='paper'||tab==='image'?'sheet':tab==='cut'?mode:'one');
}
for(const b of all('[data-mode]'))b.onclick=()=>changeMode(b.dataset.mode);
for(const b of all('[data-tab]'))b.onclick=()=>{
 if(!MobileEditor.toggleTab(b.dataset.tab))changeTab(b.dataset.tab);
};
for(const b of all('[data-val]'))b.onclick=()=>{
 const k=b.parentElement.dataset.options,v=b.dataset.val;
 const patch={[k]:v};
 if(k==='order'){mode='sheet';zoom=1;page=0;offset={x:0,y:0};if(s.mixed)patch.packing=''}
 if(k==='fit')Object.assign(patch,{scale:100,dx:0,dy:0,fitRotated:true});
 if(k==='shape'&&setting('shape')==='circle'&&v!=='circle')patch.h=bounded('h',L.w*.72);
 if(k==='grid'&&v==='manual'&&s.grid==='auto')Object.assign(patch,{cols:Math.max(1,L.maxC),rows:Math.max(1,L.maxR)});
 update(patch);
};
for(const b of all('[data-range]'))b.oninput=()=>{const k=b.dataset.range;update({[k]:bounded(k,+b.value)},k)};
for(const b of all('[data-number]')){
 const k=b.dataset.number;
 b.onfocus=()=>b.select();
 b.oninput=()=>{const v=parse(b.value);if(b.value.trim()&&Number.isFinite(v)&&v>=limits[k][0]&&v<=limits[k][1])update({[k]:bounded(k,v)},k)};
 b.onblur=()=>{
  const v=parse(b.value);
  if(b.value.trim()&&Number.isFinite(v)){
   const n=bounded(k,v);
   if(v!==n)notify('Valor ajustado para '+fmt(n)+'.');
   update({[k]:n},k);
  }
  b.value=fmt(k==='radius'?L.radius:setting(k));
 };
 b.onkeydown=e=>{if(e.key==='Enter')b.blur();if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();const n=bounded(k,setting(k)+(e.key==='ArrowUp'?1:-1)*limits[k][2]);b.value=fmt(n);update({[k]:n},k)}};
}
for(const b of all('[data-key]'))b.onchange=()=>update({[b.dataset.key]:b.checked});
for(const b of all('#sizes button'))b.onclick=()=>update({w:parse(b.textContent)});
for(const el of all('[data-swatch]')){
 const k=el.dataset.swatch;
 for(const b of el.querySelectorAll('button'))b.onclick=()=>update({[k]:b.dataset.color});
 el.querySelector('input').oninput=e=>update({[k]:e.target.value},k);
}
$('size').onchange=e=>update(paperChange(e.target.value,L));
$('wrapOpen').onclick=()=>Wrap.open();
$('center').onclick=()=>update({dx:0,dy:0});
$('reset').onclick=()=>update({dx:0,dy:0,scale:100,angle:0,fit:'contain',flipX:false,flipY:false,fitRotated:true});
for(const b of all('[data-flip]'))b.onclick=()=>update({[b.dataset.flip]:!setting(b.dataset.flip)});
for(const b of all('[data-turn]'))b.onclick=()=>update(quarterTurn(selected(),Number(b.dataset.turn)));
$('prev').onclick=()=>{page--;sync()};$('next').onclick=()=>{page++;sync()};
$('less').onclick=()=>{zoom=clamp(zoom-(Inspect.opened() ? .5 : .25),.5,Inspect.zoomLimit());sync()};
$('more').onclick=()=>{zoom=clamp(zoom+(Inspect.opened() ? .5 : .25),.5,Inspect.zoomLimit());sync()};
$('percent').onclick=$('fit').onclick=()=>changeMode(mode);
new ResizeObserver(requestDraw).observe($('view'));
// Arraste, alças e pinça usam o mesmo estado numérico dos campos.
const pointers=new Map(),target=$('subject');
let gesture;
const distance=()=>{const [a,b]=[...pointers.values()];return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};
const pos=e=>({x:e.clientX,y:e.clientY});
const radial=(p,g)=>Math.max(1,Math.hypot(p.x-g.cx,p.y-g.cy));
target.onpointerdown=e=>{
 if(e.button!==0||pointers.size>=2)return;
 e.preventDefault();document.activeElement?.blur();
 target.setPointerCapture(e.pointerId);pointers.set(e.pointerId,pos(e));
 const box=target.getBoundingClientRect();
 if(pointers.size===2){
  if(tab==='layers')gesture.layer=Layers.start(gesture.layer);
  Object.assign(gesture,{pinch:true,distance:distance(),scale:selected().scale,zoom});return;
 }
 gesture={...pos(e),layer:tab==='layers'?Layers.start():null,dx:selected().dx,dy:selected().dy,scale:selected().scale,zoom,offset:{...offset},cx:box.x+box.width/2,cy:box.y+box.height/2,ratio:L.w/box.width,corner:e.target.tagName==='B',pan:mode==='sheet'||(zoom>1&&e.shiftKey),edited:false};
};
target.onpointermove=e=>{
 if(!gesture||!pointers.has(e.pointerId))return;
 const g=gesture,p=pos(e);pointers.set(e.pointerId,p);
 const x=p.x-g.x,y=p.y-g.y;
 if(g.pinch&&pointers.size!==2)return;
 if(g.pan){
  if(!g.pinch&&!g.moved&&Math.hypot(x,y)<6)return;
  g.moved=true;
  if(g.pinch)zoom=clamp(g.zoom*distance()/g.distance,.5,3);
  else offset={x:g.offset.x+x,y:g.offset.y+y};
  sync();return;
 }
 if(tab==='layers'){
  if(g.pinch)Layers.drag(g.layer,0,0,distance()/g.distance);
  else if(Math.hypot(x,y)>=1)Layers.drag(g.layer,x*g.ratio,y*g.ratio);
  return;
 }
 if(!g.edited){if(!g.pinch&&Math.hypot(x,y)<2)return;record();g.edited=true}
 if(g.pinch||g.corner)applyPatch({scale:bounded('scale',g.scale*(g.pinch?distance()/g.distance:radial(p,g)/radial(g,g)))});
 else applyPatch({dx:bounded('dx',g.dx+x*g.ratio),dy:bounded('dy',g.dy+y*g.ratio)});
 Library.mark();sync();
};
target.onpointerup=target.onpointercancel=target.onlostpointercapture=e=>{
 const g=gesture;
 if(!pointers.delete(e.pointerId)||pointers.size)return;
 gesture=null;
 if(e.type==='pointerup'&&g?.pan&&!g.pinch&&!g.moved&&Math.hypot(e.clientX-g.x,e.clientY-g.y)<6)
  Variants.tap(e);
};
document.addEventListener('keydown',e=>{
 if(e.key==='Escape')closeMenu();
 if(/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)||document.querySelector('dialog[open]'))return;
 if((e.ctrlKey||e.metaKey)&&['z','y'].includes(e.key.toLowerCase())){
  e.preventDefault();$(e.shiftKey||e.key.toLowerCase()==='y'?'redo':'undo').click();
 }
 if(e.target===$('preview')&&mode==='one'&&e.key.startsWith('Arrow')){
  e.preventDefault();const k=['ArrowLeft','ArrowRight'].includes(e.key)?'dx':'dy';
  const delta=(['ArrowLeft','ArrowUp'].includes(e.key)?-1:1)*(e.shiftKey?1:.1);
  if(tab==='layers')Layers.drag(Layers.start(),k==='dx'?delta:0,k==='dy'?delta:0);
  else update({[k]:bounded(k,setting(k)+delta)},k);
 }
});
function decode(src){
 return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(Error('Não foi possível abrir a imagem. Tente PNG, JPG ou WebP.'));im.src=resolveImage(src)});
}
function loadPieces(){
 const used=new Set(s.arts.flatMap(sourcesOf));
 for(const src of images.keys())if(!used.has(src)){images.delete(src);masks.delete(src)}
 for(const src of failed)if(!used.has(src))failed.delete(src);
 for(const src of used){
  if(images.has(src)||loading.has(src)||failed.has(src))continue;
  loading.add(src);
  decode(src).then(im=>images.set(src,im)).catch(e=>{failed.add(src);notify(e.message)}).finally(()=>{loading.delete(src);sync()});
 }
}
function dataURL(blob){return new Promise((ok,fail)=>{const reader=new FileReader();reader.onload=()=>ok(reader.result);reader.onerror=()=>fail(Error('Falha ao ler arquivo.'));reader.readAsDataURL(blob)})}
async function readPiece(file){
 if(file.size>30*1024*1024)throw Error('Cada imagem deve ter até 30 MB.');
 if(!/image\/(png|jpeg|jpg|webp|avif|heic|heif)$/i.test(file.type))throw Error('Escolha PNG, JPG, WebP ou outra foto compatível.');
 let src=await dataURL(file),im=await decode(src);
 const ratio=2400/Math.max(im.width,im.height);
 if(ratio<1||file.size>8*1024*1024||/heic|heif/.test(file.type)){
  const c=surface(im.width*Math.min(ratio,1),im.height*Math.min(ratio,1));
  c.getContext('2d').drawImage(im,0,0,c.width,c.height);
  src=c.toDataURL(file.type==='image/jpeg'?'image/jpeg':'image/png',.97);
  im=await decode(src);c.width=c.height=1;
 }
 const a={...artDefaults,src,file:file.name.slice(0,100),remove:false,scale:100,qty:1};
 return {a,im};
}
let replacing=false;
async function importImages(files,replace=false){
 if(!files.length||importing)return;
 if(s.batch&&!replace)return notify('Use Camadas para adicionar uma imagem em todas as etiquetas da lista.');
 const empty=!replace&&s.arts.length===1&&selected().src===blankImage&&!selected().layers.length;
 if(!replace&&files.length+(empty?0:s.arts.length)>12)return notify('Use até 12 imagens por projeto.');
 const previous=s.arts,at=s.active;
 importing=true;sync();
 try{
  const results=[];
  for(const file of files)results.push(await readPiece(file));
  if(s.arts!==previous)throw Error('O projeto mudou durante a leitura. Escolha as imagens novamente.');
  const arts=empty?[]:previous.slice();
  if(replace){
   const old=arts[at], a=results[0].a;
   arts[at]={...old,src:a.src,file:a.file,remove:false};
  }
  else{
   const free=s.mixed?results.length:Math.max(results.length,L.per-L.skip-(empty?0:L.total));
   results.forEach(({a},i)=>arts.push({...a,...(s.mixed?{format:formatOf(s)}:{}),qty:portion(free,results.length,i)}));
  }
  if(projectWeight(arts)>60000000)throw Error('O projeto ficou muito grande. Use imagens menores.');
  for(const {a,im} of results)images.set(a.src,im);
  page=0;
  update({arts,active:replace?at:empty?0:previous.length});
  changeTab('image');
  if(replace)changeMode('one');
  else {
   page=Math.max(0,L.pages-1);sync();
   $('items').children[s.active].scrollIntoView({block:'nearest'});
  }
  notify(replace?'Imagem trocada. Tamanho, posição e camadas mantidos.':'Ajuste as quantidades ou toque em Dividir igualmente.');
 }catch(e){notify(e.message)}
 finally{importing=false;sync()}
}
function choose(replace){replacing=replace;$('upload').multiple=!replace;$('upload').click()}
$('add').onclick=()=>choose(false);
$('swap').onclick=()=>choose(true);
$('upload').onchange=e=>{importImages([...e.target.files],replacing);e.target.value=''};
window.addEventListener('dragover',e=>e.preventDefault());
window.addEventListener('drop',e=>{
 e.preventDefault();
 const list=[...e.dataTransfer.files],file=list[0];
 if(!file||document.querySelector('dialog[open]'))return;
 if(/\.json$/i.test(file.name))openProject(file);
 else if(/\.(csv|tsv|xlsx)$/i.test(file.name))Batch.open(false,file);
 else importImages(list);
});
window.addEventListener('paste',e=>{
 if(document.querySelector('dialog[open]'))return;
 const files=[...e.clipboardData.files].filter(f=>f.type.startsWith('image/'));
 if(files.length)importImages(files);
});
function fileName(){return s.name.replace(/[^\p{L}\p{N}_-]+/gu,'-')||'Matriz'}
function download(blob,name,ticket){
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),120000);
 // Baixar cópias, planilhas e backups nunca substitui a última exportação.
 return ticket!==undefined&&LastExport.remember(blob,name,ticket);
}
const closeMenu=()=>{$('options').hidden=true;$('menu').setAttribute('aria-expanded','false')};
$('menu').onclick=()=>{
 MobileEditor.showFiles();
 $('options').hidden=!$('options').hidden;$('menu').setAttribute('aria-expanded',!$('options').hidden);
};
document.addEventListener('click',e=>{if(!e.target.closest('#menu'))closeMenu()});
function modal(title,html){txt('dialogTitle',title);$('body').innerHTML=html;$('dialog').showModal()}
$('close').onclick=()=>$('dialog').close();
$('dialog').onclick=e=>{
 if(e.target===$('dialog')){const r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientY<r.top||e.clientX>r.right||e.clientY>r.bottom)e.target.close()}};
$('rename').onclick=()=>{
 modal('Nome do projeto','<form id="renamer"><input required type="text" maxlength="60" id="renameTo" aria-label="Nome do projeto"><button class="primary">Salvar nome</button></form>');
 $('renameTo').value=s.name;$('renameTo').select();
 $('renamer').onsubmit=e=>{e.preventDefault();const name=$('renameTo').value.trim();if(name){update({name});$('dialog').close()}};
};
$('restore').onclick=()=>Library.start(example()).catch(()=>notify('Não foi possível abrir o exemplo.'));
$('new').onclick=async()=>{
 try{if(await Library.start(blankProject())){changeTab('layers');globalThis.GeradorUso?.acao('projeto')}}
 catch{notify('Não foi possível criar o projeto.')}
};
$('info').onclick=$('help').onclick=Studio.help;
$('save').onclick=$('save2').onclick=async()=>{
 try{
  const original={...s},project={...original},name=fileName();
  project.arts=await Promise.all(project.arts.map(async a=>{
   if(!samples.includes(a.src))return a;
   let src=resolveImage(a.src);
   if(src===a.src){
    const response=await fetch(src);
    if(!response.ok)throw Error();
    src=await dataURL(await response.blob());
   }
   return {...a,src};
  }));
  // Um projeto muito grande ainda pode ser aberto na própria edição.
  const internal=projectWeight(project.arts)>60000000;
  download(new Blob([JSON.stringify({matriz:3,project:internal?original:project})],{type:'application/json'}),name+'.matriz.json');
  notify(internal?'Arquivo grande. Abra na mesma edição para recuperar as artes de exemplo.':'Cópia editável baixada. Use “Abrir projeto” para recuperar o arquivo.');
 }catch{notify('Não foi possível incluir as artes no arquivo. Confira o carregamento do exemplo.')}
};
$('open').onclick=()=>$('load').click();
$('load').onchange=e=>{openProject(e.target.files[0]);e.target.value=''};
async function activateProject(next,canApply=()=>true){
 const decoded=new Map();
 for(const src of new Set(next.arts.flatMap(sourcesOf))){
  if(!canApply())return false;
  decoded.set(src,images.get(src)||await decode(src));
 }
 if(!canApply())return false;
 pointers.clear();gesture=null;
 back.length=forward.length=0;historyKey='';
 LastExport.clear();
 if($('toast').querySelector('button'))$('toast').hidden=true;
 s=next;page=0;
 for(const [src,im] of decoded){images.set(src,im);failed.delete(src)}
 changeTab('image');
 return true;
}
async function openProject(file){
 if(!file||importing)return;
 if(/\.matriz-gabaritos(?: \(\d+\))?\.json$/i.test(file.name))return Presets.importFile(file);
 if(/\.matriz-impressoras(?: \(\d+\))?\.json$/i.test(file.name))return Printer.importFile(file);
 if(/\.matriz-backup(?: \(\d+\))?\.json$/i.test(file.name))return Library.restoreBackup(file);
 importing=true;sync();
 try{
  if(file.size>65000000)throw Error();
  const next=readSaved(JSON.parse(await file.text()));
  if(await Library.start(next)&&$('autoStatus').dataset.state!=='error')notify('Projeto aberto.');
 }catch{notify('Use um .matriz.json válido. Para exemplos antigos, salve a cópia na edição de origem.')}
 finally{importing=false;sync()}
}
$('pdf').onclick=()=>exportPDF();
$('rangeOpen').onclick=()=>Extras.pickPages(exportPDF);
$('reprintOpen').onclick=()=>Reprint.open(exportPDF);
$('samplePrint').onclick=()=>Amostra.open();
const growButtons=all('.growOpen');
for(const button of growButtons)button.onclick=GrowPanel.open;
async function exportPDF(indices,job){
 const project=job?.project||s,sheet=job?.sheet||L;
 return printRun(project,sheet,indices,!!job,job?.sample);
}
async function printRun(s,L,indices,reprint,sample=false){
 if(busy||L.error||!ready()||importing)return;
 const ticket=LastExport.session();
 busy=true;$('rangeOpen').disabled=$('pdf').disabled=true;$('pdf').querySelector('span').textContent='Gerando…';
 const artworks=new Map();
 let batchCanvas,progress;
 try{
  await fontsLoaded;
  if(L.error||!ready())return;
  const pages=(indices||Array.from({length:L.pages},(_,i)=>i)).map(i=>L.cells(i));
  if(!pages.length||pages.some(cells=>!cells.length))throw Error('Confira as páginas selecionadas.');
  const chosen=new Set();
  let count=0;
  for(const cells of pages)for(const cell of cells){chosen.add(cell.id);count++}
  if(!await Preflight.confirm(chosen,s,L))return;
  const n=s.batch?1:chosen.size,pad=Extras.bleed(s,L);
  const contours=new Map();
  let renderArtwork;
  if(s.batch){
   const state={...s},grid=L,base=state.arts[0],im=getArt(base);
   const q=Math.min(1600/(Math.max(grid.w,grid.h)+2*pad),360/25.4);
   batchCanvas=surface((grid.w+2*pad)*q,(grid.h+2*pad)*q);
   modal('Gerando PDF','<p id="exportStatus" role="status"></p><button class="outline" id="cancelPDF">Cancelar</button>');
   progress=$('exportStatus');
   $('cancelPDF').onclick=()=>$('dialog').close();
   renderArtwork=id=>{
    if(!$('dialog').open||!progress.isConnected)throw Error('Exportação cancelada.');
    progress.textContent='Registro '+(id+1)+' de '+state.batch.rows.length;
    paintLabel(batchCanvas,grid,{...state,...Batch.forRow(base,state.batch,id,grid)},im,true,pad);
    if(batchCanvas.cutPaths)contours.set(id,batchCanvas.cutPaths);
    return batchCanvas;
   };
  }else s.arts.forEach((a,id)=>{
   if(!chosen.has(id))return;
   const grid=tileGrid(s,L,id),w=grid.w+2*pad,h=grid.h+2*pad;
   const art=getArt(a),q=Math.min(3200/Math.max(w,h),Math.sqrt(14000000/n/w/h),Math.max(600/25.4,Math.max(art.width,art.height)/Math.max(w,h)*1.1));
   const c=surface(w*q,h*q);
   paintLabel(c,grid,{...s,...formatOf(s,a),...a},art,true,pad);
   if(c.cutPaths)contours.set(id,c.cutPaths);
   artworks.set(id,c);
  });
  const name=fileName()+'-'+count+(sample?'-amostra':reprint?'-reimpressao':count!==L.total?'-parcial':'')+'.pdf';
  const marks=s.edgeMarks?pages.map(cells=>Extras.cropLines(s,L,cells)):null;
  const blob=await makePDF({width:L.width,height:L.height,pages,shape:L.shape,radius:L.radius,line:s.guide?s.line:0,color:s.color,dash:s.stroke==='dash',artworks,renderArtwork,mirror:s.mirror,pad,contours,marks});
  if(progress&&(!$('dialog').open||!progress.isConnected))return;
  const held=download(blob,name,ticket);
  if(sample)globalThis.GeradorUso?.acao('amostra',count);
  else if(reprint)globalThis.GeradorUso?.acao('reimpressao',count);
  else globalThis.GeradorUso?.acao('pdf',count);
  notify('PDF gerado. Imprima a 100%.',held);
 }catch(e){notify(e.message||'Não foi possível gerar o PDF. Tente uma imagem menor.')}
 finally{
  if(progress?.isConnected&&$('dialog').open)$('dialog').close();
  if(batchCanvas)batchCanvas.width=batchCanvas.height=1;
  for(const c of artworks.values())c.width=c.height=1;
  busy=false;$('pdf').querySelector('span').textContent='Baixar PDF';sync();
 }
};
const fontsLoaded=Promise.all([document.fonts.load('400 16px DM'),document.fonts.load('700 16px DM'),...Layers.loadFonts()])
 .catch(()=>notify('A fonte local não carregou. Confira os textos antes de imprimir.'));
Layers.init();
Printer.init();
Studio.init();
Batch.init();
Presets.init();
Preflight.init();
Extras.init();
Photo.init();
Palette.init();
TextReplace.init();
Contrast.init();
Inspect.init();
$('reviewLabels').onclick=Records.open;
$('lastExport').onclick=()=>{
 closeMenu();$('menu').focus({preventScroll:true});LastExport.open();
};
Finder.init();
$('fillOpen').onclick=Fill.open;
$('partyEdit').onclick=PartyEdit.open;
Variants.init();
$('welcomeMenu').onclick=()=>Welcome.open();
$('openPNG').onclick=$('pngMenu').onclick=()=>PNGExport.open();
$('openSeries').onclick=$('seriesMenu').onclick=()=>Series.open();
MobileEditor.init();
NumberSliders.init();
changeTab('image');
Library.init();
fontsLoaded.then(requestDraw);
