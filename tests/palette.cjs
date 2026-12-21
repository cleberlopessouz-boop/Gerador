'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
function model(options={}){
 let stored=options.stored;
 const nodes={},draws=[];
 function node(){
  const item={children:[],dataset:{},style:{},attrs:{},hidden:true,
   append(child){this.children.push(child)},replaceChildren(){this.children=[]},
   setAttribute(k,v){this.attrs[k]=v},remove(){this.removed=true},addEventListener(name,cb){this[name+'Event']=cb},
   querySelectorAll(){return [...$('paletteSaved').children,...$('paletteColors').children]},
   close(){this.open=false;this.closeEvent?.()},
   getBoundingClientRect(){return {width:120,height:80,left:30,top:10}},
   getContext:()=>({clearRect(){},drawImage(...args){draws.push(args)},
    getImageData(){return {data:options.sample||[23,100,49,255]}}})};
  return item;
 }
 const $=key=>nodes[key]??=node();
 const state=vm.createContext({$,document:{createElement:node},
  localStorage:{getItem(){return stored??null},setItem(k,value){
   if(options.fail)throw Error('Sem espaço');
   stored=value;
  }},
  ready:()=>!!options.sample,getArt:()=>({width:4800,height:3200}),
  Batch:{index:0,forRow:a=>a},Library:{mark(){}},sync(){},modal(){ $('dialog').open=true },
  busy:false,importing:false,back:[],forward:[],historyKey:'',lastChange:0,gesture:null,sliderGesture:null
 });
 for(const module of ['samples','engine','layers','palette'])
  vm.runInContext(fs.readFileSync('dist/'+module+'.js','utf8'),state,{filename:module+'.js'});
 const app=fs.readFileSync('dist/app.js','utf8');
 state.paintLabel=()=>{};
 const chunk=(a,b)=>app.slice(app.indexOf(a),app.indexOf(b,app.indexOf(a)));
 state.s={...state.example(),mixed:!!options.mixed};
 if(options.mixed)state.s.arts.forEach(a=>a.format=state.formatOf(state.s,a));
 state.L=state.layout(state.s);
 const palette=vm.runInContext(chunk('const selected=','const images=')+chunk('function applyPatch','function setCount')+
  chunk('function record(', "$('undo').onclick")+'Palette.init();Palette',state);
 return {state,palette,$,draws,open:()=>$('paletteOpen').onclick(),
   input:c=>{$('paletteHex').value=c;$('paletteHex').oninput()},
   submit:()=>$('paletteForm').onsubmit({preventDefault(){}})};
}
test('Hexadecimal curto e longo com ou sem cerquilha mantém o formato do projeto',()=>{
 const {parseHex}=model().palette;
 assert.equal(parseHex(' #AbC '),'#aabbcc');assert.equal(parseHex('B1b5aa'),'#b1b5aa');
 for(const color of [23,{},null,'#1234','ffffffffff','###abc','rgb(5,4,7)','transparent','abc xyz','#ABCDEF00','123G56',''])assert.equal(parseHex(color),null);
});
test('Amostras priorizam tons frequentes, evitam transparências e repetição e ficam limitadas a seis',()=>{
 const {extract}=model().palette;
 const pixels=[[0,0,0,0],[100,0,1,3],[240,245,240,255],[35,99,40,255],[36,102,41,255],[235,237,239,255],[35,99,40,255]];
 assert.deepEqual([...extract(pixels.flat())],['#236328','#f0f5f0']);
 assert.equal(extract(new Uint8ClampedArray(1200)).length,0);
 const diverse=Array.from({length:8},(_,i)=>[i&1?255:0,i&2?255:0,i&4?255:0,255]);
 assert.equal(extract(diverse.flat()).length,6);
});
test('O conta-gotas lê o pixel exato na imagem grande inclusive no canto e recusa transparência',()=>{
 const {sample}=model().palette,source={width:3456,height:1812};
 let pixel,rgba=[1,128,252,255];
 const ctx={clearRect(){},drawImage(...args){pixel=args},getImageData:()=>({data:rgba})};
 assert.equal(sample(ctx,source,.25,.5),'#0180fc');
 assert.deepEqual(pixel,[source,864,906,1,1,0,0,1,1]);assert.equal(ctx.imageSmoothingEnabled,false);
 sample(ctx,source,1.01,1);assert.deepEqual(pixel.slice(1,3),[3455,1811]);
 rgba=[255,255,255,0];assert.equal(sample(ctx,source,0,0),null);
});
test('Favoritas persistem, removem duplicatas e não descartam cores quando chegam ao limite',()=>{
 const {palette}=model({stored:'["#ABC","#aabbcc","invalida",12]' });
 assert.deepEqual([...palette.favorites()],['#aabbcc']);
 for(let i=0;i<11;i++)palette.toggle('#12345'+i.toString(16));
 assert.equal(palette.toggle('#abcdef'),null);assert.equal(palette.favorites().length,12);
 assert.equal(palette.toggle('#aabbcc').length,11);
 assert.equal(palette.toggle('#abcdef')[0],'#abcdef');
});
test('Toque e setas capturam cores sem alterar o projeto antes de aplicar. O histórico desfaz em um passo',()=>{
 const {state,open,$,draws,input,submit}=model({sample:[23,100,49,255]});
 open();
 assert.equal($('paletteBoard').hidden,false);
 assert.equal($('paletteColors').children.length,1);
 $('paletteSource').onclick({clientX:90,clientY:30});
 assert.equal($('paletteHex').value,'#176431');
 assert.deepEqual(draws.at(-1).slice(1,3),[2400,800]);
 $('paletteSource').onkeydown({key:'ArrowRight',preventDefault(){}});
 assert.deepEqual(draws.at(-1).slice(1,3),[2401,800]);
 $('paletteStar').onclick();
 assert.equal($('paletteStar').textContent,'Remover');
 input('xxx');submit();assert.equal($('paletteApply').disabled,true);
 input('#F89');assert.equal(state.s.bg,'#ffffff');assert.equal(state.back.length,0);
 submit();
 assert.equal(state.s.bg,'#ff8899');assert.equal(state.back.length,1);
 state.travel(state.back,state.forward);assert.equal(state.s.bg,'#ffffff');
});
test('Na folha mista só a arte ativa muda. Sem armazenamento, a aplicação continua possível',()=>{
 const {state,open,$,input,submit}=model({mixed:true,fail:true});
 open();input('6743ed');$('paletteStar').onclick();
 assert.match($('paletteStatus').textContent,/Não foi possível/);
 submit();
 assert.equal(state.s.arts[0].format.bg,'#6743ed');
 assert.equal(state.s.arts[1].format.bg,'#ffffff');assert.equal(state.s.bg,'#ffffff');
 const saved=state.readSaved({matriz:3,project:JSON.parse(JSON.stringify(state.s))});
 assert.equal(saved.arts[0].format.bg,'#6743ed');
 state.travel(state.back,state.forward);assert.equal(state.s.arts[0].format.bg,'#ffffff');
});
test('Fechar a janela, mudar de arte ou projeto não aplica uma cor por engano',()=>{
 const {state,open,$,input,submit}=model({mixed:true});
 open();input('002359');$('dialog').close();
 assert.equal(state.back.length,0);
 open();input('abc');state.s.active=1;submit();
 assert.equal(state.back.length,0);
 open();input('ddd');state.s={...state.s};submit();
 assert.equal(state.back.length,0);
});
