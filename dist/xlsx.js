'use strict';
// Leitor local de .xlsx. Lê somente as partes da pasta de trabalho usadas pela aba escolhida.
// Fórmulas nunca são executadas. Uma fórmula precisa ter um resultado salvo pelo Excel.
const Workbook=(()=>{
 const maxFile=2000000,maxPart=6000000;
 const bad=()=>{throw Error('Não foi possível ler esta pasta de trabalho. Salve como .xlsx sem senha ou exporte como CSV.')};
 const tooBig=()=>{throw Error('A aba é muito grande. Copie os dados para uma planilha menor ou use CSV.')};
 const decode=bytes=>new TextDecoder('utf-8',{fatal:true}).decode(bytes);
 const crcTable=Uint32Array.from({length:256},(_,i)=>{
  for(let j=0;j<8;j++)i=(i>>>1)^((i&1)?0xedb88320:0);
  return i;
 });
 function crc32(bytes){
  let crc=0xffffffff;
  for(const b of bytes)crc=(crc>>>8)^crcTable[(crc^b)&255];
  return (crc^0xffffffff)>>>0;
 }
 async function unzip(bytes,size){
  let ds;
  try{ds=new DecompressionStream('deflate-raw')}
  catch{throw Error('Este navegador não abre Excel compactado. Cole as células ou exporte como CSV.')}
  const reader=new Blob([bytes]).stream().pipeThrough(ds).getReader();
  const out=new Uint8Array(size);
  let written=0;
  try{
   while(true){
    const {value,done}=await reader.read();
    if(done)break;
    if(written+value.length>size){await reader.cancel();bad()}
    out.set(value,written);written+=value.length;
   }
  }catch{bad()}
  if(written!==size)bad();
  return out;
 }
 function archive(buffer){
  const bytes=new Uint8Array(buffer),n=bytes.length;
  if(n>maxFile)throw Error('Use um arquivo .xlsx de até 2 MB.');
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const u16=i=>view.getUint16(i,true),u32=i=>view.getUint32(i,true);
  let end=n-22;
  while(end>=Math.max(0,n-65557)&&(u32(end)!==0x06054b50||end+22+u16(end+20)!==n))end--;
  if(end<Math.max(0,n-65557)||u16(end+4)||u16(end+6))bad();
  const count=u16(end+10);
  let pos=u32(end+16);
  if(count>600||pos+u32(end+12)!==end)bad();
  const files=new Map();
  for(let i=0;i<count;i++){
   if(pos+46>end||u32(pos)!==0x02014b50||u16(pos+8)&1)bad();
   const len=u16(pos+28),next=pos+46+len+u16(pos+30)+u16(pos+32);
   if(next>end)bad();
   const name=decode(bytes.subarray(pos+46,pos+46+len));
   const method=u16(pos+10),crc=u32(pos+16),compressed=u32(pos+20),size=u32(pos+24),offset=u32(pos+42);
   if(files.has(name)||offset+30>pos||u32(offset)!==0x04034b50||method!==u16(offset+8))bad();
   const start=offset+30+u16(offset+26)+u16(offset+28);
   if(start+compressed>pos)bad();
   files.set(name,{method,crc,size,start,compressed});
   pos=next;
  }
  if(pos!==end)bad();
  return async(name,optional=false)=>{
   const item=files.get(name);
   if(!item){if(optional)return '';bad()}
   const {size,method,crc,start,compressed}=item;
   if(size>maxPart)tooBig();
   const part=bytes.subarray(start,start+compressed);
   const raw=method===0?part:method===8?await unzip(part,size):bad();
   if(raw.length!==size||crc32(raw)!==crc)bad();
   return decode(raw);
  };
 }
 function parse(xml){
  if(!xml)return null;
  if(/<!DOCTYPE|<!ENTITY/i.test(xml))bad();
  const doc=new DOMParser().parseFromString(xml,'application/xml');
  if(!doc.documentElement||doc.getElementsByTagName('parsererror').length)bad();
  return doc;
 }
 const all=(node,tag)=>node?Array.from(node.getElementsByTagNameNS('*',tag)):[];
 const first=(node,tag)=>node?.getElementsByTagNameNS('*',tag)[0];
 const rich=node=>all(node,'t').filter(t=>t.parentNode.localName!=='rPh').map(t=>t.textContent).join('');
 function styles(doc){
  const custom=new Map(all(doc,'numFmt').map(el=>[el.getAttribute('numFmtId'),el.getAttribute('formatCode')||'']));
  return all(first(doc,'cellXfs'),'xf').map(xf=>{
   const id=xf.getAttribute('numFmtId');
   if([14,15,16,17,22].includes(+id))return 'date';
   const code=(custom.get(id)||'').split(';')[0].replace(/"[^"]*"|\[[^\]]*\]|\\./g,'');
   if(/^[0]{2,30}$/.test(code))return code;
   return /(yy|dd)/i.test(code)?'date':'';
  });
 }
 function format(number,style,date1904){
  if(style==='date'&&number&&Number.isFinite(+number)){
   const serial=Math.floor(+number);
   if(!date1904&&serial===60)return '29/02/1900';
   const t=Date.UTC(date1904?1904:1899,date1904?0:11,date1904?1:serial<60?31:30)+serial*86400000;
   const d=new Date(t);
   if(!Number.isFinite(d.getTime()))bad();
   return [d.getUTCDate(),d.getUTCMonth()+1,d.getUTCFullYear()].map(n=>String(n).padStart(2,'0')).join('/');
  }
  if(style&&/^0+$/.test(style)&&/^\d+(\.0+)?$/.test(number))return number.split('.')[0].padStart(style.length,'0');
  if(/^\d+\.0+$/.test(number))return number.split('.')[0];
  if(/^\d+(\.\d+)?e\+?\d+$/i.test(number)&&Number.isSafeInteger(+number))return String(+number);
  return number;
 }
 function table(doc,strings,formats,date1904){
  const result=[];
  let width=0,cost=0;
  for(const row of all(first(doc,'sheetData'),'row')){
   const values=[];
   let nextCol=0;
   for(const cell of all(row,'c')){
    const ref=cell.getAttribute('r')||'';
    const kind=cell.getAttribute('t'),v=first(cell,'v');
    // Alguns editores escrevem <v/> ao salvar uma fórmula ainda não calculada.
    const missing=!v||(!v.textContent.trim()&&kind!=='str');
    if(kind==='e'||(missing&&first(cell,'f')))throw Error('A célula '+ref+' não tem resultado salvo. Cole os valores no Excel antes de importar.');
    let text=v?.textContent||'';
    if(kind==='inlineStr')text=rich(first(cell,'is'));
    else if(kind==='s'){
     if(!/^\d+$/.test(text)||!(+text<strings.length))bad();
     text=strings[+text];
    }else if(kind==='b'&&text)text=text==='1'?'Verdadeiro':'Falso';
    else if(!kind||kind==='n')text=format(text,formats[+(cell.getAttribute('s')||0)],date1904);
    let col=nextCol;
    if(ref){
     const letters=/^([A-Z]{1,3})[1-9]\d*$/.exec(ref)?.[1];
     if(!letters)bad();
     col=0;
     for(const letter of letters)col=col*26+letter.charCodeAt(0)-64;
     col--;
    }
    nextCol=col+1;
    if(!text.trim())continue;
    if(col>=80)throw Error('Mantenha até 80 colunas na planilha.');
    if(values[col]!==undefined)bad();
    cost+=text.length+3;
    if(cost>maxFile)tooBig();
    values[col]=text;
   }
   if(!values.length)continue;
   width=Math.max(width,values.length);
   result.push(values);
   if(result.length>1001)throw Error('Divida a lista em arquivos de até 1.000 registros.');
  }
  if(!result.length)throw Error('A aba selecionada está vazia.');
  const csv=result.map(row=>Array.from({length:width},(_,i)=>'"'+(row[i]||'').replaceAll('"','""')+'"').join(';')).join('\n');
  if(csv.length>maxFile)tooBig();
  return csv;
 }
 async function open(buffer){
  const read=archive(buffer);
  const workbook=parse(await read('xl/workbook.xml')),rels=parse(await read('xl/_rels/workbook.xml.rels'));
  const date1904=/^(1|true)$/.test(first(workbook,'workbookPr')?.getAttribute('date1904'));
  const paths=new Map();
  for(const rel of all(rels,'Relationship')){
   if(rel.getAttribute('TargetMode')==='External'||!rel.getAttribute('Type')?.endsWith('/worksheet'))continue;
   const target=rel.getAttribute('Target')||'';
   const path=target.startsWith('/')?target.slice(1):'xl/'+target.replace(/^\.\//,'');
   if(/^xl\/worksheets\/[^/\\]+\.xml$/.test(path))paths.set(rel.getAttribute('Id'),path);
  }
  const sheets=[];
  for(const el of all(workbook,'sheet')){
   if(/hidden/i.test(el.getAttribute('state')))continue;
   const id=Array.from(el.attributes).find(a=>a.localName==='id')?.value;
   if(paths.has(id))sheets.push({name:el.getAttribute('name')||'Aba '+(sheets.length+1),path:paths.get(id)});
  }
  if(!sheets.length)throw Error('A pasta de trabalho precisa de uma aba visível com dados.');
  const formats=styles(parse(await read('xl/styles.xml',true)));
  const strings=all(parse(await read('xl/sharedStrings.xml',true)),'si').map(rich);
  return {names:sheets.map(s=>s.name),async sheet(i){
   if(!sheets[i])bad();
   return table(parse(await read(sheets[i].path)),strings,formats,date1904);
  }};
 }
 return {open,archive,table,format};
})();
