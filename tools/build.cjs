// O cache e a pasta de publicação usam a mesma lista de arquivos.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..');
const website=path.join(root,'site');
const shared=['400Regular.ttf','700Bold.ttf','mark.svg','OFL.txt','style.css',
 'reprint.js','reprint.css','finder.js','finder.css','fill.js','fill.css',
 'partyedit.js','partyedit.css','wrap.js','wrap.css','lastexport.js','lastexport.css',
 'listfit.js','listfit.css','amostra.js','amostra.css','uso.js',
 'grow.js','growart.js','growpanel.js','grow.css',
 'numbers.js','numbers.css','mobile.js','mobile.css',
 'layers.css','library.css','printer.css','studio.css','pdf.js','layers.js','library.js',
 'printer.js','engine.js','studio.js','qr.js','templates.js','templates.css','batch.js','batch.css',
 'series.js','dates.css','replace.js','replace.css','contrast.js','contrast.css','inspect.js','inspect.css','records.js','records.css','presets.js','presets.css','preflight.js','preflight.css','png.js','png.css','app.js',
 'codes.js','codes.css','qrforms.js','palette.js','palette.css','xlsx.js','frames.js','frames.css','stickers.js','photo.js','photo.css',
 'vector.js','mockups.js','mockups.css','extras.js','extras.css','welcome.js','welcome.css','variants.js','artthumbs.js','artthumbs.css','dark.css',
 'Dancing.woff2','Fredoka.woff2','Cormorant.woff2','Limelight.woff2','Fonts.txt'];
const examples=['samples.js','cha.png','cafe.png','icon-192.png','icon-512.png','manifest.webmanifest'];
const files=[...shared,...examples,'index.html'];
fs.mkdirSync(website,{recursive:true});
const unknown=fs.readdirSync(website).filter(f=>f!=='sw.js'&&!files.includes(f));
if(unknown.length)throw Error('Pasta site contém arquivos inesperados. Revise antes de publicar: '+unknown.join(', '));
for(const name of [...shared,...examples]){
 const source=shared.includes(name)||name==='samples.js'?'dist':'examples';
 fs.copyFileSync(path.join(root,source,name),path.join(website,name));
}
// A licença acompanha também a versão instalável e o arquivo HTML portátil.
const terms=fs.readFileSync(path.join(root,'LICENSE'),'utf8');
if (/<\/script/i.test(terms)) throw Error('Confira o texto de LICENSE.');
const index=fs.readFileSync(path.join(root,'dist','index.html'),'utf8')
 .replace('<!-- app-license -->',()=>'<script type="text/plain" id="software-license">'+terms+'</script>')
 .replace('<!-- app-manifest -->',
 '<link rel="manifest" href="./manifest.webmanifest">\n<link rel="apple-touch-icon" href="./icon-192.png">');
fs.writeFileSync(path.join(website,'index.html'),index);
const digest=crypto.createHash('sha256');
const integrity={};
for(const name of files){
 const bytes=fs.readFileSync(path.join(website,name));
 digest.update(name).update(bytes);
 integrity[name]='sha256-'+crypto.createHash('sha256').update(bytes).digest('base64');
}
const worker=fs.readFileSync(path.join(root,'tools','worker.js'),'utf8');
digest.update(worker);
fs.writeFileSync(path.join(website,'sw.js'),worker
 .replace('__RELEASE__',digest.digest('hex').slice(0,16))
 .replace('__INTEGRITY__',JSON.stringify(integrity))
 .replace('__FILES__',JSON.stringify(files)));
console.log('Versão pública pronta em site/ · '+(files.length+1)+' arquivos.');
