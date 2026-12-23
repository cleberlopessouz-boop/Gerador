'use strict';
// Os kits antigos já contêm o nome e a idade em camadas de texto independentes.
// Reconheça apenas pares inequívocos. Nunca substitua o fundo ao personalizar.
const PartyEdit=(()=>{
 const pieces=['Topo de bolo.png','Adesivo.png','Tag de lembrança.png'];
 // Medidas de referência das peças geradas por Templates.partyParts.
 const models=[
  {w:100,h:100,title:[73,14],age:[29,8]},
  {w:38,h:38,title:[27.74,5.32],age:[11.02,3.04]},
  {w:55,h:32,title:[30,5.8],age:[29,2.95]}
 ];
 function identify(art,index){
  const piece=pieces.indexOf(art.file);
  if(piece<0)return;
  const ages=[],names=[];
  art.layers.forEach((layer,i)=>{
   if(layer.type!=='text'||layer.arc!=='straight')return;
   const match=/^([1-9]\d{0,2}) (ano|anos|mês|meses)$/.exec(layer.text);
   if(layer.font==='Fredoka'&&layer.text.trim()&&!layer.hidden)names.push(i);
   else if(match&&+match[1]<=120)ages.push({i,value:+match[1],months:match[2][0]==='m',hidden:layer.hidden});
  });
  if(ages.length!==1||names.length!==1)return;
  return {index,piece,age:ages[0],title:names[0],name:art.layers[names[0]].text};
 }
 const items=p=>p.batch?[]:p.arts.map(identify).filter(Boolean);
 const wording=Templates.ageLabel;
 function resize(layer,text,[maxWidth,standard],scale,measure){
  if(text===layer.text)return layer;
  if(layer.locked)return {...layer,text};
  const fit=str=>Math.min(standard,maxWidth/Math.max(.01,measure(layer,str)));
  const scaled=value=>+Math.max(.1,value*scale).toFixed(2);
  // GrowArt amplia uma medida já arredondada. Reconheça também essa medida
  // automática para recuperar o tamanho ao encurtar um nome comprido.
  const previous=fit(layer.text);
  const auto=Math.abs(scaled(previous)-layer.size)<.011||scaled(+previous.toFixed(2))===layer.size;
  const next=scaled(fit(text));
  const size=auto?next:Math.min(layer.size,next);
  return {...layer,text,size};
 }
 function change(source,options,selected,measure){
  const name=options.name.trim();
  if(!name||name.length>28||/[\r\n]/.test(name))throw Error('Digite um nome de até 28 caracteres.');
  const targets=items(source);
  const arts=source.arts.slice(),changed=[];
  for(const {index,piece,title,age} of targets){
   if(!selected.has(index))continue;
   const art=arts[index],layers=art.layers.slice(),old=layers[age.i];
   const model=models[piece],f=formatOf(source,art);
   const scale=Math.min(f.w/model.w,(f.shape==='circle'?f.w:f.h)/model.h);
   layers[title]=resize(layers[title],name,model.title,scale,measure);
   if(options.hide){
    if(!old.hidden)layers[age.i]={...old,hidden:true};
   }else{
    const text=wording(options.age,options.months);
    const next=resize(old,text,model.age,scale,measure);
    layers[age.i]=next.hidden?{...next,hidden:false}:next;
   }
   if(layers[title]===art.layers[title]&&layers[age.i]===old)continue;
   arts[index]={...art,layers};changed.push(index);
  }
  const patch={arts};
  const all=targets.length===arts.length&&targets.every(row=>selected.has(row.index));
  if(all&&targets.every(row=>source.name==='Kit de festa · '+row.name))patch.name='Kit de festa · '+name;
  return {patch,changed};
 }
 function open(){
  if(importing||busy||!ready())return;
  const source=s,rows=items(source);
  if(!rows.length)return;
  const current=rows.find(item=>item.index===s.active)||rows[0];
  modal('Personalizar kit','<div class="kitEdit">'+
   '<label>Nome no kit<input id="keName" maxlength="28" autocomplete="off"></label>'+
   '<div class="keAge"><label>Idade no kit<input id="keAge" inputmode="numeric" maxlength="3"></label>'+
   '<label>Mostrar idade<select id="keUnit"><option value="years">Em anos</option><option value="months">Em meses</option><option value="hide">Sem idade</option></select></label></div>'+
   '<p>Marque as peças que deseja alterar. O tamanho do texto se adapta ao espaço do modelo.</p>'+
   '<div id="kePieces"></div><p id="keInfo" role="status"></p><button class="primary" id="keApply">Aplicar ao kit</button></div>');
  const name=$('keName'),age=$('keAge'),unit=$('keUnit'),apply=$('keApply'),panel=$('kePieces');
  name.value=current.name;age.value=current.age.value;
  unit.value=current.age.hidden?'hide':current.age.months?'months':'years';
  const ctx=surface(1,1).getContext('2d');
  const measure=(layer,str)=>{
   ctx.font=(layer.bold?'700':'400')+' 100px '+(layer.font||'DM')+',Arial,sans-serif';
   return ctx.measureText(str).width/100;
  };
  const selected=new Set(),cards=[];
  for(const row of rows){
   const {index}=row,art=source.arts[index];
   const card=document.createElement('label');
   card.innerHTML='<input type="checkbox"><canvas aria-hidden="true"></canvas><span><strong></strong><small></small></span>';
   const [check,canvas,body]=card.children;
   const label=artName(art);
   const opt=row.name===current.name&&row.age.value===current.age.value&&
    row.age.months===current.age.months&&row.age.hidden===current.age.hidden;
   if(opt)selected.add(index);
   check.checked=opt;
   check.setAttribute('aria-label','Incluir '+label+' no ajuste');
   body.firstChild.textContent=label+' × '+art.qty;
   body.lastChild.textContent='Antes · '+row.name+(row.age.hidden?'':' · '+art.layers[row.age.i].text);
   check.onchange=()=>{if(check.checked)selected.add(index);else selected.delete(index);refresh()};
   cards.push({row,canvas,card,base:getArt(art)});
   panel.append(card);
  }
  let plan,timer;
  function refresh(){
   clearTimeout(timer);plan=null;apply.disabled=true;
   if(!panel.isConnected||source!==s)return;
   age.disabled=unit.value==='hide';
   try{
    const next=change(source,{name:name.value,age:/^\d+$/.test(age.value)?+age.value:NaN,
     months:unit.value==='months',hide:age.disabled},selected,measure);
    let risk=false;
    for(const {row,canvas,card,base} of cards){
     const {index}=row;
     const art=next.patch.arts[index],grid=tileGrid(source,L,index),ratio=230/Math.max(grid.w,grid.h);
     canvas.width=Math.max(1,Math.round(grid.w*ratio));canvas.height=Math.max(1,Math.round(grid.h*ratio));
     paintLabel(canvas,grid,{...source,...formatOf(source,art),...art},base);
     card.classList.toggle('keChosen',selected.has(index));
     if(next.changed.includes(index)){
      const margin=(source.safe||Math.min(1,Math.min(grid.w,grid.h)*.04))+(source.guide?source.line:0);
      risk||=[art.layers[row.title],art.layers[row.age.i]].some(l=>!l.hidden&&
       (l.size<1.5||Layers.fitRisk(l,grid,images,margin,stickerScale(grid,art.sticker))));
     }
    }
    const count=next.changed.length;
    const result=!selected.size?'Marque uma peça para editar.':!count?'Mude o nome ou a idade para aplicar.':
     count+(count===1?' peça será atualizada.':' peças serão atualizadas.')+(risk?' Confira o tamanho e a distância do texto até o corte.':'');
    txt('keInfo',result+(rows.length<source.arts.length?' As demais artes ficam intactas.':''));
    apply.disabled=!count;plan=next;
   }catch(e){txt('keInfo',e.message||'Confira o nome e a idade.')}
  }
  function schedule(){apply.disabled=true;clearTimeout(timer);timer=setTimeout(refresh,100)}
  name.oninput=age.oninput=schedule;unit.onchange=refresh;
  apply.onclick=()=>{
   refresh();
   if(!plan?.changed.length||apply.disabled)return;
   $('dialog').close();
   update(plan.patch);
   notify('Kit personalizado. Use Desfazer para voltar.');
  };
  refresh();name.focus({preventScroll:true});name.select();
  fontsLoaded.then(()=>{if(panel.isConnected&&$('dialog').open)refresh()});
 }
 return {open,items,change,wording};
})();
