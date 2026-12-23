'use strict';
// Sempre parta da composição original ao mover o controle. Isso evita acumular
// arredondamentos e permite descartar a prévia sem alterar o projeto.
const GrowArt=(()=>{
 function resize(project,{w,h},warnings=[],fitInside=false){
  const f=formatOf(project),oldH=f.shape==='circle'?f.w:f.h;
  if(f.shape==='circle')h=w;
  if(!Number.isFinite(w)||!Number.isFinite(h)||bounded('w',w)!==w||bounded('h',h)!==h)
   throw Error('Confira as medidas da etiqueta.');
  if(w===f.w&&h===oldH)return {};
  // Mudando a proporção do retângulo, mantenha as camadas juntas e
  // centralizadas no espaço comum. Não estique textos, logos ou códigos.
  const ratio=fitInside?Math.min(w/f.w,h/oldH):Math.max(w,h)/Math.max(f.w,oldH);
  let limited=false;
  function scale(n,[min,max]){
   const value=+(n*ratio).toFixed(2);
   const result=clamp(value,min,max);
   if(result!==value)limited=true;
   return result;
  }
  const size={w,h};
  if(f.shape==='rect')
   size.radius=scale(Math.min(f.radius,f.w/2,oldH/2),limits.radius);
  // O desenho inteiro muda de escala, inclusive as camadas travadas e ocultas.
  // A trava, o ângulo e os efeitos relativos ao tamanho da fonte continuam iguais.
  function layer(item){
   if(item.type==='base')return item;
   const next={...item,x:scale(item.x,limits.dx),y:scale(item.y,limits.dy),size:scale(item.size,[.1,500])};
   if(item.type==='text'&&item.arc!=='straight')next.radius=scale(item.radius,[.1,500]);
   return next;
  }
  const arts=project.arts.map((art,index)=>{
   if(project.mixed&&index!==project.active)return art;
   // A imagem de fundo já é ajustada ao formato por imageRatio(). Apenas os
   // deslocamentos têm unidade física. A lista guarda as variáveis no modelo.
   const next={...art,dx:scale(art.dx,limits.dx),dy:scale(art.dy,limits.dy),layers:art.layers.map(layer)};
   if(art.sticker)next.sticker=scale(Math.min(art.sticker,.3*Math.min(f.w,oldH)),[.01,limits.sticker[1]]);
   if(project.mixed)next.format={...art.format,...size};
   return next;
  });
  if(limited)warnings.push('Alguns elementos atingiram o limite de tamanho ou posição. Confira a prévia.');
  return project.mixed?{arts}:{...size,arts};
 }
 return {resize};
})();
