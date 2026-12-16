# Analytics — eventos do site

O que o site manda para o Google Analytics e o que precisa ser configurado
fora do código. Os números são vistos em analytics.google.com: a página
Analytics do painel foi retirada a pedido da loja (dez/2026).

## Eventos (dataLayer → GTM-PG7DW73X → GA4 G-NPKKW846TD)

| Evento | Quando | Onde no código |
| --- | --- | --- |
| `view_item` | Página de produto aberta (1× por produto por visita à página) | `components/shop/buy-box.tsx` |
| `add_to_cart` | Item entra na sacola (qualquer botão) | `lib/cart/context.tsx` (`addItem`) |
| `begin_checkout` | Checkout aberto com sacola (1× por sacola por aba) | `components/shop/checkout-wizard.tsx` |
| `purchase` | Página do pedido mostra o pedido **confirmado no banco** (pago/confirmado); 1× por pedido por navegador | `components/shop/purchase-tracker.tsx` |
| `click_whatsapp` | Conversa com a loja aberta pelo site (`link_location`, `page_type`, `product_id`, `product_name`) | `components/shop/whatsapp-click-tracker.tsx` + botões de pedido |

Consentimento (LGPD): Consent Mode v2 começa **negado** e passa a
concedido quando o cliente toca em “Aceitar” no aviso de cookies
(`lib/analytics/consent.ts`). Os eventos levam só dados de produto e de
pedido — nada de nome, e-mail, telefone, CPF ou endereço.

## Configuração externa (uma vez)

### 1. GTM — fazer os eventos chegarem ao GA4

1. tagmanager.google.com → contêiner **GTM-PG7DW73X** → Administrador →
   **Importar contêiner** → arquivo `docs/gtm/king-store-eventos.json` →
   espaço de trabalho atual → **Mesclar** → **Renomear tags, acionadores e
   variáveis conflitantes**.
2. Confira que o contêiner já tem a **Tag do Google** com o ID
   `G-NPKKW846TD` disparando em todas as páginas (é ela que carrega o GA4;
   as tags importadas só enviam os eventos). Se não houver, crie: Nova tag →
   Tag do Google → ID `G-NPKKW846TD` → acionador *Initialization - All Pages*.
3. **Visualizar** (Tag Assistant) em gcconceptt.com.br: abra um produto,
   adicione à sacola, abra o checkout e clique no WhatsApp — os eventos
   `view_item`, `add_to_cart`, `begin_checkout` e `click_whatsapp` devem
   disparar as tags importadas.
4. **Enviar** (publicar) o contêiner.

### 2. GA4 — dimensões do WhatsApp e evento-chave

1. analytics.google.com → Administrador → **Definições personalizadas** →
   Criar dimensões personalizadas (escopo **Evento**):
   `link_location`, `page_type`, `product_name`.
2. Administrador → **Eventos-chave**: marque `purchase` (normalmente já vem
   marcado) e, se quiser, `click_whatsapp`.
