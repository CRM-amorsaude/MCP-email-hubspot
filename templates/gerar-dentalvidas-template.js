// Gera templates/dentalvidas-base-template-v2.html a partir de dentalvidas.js,
// para o rodapé e os exemplos do template serem os mesmos que o MCP escreve.
// Uso: node templates/gerar-dentalvidas-template.js
import { writeFileSync } from "node:fs";
import { DV_PLACEHOLDER_BANNER, DV_PLACEHOLDER_HEADER, DV_EXEMPLOS, gerarHtmlFooterDentalVidas, envolverBlocoDentalVidas } from "../dentalvidas.js";

// [widget_key, padding top, padding bottom]
const SECOES = [
  ["header", 0, 0],
  ["banner_hero", 24, 0],
  ["texto_intro", 32, 0],
  ["texto_corpo", 24, 0],
  ["bloco_lista", 24, 0],
  ["bloco_especial", 24, 0],
  ["texto_complementar", 24, 0],
  ["cta_principal", 24, 0],
  ["cta_secundario", 12, 0],
  ["texto_condicoes", 24, 32],
  ["footer_fixo", 0, 0],
];

const recuo = (txt, n) => txt.trim().split("\n").map(l => " ".repeat(n) + l).join("\n");

function secao([key, top, bottom]) {
  const bg = key === "footer_fixo" ? "#003d9e" : "#ffffff";
  let modulo;
  if (key === "banner_hero" || key === "header") {
    const ehHeader = key === "header";
    modulo = `            {% dnd_module "${key}",
                path="@hubspot/image_email",
                img={
                  'src': '${ehHeader ? DV_PLACEHOLDER_HEADER : DV_PLACEHOLDER_BANNER}',
                  'alt': '${ehHeader ? "DentalVidas" : "Banner DentalVidas"}',
                  'width': 600
                },
                hs_enable_module_padding=False %}
            {% end_dnd_module %}`;
  } else {
    const corpo = key === "footer_fixo"
      ? gerarHtmlFooterDentalVidas("")
      : envolverBlocoDentalVidas(key, DV_EXEMPLOS[key]);
    modulo = `            {% dnd_module "${key}",
                path="@hubspot/rich_text",
                hs_enable_module_padding=False %}
              {% module_attribute "html" %}
${recuo(corpo, 16)}
              {% end_module_attribute %}
            {% end_dnd_module %}`;
  }
  const lados = key === "header" ? ", 'left': 0, 'right': 0" : "";
  return `        {% dnd_section background_color="${bg}", padding={'top': ${top}, 'bottom': ${bottom}${lados}} %}
          {% dnd_column width=12 %}
${modulo}
          {% end_dnd_column %}
        {% end_dnd_section %}`;
}

const template = `<!--
  templateType: "email"
  isAvailableForNewContent: true
-->
{#
  DentalVidas — Template Base de E-mail (v2)
  Design Manager → HTML + HubL → Email
  Gerado por templates/gerar-dentalvidas-template.js (repo MCP-email-hubspot). Não editar à mão:
  altere dentalvidas.js e gere de novo.

  SEM HEADER FIXO (v2, dez/2026): o cabeçalho é o widget "header" (image_email), o primeiro do miolo,
  exportado do Figma de cada e-mail pelo MCP. A v1 (/dentalvidas-base-template.html, logo fixo) segue em
  uso pelos e-mails antigos: não editar.
  DnD AREA "main" editável via API. Widgets:
  header, banner_hero, texto_intro, texto_corpo, bloco_lista, bloco_especial, texto_complementar,
  cta_principal, cta_secundario, texto_condicoes, footer_fixo.
  O footer_fixo é reescrito pelo MCP em cada e-mail com as UTMs da campanha.
  Descadastro: {{ unsubscribe_link }} sobre a assinatura "Marketing DentalVidas" do e-mail base.
#}
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8"/>
  <meta http-equiv="X-UA-Compatible" content="IE=edge"/>
  <meta name="x-apple-disable-message-reformatting">
  {{ dnd_area_stylesheet }}
  {{ email_header_includes }}
  {{ reset_css_stylesheet }}
  <style type="text/css">
    body { margin:0; padding:0; background-color:#ffffff; font-family:Arial,sans-serif; }
    table, td { mso-table-lspace:0pt; mso-table-rspace:0pt; }
    img { border:0; outline:none; text-decoration:none; -ms-interpolation-mode:bicubic; }
    .email-wrapper { width:100%; background-color:#ffffff; }
    .email-container { max-width:600px; margin:0 auto; background-color:#ffffff; }
    @media only screen and (max-width:620px) {
      .email-container { width:100% !important; }
      .hs_cos_wrapper_type_image_email img { width:100% !important; height:auto !important; }
    }
  </style>
</head>
<body>

{% widget_block text "preview_text" overrideable=True, label="Preview Text" %}
  {% widget_attribute "value" %}{% end_widget_attribute %}
{% end_widget_block %}

<div class="email-wrapper" style="background-color:#ffffff;">
<table width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff">
<tr><td align="center" bgcolor="#ffffff">
<table width="600" cellpadding="0" cellspacing="0" border="0" class="email-container" bgcolor="#ffffff" style="max-width:600px;">

  <tr>
    <td>
      {% dnd_area "main", label="Conteúdo do E-mail" %}

${SECOES.map(secao).join("\n\n")}

      {% end_dnd_area %}
    </td>
  </tr>
</table>
</td></tr>
</table>
</div>

</body>
</html>
`;

const destino = new URL("./dentalvidas-base-template-v2.html", import.meta.url);
writeFileSync(destino, template);
console.log("ok:", destino.pathname);
