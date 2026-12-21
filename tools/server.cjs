// Prévia de desenvolvimento disponível apenas no próprio computador.
const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs');
const root = path.resolve(__dirname,'../site');
const mime = {'.webmanifest':'application/manifest+json','.css':'text/css', '.js':'text/javascript', '.html':'text/html', '.ttf':'font/ttf', '.svg':'image/svg+xml', '.webp':'image/webp', '.png':'image/png','.txt':'text/plain'};
mime['.woff2']='font/woff2';
const port = Number(process.env.PORT || 4174);
const server = http.createServer((req, res) => {
  const pathname = req.url.split('?')[0];
  const name = pathname === '/' ? 'index.html' : pathname.slice(1);
  const type = mime[path.extname(name)];
  if (!type || !/^[a-zA-Z0-9_.-]+$/.test(name) || !['GET','HEAD'].includes(req.method)) {
    res.writeHead(404).end(); return;
  }
  fs.readFile(path.join(root,name),(err,data)=>{
    if(err){res.writeHead(404).end();return}
    res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store'});
    res.end(req.method === 'HEAD' ? undefined : data);
  });
});
server.listen(port,'127.0.0.1',()=>console.log('Matriz em http://127.0.0.1:'+server.address().port+'  |  Ctrl+C para parar.'));
