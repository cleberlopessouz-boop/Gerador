'use strict';
// Uma série é uma lista comum. A biblioteca, o PDF e o PNG usam os mesmos registros.
const Series=(()=>{
 function integer(value,min,max){
  if(!/^\d{1,10}$/.test(String(value))||+value<min||+value>max)
   throw Error('Use números inteiros de '+min+' a '+max+'.');
  return Number(value);
 }
 function generate({start,end,digits=3,step=1,copies=1,prefix='',suffix=''}){
  const first=integer(start,0,999999999),last=integer(end,0,999999999);
  const delta=integer(step,1,999999999)*(first>last?-1:1);
  const qty=integer(copies,1,10000);
  const width=Math.max(integer(digits,1,10),/^0/.test(String(start))?String(start).length:1);
  const count=Math.floor((last-first)/delta)+1;
  if(count>1000)throw Error('Use até 1.000 números por série. Divida a sequência ou aumente o passo.');
  if(count*qty>10000)throw Error('Reduza as cópias para ficar em até 10.000 etiquetas.');
  const rows=Array.from({length:count},(_,i)=>({
   values:[prefix+String(first+i*delta).padStart(width,'0')+suffix],qty
  }));
  return Batch.validate({fields:['Número'],rows});
 }
 // Trabalhe sempre com o dia civil em UTC. Dias que começam ou terminam em
 // horário de verão continuam tendo uma posição na série.
 const dayMs=86400000;
 const weekdays=['domingo','segunda-feira','terça-feira','quarta-feira','quinta-feira','sexta-feira','sábado'];
 const two=n=>String(n).padStart(2,'0');
 function dateText(date){
  return two(date.getUTCDate())+'/'+two(date.getUTCMonth()+1)+'/'+String(date.getUTCFullYear()).padStart(4,'0');
 }
 function parseDate(value,label){
  const raw=String(value).trim().replace(/^(\d{2})(\d{2})(\d{4})$/,'$1/$2/$3');
  const match=/^(\d{2})\/(\d{2})\/(\d{4})$/.exec(raw);
  if(match&&Number(match[3])){
   const date=new Date(0);
   date.setUTCFullYear(+match[3],+match[2]-1,+match[1]);
   if(dateText(date)===raw)return date;
  }
  throw Error('Confira a data '+label+'. Use DD/MM/AAAA ou os oito algarismos da data.');
 }
 function generateDates({start,end,step=1,unit='days',weekday='',copies=1,prefix='',suffix=''}){
  const first=parseDate(start,'inicial'),last=parseDate(end,'final');
  const direction=first<=last?1:-1;
  if(!['days','weekdays','weeks','months'].includes(unit))throw Error('Escolha uma unidade para o intervalo.');
  if(!['','short','long'].includes(weekday))throw Error('Escolha como mostrar o dia da semana.');
  const every=integer(step,1,9999999),qty=integer(copies,1,10000);
  const date=new Date(first),rows=[];
  if(unit==='weekdays'){
   // Se a série começar no fim de semana, avance para a segunda (ou volte à sexta).
   while(date.getUTCDay()===0||date.getUTCDay()===6)date.setTime(+date+direction*dayMs);
  }
  while(direction*(last-date)>=0){
   if(rows.length>=1000)throw Error('Use até 1.000 datas por série. Divida a sequência ou aumente o passo.');
   if((rows.length+1)*qty>10000)throw Error('Reduza as cópias para ficar em até 10.000 etiquetas.');
   const day=date.getUTCDay(),name=weekdays[day];
   const text=weekday==='long'?name+' · ':weekday==='short'?name.slice(0,3)+'. · ':'';
   rows.push({values:[prefix+text+dateText(date)+suffix],qty});
   if(unit==='months'){
    // O dia vem sempre do início, inclusive depois do mês mais curto.
    const month=first.getUTCMonth()+direction*every*rows.length;
    date.setUTCFullYear(first.getUTCFullYear(),month+1,0);
    date.setUTCDate(Math.min(first.getUTCDate(),date.getUTCDate()));
   }else{
    const offset=direction>0?day-1:5-day;
    const days=unit==='weeks'?7*every:unit==='weekdays'?every+2*Math.floor((offset+every)/5):every;
    date.setTime(+date+direction*days*dayMs);
   }
  }
  if(!rows.length)throw Error('O intervalo não contém dias de segunda a sexta.');
  return Batch.validate({fields:['Data'],rows});
 }
 function makeArt(batch,grid,base=null,target='new'){
  const blank=Batch.makeArt(batch,null,grid);
  if(!base)return {...blank,file:batch.fields[0]==='Data'?'Datas':'Numeração'};
  const layers=base.layers.slice();
  if(target==='new'){
   if(layers.filter(l=>l.type!=='base').length>=16)throw Error('Escolha um texto existente ou libere uma camada.');
   layers.push(blank.layers[0]);
  }else{
   const layer=layers[target];
   if(layer?.type!=='text'||layer.hidden)throw Error('Selecione um texto visível.');
   layers[target]={...layer,text:blank.layers[0].text};
  }
  return {...base,layers,qty:blank.qty};
 }
 function open(){
  if(importing||busy||!ready())return notify('Aguarde o carregamento e tente novamente.');
  modal('Série de etiquetas',
   '<div class="seriesBox">'+
   '<div id="seriesKinds" class="segments" role="group" aria-label="Tipo de sequência">'+
    '<button id="seriesNumbers" class="active" aria-pressed="true">Números</button>'+
    '<button id="seriesDates" aria-pressed="false">Datas</button></div>'+
   '<p>A sequência será criada em um novo projeto.</p>'+
   '<div class="seriesFields" id="seriesNumberFields">'+
    '<label>Início<input id="seriesStart" inputmode="numeric" maxlength="10" value="1"></label>'+
    '<label>Fim<input id="seriesEnd" inputmode="numeric" maxlength="10" value="50"></label>'+
   '</div><div id="seriesDateFields" hidden>'+
    '<div class="seriesFields">'+
     '<label>Data inicial<input id="seriesDateStart" inputmode="numeric" maxlength="10" placeholder="DD/MM/AAAA"></label>'+
     '<label>Data final<input id="seriesDateEnd" inputmode="numeric" maxlength="10" placeholder="DD/MM/AAAA"></label>'+
    '</div><div class="seriesFields seriesInterval">'+
     '<label>Repetir a cada<input id="seriesDateStep" inputmode="numeric" maxlength="7" value="1"></label>'+
     '<label>Unidade<select id="seriesUnit"><option value="days">Dias</option><option value="weekdays">Segunda a sexta</option>'+
      '<option value="weeks">Semanas</option><option value="months">Meses</option></select></label>'+
    '</div><p id="seriesDateHelp"></p></div>'+
   '<div class="seriesFields">'+
    '<label id="seriesDigitsLabel">Dígitos mínimos<input id="seriesDigits" inputmode="numeric" maxlength="2" value="3"></label>'+
    '<label id="seriesDayLabel" hidden>Dia da semana<select id="seriesWeekday"><option value="">Ocultar</option>'+
     '<option value="short">Abreviado</option><option value="long">Por extenso</option></select></label>'+
    '<label><span id="seriesCopyLabel">Cópias por número</span><input id="seriesCopies" inputmode="numeric" maxlength="5" value="1"></label>'+
    '<label>Prefixo<input id="seriesPrefix" maxlength="40" placeholder="Ex. A-"></label>'+
    '<label>Sufixo<input id="seriesSuffix" maxlength="40" placeholder="Opcional"></label>'+
   '</div><label><span id="seriesTargetLabel">Onde inserir o número</span><select id="seriesTarget"></select></label>'+
   '<details id="seriesNumberInterval"><summary>Intervalo entre números</summary><label>Passo<input id="seriesStep" inputmode="numeric" maxlength="9" value="1"></label></details>'+
   '<div id="seriesSample"><canvas id="seriesCanvas" aria-label="Primeira etiqueta da série"></canvas>'+
    '<div><strong id="seriesValues"></strong><p id="seriesSummary" role="status"></p></div></div>'+
   '<p role="alert" id="seriesError" hidden></p><button class="primary" id="seriesCreate" disabled>Criar projeto numerado</button></div>');
  const pick=$('seriesTarget'),base=selected(),submit=$('seriesCreate'),error=$('seriesError');
  const sample=$('seriesSample'),canvas=$('seriesCanvas');
  const now=new Date(),today=Date.UTC(now.getFullYear(),now.getMonth(),now.getDate());
  $('seriesDateStart').value=dateText(new Date(today));
  $('seriesDateEnd').value=dateText(new Date(today+6*dayMs));
  for(const input of [$('seriesDateStart'),$('seriesDateEnd')]){
   input.onblur=()=>{input.value=input.value.replace(/^(\d{2})(\d{2})(\d{4})$/,'$1/$2/$3')};
  }
  const lastChoice=new Map();
  const copies=$('seriesCopies'),prefix=$('seriesPrefix'),suffix=$('seriesSuffix');
  let prepared,dates;
  function switchKind(useDates){
   if(dates===useDates)return;
   if(dates!==undefined)lastChoice.set(dates,{target:pick.value,copies:copies.value,prefix:prefix.value,suffix:suffix.value});
   dates=useDates;
   const saved=lastChoice.get(dates);
   copies.value=saved?.copies??'1';prefix.value=saved?.prefix??'';suffix.value=saved?.suffix??'';
   for(const id of ['seriesNumberFields','seriesNumberInterval','seriesDigitsLabel'])$(id).hidden=dates;
   $('seriesDateFields').hidden=$('seriesDayLabel').hidden=!dates;
   for(const button of [$('seriesNumbers'),$('seriesDates')]){
    const current=dates===(button===$('seriesDates'));
    button.classList.toggle('active',current);
    button.setAttribute('aria-pressed',String(current));
   }
   txt('seriesCopyLabel',dates?'Cópias por data':'Cópias por número');
   txt('seriesTargetLabel',dates?'Onde inserir a data':'Onde inserir o número');
   txt('seriesCreate',dates?'Criar projeto com datas':'Criar projeto numerado');
   const field=dates?'Data':'Número',token='{'+field+'}';
   pick.replaceChildren();
   pick.add(new Option('Etiqueta em branco','blank'));
   // Uma lista anterior só pode ser reutilizada quando usa o mesmo campo.
   const compatible=s.batch?.fields.length===1&&s.batch.fields[0]===field;
   if(!s.batch||compatible){
    if(!compatible)pick.add(new Option('Nova camada na arte selecionada','new'));
    let existing=false;
    for(let i=base.layers.length-1;i>=0;i--){
     const layer=base.layers[i];
     if(layer.type!=='text'||layer.hidden)continue;
     if(compatible&&!layer.text.includes(token))continue;
     pick.add(new Option('Substituir “'+layer.text.slice(0,45)+'”',String(i)));
     if(!existing&&layer.text.includes(token)){pick.value=String(i);existing=true}
    }
   }
   if(saved)pick.value=saved.target;
   refresh();
  }
  function refresh(){
   prepared=null;submit.disabled=true;
   try{
    const common={copies:copies.value,prefix:prefix.value,suffix:suffix.value};
    const unit=$('seriesUnit').value;
    txt('seriesDateHelp',unit==='weekdays'?'Pula sábados e domingos. Feriados em dias de semana entram na série.':
     unit==='months'?'Mantém o dia inicial ou usa o último dia do mês quando necessário.':
     'Digite DD/MM/AAAA ou 8 algarismos. Inverta as datas para contar para trás.');
    const batch=dates?generateDates({...common,start:$('seriesDateStart').value,end:$('seriesDateEnd').value,
     step:$('seriesDateStep').value,unit,weekday:$('seriesWeekday').value}):
     generate({...common,start:$('seriesStart').value,end:$('seriesEnd').value,
      digits:$('seriesDigits').value,step:$('seriesStep').value});
    const rows=batch.rows,first=rows[0].values[0],last=rows.at(-1).values[0];
    const use=pick.value!=='blank';
    const art=makeArt(batch,L,use?base:null,pick.value);
    const next={...s,...formatOf(s),mixed:false,arts:[art],batch,active:0,order:'group',bg:use?formatOf(s).bg:'#ffffff',
     name:('Série '+first+(rows.length>1?' a '+last:'')).slice(0,60)};
    const g=layout(next);
    if(g.error)throw Error(g.error);
    const q=360/Math.max(g.w,g.h);
    canvas.width=Math.round(g.w*q);canvas.height=Math.round(g.h*q);
    paintLabel(canvas,g,{...next,...Batch.forRow(art,batch,0,g)},use?getArt(art):surface(1,1));
    txt('seriesValues',rows.length>1?first+' → '+last:first);
    txt('seriesSummary',(dates?rows.length+(rows.length===1?' data · ':' datas · '):'')+
     g.total+(g.total===1?' etiqueta em ':' etiquetas em ')+g.pages+(g.pages===1?' folha':' folhas'));
    sample.hidden=false;error.hidden=true;prepared=next;submit.disabled=false;
   }catch(e){sample.hidden=true;error.hidden=false;error.textContent=e.message}
  }
  $('body').querySelector('.seriesBox').oninput=e=>{if(e.target.tagName!=='SELECT')refresh()};
  pick.onchange=$('seriesUnit').onchange=$('seriesWeekday').onchange=refresh;
  $('seriesNumbers').onclick=()=>switchKind(false);
  $('seriesDates').onclick=()=>switchKind(true);
  submit.onclick=async()=>{
   if(!prepared||submit.disabled)return;
   const dateSeries=dates;
   submit.disabled=true;
   try{
    if(!await Library.start(readSaved({matriz:3,project:prepared}))){submit.disabled=false;return}
    $('dialog').close();changeMode('sheet');
    notify('Série pronta. Ajuste o texto em Camadas ou altere os dados em Editar lista.');
    if(dateSeries)globalThis.GeradorUso?.acao('datas');
    else globalThis.GeradorUso?.acao('numeracao');
   }catch(e){error.hidden=false;error.textContent=e.message||'Revise a série e tente de novo.';submit.disabled=false}
  };
  switchKind(s.batch?.fields.length===1&&s.batch.fields[0]==='Data');
 }
 return {generate,generateDates,makeArt,open};
})();
