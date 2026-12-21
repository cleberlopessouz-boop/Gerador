'use strict';
// A camada guarda apenas os dados. O desenho em módulos serve à tela, ao PDF, ao PNG e ao SVG.
const Codes=(()=>{
 const names={qr:'QR Code',code128:'Code 128',ean13:'EAN-13'};
 const inks={'#000000':'Preto','#0a2957':'Azul-marinho','#07513d':'Verde escuro','#422064':'Violeta','#591e2b':'Vinho'};
 const modes=Object.keys(names);
 function value(kind,text){
  if(typeof text!=='string'||!text.trim())throw Error('Informe o conteúdo do código.');
  if(kind==='qr'){
   if(!QRLabel.valid(text))throw Error('Use até 500 caracteres no QR Code.');
   try{encodeURI(text)}catch{throw Error('Confira a codificação do texto.')}
  }else if(kind==='ean13'){
   if(!/^\d{12,13}$/.test(text))throw Error('Use 12 dígitos ou 13 com o verificador no EAN-13.');
   let sum=0;
   for(let i=0;i<12;i++)sum+=(i%2?3:1)*Number(text[i]);
   const digit=(10-sum%10)%10;
   if(text.length===13&&Number(text[12])!==digit)throw Error('O último dígito do EAN-13 deveria ser '+digit+'. Confira o número.');
   return text.slice(0,12)+digit;
  }else if(kind==='code128'){
   if(!/^[ -~]{1,48}$/.test(text))throw Error('Use até 48 letras sem acento, números ou sinais ASCII no Code 128.');
  }else throw Error('Tipo de código desconhecido.');
  return text;
 }
 function validate(layer,props){
  const {kind,field,text}=layer,ink=layer.ink??'#000000';
  if(!modes.includes(kind)||typeof field!=='string'||field.length>40||/[{}\r\n\t]/.test(field)||
    (field&&(!field.trim()||text!==''))||typeof ink!=='string'||!Object.hasOwn(inks,ink))throw Error('Código inválido.');
  if(!field)value(kind,text);
  return {...props,file:names[kind],kind,text,field,ink:kind==='qr'?ink:'#000000'};
 }
 function checkRows(layer,batch){
  if(!layer.field){value(layer.kind,layer.text);return}
  const col=batch?.fields.indexOf(layer.field)??-1;
  if(col<0)throw Error('A coluna “'+layer.field+'” é usada por um código. Mantenha a coluna ou edite a camada antes de continuar.');
  batch.rows.forEach((row,i)=>{
   try{value(layer.kind,row.values[col])}
   catch(e){throw Error('Registro '+(i+1)+' · '+layer.field+'. '+e.message)}
  });
 }
 function validateProject(state){
  for(const art of state.arts)for(const l of art.layers)if(l.type==='code')checkRows(l,state.batch);
 }
 function forRow(layer,batch,row){
  if(!layer.field)return layer;
  return {...layer,text:row.values[batch.fields.indexOf(layer.field)]};
 }
 function remap(layer,prev,batch){
  if(!layer.field||batch.fields.includes(layer.field))return layer;
  const index=prev.fields.indexOf(layer.field);
  // Uma coluna removida não deve ser substituída silenciosamente por outra.
  if(index<0||prev.fields.length!==batch.fields.length)throw Error('O código usa “'+layer.field+'”. Mantenha a coluna ou altere a camada primeiro.');
  return {...layer,field:batch.fields[index]};
 }

 // Code 128, larguras alternadas de barra e espaço por símbolo. A parada tem sete faixas.
 const patterns=[
  '212222','222122','222221','121223','121322','131222','122213','122312','132212','221213',
  '221312','231212','112232','122132','122231','113222','123122','123221','223211','221132',
  '221231','213212','223112','312131','311222','321122','321221','312212','322112','322211',
  '212123','212321','232121','111323','131123','131321','112313','132113','132311','211313',
  '231113','231311','112133','112331','132131','113123','113321','133121','313121','211331',
  '231131','213113','213311','213131','311123','311321','331121','312113','312311','332111',
  '314111','221411','431111','111224','111422','121124','121421','141122','141221','112214',
  '112412','122114','122411','142112','142211','241211','221114','413111','241112','134111',
  '111242','121142','121241','114212','124112','124211','411212','421112','421211','212141',
  '214121','412121','111143','111341','131141','114113','114311','411113','411311','113141',
  '114131','311141','411131','211412','211214','211232','2331112'
 ];
 function symbols128(text){
  const paired=/^(?:\d\d)+$/.test(text),start=paired?105:104;
  const codes=paired?text.match(/../g).map(Number):Array.from(text,c=>c.charCodeAt(0)-32);
  const check=codes.reduce((sum,c,i)=>sum+(i+1)*c,start)%103;
  return [start,...codes,check,106];
 }
 function code128(text){
  const bars=[];
  let x=10;
  for(const code of symbols128(text)){
   const pattern=patterns[code];
   for(let i=0;i<pattern.length;i++){
    const w=+pattern[i];
    if(i%2===0)bars.push([x,1,w]);
    x+=w;
   }
  }
  const w=x+10,h=Math.round(w*.38);
  const font=Math.min(11,w*.102,(w-10)/(text.length*.72));
  const b=h-font*1.15-2;
  return {w,h,bars:bars.map(bar=>[...bar,b]),labels:[[text,w/2,h-font*.6-1,font]]};
 }
 const left=['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011'];
 const right=left.map(bits=>bits.replace(/[01]/g,c=>c==='1'?'0':'1'));
 const even=right.map(bits=>[...bits].reverse().join(''));
 const parity=['LLLLLL','LLGLGG','LLGGLG','LLGGGL','LGLLGG','LGGLLG','LGGGLL','LGLGLG','LGLGGL','LGGLGL'];
 function ean13(text){
  let bits='101';
  const labels=[[text[0],5,78,10]];
  for(let i=1;i<=6;i++){
   bits+=(parity[text[0]][i-1]==='L'?left:even)[text[i]];
   labels.push([text[i],17.5+(i-1)*7,78,10]);
  }
  bits+='01010';
  for(let i=7;i<=12;i++){
   bits+=right[text[i]];
   labels.push([text[i],64.5+(i-7)*7,78,10]);
  }
  bits+='101';
  const bars=[];
  for(const m of bits.matchAll(/1+/g)){
   const x=m.index,guard=x<3||x>=92||(x>=45&&x<50);
   bars.push([x+11,1,m[0].length,guard?74:69]);
  }
  return {w:113,h:85,bars,labels};
 }
 // A matriz depende do modo e do comprimento. Reaproveite a medida ao revisar a lista.
 const sizes=new Map(),cache=new Map();
 function qrSizeKey(text){
  if(/^\d+$/.test(text))return 'n'+text.length;
  if(/^[A-Z0-9 $%*+./:-]+$/.test(text))return 'a'+text.length;
  return 'b'+encodeURI(text).replace(/%[a-f0-9]{2}/gi,'_').length;
 }
 function matrix(text){
  const {size,data}=encodeQR(text,{border:4,ecc:'M',boostEcc:true});
  sizes.set(qrSizeKey(text),size);
  const bars=[];
  data.forEach((row,y)=>{
   for(let x=0;x<size;){
    if(!row[x]){x++;continue}
    const first=x++;
    while(row[x])x++;
    bars.push([first,y,x-first,1]);
   }
  });
  return {w:size,h:size,bars,labels:[]};
 }
 function drawing(l){
  const text=value(l.kind,l.text);
  const key=l.kind+':'+text;
  if(cache.has(key))return cache.get(key);
  const d=l.kind==='qr'?matrix(text):l.kind==='code128'?code128(text):ean13(text);
  if(cache.size>=6)cache.delete(cache.keys().next().value);
  cache.set(key,d);
  return d;
 }
 function height(l){
  if(l.kind==='qr')return l.size;
  if(l.kind==='ean13')return l.size*85/113;
  if(!l.text)return l.size*.38;
  const d=drawing(l);
  return l.size*d.h/d.w;
 }
 function paint(ctx,l){
  const d=drawing(l),factor=l.size/d.w;
  ctx.save();
  ctx.scale(factor,factor);
  ctx.translate(-d.w/2,-d.h/2);
  ctx.fillStyle='#fff';ctx.fillRect(0,0,d.w,d.h);
  ctx.fillStyle=l.ink||'#000000';
  ctx.beginPath();
  for(const bar of d.bars)ctx.rect(...bar);
  ctx.fill();
  ctx.textBaseline='middle';ctx.textAlign='center';
  for(const [text,x,y,font] of d.labels){
   ctx.font=font+'px monospace';
   ctx.fillText(text,x,y);
  }
  ctx.restore();
 }
 const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
 function svg(l){
  const d=drawing(l),factor=l.size/d.w;
  const path=d.bars.map(([x,y,w,h])=>'M'+x+' '+y+'h'+w+'v'+h+'h-'+w+'Z').join('');
  const texts=d.labels.map(([str,x,y,f])=>'<text x="'+x+'" y="'+y+'" font-family="monospace" font-size="'+f+'" text-anchor="middle" dominant-baseline="central" xml:space="preserve">'+escape(str)+'</text>').join('');
  const ink=Object.hasOwn(inks,l.ink)?l.ink:'#000000';
  return '<g transform="scale('+factor+') translate('+(-d.w/2)+' '+(-d.h/2)+')" fill="'+ink+'"><rect width="'+d.w+'" height="'+d.h+'" fill="#fff"/><path d="'+path+'"/>'+texts+'</g>';
 }
 function warning(l,g,margin=0,factor=1){
  let near=false;
  const angle=l.angle*Math.PI/180,cos=Math.cos(angle),sin=Math.sin(angle);
  const h=height(l);
  for(const dx of [-l.size/2,l.size/2])for(const dy of [-h/2,h/2]){
   const x=Math.abs(l.x+dx*cos-dy*sin),y=Math.abs(l.y+dy*cos+dx*sin);
   if(margin&&outsideLabel(g,x*factor,y*factor,margin))near=true;
   if(outsideLabel(g,x,y))return 'A margem branca sai da etiqueta. Centralize ou reduza o código.';
  }
  const modules=l.kind==='qr'?(sizes.get(qrSizeKey(l.text))||drawing(l).w):drawing(l).w;
  const min=modules*(l.kind==='qr'?.35:l.kind==='ean13'?.264:.25);
  const warnings=[];
  if(near)warnings.push('A margem branca do código ultrapassa a área segura. Mova o código para o centro.');
  if(l.size*factor<min)warnings.push('A leitura pode ficar difícil. Tente uma largura de pelo menos '+(Math.ceil(min*10/factor)/10).toLocaleString('pt-BR')+' mm'+(factor<1?' ou diminua a borda da figurinha':'')+'.');
  return warnings.join(' ');
 }
 function hint(l,g){
  const layer=l.field?forRow(l,s.batch,s.batch.rows[Batch.index]||s.batch.rows[0]):l;
  const prefix=l.field?'Coluna “'+l.field+'” · ':'';
  return prefix+(warning(layer,g,s.safe,stickerScale(g,selected().sticker))||'Preserve a margem branca e teste a leitura na impressão a 100%.');
 }
 function create(kind,g,text='',field='',ink='#000000'){
  const ratio=kind==='qr'?1:kind==='ean13'?85/113:.38;
  let w=.91*Math.min(g.w,g.h/ratio);
  if(g.shape==='circle')w=.94/Math.hypot(1/g.w,ratio/g.h);
  if(g.radius>0&&g.shape==='rect'){
   // Teste os cantos arredondados sem deslocar o centro.
   const r=g.radius;
   while(Math.hypot(Math.max(0,w/2-g.w/2+r),Math.max(0,w*ratio/2-g.h/2+r))>r)w*=.98;
  }
  return {type:'code',kind,text:field?'':text,field,ink:kind==='qr'?ink:'#000000',file:names[kind],
   hidden:false,x:0,y:0,angle:0,size:+w.toFixed(2)};
 }

 function open(start,layer,{add,patch,current}){
  const qr=start==='qr',target=selected();
  modal((layer?'Editar ':'Inserir ')+(qr?'QR Code':'código de barras'),
   '<form id="codeForm"><label id="codeTypeRow">Formato<select id="codeType">'+
    '<option value="code128">Code 128</option><option value="ean13">EAN-13</option></select></label>'+
   '<label id="codeSource">Conteúdo<select id="codeField"><option value="">Mesmo valor em todas as cópias</option></select></label>'+
   (qr?'<div id="qrTools"><label>Tipo de QR Code<select id="qrFormat">'+
    '<option value="text">Texto ou link</option><option value="site">Site</option><option value="contact">Contato (vCard)</option>'+
    '<option value="phone">Telefone</option><option value="email">E-mail</option></select></label>'+
    '<div id="qrFields"></div><p id="qrNotice" hidden></p></div>':'')+
   '<label id="codeTextRow"><span id="codePrompt"></span><textarea id="codeValue" rows="2" spellcheck="false" autocapitalize="off" autocorrect="off"></textarea></label>'+
   '<fieldset id="codeInks"><legend>Cor do QR Code</legend></fieldset>'+
   '<div id="codeSample" hidden><canvas id="codePreview" role="img" aria-label="Prévia do código"></canvas><small id="codeLabel"></small></div>'+
   '<p id="codeStatus" role="status"></p><button type="button" class="outline" id="codePNG" hidden>Baixar só o código em PNG</button>'+
   '<button type="submit" class="primary" id="codeSave" disabled>'+
   (layer?'Salvar':'Inserir')+(qr?' QR Code':' código de barras')+'</button></form>');
  const type=$('codeType'),field=$('codeField'),input=$('codeValue'),status=$('codeStatus'),submit=$('codeSave');
  const canvas=$('codePreview'),box=$('codeSample');
  $('codeTypeRow').hidden=qr;
  if(!qr)type.value=start;
  $('codeInks').hidden=!qr;
  $('codeSource').hidden=!s.batch;
  s.batch?.fields.forEach(f=>field.add(new Option('Coluna · '+f,f)));
  field.value=layer?.field||'';
  const source=layer?.qrText||layer?.text||'';
  input.value=source;
  const original=input.value,forms=qr?QRForms.mount(source,refresh):null;
  const png=$('codePNG');
  let ink=layer?.ink||'#000000',prepared;
  const palette=[];
  for(const [color,name] of Object.entries(inks)){
   const b=document.createElement('button');
   b.type='button';b.title=name;b.setAttribute('aria-label',name);
   b.style.backgroundColor=color;
   b.onclick=()=>{ink=color;refresh()};
   palette.push([b,color]);$('codeInks').append(b);
  }
  function refresh(){
   prepared=null;submit.disabled=true;box.hidden=png.hidden=true;
   const kind=qr?'qr':type.value,ean=kind==='ean13';
   const prompt=qr?'Texto ou link':ean?'12 dígitos ou 13 com verificador':'Até 48 caracteres sem acentos';
   txt('codePrompt',prompt);
   const structured=forms?.sync(!!field.value);
   $('codeTextRow').hidden=!!field.value||!!structured;
   input.placeholder=qr?'https://exemplo.com':ean?'789123456789':'ETIQUETA-001';
   input.inputMode=ean?'numeric':'text';
   for(const [b,color] of palette)b.setAttribute('aria-pressed',String(color===ink));
   if(!field.value&&!structured&&!input.value.trim()){
    status.textContent=qr?'Digite até 500 caracteres. O código é gerado neste aparelho.':
     ean?'Com 12 dígitos, o Gerador calcula o último. Com 13, ele confere o verificador.':'Use letras, números e sinais ASCII. As maiúsculas e minúsculas são preservadas.';
    return;
   }
   try{
    const raw=input.value===original?source:input.value;
    const code=create(kind,L,structured?forms.payload():raw.trim(),field.value,ink);
    if(layer)for(const k of ['x','y','size','angle','hidden'])code[k]=layer[k];
    checkRows(code,s.batch);
    const example=code.field?forRow(code,s.batch,s.batch.rows[Batch.index]||s.batch.rows[0]):code;
    const d=drawing(example),scale=Math.max(1,Math.ceil(480/d.w));
    canvas.width=d.w*scale;canvas.height=d.h*scale;
    const ctx=canvas.getContext('2d');
    ctx.translate(canvas.width/2,canvas.height/2);
    ctx.scale(canvas.width/example.size,canvas.width/example.size);
    paint(ctx,example);
    const codeLabel=structured?forms.summary():value(kind,example.text);
    txt('codeLabel',(code.field?'Registro '+(Batch.index+1)+' · ':'')+codeLabel.slice(0,90)+(codeLabel.length>90?'…':''));
    status.textContent=(code.field?'Valor próprio em cada registro. ':'')+(warning(example,L,s.safe,stickerScale(L,target.sticker))||'Teste a leitura na etiqueta impressa.');
    submit.disabled=box.hidden=png.hidden=false;prepared=code;
   }catch(e){status.textContent=e.message}
  }
  type.onchange=field.onchange=input.oninput=refresh;
  function used(){
   if(qr)globalThis.GeradorUso?.acao('qr');
   else globalThis.GeradorUso?.acao('barras');
  }
  refresh();
  if(!field.value&&matchMedia('(pointer:fine)').matches){if(forms)forms.focus();else input.focus()}
  png.onclick=()=>{
   if(!prepared||png.disabled)return;
   const example=prepared.field?forRow(prepared,s.batch,s.batch.rows[Batch.index]||s.batch.rows[0]):prepared;
   const d=drawing(example),scale=Math.ceil(1024/d.w),w=d.w*scale,h=Math.ceil(d.h*scale);
   const image=surface(w,h),ctx=image.getContext('2d'),ticket=LastExport.session();
   ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);
   ctx.translate(w/2,d.h*scale/2);
   paint(ctx,{...example,size:w});
   png.disabled=true;
   image.toBlob(blob=>{
    image.width=image.height=1;png.disabled=false;
    if(!png.isConnected||!$('dialog').open)return;
    if(!blob){status.textContent='Não foi possível gerar o PNG. Tente novamente.';return}
    download(blob,'Gerador-'+example.kind+(example.field?'-'+(Batch.index+1):'')+'.png',ticket);
    used();
    status.textContent='PNG baixado com margem branca. Teste a leitura antes de imprimir.';
   },'image/png');
  };
  $('codeForm').onsubmit=e=>{
   e.preventDefault();
   if(!prepared||submit.disabled)return;
   if(selected()!==target||tab!=='layers'||(layer&&current()!==layer)){
    $('dialog').close();return notify('A arte mudou. Abra o código novamente.');
   }
   $('dialog').close();
   if(layer){
    patch(layer.qrText?{...prepared,src:undefined,qrText:undefined}:prepared);
    if(current()!==layer)used();
   }else if(add(prepared))used();
  };
 }
 return {open,create,validate,validateProject,forRow,remap,paint,svg,warning,hint,height,drawing,value,symbols128};
})();
