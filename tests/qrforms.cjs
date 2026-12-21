'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const env=vm.createContext({URL});
for(const file of ['samples','qr','qrforms','layers','codes','engine'])
 vm.runInContext(fs.readFileSync('dist/'+file+'.js','utf8'),env,{filename:file+'.js'});
const {QRForms:qr,Codes,layout,readSaved,blankProject}=vm.runInContext('({QRForms,Codes,layout,readSaved,blankProject})',env);
function cycle(kind,data){
 const text=qr.format(kind,data),p=blankProject(),l=Codes.create('qr',layout(p),text);
 p.arts[0].layers.push(l);
 const reopened=readSaved({matriz:3,project:JSON.parse(JSON.stringify(p))}).arts[0].layers.at(-1);
 const view=qr.read(reopened.text);
 assert.equal(view.kind,kind);
 assert.equal(qr.format(view.kind,view.fields),text);
 assert.equal(Codes.drawing(reopened).h,Codes.drawing(l).w);
 assert.match(Codes.svg(l),/<path/);
 return text;
}
test('QR de contato reabre com acentos, caracteres reservados e linhas UTF-8 de até 75 bytes',()=>{
 const data={first:'João, Pedro',last:'Silva; Souza\\Júnior',mail:'jp+teste@example.com',phone:'+55 (11) 98765-4321'};
 const text=cycle('contact',data);
 assert.ok(text.startsWith('BEGIN:VCARD\r\nVERSION:3.0\r\nN:Silva\\; Souza\\\\Júnior;João\\, Pedro;;;\r\n'));
 assert.match(text,/TEL;TYPE=CELL:\+5511987654321\r\nEMAIL;TYPE=INTERNET:jp\+teste@example.com\r\nEND:VCARD$/);
 const longer=cycle('contact',{first:'🌻çã'.repeat(14),mail:'teste@example.com'});
 assert.ok(longer.includes('\r\n '));
 for(const line of longer.split('\r\n'))assert.ok(Buffer.byteLength(line)<=75);
 assert.equal(qr.read(longer).fields.first,'🌻çã'.repeat(14));
});
test('QR de site, telefone e e-mail gera endereços padronizados e reeditáveis',()=>{
 assert.equal(cycle('site',{site:'example.com/a?a=b&b=2'}),'https://example.com/a?a=b&b=2');
 assert.equal(cycle('phone',{phone:'+55 (11) 98765-4321'}),'tel:+5511987654321');
 assert.equal(cycle('email',{mail:'nome+lista@example.org',subject:'Café & chá?'}),'mailto:nome%2Blista@example.org?subject=Caf%C3%A9%20%26%20ch%C3%A1%3F');
});
test('Formulários orientam sobre campos inválidos e não reescrevem QR antigos ou livres',()=>{
 for(const site of ['','file:///tmp/prova','https://usuario@example.org','javascript:alert(0)','https://a b.com'])assert.throws(()=>qr.format('site',{site}));
 for(const phone of ['123','55 11 99999-0000','+12 1234 letras','+01234567','+55 999999999999999'])assert.throws(()=>qr.format('phone',{phone}));
 for(const mail of ['a@b','a@@example.com','a @example.org','a@example.com?cc=x','a@example.com\r\nAssunto'])assert.throws(()=>qr.format('email',{mail}));
 for(const data of [{first:'Nome'},{phone:'+5511987654321'},{first:'Nome\nEMAIL:a@b.co',mail:'b@c.co'}])assert.throws(()=>qr.format('contact',data));
 for(const source of ['','123','Nome e texto livre','BEGIN:VCARD\r\nVERSION:4.0\r\nEND:VCARD','https://example.com','mailto:a@example.org?body=teste','tel:12345678']){
  assert.equal(qr.read(source).kind,'text');
 }
});
