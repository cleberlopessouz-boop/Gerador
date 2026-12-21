'use strict';
const Variants=(()=>{
 // Trabalhe nas coordenadas da folha para respeitar rotação do papel, zoom, espelho e espaços já usados.
 function hit(grid,index,mirror,u,v){
  if(grid.error||u<0||u>1||v<0||v>1)return;
  const x=(mirror?1-u:u)*grid.width,y=v*grid.height;
  for(const cell of grid.cells(index)){
   const dx=x-cell.x-cell.w/2,dy=y-cell.y-cell.h/2;
   if(Math.abs(dx)>cell.w/2||Math.abs(dy)>cell.h/2)continue;
   const shape=cell.shape??grid.shape,radius=cell.radius??grid.radius;
   if(!outsideLabel({...cell,shape,radius},dx,dy))return cell.id;
  }
 }
 function tap(e){
  if(busy||importing||!ready()||mode!=='sheet')return;
  const r=$('preview').getBoundingClientRect();
  const id=hit(L,page,s.mirror,(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height);
  if(id===undefined)return;
  historyKey='';
  if(tab==='paper'||tab==='cut')changeTab('image');
  if(s.batch)Batch.selectRecord(id,true);
  else{s.active=id;changeMode('one')}
  if(tab==='image')$('scroll').scrollTop=0;
 }
 function change(p,{duplicate,label,qty,position}){
  if(p.batch||!p.arts[p.active])throw Error('Para alterar registros, escolha Editar lista.');
  if(duplicate&&p.arts.length>=12)throw Error('Limite de 12 artes por projeto.');
  if(typeof label!=='string'||!label.trim()||label.length>60)throw Error('Dê à arte um nome de até 60 caracteres.');
  const arts=p.arts.slice();
  const source=arts[p.active];
  if(duplicate){
   if(!Number.isInteger(qty)||qty<1||qty>10000)throw Error('Escolha de 1 a 10.000 etiquetas.');
   if(projectWeight(arts)+projectWeight([source])>60000000)
    throw Error('A cópia passaria do limite de memória do projeto. Use uma imagem menor.');
  }else arts.splice(p.active,1);
  if(!Number.isInteger(position)||position<0||position>arts.length)throw Error('Escolha a posição na lista.');
  const art={...source,label:label.trim()};
  if(duplicate){
   art.qty=qty;
   art.layers=source.layers.map(l=>({...l}));
   if(source.format)art.format={...source.format};
   if(source.fx)art.fx={...source.fx};
  }
  arts.splice(position,0,art);
  return {arts,active:position};
 }
 function open(duplicate){
  if(importing||busy||s.batch)return;
  const original=selected(),title=artName(original);
  const suggestion='Cópia de '+title.slice(0,44);
  let label=suggestion;
  for(let i=2;s.arts.some(a=>artName(a)===label);i++)label=suggestion+' '+i;
  modal(duplicate?'Duplicar arte':'Nome e posição da arte',
   '<form id="variantForm"><p id="variantInfo"></p>'+
   '<label>Nome da arte<input id="variantName" type="text" maxlength="60" autocomplete="off" required></label>'+
   (duplicate?'<label>Quantidade da nova arte<input id="variantCount" type="number" inputmode="numeric" value="1" min="1" max="10000" required></label>':'')+
   '<label>Posição na lista<select id="variantAt"></select></label>'+
   '<p role="status" id="variantNotice"></p><button class="primary" id="variantApply">'+
   (duplicate?'Criar cópia':'Salvar alterações')+'</button></form>');
  txt('variantInfo',duplicate?'A cópia mantém imagem, textos, códigos, medidas e efeitos. As edições ficam separadas.':'Mude o nome ou a ordem desta arte. A quantidade será preservada.');
  const field=$('variantName'),position=$('variantAt'),form=$('variantForm');
  field.value=duplicate?label:title.slice(0,60);
  const others=s.arts.filter((a,i)=>duplicate||i!==s.active);
  for(let i=0;i<=others.length;i++){
   const name=i===0?'Primeira':i===others.length?'Última':'Antes de '+artName(others[i]);
   position.add(new Option(i+1+' · '+name,i));
  }
  position.value=String(s.active+Number(duplicate));
  function preview(){
   const button=$('variantApply');
   button.disabled=true;
   try{
    if(original!==selected())throw Error('A arte mudou. Abra esta opção novamente.');
    const patch=change(s,{duplicate,label:field.value,qty:$('variantCount')?.valueAsNumber,position:+position.value});
    const g=layout({...s,...patch});
    if(g.error&&(duplicate||!L.error))throw Error(g.error);
    txt('variantNotice',g.error||g.total+' etiqueta'+(g.total===1?'':'s')+' em '+g.pages+' folha'+(g.pages===1?'':'s')+'.');
    button.disabled=false;return patch;
   }catch(err){txt('variantNotice',err.message)}
  }
  form.oninput=preview;
  form.onsubmit=e=>{
   e.preventDefault();
   const patch=preview();
   if(!patch)return;
   $('dialog').close();page=0;
   update(patch);
   changeMode(duplicate?'one':'sheet');
   notify(duplicate?'Cópia selecionada. Edite os textos em Camadas.':'Arte atualizada.');
  };
  preview();
 }
 function compare(p){
  const options=[];
  for(const orientation of [p.orientation,p.orientation==='portrait'?'landscape':'portrait']){
   for(const packing of ['auto','', 'rows','columns']){
    const grid=layout({...p,orientation,packing});
    if(grid.error)continue;
    const current=(p.packing||'')===packing&&p.orientation===orientation;
    const last=grid.cells(grid.pages-1);
    const used=last.reduce((max,c)=>Math.max(max,c.y+c.h),0);
    options.push({orientation,packing,current,pages:grid.pages,used,
     first:grid.cells(0),count:grid.per,w:grid.width,h:grid.height});
   }
  }
  return options.sort((a,b)=>a.pages-b.pages||a.used/a.h-b.used/b.h||Number(b.current)-Number(a.current));
 }
 function compareDialog(){
  if(!s.mixed)return;
  const options=compare(s);
  modal('Comparar encaixes','<div id="packing"><p id="packNote"></p><div id="packList"></div>'+
   '<p>As miniaturas mostram a primeira folha. O automático procura espaços livres ao lado das peças maiores. Preserva as medidas, a orientação das artes, as margens e as distâncias de corte.</p></div>');
  const saved=options.length&&!L.error?L.pages-options[0].pages:0;
  txt('packNote',!options.length?'Nenhuma opção cabe no papel. Revise o formato e as margens.':
   saved?'É possível economizar '+saved+' folha'+(saved===1?'':'s')+'. Escolha uma opção para aplicar.':
   'Escolha uma opção para conferir na prévia. Você pode desfazer a troca.');
  for(const option of options){
   const b=document.createElement('button');
   b.className='sheetOption';b.disabled=option.current;
   const title=option.packing==='auto'?'Automático':option.packing==='rows'?'Por altura':option.packing==='columns'?'Por largura':'Ordem da lista';
   const paper=option.orientation==='portrait'?'Retrato':'Paisagem';
   b.innerHTML='<canvas aria-hidden="true"></canvas><span><strong></strong><small></small></span><b></b>';
   b.querySelector('strong').textContent=title+' · '+paper;
   b.querySelector('small').textContent=option.pages+' folha'+(option.pages===1?'':'s')+' · '+option.count+' na primeira';
   b.querySelector('b').textContent=option.current?'Atual':'Usar';
   const canvas=b.querySelector('canvas'),ctx=canvas.getContext('2d'),k=112/Math.max(option.w,option.h);
   canvas.width=Math.round(option.w*k);canvas.height=Math.round(option.h*k);
   ctx.scale(k,k);
   if(s.mirror){ctx.translate(option.w,0);ctx.scale(-1,1)}
   for(const c of option.first){
    ctx.save();ctx.translate(c.x,c.y);outline(ctx,c);
    ctx.fillStyle=['#7855de','#2b9789','#ef9861','#879de8'][c.id%4];ctx.fill();ctx.restore();
   }
   b.onclick=()=>{
    $('dialog').close();page=0;
    update({packing:option.packing,orientation:option.orientation});
    changeMode('sheet');
   };
   $('packList').append(b);
  }
 }
 function init(){
  $('cloneArt').onclick=()=>open(true);
  $('nameArt').onclick=()=>open(false);
  $('packOpen').onclick=compareDialog;
  $('packAuto').onchange=e=>{
   if(!s.mixed)return;
   page=0;
   update({packing:e.target.checked?'auto':''});
   changeMode('sheet');
  };
 }
 return {init,hit,tap,change,compare};
})();
