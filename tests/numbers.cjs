'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('dist/numbers.js','utf8');

// Superfície mínima para testar o vínculo de eventos e alterações de estado sem dependências.
function editor(){
 const inputs=[],handlers={},byId={},settings={shape:'circle'};
 let mutation;
 class Input extends EventTarget{
  constructor(value='',opts={}){
   super();
   Object.assign(this,{value,type:'text',id:'',dataset:{},isConnected:true,nodeType:1,
    attrs:{},style:{setProperty:(k,v)=>{this.attrs[k]=v}},scope:[],inputMode:'numeric'},opts);
  }
  set value(v){this._value=String(v)}
  get value(){return this._value}
  getAttribute(k){return this.attrs[k]}
  setAttribute(k,v){this.attrs[k]=v}
  matches(css){return css.split(',').some(k=>k==='input'||k==='.'+this.className)}
  closest(css){return css.split(',').some(k=>this.scope.includes(k))?this:null}
  querySelectorAll(){return []}
  after(range){this.range=range}
  append(range){this.range=range}
  remove(){this.isConnected=false}
 }
 const document={
  body:{matches:()=>false,querySelectorAll:()=>inputs},
  createElement:()=>new Input(),
  addEventListener:(type,handler)=>{handlers[type]=handler},
  querySelector:()=>byId.mapping,
  activeElement:null
 };
 const env={document,Event,queueMicrotask,$:id=>byId[id],setting:key=>settings[key],
  L:{width:210,height:297,maxC:6,maxR:9,w:30,h:24},s:{mx:5,my:10,arts:[{qty:1}]},
  limits:{w:[5,500,.01],cols:[1,100,1],shiftX:[-20,20,.1],mx:[0,200,.01]},
  MutationObserver:class{constructor(fn){mutation=fn}observe(){}}
 };
 const api=vm.runInNewContext(source+'\nNumberSliders',env);
 function field(id,value,opts){
  const input=new Input(value,{id,...opts});inputs.push(input);
  if(id)byId[id]=input;
  return input;
 }
 return {field,api,settings,handlers,byId,env,added:(...nodes)=>mutation([{type:'childList',addedNodes:nodes}])};
}
test('medidas e grade preservam o campo original e refletem layout, digitação e desfazer',()=>{
 const {api,field,settings,env}=editor();
 const width=field('','20,35',{dataset:{number:'w'},scope:['[data-num]']});
 const cols=field('','6',{dataset:{number:'cols'},disabled:true,scope:['[data-num]']});
 const shift=field('shiftX','−1,2');
 width.attrs['aria-label']='Diâmetro';
 api.init();api.init();
 assert.equal(+width.range.max,200);assert.equal(+width.range.value,20.35);
 assert.equal(width.range.attrs['aria-label'],'Ajustar Diâmetro');
 assert.equal(+shift.range.value,-1.2);
 assert.equal(+cols.range.max,6);assert.equal(cols.range.disabled,true);
 const events=[];
 for(const type of ['input','change'])width.addEventListener(type,e=>events.push([e.type,e.target.value]));
 width.range.value='25.75';
 width.range.dispatchEvent(new Event('input'));
 assert.deepEqual(events,[['input','25,75']]);
 width.range.dispatchEvent(new Event('change'));
 assert.equal(events[1][0],'change');
 settings.shape='rect';env.L.width=297;cols.disabled=false;
 width.value='20,35';api.sync();
 assert.equal(+width.range.value,20.35);assert.equal(+width.range.max,287);
 assert.equal(cols.range.disabled,false);
 width.value='3,';api.sync();assert.equal(width.value,'3,');
});
test('quantidades têm alcance adaptável e mantêm a escala durante todo o arrasto',async()=>{
 const {api,field,handlers}=editor();
 const item=field('','2',{scope:['.piece .stepper','.piece']});api.init();
 assert.equal(+item.range.max,100);
 item.value='345';handlers.input({target:item});await Promise.resolve();
 assert.equal(+item.range.max,345);
 handlers.pointerdown({target:item.range});
 item.range.value='29';item.range.dispatchEvent(new Event('input'));api.sync();
 assert.equal(item.value,'29');assert.equal(+item.range.max,345);
 handlers.pointerup({target:item.range});await Promise.resolve();
 assert.equal(+item.range.max,100);
 item.value='30';handlers.click({target:item});await Promise.resolve();
 assert.equal(+item.range.value,30);
});
test('diálogos dinâmicos, kit e modal de custos recebem barras sem duplicar controles',()=>{
 const {api,field,added}=editor();api.init();
 for(const id of ['partyAge','partyQty2','costPriceB','costInk','costProof','seriesDigits','observedX','pngFirst','ly-shape-h','variantCount']){
  const f=field(id,'2');added(f);
  const range=f.range;assert.equal(range?.type,'range',id);
  added(f);assert.equal(f.range,range);f.isConnected=false;added();assert.equal(range.isConnected,false);
 }
 for(const f of [field('seriesDateStart','01/01/2026'),field('code','0001'),field('growCount','5',{scope:['#growBox']}),
  field('','12',{scope:['.slider'],dataset:{number:'w'}})]){
  added(f);assert.equal(f.range,undefined);
 }
});
test('a planilha coloca a barra apenas na coluna de quantidade e acompanha o remapeamento',()=>{
 const {api,field,byId,handlers}=editor();
 const cells=[1,2].map(i=>field('','5',{scope:['td'],parentElement:{cellIndex:i}}));
 byId.reviewRows={querySelectorAll:()=>cells};byId.mapping=field('mapping','1',{scope:['#fieldMap']});
 api.init();
 assert.equal(cells[0].range,undefined);assert.equal(+cells[1].range.min,1);
 byId.mapping.value='0';handlers.change({target:byId.mapping});
 assert.equal(cells[1].range.isConnected,false);assert.equal(cells[0].range.type,'range');
});
