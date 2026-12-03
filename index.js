import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";
import axios from "axios";
import express from "express";
import FormData from "form-data";
import sharp from "sharp";
import {
  extrairLinks, resumoItem, aplicarOperacoes, resolverAlvos, urlValida, avisosDaUrlNova, normalizarUrl,
} from "./links.js";
import {
  DV_WIDGETS, DV_SUBSCRIPTION_ID, DV_OFFICE_LOCATION_ID, gerarHtmlFooterDentalVidas, envolverBlocoDentalVidas,
} from "./dentalvidas.js";

const VERSION = "4.4.0";

const HUBSPOT_TOKEN = process.env.HUBSPOT_TOKEN;
const SLACK_WEBHOOK_URL = process.env.SLACK_WEBHOOK_URL;
const PORT = process.env.PORT || 3000;

if (!HUBSPOT_TOKEN) {
  console.error("❌ HUBSPOT_TOKEN não definido.");
  process.exit(1);
}
if (!SLACK_WEBHOOK_URL) {
  console.warn("⚠️  SLACK_WEBHOOK_URL não definido — notificar_crm indisponível.");
}

const hs = axios.create({
  baseURL: "https://api.hubapi.com",
  headers: { Authorization: `Bearer ${HUBSPOT_TOKEN}`, "Content-Type": "application/json" },
});

// ─── Widget keys do template base (e-mail "AS | TEMPLATE BASE - V5 (header do Figma)", ID: 229356192912) ───────
const TEMPLATE_WIDGETS = {
  header:               { tipo: "image_email", funcao: "Cabeçalho do e-mail. Exportar o header do Figma de cada e-mail (600px de largura)" },
  banner_hero:          { tipo: "image_email", funcao: "Banner ou imagem hero da campanha" },
  texto_intro:          { tipo: "rich_text",   funcao: "Saudação, olá, texto introdutório. Suporta {{ contact.firstname }}" },
  bloco_icone_1:        { tipo: "rich_text",   funcao: "Ícone circular + subtítulo destacado como imagem (1º bloco)" },
  texto_corpo:          { tipo: "rich_text",   funcao: "Parágrafos de corpo, texto explicativo" },
  bloco_icone_2:        { tipo: "rich_text",   funcao: "Ícone circular + subtítulo destacado como imagem (2º bloco)" },
  cta_principal:        { tipo: "rich_text",   funcao: "Botão de ação principal (ex: agendar consulta)" },
  texto_blog:           { tipo: "rich_text",   funcao: "Parágrafo secundário, chamada para blog ou conteúdo extra" },
  cta_secundario:       { tipo: "rich_text",   funcao: "Botão de ação secundário (ex: ler no blog)" },
  bloco_especial:       { tipo: "rich_text",   funcao: "Elemento especial da campanha: data comemorativa, ícone único, Amorzito+mapa, lista de serviços com checks" },
  bloco_especialidades: { tipo: "rich_text",   funcao: "Menu de especialidades (Medicina|Odonto|Exames|Cirurgias) + heart + tagline AmorSaúde" },
  footer_fixo:          { tipo: "rich_text",   funcao: "Footer completo: Amorzito+mapa, especialidades, redes sociais, CTAs, legal. Preenchido automaticamente pelo MCP com as UTMs da campanha." },
};

