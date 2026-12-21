'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');

function setup({idle=true,count=2}={}){
 const jobs=[],images=new Map(),masks=new Map(),calls=[],processed=[];
 function canvas(){
  const operations=[];
  const ctx=new Proxy({
   measureText:t=>({width:t.length*22}),
   getImageData(x,y,w,h){processed.push([w,h]);return {data:new Uint8ClampedArray(w*h*4)}},
   fillRect(...rect){operations.push(['fillRect',this.fillStyle,...rect])}
  },{get:(target,key)=>target[key]??((...args)=>operations.push([key,...args]))});
  const c={width:1,height:1,operations,isConnected:true,getContext:()=>ctx};
  c.classList={toggle:(name,value)=>{c[name]=value}};
  return c;
 }
 const thumbs=Array.from({length:count},canvas);
 const list={children:thumbs.map(c=>({querySelector:selector=>selector==='.artThumb'?c:null}))};
 const schedule=fn=>jobs.push(fn);
 const env=vm.createContext({images,masks,Promise,document:{createElement:canvas},
  requestIdleCallback:idle?schedule:undefined,setTimeout:schedule});
 for(const name of ['samples','qr','layers','engine','codes','batch','photo','stickers','artthumbs']){
  vm.runInContext(fs.readFileSync('dist/'+name+'.js','utf8'),env,{filename:name+'.js'});
 }
 const {ArtThumbs,Codes,Photo}=vm.runInContext('({ArtThumbs,Codes,Photo})',env);
 const project=env.blankProject();
 project.arts=thumbs.map((_,i)=>({...project.arts[0],layers:[],src:'base-'+i,file:'Arte '+i,qty:2}));
 for(const a of project.arts)images.set(a.src,{width:600,height:500});
 const paint=env.paintLabel;
 env.paintLabel=(c,g,settings,im,...rest)=>{
  if(thumbs.includes(c))calls.push({index:thumbs.indexOf(c),g,settings,im});
  return paint(c,g,settings,im,...rest);
 };
 const sync=(state=project,fonts)=>ArtThumbs.sync(list,state,state&&env.layout(state),fonts);
 const step=()=>jobs.shift()();
 const drain=()=>{while(jobs.length)step()};
 return {thumbs,jobs,calls,processed,images,masks,project,sync,step,drain,Codes,Photo};
}

test('Miniaturas aguardam as fontes e desenham a ativa primeiro, uma de cada vez, com seu formato e fundo',async()=>{
 const {thumbs,jobs,calls,project:p,sync,step,Codes}=setup();
 p.mixed=true;p.active=1;
 p.arts[0].format={shape:'circle',w:38,h:38,radius:0,bg:'#123456'};
 p.arts[0].layers=[Codes.create('qr',{shape:'circle',w:38,h:38},'Livro 1')];
 p.arts[1].format={shape:'rect',w:40,h:20,radius:2,bg:'#e98722'};
 p.arts[1].layers=[{type:'text',text:'ALICE',x:0,y:1,size:4,angle:0,color:'#123456',arc:'straight'}];
 let release;
 const pending=new Promise(ok=>{release=ok});
 sync(p,pending);
 assert.equal(jobs.length,0);assert.equal(calls.length,0);
 release();await pending;
 assert.equal(jobs.length,1);
 step();
 assert.equal(calls.length,1);assert.equal(calls[0].index,1);
 assert.equal(calls[0].g.radius,2);assert.equal(calls[0].settings.bg,'#e98722');
 assert.deepEqual([thumbs[1].width,thumbs[1].height],[132,66]);
 assert.equal(thumbs[1].round,false);
 assert(thumbs[1].operations.some(([op,value])=>op==='fillText'&&value==='ALICE'));
 assert(thumbs[1].operations.some(([op,color])=>op==='fillRect'&&color==='#e98722'));
 step();
 assert.equal(calls.length,2);assert.equal(calls[1].index,0);assert.equal(thumbs[0].round,true);
 assert(thumbs[0].operations.filter(([op])=>op==='rect').length>25);
 assert.equal(jobs.length,0);
});
test('Edições rápidas descartam versões antigas. Quantidade, nome e posição da folha não repintam a arte',async()=>{
 const {jobs,calls,project:p,sync,drain}=setup({idle:false});
 sync();await Promise.resolve();
 for(let i=1;i<=25;i++){
  p.arts[0]={...p.arts[0],dx:i};sync();
 }
 assert.equal(jobs.length,1);drain();assert.equal(calls.length,2);
 assert.equal(calls[0].settings.dx,25);
 p.arts[0]={...p.arts[0],qty:66,label:'Renomeada'};p.mx=1;p.skip=1;sync();
 assert.equal(jobs.length,0);
 p.arts[1]={...p.arts[1],layers:[{type:'base',hidden:true}]};
 sync();drain();assert.equal(calls.length,3);assert.equal(calls.at(-1).index,1);
 p.bg='#123456';sync();drain();assert.equal(calls.length,5);
 p.guide=false;sync();drain();assert.equal(calls.length,7);
 p.arts.reverse();sync();drain();assert.equal(calls.at(-2).settings.src,'base-1');
});
test('Uma imagem pendente limpa a miniatura anterior e só volta após a leitura de todas as camadas',async()=>{
 const {thumbs,images,project:p,sync,drain,jobs,calls}=setup();
 sync();await Promise.resolve();drain();
 p.arts[0].layers=[{type:'image',src:'sobreposta',x:0,y:0,angle:0,size:10}];
 sync();
 assert.equal(thumbs[0].width,1);assert.equal(jobs.length,0);
 const image={width:120,height:55};
 images.set('sobreposta',image);sync();drain();
 assert(thumbs[0].operations.some(([op,item])=>op==='drawImage'&&item===image));
 assert.equal(calls.length,3);
 images.set('sobreposta',{...image});sync();drain();assert.equal(calls.length,4);
});
test('Fotos grandes usam uma amostra limitada para ajustes e reaproveitam a máscara e os filtros já calculados',async()=>{
 const {project:p,sync,drain,processed,calls,images,masks,Photo}=setup({count:1});
 const a=p.arts[0],photo={width:2400,height:1200};
 images.set(a.src,photo);a.remove=true;
 a.fx=Photo.validate({brightness:10,contrast:-5,sharpness:30});
 sync();await Promise.resolve();drain();
 assert(processed.length>0&&processed.every(([w,h])=>w<=256&&h<=256));
 assert.equal(calls[0].im.width,256);assert.equal(calls[0].im.height,128);
 const mask={width:2200,height:1100};
 masks.set(a.src,{tolerance:a.tolerance,canvas:mask});a.fx=undefined;
 sync();drain();assert.equal(calls[1].im,mask);
 const small={width:100,height:50};images.set(a.src,small);
 a.fx=Photo.validate({brightness:12});a.remove=false;
 const existing=Photo.filter(a,small);sync();drain();
 assert.equal(calls[2].im,existing);
});
test('Trocas de aba e de projeto invalidam a fila, e uma linha removida não bloqueia as seguintes',async()=>{
 const {project:p,thumbs,jobs,sync,drain,calls}=setup();
 sync();await Promise.resolve();
 sync(null);drain();assert.equal(calls.length,0);
 sync({...p,batch:{rows:[]}});assert.equal(jobs.length,0);
 sync();thumbs[0].isConnected=false;drain();
 assert.equal(calls.length,1);assert.equal(calls[0].index,1);
});
