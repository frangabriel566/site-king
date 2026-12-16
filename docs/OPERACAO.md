# Guia de operação da loja

Guia curto para quem toca a loja no dia a dia pelo painel
(`/admin`), sem precisar mexer em código.

## Entrar no painel

Acesse `/admin/login` com o e-mail e senha de administrador. Esqueceu a
senha? Use **"Esqueci minha senha"** na própria tela de login: chega um
link por e-mail (precisa da `RESEND_API_KEY` configurada). Sem e-mail
configurado, quem tem acesso ao projeto define uma senha nova com
`npm run admin:create -- --email SEU_EMAIL --remote` (ver README).

## Trocar o banner da home

O topo da home é um banner em tela cheia. Os banners **ativados** em
`/admin/banners` aparecem ali; com mais de um ativado, eles passam em
carrossel na ordem do campo **Ordem no carrossel**. Sem nenhum ativado,
aparece o topo padrão com os textos e a foto da aba **Página inicial**.

1. `/admin/banners` → **Novo banner** (ou o lápis de um existente).
2. Escolha o tipo:
   - **Banner editável** — envie a foto (uma só, serve para celular e
     computador), escreva as frases e escolha fontes e cores. **Adicionar
     foto** cria mais um slide, já com as frases da foto atual: troque só
     o que for diferente. As setas e os números passam de uma foto a outra
     no painel; no site elas passam sozinhas, a cada 6 segundos. Os controles
     "Altura da foto" sobem ou descem a foto; "Escurecer a foto" ajuda o
     texto a aparecer em fotos claras. **Voltar fontes e cores ao padrão**
     retorna à arte aprovada (grafite e dourado).
     **Mostrar frases e botões** (em cada foto) desligado transforma aquela
     foto em arte pronta: aparece inteira, sem frases, botões, selo nem
     clique. Aí há um campo para a arte do computador
     (1920 × 800) e outro para a do celular (1080 × 1350). As frases ficam
     guardadas e voltam ao ligar de novo.
   - **Banner pronto** — uma imagem já feita (Canva, designer), uma só
     para celular e computador, e o link que abre ao tocar. A imagem
     aparece inteira, sem cortes.
3. O "Como fica no site" mostra o banner no celular, na foto que você
   está editando; no computador ele aparece no formato da arte (foto à
   direita, frases à esquerda).
4. **Ativado no site** liga ou desliga o banner; na lista dá para fazer o
   mesmo pelo botão ao lado de cada um, sem abrir.

## Cadastrar um produto novo

1. Antes de mais nada, confira se a **categoria** do produto já existe em
   `/admin/categorias` — se não, crie por lá primeiro.
2. `/admin/produtos` → **Novo produto**.
3. Preencha nome (o slug é gerado automaticamente, mas pode editar),
   descrição, preço e, se for o caso, o "preço de" (para mostrar riscado).
4. Escolha a categoria e o status:
   - **Rascunho**: não aparece na loja, só no painel.
   - **Ativo**: aparece na coleção e pode ser comprado.
   - **Arquivado**: sai da loja sem apagar o histórico de pedidos que já
     usaram esse produto.
5. Marque **Destaque na home** se quiser que ele apareça na seção
   "Destaques" da home.
6. Envie as **imagens** (arraste para reordenar — a primeira é a foto de
   capa do produto na listagem).
7. Cadastre as **variações** (cor × tamanho): clique em **Adicionar
   variação** para cada combinação, preencha cor, cor em hex (aparece como
   bolinha de cor no site), tamanho, SKU (opcional) e estoque.
8. **Salvar produto**.

