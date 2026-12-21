// Empacota os mesmos scripts e estilos usados no navegador, sem dependências.
const fs=require('node:fs'), path=require('node:path');
const root=path.resolve(__dirname,'..');
const dir='site';
const target=path.join(root,'Matriz-publico.html');
const read=(file,enc='utf8')=>fs.readFileSync(path.join(root,dir,file),enc);
const data=(file,mime)=>'data:'+mime+';base64,'+read(file,'base64');
const images={'cha.png':data('cha.png','image/png'),'cafe.png':data('cafe.png','image/png')};
let html=read('index.html')
 .replace('<script src="./uso.js"></script>','')
 .replace('<!-- app-manifest -->','')
 .replace(/<link rel="(?:manifest|apple-touch-icon)"[^>]*>/g,'')
 .replace('</head>',()=>'<script type="text/plain" id="font-license">'+read('OFL.txt')+'\n'+read('Fonts.txt')+'</script>\n</head>')
 .replace(/(?:\.\/)?mark\.svg/g,()=>data('mark.svg','image/svg+xml'))
 .replace(/<link rel="stylesheet" href="\.\/(\w+\.css)">/g,(_,file)=>{
   const css=read(file).replace(/(400Regular|700Bold)\.ttf/g,font=>data(font,'font/ttf'))
    .replace(/\w+\.woff2/g,font=>data(font,'font/woff2'));
   return '<style>'+css+'</style>';
 })
 .replace(/<script src="\.\/(\w+\.js)"><\/script>/g,(_,file)=>{
   const assets=file==='samples.js'?'globalThis.matrizAssets='+JSON.stringify(images)+';\n':'';
   return '<script>'+assets+read(file).replaceAll('</script>','<\\/script>')+'</script>';
 });
if(/<script src=|<link rel="stylesheet"|href="\.\//.test(html))throw Error('Confira as referências externas.');
fs.writeFileSync(target,html);
console.log('Cópia portátil gerada em '+path.basename(target));
