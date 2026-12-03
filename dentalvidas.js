// ─── Modelo DentalVidas ──────────────────────────────────────────────────────
// Template do Design Manager: /dentalvidas-base-template-v2.html (sem cabeçalho fixo; a v1 é dos e-mails antigos)
// E-mail base que o MCP clona: HUBSPOT_TEMPLATE_ID_DENTALVIDAS (ver README).
// A DentalVidas usa a marca AmorSaúde (255144) no HubSpot, mas tem assinatura
// e escritório próprios: o descadastro do rodapé cancela só "Marketing DentalVidas".

const ASSETS = "https://5338832.fs1.hubspotusercontent-na1.net/hubfs/5338832/crm-emails/template-dentalvidas";

export const DV_SUBSCRIPTION_ID = "2851546055";   // Marketing DentalVidas
export const DV_OFFICE_LOCATION_ID = "170688415851";

export const DV_PLACEHOLDER_BANNER = `${ASSETS}/dv-placeholder-banner.png`;
export const DV_PLACEHOLDER_HEADER = `${ASSETS}/dv-placeholder-header.png`;

export const DV_WIDGETS = {
  header:             { tipo: "image_email", funcao: "Cabeçalho do e-mail (logo). Exportar o header do Figma de cada e-mail, 600px de largura" },
  banner_hero:        { tipo: "image_email", funcao: "Banner/hero. Exportar a camada do hero no Figma (já com cantos arredondados e borda)" },
  texto_intro:        { tipo: "rich_text",   funcao: "Primeiros parágrafos, centralizados (Arial 16px #595959). Suporta {{ contact.firstname }}" },
  texto_corpo:        { tipo: "rich_text",   funcao: "Parágrafos seguintes do corpo, centralizados" },
  bloco_lista:        { tipo: "rich_text",   funcao: "Lista com marcadores quadrados #59c5c7 e texto azul #1368b3 (ex.: login/senha, passos)" },
  bloco_especial:     { tipo: "rich_text",   funcao: "Destaque da oferta: selo de preço, card de plano, imagem da condição" },
  texto_complementar: { tipo: "rich_text",   funcao: "Frase depois do destaque, antes do botão" },
  cta_principal:      { tipo: "rich_text",   funcao: "Botão pílula azul #21a9e2 com ícone de mão" },
  cta_secundario:     { tipo: "rich_text",   funcao: "Segundo botão, se houver" },
  texto_condicoes:    { tipo: "rich_text",   funcao: "Texto legal da condição/validade (13px)" },
  footer_fixo:        { tipo: "rich_text",   funcao: "Rodapé azul DentalVidas. Gerado automaticamente pelo MCP com as UTMs." },
};

// HTML de cada bloco que o template traz como exemplo (e referência de estilo).
export const DV_EXEMPLOS = {
  texto_intro: `<p style="font-family:Arial,sans-serif;font-size:16px;color:#595959;line-height:1.4;text-align:center;margin:0 0 24px 0;">Olá, {{ contact.firstname }}!</p>
<p style="font-family:Arial,sans-serif;font-size:16px;color:#595959;line-height:1.4;text-align:center;margin:0;">Texto de abertura do e-mail.</p>`,
  texto_corpo: `<p style="font-family:Arial,sans-serif;font-size:16px;color:#595959;line-height:1.4;text-align:center;margin:0;">Com a DentalVidas, você pode aproveitar <strong>uma condição especial</strong>.</p>`,
  bloco_lista: `<table cellpadding="0" cellspacing="0" border="0" align="center" style="margin:0 auto;">
  <tr><td valign="top" style="padding:11px 10px 0 0;"><div style="width:7px;height:7px;background-color:#59c5c7;border-radius:1px;font-size:0;line-height:0;">&nbsp;</div></td>
      <td style="font-family:Arial,sans-serif;font-size:16px;color:#1368b3;line-height:1.9;"><strong>Item:</strong> descrição</td></tr>
  <tr><td valign="top" style="padding:11px 10px 0 0;"><div style="width:7px;height:7px;background-color:#59c5c7;border-radius:1px;font-size:0;line-height:0;">&nbsp;</div></td>
      <td style="font-family:Arial,sans-serif;font-size:16px;color:#1368b3;line-height:1.9;"><strong>Item:</strong> descrição</td></tr>
</table>`,
  bloco_especial: `<table width="100%" cellpadding="0" cellspacing="0" border="0">
  <tr><td align="center"><img src="${ASSETS}/dv-placeholder-oferta.png" alt="Destaque da oferta" width="368" style="display:block;margin:0 auto;max-width:100%;height:auto;" /></td></tr>
</table>`,
  texto_complementar: `<p style="font-family:Arial,sans-serif;font-size:16px;color:#595959;line-height:1.4;text-align:center;margin:0;">Frase de apoio antes do botão.</p>`,
  cta_principal: ctaDentalVidas("Quero aproveitar", "https://www.dentalvidas.com.br/?utm_source=dentalvidas&utm_medium=emailhs&utm_campaign="),
  cta_secundario: ctaDentalVidas("Saiba mais", "https://www.dentalvidas.com.br/?utm_source=dentalvidas&utm_medium=emailhs&utm_campaign=", false),
  texto_condicoes: `<p style="font-family:Arial,sans-serif;font-size:13px;color:#595959;line-height:1.4;text-align:center;margin:0;">Condição válida para adesões no período de dd/mm/aaaa a dd/mm/aaaa.</p>`,
};

