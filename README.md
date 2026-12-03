# HubSpot Email MCP — AmorSaúde v4.3.0

Servidor MCP (Node, HTTP streamable) usado pelo time de CRM no Claude para:

1. **Criar** e-mails de marketing no HubSpot a partir do Figma: clona o template base e preenche os widgets.
2. **Inspecionar e corrigir** e-mails já cadastrados: links de CTA, links de imagem, src das imagens e redes sociais. Vale também para e-mails publicados e automatizados usados em workflows.

Deploy: Railway, `https://mcp-email-hubspot-production.up.railway.app/mcp`, com redeploy a cada push na `main`.

---

## Tools

### Criação

| Tool | O que faz |
|---|---|
| `montar_email_hibrido` | **[Principal]** Clona o e-mail base do `modelo` escolhido (`amorsaude` ou `dentalvidas`) e preenche os widgets (`banner_hero`, `texto_intro`, `cta_principal`…) com o conteúdo do Figma. Aplica `utm_campaign` nos links com o parâmetro vazio. |
| `exportar_figma_para_hubspot` | Exporta um nó do Figma pela API REST (preserva a transparência) e sobe no File Manager. Avisa quando o PNG tem fundo branco opaco. |
| `upload_asset` | Baixa uma imagem de uma URL e sobe no File Manager. |
| `atualizar_email_rascunho` | Troca o nome ou o assunto de um rascunho. |
| `notificar_crm` | Manda mensagem no Slack com o botão para o rascunho. |

### Modelos (v4.4)

O MCP não adivinha o modelo: quem pede o e-mail passa `modelo` em `montar_email_hibrido` (padrão `amorsaude`).

| Modelo | Template no Design Manager | E-mail base clonado | Rodapé | Remetente | Assinatura |
|---|---|---|---|---|---|
| `amorsaude` | `/amorsaude-base-template-v5.html` | `229356192912` (`HUBSPOT_BASE_AMORSAUDE`) | `gerarHtmlFooter` (index.js) | AmorSaúde, naoresponda@amorsaude.com | Marketing AmorSaude (herdada do base) |
| `dentalvidas` | `/dentalvidas-base-template-v2.html` | `229354146334` (`HUBSPOT_BASE_DENTALVIDAS`) | `gerarHtmlFooterDentalVidas` (dentalvidas.js) | DentalVidas, planos@dentalvidas.com.br | Marketing DentalVidas `2851546055`, escritório `170688415851` |

**Cabeçalho (v4.4):** os templates não têm cabeçalho fixo. O cabeçalho é o widget `header` (image_email), sempre o primeiro bloco, com a imagem exportada do Figma de cada e-mail. Sem ele o e-mail sai sem cabeçalho e a resposta traz um `aviso`.

**Templates antigos, não editar:** `/amorsaude-base-template.html` (header teal fixo; bases `213581795902` V2 e `213359251380` V1) e `/dentalvidas-base-template.html` (logo DV fixo; base `229242848061`). Em 03/12/2026 eram usados por 84 e-mails, 51 deles automáticos ativos em fluxos. Tirar o cabeçalho desses arquivos tiraria o cabeçalho de todos esses e-mails.

Widgets do `dentalvidas`: `header`, `banner_hero`, `texto_intro`, `texto_corpo`, `bloco_lista`, `bloco_especial`, `texto_complementar`, `cta_principal`, `cta_secundario`, `texto_condicoes` e `footer_fixo` (automático). O MCP aplica o recuo lateral do Figma nos blocos rich_text. Um widget que não existe no modelo é recusado com a lista dos válidos.

O "Clique aqui" do rodapé DentalVidas usa só `{{ unsubscribe_link }}`, nunca `{{ unsubscribe_link_all }}`, para não descadastrar o contato dos e-mails do AmorSaúde.

