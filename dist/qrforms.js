'use strict';
// Formulários locais. O projeto continua guardando só o conteúdo padrão do QR.
const QRForms=(()=>{
 function single(value){
  const text=String(value??'').trim();
  if(/[\u0000-\u001f\u007f]/.test(text))throw Error('Cada campo deve ocupar uma linha.');
  return text;
 }
 function number(value){
  const text=single(value).replace(/[\s().-]/g,'');
  if(!/^\+[1-9]\d{6,14}$/.test(text))throw Error('Informe o telefone com + e código do país. Exemplo no Brasil: +55, DDD e número.');
  return text;
 }
 function email(value){
  const text=single(value);
  if(!/^[a-z0-9_+.-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(text)||text.includes('..')||/^\.|\.@|[@.]-|-(?:\.|$)/.test(text))
   throw Error('Confira o e-mail, incluindo o nome e o domínio.');
  return text;
 }
 function link(value){
  const text=single(value);
  if(!text||/\s|\\/.test(text))throw Error('Digite o endereço do site sem espaços.');
  let parsed;
  try{parsed=new URL(/^[a-z][a-z0-9+.-]*:/i.test(text)?text:'https://'+text)}catch{}
  if(!parsed||!['http:','https:'].includes(parsed.protocol)||parsed.username||parsed.password||!parsed.hostname)
   throw Error('Use um endereço http ou https sem dados de acesso.');
  return parsed.href;
 }
 const escape=text=>text.replace(/[\\;,]/g,c=>'\\'+c);
 // vCard 3.0. Limite cada linha dobrada a 75 octetos, sem partir um caractere.
 function fold(line){
  let width=0,result='';
  for(const c of line){
   const size=encodeURIComponent(c).replace(/%../g,'x').length;
   if(width+size>75){result+='\r\n ';width=1}
   result+=c;width+=size;
  }
  return result;
 }
 function format(kind,fields){
  const {phone,mail,subject,first,last,site}=fields;
  if(kind==='site')return link(site);
  if(kind==='phone')return 'tel:'+number(phone);
  if(kind==='email'){
   const title=single(subject);
   return 'mailto:'+email(mail).replaceAll('+','%2B')+(title?'?subject='+encodeURIComponent(title):'');
  }
  if(kind!=='contact')throw Error('Escolha um tipo de QR Code.');
  const given=escape(single(first)),family=escape(single(last));
  if(!given)throw Error('Informe o nome do contato.');
  if(!single(phone)&&!single(mail))throw Error('Inclua um telefone ou e-mail para o contato.');
  const lines=['BEGIN:VCARD','VERSION:3.0','N:'+family+';'+given+';;;','FN:'+given+(family?' '+family:'')];
  if(single(phone))lines.push('TEL;TYPE=CELL:'+number(phone));
  if(single(mail))lines.push('EMAIL;TYPE=INTERNET:'+email(mail));
  return [...lines,'END:VCARD'].map(fold).join('\r\n');
 }
 // Só reconstrói campos se produzir exatamente o mesmo conteúdo. Outros padrões ficam no texto livre.
 function read(text){
  let kind,fields;
  try{
   if(text.startsWith('BEGIN:VCARD\r\n')){
    const lines=text.replace(/\r\n /g,'').split('\r\n');
    const match=/^N:((?:\\.|[^;\\])*);((?:\\.|[^;\\])*);;;$/.exec(lines[2]);
    if(!match)throw Error();
    const unescape=s=>s.replace(/\\([\\;,])/g,'$1');
    const field=prefix=>lines.find(x=>x.startsWith(prefix))?.slice(prefix.length)||'';
    kind='contact';fields={first:unescape(match[2]),last:unescape(match[1]),phone:field('TEL;TYPE=CELL:'),mail:field('EMAIL;TYPE=INTERNET:')};
   }else if(text.startsWith('mailto:')){
    const [mail,subject='']=text.slice(7).split('?subject=');
    kind='email';fields={mail:decodeURIComponent(mail),subject:decodeURIComponent(subject)};
   }else if(text.startsWith('tel:')){kind='phone';fields={phone:text.slice(4)}}
   else if(/^https?:\/\//.test(text)){kind='site';fields={site:text}}
   if(kind&&format(kind,fields)===text)return {kind,fields};
  }catch{}
  return {kind:'text',fields:{}};
 }
 const fields={
  site:['Endereço do site','url','exemplo.com',500],
  first:['Nome do contato','text','Nome',60],
  last:['Sobrenome','text','Opcional',60],
  phone:['Telefone com código do país','tel','+55 (DDD) número',28],
  mail:['E-mail','email','nome@exemplo.com',120],
  subject:['Assunto do e-mail','text','Opcional',120]
 };
 const groups={text:[],site:['site'],contact:['first','last','phone','mail'],phone:['phone'],email:['mail','subject']};
 function mount(text,refresh){
  const view=read(text),root=$('qrFields'),select=$('qrFormat'),inputs={};
  select.value=view.kind;
  for(const [key,[title,mode,example,max]] of Object.entries(fields)){
   const label=document.createElement('label'),input=document.createElement('input');
   label.textContent=title;input.type='text';input.inputMode=mode;input.maxLength=max;
   input.autocomplete='off';input.spellcheck=false;input.placeholder=example;
   input.value=view.fields[key]||'';input.oninput=refresh;
   label.append(input);root.append(label);inputs[key]=input;
  }
  select.onchange=refresh;
  function sync(variable){
   $('qrTools').hidden=variable;
   const kind=select.value;
   for(const [key,input] of Object.entries(inputs))input.parentElement.hidden=!groups[kind].includes(key);
   const personal=['contact','phone','email'].includes(kind);
   $('qrNotice').hidden=!personal&&kind!=='site';
   txt('qrNotice',kind==='site'?'O endereço é gravado no QR sem abrir o site. O acesso ao link pode exigir internet.':
    (kind==='contact'?'Inclua telefone, e-mail ou ambos. ':'')+'Quem ler o QR terá acesso a esses dados. Confira antes de compartilhar.');
   return !variable&&kind!=='text';
  }
  function payload(){
   const data=Object.fromEntries(groups[select.value].map(key=>[key,inputs[key].value]));
   return format(select.value,data);
  }
  function focus(){(inputs[groups[select.value][0]]||$('codeValue')).focus()}
  function summary(){
   const content=groups[select.value].map(key=>inputs[key].value.trim()).filter(Boolean);
   if(select.value==='contact')return [inputs.first.value.trim(),inputs.last.value.trim()].filter(Boolean).join(' ')+
    ' · '+[inputs.phone.value,inputs.mail.value].filter(Boolean).join(' · ');
   return select.value==='site'?payload():content.join(' · ');
  }
  return {sync,payload,focus,summary};
 }
 return {format,read,mount};
})();