// Recuo lateral do Figma (texto ~440px de largura num e-mail de 600px). O MCP aplica
// este invólucro a todo rich_text do miolo, então o HTML do bloco não precisa de margem.
export function envolverBlocoDentalVidas(widget_key, html) {
  if (widget_key === "footer_fixo" || widget_key === "header" || !html) return html;
  if (html.includes('data-dv-recuo="1"')) return html;
  const lateral = widget_key.startsWith("texto") ? 72 : 32;
  return `<table data-dv-recuo="1" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="padding:0 ${lateral}px;">
${html}
</td></tr></table>`;
}

// Botão pílula do Figma: 258x49, raio 24,5, #21a9e2, Arial bold 20px branco + mão 24px.
export function ctaDentalVidas(texto, href, comMao = true) {
  const mao = comMao
    ? `&nbsp;&nbsp;<img src="${ASSETS}/icone-mao-cta.png" alt="" width="24" height="24" style="display:inline-block;vertical-align:middle;border:0;width:24px;height:24px;" />`
    : "";
  return `<table width="100%" cellpadding="0" cellspacing="0" border="0">
  <tr><td align="center">
    <table cellpadding="0" cellspacing="0" border="0" align="center">
      <tr><td align="center" bgcolor="#21a9e2" style="border-radius:25px;">
        <a href="${href}" target="_blank" style="display:inline-block;background-color:#21a9e2;color:#ffffff;font-family:Arial,sans-serif;font-size:20px;font-weight:bold;line-height:24px;text-decoration:none;padding:12px 36px;border-radius:25px;"><span style="vertical-align:middle;color:#ffffff;">${texto}</span>${mao}</a>
      </td></tr>
    </table>
  </td></tr>
</table>`;
}

// Rodapé DentalVidas. {{ unsubscribe_link }} leva à página de preferências do tipo de
// assinatura do e-mail (Marketing DentalVidas). Não usar {{ unsubscribe_link_all }} aqui:
// ele descadastra o contato de TODOS os e-mails, inclusive os do AmorSaúde.
export function gerarHtmlFooterDentalVidas(utm_campaign) {
  const utm = encodeURIComponent(utm_campaign || "");
  const site = `https://www.dentalvidas.com.br/?utm_source=dentalvidas&utm_medium=emailhs&utm_campaign=${utm}`;
  const politica = "https://www.dentalvidas.com.br/politica-de-privacidade";
  const link = "color:#38d7f2;text-decoration:underline;";
  const p = "font-family:Arial,sans-serif;font-size:12px;color:#ffffff;line-height:1.4;margin:0;";

  return `
<table width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#003d9e" style="background-color:#003d9e;">
  <tr>
    <td style="background-color:#003d9e;padding:40px 40px 40px 40px;">
      <table width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr>
          <td align="left" valign="middle">
            <table cellpadding="0" cellspacing="0" border="0">
              <tr>
                <td valign="middle" style="padding-right:8px;"><img src="${ASSETS}/icone-telefone.png" alt="" width="16" height="16" style="display:block;border:0;width:16px;height:16px;" /></td>
                <td valign="middle" style="font-family:Arial,sans-serif;font-size:16px;font-weight:bold;color:#ffffff;white-space:nowrap;">(31) 99311-4906</td>
              </tr>
            </table>
          </td>
          <td align="right" valign="middle">
            <table cellpadding="0" cellspacing="0" border="0">
              <tr>
                <td style="padding-left:14px;"><a href="https://www.facebook.com/dentalvidas" target="_blank"><img src="${ASSETS}/social-facebook.png" alt="Facebook" width="20" height="20" style="display:block;border:0;width:20px;height:20px;" /></a></td>
                <td style="padding-left:14px;"><a href="https://www.instagram.com/dentalvidas/" target="_blank"><img src="${ASSETS}/social-instagram.png" alt="Instagram" width="20" height="20" style="display:block;border:0;width:20px;height:20px;" /></a></td>
                <td style="padding-left:14px;"><a href="${site}" target="_blank"><img src="${ASSETS}/social-site.png" alt="Site DentalVidas" width="20" height="20" style="display:block;border:0;width:20px;height:20px;" /></a></td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
      <p style="${p}padding-top:16px;">
        Caso não queira mais receber nossos e-mails <a href="{{ unsubscribe_link }}" style="${link}">Clique aqui</a>. Aguarde até 3 dias úteis para que seu contato seja retirado de nossa base de clientes. Para maiores informações, leia nosso <a href="${politica}" target="_blank" style="${link}">Termo de Uso</a> e <a href="${politica}" target="_blank" style="${link}">Política de Dados</a>.
      </p>
      <p style="${p}">&nbsp;</p>
      <p style="${p}"><a href="mailto:faleconosco@dentalvidas.com.br" style="color:#ffffff;text-decoration:none;">Faleconosco@dentalvidas.com.br</a></p>
      <p style="${p}">{{ site_settings.company_street_address_1 }}, {{ site_settings.company_city }}, {{ site_settings.company_zip }}</p>
      <p style="${p}">&nbsp;</p>
      <p style="${p}">Responsável Técnico: Wanderson Lage CRO: 24186 MG</p>
    </td>
  </tr>
</table>`;
}
