'use strict';
// O controle usa centésimos de milímetro do maior lado. Cada prévia parte
// das medidas originais, sem acumular arredondamentos ao arrastar e voltar.
const Grow=(()=>{
 function plan(s,oneSheet=false,paperShape=false){
  if(s.skip||s.omit?.length)return {error:'Em Folha, reinicie as posições reservadas antes de mudar o tamanho.'};
  const active=s.arts[s.active];
  if(s.mixed&&!active.qty)return {error:'A arte selecionada está sem cópias. Ajuste a quantidade em Imagens.'};
  const before=layout(s);
  if(!before.total)return {error:'Escolha pelo menos uma etiqueta em Imagens.'};
  const f=formatOf(s);
  // Com uma única posição centralizada, cada eixo deve acomodar tanto
  // a margem da grade quanto o deslocamento de calibração da impressora.
  const fill=paperShape&&!s.mixed&&s.grid==='manual'&&s.cols===1&&s.rows===1&&f.shape==='rect';
  const span=(length,margin,shift)=>Math.floor((length-2*Math.max(margin,Math.abs(shift||0)))*100+1e-6);
  const x=fill?span(before.width,s.mx,s.shiftX):Math.round(f.w*100);
  const y=fill?span(before.height,s.my,s.shiftY):f.shape==='circle'?x:Math.round(f.h*100);
  if(fill&&Math.min(x,y)<500)return {error:'A área útil ficou muito pequena. Revise as margens ou a calibração.'};
  const now=Math.max(x,y),min=Math.ceil(499.5*now/Math.min(x,y));
  // Se a tiragem ultrapassa o limite do PDF, ainda podemos reduzir as peças.
  // A quantidade de páginas da grade manual independe do tamanho da arte.
  // A medida de partida pode não caber nas novas linhas e colunas.
  const manual=!s.mixed&&s.grid==='manual';
  const pages=oneSheet?1:manual?Math.min(250,before.pages):
   before.error?(before.pages>250||before.error.includes('250 folhas')?250:1):before.pages;
  if(manual&&before.pages>pages)return {error:oneSheet?
   'Aumente as linhas ou colunas para caber em uma folha.':
   'A grade ultrapassa 250 folhas. Aumente as linhas ou colunas ou reduza as cópias.'};
  const at=n=>({w:Math.round(n*x/now)/100,h:Math.round(n*y/now)/100});
  function fits(n){
   const size=at(n);
   // A ordem de corte da planilha não altera a capacidade da grade.
   const draft=s.mixed?{...s,arts:s.arts.map((a,i)=>i===s.active?
    {...a,format:{...a.format,...size}}:a)}:{...s,...size,flow:''};
   const g=layout(draft);
   return !g.error&&g.pages<=pages;
  }
  // Último valor do controle que, arredondado ao centésimo, ainda cabe
  // nessa largura ou altura. Usa o mesmo limite físico da grade do PDF.
  function last(span,side){
   const units=Math.floor(span*100+1e-6);
   return Math.min(50000,Math.ceil((units+.5)*now/side)-1);
  }
  const w=before.width-2*s.mx,h=before.height-2*s.my;
  const high=Math.min(last(w,x),last(h,y));
  const miss={error:'Não encontramos uma medida que caiba. Revise a quantidade, as margens e a distribuição em Folha.'};
  if(high<min)return miss;
  if(s.mixed){
   const bounds=mixedBounds(min,high,before.error||before.pages>pages?null:now,before.total,fits);
   return bounds?{...bounds,now,pages,at}:miss;
  }
  // O deslocamento da impressora pode invalidar um tamanho intermediário
  // e voltar a caber ao cair uma coluna. Examine os limites de cada grade.
  const upper=new Set(),lower=new Set([min]);
  function edges(span,gap,margin,shift,count,side){
   const inset=2*Math.max(0,Math.abs(shift||0)-margin);
   const auto=s.grid==='auto',end=auto?Math.floor((span+gap+1e-6)/(5+gap)):count;
   for(let i=auto?1:count;i<=end;i++){
    upper.add(last((span+gap-inset)/i-gap,side));
    if(auto&&inset)lower.add(last((span+gap)/i-gap,side)+1);
   }
  }
  edges(w,s.gx,s.mx,s.shiftX,s.cols,x);
  edges(h,s.gy,s.my,s.shiftY,s.rows,y);
  const max=[...upper].sort((a,b)=>b-a).find(n=>n>=min&&n<=high&&fits(n));
  if(!max)return miss;
  const low=[...lower].sort((a,b)=>a-b).find(n=>n>=min&&n<=max&&fits(n));
  return {min:low??max,now,max,pages,at,fill};
 }
 // O encaixe misto pode mudar a ordem das peças. Sonde alguns intervalos
 // antes de refinar a sugestão, limitando o custo dos kits grandes.
 function mixedBounds(min,high,current,total,fits){
  let best=current;
  const trials=total>10000?2:total>500?4:12;
  const base=current??min;
  for(let i=trials;i>=0;i--){
   const n=base+Math.floor((high-base)*i/trials);
   if(n===current||fits(n)){best=n;break}
  }
  if(!best)return null;
  let end=Math.min(high,best+Math.ceil((high-base)/trials)-1);
  for(let i=0;i<(total>10000?3:16)&&best<end;i++){
   const mid=Math.ceil((best+end)/2);
   if(fits(mid))best=mid;
   else end=mid-1;
  }
  return {min:fits(min)?min:current??best,max:best};
 }
 return {plan};
})();
