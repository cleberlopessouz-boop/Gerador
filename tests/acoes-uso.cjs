'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const read=file=>fs.readFileSync('dist/'+file+'.js','utf8');
const collector=events=>({acao:(...args)=>events.push(args)});

test('PDF registra uma ação só depois de gerar e conta apenas as etiquetas das páginas selecionadas',async()=>{
 const events=[],files=[],project={name:'Projeto particular',arts:[{file:'pessoal.png'}]};
 const sheet={pages:2,total:5,cells:i=>Array(i?2:3).fill({id:0})};
 const ctx=vm.createContext({
  GeradorUso:collector(events),ready:()=>true,busy:false,importing:false,fontsLoaded:Promise.resolve(),
  LastExport:{session:()=>1},Preflight:{confirm:()=>true},Extras:{bleed:()=>0},
  $:()=>({querySelector:()=>({})}),sync(){},notify(){},fileName:()=>project.name,
  tileGrid:()=>({w:40,h:30}),formatOf:()=>({}),getArt:()=>({width:400,height:300}),
  surface:()=>({}),paintLabel(){},makePDF:async()=>({}),download:(_,name)=>files.push(name)
 });
 const app=read('app');
 vm.runInContext(app.slice(app.indexOf('async function printRun('),app.indexOf('const fontsLoaded=')),ctx);
 await ctx.printRun(project,sheet);
 await ctx.printRun(project,sheet,[1]);
 await ctx.printRun(project,sheet,[0],true);
 await ctx.printRun(project,{pages:1,total:1,cells:()=>[{id:0}]},null,true,true);
 assert.deepEqual(events,[['pdf',5],['pdf',2],['reimpressao',3],['amostra',1]]);
 delete ctx.GeradorUso;
 await ctx.printRun(project,sheet);
 assert.equal(files.length,5);
 ctx.GeradorUso=collector(events);
 ctx.Preflight.confirm=()=>false;
 await ctx.printRun(project,sheet);
 ctx.Preflight.confirm=()=>true;
 ctx.download=()=>{throw Error('Falha no download')};
 await ctx.printRun(project,sheet);
 assert.equal(events.length,4);
 assert.equal(files.length,5);
 assert.equal(ctx.busy,false);
});

test('Calculadora conta um cálculo válido por janela, sem registrar preços, digitação ou tentativas inválidas',()=>{
 const events=[],fields={};
 const $=id=>fields[id]??={setAttribute(){},querySelector:()=>({}),close(){}};
 const ctx=vm.createContext({GeradorUso:collector(events),$,all:()=>[],parse:Number,modal(){},txt(){},
  localStorage:{getItem:()=>null,setItem(){}},notify(){},L:{total:45,pages:2},
  document:{documentElement:{classList:{toggle(){}}}}});
 vm.runInContext(read('extras')+'\nExtras.init();',ctx);
 $('costOpen').onclick();
 $('costPrice').value='';$('costPrice').oninput();
 assert.equal($('rememberCost').disabled,true);
 assert.deepEqual(events,[]);
 $('costPrice').value='65';$('costPrice').oninput();
 $('costPrice').value='659';$('costPrice').oninput();
 $('rememberCost').onclick();
 assert.equal($('rememberCost').disabled,false);
 assert.deepEqual(events,[['custos']]);
});

test('Modelos e kits só enviam o índice do catálogo após abrir o projeto, mesmo com nome e idade personalizados',async()=>{
 const events=[],controls={};
 let accepted=false;
 const drawing=new Proxy({measureText:()=>({width:40})},{get:(obj,key)=>obj[key]??(()=>{})});
 function node(){
  return {isConnected:true,children:[],classList:{add(){},toggle(){},remove(){}},
   firstChild:{replaceChildren(){},append(){}},getContext:()=>drawing,
   toDataURL:()=>'data:image/png;base64,QUJD',focus(){},add(){},select(){},
   append(item){this.children.push(item)},replaceChildren(){this.children=[]},
   querySelector(q){return controls[q]??=node()},showModal(){this.open=true},close(){this.open=false},
   setAttribute(){},hasAttribute(){return false},removeAttribute(){}};
 }
 const ctx=vm.createContext({GeradorUso:collector(events),Library:{start:async()=>accepted},
  document:{body:node(),createElement:node},Path2D:class{},Option:class{},$:()=>null,
  images:new Map(),fontsLoaded:new Promise(()=>{}),clearTimeout(){},changeTab(){}});
 for(const f of ['samples','layers','engine','batch','templates'])vm.runInContext(read(f),ctx);
 const api=vm.runInContext('Templates',ctx);
 api.open();
 const buttons=controls['.tpl-grid'].children.filter(b=>b.className!=='tpl-kit');
 await buttons[0].onclick();
 assert.deepEqual(events,[]);
 accepted=true;
 for(const b of buttons)await b.onclick();
 assert.deepEqual(events.splice(0),Array.from({length:20},(_,i)=>['modelo',i]));
 api.party();
 controls['#partyName'].value='Nome privado';
 controls['#partyAge'].value='17';
 controls['#partyUnit'].value='years';
 for(let i=0;i<8;i++){
  controls['#partyTheme'].value=String(i);
  controls['#partyForm'].onsubmit({preventDefault(){}});
  await new Promise(resolve=>setImmediate(resolve));
 }
 assert.deepEqual(events,Array.from({length:8},(_,i)=>['kit',i]));
});
