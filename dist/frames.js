'use strict';
// Cada moldura é um PNG transparente nas proporções da arte ativa.
// O desenho só é convertido em arquivo na confirmação da pessoa que edita.
const Frames=(()=>{
  const catalog=[
    {name:'Flores do campo',style:'Floral',color:'#c64268',spacing:.14},
    {name:'Ramos de oliva',style:'Floral',color:'#35684b',spacing:.105},
    {name:'Selo clássico',style:'Vintage',color:'#80411b',spacing:.07},
    {name:'Art déco',style:'Vintage',color:'#ba852e',spacing:.18},
    {name:'Estrelinhas',style:'Infantil',color:'#4846bd',spacing:.148},
    {name:'Confete',style:'Infantil',color:'#ea5b48',spacing:.083},
    {name:'Corações',style:'Temática',color:'#cd3659',spacing:.123},
    {name:'Natal',style:'Temática',color:'#287353',spacing:.185}
  ];

  // Produz uma volta, em milímetros, para distribuir enfeites por distância.
  function contour(grid,inset){
    const w=grid.w/2-inset,h=grid.h/2-inset;
    const radius=Math.max(0,Math.min(w,h,grid.radius-inset));
    const rect=grid.shape==='rect';
    const rx=rect?radius:w,ry=rect?radius:h,points=[];
    let length=0;
    for(let part=0;part<4;part++){
      const cx=(part===0||part===3?1:-1)*(w-rx);
      const cy=(part<2?1:-1)*(h-ry);
      for(let j=0;j<=48;j++){
        const a=Math.PI/2*(part+j/48);
        const x=cx+rx*Math.cos(a),y=cy+ry*Math.sin(a),last=points.at(-1);
        if(last)length+=Math.hypot(x-last.x,y-last.y);
        points.push({x,y,length});
      }
    }
    length+=Math.hypot(points[0].x-points.at(-1).x,points[0].y-points.at(-1).y);
    points.push({...points[0],length});
    return {length,points};
  }
  function draw(canvas,grid,id,percent=10,override=null){
    const c=canvas.getContext('2d'),d=Math.min(grid.w,grid.h);
    const choice=catalog[id],ink=override||choice.color,inset=percent*d/100;
    const ring=(delta,width,color,dash=[])=>{
      c.save();outline(c,grid,inset+delta*d);c.strokeStyle=color;c.lineWidth=width*d;
      c.setLineDash(dash.map(value=>value*d));c.stroke();c.restore();
    };
    c.clearRect(0,0,canvas.width,canvas.height);
    c.save();
    c.scale(canvas.width/grid.w,canvas.height/grid.h);
    c.lineCap='round';c.lineJoin='round';
    if(id===0||id===1||id===7)ring(0,.007,id===0?'#669571':ink);
    if(id===2||id===3){
      ring(-.025,.012,ink);ring(.027,.005,ink);
      if(id===2)ring(0,.009,ink,[.003,.023]);
    }
    const {length,points}=contour(grid,inset);
    const count=Math.max(8,Math.min(400,Math.round(length/(d*choice.spacing)/4)*4));
    c.translate(grid.w/2,grid.h/2);
    function dot(x,y,r,color){
      c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=color;c.fill();
    }
    function leaf(x,y,angle,color){
      c.beginPath();c.ellipse(x,y,.022,.009,angle,0,2*Math.PI);c.fillStyle=color;c.fill();
    }
    function diamond(size,color){
      c.beginPath();c.moveTo(0,-size);c.lineTo(size*.7,0);c.lineTo(0,size);c.lineTo(-size*.7,0);
      c.closePath();c.fillStyle=color;c.fill();
    }
    let j=1;
    for(let i=0;i<count;i++){
      const target=(i+.5)*length/count;
      while(j<points.length-1&&points[j].length<=target)j++;
      const a=points[j-1],b=points[j],f=(target-a.length)/(b.length-a.length);
      c.save();
      c.translate(a.x+(b.x-a.x)*f,a.y+(b.y-a.y)*f);
      c.rotate(Math.atan2(b.y-a.y,b.x-a.x));
      c.scale(d,d);
      if(id===0){
        leaf(-.037,-.009,.5,'#618d62');leaf(.037,.009,.5,'#7fa76c');
        for(let p=0;p<5;p++){
          dot(0,-.018,.014,i%2?ink:'#f3a491');c.rotate(2*Math.PI/5);
        }
        dot(0,0,.01,'#ffd375');
      }else if(id===1){
        leaf(.015,-.015,-.69,ink);leaf(.016,.014,.69,'#85a16d');
        if(i%3===0)dot(-.016,-.004,.009,'#d9b76a');
      }else if(id===2){
        if(i%4===0){dot(0,0,.018,ink);dot(0,0,.007,'#ffebbd')}
      }else if(id===3){
        diamond(.027,ink);diamond(.012,'#fff4d0');
        for(const sign of [-1,1]){
          c.beginPath();c.moveTo(sign*.027,0);c.lineTo(sign*.059,0);
          c.strokeStyle=ink;c.lineWidth=.006;c.stroke();
        }
      }else if(id===4){
        if(i%2)dot(0,0,.011,'#ee9079');
        else{
          c.beginPath();
          for(let k=0;k<10;k++){
            const r=(k%2?.016:.036),u=k*Math.PI/5;
            c.lineTo(r*Math.sin(u),-r*Math.cos(u));
          }
          c.closePath();c.fillStyle=i%4?ink:'#eda722';c.fill();
        }
      }else if(id===5){
        c.rotate(i*.91);
        if(i%3===1)dot(0,.007,.014,'#25a995');
        else{
          c.beginPath();c.roundRect(-.009,-.024,.018,.048,.006);
          c.fillStyle=[ink,'#f7b844','#5584c7'][i%3===0?0:i%2?1:2];c.fill();
        }
      }else if(id===6){
        if(i%2)dot(0,0,.007,ink);
        else{
          c.beginPath();c.moveTo(0,.03);
          c.bezierCurveTo(-.06,-.008,-.024,-.041,0,-.015);
          c.bezierCurveTo(.024,-.041,.06,-.008,0,.03);c.fillStyle=ink;c.fill();
        }
      }else{
        for(let k=-1;k<=1;k+=2){
          leaf(k*.035,-.012,-k*.43,ink);leaf(k*.042,.01,k*.39,'#77a257');
        }
        dot(-.011,0,.012,'#bd2838');dot(.012,0,.012,'#e54340');dot(0,.014,.011,'#c93336');
        dot(.076,0,.008,'#ebb742');
      }
      c.restore();
    }
    c.restore();
  }
  function render(grid,id,percent,color,maxSide){
    const longest=Math.max(grid.w,grid.h);
    const scale=Math.min(maxSide/longest,32);
    const canvas=surface(grid.w*scale,grid.h*scale);
    draw(canvas,grid,id,percent,color);
    return canvas;
  }
  function description(grid,id,src){
    return {type:'image',file:'Moldura · '+catalog[id].name,src,
      hidden:false,size:Math.max(grid.w,grid.h),angle:0,x:0,y:0};
  }
  function layer(grid,id,percent,color){
    const canvas=render(grid,id,percent,color,3000);
    return description(grid,id,canvas.toDataURL('image/png'));
  }
  // Desenhe a moldura junto às camadas para que o contorno dos adesivos também a inclua.
  function preview(canvas,project,target,grid,id,percent,color){
    const art=Batch.forRow(target,project.batch,Batch.index,grid);
    const src=Symbol('moldura');
    const layers=[...art.layers,description(grid,id,src)];
    images.set(src,render(grid,id,percent,color,520));
    try{
      paintLabel(canvas,grid,{...project,...formatOf(project,target),...art,layers},getArt(target));
    }finally{images.delete(src)}
  }
  function open(){
    if($('frameGallery'))return;
    if(!ready()||busy||importing)return notify('Aguarde a imagem carregar.');
    const target=selected(),grid=L;
    if(target.layers.filter(l=>l.type!=='base').length>=16)
      return notify('Libere uma camada para adicionar a moldura.');
    const dialog=document.createElement('dialog');
    dialog.id='frameGallery';
    dialog.setAttribute('aria-labelledby','frameTitle');
    dialog.innerHTML='<div class="title"><h2 id="frameTitle">Molduras</h2><button aria-label="Fechar molduras" autofocus>×</button></div>'+
      '<div class="fr-content"><div class="fr-main"><div class="fr-preview"><canvas aria-label="Prévia da moldura na etiqueta"></canvas></div>'+
      '<div class="fr-adjust"><label>Cor principal <input type="color" id="frameColor"></label>'+
      '<label>Recuo <output id="frameInset"></output><input type="range" id="frameRange" min="5" max="21" value="10"></label></div></div>'+
      '<div class="fr-list"></div></div>'+
      '<p role="status">A moldura será uma camada transparente. Ajuste a posição e a ordem em Camadas.</p>'+
      '<button class="primary" id="frameApply">Adicionar moldura</button>';
    const color=dialog.querySelector('#frameColor'),range=dialog.querySelector('#frameRange');
    const apply=dialog.querySelector('#frameApply'),status=dialog.querySelector('p');
    const defaultHint=status.textContent;
    const buttons=dialog.querySelector('.fr-list'),canvas=dialog.querySelector('.fr-preview canvas');
    const scale=520/Math.max(grid.w,grid.h);
    canvas.width=Math.round(grid.w*scale);canvas.height=Math.round(grid.h*scale);
    let choice=0,tick=0;
    function refresh(){
      if(!dialog.open)return;
      const inset=+range.value;
      range.style.setProperty('--p',100*(inset-5)/16+'%');
      dialog.querySelector('output').textContent=fmt(Math.min(grid.w,grid.h)*inset/100)+' mm';
      if(tick)cancelAnimationFrame(tick);
      tick=requestAnimationFrame(()=>{
        tick=0;
        if(!dialog.open)return;
        preview(canvas,s,target,grid,choice,inset,color.value);
        const hint=canvas.cutPaths?.length>1
          ?'O adesivo terá contornos separados. Para juntar os enfeites, aumente o recuo ou escolha uma moldura contínua.'
          :defaultHint;
        if(status.textContent!==hint)status.textContent=hint;
      });
    }
    function choose(id){
      choice=id;color.value=catalog[id].color;
      Array.from(buttons.children).forEach((b,i)=>b.setAttribute('aria-pressed',i===id));
      refresh();
    }
    for(const [id,item] of catalog.entries()){
      const b=document.createElement('button');
      b.innerHTML='<span></span><strong></strong><small></small>';
      b.querySelector('strong').textContent=item.name;b.querySelector('small').textContent=item.style;
      const thumb=render({w:40,h:33,shape:'rect',radius:4},id,10,null,240);
      thumb.setAttribute('aria-hidden','true');
      b.firstChild.append(thumb);b.onclick=()=>choose(id);
      buttons.append(b);
    }
    color.oninput=range.oninput=refresh;
    dialog.onclose=()=>{if(tick)cancelAnimationFrame(tick);dialog.remove()};
    dialog.querySelector('.title button').onclick=()=>dialog.close();
    apply.onclick=async()=>{
      apply.disabled=true;
      try{
        const frame=layer(grid,choice,+range.value,color.value);
        if(projectWeight(s.arts)+frame.src.length>60000000)throw Error('Projeto grande demais. Libere espaço antes de adicionar a moldura.');
        const img=await decode(frame.src);
        if(!dialog.open)return;
        if(selected()!==target)throw Error('A arte mudou. Abra as molduras novamente.');
        dialog.close();changeTab('layers');
        images.set(frame.src,img);
        if(Layers.add(frame))globalThis.GeradorUso?.acao('moldura');
      }catch(e){status.textContent=e.message||'Não foi possível criar a moldura.'}
      finally{apply.disabled=false}
    };
    document.body.append(dialog);dialog.showModal();choose(0);fontsLoaded.then(refresh);
  }
  return {open,catalog,layer,draw,preview};
})();