// ─── HTML base do footer_fixo — UTMs preenchidas pelo MCP no momento da criação
// Estrutura visual idêntica ao footer anterior (v3), agora como widget do miolo.
function gerarHtmlFooter(utm_campaign) {
  const utm = encodeURIComponent(utm_campaign || "");

  return `
<!-- Footer A — Amorzito + Mapa -->
<table width="600" cellpadding="0" cellspacing="0" border="0" style="background-color:#ebeff0;">
  <tr>
    <td style="background-color:#ebeff0;padding:28px 48px 0 48px;">
      <table class="esp-amorzito" width="504" cellpadding="0" cellspacing="0" border="0">
        <tr>
          <td class="esp-amorzito-td" width="244" valign="middle"
              style="width:244px;padding-right:50px;padding-bottom:12px;">
            <img src="https://5338832.fs1.hubspotusercontent-na1.net/hubfs/5338832/Frame%201321314360.png"
                 alt="Amorzito — Cuidando de você" width="244"
                 style="display:block;width:244px;max-width:100%;height:auto;border-radius:10px;" />
          </td>
          <td class="esp-amorzito-td" width="210" valign="middle"
              style="width:210px;text-align:center;">
            <img src="https://5338832.fs1.hubspotusercontent-na1.net/hubfs/5338832/crm-emails/template-base/especialidades-mapa-brasil.png"
                 alt="Mapa do Brasil" width="62"
                 style="display:block;margin:0 auto 8px auto;width:62px;height:auto;" />
            <p style="font-family:Arial,sans-serif;font-size:12px;color:#56c5d0;font-weight:600;text-align:center;margin:0;line-height:1.4;">
              Atendimento nas principais áreas<br>
              de atuações com o mais preparado<br>
              quadro médico do Brasil.
            </p>
          </td>
        </tr>
      </table>
    </td>
  </tr>
  <tr>
    <td style="background-color:#ebeff0;padding:16px 48px 24px 48px;">
      <table width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr>
          <td class="esp-btn-td" width="115" style="padding-right:15px;padding-bottom:8px;">
            <a href="https://amorsaude.com.br/medicina/?utm_source=Amorsaude&utm_medium=emailhs&utm_campaign=${utm}" target="_blank" style="display:block;line-height:0;font-size:0;">
              <img src="https://5338832.fs1.hubspotusercontent-na1.net/hubfs/5338832/crm-emails/template-base/btn-medicina.png"
                   alt="Medicina" width="115" style="display:block;width:100%;max-width:130px;height:auto;border:0;" />
            </a>
          </td>
          <td class="esp-btn-td" width="115" style="padding-right:15px;padding-bottom:8px;">
            <a href="https://amorsaude.com.br/odontologia/?utm_source=Amorsaude&utm_medium=emailhs&utm_campaign=${utm}" target="_blank" style="display:block;line-height:0;font-size:0;">
              <img src="https://5338832.fs1.hubspotusercontent-na1.net/hubfs/5338832/crm-emails/template-base/btn-odontologia.png"
                   alt="Odontologia" width="115" style="display:block;width:100%;max-width:130px;height:auto;border:0;" />
            </a>
          </td>
          <td class="esp-btn-td" width="115" style="padding-right:15px;padding-bottom:8px;">
            <a href="https://mkt.amorsaude.com.br/as-redirect?campanha=exame&unidade={{ contact.unidade_de_interesse___procedimento }}" target="_blank" style="display:block;line-height:0;font-size:0;">
              <img src="https://5338832.fs1.hubspotusercontent-na1.net/hubfs/5338832/crm-emails/template-base/btn-exames.png"
                   alt="Exames" width="115" style="display:block;width:100%;max-width:130px;height:auto;border:0;" />
            </a>
          </td>
          <td class="esp-btn-td" width="115" style="padding-bottom:8px;">
            <a href="https://api.whatsapp.com/send/?phone=16997303972&text=Ol%C3%A1,%20quero%20conversar%20sobre%20cirurgias" target="_blank" style="display:block;line-height:0;font-size:0;">
              <img src="https://5338832.fs1.hubspotusercontent-na1.net/hubfs/5338832/crm-emails/template-base/btn-cirurgias.png"
                   alt="Cirurgias" width="115" style="display:block;width:100%;max-width:130px;height:auto;border:0;" />
            </a>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>

<!-- Footer B — Redes sociais + Blog + Site -->
<table width="600" cellpadding="0" cellspacing="0" border="0" style="background-color:#56c5d0;">
  <tr>
    <td style="background-color:#56c5d0;padding:18px 24px 10px 24px;">
      <table width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr>
          <td valign="middle">
            <table cellpadding="0" cellspacing="0" border="0">
              <tr>
                <td valign="middle" style="padding-right:8px;">
                  <p style="font-family:Arial,sans-serif;font-size:12px;font-weight:bold;color:#1b5a64;margin:0;white-space:nowrap;">Acesse nossas redes sociais.</p>
                </td>
                <td valign="middle" style="padding-right:8px;">
                  <a href="https://www.facebook.com/amorsaudebrasil/?utm_source=Amorsaude&utm_medium=emailhs&utm_campaign=${utm}" target="_blank" style="display:block;line-height:0;">
                    <img src="https://5338832.fs1.hubspotusercontent-na1.net/hubfs/5338832/crm-emails/template-base/social-icons/social-facebook.png" alt="Facebook" width="13" height="13" style="display:block;border:0;" />
                  </a>
                </td>
                <td valign="middle" style="padding-right:8px;">
                  <a href="https://www.youtube.com/channel/UCd9oI3h_8AjFyrz2ljDSEFg/?utm_source=Amorsaude&utm_medium=emailhs&utm_campaign=${utm}" target="_blank" style="display:block;line-height:0;">
                    <img src="https://5338832.fs1.hubspotusercontent-na1.net/hubfs/5338832/crm-emails/template-base/social-icons/social-youtube.png" alt="YouTube" width="18" height="13" style="display:block;border:0;" />
                  </a>
                </td>
                <td valign="middle" style="padding-right:8px;">
                  <a href="https://www.linkedin.com/company/amorsaudebrasil/?utm_source=Amorsaude&utm_medium=emailhs&utm_campaign=${utm}" target="_blank" style="display:block;line-height:0;">
                    <img src="https://5338832.fs1.hubspotusercontent-na1.net/hubfs/5338832/crm-emails/template-base/social-icons/social-linkedin.png" alt="LinkedIn" width="13" height="13" style="display:block;border:0;" />
                  </a>
                </td>
                <td valign="middle">
                  <a href="https://www.instagram.com/amorsaudebrasil/?utm_source=Amorsaude&utm_medium=emailhs&utm_campaign=${utm}" target="_blank" style="display:block;line-height:0;">
                    <img src="https://5338832.fs1.hubspotusercontent-na1.net/hubfs/5338832/crm-emails/template-base/social-icons/social-instagram.png" alt="Instagram" width="13" height="13" style="display:block;border:0;" />
                  </a>
                </td>
              </tr>
            </table>
          </td>
          <td align="right" valign="middle">
            <table cellpadding="0" cellspacing="0" border="0">
              <tr>
                <td style="padding-right:8px;">
                  <a href="https://blog.amorsaude.com.br/?utm_source=Amorsaude&utm_medium=emailhs&utm_campaign=${utm}" target="_blank"
                     style="display:inline-block;background-color:#ffffff;color:#56c5d0;font-family:Arial,sans-serif;font-size:11px;font-weight:bold;padding:5px 14px;border-radius:5px;text-decoration:none;">Blog</a>
                </td>
                <td>
                  <a href="https://amorsaude.com.br/?utm_source=Amorsaude&utm_medium=emailhs&utm_campaign=${utm}" target="_blank"
                     style="display:inline-block;background-color:#ffffff;color:#56c5d0;font-family:Arial,sans-serif;font-size:11px;font-weight:bold;padding:5px 14px;border-radius:5px;text-decoration:none;">Site</a>
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </td>
  </tr>

  <!-- Footer C — CTAs de agendamento -->
  <tr>
    <td style="background-color:#56c5d0;padding:8px 24px 10px 24px;">
      <table cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr>
          <td class="cta-td" style="padding-right:6px;padding-bottom:4px;white-space:nowrap;">
            <a href="https://paciente.amorsaude.com.br/agendar_consulta?utm_medium=emailhs&utm_source=Amorsaude&utm_campaign=${utm}" target="_blank"
               style="display:inline-block;background-color:#da473f;color:#ffffff;font-family:Arial,sans-serif;font-size:10px;font-weight:bold;padding:5px 14px;border-radius:4px;text-decoration:none;">Consulta presencial</a>
          </td>
          <td class="cta-td" style="padding-right:6px;padding-bottom:4px;white-space:nowrap;">
            <a href="https://telemedicinaamorsaude.agendar.cc/?utm_medium=emailhs&utm_source=Amorsaude&utm_campaign=${utm}" target="_blank"
               style="display:inline-block;background-color:#da473f;color:#ffffff;font-family:Arial,sans-serif;font-size:10px;font-weight:bold;padding:5px 14px;border-radius:4px;text-decoration:none;">Consulta por chamada de vídeo</a>
          </td>
          <td class="cta-td" style="padding-bottom:4px;white-space:nowrap;">
            <a href="https://amorsaude.com.br/unidades/?utm_source=Amorsaude&utm_medium=emailhs&utm_campaign=${utm}" target="_blank"
               style="display:inline-block;background-color:#da473f;color:#ffffff;font-family:Arial,sans-serif;font-size:10px;font-weight:bold;padding:5px 14px;border-radius:4px;text-decoration:none;">Mapa de clínicas</a>
          </td>
        </tr>
      </table>
    </td>
  </tr>

  <!-- Footer D — Legal + descadastro -->
  <tr>
    <td style="background-color:#56c5d0;padding:8px 24px 24px 24px;">
      <p style="font-family:Arial,sans-serif;font-size:9px;color:#1b5a64;line-height:1.4;margin:0 0 4px 0;">
        Caso não queira mais receber nossos e-mails <a href="{{ unsubscribe_link }}" style="color:#1b5a64;font-weight:bold;text-decoration:underline;">Clique aqui</a>. Aguarde até 3 dias úteis para que seu contato seja retirado de nossa base de clientes. Para maiores informações, leia nosso <a href="https://www.amorsaude.com.br/politica-de-privacidade/" style="color:#1b5a64;font-weight:bold;text-decoration:underline;">Termo de Uso</a> e <a href="https://www.amorsaude.com.br/politica-de-privacidade/" style="color:#1b5a64;font-weight:bold;text-decoration:underline;">Política de Dados</a>.
      </p>
      <p style="font-family:Arial,sans-serif;font-size:9px;color:#1b5a64;line-height:1.4;margin:0 0 4px 0;">&nbsp;</p>
      <p style="font-family:Arial,sans-serif;font-size:9px;color:#1b5a64;line-height:1.4;margin:0 0 4px 0;">
        *AmorSaúde não comercializa <strong>CONVÊNIOS</strong> nem <strong>CARTÕES DE DESCONTO</strong>, sendo sua atuação exclusivamente em medicina, odontologia e exames.
      </p>
      <p style="font-family:Arial,sans-serif;font-size:9px;color:#1b5a64;line-height:1.4;margin:0 0 4px 0;">&nbsp;</p>
      <p style="font-family:Arial,sans-serif;font-size:9px;color:#1b5a64;line-height:1.4;margin:0 0 4px 0;">
        <strong>AmorSaúde</strong><br>
        Rua Magid Antônio Calil, 176 - Jardim Botânico, Ribeirão Preto, São Paulo 14021-644, Brasil.
      </p>
      <p style="font-family:Arial,sans-serif;font-size:9px;color:#1b5a64;line-height:1.4;margin:0 0 4px 0;">&nbsp;</p>
      <p style="font-family:Arial,sans-serif;font-size:9px;color:#1b5a64;line-height:1.4;margin:0 0 4px 0;">
        Responsáveis Técnicos:<br>
        Alexandre Pimenta CRM 51971 MG | Wanderson Lage CRO: 24186 MG
      </p>
      <p style="font-family:Arial,sans-serif;font-size:9px;color:#1b5a64;line-height:1.4;margin:0 0 4px 0;">&nbsp;</p>
      <p style="font-family:Arial,sans-serif;font-size:9px;color:#1b5a64;line-height:1.4;margin:0;">
        {{ site_settings.company_name }}, {{ site_settings.company_street_address_1 }}, {{ site_settings.company_city }}, {{ site_settings.company_state }} {{ site_settings.company_zip }}<br>
        <a href="{{ unsubscribe_link_all }}" style="color:#1b5a64;text-decoration:underline;">Descadastrar de todos os e-mails</a> | <a href="{{ unsubscribe_link }}" style="color:#1b5a64;text-decoration:underline;">Gerenciar preferências</a>
      </p>
    </td>
  </tr>
</table>
`.trim();
}

// ─── Helper: subir buffer para o HubSpot File Manager ────────────────────────
async function subirParaHubspot(buffer, nome_arquivo, pasta, contentType = "image/png") {
  const form = new FormData();
  form.append("file", buffer, { filename: nome_arquivo, contentType });
  form.append("folderPath", `/${pasta}`);
  form.append("options", JSON.stringify({
    access: "PUBLIC_NOT_INDEXABLE", overwrite: true,
    duplicateValidationStrategy: "NONE", duplicateValidationScope: "ENTIRE_PORTAL",
  }));
  const res = await axios.post("https://api.hubapi.com/files/v3/files", form, {
    headers: { Authorization: `Bearer ${HUBSPOT_TOKEN}`, ...form.getHeaders() },
    maxBodyLength: Infinity, timeout: 60000,
  });
  return res.data;
}

// ─── Helper: detectar fundo branco opaco (problema no modo noturno) ──────────
async function checarFundoBranco(buffer) {
  try {
    const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const { width: w, height: h, channels: c } = info;
    const px = (x, y) => { const i = (y * w + x) * c; return [data[i], data[i + 1], data[i + 2], data[i + 3]]; };
    const cantos = [px(0, 0), px(w - 1, 0), px(0, h - 1), px(w - 1, h - 1)];
    const brancos = cantos.filter(([r, g, b, a]) => a > 250 && Math.min(r, g, b) > 245).length;
    return brancos >= 3 ? "ALERTA: fundo branco opaco detectado. Se for ícone ou elemento solto, vai aparecer no modo noturno." : null;
  } catch (e) {
    console.warn("[checarFundoBranco] não foi possível analisar:", e.message);
    return null;
  }
}

