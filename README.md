# Matriz 3.0 · Estúdio de etiquetas

Crie etiquetas redondas, ovais ou retangulares com imagens e textos. Baixe uma etiqueta em PNG ou organize várias artes em um PDF em tamanho real. O editor funciona no computador e no celular, sem cadastro, e é gratuito para **uso não comercial**.

[Abrir o Gerador](https://gerador.cleber-lopes-souz.workers.dev/) · [Baixar o Matriz para usar offline](https://github.com/cleberlopessouz-boop/Gerador/raw/refs/heads/main/Matriz-publico.html) · [Ler a licença](./LICENSE)

![Matriz mostrando 25 etiquetas de hortelã e 25 de café numa folha A4](./docs/matriz.png)

## Primeira etiqueta

1. Abra o site ou o arquivo `Matriz-publico.html`. Em **Imagens**, escolha **Modelos** para personalizar uma etiqueta pronta ou use **Criar em branco**. Para importar uma arte, selecione a imagem de exemplo e toque em **Trocar**.
2. Em **Formato**, escolha as dimensões da etiqueta. O painel **Ajustar** permite enquadrar, girar e centralizar a arte selecionada. Os mesmos ajustes ficam disponíveis em **Imagens**.
3. Em **Camadas**, inclua textos retos ou curvos e imagens. Arraste a camada na prévia para ajustar sua posição.
4. Em **Imagens**, defina as quantidades e escolha como distribuir as artes. Em **Folha**, compare o aproveitamento do papel.
5. Baixe uma prova em **Corte**. Confira o alinhamento antes de imprimir o PDF em tamanho real.

## Recursos do Gerador

| Onde encontrar | O que fazer |
| --- | --- |
| Imagens → Modelos | Escolha entre oito modelos, incluindo material escolar, despensa, aniversários e horta. Cada escolha cria um projeto separado. Edite os textos em Camadas. |
| Imagens → Planilha | Escolha um CSV ou cole células com os cabeçalhos. Confira a prévia, escolha as colunas e crie o projeto. |
| Camadas → QR Code | Informe um texto ou link de até 500 caracteres. Ajuste o tamanho e a posição sem cortar a margem branca. Teste a leitura na prova impressa. O QR é o mesmo em todas as cópias dessa arte. |
| Imagens → Numerar | Crie uma série em branco, adicione um número sobre a arte selecionada ou substitua um texto. Ajuste a camada em Camadas e os valores em Editar lista. |
| Folha → Gabaritos de folha | Procure pelo código da cartela, marca ou medida. Confira a [lista de medidas e fontes](./docs/gabaritos.md). O gabarito preserva as artes e a calibração, reinicia as posições e desativa as linhas de corte. |
| Folha → Posições da primeira folha | Use **Começar em** para pular o início da folha ou **Escolher posições** para marcar os espaços disponíveis. **Reiniciar** libera todos os lugares. |
| Corte → Verificar impressão | Confira os avisos de baixa resolução, proximidade do corte e tamanho dos QR Codes. O Gerador também verifica o projeto antes de gerar o PDF. |
| Formato → Exportar PNG | Escolha uma arte ou registro e baixe uma única etiqueta. Opções de 150, 300 e 600 dpi, com fundo transparente e contorno independentes. O painel avisa quando precisa reduzir a resolução para poupar memória. |
| Meus projetos → Baixar backup | Guarde a biblioteca em um arquivo `.matriz-backup.json`. Em outro aparelho, use **Restaurar backup**. O editor cria cópias sem substituir projetos existentes. Em telas pequenas, abra **Meus projetos** pelo nome do projeto. |

### Numerar e reaproveitar uma cartela

Para gerar **001 a 1000**, toque em **Numerar**, informe início 1, fim 1000 e 3 dígitos mínimos. O prefixo `A-` gera `A-001`, `A-002` e assim por diante. Você pode usar uma ordem decrescente, ajustar o intervalo entre os números e imprimir várias cópias de cada um. O novo projeto usa uma lista com até 1.000 números. Mantenha `{Número}` no texto da camada para mostrar o valor de cada registro.

Escolha primeiro o gabarito da cartela. Se só restarem livres os espaços 2, 6 e 11, toque em **Escolher posições → Limpar seleção** e marque esses três números. A prévia e o PDF preenchem os lugares da esquerda para a direita, de cima para baixo. A quantidade total é preservada. As etiquetas que sobrarem começam na posição 1 de uma folha nova. Para imprimir só nessa cartela, ajuste a quantidade para três. Se mudar o número de linhas ou colunas, revise a seleção antes de imprimir.

### Exemplo de planilha

Cole estes dados no editor ou salve-os como CSV em UTF-8. Para arquivos do Excel, exporte a aba para CSV ou copie as células diretamente.

```csv
Nome;Turma;Quantidade
Ana Lima;3º A;2
João Costa;4º B;1
Lia Silva;2º C;3
```

Com o modelo **Material escolar**, use **Nome** na primeira linha, **Turma** na segunda e **Quantidade** para o número de cópias. Com a opção **Usar a arte selecionada**, os campos substituem os textos visíveis de cima para baixo na lista de camadas. Para personalizar uma frase, escreva por exemplo `Aluno · {Nome}` em uma camada de texto. **Editar lista** permite atualizar os registros.

Escolha uma linha por texto visível do modelo. Se precisar de outro campo, adicione e posicione uma camada de texto antes de importar ou desative **Usar a arte selecionada** para começar em branco.

O editor aceita vírgula, ponto e vírgula e tabulação. Use até três campos de texto por etiqueta, 180 caracteres por célula, 1.000 registros, 2 MB, 10.000 etiquetas e 250 folhas por lote. Em aparelhos com pouca memória, prefira lotes menores. Somente as colunas selecionadas e as quantidades ficam no projeto.

## Licença de uso

O Matriz está disponível sob a [PolyForm Noncommercial License 1.0.0](./LICENSE). Você pode usar e adaptar o programa para fins não comerciais. Ao redistribuir o software, inclua os termos ou o [endereço oficial da licença](https://polyformproject.org/licenses/noncommercial/1.0.0) e preserve os avisos exigidos.

A restrição abrange o uso comercial do próprio editor, inclusive para produzir etiquetas destinadas à venda. Para esse tipo de uso, obtenha autorização separada do titular dos direitos. Consulte a licença completa para as finalidades permitidas, inclusive as regras específicas para instituições. A fonte DM Sans segue a [SIL Open Font License 1.1](./dist/OFL.txt).

Os QR Codes usam uma cópia local do [uqr 0.1.3](./dist/qr.js), com a licença MIT de Project Nayuki e Anthony Fu incluída no código e na edição portátil.

## Publicar na Cloudflare

O Gerador usa a pasta raiz do repositório e a branch `main`. Em **Configurações → Compilações**, use `npm run build` para compilar e `npx wrangler deploy --assets ./site --name gerador --compatibility-date 2026-01-01` para implantar. Ao criar uma cópia, substitua `gerador` pelo nome do seu Worker. A pasta `site/` reúne as imagens, os scripts, os ícones e os arquivos necessários para reabrir o site sem internet.

## Publicar na Vercel

Em [Novo projeto na Vercel](https://vercel.com/new), importe o repositório, mantenha a pasta raiz, selecione **Other** e clique em **Deploy**. O arquivo `vercel.json` define o comando `node tools/build.cjs` e a saída `site/`. A [integração com Git](https://vercel.com/docs/git) publica as atualizações da branch de produção. Mantenha a mesma URL para que cada navegador encontre sua biblioteca.

## Trabalhar no código

Use Node.js 20 ou superior com o npm. As dependências do navegador já estão no repositório.

| Comando | Resultado |
| --- | --- |
| `npm test` | Testa distribuição, posições, gabaritos, numeração, planilhas, modelos, QR Codes, projetos, backup, calibração, revisão, PNG, PDF e cache offline |
| `npm start` | Gera o site e inicia a prévia em http://127.0.0.1:4174 |
| `npm run build` | Gera a pasta de publicação `site/` |
| `npm run offline` | Gera uma cópia portátil em `Matriz-publico.html` |

Edite as fontes em `dist/`. A pasta `examples/` contém as imagens públicas, os ícones e o manifesto. Após alterar o código, execute `npm test` e `npm run offline` e inclua o HTML atualizado no commit. Depois da publicação, o navegador ativa o novo cache quando termina de baixar os arquivos. Reabra o editor para ver as mudanças.

## Uso offline e impressão

Aguarde “Offline pronto” no primeiro acesso com internet. O menu do navegador permite instalar o editor nos dispositivos compatíveis. Em um app recém-instalado, abra o editor online uma vez antes de sair da rede.

A biblioteca fica no navegador. Use **Salvar projeto** para fazer backup ou transferir um arquivo para outro aparelho. Os projetos podem incluir imagens pessoais, por isso guarde-os fora do repositório.

Em **Corte**, a verificação estima a resolução no tamanho impresso e alerta abaixo de 150 ppp. Ela considera a distância das camadas até a borda e o tamanho dos módulos do QR Code. A análise é local e os avisos permitem continuar. A leitura do código e o alinhamento dependem da impressão. Baixe uma prova sem imagens e imprima a 100% em papel comum. Confira a régua e ajuste a posição antes de imprimir em adesivo. Teste o QR Code com o celular.
