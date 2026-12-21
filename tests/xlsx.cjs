'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),{deflateRawSync}=require('node:zlib');

// Node não inclui DOMParser. Simulamos a árvore XML nas verificações de células.
function el(localName,attrs={},children=[],textContent=''){
 const node={localName,textContent,
  attributes:Object.entries(attrs).map(([k,value])=>({localName:k.split(':').at(-1),value})),
  getAttribute:k=>attrs[k]??null,
  getElementsByTagNameNS:(ns,tag)=>children.flatMap(c=>[...(c.localName===tag?[c]:[]),...c.getElementsByTagNameNS(ns,tag)])};
 for(const child of children)child.parentNode=node;
 return node;
}
const xml=new Map();
class DOMParser{
 parseFromString(text){
  const root=xml.get(text);
  if(!root)throw Error('XML inesperado');
  return {documentElement:root,getElementsByTagName:()=>[],getElementsByTagNameNS:root.getElementsByTagNameNS};
 }
}
const env=vm.createContext({Blob,TextDecoder,DecompressionStream,DOMParser});
const Workbook=vm.runInContext(fs.readFileSync('dist/xlsx.js','utf8')+'\nWorkbook',env);
function checksum(buffer){
 let crc=-1;
 for(const b of buffer){
  crc^=b;
  for(let n=0;n<8;n++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
 }
 return (~crc)>>>0;
}
// Um pequeno ZIP real, com entrada armazenada ou compactada como nos arquivos do Excel.
function zip(parts,deflate=false){
 const files=[],directory=[];
 let pos=0;
 for(const [path,body] of Object.entries(parts)){
  const raw=Buffer.from(body),data=deflate?deflateRawSync(raw):raw,name=Buffer.from(path);
  const header=Buffer.alloc(30),entry=Buffer.alloc(46);
  header.writeUInt32LE(0x04034b50);
  header.writeUInt16LE(20,4);header.writeUInt16LE(deflate?8:0,8);
  header.writeUInt32LE(checksum(raw),14);
  header.writeUInt32LE(data.length,18);header.writeUInt32LE(raw.length,22);
  header.writeUInt16LE(name.length,26);
  entry.writeUInt32LE(0x02014b50);header.copy(entry,6,4,30);
  entry.writeUInt32LE(pos,42);
  files.push(header,name,data);directory.push(entry,name);
  pos+=header.length+name.length+data.length;
 }
 const index=Buffer.concat(directory),end=Buffer.alloc(22);
 end.writeUInt32LE(0x06054b50);end.writeUInt16LE(directory.length/2,8);end.writeUInt16LE(directory.length/2,10);
 end.writeUInt32LE(index.length,12);end.writeUInt32LE(pos,16);
 return Buffer.concat([...files,index,end]);
}
const text=t=>el('t',{},[],t);
const cell=(r,t,v,s)=>el('c',{r,t,s},[el('v',{},[],v)]);
const inline=(r,v)=>el('c',{r,t:'inlineStr'},[el('is',{},[text(v)])]);
const row=(...cells)=>el('row',{},cells);
const sheet=(...rows)=>el('worksheet',{},[el('sheetData',{},rows)]);

test('XLSX lê as abas visíveis locais, strings compartilhadas e inline, máscaras, datas e lacunas',async()=>{
 xml.set('wb',el('workbook',{},[el('workbookPr',{date1904:'1'}),
  ...['Nomes','Privado','Externa','Dados'].map((name,i)=>el('sheet',{name,'r:id':'r'+i,state:i===1?'veryHidden':'visible'}))]));
 xml.set('rels',el('Relationships',{},[0,1,2,3].map(i=>el('Relationship',{
  Id:'r'+i,Type:'rel/worksheet',TargetMode:i===2?'External':'Internal',Target:(i===3?'/xl/':'')+'worksheets/sheet'+i+'.xml'}))));
 xml.set('shared',el('sst',{},[el('si',{},[el('r',{},[text('Café ')]),el('rPh',{},[text('ignorar')]),el('r',{},[text('"A"')])])]));
 xml.set('styles',el('styleSheet',{},[el('numFmt',{numFmtId:'165',formatCode:'00000'}),
  el('cellXfs',{},['0','165','14'].map(numFmtId=>el('xf',{numFmtId})))]));
 xml.set('names',sheet(row(inline('A1','Nome'),inline('B1','Lote'),inline('C1','Data')),
  row(cell('A2','s','0'),cell('B2','n','25.0','1'),cell('C2','n','1','2')),
  row(inline('A3','Ana; Bia'),cell('C3','b','1'))));
 xml.set('data',sheet(row(inline('A1','Total')),row(el('c',{r:'A2'},[el('f',{},[],'2+2'),el('v',{},[],'4')]))));
 const book=await Workbook.open(zip({
  'xl/workbook.xml':'wb','xl/_rels/workbook.xml.rels':'rels','xl/sharedStrings.xml':'shared','xl/styles.xml':'styles',
  'xl/worksheets/sheet0.xml':'names','xl/worksheets/sheet3.xml':'data'}));
 assert.deepEqual([...book.names],['Nomes','Dados']);
 assert.equal(await book.sheet(0),'"Nome";"Lote";"Data"\n"Café ""A""";"00025";"02/01/1904"\n"Ana; Bia";"";"Verdadeiro"');
 assert.equal(await book.sheet(1),'"Total"\n"4"');
 await assert.rejects(book.sheet(2),/xlsx/);
});
test('Excel mantém datas de 1900 e converte inteiros em notação científica sem perder dígitos',()=>{
 for(const [day,date] of [[1,'01/01/1900'],[59,'28/02/1900'],[60,'29/02/1900'],[61,'01/03/1900'],[45292,'01/01/2024']])
  assert.equal(Workbook.format(String(day),'date',false),date);
 assert.equal(Workbook.format('4.006381333931E+12','',false),'4006381333931');
});
test('Planilhas com erro, fórmula sem resultado, abas vazias e dados acima dos limites são recusados',()=>{
 const read=doc=>Workbook.table(doc,[],[],false);
 assert.throws(()=>read(sheet(row(el('c',{r:'C3'},[el('f',{},[],'2+2')])))),/C3/);
 assert.throws(()=>read(sheet(row(el('c',{r:'D8'},[el('f',{},[],'2+2'),el('v')])))),/D8/);
 assert.equal(read(sheet(row(inline(null,'A'),el('c'),inline(null,'C')))),'"A";"";"C"');
 assert.throws(()=>read(sheet(row(cell('D4','e','#REF!')))),/D4/);
 assert.throws(()=>read(sheet(row(cell('A2','s','3')))),/xlsx/);
 assert.throws(()=>read(sheet(row(inline('A2',' ')))),/vazia/);
 assert.throws(()=>read(sheet(row(inline('CC1','teste')))),/80 colunas/);
 assert.throws(()=>read(sheet(...Array.from({length:1002},(_,i)=>row(inline('A'+(i+1),'x'))))),/1.000 registros/);
});
test('O leitor limita o tamanho de entrada e de cada parte e verifica a integridade do ZIP',async()=>{
 assert.throws(()=>Workbook.archive(Buffer.alloc(2000001)),/2 MB/);
 assert.throws(()=>Workbook.archive(Buffer.from('arquivo inválido')),/xlsx/);
 const bytes=zip({x:'etiqueta'});bytes[31]^=1;
 await assert.rejects(Workbook.archive(bytes)('x'),/xlsx/);
 const huge=zip({x:'a'});huge.writeUInt32LE(6000001,huge.readUInt32LE(huge.length-6)+24);
 await assert.rejects(Workbook.archive(huge)('x'),/grande/);
 await assert.rejects(Workbook.open(zip({'xl/workbook.xml':'<!DOCTYPE workbook>'})),/xlsx/);
});
test('ZIP compactado é lido localmente e a extração é limitada pelo tamanho declarado',async t=>{
 try{new DecompressionStream('deflate-raw')}catch{return t.skip('Este Node não inclui deflate-raw')}
 const data='etiqueta, ação e café\n'.repeat(3000),file=zip({x:data},true);
 assert.equal(await Workbook.archive(file)('x'),data);
 file.writeUInt32LE(1,file.readUInt32LE(file.length-6)+24);
 await assert.rejects(Workbook.archive(file)('x'),/xlsx/);
});