**Alterar o template DentalVidas:** edite `dentalvidas.js`, rode `node templates/gerar-dentalvidas-template.js` e suba `templates/dentalvidas-base-template-v2.html` no Design Manager (`PUT /cms/v3/source-code/published/content/dentalvidas-base-template-v2.html`). O template AmorSaúde atual é `templates/amorsaude-base-template-v5.html`, editado à mão. O endpoint `validate` da API acusa erros de dnd falsos em templates de e-mail (acusa o mesmo no template AmorSaúde, que funciona). Os e-mails já criados não mudam. O e-mail base guarda o HTML de exemplo dos widgets: se mudar o rodapé, atualize também o base.

**Novo modelo:** crie o template e o e-mail base, e acrescente uma entrada em `MODELOS` (index.js).

### Inspeção e atualização de e-mails existentes (v4.2)

| Tool | O que faz |
|---|---|
| `inspecionar_links` | Lista todos os links e imagens do e-mail, cada um com um `link_id` (ex.: `module_123#2`), o tipo, o texto ou alt, a URL, as UTMs separadas e alertas. |
| `atualizar_links` | Troca URLs de links ou o `src` de imagens. Modo `previa` (padrão) ou `aplicar`. |
| `substituir_imagem` | Exporta a imagem nova (Figma ou URL), sobe no File Manager e troca o `src` no e-mail. Também pode trocar o alt e o link de clique. Recalcula a altura das imagens de módulo. |

### Diagnóstico

`inspecionar_secoes`, `inspecionar_widgets`, `debug_email_raw`, `listar_emails`.

---

## Como funciona a atualização de links e imagens

**Tipos que `inspecionar_links` reconhece:**

| Tipo | Onde está no e-mail |
|---|---|
| `cta` | Módulo de botão nativo (`destination`) ou `<a>` com estilo de botão dentro de HTML |
| `link_imagem` | `link` de um módulo de imagem, ou `<a>` que envolve um `<img>` |
| `link_texto` | `<a>` comum dentro de rich text |
| `link_social` | URLs do módulo de redes sociais |
| `imagem_src` | `img.src` de um módulo ou `<img src>` dentro de HTML. O campo `link_da_imagem` aponta para o link de clique dessa imagem. |

**Regras de segurança:**
- Sempre rodar `previa` antes de `aplicar`, com confirmação do usuário entre os dois.
- `link_id` troca exatamente uma ocorrência. Mandar junto `url_atual` funciona como trava: se o link mudou desde a inspeção, nada é gravado.
- `url_atual` sem `link_id` troca todas as ocorrências daquela URL (dá para restringir com `widget_key`).
- O HTML nunca é reescrito: só o trecho da URL muda, e o `&amp;` original é preservado.
- Links que são só um token HubL (`{{ unsubscribe_link }}` etc.) ficam marcados como **protegidos** e não podem ser alterados.
- Links com personalização (`{{ contact.firstname }}` dentro da URL) podem ser alterados. A URL nova é gravada exatamente como foi enviada.
- Depois de gravar, a tool relê o e-mail e confere cada alvo (`conferencia.ok`).
- `substituir_imagem` só sobe arquivo no modo `aplicar`. Se o nome do arquivo novo for igual ao da imagem atual, a tool avisa: o overwrite trocaria a imagem em **todos** os e-mails que a usam.

**E-mails publicados e automatizados (workflows):**
- A alteração vai para a versão de **rascunho** do e-mail (`PATCH /marketing/v3/emails/{id}/draft`). A versão no ar continua igual até alguém publicar.
- Para publicar: botão **Atualizar** no editor do HubSpot (`editUrl`), ou `publicar=true`, que chama `POST /marketing/v3/emails/{id}/publish`. Esse endpoint exige Marketing Hub Enterprise ou o add-on transacional.
- `publicar=true` só é aceito para `AUTOMATED_EMAIL`. Num `BATCH_EMAIL`, publicar dispara o envio.
- Se o e-mail publicado já tinha alterações não publicadas no rascunho, a tool avisa, porque elas também entram ao publicar.
- Para desfazer antes de publicar: `POST /marketing/v3/emails/{id}/draft/reset`.

