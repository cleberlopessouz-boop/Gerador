'use strict';
// Os campos originais continuam responsáveis por validar, desenhar e registrar o histórico.
const NumberSliders=(()=>{
 const linked=new Map();
 // [mínimo, limite digitável, passo, alcance inicial da barra]. Para faixas enormes,
 // a barra acompanha números digitados acima do alcance sem perder precisão nos menores.
 const copies=[1,10000,1,100],price=[0,1000000,.01,100],pack=[1,1000000,1,500];
 const fixed={
  repeatCount:[2,250,1],compareGap:[0,200,.01,20],
  observedX:[0,40,.1],observedY:[0,40,.1],
  variantCount:copies,partyAge:[1,120,1],keAge:[1,120,1],
  'ly-shape-w':[.5,500,.1,100],'ly-shape-h':[.5,500,.1,100],
  seriesStart:[0,999999999,1,100],seriesEnd:[0,999999999,1,100],
  seriesStep:[1,999999999,1,100],seriesDateStep:[1,9999999,1,31],
  seriesDigits:[1,10,1],seriesCopies:copies,
  costPrice:price,costPriceB:price,costCount:pack,costCountB:pack,
  costInk:[0,1000000,.01,5],costProof:[0,1000000,1,20],costExtra:price,
  wrapOffset:[0,500,.1,20]
 };
 function dimensions(k){
  const [lo,hi,step]=limits[k];
  const width=L.width-2*s.mx,height=L.height-2*s.my;
  switch(k){
   case 'w':return [lo,hi,step,setting('shape')==='circle'?Math.min(width,height):width];
   case 'h':return [lo,hi,step,height];
   case 'cols':return [lo,hi,step,L.maxC];
   case 'rows':return [lo,hi,step,L.maxR];
   case 'mx':case 'my':return [lo,hi,step,40];
   case 'gx':case 'gy':return [lo,hi,step,20];
   default:return [lo,hi,step];
  }
 }
 function bounds(key,field){
  if(Object.hasOwn(fixed,key))return fixed[key];
  switch(key){
   case 'qty':return [0,10000,1,100];
   case 'csv':return copies;
   case 'partyQty':return [0,100,1];
   case 'dx':case 'dy':case 'x':case 'y':{
    const half=Math.max(5,Math.ceil((key.endsWith('x')?L.w:L.h)/2));
    return [-500,500,.1,half];
   }
   case 'slotNum':return [1,+field.max,1];
   case 'fillNumber':return [1,10000-(s.arts[+$('fillPiece').value]?.qty||0),1,100];
   case 'pngFirst':case 'pngLast':return [1,s.batch?.rows.length||s.arts.length,1];
   case 'wrapLength':case 'wrapHeight':{
    const cm=$('wrapUnit').value==='cm',diameter=key==='wrapLength'&&$('wrapMethod').value==='diameter';
    const step=cm ? .01 : .1;
    return [step,cm?50:500,step,(diameter?160:500)/(cm?10:1)];
   }
   default:return dimensions(key);
  }
 }
 function span([min,max,step,initial=max],value){
  const high=Math.max(min,Math.min(max,Math.max(initial,min<0?Math.abs(value):value)));
  const low=min<0?-high:min;
  return [low,high,step];
 }
 function refresh(field,{key,range}){
  const number=Number(field.value.replace(',','.').replace('−','-'));
  const value=Number.isFinite(number)?number:0;
  const [min,max,step]=span(bounds(key,field),value);
  // Mantém a escala estável enquanto se arrasta um valor digitado acima do alcance inicial.
  if((range!==dragging&&range!==document.activeElement)||value<+range.min||value>+range.max){
   if(+range.min!==min||!range.min)range.min=min;
   if(+range.max!==max||!range.max)range.max=max;
   if(+range.step!==step)range.step=step;
  }
  const disabled=field.disabled||field.readOnly||+range.min>=+range.max;
  if(range.disabled!==disabled)range.disabled=disabled;
  if(+range.value!==value)range.value=value;
  const pct=(+range.value-range.min)/(range.max-range.min||1)*100;
  range.style.setProperty('--p',pct+'%');
  const label=field.getAttribute('aria-label')||field.labels?.[0]?.textContent.trim()||'valor';
  range.setAttribute('aria-label','Ajustar '+label);
  range.setAttribute('aria-valuetext',range.value.replace('.',','));
 }
 function mount(field,key){
  const range=document.createElement('input');
  range.type='range';range.className='numRange';
  // Uma barra é um controle independente. Nunca inserir um segundo input no mesmo label.
  const row=field.closest('[data-num],.piece,#repeatGroup,#rpList>div,.printAxis,td');
  const label=field.closest('label');
  if(row)row.append(range);
  else if(label?.classList.contains('input'))label.after(range);
  else if(label){
   const group=document.createElement('span');
   group.className='numField';
   label.before(group);group.append(label,range);
  }else field.after(range);
  linked.set(field,{key,range});
  for(const type of ['input','change'])range.addEventListener(type,event=>{
   // O formulário recebe um só evento, com o campo que já conhece como alvo.
   event.stopPropagation();
   field.value=field.type==='number'?range.value:range.value.replace('.',',');
   field.dispatchEvent(new Event(type,{bubbles:true}));
  });
 }
 function register(field){
  if(linked.has(field)||field.type==='range'||field.closest('#growBox,.slider'))return;
  let key=field.dataset.number||field.dataset.layerNumber;
  if(!key){
   if(field.closest('.piece .stepper,#rpList')&&field.inputMode==='numeric')key='qty';
   else if(/^partyQty\d+$/.test(field.id))key='partyQty';
   else if(Object.hasOwn(fixed,field.id)||['shiftX','shiftY','fillNumber','slotNum','pngFirst','pngLast','wrapLength','wrapHeight'].includes(field.id))key=field.id;
  }
  if(key)mount(field,key);
 }
 function scan(node){
  if(node.matches('input'))register(node);
  for(const field of node.querySelectorAll('input:not([type=range])'))register(field);
 }
 // Apenas a coluna mapeada como quantidade é numérica, mesmo se outros textos parecem números.
 function review(){
  const rows=$('reviewRows');
  if(!rows)return;
  const column=Number(document.querySelector('#fieldMap select[aria-label="Quantidade"]')?.value)+1;
  for(const field of rows.querySelectorAll('td input[type=text]')){
   if(field.parentElement.cellIndex===column){
    if(!linked.has(field))mount(field,'csv');
   }else if(linked.has(field)){
    linked.get(field).range.remove();linked.delete(field);
   }
  }
 }
 function sync(){
  for(const [field,entry] of linked){
   if(!field.isConnected){entry.range.remove();linked.delete(field)}
   else refresh(field,entry);
  }
 }
 let initialized=false,queued=false,dragging=null;
 function schedule(event){
  if(event.target.closest?.('#fieldMap'))review();
  if(queued)return;
  queued=true;queueMicrotask(()=>{queued=false;sync()});
 }
 function init(){
  if(initialized)return;
  initialized=true;
  scan(document.body);review();sync();
  document.addEventListener('pointerdown',e=>{if(e.target.matches('.numRange'))dragging=e.target},true);
  for(const event of ['pointerup','pointercancel'])document.addEventListener(event,e=>{
   if(dragging){dragging=null;schedule(e)}
  },true);
  // Depois do alvo: a barra deve escrever o novo valor antes de sincronizar o restante.
  for(const event of ['input','change','click','focusout'])document.addEventListener(event,schedule);
  // Os diálogos e a lista de artes criam e substituem seus próprios campos.
  new MutationObserver(changes=>{
   let changed=false,table=false;
   for(const change of changes){
    if(change.type==='attributes'){
     if(linked.has(change.target))changed=true;
     continue;
    }
    for(const node of change.addedNodes){
     if(node.nodeType!==1||!node.isConnected||node.matches('.numRange'))continue;
     if(node.matches('input,select')||node.querySelector('input,select')){
      scan(node);changed=true;table=true;
     }
    }
   }
   if(table)review();
   if(changed||[...linked.keys()].some(field=>!field.isConnected))sync();
  }).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['disabled','readonly','max']});
 }
 return {init,sync};
})();