// ─── Modelos de e-mail ───────────────────────────────────────────────────────
// Cada modelo é um e-mail base (clonado a cada novo e-mail) feito a partir de um
// template do Design Manager. O MCP não adivinha o modelo: ele vem no parâmetro "modelo".
const MODELOS = {
  amorsaude: {
    nome: "AmorSaúde (medicina e odontologia)",
    // v4.4: base sem cabeçalho fixo (o header vem do Figma). Variável nova de propósito:
    // HUBSPOT_TEMPLATE_ID no Railway ainda aponta para a V2 (213581795902), com header teal fixo.
    emailBaseId: process.env.HUBSPOT_BASE_AMORSAUDE || "229356192912",
    templatePath: "/amorsaude-base-template-v5.html",
    widgets: TEMPLATE_WIDGETS,
    gerarFooter: gerarHtmlFooter,
    corFooter: "#ebeff0",
    envolver: (_key, html) => html,
    remetente: { nome: "AmorSaúde", email: "naoresponda@amorsaude.com" },
    assinatura: null, // herda do e-mail base (Marketing AmorSaude)
  },
  dentalvidas: {
    nome: "DentalVidas",
    emailBaseId: process.env.HUBSPOT_BASE_DENTALVIDAS || "229354146334",
    templatePath: "/dentalvidas-base-template-v2.html",
    widgets: DV_WIDGETS,
    gerarFooter: gerarHtmlFooterDentalVidas,
    corFooter: "#003d9e",
    envolver: envolverBlocoDentalVidas,
    remetente: { nome: "DentalVidas", email: "planos@dentalvidas.com.br" },
    // Descadastro do rodapé vale só para esta assinatura.
    assinatura: { subscriptionId: DV_SUBSCRIPTION_ID, officeLocationId: DV_OFFICE_LOCATION_ID },
  },
};
const NOMES_MODELOS = Object.keys(MODELOS);
const TODAS_WIDGET_KEYS = [...new Set(NOMES_MODELOS.flatMap(m => Object.keys(MODELOS[m].widgets)))]
  .filter(k => k !== "footer_fixo");

// ─── Helper: clonar template e retornar dados completos ──────────────────────
async function clonarTemplate(nome, modelo = "amorsaude") {
  const TEMPLATE_ID = MODELOS[modelo].emailBaseId;
  const cloneRes = await hs.post("/marketing/v3/emails/clone", { id: TEMPLATE_ID, cloneName: nome });
  const getRes = await hs.get(`/marketing/v3/emails/${cloneRes.data.id}`);
  return getRes.data;
}