**Limitação:** e-mails do template codificado (`/amorsaude-base-template.html`) não têm seções arrastáveis. Neles, todos os widgets são listados, e links escritos direto no arquivo do template (Design Manager) não aparecem.

### Fluxo sugerido no Claude

```
inspecionar_links(email_id)                                  → localizar o link_id
atualizar_links(email_id, alteracoes=[{link_id, url_atual, url_nova}])          → prévia
  ↳ usuário confirma
atualizar_links(..., modo="aplicar")                         → grava e confere
substituir_imagem(email_id, link_id, figma_file_key, figma_node_id, nome_arquivo, modo="aplicar")
```

---

## Variáveis de ambiente

| Variável | Obrigatória | Descrição |
|---|---|---|
| `HUBSPOT_TOKEN` | Sim | Token do Private App. Escopos: `content`, `files`, `marketing-email` (e `transactional-email` para publicar) |
| `MCP_SECRET` | Sim (produção) | Bearer aceito em `/mcp` |
| `OAUTH_CLIENT_ID` / `OAUTH_CLIENT_SECRET` | Sim (produção) | Credenciais do fluxo OAuth do conector no Claude |
| `SLACK_WEBHOOK_URL` | Para `notificar_crm` | Webhook do canal do CRM |
| `FIGMA_TOKEN` | Para Figma | Personal Access Token do Figma |
| `HUBSPOT_BASE_AMORSAUDE` | Não | E-mail base do modelo `amorsaude` (padrão `229356192912`, V5 sem cabeçalho fixo) |
| `HUBSPOT_BASE_DENTALVIDAS` | Não | E-mail base do modelo `dentalvidas` (padrão `229354146334`, V2 sem cabeçalho fixo) |

`HUBSPOT_TEMPLATE_ID` e `HUBSPOT_TEMPLATE_ID_DENTALVIDAS` não são mais lidos desde a 4.4 (apontavam para os bases com cabeçalho fixo).
| `HUBSPOT_ACCOUNT_ID` | Não | Portal (padrão `5338832`) |
| `HUBSPOT_BUSINESS_UNIT_ID` | Não | Marca (padrão `255144`, AmorSaúde) |
| `PORT` | Não | Porta (padrão `3000`) |

---

## Estrutura

```
index.js        servidor HTTP + OAuth + tools + MODELOS
dentalvidas.js  widgets, rodapé e exemplos do modelo DentalVidas
links.js        extração e substituição de links/imagens (funções puras, sem API)
templates/      HTML dos templates do Design Manager (AmorSaúde v5, DentalVidas v1/v2) e gerador do DentalVidas
```

## Teste local

```bash
npm install
HUBSPOT_TOKEN=... MCP_SECRET=teste PORT=3000 npm start
curl http://localhost:3000/health   # {"status":"ok","version":"4.4.0"}

curl -s -X POST http://localhost:3000/mcp \
  -H "Authorization: Bearer teste" -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"inspecionar_links","arguments":{"email_id":"<ID>"}}}'
```

## Histórico

- **4.4.0**: cabeçalho sai dos templates e vira o widget `header` (imagem exportada do Figma de cada e-mail), nos dois modelos. Templates e bases novos (AmorSaúde v5 `229356192912`, DentalVidas v2 `229354146334`); os antigos ficam para os e-mails já criados.
- **4.3.0**: padrão do base AmorSaúde corrigido para a V2 (213581795902, a mesma do Railway); parâmetro `modelo` em `montar_email_hibrido` e modelo `dentalvidas` (template, rodapé, remetente e assinatura próprios).
- **4.2.0**: `inspecionar_links`, `atualizar_links` e `substituir_imagem`, com suporte a e-mails publicados e automatizados.
- **4.1.0**: `exportar_figma_para_hubspot` e checagem de fundo branco.
- **4.0.0**: footer como widget `footer_fixo`, UTMs automáticas.
