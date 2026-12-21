'use strict';
// Silhueta de impressão em mm. Mede a distância da arte numa grade de resolução limitada.
// O caminho serve para a borda branca, o PDF, os contornos de teste e o SVG.
const Stickers=(()=>{
 function trace(alpha,w,h,mmW,mmH,border){
  const dx=mmW/w,dy=mmH/h,diag=Math.hypot(dx,dy),dist=new Float32Array(w*h);
  for(let j=0;j<dist.length;j++)dist[j]=alpha[4*j+3]>=45?0:1e4;
  for(const step of [1,-1]){
   for(let j=step===1?0:w*h-1;j>=0&&j<w*h;j+=step){
    const x=j%w,k=j-w*step;
    const before=x-step>=0&&x-step<w,after=x+step>=0&&x+step<w;
    if(before)dist[j]=Math.min(dist[j],dist[j-step]+dx);
    if(k>=0&&k<dist.length)dist[j]=Math.min(dist[j],dist[k]+dy,before?dist[k-step]+diag:1e4,after?dist[k+step]+diag:1e4);
   }
  }
  const stride=w+1,edges=new Map();
  const edge=(a,b)=>{if(!edges.has(a))edges.set(a,[]);edges.get(a).push(b)};
  const filled=i=>dist[i]<=border;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const i=y*w+x;if(!filled(i))continue;
   const a=y*stride+x,b=a+1,c=b+stride,d=c-1;
   if(!y||!filled(i-w))edge(a,b);
   if(x===w-1||!filled(i+1))edge(b,c);
   if(y===h-1||!filled(i+w))edge(c,d);
   if(!x||!filled(i-1))edge(d,a);
  }
  const paths=[];
  for(const start of edges.keys()){
   const pts=[];let k=start,area=0;
   do{
    const arr=edges.get(k);if(!arr)break;
    const v=arr.pop();if(!arr.length)edges.delete(k);
    const x=k%stride,y=Math.floor(k/stride);
    area+=x*Math.floor(v/stride)-y*(v%stride);
    pts.push([x*dx,y*dy]);k=v;
   }while(k!==start);
   // Preencha buracos internos e descarte ruído de um pixel.
   if(k!==start||area<=2)continue;
   const step=Math.max(1,Math.floor(pts.length/350)),smoothed=[];
   for(let i=0;i<pts.length;i+=step){
    const a=pts[(i+pts.length-step)%pts.length],b=pts[i],c=pts[(i+step)%pts.length];
    smoothed.push([0,1].map(j=>+((a[j]+b[j]*2+c[j])/4).toFixed(3)));
   }
   paths.push(smoothed);
  }
  return paths.sort((a,b)=>b.length-a.length).slice(0,64);
 }
 function paths(ctx,list){
  ctx.beginPath();
  for(const points of list){
   points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
  }
 }
 function guide(ctx,list,s){
  if(!s.guide)return;
  ctx.save();paths(ctx,list);ctx.strokeStyle=s.color;ctx.lineWidth=s.line;
  ctx.lineJoin='round';if(s.stroke==='dash')ctx.setLineDash([1,.7]);
  ctx.stroke();ctx.restore();
 }
 function paint(canvas,g,s,im,opaque){
  const border=Math.min(s.sticker,Math.min(g.w,g.h)*.3);
  const scale=stickerScale(g,border);
  const content=surface(canvas.width*scale,canvas.height*scale);
  paintLabel(content,g,{...s,guide:false,sticker:0,bg:'transparent'},im);
  const render=c=>{
   const ctx=c.getContext('2d');
   ctx.drawImage(content,c.width*(1-scale)/2,c.height*(1-scale)/2,c.width*scale,c.height*scale);
  };
  const r=Math.min(7/border,480/Math.max(g.w,g.h)),mask=surface(g.w*r,g.h*r);
  const m=mask.getContext('2d',{willReadFrequently:true});render(mask);
  const list=trace(m.getImageData(0,0,mask.width,mask.height).data,mask.width,mask.height,g.w,g.h,border);
  const ctx=canvas.getContext('2d');
  ctx.clearRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#fff';
  if(opaque)ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.save();ctx.scale(canvas.width/g.w,canvas.height/g.h);
  paths(ctx,list);ctx.fill();ctx.restore();
  render(canvas);
  canvas.cutPaths=list;
  if(!opaque&&s.guide){
   ctx.save();ctx.scale(canvas.width/g.w,canvas.height/g.h);
   guide(ctx,list,{...s,line:Math.max(s.line,1.15*g.w/canvas.width)});ctx.restore();
  }
  content.width=mask.width=1;
 }
 return {trace,paint,guide};
})();
