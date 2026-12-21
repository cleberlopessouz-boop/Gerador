// Apenas a rota de escrita. Os relatórios ficam na conta Cloudflare.
// Arquivos estáticos são servidos diretamente, sem depender desta função.
const site = 'https://gerador.cleber-lopes-souz.workers.dev';
const acoes = new Map(Object.entries({
  visita:'Abertura', pdf:'Gerar PDF', amostra:'Testar uma etiqueta', reimpressao:'Reimprimir',
  png:'Exportar PNG', zip:'PNG em lote', svg:'Exportar SVG', recorte:'Remover fundo',
  foto_editada:'Editar imagem', qr:'QR Code', barras:'Código de barras', kit:'Kit de festa',
  modelo:'Modelo pronto', planilha:'Planilha', numeracao:'Numeração', datas:'Série de datas',
  custos:'Calcular custos', simulacao:'Simular aplicação', prova:'Prova de impressão',
  molde:'Molde de teste', rotulo:'Medir embalagem', encaixe:'Encaixe de folha',
  galeria:'Galeria da lista', extras:'Cópias extras', formas:'Adicionar forma',
  revisao:'Verificar impressão', calibracao:'Calibrar', figurinha:'Figurinha', moldura:'Moldura',
  planilha_ajuste:'Encaixar texto na lista', modelo_favorito:'Usar favorito como modelo',
  projeto:'Novo projeto', backup:'Backup da biblioteca'
}));
// Os únicos nomes aceitos vêm dos catálogos públicos, nunca dos projetos.
const temas = ['Arco-íris','Espaço','Jardim','Fundo do mar','Dinossauro','Borboletas',
  'Futebol','Balão de ar quente'];
const modelos = ['Material escolar','Despensa','Lembrancinha','Organização','Aniversário',
  'Geleia caseira','Biblioteca','Horta','Clube do gato','Sol de bolso','Viagem espacial',
  'De coração','Cartão de visita','Agradecimento','Tag de presente','Lugar à mesa',
  'Lápis e canetas','Casa de chá','Convite de festa','Temperos'];
const campos = ['acao','valor','ativo','dispositivo','origem'];
function ponto(dados, pais) {
  if (!dados || typeof dados!=='object' || Object.keys(dados).length!==campos.length ||
      !campos.every(c=>Object.hasOwn(dados,c))) return;
  const {acao,valor,ativo,dispositivo,origem}=dados;
  if (!acoes.has(acao) || !Number.isInteger(valor) || ![0,1].includes(ativo) ||
      !['celular','computador','tablet'].includes(dispositivo) ||
      !['direto','busca','social','github','outro','interno'].includes(origem)) return;
  const visita=acao==='visita', pdf=['pdf','amostra','reimpressao'].includes(acao);
  const catalogo=acao==='kit'?temas:acao==='modelo'?modelos:null;
  if (visita && ativo) return;
  if (catalogo ? valor<0||valor>=catalogo.length :
      pdf ? valor<1||valor>10000||(acao==='amostra'&&valor!==1) : valor!==0) return;
  return {
    indexes:[acao],
    blobs:[acoes.get(acao),dispositivo,origem,/^[A-Z]{2}$/.test(pais)?pais:'XX',catalogo?.[valor]||'',acao],
    doubles:[+visita,ativo,+!visita,+pdf,pdf?valor:0,+(acao==='kit')]
  };
}
const responder=status=>new Response(null,{status,headers:{'Cache-Control':'no-store'}});
export default {
  async fetch(request,env) {
    if(request.url!==site+'/api/uso')return responder(404);
    if(request.method!=='POST')return responder(405);
    const headers=request.headers,source=headers.get('Sec-Fetch-Site');
    if(headers.get('Origin')!==site || (source && source!=='same-origin'))return responder(403);
    if(headers.get('DNT')==='1'||headers.get('Sec-GPC')==='1')return responder(204);
    if(headers.get('Content-Type')?.split(';')[0].trim().toLowerCase()!=='application/json' ||
       headers.has('Content-Encoding'))return responder(415);
    // Um único evento pequeno. Limite efetivo mesmo sem Content-Length.
    if(Number(headers.get('Content-Length'))>256)return responder(413);
    let point;
    try {
      if(!request.body)return responder(400);
      const reader=request.body.getReader(), bytes=new Uint8Array(256);
      let offset=0;
      while(true){
        const {done,value}=await reader.read();
        if(done)break;
        if(offset+value.byteLength>bytes.length){
          void reader.cancel().catch(()=>{});
          return responder(413);
        }
        bytes.set(value,offset);offset+=value.byteLength;
      }
      point=ponto(JSON.parse(new TextDecoder().decode(bytes.subarray(0,offset))),request.cf?.country);
    } catch { return responder(400) }
    if(!point)return responder(400);
    try {
      env.USO.writeDataPoint(point);
      return responder(204);
    } catch { return responder(503) }
  }
};
