'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const {test}=require('node:test');
function inspector(){
 const nodes={},$=id=>nodes[id]??={
  id,events:{},addEventListener(k,handler){this.events[k]=handler},
  append(elem){elem.inDialog=true},after(elem){elem.inDialog=false},
  showModal(){this.open=true},close(){this.open=false;this.events.close()},
  focus(){this.focused=true},setAttribute(k,v){this[k]=v},removeAttribute(k){delete this[k]},setPointerCapture(){},
  getBoundingClientRect(){return {left:0,top:0,width:320,height:600}}
 };
 const c=vm.createContext({$,busy:false,importing:false,gesture:null,ready:()=>true,
  mode:'one',page:1,zoom:1.5,offset:{x:4,y:-5},clamp:(n,a,b)=>Math.min(b,Math.max(a,n)),
  changeMode:m=>{c.mode=m;c.zoom=1;c.offset={x:0,y:0}},
  txt:(id,v)=>$(id).textContent=v,requestDraw(){},sync(){c.synced=true}
 });
 const api=vm.runInContext(fs.readFileSync('dist/inspect.js','utf8')+'\nInspect',c);
 api.init();return {api,c,$};
}
test('Tela cheia protege a arte e restaura modo, zoom, deslocamento, página e foco',()=>{
 const {api,c,$}=inspector();
 assert.equal(api.zoomLimit(),3);c.importing=true;$('expandWork').onclick();assert.equal(api.opened(),false);
 c.importing=false;$('expandWork').onclick();
 assert.equal(api.opened(),true);assert.equal(api.zoomLimit(),5);
 assert.equal($('preview')['aria-describedby'],'previewHelp');
 assert.equal($('work').inDialog,true);assert.equal(c.zoom,1);
 const event=(id,x,y)=>({pointerId:id,clientX:x,clientY:y,button:0,preventDefault(){},stopPropagation(){this.stopped=true}});
 const view=$('view').events,p=event(2,90,300);
 view.pointerdown(p);assert.ok(p.stopped);
 view.pointerdown(event(3,230,300));
 view.pointermove(event(3,370,300));
 assert.equal(c.zoom,2);assert.equal(c.offset.x,70);
 view.pointercancel(event(3,370,300));
 view.pointermove(event(2,80,285));assert.equal(c.offset.x,60);assert.equal(c.offset.y,-15);
 view.pointerup(event(2,80,285));
 c.page=4;c.mode='sheet';
 $('closeWork').onclick();
 assert.equal($('preview')['aria-describedby'],undefined);
 assert.ok(c.synced);assert.equal($('work').inDialog,false);assert.equal(api.opened(),false);
 assert.equal(c.zoom,1.5);assert.equal(c.page,1);assert.equal(c.mode,'one');
 assert.deepEqual({...c.offset},{x:4,y:-5});assert.ok($('expandWork').focused);
});
test('Roda e teclado alteram só a visualização e limitam o zoom a 50–500%',()=>{
 const {api,c,$}=inspector(),view=$('view').events;
 view.wheel({deltaY:1});assert.equal(c.zoom,1.5);
 $('expandWork').onclick();
 const key=key=>$('expandedPreview').events.keydown({key,preventDefault(){}});
 for(let i=0;i<22;i++)key('+');
 assert.equal(c.zoom,5);assert.equal($('more').disabled,true);
 for(let i=0;i<23;i++)key('-');
 assert.equal(c.zoom,.5);assert.equal($('less').disabled,true);
 key('0');
 view.wheel({deltaY:-1,clientX:240,clientY:300,preventDefault(){}});
 assert.equal(c.zoom,1.25);assert.equal(c.offset.x,-20);
 key('ArrowLeft');assert.equal(c.offset.x,16);
 $('expandedPreview').close();assert.equal(api.opened(),false);
});