Editar um produto depois substitui completamente as imagens e variações
pelas que estiverem no formulário no momento de salvar — se você removeu
uma variação sem querer, é só adicionar de volta antes de salvar. As fotos
removidas são apagadas do armazenamento ao salvar (veja "Excluir produto e
fotos guardadas").

## Variações e pedidos

Salvar um produto **mantém as variações** (cor + tamanho) que já existiam:
mesmo registro, só com os valores novos (estoque, SKU, foto). Pedidos e
sacolas continuam apontando para elas.

- **Renomear uma cor** (ex.: "Preto" → "Preto Ônix") mantém a variação e os
  pedidos ligados a ela.
- **Tirar uma cor ou um tamanho**: se ele já foi vendido alguma vez, fica
  **arquivado** — some da loja, do formulário e da tela de estoque, mas os
  pedidos continuam ligados a ele. Se nunca foi vendido, é apagado.
- **Pedido pendente**: ao tirar uma variação que tem pedido aguardando
  pagamento ou WhatsApp, o formulário avisa quais pedidos (sem bloquear).
  Ao confirmar um deles depois, confira o estoque.
- **Recolocar** uma cor/tamanho que foi tirado reaproveita a variação
  arquivada, com o mesmo histórico.

Itens de pedidos que perderam a variação antes desta correção são
religados com `scripts/sql/relink-order-items.sql` (produto + cor +
tamanho), **só depois do deploy da correção**. O script não mexe em
estoque: pedidos confirmados que pularam a baixa são conferidos à mão em
`/admin/estoque`.

## Excluir produto e fotos guardadas

O botão de lixeira em `/admin/produtos` pede confirmação, e a confirmação
diz o que vai acontecer:

- **Nunca vendido** (nenhum pedido, de qualquer status): o produto é
  apagado de vez, com variações e fotos. Não tem como desfazer.
- **Já vendido** ("Este produto está em N pedidos"): o produto é
  **arquivado**:
  - some do site e do painel (lista, estoque, busca, avaliações e os
    seletores de banner e feedback);
  - os pedidos continuam ligados a ele, sem perder nada do histórico;
  - as fotos ficam guardadas;
  - o endereço (slug) e os SKUs ficam livres para um produto novo.

  Se precisar trazer de volta um produto arquivado assim, peça ao
  desenvolvedor: os dados continuam no banco.

**Fotos que saem do site saem do armazenamento.** Ao salvar um produto,
banner, categoria, marca, a logo ou um feedback, as fotos que você tirou ou
trocou são apagadas, junto com a miniatura (e, na logo, os ícones). A
exceção é uma foto que outro registro ainda usa, como a de um produto
duplicado; essa fica.

## Faxina de imagens

`/admin/faxina` encontra fotos guardadas que nada no site usa mais: de
produtos excluídos antes desta versão, de trocas antigas de imagem ou de
formulários que não foram salvos.

1. **Analisar imagens:** só mostra. Lista cada foto sem uso, com miniatura,
   tipo (produto, banner, logo…), tamanho e data de envio ("envio antigo"
   para fotos de antes desta versão), e o tamanho total. Fotos enviadas nas
   últimas 24 horas ficam de fora, porque podem estar num formulário ainda
   aberto.
2. **Apagar N imagens:** pede confirmação e apaga em lotes, mostrando o
   andamento. Cada foto é conferida de novo antes de apagar; se alguém
   passou a usar uma depois da análise, ela fica e o resultado avisa.

O plano gratuito da Cloudflare permite **1.000 exclusões por dia** no
armazenamento de fotos, e cada foto usa duas (foto e miniatura). Numa
faxina muito grande, se o limite acabar, a tela avisa; é só repetir no dia
seguinte. A análise mede o tamanho de até 60 arquivos antigos por vez; se
houver mais, o total aparece com "+ N sem tamanho medido", e a lista vale
do mesmo jeito.

## Frete e pedidos pelo WhatsApp

Enquanto o pagamento online e o Melhor Envio estiverem desligados, a loja
vende pelo WhatsApp e o **frete é combinado na conversa**:

- **"Finalizar compra"** (sacola e sacola lateral) gera o pedido com
  código (ex.: KS0021), válido por 48 h, sem login e sem endereço, e abre
  o WhatsApp com a mensagem pronta. O pedido aparece em
  `/admin/pedidos-whatsapp`; confirme ou cancele por lá.
- A sacola, a mensagem e o pedido mostram **"Frete: a combinar"** e
  **"Total dos produtos"**: o total não inclui o frete. Você informa o
  valor do frete ao cliente na conversa.
- **"Frete: grátis"** quando a sacola passa do valor de frete grátis
  (Configurações → Vitrine) ou o cupom zera o frete — calculado sobre os
  produtos, antes do desconto do cupom.
- A caixa **"Calcular frete e prazo"** (produto e sacola) fica escondida, e
  a etiqueta do Melhor Envio no pedido só aparece com ele ativo em
  **Integrações**.
- O **checkout** (`/checkout`) fica fechado e manda para a sacola. Ele
  volta quando o Mercado Pago **e** o Melhor Envio estiverem ativos em
  Integrações e a cotação de frete no checkout estiver no site (próxima
  atualização).

Os textos de pagamento ("compra segura" e "Formas de pagamento" no rodapé)
têm duas versões em Configurações: **vendas pelo WhatsApp** e **com
pagamento online**. O site mostra a do modo de venda atual; vazia, o texto
não aparece.

## Integrações (Mercado Pago e Melhor Envio)

`/admin/integracoes`, só para administradores. No topo, o **modo de venda
agora**: "Vendas só pelo WhatsApp" ou "Checkout com pagamento online ativo".

**Uma única vez, antes de usar a tela:** crie a chave que criptografa os
tokens (sem ela a tela avisa e não salva nada; o site segue normal):

1. Gere um valor: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`
2. Guarde-o como secret do Worker: `npx wrangler secret put INTEGRATIONS_KEY`
   (cole o valor quando pedir) — ou no painel da Cloudflare: Workers →
   site-king → Configurações → Variáveis e segredos → Adicionar → Secret.
3. Não troque essa chave depois: com outra chave, os tokens salvos deixam
   de abrir e precisam ser colados de novo.

**Para cada serviço:**

1. Escolha o ambiente (**Teste/Sandbox** primeiro), cole o token e
   **Salvar**. Depois de salvo, o token aparece só como `••••3f9a`; para
   trocar, **Substituir**.
2. **Testar conexão**: faz uma chamada real e mostra a conta e o ambiente.
   No Mercado Pago, avisa se o token é de teste e o ambiente é produção
   (ou o contrário).
3. **Ativo**: só liga depois de um teste que passou. Salvar outro token ou
   outro ambiente desliga até um novo teste. Desligar volta o site para o
   WhatsApp na hora, sem deploy.

- **Mercado Pago:** Access Token e a assinatura secreta do webhook. A URL
  do webhook aparece pronta para copiar (cole no Mercado Pago, evento
  Pagamentos).
- **Melhor Envio:** token, e-mail de contato da conta e o CEP de origem (o
  de Configurações). Só ativa com o CEP de origem cadastrado e **todos os
  produtos ativos com peso e medidas**; a tela lista os que faltam, com
  link para editar.
- **Histórico:** quem mudou o quê e quando (nunca os valores).
- As variáveis de ambiente antigas (`MERCADOPAGO_ACCESS_TOKEN`,
  `MELHORENVIO_*`) continuam como reserva enquanto nada estiver salvo no
  painel; salvo no painel, ele decide.
- Até a próxima atualização (cotação no checkout), ativar os dois **não
  abre o checkout**: as vendas continuam pelo WhatsApp, e a tela avisa.

## Dar baixa em pedido / atualizar status

O estoque é baixado **automaticamente** quando o pagamento é confirmado
(via webhook do Mercado Pago) ou, no fluxo WhatsApp, quando você mesmo
marca o pedido como pago. Você não precisa (e não deve) editar o estoque
manualmente por causa de uma venda — isso é para ajustes reais de
inventário, em `/admin/estoque`.

1. `/admin/pedidos` → clique no número do pedido (ou filtre por status /
   busque por nome ou número primeiro).
2. Confira itens, endereço de entrega e dados do cliente.
3. No painel à direita:
   - Mude o **status** conforme o pedido avança (pago → em preparação →
     enviado → entregue), ou **cancelado** se necessário (cancelar uma
     venda já paga devolve as peças ao estoque).
   - Preencha o **código de rastreio** quando despachar.
   - **Salvar**.
4. **Imprimir** gera uma via limpa do pedido (sem menu/sidebar) direto do
   navegador, útil para separar itens ou colar na embalagem.

## Ajustar estoque manualmente

`/admin/estoque` lista toda variação de todo produto, com o número em
destaque em âmbar quando está baixo (5 unidades ou menos). Edite o campo
e clique fora — salva sozinho.

## Saber o que comprar (reposição)

`/admin/reposicao` cruza o estoque com as vendas do site e da loja física
nos últimos 7, 30, 60 ou 90 dias, por cor e tamanho:

- **Acabou e vende** — sem peça nenhuma e vendeu no período;
- **Vai acabar** — tem menos peças do que vendeu no período;
- **Zerado, sem venda no período** — sem sugestão de quantidade.

**Comprar** é o que vendeu no período menos o que ainda tem. Filtre por
categoria, use **Copiar lista** para mandar ao fornecedor ou **Baixar
planilha**. Só conta venda registrada: peça vendida sem dar baixa não entra.

## Cupons

`/admin/cupons` → **Novo cupom**:

- **Código** — salvo em maiúsculas e sem espaços; o cliente pode digitar
  "teste 10" ou "Teste10" que funciona igual.
- **Tipo** — percentual (até 100%), valor fixo em R$ ou **frete grátis**.
  O desconto é sobre os produtos, nunca sobre o frete, e nunca passa do
  subtotal. Percentual e valor fixo podem também dar frete grátis
  ("Também dá frete grátis").
- **Um uso por telefone** — ao confirmar a venda, se o telefone do cliente
  já usou o cupom em outra venda confirmada, o painel avisa (sem bloquear)
  e oferece tirar o desconto.
- **Pedido mínimo** — sobre o subtotal dos produtos. Abaixo dele, o cupom
  fica guardado na sacola ("Faltam R$ X para usar o cupom") e entra sozinho
  quando a sacola chega ao mínimo.
- **Limite de usos** — em branco, sem limite. O uso **só conta quando a
  venda é confirmada** (ou paga): pedido esperando, expirado ou abandonado
  não gasta o limite, e cancelar uma venda confirmada devolve o uso. O
  banco não deixa passar do limite, nem com duas confirmações ao mesmo
  tempo.
- **Começa em / Vale até** — dias inteiros no horário de Brasília (do
  início do primeiro dia até 23:59 do último). Em branco, sem limite.
- **Ativo** — dá para ligar e desligar direto na lista. Desativar é melhor
  que excluir: a lista continua mostrando quantas vezes ele foi usado.

Na lista: **Usos** leva aos pedidos que usaram o cupom (e quais contaram),
e o ícone de corrente **copia o link do cupom**
(`https://gcconceptt.com.br/?cupom=CODIGO`).

**Primeira compra (automático):** em `/admin/cupons`, **Ativar 5%** cria o
cupom `PRIMEIRACOMPRA`. O cliente não digita nada: na finalização, se o CPF
e o telefone dele ainda não têm compra confirmada (site, WhatsApp ou loja
física, esta pelo telefone do cliente cadastrado), o desconto já aparece no
resumo. Basta um dos dois já ter comprado para não valer. Um cupom que o
cliente aplicou fica no lugar dele; os dois não somam. Na compra direta pelo
WhatsApp, que não pede CPF nem telefone, digite o telefone em **Confirmar
venda**: se for a primeira compra, aparece **Aplicar desconto**. Valor,
validade e liga/desliga são como os de qualquer cupom.

**Na loja (sem precisar de conta):**

- **Onde aplicar:** o cliente aplica o cupom na página do produto, na
  sacola ou na sacola lateral, logo abaixo da caixa de frete (ou no lugar
  dela, enquanto ela estiver escondida).
- **O que aparece:** aplicado, mostra "Cupom CODIGO aplicado: -10%" com a
  opção de remover. Aplicado na página do produto, já vem aplicado na
  sacola.
- **Link:** quem abre qualquer página com `?cupom=CODIGO` já fica com o
  cupom e vê o aviso "Cupom CODIGO aplicado".
- **Erros:** cupom inválido, vencido, esgotado ou abaixo do mínimo mostra
  o motivo. Depois de 10 códigos errados em um minuto, o site pede para
  esperar um minuto (proteção contra quem tenta adivinhar códigos).
- **Finalizar compra:** pede só o nome do cliente (lembrado no navegador)
  antes de abrir o WhatsApp. A mensagem traz nome, código do pedido, itens,
  cupom, desconto, frete e total.
- **Recálculo no servidor:** o desconto é sempre calculado no servidor,
  com os preços do banco, e conferido de novo quando o pedido é criado. Se
  o cupom deixou de valer, o cliente vê o motivo e o total sem ele antes
  de seguir. A lista de cupons nunca aparece na loja.

**Confirmar venda com cupom** (`/admin/pedidos-whatsapp`):

- **Telefone:** a janela tem o campo opcional **Telefone do cliente** (com
  DDD), que fica guardado no pedido.
- **Telefone repetido:** se o cupom é de um uso por telefone e o telefone
  já usou o cupom, aparece o aviso com o pedido anterior e o botão
  **Remover desconto**.
- **Limite atingido:** se outras vendas já esgotaram o limite, nada é
  baixado e aparece **Confirmar sem o desconto**.

## Feedbacks de clientes

`/admin/feedbacks` → **Novo feedback**. Só a loja cadastra (não há
formulário público).

- **Nome** completo como quiser — o site mostra sempre "Primeiro nome +
  inicial do sobrenome" (ex.: Carlos M.). O formulário mostra a prévia. O
  mesmo vale para as avaliações de clientes na página do produto.
- **Cidade/UF**, **data**, **nota** (estrelas, opcional) e **texto**
  (opcional se houver imagem). Precisa ter texto ou pelo menos uma imagem.
- **Imagens**: até 10, várias de uma vez. São reduzidas antes de enviar
  (prints de conversa ficam com até 2.400 px para continuar legíveis).
  Cada uma é marcada como **Foto** ou **Print** — o painel já sugere pelo
  formato (print é comprido) — e a ordem muda arrastando ou pelas setas. A
  primeira é a principal do card.
- **Produto relacionado** (busca pelo nome): o feedback também aparece na
  página desse produto. Se o produto for excluído, o feedback continua,
  só sem o vínculo.
- **Ordem** (1 aparece primeiro; sem número, depois, os mais recentes
  primeiro), **Ativo** e **Exibir na home**.

Na lista, ative/desative e ligue/desligue a home direto na linha, e filtre
por ativos/inativos e por home. Excluir pede confirmação e apaga também as
imagens.

No site, "O que nossos clientes dizem" aparece na home (ativos marcados
para a home) e na página do produto (ativos vinculados a ele), em
carrossel: 1 card por vez no celular, 3 no computador, passando sozinho a
cada ~5 s até o cliente tocar ou passar o mouse. Seção vazia não aparece.
Tocar numa imagem abre a tela cheia com todas as imagens daquele feedback
(zoom no toque; no celular, deslize para baixo para fechar).

Os feedbacks **não** entram nos dados estruturados do Google: o
`AggregateRating` da página do produto usa só as avaliações deixadas pelos
próprios clientes (seção "Avaliações"), e só quando existe alguma.

## Configurações gerais

`/admin/configuracoes` reúne o que aparece em vários lugares do site ao
mesmo tempo: nome da loja, logo, WhatsApp (usado tanto no botão flutuante
quanto no checkout via WhatsApp), redes sociais, as frases de envio/frete
grátis que aparecem no rodapé do hero, e a faixa de avisos no topo do
site (com um interruptor para ligar/desligar sem apagar as mensagens).

### Logo

- **Enviar:** em Configurações → Logo, envie um PNG com fundo
  transparente, um SVG ou um WebP. O site guarda uma versão PNG nítida,
  corta a margem transparente em volta e mostra a prévia sobre fundo preto.
- **Onde aparece:** no lugar do nome da loja, no cabeçalho, no menu do
  celular, no rodapé, no menu do painel e na tela de login do painel.
  Todos esses lugares têm fundo escuro, então use uma logo clara ou
  colorida. Clicar na logo leva à página inicial.
- **Ícones:** o ícone da aba do navegador e o de "adicionar à tela inicial"
  são gerados a partir da logo, num quadrado preto, e aparecem como prévia
  logo abaixo dela. Uma logo larga, só com o nome escrito, fica pequena
  nesses ícones; uma logo com símbolo funciona melhor.
- **Salvar:** a logo e os ícones só entram no ar ao clicar em **Salvar
  configurações**.
- **Remover:** "Remover logo (volta ao nome em texto)" e salvar. O site
  volta a mostrar o nome e o ícone padrão.
- **O nome continua:** "King Store" segue no título das páginas, na
  mensagem do WhatsApp e como texto alternativo da logo.

### Vitrine: preço, selos e confiança

Na mesma tela, a seção **Vitrine** define as condições que a loja mostra
nos cards, na página do produto e na sacola. **Campo vazio = não mostrar**:
nada aparece para o cliente sem ter sido definido aqui.

- **Parcelas sem juros** — "3x de R$ 33,30 sem juros". Precisa bater com o
  que o Mercado Pago da loja oferece sem juros.
- **Desconto no Pix (%)** — mostra o preço no Pix. É só exibição: o
  checkout online não aplica o desconto sozinho; a loja precisa honrá-lo
  (ex.: na venda pelo WhatsApp).
- **Frete grátis a partir de (R$)** — zera o frete no checkout a partir
  desse subtotal e alimenta a barra "Faltam R$ X para frete grátis" da
  sacola e a faixa do topo do site.
- **Selo "Novo" por (dias)** — produtos cadastrados há até esse número de
  dias.
- **"Últimas unidades" com até (peças)** — soma o estoque de todas as cores
  e tamanhos do produto.
- **Frase de trocas** e **frase de compra segura** — junto com o frete
  grátis, formam a faixa de confiança embaixo do botão de compra. A frase
  de trocas também entra na faixa de benefícios da home, ao lado do
  WhatsApp e das parcelas.

### Faixa de avisos (topo do site)

Uma mensagem por linha, até 6, de até 90 caracteres cada (com uns 40 ela
cabe inteira no celular). Com o interruptor ligado, as mensagens se
revezam a cada 5 segundos acima do logo, em todas as páginas da loja; o
cliente pode passar pelas setas, e a faixa para quando ele usa as setas
ou põe o mouse em cima. Desligada ou vazia, a faixa mostra a regra de
frete grátis (se houver). Ao falar de frete grátis numa mensagem, use o
mesmo valor da seção Vitrine — é ele que o checkout aplica.

### Vitrines da home

Cada vitrine mostra **só os produtos marcados para ela** no cadastro do
produto → Exibição → **Onde exibir no site**: Lançamentos, Novidades,
Ofertas e Mais vendidos. O produto pode estar em nenhuma, uma ou várias.

- **Ordem**: ao marcar uma vitrine, aparece um campo de ordem. 1 vem
  primeiro; em branco, depois dos numerados, os mais novos primeiro.
- **Produto novo** já vem com **Novidades** marcada (dá para desmarcar).
- **Mais vendidos**: os marcados aparecem primeiro, na ordem escolhida, e
  o resto da vitrine é completado pelos que mais venderam de verdade
  (pedidos confirmados).
- **Ofertas** sem preço promocional: o painel avisa, mas salva — o
  produto aparece com o preço normal.
- Produto **esgotado** sai da vitrine até voltar o estoque (continua
  marcado e no catálogo). Rascunho e arquivado nunca aparecem.
- O **"Ver tudo"** de cada vitrine abre o catálogo só com os produtos
  dela, na mesma ordem.

Na lista de produtos do painel, cada produto mostra suas vitrines (com o
número da ordem) e dá para filtrar por vitrine ou ver os "Sem seção". A
**Etiqueta no card** (Lançamento, Mais vendido, Oferta) é só o selo do
card: não coloca o produto em vitrine nenhuma. **Aparecer primeiro no
catálogo** muda só a ordem "Relevância" de /colecao.

### Rodapé

Os três selos da última linha do rodapé (formas de pagamento, segurança e
privacidade) vêm de Configurações → **Rodapé**. Cada um só aparece se
estiver preenchido. Depois da migration `0002`, eles vêm com os textos que
o site já mostrava ("Cartão, Pix e boleto", "Compra segura", "Dados
protegidos"). Confira se continuam valendo para a loja.

## Categorias: foto e guia de medidas

Em `/admin/categorias`, cada categoria pode ter:

- **Foto** — aparece no círculo da home e no menu do celular, recortada em
  círculo. Sem foto, a loja usa a do primeiro produto da categoria.
- **Guia de medidas** — a tabela que abre em "Guia de medidas" na página de
  cada produto da categoria. Crie a tabela e preencha linha por linha, ou
  use **Colar de uma planilha** (copie as células no Excel/Google Planilhas;
  a primeira linha é o título das colunas). Linhas e colunas vazias são
  descartadas ao salvar. **Sem tabela, o link não aparece** — a loja não
  mostra medidas genéricas. Quando o cliente já escolheu um tamanho, a
  linha dele aparece destacada (a primeira coluna precisa ser o tamanho,
  escrito como na grade do produto: P, M, G…).
