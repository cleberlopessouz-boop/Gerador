'use strict';
const Contrast=(()=>{
 // https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html
 const target=4.5,inks={black:'#000000',white:'#ffffff'},names={black:'Preto',white:'Branco'};
 const linear=Array.from({length:256},(_,n)=>{
  const c=n/255;
  return c<=.04045?c/12.92:((c+.055)/1.055)**2.4;
 });
 const light=(p,i)=>.2126*linear[p[i]]+.7152*linear[p[i+1]]+.0722*linear[p[i+2]];
 const ratio=(a,b)=>(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
 function analyze(background,ink,front){
  const stats=()=>({min:21,pass:0,total:0});
  const current=stats(),black=stats(),white=stats();
  let covered=0;
  function count(score,n){
   score.min=Math.min(score.min,n);
   if(n>=target)score.pass++;
   score.total++;
  }
  for(let i=0;i<ink.length;i+=4){
   // Exclui as bordas suavizadas das letras, o recorte e as sobreposições.
   if(ink[i+3]<128||background[i+3]<250)continue;
   if(front&&front[i+3]>16){covered++;continue}
   const bg=light(background,i);
   count(current,ratio(light(ink,i),bg));
   count(black,ratio(0,bg));
   count(white,ratio(1,bg));
  }
  const best=black.pass!==white.pass?black.pass>white.pass:black.min>=white.min;
  return {current,black,white,covered,best:current.total?(best?'black':'white'):null};
 }
 function inspect(grid,settings,im,index){
  const q=512/Math.max(grid.w,grid.h);
  const c=surface(grid.w*q,grid.h*q),ctx=c.getContext('2d',{willReadFrequently:true});
  const pixels=()=>ctx.getImageData(0,0,c.width,c.height).data;
  function draw(layers){
   ctx.clearRect(0,0,c.width,c.height);
   ctx.save();
   ctx.scale(c.width/grid.w,c.height/grid.h);
   outline(ctx,grid);ctx.clip();
   Layers.paint(ctx,grid,layers,images);
   ctx.restore();
   return pixels();
  }
  const {layers}=settings;
  // A borda da figurinha é branca. O encolhimento da figura afeta igualmente
  // a posição do texto e da foto, então medimos antes de aplicar essa escala.
  paintLabel(c,grid,{...settings,layers:layers.slice(0,index),sticker:0,
   bg:settings.sticker?'#ffffff':settings.bg,guide:false},im);
  const background=pixels();
  const ink=draw([{...layers[index],hidden:false,shadow:'',outline:''}]);
  const above=layers.slice(index+1).filter(l=>!l.hidden);
  const result=analyze(background,ink,above.length?draw(above):null);
  c.width=c.height=1;
  return result;
 }
 function recolor(layers,index,choice){
  if(!Object.hasOwn(inks,choice)||layers[index]?.type!=='text')throw Error('Selecione um texto.');
  const list=layers.slice();
  list[index]={...list[index],color:inks[choice]};
  delete list[index].gradient;
  return list;
 }
 function scene(project,art,layer,grid,row){
  const index=art.layers.indexOf(layer);
  if(index===-1||layer.type!=='text')throw Error('Selecione um texto para comparar as cores.');
  const resolved=Batch.forRow(art,project.batch,row,grid);
  const layers=resolved.layers.slice();
  // Só a prévia local exibe temporariamente uma camada que estava oculta.
  layers[index]={...layers[index],hidden:false};
  return {index,settings:{...project,...formatOf(project,art),...resolved,layers,guide:false}};
 }
 function describe(score){
  // O valor mostrado também não deve arredondar 4,499 para 4,5.
  const min=Math.floor(score.min*100+1e-9)/100;
  return fmt(min)+':1';
 }
 function summary(score){
  if(!score.pass)return 'Abaixo da referência';
  if(score.pass===score.total)return 'Atinge a referência';
  const n=Math.floor(score.pass*100/score.total);
  return (n?n+'%':'Menos de 1%')+' das amostras atingem a referência';
 }
 function init(){$('ly-contrast').onclick=open}
 async function open(){
  const layer=Layers.current(),project=s,art=selected(),row=Batch.index;
  const valid=()=>s===project&&selected()===art&&layer===Layers.current()&&row===Batch.index;
  if(layer?.type!=='text')return notify('Selecione um texto.');
  if(!ready()||importing||busy)return notify('Aguarde o carregamento para verificar o contraste.');
  await fontsLoaded;
  if(!valid()||$('dialog').open)return;
  const grid=tileGrid(project,L,project.active);
  try{
   const {index,settings}=scene(project,art,layer,grid,row),im=getArt(art);
   const scores=inspect(grid,settings,im,index);
   if(!scores.best){
    modal('Contraste do texto',scores.covered?
     '<p>Outros elementos cobrem as letras. Traga o texto para a frente ou mova as camadas e confira novamente.</p>':
     '<p>Não encontrei letras visíveis para medir. Confira o texto, o tamanho e a posição na etiqueta.</p>');
    return;
   }
   const view=(id,title)=>'<figure><figcaption id="'+id+'Title">'+title+'</figcaption>'+
    '<div><canvas id="'+id+'Canvas"></canvas></div><strong id="'+id+'Ratio"></strong><small id="'+id+'Result"></small></figure>';
   modal('Contraste do texto','<div id="contrastBox">'+
    '<p id="contrastTarget">Menor contraste sob as letras. A referência para texto comum na tela é 4,5:1 (WCAG).</p>'+
    '<div class="contrastPair">'+view('contrastBefore','Atual')+view('contrastAfter','Teste')+'</div>'+
    '<div class="segments" role="group" aria-label="Experimentar cor">'+
    '<button id="contrastBlack">Preto</button><button id="contrastWhite">Branco</button></div>'+
    '<p id="contrastAdvice" role="status"></p><button class="primary" id="contrastApply"></button>'+
    '<p id="contrastNote"></p></div>');
   const box=$('contrastBox'),apply=$('contrastApply'),dialog=$('dialog');
   const buttons={black:$('contrastBlack'),white:$('contrastWhite')};
   const notes=[];
   if(s.batch)notes.push('Prévia do registro '+(row+1)+'. A alteração vale para todos os registros.');
   if(layer.hidden)notes.push('O texto continua oculto fora desta comparação.');
   if(layer.gradient)notes.push('Aplicar uma cor sólida substitui o degradê.');
   if(layer.shadow||layer.outline)notes.push('A medição exclui sombra e contorno. Os dois efeitos são preservados.');
   if(scores.covered)notes.push('Outras camadas cobrem parte do texto. A medição ignora esses trechos.');
   if(art.sticker)notes.push('A medição considera a borda branca da figurinha.');
   notes.push('Fotos e efeitos podem mudar a leitura. A estimativa para tela não garante o resultado impresso.');
   txt('contrastNote',notes.join(' '));
   function paint(id,title,settings,score){
    const c=$(id+'Canvas'),q=416/Math.max(grid.w,grid.h);
    c.width=Math.max(1,Math.round(grid.w*q));c.height=Math.max(1,Math.round(grid.h*q));
    c.setAttribute('aria-label','Prévia · '+title);
    paintLabel(c,grid,settings,im);
    txt(id+'Title',title);txt(id+'Ratio',describe(score));txt(id+'Result',summary(score));
    $(id+'Ratio').classList.toggle('contrastGood',score.pass===score.total);
   }
   let chosen;
   function choose(choice){
    chosen=choice;
    for(const [key,b] of Object.entries(buttons)){
     b.classList.toggle('active',key===choice);
     b.setAttribute('aria-pressed',String(key===choice));
    }
    const changed={...settings,layers:recolor(settings.layers,index,choice)};
    paint('contrastAfter',names[choice],changed,scores[choice]);
    const same=!layer.gradient&&layer.color.toLowerCase()===inks[choice];
    apply.textContent=same?'Cor já aplicada':'Aplicar '+names[choice].toLowerCase();
    apply.disabled=same;
    const best=scores[scores.best],current=scores.current;
    const message=current.pass===current.total?'A cor atual já atinge a referência em toda a área medida.':
     best.pass===best.total?'Experimente '+names[scores.best].toLowerCase()+' para melhorar a leitura.':
     'Há trechos com pouco contraste nas duas opções. Experimente mover o texto ou mudar o fundo.';
    txt('contrastAdvice',message);
   }
   paint('contrastBefore','Atual',settings,scores.current);
   for(const [name,b] of Object.entries(buttons))b.onclick=()=>choose(name);
   choose(scores.best);
   apply.onclick=()=>{
    if(apply.disabled)return;
    if(!valid()||busy||importing){dialog.close();notify('A arte mudou. Confira o contraste novamente.');return}
    dialog.close();update({layers:recolor(art.layers,index,chosen)});
   };
   dialog.addEventListener('close',()=>box.remove(),{once:true});
  }catch{notify('Não foi possível medir o contraste. Confira as imagens e o texto da etiqueta.')}
 }
 return {init,analyze,inspect,recolor,scene,describe};
})();
