// ─── Extração e substituição de links/imagens em e-mails HubSpot ────────────
// Funções puras (sem chamadas de API), usadas por inspecionar_links,
// atualizar_links e substituir_imagem.
//
// Princípio: o HTML dos widgets nunca é reserializado. Cada link/imagem é
// localizado pela posição do valor do atributo na string, e a troca altera só
// esse trecho. Campos estruturados (destination de botão, link/img.src de
// imagem, url de redes sociais) são alterados pelo caminho no JSON.

const CHAVES_LINK = new Set(["destination", "link", "url", "href"]);
const CHAVES_IGNORADAS = new Set(["hs_wrapper_css", "style", "font_style", "css", "styles"]);

export const normalizarUrl = (u) => (u || "").replace(/&amp;/g, "&").trim();
const temHubl = (u) => /\{\{|\{%/.test(u || "");
// Link que é só um token HubL (unsubscribe_link, view_as_page_url...) — não editável
const ehHublPuro = (u) => /^\s*(\{\{[\s\S]*?\}\}|\{%[\s\S]*?%\})\s*$/.test(u || "");

function extrairUtms(url) {
  const n = normalizarUrl(url);
  const q = n.split("?").slice(1).join("?").split("#")[0];
  if (!q) return null;
  const out = {};
  for (const parte of q.split("&")) {
    const [k, ...v] = parte.split("=");
    if (/^utm_/i.test(k)) out[k.toLowerCase()] = v.join("=");
  }
  return Object.keys(out).length ? out : null;
}

function alertasDe(url, tipo) {
  const a = [];
  const n = normalizarUrl(url);
  if (tipo === "imagem_src") {
    if (!n) a.push("src vazio");
    else if (n.startsWith("http://")) a.push("imagem servida em http://");
    return a;
  }
  if (!n && tipo === "link_imagem") a.push("imagem sem link de clique");
  else if (!n || n === "#") a.push("link vazio ou #");
  else if (n.startsWith("http://")) a.push("link em http:// (sem https)");
  if (/[?&]utm_campaign=(?=&|#|$)/i.test(n)) a.push("utm_campaign vazio");
  if (n.includes(" ") && !temHubl(n)) a.push("URL com espaço");
  return a;
}

const textoPlano = (html) =>
  (html || "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);

// Localiza atributos dentro de uma tag: retorna { nome: {inicio, fim, valor} } com posições absolutas
function atributosDaTag(html, tagInicio, tagFim) {
  const tag = html.slice(tagInicio, tagFim);
  const re = /\s([a-zA-Z-]+)\s*=\s*("([^"]*)"|'([^']*)')/g;
  const attrs = {};
  let m;
  while ((m = re.exec(tag))) {
    const nome = m[1].toLowerCase();
    const aspas = m[2][0];
    const valor = m[3] !== undefined ? m[3] : m[4];
    const inicioValor = tagInicio + m.index + m[0].indexOf(aspas) + 1;
    if (!attrs[nome]) attrs[nome] = { inicio: inicioValor, fim: inicioValor + valor.length, valor, aspas };
  }
  return attrs;
}

// Extrai <a href> e <img src> de uma string HTML
function extrairDoHtml(html, widgetKey, caminhoHtml) {
  const itens = [];
  const ancoras = [];
  const reA = /<a\b[^>]*>/gi;
  let m;
  while ((m = reA.exec(html))) {
    const tagFim = m.index + m[0].length;
    const fecha = html.toLowerCase().indexOf("</a>", tagFim);
    const interno = fecha >= 0 ? html.slice(tagFim, fecha) : "";
    const attrs = atributosDaTag(html, m.index, tagFim);
    if (!attrs.href) continue;
    const estilo = (attrs.style?.valor || "").toLowerCase();
    const temImg = /<img\b/i.test(interno);
    const pareceBotao = /background(-color)?\s*:/.test(estilo) || /display\s*:\s*inline-block/.test(estilo);
    const tipo = temImg ? "link_imagem" : (pareceBotao || /^cta/i.test(widgetKey)) ? "cta" : "link_texto";
    const item = {
      tipo,
      origem: "html",
      caminho: caminhoHtml,
      faixa: { inicio: attrs.href.inicio, fim: attrs.href.fim },
      bruto: attrs.href.valor,
      url: normalizarUrl(attrs.href.valor),
      texto: temImg ? `[imagem] ${(interno.match(/alt\s*=\s*["']([^"']*)/i) || [])[1] || ""}`.trim() : textoPlano(interno),
      _intervalo: [m.index, fecha >= 0 ? fecha : tagFim],
    };
    ancoras.push(item);
    itens.push(item);
  }
  const reImg = /<img\b[^>]*>/gi;
  while ((m = reImg.exec(html))) {
    const attrs = atributosDaTag(html, m.index, m.index + m[0].length);
    if (!attrs.src) continue;
    const pai = ancoras.find((a) => m.index > a._intervalo[0] && m.index < a._intervalo[1]);
    itens.push({
      tipo: "imagem_src",
      origem: "html",
      caminho: caminhoHtml,
      faixa: { inicio: attrs.src.inicio, fim: attrs.src.fim },
      faixaAlt: attrs.alt ? { inicio: attrs.alt.inicio, fim: attrs.alt.fim } : null,
      posInserirAlt: m.index + 4, // logo após "<img"
      bruto: attrs.src.valor,
      url: normalizarUrl(attrs.src.valor),
      texto: attrs.alt?.valor || "",
      _pai: pai || null,
    });
  }
  // ordena pela posição no HTML para ids previsíveis
  itens.sort((a, b) => a.faixa.inicio - b.faixa.inicio);
  return itens;
}

// Percorre o body de um widget e coleta links/imagens (campos estruturados + HTML)
function extrairDoWidget(widgetKey, widget) {
  const itens = [];
  const modulo = widget?.body?.path || null;
  const visitar = (obj, caminho) => {
    if (!obj || typeof obj !== "object") return;
    for (const [k, v] of Object.entries(obj)) {
      if (CHAVES_IGNORADAS.has(k)) continue;
      const p = [...caminho, k];
      if (typeof v === "string") {
        if (k === "html") {
          itens.push(...extrairDoHtml(v, widgetKey, p));
        } else if (CHAVES_LINK.has(k)) {
          const ehBotao = k === "destination" || /button/i.test(modulo || "");
          const ehImagem = k === "link" && obj.img && typeof obj.img === "object";
          const ehSocial = caminho.includes("social");
          const item = {
            tipo: ehBotao ? "cta" : ehImagem ? "link_imagem" : ehSocial ? "link_social" : "link_texto",
            origem: "campo",
            caminho: p,
            bruto: v,
            url: normalizarUrl(v),
            texto: ehBotao ? (obj.text || "") : ehImagem ? `[imagem] ${obj.img.alt || ""}`.trim() : ehSocial ? (obj.network_image?.alt || obj.network || "") : "",
          };
          itens.push(item);
        } else if (k === "src") {
          itens.push({
            tipo: "imagem_src",
            origem: "campo",
            caminho: p,
            bruto: v,
            url: normalizarUrl(v),
            texto: obj.alt || "",
            caminhoAlt: [...caminho, "alt"],
            caminhoLargura: typeof obj.width === "number" ? [...caminho, "width"] : null,
            caminhoAltura: typeof obj.height === "number" ? [...caminho, "height"] : null,
            largura: obj.width,
          });
        }
      } else if (typeof v === "object") {
        visitar(v, p);
      }
    }
  };
  visitar(widget?.body || {}, ["body"]);

  // liga cada imagem de módulo ao link de clique do mesmo módulo (image_email)
  for (const it of itens) {
    if (it.tipo === "imagem_src" && it.origem === "campo") {
      const base = it.caminho.slice(0, -2).join(".");
      const link = itens.find((l) => l.tipo === "link_imagem" && l.origem === "campo" && l.caminho.slice(0, -1).join(".") === base);
      if (link) it._pai = link;
    }
  }
  // ids atribuídos no próprio objeto (não copiar: _pai aponta para estes objetos)
  itens.forEach((it, i) => Object.assign(it, { widget: widgetKey, modulo, id: `${widgetKey}#${i + 1}` }));
  return itens;
}

// Ordem dos widgets em uso, pela estrutura de seções (flexAreas)
export function widgetsEmUso(content) {
  const ordem = [];
  for (const area of Object.values(content?.flexAreas || {})) {
    for (const sec of area?.sections || []) {
      for (const col of sec.columns || []) {
        for (const w of col.widgets || []) if (!ordem.includes(w)) ordem.push(w);
      }
    }
  }
  return ordem;
}

// Lista todos os links/imagens do e-mail
export function extrairLinks(content, { incluirNaoUsados = false } = {}) {
  const widgets = content?.widgets || {};
  const emUso = widgetsEmUso(content);
  const semEstrutura = emUso.length === 0;
  const chaves = semEstrutura ? Object.keys(widgets) : [...emUso, ...Object.keys(widgets).filter((k) => !emUso.includes(k))];
  const resultado = [];
  for (const key of chaves) {
    if (!widgets[key]) continue;
    const usado = semEstrutura || emUso.includes(key);
    if (!usado && !incluirNaoUsados) continue;
    for (const it of extrairDoWidget(key, widgets[key])) {
      it.em_uso = usado;
      it.protegido = it.tipo !== "imagem_src" && ehHublPuro(it.bruto);
      it.tem_personalizacao = temHubl(it.bruto);
      it.utms = it.tipo === "imagem_src" ? null : extrairUtms(it.bruto);
      it.alertas = it.protegido ? [] : alertasDe(it.bruto, it.tipo);
      resultado.push(it);
    }
  }
  return resultado;
}

// Versão enxuta para retornar ao Claude
export function resumoItem(it) {
  return {
    link_id: it.id,
    widget: it.widget,
    tipo: it.tipo,
    texto: it.texto || undefined,
    url: it.url,
    utms: it.utms || undefined,
    link_da_imagem: it._pai ? it._pai.id : undefined,
    protegido: it.protegido || undefined,
    personalizado: it.tem_personalizacao || undefined,
    em_uso: it.em_uso ? undefined : false,
    alertas: it.alertas?.length ? it.alertas : undefined,
  };
}

export function urlValida(u) {
  const n = (u || "").trim();
  return /^https?:\/\/[^\s]+$/i.test(n) || /^(mailto|tel):/i.test(n) || (temHubl(n) && !/\s{2,}/.test(n));
}

// Codifica o valor para o contexto onde ele será gravado
function codificar(valor, item, bruto) {
  if (item.origem !== "html") return valor;
  let v = valor;
  if (bruto.includes("&amp;")) v = v.replace(/&(?!amp;|#\d+;|#x[0-9a-f]+;|[a-z]+;)/gi, "&amp;");
  return v.replace(/"/g, "%22");
}

const obterNoCaminho = (obj, caminho) => caminho.reduce((o, k) => (o == null ? o : o[k]), obj);
function definirNoCaminho(obj, caminho, valor) {
  let o = obj;
  for (const k of caminho.slice(0, -1)) o = o[k];
  o[caminho[caminho.length - 1]] = valor;
}

// Aplica operações sobre uma cópia dos widgets.
// operacoes: [{ item, campo: "url"|"alt"|"altura", valor }]
export function aplicarOperacoes(widgets, operacoes) {
  const novos = structuredClone(widgets);
  const porHtml = new Map(); // "widget|caminho" -> [{inicio, fim, texto}]
  for (const { item, campo, valor } of operacoes) {
    if (item.origem === "campo") {
      const caminho = campo === "url" ? item.caminho : campo === "alt" ? item.caminhoAlt : item.caminhoAltura;
      if (!caminho) continue;
      definirNoCaminho(novos[item.widget], caminho, valor);
    } else {
      const chave = `${item.widget}|${item.caminho.join(".")}`;
      if (!porHtml.has(chave)) porHtml.set(chave, { item, edicoes: [] });
      const lista = porHtml.get(chave).edicoes;
      if (campo === "url") {
        lista.push({ inicio: item.faixa.inicio, fim: item.faixa.fim, texto: codificar(valor, item, item.bruto) });
      } else if (campo === "alt") {
        const txt = String(valor).replace(/"/g, "&quot;");
        if (item.faixaAlt) lista.push({ inicio: item.faixaAlt.inicio, fim: item.faixaAlt.fim, texto: txt });
        else lista.push({ inicio: item.posInserirAlt, fim: item.posInserirAlt, texto: ` alt="${txt}"` });
      }
    }
  }
  for (const { item, edicoes } of porHtml.values()) {
    let html = obterNoCaminho(novos[item.widget], item.caminho);
    // de trás para frente, para as posições continuarem válidas
    edicoes.sort((a, b) => b.inicio - a.inicio);
    const vistos = new Set();
    for (const e of edicoes) {
      const k = `${e.inicio}-${e.fim}`;
      if (vistos.has(k)) continue;
      vistos.add(k);
      html = html.slice(0, e.inicio) + e.texto + html.slice(e.fim);
    }
    definirNoCaminho(novos[item.widget], item.caminho, html);
  }
  return novos;
}

// Resolve pedidos de alteração (link_id ou url_atual) em itens concretos
export function resolverAlvos(itens, { link_id, url_atual, widget_key }, { somenteImagens = false } = {}) {
  let alvos;
  if (link_id) {
    const it = itens.find((i) => i.id === link_id);
    if (!it) return { erro: `link_id ${link_id} não encontrado. Rode inspecionar_links de novo: o e-mail pode ter mudado.` };
    if (url_atual && normalizarUrl(url_atual) !== it.url)
      return { erro: `link_id ${link_id} hoje aponta para ${it.url}, não para ${url_atual}. Nada foi alterado.` };
    alvos = [it];
  } else if (url_atual) {
    const n = normalizarUrl(url_atual);
    alvos = itens.filter((i) => i.url === n && (!widget_key || i.widget === widget_key));
    if (!alvos.length) return { erro: `URL não encontrada${widget_key ? ` no widget ${widget_key}` : ""}: ${url_atual}` };
  } else {
    return { erro: "Informe link_id ou url_atual." };
  }
  if (somenteImagens) {
    const naoImg = alvos.filter((a) => a.tipo !== "imagem_src");
    if (naoImg.length) return { erro: `${naoImg.map((a) => a.id).join(", ")} não é imagem (tipo ${naoImg[0].tipo}). Use atualizar_links para links.` };
  }
  const protegidos = alvos.filter((a) => a.protegido);
  if (protegidos.length) return { erro: `${protegidos.map((a) => a.id).join(", ")} é um link de sistema do HubSpot (HubL) e não pode ser alterado.` };
  return { alvos };
}

export function avisosDaUrlNova(url) {
  const a = [];
  if (/[?&]utm_campaign=(?=&|#|$)/i.test(url)) a.push(`utm_campaign vazio em ${url}`);
  if (/^http:\/\//i.test(url)) a.push(`${url} usa http:// (sem https)`);
  return a;
}