// ─── Helper: aplicar utm_campaign em widgets do miolo (segurança extra) ───────
function aplicarUtm(widgets, utm_campaign) {
  if (!utm_campaign) return widgets;

  const utmValue = encodeURIComponent(utm_campaign);
  const substituir = (texto) => {
    if (!texto || typeof texto !== "string") return texto;
    return texto.replace(/utm_campaign=(?=[&"'\s]|$)/g, `utm_campaign=${utmValue}`);
  };

  const resultado = {};
  for (const [key, widget] of Object.entries(widgets)) {
    const body = widget?.body || {};
    const novoBody = { ...body };
    if (typeof body.html  === "string") novoBody.html  = substituir(body.html);
    if (typeof body.value === "string") novoBody.value = substituir(body.value);
    if (typeof body.link  === "string") novoBody.link  = substituir(body.link);
    if (body.img?.src && typeof body.img.src === "string") {
      novoBody.img = { ...body.img, src: substituir(body.img.src) };
    }
    resultado[key] = { ...widget, body: novoBody };
  }
  return resultado;
}

// ─── MCP Server ───────────────────────────────────────────────────────────────
const server = new McpServer({ name: "hubspot-email-mcp", version: VERSION });

// ── Tool 1: montar_email_hibrido ──────────────────────────────────────────────
server.tool(
  "montar_email_hibrido",
  `Clona o template base do MODELO escolhido (AmorSaúde ou DentalVidas) e monta o e-mail
   preenchendo os widgets existentes com o conteúdo de cada bloco identificado no Figma.

   MODELO (parâmetro "modelo"): o MCP não identifica sozinho.
   • "amorsaude"   (padrão) → medicina e odontologia AmorSaúde: rodapé AmorSaúde.
   • "dentalvidas" → planos DentalVidas: rodapé azul #003d9e, remetente DentalVidas
                     (planos@dentalvidas.com.br), assinatura "Marketing DentalVidas".
   Use "dentalvidas" quando o Figma/pedido for da DentalVidas (logo DV, rodapé azul, "planos").
   Se houver dúvida (ex.: campanha de odonto que cita dentes), PERGUNTE ao usuário antes de criar.

   CABEÇALHO (v4.4): os templates NÃO têm mais cabeçalho fixo. O cabeçalho é o widget "header"
   (image_email), sempre o PRIMEIRO bloco: exportar o header do Figma de cada e-mail (frame inteiro do
   cabeçalho, 600px de largura, com fundo e logo) via exportar_figma_para_hubspot e passar em conteudo.src.
   No Figma o header pode estar num frame irmão, fora do frame do e-mail: olhar a página toda.
   Sem o bloco "header" o e-mail sai SEM cabeçalho (a resposta traz um aviso).

   ARQUITETURA v4:
   O footer é agora um widget do miolo (footer_fixo). O MCP o gera automaticamente
   com todas as UTMs já preenchidas — não é necessário chamar preencher_utms_footer.

   FLUXO QUE O CLAUDE DEVE SEGUIR:
   1. Analisar o design do Figma (get_design_context)
   2. Fazer upload de todos os assets via exportar_figma_para_hubspot (nunca download_assets do MCP do Figma,
      que pode achatar a transparência em branco). Ícones e elementos soltos: exportar a camada do
      elemento, nunca o frame com fundo. Se a resposta trouxer "aviso", parar e informar o usuário.
   3. Para cada elemento visual do Figma, escolher o widget_key mais adequado
   4. Montar o array de blocos na ORDEM do design (de cima para baixo)
   5. NÃO incluir footer_fixo nos blocos — ele é adicionado automaticamente
   6. Chamar esta tool com o array montado

   WIDGETS DO MODELO "dentalvidas" (usar widget_key exato):
   • "header"             → image_email — cabeçalho exportado do Figma (primeiro bloco)
   • "banner_hero"        → image_email — hero; exportar a camada do hero (cantos arredondados e borda vêm na imagem)
   • "texto_intro"        → rich_text   — primeiros parágrafos, centralizados (Arial 16px #595959, line-height 1.4)
   • "texto_corpo"        → rich_text   — parágrafos seguintes, centralizados
   • "bloco_lista"        → rich_text   — lista com marcadores quadrados #59c5c7 e texto #1368b3
   • "bloco_especial"     → rich_text   — destaque da oferta (selo de preço, card): de preferência imagem exportada
   • "texto_complementar" → rich_text   — frase entre o destaque e o botão
   • "cta_principal"      → rich_text   — botão pílula #21a9e2, raio 25px, Arial bold 20px branco, ícone de mão
                                           (https://5338832.fs1.hubspotusercontent-na1.net/hubfs/5338832/crm-emails/template-dentalvidas/icone-mao-cta.png)
   • "cta_secundario"     → rich_text   — segundo botão, mesmo estilo
   • "texto_condicoes"    → rich_text   — validade/regulamento, 13px centralizado
   No modelo dentalvidas o MCP já aplica o recuo lateral do Figma nos blocos: não adicionar margem lateral no HTML.
   Links de DentalVidas: utm_source=dentalvidas&utm_medium=emailhs.

   WIDGETS DO MODELO "amorsaude" (usar widget_key exato):
   • "header"               → image_email  — Cabeçalho exportado do Figma (primeiro bloco)
   • "banner_hero"          → image_email  — Banner/imagem hero. Usar conteudo.src + conteudo.alt
   • "texto_intro"          → rich_text    — Saudação, "Olá,", parágrafos iniciais. Suporta {{ contact.firstname }}
   • "bloco_icone_1"        → rich_text    — 1º ícone redondo + subtítulo destacado (imagem exportada do Figma)
   • "texto_corpo"          → rich_text    — Parágrafos explicativos do corpo
   • "bloco_icone_2"        → rich_text    — 2º ícone redondo + subtítulo destacado
   • "cta_principal"        → rich_text    — Botão CTA principal (tabela HTML com <a> estilizado)
   • "texto_blog"           → rich_text    — Parágrafo secundário ou chamada para blog
   • "cta_secundario"       → rich_text    — Botão CTA secundário
   • "bloco_especial"       → rich_text    — Elemento único da campanha: data comemorativa, Amorzito+mapa,
                                             lista de serviços com checks, layout 2 colunas, bloco colorido
   • "bloco_especialidades" → rich_text    — Menu Medicina|Odonto|Exames|Cirurgias + heart + tagline
   • "footer_fixo"          → rich_text    — AUTOMÁTICO. Não incluir nos blocos. Gerado pelo MCP com UTMs.

   REGRAS DE DECISÃO:
   • Nem todos os widgets precisam ser usados — inclua apenas os que têm correspondência no Figma
   • A ORDEM dos blocos define a ordem visual no e-mail — respeite o layout do Figma
   • Um mesmo widget_key não pode aparecer duas vezes
   • CTAs são sempre tabelas HTML com <a> estilizado — NÃO usar @hubspot/email_button
   • Imagens dentro de rich_text: usar <img src="URL_HUBSPOT"> com URL do File Manager
   • O footer_fixo é sempre o último bloco e é adicionado automaticamente

   EXEMPLO DE MAPEAMENTO FIGMA → WIDGETS:
   Figma tem: header + banner + olá + texto + botão vermelho + data + especialidades
   Blocos:    header, banner_hero, texto_intro, texto_corpo, cta_principal, bloco_especial, bloco_especialidades
   (footer_fixo é adicionado automaticamente ao final)`,
  {
    modelo: z.enum(["amorsaude", "dentalvidas"]).optional().default("amorsaude").describe(
      "Modelo do e-mail: 'amorsaude' (medicina/odonto, padrão) ou 'dentalvidas' (planos DentalVidas). " +
      "Define o template clonado, o rodapé, o remetente e a assinatura de descadastro."
    ),
    nome: z.string().describe("Nome interno do e-mail"),
    assunto: z.string().describe("Assunto do e-mail"),
    preview_text: z.string().optional().describe("Texto de preview na caixa de entrada"),
    nome_remetente: z.string().optional(),
    email_remetente: z.string().optional(),
    utm_campaign: z.string().optional().describe(
      "Valor da UTM campaign. Aplicado automaticamente em TODOS os links: miolo + footer completo. " +
      "Use kebab-case sem espaços (ex: 'dia-do-dermatologista-fev26', 'onboarding-cdt-mai26'). " +
      "URLs que já têm utm_campaign preenchido não são alteradas."
    ),
    blocos: z.array(
      z.object({
        widget_key: z.enum(TODAS_WIDGET_KEYS).describe(
          "Widget key do modelo escolhido (cada modelo tem a sua lista). Não incluir footer_fixo — é adicionado automaticamente."
        ),
        conteudo: z.object({
          src:   z.string().optional().describe("URL pública da imagem no HubSpot File Manager"),
          alt:   z.string().optional().describe("Texto alternativo da imagem"),
          width: z.number().optional().describe("Largura da imagem em px (padrão 600)"),
          link:  z.string().optional().describe("URL de destino ao clicar na imagem"),
          html:  z.string().optional().describe(
            "HTML do bloco para widgets rich_text. " +
            "HTML de e-mail válido (tabelas, inline styles, sem CSS externo). " +
            "Para CTAs: tabela com <a> estilizado como botão. " +
            "Para blocos complexos: HTML completo do layout."
          ),
        }),
        cor_fundo_secao: z.string().optional().describe("Cor de fundo da seção (hex). Ex: #ffffff, #56c5d0"),
      })
    ),
  },
  async ({ modelo = "amorsaude", nome, assunto, preview_text, nome_remetente, email_remetente, utm_campaign, blocos }) => {
    try {
      const cfg = MODELOS[modelo];
      const invalidos = blocos.map(b => b.widget_key).filter(k => !cfg.widgets[k]);
      if (invalidos.length) {
        return {
          content: [{ type: "text", text: `❌ Widget(s) ${invalidos.join(", ")} não existem no modelo "${modelo}". ` +
            `Widgets do modelo: ${Object.keys(cfg.widgets).filter(k => k !== "footer_fixo").join(", ")}.` }],
          isError: true,
        };
      }
      const accountId = process.env.HUBSPOT_ACCOUNT_ID || "5338832";
      const businessUnitId = process.env.HUBSPOT_BUSINESS_UNIT_ID || "255144";

      console.log(`[montar_email_hibrido] clonando modelo "${modelo}" para: ${nome}`);
      const emailData = await clonarTemplate(nome, modelo);
      const clonedId = emailData.id;
      console.log(`[montar_email_hibrido] clone: ${clonedId}`);

      const sections = emailData.content?.flexAreas?.main?.sections || [];
      const widgetsOriginais = emailData.content?.widgets || {};

      // Mapa de seção por widget_key
      const secaoPorKey = {};
      for (const section of sections) {
        for (const col of section.columns || []) {
          for (const wKey of col.widgets || []) {
            secaoPorKey[wKey] = section;
          }
        }
      }

      const novasSecoes = [];
      const widgetsAtualizados = { ...widgetsOriginais };

      // Montar blocos do miolo na ordem definida pelo Claude (o header vai sempre no topo)
      const blocosOrdenados = [...blocos.filter(b => b.widget_key === "header"), ...blocos.filter(b => b.widget_key !== "header")];
      for (const bloco of blocosOrdenados) {
        const { widget_key, conteudo, cor_fundo_secao } = bloco;
        const secaoOriginal = secaoPorKey[widget_key];

        if (!secaoOriginal) {
          console.warn(`[montar_email_hibrido] widget_key não encontrado no clone: ${widget_key}`);
          continue;
        }

        novasSecoes.push({
          ...secaoOriginal,
          style: {
            ...secaoOriginal.style,
            backgroundColor: cor_fundo_secao || secaoOriginal.style?.backgroundColor || "#ffffff",
          },
        });

        const tipoWidget = cfg.widgets[widget_key]?.tipo;
        const widgetAtual = widgetsAtualizados[widget_key] || {};

        if (tipoWidget === "image_email") {
          widgetsAtualizados[widget_key] = {
            ...widgetAtual,
            body: {
              ...widgetAtual.body,
              img: {
                ...(widgetAtual.body?.img || {}),
                src: conteudo.src || widgetAtual.body?.img?.src,
                alt: conteudo.alt || "",
                width: conteudo.width || 600,
              },
              link: conteudo.link || "",
            },
          };
        } else {
          widgetsAtualizados[widget_key] = {
            ...widgetAtual,
            body: {
              ...widgetAtual.body,
              html: conteudo.html ? cfg.envolver(widget_key, conteudo.html) : (widgetAtual.body?.html || ""),
            },
          };
        }

        console.log(`[montar_email_hibrido] ✓ ${widget_key} (${tipoWidget}) atualizado`);
      }

      // Preview text
      if (preview_text && widgetsAtualizados["preview_text"]) {
        widgetsAtualizados["preview_text"] = {
          ...widgetsAtualizados["preview_text"],
          body: { value: preview_text },
        };
      }

      // Adicionar footer_fixo automaticamente ao final com UTMs já preenchidas
      const secaoFooter = secaoPorKey["footer_fixo"];
      if (secaoFooter) {
        novasSecoes.push({
          ...secaoFooter,
          style: { ...secaoFooter.style, backgroundColor: cfg.corFooter },
        });
        widgetsAtualizados["footer_fixo"] = {
          ...(widgetsAtualizados["footer_fixo"] || {}),
          body: {
            ...(widgetsAtualizados["footer_fixo"]?.body || {}),
            html: cfg.gerarFooter(utm_campaign),
          },
        };
        console.log(`[montar_email_hibrido] ✓ footer_fixo gerado com utm_campaign="${utm_campaign || ""}"`);
      } else {
        console.warn(`[montar_email_hibrido] ⚠️ widget footer_fixo não encontrado no template — verifique se o template foi atualizado para v4`);
      }

      // Aplicar utm_campaign como segurança extra nos demais widgets do miolo
      const widgetsComUtm = aplicarUtm(widgetsAtualizados, utm_campaign);

      await hs.patch(`/marketing/v3/emails/${clonedId}`, {
        name: nome,
        subject: assunto,
        from: {
          fromName: nome_remetente || cfg.remetente.nome,
          fromEmail: email_remetente || cfg.remetente.email,
          replyTo: email_remetente || cfg.remetente.email,
        },
        ...(cfg.assinatura ? { subscriptionDetails: cfg.assinatura } : {}),
        content: {
          ...emailData.content,
          flexAreas: {
            ...emailData.content?.flexAreas,
            main: {
              ...emailData.content?.flexAreas?.main,
              sections: novasSecoes,
            },
          },
          widgets: widgetsComUtm,
        },
      });

      console.log(`[montar_email_hibrido] ✅ ${novasSecoes.length} seções montadas`);

      const editUrl = `https://app.hubspot.com/email/${accountId}/edit/${clonedId}/content?returnPath=%2Fmanage%2Fstate%2Fdraft%3FbusinessUnitId%3D${businessUnitId}`;

      return {
        content: [{
          type: "text",
          text: JSON.stringify({
            id: clonedId,
            modelo,
            name: nome,
            subject: assunto,
            state: "DRAFT",
            utm_campaign: utm_campaign || null,
            widgets_usados: [...blocos.map(b => b.widget_key), "footer_fixo"],
            ...(blocos.some(b => b.widget_key === "header") ? {} : {
              aviso: "E-mail sem cabeçalho: nenhum bloco 'header' foi enviado. Se o Figma tem cabeçalho, exporte-o e atualize o e-mail.",
            }),
            total_secoes: novasSecoes.length,
            editUrl,
          }, null, 2),
        }],
      };
    } catch (err) {
      const detail = err.response?.data?.message || err.response?.data || err.message;
      console.error(`[montar_email_hibrido] ❌`, detail);
      return { content: [{ type: "text", text: `❌ Erro: ${JSON.stringify(detail)}` }], isError: true };
    }
  }
);

// ── Tool 2: inspecionar_secoes ────────────────────────────────────────────────
server.tool(
  "inspecionar_secoes",
  "Mapeia as seções flexAreas de um e-mail HubSpot. Use para verificar widget keys e estrutura após clonar.",
  { email_id: z.string() },
  async ({ email_id }) => {
    try {
      const res = await hs.get(`/marketing/v3/emails/${email_id}`);
      const sections = res.data?.content?.flexAreas?.main?.sections || [];
      const widgets = res.data?.content?.widgets || {};

      const resultado = sections.map((section, idx) => {
        const widgetKeys = section.columns?.flatMap(col => col.widgets || []) || [];
        return {
          indice: idx,
          section_id: section.id,
          widget_keys: widgetKeys,
          widgets_info: widgetKeys.map(key => {
            const w = widgets[key];
            const bodyKeys = Object.keys(w?.body || {});
            return {
              key,
              tipo: bodyKeys.includes("img")   ? "image_email"
                  : bodyKeys.includes("html")  ? "rich_text"
                  : bodyKeys.includes("value") ? "value"
                  : "outro",
              preview: w?.body?.html?.substring(0, 80)
                    || w?.body?.img?.src?.substring(0, 80)
                    || w?.body?.value?.substring(0, 80)
                    || null,
            };
          }),
          background: section.style?.backgroundColor,
        };
      });

      return {
        content: [{
          type: "text",
          text: JSON.stringify({
            total_secoes: sections.length,
            secoes: resultado,
            widgets_disponiveis: Object.fromEntries(NOMES_MODELOS.map(m => [m, Object.keys(MODELOS[m].widgets)])),
          }, null, 2),
        }],
      };
    } catch (err) {
      return { content: [{ type: "text", text: `❌ Erro: ${err.response?.data?.message || err.message}` }], isError: true };
    }
  }
);

// ── Tool 3: listar_emails ─────────────────────────────────────────────────────
server.tool(
  "listar_emails",
  "Lista e-mails de marketing no HubSpot.",
  { estado: z.enum(["DRAFT","PUBLISHED","SCHEDULED","ARCHIVED"]).optional(), limite: z.number().optional().default(10) },
  async ({ estado, limite }) => {
    try {
      const params = { limit: limite };
      if (estado) params.state = estado;
      const res = await hs.get("/marketing/v3/emails", { params });
      const emails = res.data.results.map(e => ({
        id: e.id, nome: e.name, assunto: e.subject, estado: e.state, atualizadoEm: e.updatedAt,
        editUrl: `https://app.hubspot.com/email/${e.id}/edit`,
      }));
      return { content: [{ type: "text", text: JSON.stringify({ total: emails.length, emails }, null, 2) }] };
    } catch (err) {
      return { content: [{ type: "text", text: `❌ Erro: ${err.response?.data?.message || err.message}` }], isError: true };
    }
  }
);

// ── Tool 4: atualizar_email_rascunho ──────────────────────────────────────────
server.tool(
  "atualizar_email_rascunho",
  "Atualiza assunto, nome de um rascunho existente pelo ID.",
  { email_id: z.string(), assunto: z.string().optional(), nome: z.string().optional() },
  async ({ email_id, assunto, nome }) => {
    try {
      const payload = {};
      if (assunto) payload.subject = assunto;
      if (nome) payload.name = nome;
      const res = await hs.patch(`/marketing/v3/emails/${email_id}`, payload);
      const accountId = process.env.HUBSPOT_ACCOUNT_ID || "5338832";
      const businessUnitId = process.env.HUBSPOT_BUSINESS_UNIT_ID || "255144";
      const editUrl = `https://app.hubspot.com/email/${accountId}/edit/${res.data.id}/content?returnPath=%2Fmanage%2Fstate%2Fdraft%3FbusinessUnitId%3D${businessUnitId}`;
      return { content: [{ type: "text", text: JSON.stringify({ id: res.data.id, name: res.data.name, subject: res.data.subject, state: res.data.state, editUrl }, null, 2) }] };
    } catch (err) {
      return { content: [{ type: "text", text: `❌ Erro: ${err.response?.data?.message || err.message}` }], isError: true };
    }
  }
);

// ── Tool 5: inspecionar_widgets ───────────────────────────────────────────────
server.tool(
  "inspecionar_widgets",
  "Retorna estrutura de widgets de um e-mail para diagnóstico.",
  { email_id: z.string() },
  async ({ email_id }) => {
    try {
      const res = await hs.get(`/marketing/v3/emails/${email_id}`);
      const widgets = res.data?.content?.widgets || {};
      const resultado = Object.entries(widgets).map(([key, w]) => ({
        key,
        bodyKeys: Object.keys(w?.body || {}),
        htmlPreview:  w?.body?.html?.substring(0, 120)  || null,
        valuePreview: w?.body?.value?.substring(0, 120) || null,
        imgSrc:       w?.body?.img?.src || null,
        link:         w?.body?.link || null,
      }));
      return { content: [{ type: "text", text: JSON.stringify({ total: resultado.length, widgets: resultado }, null, 2) }] };
    } catch (err) {
      return { content: [{ type: "text", text: `❌ Erro: ${err.response?.data?.message || err.message}` }], isError: true };
    }
  }
);

// ── Tool 6: upload_asset ──────────────────────────────────────────────────────
server.tool(
  "upload_asset",
  "Baixa imagem de uma URL (ex: Figma) e sobe para o HubSpot File Manager. Retorna URL pública permanente.",
  { url_origem: z.string(), nome_arquivo: z.string(), pasta: z.string().optional().default("crm-emails") },
  async ({ url_origem, nome_arquivo, pasta }) => {
    try {
      console.log(`[upload_asset] baixando: ${url_origem}`);
      const downloadRes = await axios.get(url_origem, {
        responseType: "arraybuffer", timeout: 30000,
        headers: url_origem.includes("figma.com") && process.env.FIGMA_TOKEN
          ? { "X-Figma-Token": process.env.FIGMA_TOKEN } : {},
      });
      const fileBuffer = Buffer.from(downloadRes.data);
      const contentType = downloadRes.headers["content-type"] || "image/png";
      const { id: fileId, url: fileUrl, name } = await subirParaHubspot(fileBuffer, nome_arquivo, pasta, contentType);
      const aviso = contentType.includes("png") ? await checarFundoBranco(fileBuffer) : null;
      console.log(`[upload_asset] ✅ ${fileUrl}`);
      return { content: [{ type: "text", text: JSON.stringify({ sucesso: true, fileId, nome: name, url_publica: fileUrl, aviso }, null, 2) }] };
    } catch (err) {
      return { content: [{ type: "text", text: `❌ Erro upload: ${err.response?.data?.message || err.message}` }], isError: true };
    }
  }
);

// ── Tool 6b: exportar_figma_para_hubspot ─────────────────────────────────────
server.tool(
  "exportar_figma_para_hubspot",
  `Exporta um nó do Figma pela API REST (mesmo resultado do botão Export do Figma, preserva transparência)
   e sobe no HubSpot File Manager. USE ESTA TOOL para os assets de e-mail em vez do download_assets
   do MCP do Figma. Para ícones e elementos soltos, passe o node_id da própria camada, nunca o frame
   que a envolve. Com overwrite ativo, reenviar o mesmo nome e pasta mantém a URL e atualiza rascunhos.
   Se a resposta trouxer "aviso", informe o usuário antes de montar o e-mail.`,
  {
    file_key: z.string().describe("fileKey da URL do Figma (trecho depois de /design/)"),
    node_id: z.string().describe("ID do nó, ex: 6916:217 ou 6916-217"),
    nome_arquivo: z.string().describe("Nome do arquivo com extensão .png"),
    pasta: z.string().optional().default("crm-emails"),
    escala: z.number().optional().default(2).describe("Escala do export (padrão 2x)"),
  },
  async ({ file_key, node_id, nome_arquivo, pasta, escala }) => {
    try {
      if (!process.env.FIGMA_TOKEN) throw new Error("FIGMA_TOKEN não definido no servidor");
      const id = node_id.replace(/-/g, ":");
      console.log(`[exportar_figma_para_hubspot] exportando ${file_key} / ${id} @${escala}x`);
      const exp = await axios.get(`https://api.figma.com/v1/images/${file_key}`, {
        params: { ids: id, format: "png", scale: escala },
        headers: { "X-Figma-Token": process.env.FIGMA_TOKEN },
        timeout: 60000,
      });
      const imgUrl = exp.data?.images?.[id];
      if (!imgUrl) throw new Error(`Figma não retornou imagem para ${id}: ${JSON.stringify(exp.data?.err || exp.data)}`);
      const img = await axios.get(imgUrl, { responseType: "arraybuffer", timeout: 30000 });
      const buffer = Buffer.from(img.data);
      const { id: fileId, url, name } = await subirParaHubspot(buffer, nome_arquivo, pasta, "image/png");
      const aviso = await checarFundoBranco(buffer);
      console.log(`[exportar_figma_para_hubspot] ✅ ${url}${aviso ? " ⚠️ " + aviso : ""}`);
      return { content: [{ type: "text", text: JSON.stringify({ sucesso: true, fileId, nome: name, url_publica: url, aviso }, null, 2) }] };
    } catch (err) {
      const detail = err.response?.data?.err || err.response?.data?.message || err.message;
      console.error("[exportar_figma_para_hubspot] ❌", detail);
      return { content: [{ type: "text", text: `❌ Erro export: ${typeof detail === "string" ? detail : JSON.stringify(detail)}` }], isError: true };
    }
  }
);

// ── Tool 7: debug_email_raw ───────────────────────────────────────────────────
server.tool(
  "debug_email_raw",
  "Retorna as chaves top-level e de content de um e-mail para diagnóstico.",
  { email_id: z.string() },
  async ({ email_id }) => {
    try {
      const res = await hs.get(`/marketing/v3/emails/${email_id}`);
      const data = res.data;
      return {
        content: [{
          type: "text",
          text: JSON.stringify({
            top_level_keys: Object.keys(data),
            content_keys: Object.keys(data.content || {}),
            widget_keys: Object.keys(data.content?.widgets || {}),
            content_string_fields: Object.fromEntries(
              Object.entries(data.content || {})
                .filter(([, v]) => typeof v === "string")
                .map(([k, v]) => [k, v.substring(0, 300)])
            ),
            widget_sample: Object.entries(data.content?.widgets || {})
              .slice(0, 3)
              .map(([k, v]) => ({
                key: k,
                bodyKeys: Object.keys(v?.body || {}),
                preview: JSON.stringify(v?.body)?.substring(0, 200),
              })),
          }, null, 2),
        }],
      };
    } catch (err) {
      const detail = err.response?.data?.message || err.response?.data || err.message;
      return { content: [{ type: "text", text: `❌ Erro: ${JSON.stringify(detail)}` }], isError: true };
    }
  }
);

// ── Tool 8: notificar_crm ─────────────────────────────────────────────────────
server.tool(
  "notificar_crm",
  "Envia mensagem no Slack avisando que um rascunho está pronto para disparo.",
  { nome_email: z.string(), assunto: z.string(), edit_url: z.string(), responsavel: z.string().optional(), observacoes: z.string().optional() },
  async ({ nome_email, assunto, edit_url, responsavel, observacoes }) => {
    if (!SLACK_WEBHOOK_URL) return { content: [{ type: "text", text: "❌ SLACK_WEBHOOK_URL não configurado." }], isError: true };
    try {
      const mencao = responsavel ? `*Responsável:* ${responsavel}\n` : "";
      const obs = observacoes ? `*Observações:* ${observacoes}\n` : "";
      await axios.post(SLACK_WEBHOOK_URL, {
        blocks: [
          { type: "header", text: { type: "plain_text", text: "📧 E-mail pronto para disparo!", emoji: true } },
          { type: "section", text: { type: "mrkdwn", text: `*${nome_email}*\n*Assunto:* ${assunto}\n${mencao}${obs}` } },
          { type: "actions", elements: [{ type: "button", text: { type: "plain_text", text: "🚀 Abrir no HubSpot", emoji: true }, url: edit_url, style: "primary" }] },
          { type: "context", elements: [{ type: "mrkdwn", text: `Criado pelo Claude • ${new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}` }] },
        ],
      });
      return { content: [{ type: "text", text: JSON.stringify({ sucesso: true }, null, 2) }] };
    } catch (err) {
      return { content: [{ type: "text", text: `❌ Erro Slack: ${err.message}` }], isError: true };
    }
  }
);

// ═══ v4.2 — Inspeção e atualização de links/imagens em e-mails existentes ═══

const EMAILS = "/marketing/v3/emails";
const ACCOUNT_ID = () => process.env.HUBSPOT_ACCOUNT_ID || "5338832";
const editUrlDe = (id) => `https://app.hubspot.com/email/${ACCOUNT_ID()}/edit/${id}/content`;

// JSON estável para comparar versão publicada x rascunho: ordena chaves e ignora
// campos null (a API devolve "campo: null" numa versão e omite o campo na outra)
const estavel = (v) =>
  Array.isArray(v) ? `[${v.map(estavel).join(",")}]`
  : v && typeof v === "object"
    ? `{${Object.keys(v).filter((k) => v[k] != null).sort().map((k) => `${JSON.stringify(k)}:${estavel(v[k])}`).join(",")}}`
  : JSON.stringify(v);

// Lê o e-mail. Se estiver publicado (inclusive automatizado de workflow), lê e grava
// na versão de rascunho (buffer) — a versão no ar só muda quando for publicada.
async function lerEmail(email_id) {
  const { data: atual } = await hs.get(`${EMAILS}/${email_id}`);
  const publicado = !!atual.isPublished && atual.state !== "DRAFT";
  if (!publicado) {
    return { email: atual, conteudo: atual.content, publicado: false, rotaEscrita: `${EMAILS}/${email_id}`, rascunhoPendente: false };
  }
  const { data: rascunho } = await hs.get(`${EMAILS}/${email_id}/draft`);
  return {
    email: atual,
    conteudo: rascunho.content,
    publicado: true,
    rotaEscrita: `${EMAILS}/${email_id}/draft`,
    rascunhoPendente: estavel(rascunho.content) !== estavel(atual.content),
  };
}

function contextoEmail(leitura) {
  const e = leitura.email;
  const avisos = [];
  if (leitura.publicado && e.type === "BATCH_EMAIL")
    avisos.push("E-mail único (BATCH) já publicado/enviado: alterar não muda o que já foi entregue.");
  const temSecoes = Object.values(leitura.conteudo?.flexAreas || {}).some((a) => (a?.sections || []).length);
  if (!temSecoes)
    avisos.push(`Template codificado (${leitura.conteudo?.templatePath || "sem seções"}): todos os widgets são listados, e links escritos direto no arquivo do template (Design Manager) não aparecem aqui.`);
  if (leitura.rascunhoPendente)
    avisos.push("Este e-mail publicado JÁ tinha alterações não publicadas no rascunho. Ao publicar, elas vão junto.");
  return {
    id: e.id,
    nome: e.name,
    assunto: e.subject,
    tipo: e.type,
    estado: e.state,
    publicado: leitura.publicado,
    versao_lida: leitura.publicado ? "rascunho do e-mail publicado (o que será publicado na próxima atualização)" : "rascunho",
    editUrl: editUrlDe(e.id),
    avisos: avisos.length ? avisos : undefined,
  };
}

// Grava widgets, confere e (opcionalmente) publica
async function gravarWidgets(email_id, leitura, novosWidgets, esperado, publicar) {
  await hs.patch(leitura.rotaEscrita, { content: { ...leitura.conteudo, widgets: novosWidgets } });

  // conferência: relê e verifica cada alvo
  const releitura = await lerEmail(email_id);
  const itens = extrairLinks(releitura.conteudo, { incluirNaoUsados: true });
  const falhas = esperado
    .filter(({ link_id, url }) => itens.find((i) => i.id === link_id)?.url !== normalizarUrl(url))
    .map(({ link_id, url }) => ({ link_id, esperado: url, encontrado: itens.find((i) => i.id === link_id)?.url ?? null }));

  const out = { gravado: true, conferencia: falhas.length ? { ok: false, falhas } : { ok: true } };

  if (leitura.publicado) {
    out.situacao = "Alteração salva no RASCUNHO do e-mail publicado. A versão no ar (e nos workflows) só muda depois de publicar.";
    out.desfazer = `POST ${EMAILS}/${email_id}/draft/reset descarta o rascunho e volta à versão publicada.`;
    if (publicar) {
      if (leitura.email.type !== "AUTOMATED_EMAIL") {
        out.publicacao = { publicado: false, motivo: `Publicação automática só é permitida para AUTOMATED_EMAIL (este é ${leitura.email.type}). Publicar um BATCH_EMAIL dispara envio.` };
      } else if (falhas.length) {
        out.publicacao = { publicado: false, motivo: "Conferência falhou; não publiquei. Revise no editor." };
      } else {
        try {
          await hs.post(`${EMAILS}/${email_id}/publish`);
          out.publicacao = { publicado: true };
          out.situacao = "Alteração publicada: workflows passam a usar a nova versão nos próximos envios.";
        } catch (err) {
          out.publicacao = {
            publicado: false,
            motivo: err.response?.data?.message || err.message,
            como_publicar: "Abra o editUrl e clique em 'Atualizar' (ou 'Publicar') no HubSpot.",
          };
        }
      }
    } else {
      out.como_publicar = "Abra o editUrl e clique em 'Atualizar', ou chame de novo com publicar=true.";
    }
  } else if (publicar) {
    out.publicacao = { publicado: false, motivo: "E-mail é rascunho (nunca publicado); nada a publicar." };
  }
  return out;
}

const respostaTexto = (obj, isError = false) => ({ content: [{ type: "text", text: JSON.stringify(obj, null, 2) }], ...(isError ? { isError: true } : {}) });
const respostaErro = (err, tool) => {
  const detail = err.response?.data?.message || err.response?.data || err.message;
  console.error(`[${tool}] ❌`, detail);
  return { content: [{ type: "text", text: `❌ Erro: ${typeof detail === "string" ? detail : JSON.stringify(detail)}` }], isError: true };
};

// ── Tool 9: inspecionar_links ─────────────────────────────────────────────────
server.tool(
  "inspecionar_links",
  `Lista todos os links e imagens de um e-mail já cadastrado (rascunho, publicado ou automatizado de workflow):
   botões CTA (módulo de botão ou <a> estilizado), links de imagem, links de texto, redes sociais e src das imagens.
   Cada item tem um link_id (ex: "module_123#2") usado por atualizar_links e substituir_imagem.
   Mostra UTMs separadas e alertas (utm_campaign vazio, http://, link vazio).
   Links que são só token HubL (unsubscribe etc.) aparecem como protegidos e não podem ser alterados.
   Em e-mail publicado, lê a versão de RASCUNHO (a que será publicada).`,
  {
    email_id: z.string(),
    tipos: z.array(z.enum(["cta", "link_imagem", "link_texto", "link_social", "imagem_src"])).optional()
      .describe("Filtrar por tipo. Omitir = todos."),
    incluir_nao_usados: z.boolean().optional().default(false)
      .describe("Inclui widgets que existem no e-mail mas não estão em nenhuma seção visível."),
  },
  async ({ email_id, tipos, incluir_nao_usados }) => {
    try {
      const leitura = await lerEmail(email_id);
      let itens = extrairLinks(leitura.conteudo, { incluirNaoUsados: incluir_nao_usados });
      if (tipos?.length) itens = itens.filter((i) => tipos.includes(i.tipo));
      const porTipo = itens.reduce((acc, i) => ({ ...acc, [i.tipo]: (acc[i.tipo] || 0) + 1 }), {});
      const alertas = itens.filter((i) => i.alertas.length).map((i) => `${i.id} (${i.tipo}): ${i.alertas.join("; ")}`);
      return respostaTexto({
        email: contextoEmail(leitura),
        totais: { itens: itens.length, por_tipo: porTipo },
        alertas: alertas.length ? alertas : undefined,
        links: itens.map(resumoItem),
      });
    } catch (err) {
      return respostaErro(err, "inspecionar_links");
    }
  }
);

// ── Tool 10: atualizar_links ──────────────────────────────────────────────────
server.tool(
  "atualizar_links",
  `Troca URLs de links (CTA, link de imagem, texto, redes sociais) ou o src de imagens em um e-mail existente.
   FLUXO: 1) inspecionar_links  2) atualizar_links com modo="previa"  3) mostrar o antes/depois ao usuário
   4) só com confirmação, repetir com modo="aplicar".
   Cada alteração aponta o alvo por link_id (uma ocorrência; envie também url_atual como trava) ou por url_atual
   (todas as ocorrências daquela URL, opcionalmente só em widget_key). A URL nova é gravada exatamente como enviada
   — UTMs não são preenchidas automaticamente.
   E-mail publicado/automatizado: a alteração vai para o rascunho dele. publicar=true tenta publicar
   (só AUTOMATED_EMAIL; nunca usar sem o usuário pedir explicitamente).`,
  {
    email_id: z.string(),
    alteracoes: z.array(z.object({
      link_id: z.string().optional().describe("link_id vindo de inspecionar_links"),
      url_atual: z.string().optional().describe("URL atual exata. Sozinha: troca todas as ocorrências. Com link_id: trava de segurança."),
      widget_key: z.string().optional().describe("Restringe a troca por url_atual a um widget"),
      url_nova: z.string().describe("URL nova completa (https://...), mailto:, tel: ou contendo HubL"),
    })).min(1),
    modo: z.enum(["previa", "aplicar"]).optional().default("previa"),
    publicar: z.boolean().optional().default(false),
  },
  async ({ email_id, alteracoes, modo, publicar }) => {
    try {
      const leitura = await lerEmail(email_id);
      const itens = extrairLinks(leitura.conteudo, { incluirNaoUsados: true });
      const erros = [];
      const avisos = [];
      const operacoes = [];
      const vistos = new Set();
      for (const alt of alteracoes) {
        if (!urlValida(alt.url_nova)) { erros.push(`url_nova inválida: "${alt.url_nova}"`); continue; }
        const { alvos, erro } = resolverAlvos(itens, alt);
        if (erro) { erros.push(erro); continue; }
        avisos.push(...avisosDaUrlNova(alt.url_nova));
        for (const item of alvos) {
          if (vistos.has(item.id)) { erros.push(`${item.id} recebeu mais de uma alteração.`); continue; }
          vistos.add(item.id);
          operacoes.push({ item, campo: "url", valor: alt.url_nova.trim() });
        }
      }
      const previa = operacoes.map(({ item, valor }) => ({
        link_id: item.id, widget: item.widget, tipo: item.tipo, texto: item.texto || undefined,
        antes: item.url, depois: normalizarUrl(valor), em_uso: item.em_uso ? undefined : false,
      }));
      const base = { email: contextoEmail(leitura), modo, alteracoes: previa, avisos: avisos.length ? [...new Set(avisos)] : undefined };

      if (erros.length) return respostaTexto({ ...base, erros, gravado: false, nota: "Nada foi gravado. Corrija os erros e rode de novo." }, true);
      if (!operacoes.length) return respostaTexto({ ...base, gravado: false, nota: "Nenhuma alteração a fazer." });
      if (modo === "previa") return respostaTexto({ ...base, gravado: false, proximo_passo: "Confirme com o usuário e chame de novo com modo=\"aplicar\"." });

      const novos = aplicarOperacoes(leitura.conteudo.widgets, operacoes);
      const resultado = await gravarWidgets(email_id, leitura, novos, previa.map((p) => ({ link_id: p.link_id, url: p.depois })), publicar);
      console.log(`[atualizar_links] ✅ ${email_id}: ${operacoes.length} link(s)`);
      return respostaTexto({ ...base, ...resultado });
    } catch (err) {
      return respostaErro(err, "atualizar_links");
    }
  }
);

// ── Tool 11: substituir_imagem ────────────────────────────────────────────────
async function obterImagem({ figma_file_key, figma_node_id, url_origem, escala }) {
  if (figma_file_key && figma_node_id) {
    if (!process.env.FIGMA_TOKEN) throw new Error("FIGMA_TOKEN não definido no servidor");
    const id = figma_node_id.replace(/-/g, ":");
    const exp = await axios.get(`https://api.figma.com/v1/images/${figma_file_key}`, {
      params: { ids: id, format: "png", scale: escala },
      headers: { "X-Figma-Token": process.env.FIGMA_TOKEN },
      timeout: 60000,
    });
    const imgUrl = exp.data?.images?.[id];
    if (!imgUrl) throw new Error(`Figma não retornou imagem para ${id}: ${JSON.stringify(exp.data?.err || exp.data)}`);
    const img = await axios.get(imgUrl, { responseType: "arraybuffer", timeout: 30000 });
    return { buffer: Buffer.from(img.data), contentType: "image/png" };
  }
  const res = await axios.get(url_origem, {
    responseType: "arraybuffer", timeout: 30000,
    headers: url_origem.includes("figma.com") && process.env.FIGMA_TOKEN ? { "X-Figma-Token": process.env.FIGMA_TOKEN } : {},
  });
  return { buffer: Buffer.from(res.data), contentType: res.headers["content-type"] || "image/png" };
}

// caminho do arquivo dentro do File Manager a partir da URL pública (ex: "crm-emails/x.png")
const caminhoNoFileManager = (url) => {
  const m = normalizarUrl(url).match(/\/hubfs\/\d+\/(.+?)(\?|$)/);
  try { return m ? decodeURIComponent(m[1]) : null; } catch { return m ? m[1] : null; }
};

server.tool(
  "substituir_imagem",
  `Substitui uma imagem de um e-mail existente (rascunho, publicado ou automatizado de workflow):
   exporta do Figma (figma_file_key + figma_node_id, preserva transparência) ou baixa de url_origem,
   sobe no File Manager e troca o src no e-mail. Opcionalmente troca alt e o link de clique da imagem (link_novo).
   Em imagens de módulo, a altura é recalculada pela proporção da nova imagem, mantendo a largura.
   FLUXO: inspecionar_links (tipos=["imagem_src"]) → modo="previa" → confirmação do usuário → modo="aplicar".
   Na prévia nada é enviado ao File Manager. Use nome_arquivo NOVO: reaproveitar o nome de um arquivo existente
   sobrescreve a imagem em TODOS os e-mails que a usam. Se a resposta trouxer aviso de fundo branco, informe o usuário.
   E-mail publicado: grava no rascunho; publicar=true tenta publicar (só AUTOMATED_EMAIL, só se o usuário pedir).`,
  {
    email_id: z.string(),
    link_id: z.string().optional().describe("link_id (tipo imagem_src) vindo de inspecionar_links"),
    src_atual: z.string().optional().describe("URL atual da imagem. Sozinha: troca todas as ocorrências. Com link_id: trava."),
    widget_key: z.string().optional(),
    figma_file_key: z.string().optional(),
    figma_node_id: z.string().optional().describe("ID da camada, ex: 6916:217 ou 6916-217"),
    url_origem: z.string().optional().describe("Alternativa ao Figma: URL pública da nova imagem"),
    escala: z.number().optional().default(2),
    nome_arquivo: z.string().describe("Nome do novo arquivo, com extensão (ex: banner-dezembro-v2.png)"),
    pasta: z.string().optional().default("crm-emails"),
    alt: z.string().optional().describe("Novo texto alternativo"),
    link_novo: z.string().optional().describe("Novo link de clique da imagem (se a imagem tiver link/âncora)"),
    modo: z.enum(["previa", "aplicar"]).optional().default("previa"),
    publicar: z.boolean().optional().default(false),
  },
  async (args) => {
    const { email_id, link_id, src_atual, widget_key, figma_file_key, figma_node_id, url_origem, escala, nome_arquivo, pasta, alt, link_novo, modo, publicar } = args;
    try {
      if (!(figma_file_key && figma_node_id) && !url_origem)
        return respostaTexto({ erro: "Informe figma_file_key + figma_node_id, ou url_origem." }, true);
      if (link_novo && !urlValida(link_novo)) return respostaTexto({ erro: `link_novo inválido: "${link_novo}"` }, true);

      const leitura = await lerEmail(email_id);
      const itens = extrairLinks(leitura.conteudo, { incluirNaoUsados: true });
      const { alvos, erro } = resolverAlvos(itens, { link_id, url_atual: src_atual, widget_key }, { somenteImagens: true });
      if (erro) return respostaTexto({ email: contextoEmail(leitura), erro, gravado: false }, true);

      const pastaLimpa = pasta.replace(/^\/+|\/+$/g, "");
      const destino = `${pastaLimpa}/${nome_arquivo}`;
      const avisos = [];
      const reuso = alvos.filter((a) => caminhoNoFileManager(a.url) === destino);
      if (reuso.length)
        avisos.push(`O arquivo ${destino} já é a imagem atual: o upload com overwrite troca esta imagem em TODOS os e-mails que a usam. Prefira um nome novo.`);
      const semLink = link_novo ? alvos.filter((a) => !a._pai) : [];
      if (semLink.length) avisos.push(`${semLink.map((a) => a.id).join(", ")} não está dentro de um link; link_novo não será aplicado nessas imagens.`);
      if (link_novo) avisos.push(...avisosDaUrlNova(link_novo));

      const previa = alvos.map((a) => ({
        link_id: a.id, widget: a.widget, alt_atual: a.texto || undefined, src_atual: a.url,
        src_novo: `(upload em ${destino})`,
        alt_novo: alt,
        link_atual: a._pai ? a._pai.url : undefined,
        link_novo: link_novo && a._pai ? link_novo : undefined,
        em_uso: a.em_uso ? undefined : false,
      }));
      const base = { email: contextoEmail(leitura), modo, origem: figma_file_key ? `figma ${figma_file_key} / ${figma_node_id}` : url_origem, imagens: previa, avisos: avisos.length ? avisos : undefined };
      if (modo === "previa") return respostaTexto({ ...base, gravado: false, proximo_passo: "Confirme com o usuário e chame de novo com modo=\"aplicar\"." });

      // 1) obter + subir imagem
      const { buffer, contentType } = await obterImagem({ figma_file_key, figma_node_id, url_origem, escala });
      const meta = await sharp(buffer).metadata().catch(() => ({}));
      const { id: fileId, url: novaUrl } = await subirParaHubspot(buffer, nome_arquivo, pastaLimpa, contentType);
      const avisoFundo = contentType.includes("png") ? await checarFundoBranco(buffer) : null;
      if (avisoFundo) avisos.push(avisoFundo);

      // 2) montar operações
      const operacoes = [];
      const esperado = [];
      for (const a of alvos) {
        operacoes.push({ item: a, campo: "url", valor: novaUrl });
        esperado.push({ link_id: a.id, url: novaUrl });
        if (alt !== undefined) operacoes.push({ item: a, campo: "alt", valor: alt });
        if (a.caminhoAltura && typeof a.largura === "number" && meta.width && meta.height)
          operacoes.push({ item: a, campo: "altura", valor: Math.round((a.largura * meta.height) / meta.width) });
        if (link_novo && a._pai) {
          operacoes.push({ item: a._pai, campo: "url", valor: link_novo.trim() });
          esperado.push({ link_id: a._pai.id, url: link_novo.trim() });
        }
      }
      const novos = aplicarOperacoes(leitura.conteudo.widgets, operacoes);
      const resultado = await gravarWidgets(email_id, leitura, novos, esperado, publicar);
      console.log(`[substituir_imagem] ✅ ${email_id}: ${alvos.length} imagem(ns) → ${novaUrl}`);
      return respostaTexto({
        ...base,
        imagens: previa.map((p) => ({ ...p, src_novo: novaUrl })),
        arquivo: { fileId, url_publica: novaUrl, largura_px: meta.width, altura_px: meta.height },
        avisos: avisos.length ? avisos : undefined,
        ...resultado,
      });
    } catch (err) {
      return respostaErro(err, "substituir_imagem");
    }
  }
);

// ─── HTTP Server ──────────────────────────────────────────────────────────────
const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const BASE_URL = (process.env.RENDER_EXTERNAL_URL || `http://localhost:${PORT}`).replace(/\/$/, "");
const MCP_SECRET = process.env.MCP_SECRET || "amorsaude-mcp-secret";
const OAUTH_CLIENT_ID = process.env.OAUTH_CLIENT_ID || "amorsaude-client-id";
const OAUTH_CLIENT_SECRET = process.env.OAUTH_CLIENT_SECRET || "amorsaude-client-secret";
const authCodes = new Map();

app.get("/", (_req, res) => res.json({ name: "hubspot-email-mcp", version: VERSION, status: "ok" }));

app.get("/.well-known/oauth-authorization-server", (_req, res) => res.json({
  issuer: BASE_URL,
  authorization_endpoint: `${BASE_URL}/authorize`,
  token_endpoint: `${BASE_URL}/token`,
  response_types_supported: ["code"],
  grant_types_supported: ["authorization_code"],
  code_challenge_methods_supported: ["S256", "plain"],
  token_endpoint_auth_methods_supported: ["client_secret_post", "client_secret_basic", "none"],
}));

const handleAuthorize = (req, res) => {
  const { redirect_uri, state, code_challenge, code_challenge_method, client_id } = req.query;
  if (!redirect_uri) return res.status(400).json({ error: "redirect_uri obrigatório" });
  const code = `code_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  authCodes.set(code, { redirect_uri, code_challenge, code_challenge_method, client_id, created_at: Date.now() });
  const callbackUrl = new URL(redirect_uri);
  callbackUrl.searchParams.set("code", code);
  if (state) callbackUrl.searchParams.set("state", state);
  res.redirect(callbackUrl.toString());
};
app.get("/oauth/authorize", handleAuthorize);
app.get("/authorize", handleAuthorize);

const handleToken = (req, res) => {
  let body = req.body;
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch { body = Object.fromEntries(new URLSearchParams(body)); }
  }
  const authHeader = req.headers["authorization"] || "";
  if (authHeader.startsWith("Basic ")) {
    const [id, secret] = Buffer.from(authHeader.slice(6), "base64").toString().split(":");
    body.client_id = body.client_id || id;
    body.client_secret = body.client_secret || secret;
  }
  const { code, grant_type, client_id, client_secret } = body || {};
  if (client_id && client_id !== OAUTH_CLIENT_ID) return res.status(401).json({ error: "invalid_client" });
  if (client_secret && client_secret !== OAUTH_CLIENT_SECRET) return res.status(401).json({ error: "invalid_client" });
  if (grant_type === "authorization_code") {
    if (!code || !authCodes.has(code)) return res.status(400).json({ error: "invalid_grant" });
    authCodes.delete(code);
  }
  res.json({ access_token: MCP_SECRET, token_type: "bearer", expires_in: 31536000 });
};
app.post("/oauth/token", express.text({ type: "*/*" }), handleToken);
app.post("/token", express.text({ type: "*/*" }), handleToken);

app.post("/mcp", async (req, res) => {
  const token = (req.headers["authorization"] || "").replace(/^[Bb]earer\s+/, "").trim();
  if (token !== MCP_SECRET) {
    res.setHeader("WWW-Authenticate", `Bearer realm="${BASE_URL}"`);
    return res.status(401).json({ error: "Unauthorized" });
  }
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  res.on("close", () => transport.close());
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
});

app.get("/mcp", (_req, res) => res.json({ name: "hubspot-email-mcp", version: VERSION }));
app.get("/health", (_req, res) => res.json({ status: "ok", version: VERSION }));

app.listen(PORT, () => {
  console.log(`✅ HubSpot MCP v${VERSION} rodando na porta ${PORT}`);
  console.log(`   Bases: ${NOMES_MODELOS.map(m => `${m}=${MODELOS[m].emailBaseId}`).join(", ")}`);
  console.log(`   Tools: montar_email_hibrido, inspecionar_secoes, inspecionar_widgets, listar_emails, atualizar_email_rascunho, upload_asset, exportar_figma_para_hubspot, debug_email_raw, notificar_crm, inspecionar_links, atualizar_links, substituir_imagem`);
  for (const m of NOMES_MODELOS) console.log(`   Modelo ${m}: base ${MODELOS[m].emailBaseId} | widgets: ${Object.keys(MODELOS[m].widgets).join(", ")}`);
});
