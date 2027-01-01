/**
 * Guards the pre-rendered output against silent regressions.
 *
 * The build manipulates HTML through regular expressions and string templates,
 * so a broken injection can ship quietly (a stray backreference once duplicated
 * "<app-root>" inside the English FAQ copy). These assertions fail the build
 * instead of the search index.
 */
import fs from 'node:fs';
import path from 'node:path';
import { readWebpDimensions } from './lib/testimonials-page.js';

const distDir = path.resolve('dist');
const articles = await Bun.file(path.resolve('src/assets/content/articles.json')).json();
const i18nBr = await Bun.file(path.resolve('src/assets/i18n/br.json')).json();
const i18nEn = await Bun.file(path.resolve('src/assets/i18n/en.json')).json();

const PERSON_ID = 'https://eu.robsoncassiano.software/#person';
const ORGANIZATION_ID = 'https://eu.robsoncassiano.software/#organization';
const PROFILE_PAGE_ID = 'https://eu.robsoncassiano.software/#profilepage';
const EN_PROFILE_PAGE_ID = 'https://eu.robsoncassiano.software/en/#profilepage';
const ARCHIVE_URL = 'https://www.youtube.com/playlist?list=PLuL_sXVvkAaLvbKq4oSmzbgrn1iB3zwS-';
const LOGO_URL = 'https://eu.robsoncassiano.software/assets/icons/logo-header.webp';
const PHOTO_URL = 'https://storage.robsoncassiano.software/Robson-Cassiano.webp';

const stripMarkup = (value) => String(value ?? '').replace(/<[^>]*>/g, '').trim();

function firstJsonLd(html) {
  const match = html.match(/<script type="application\/ld\+json">\s*([\s\S]*?)\s*<\/script>/);
  if (!match) return null;
  try {
    return JSON.parse(match[1]);
  } catch {
    return null;
  }
}

const problems = [];
const checks = { total: 0 };

function check(label, condition, detail = '') {
  checks.total += 1;
  if (!condition) problems.push(`${label}${detail ? ` → ${detail}` : ''}`);
}

function read(file) {
  check(`arquivo existe: ${file}`, fs.existsSync(file));
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
}

function count(html, pattern) {
  return (html.match(pattern) || []).length;
}

// ---------------------------------------------------------------------------
// 0. Drift entre o build local e o build do CI.
//
// O deploy roda na integração Git do Cloudflare Pages, cujo install NÃO usa o
// bun.lock: ele resolve os ranges do package.json. Evidência: a produção servia
// Angular 21.2.23 enquanto o bun.lock fixava 21.0.6. Consequência: o bundle que
// o CI publica sai de um toolchain diferente do que foi validado aqui, e isso
// não aparece em lugar nenhum.
//
// Por isso o aviso, não a falha: se isto falhasse, o build do CI reprovaria
// sozinho assim que o Angular publicasse uma versão nova. A correção de verdade
// é o comando de build do Pages passar a respeitar o lock
// (`bun install --frozen-lockfile && bun run build`), que é configuração de
// painel e não deste repositório.
//
// Node diferente do .node-version segue o mesmo raciocínio.
// ---------------------------------------------------------------------------
const angularCore = JSON.parse(fs.readFileSync(path.resolve('node_modules/@angular/core/package.json'), 'utf8')).version;
const lockedAngular = (fs.readFileSync(path.resolve('bun.lock'), 'utf8').match(/angular\/core@(\d+\.\d+\.\d+)/) || [])[1];

if (lockedAngular && angularCore !== lockedAngular) {
  console.warn(
    `⚠ Dependência em drift: @angular/core instalado é ${angularCore}, o bun.lock fixa ${lockedAngular}. ` +
      'O CI ignora o lock e resolve pelo package.json, então o bundle publicado pode não ser o que este build validou.'
  );
}

const expectedRuntime = fs.existsSync(path.resolve('.node-version'))
  ? fs.readFileSync(path.resolve('.node-version'), 'utf8').trim()
  : null;
// Sob Bun, process.versions.node espelha a versão de compatibilidade do Bun
// (mais nova que o Node real), então .node-version só faz sentido quando o
// build roda sob Node de verdade. O requisito de runtime do projeto passa a
// ser declarado em package.json (engines.bun).
if (!process.isBun && expectedRuntime && process.versions.node !== expectedRuntime) {
  console.warn(
    `⚠ Build rodando em Node ${process.versions.node}, mas .node-version pede ${expectedRuntime}.`
  );
}

// ---------------------------------------------------------------------------
// 1. Host documents must carry exactly one intact <app-root> with a rich shell.
// ---------------------------------------------------------------------------
for (const [file, lang, minText] of [
  ['index.html', 'pt-BR', 4000],
  [path.join('en', 'index.html'), 'en', 4000],
]) {
  const full = path.join(distDir, file);
  const html = read(full);
  if (!html) continue;

  check(`${file}: um único <app-root>`, count(html, /<app-root[^>]*>/g) === 1, `encontrados ${count(html, /<app-root[^>]*>/g)}`);
  check(`${file}: </app-root> presente`, count(html, /<\/app-root>/g) === 1);
  check(
    `${file}: nenhum <app-root> dentro do shell (backreference vazado)`,
    !/<div id="static-shell"[\s\S]*?<app-root/i.test(html)
  );

  const shellMatch = html.match(/<div id="static-shell"[\s\S]*?<\/footer>\s*<\/div>/);
  check(`${file}: shell estático presente`, Boolean(shellMatch));
  if (shellMatch) {
    const visible = shellMatch[0]
      .replace(/<style[\s\S]*?<\/style>/g, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    check(`${file}: texto visível ≥ ${minText} chars`, visible.length >= minText, `${visible.length} chars`);
    check(
      `${file}: cataloga os ${articles.length} artigos`,
      count(shellMatch[0], /class="ss-meta"/g) === articles.length,
      `${count(shellMatch[0], /class="ss-meta"/g)} cards`
    );
    check(
      `${file}: links internos para os artigos`,
      count(shellMatch[0], /href="\/artigos\/[^"]+\/"/g) >= articles.length,
      `${count(shellMatch[0], /href="\/artigos\/[^"]+\/"/g)} links`
    );
  }

  check(`${file}: <html lang="${lang}">`, new RegExp(`<html[^>]*lang="${lang}"`).test(html));
  check(`${file}: um único <h1>`, count(html, /<h1[\s>]/g) === 1, `${count(html, /<h1[\s>]/g)}`);

  // O cabeçalho pré-renderizado é o que o visitante e o crawler veem antes do
  // Angular assumir. Se o item de depoimentos sumir dele, a página fica sem
  // caminho de entrada a partir da home para quem não executa JavaScript.
  const shellNav = html.match(/<nav class="ss-nav"[\s\S]*?<\/nav>/);
  check(`${file}: shell tem a nav do cabeçalho`, Boolean(shellNav));
  if (shellNav) {
    const isEnShell = lang === 'en';
    const expectedDepHref = isEnShell ? '/en/testimonials/' : '/depoimentos/';
    const expectedHreflang = isEnShell ? 'en' : 'pt-BR';
    check(
      `${file}: nav do cabeçalho aponta para ${expectedDepHref}`,
      shellNav[0].includes(`href="${expectedDepHref}"`) && shellNav[0].includes(`hreflang="${expectedHreflang}"`),
      shellNav[0].replace(/\s+/g, ' ').slice(0, 200)
    );
    const expectedArticlesHref = isEnShell ? '/en/#artigos' : '#artigos';
    check(
      `${file}: depoimentos vem logo depois dos artigos na nav`,
      new RegExp(`href="${expectedArticlesHref.replace(/\//g, '\\/')}"[^>]*>[\\s\\S]*?<a href="${expectedDepHref.replace(/\//g, '\\/')}"`).test(shellNav[0])
    );
  }

  // The bundle is the last node of the document; without a head-level hint the
  // download only starts after the inlined critical CSS is parsed.
  const entry = html.match(/<script[^>]+src="(main-[^"]*\.js)"/i);
  check(`${file}: bundle main-*.js presente`, Boolean(entry));
  if (entry) {
    check(
      `${file}: modulepreload do bundle no head`,
      count(html, /rel="modulepreload"[^>]*href="main-[^"]*\.js"/g) === 1,
      `${count(html, /rel="modulepreload"/g)} modulepreload`
    );
    check(
      `${file}: modulepreload usa o mesmo href do bundle`,
      html.includes(`<link rel="modulepreload" crossorigin href="${entry[1]}">`),
      `esperado href="${entry[1]}"`
    );
    const headEnd = html.indexOf('</head>');
    check(`${file}: modulepreload antes de </head>`, html.indexOf('rel="modulepreload"') < headEnd);
  }

  const schema = html.match(/<script id="structured-data" type="application\/ld\+json">([\s\S]*?)<\/script>/);
  check(`${file}: structured-data presente`, Boolean(schema));
  if (schema) {
    let jsonLd = null;
    try {
      jsonLd = JSON.parse(schema[1]);
      check(`${file}: structured-data é JSON válido`, true);
    } catch (error) {
      check(`${file}: structured-data é JSON válido`, false, error.message);
    }

    const graph = Array.isArray(jsonLd?.['@graph']) ? jsonLd['@graph'] : [];
    if (graph.length) {
      const dict = lang === 'en' ? i18nEn : i18nBr;
      const expectedProfileId = lang === 'en' ? EN_PROFILE_PAGE_ID : PROFILE_PAGE_ID;

      const profile = graph.find((node) => node['@type'] === 'ProfilePage');
      check(`${file}: ProfilePage com @id do documento`, profile?.['@id'] === expectedProfileId, profile?.['@id']);
      check(
        `${file}: ProfilePage aponta para url coerente`,
        profile?.url === (lang === 'en' ? 'https://eu.robsoncassiano.software/en/' : 'https://eu.robsoncassiano.software/'),
        profile?.url
      );

      const person = graph.find((node) => node['@type'] === 'Person' && node['@id'] === PERSON_ID);
      check(`${file}: Person #person definido`, Boolean(person));
      if (person) {
        check(`${file}: Person worksFor Epic Games`, person.worksFor?.name === 'Epic Games', person.worksFor?.name);
        check(`${file}: Person url canônico`, person.url === 'https://eu.robsoncassiano.software/', person.url);
        check(
          `${file}: Person usa hasCredential para CELTA`,
          Boolean(person.hasCredential) && !('alumniOf' in person),
          JSON.stringify(person.hasCredential || person.alumniOf)
        );
        check(
          `${file}: Person image uses the primary storage URL`,
          person.image?.url === PHOTO_URL,
          JSON.stringify(person.image)
        );
      }

      const organization = graph.find((node) => node['@type'] === 'Organization' && node['@id'] === ORGANIZATION_ID);
      check(`${file}: Organization #organization definido`, Boolean(organization));
      if (organization) {
        check(
          `${file}: Organization logo institucional 72x72`,
          organization.logo?.url === LOGO_URL &&
            organization.logo?.width === 72 &&
            organization.logo?.height === 72,
          JSON.stringify(organization.logo)
        );
      }

      const course = graph.find((node) => node['@type'] === 'Course');
      check(`${file}: Course presente`, Boolean(course));
      if (course) {
        check(`${file}: Course sem offers não verificado`, !('offers' in course));
        check(
          `${file}: Course hasPart alinhado`,
          course.hasPart?.['@type'] === 'ItemList' && course.hasPart?.url === ARCHIVE_URL,
          JSON.stringify(course.hasPart)
        );
      }

      const faqNode = graph.find((node) => node['@type'] === 'FAQPage');
      check(`${file}: FAQPage presente`, Boolean(faqNode));
      if (faqNode) {
        const keys = Object.keys(dict)
          .filter((key) => /^FAQ_Q\d+$/.test(key))
          .sort((a, b) => Number(a.slice(5)) - Number(b.slice(5)));
        const actualQuestions = (faqNode.mainEntity || []).map((item) => item.name);
        const actualAnswers = (faqNode.mainEntity || []).map((item) => item.acceptedAnswer?.text);
        const expectedQuestions = keys.map((key) => stripMarkup(dict[key]));
        const expectedAnswers = keys.map((key) => stripMarkup(dict[key.replace('_Q', '_A')]));
        check(
          `${file}: FAQPage espelha as perguntas visíveis`,
          JSON.stringify(actualQuestions) === JSON.stringify(expectedQuestions),
          `${actualQuestions.length} perguntas`
        );
        check(
          `${file}: FAQPage espelha as respostas visíveis`,
          JSON.stringify(actualAnswers) === JSON.stringify(expectedAnswers),
          `${actualAnswers.length} respostas`
        );
      }

      const breadcrumbs = graph.filter((node) => node['@type'] === 'BreadcrumbList');
      check(
        `${file}: sem BreadcrumbList de item único`,
        breadcrumbs.every((list) => (list.itemListElement || []).length > 1),
        breadcrumbs.map((list) => (list.itemListElement || []).length).join(',')
      );
    }
  }
}

// ---------------------------------------------------------------------------
// 1a. The un-built index.html host must already carry the same PT structured
// data the generator injects, so the source and the pre-rendered output cannot
// drift (e.g. an FAQ question that is no longer visible on the page).
// ---------------------------------------------------------------------------
{
  const sourceHtml = fs.readFileSync(path.resolve('index.html'), 'utf8');
  const sourceSchema = sourceHtml.match(/<script id="structured-data" type="application\/ld\+json">([\s\S]*?)<\/script>/);
  check('index.html fonte: structured-data presente', Boolean(sourceSchema));
  if (sourceSchema) {
    let sourceLd = null;
    try {
      sourceLd = JSON.parse(sourceSchema[1]);
      check('index.html fonte: structured-data é JSON válido', true);
    } catch (error) {
      check('index.html fonte: structured-data é JSON válido', false, error.message);
    }
    const graph = Array.isArray(sourceLd?.['@graph']) ? sourceLd['@graph'] : [];
    if (graph.length) {
      const faqNode = graph.find((node) => node['@type'] === 'FAQPage');
      const keys = Object.keys(i18nBr)
        .filter((key) => /^FAQ_Q\d+$/.test(key))
        .sort((a, b) => Number(a.slice(5)) - Number(b.slice(5)));
      const actualQuestions = (faqNode?.mainEntity || []).map((item) => item.name);
      const expectedQuestions = keys.map((key) => stripMarkup(i18nBr[key]));
      check(
        'index.html fonte: FAQPage espelha o FAQ visível em br.json',
        JSON.stringify(actualQuestions) === JSON.stringify(expectedQuestions),
        `${actualQuestions.length} perguntas`
      );
      check(
        'index.html fonte: sem BreadcrumbList de item único',
        graph.filter((node) => node['@type'] === 'BreadcrumbList').every((list) => (list.itemListElement || []).length > 1)
      );
      check(
        'index.html fonte: Person/Organization/ProfilePage definidos',
        graph.some((node) => node['@type'] === 'Person' && node['@id'] === PERSON_ID) &&
          graph.some((node) => node['@type'] === 'Organization' && node['@id'] === ORGANIZATION_ID) &&
          graph.some((node) => node['@type'] === 'ProfilePage' && node['@id'] === PROFILE_PAGE_ID)
      );
      check(
        'index.html fonte: Course sem offers e hasPart alinhado',
        graph.some((node) => node['@type'] === 'Course' && !('offers' in node) && node.hasPart?.url === ARCHIVE_URL)
      );
      check(
        'index.html fonte: Person usa hasCredential (sem alumniOf)',
        graph.some((node) => node['@id'] === PERSON_ID && node.hasCredential && !('alumniOf' in node))
      );
    }
  }
}

// ---------------------------------------------------------------------------
// 1b. Runtime asset boundary.
//
// articles.json carrega os corpos markdown completos e existe apenas como insumo
// de build. Se ele voltar a ser publicado, o app pode voltar a buscá-lo e a home
// volta a pagar 40 KB por visita, e se articles-index.json sumir os cards ficam
// vazios. As duas coisas falham aqui em vez de em produção.
// ---------------------------------------------------------------------------
const publishedCatalog = path.join(distDir, 'assets', 'content', 'articles.json');
check('articles.json (insumo de build) não é publicado', !fs.existsSync(publishedCatalog));

const runtimeCatalog = path.join(distDir, 'assets', 'content', 'articles-index.json');
check('catálogo de runtime articles-index.json existe', fs.existsSync(runtimeCatalog));
if (fs.existsSync(runtimeCatalog)) {
  const catalog = JSON.parse(fs.readFileSync(runtimeCatalog, 'utf8'));
  check(
    `catálogo de runtime com os ${articles.length} artigos`,
    catalog.length === articles.length,
    `${catalog.length}`
  );
  check(
    'catálogo de runtime não carrega os corpos markdown',
    catalog.every((entry) => !('content' in entry))
  );
  check(
    'catálogo de runtime mantém os campos usados pelos cards',
    catalog.every((entry) =>
      ['slug', 'title', 'date', 'category', 'readTime', 'tags', 'summary'].every((field) => field in entry)
    )
  );
}

// ---------------------------------------------------------------------------
// 2. Every article: page, markdown twin, canonical, hreflang and stylesheet.
// ---------------------------------------------------------------------------
let stylesHref = null;

for (const article of articles) {
  const page = path.join(distDir, 'artigos', article.slug, 'index.html');
  const html = read(page);
  if (!html) continue;

  const canonical = `https://eu.robsoncassiano.software/artigos/${article.slug}/`;
  const articleLang = article.lang === 'en' ? 'en' : 'pt-BR';
  check(`${article.slug}: canonical`, html.includes(`rel="canonical" href="${canonical}"`));
  check(`${article.slug}: html lang ${articleLang}`, new RegExp(`<html[^>]*lang="${articleLang}"`).test(html));
  check(`${article.slug}: hreflang ${articleLang}`, html.includes(`hreflang="${articleLang}" href="${canonical}"`));
  check(`${article.slug}: robots index`, /name="robots" content="index, follow/.test(html));
  check(`${article.slug}: alternates de markdown/llms`, html.includes(`${article.slug}.md`) && html.includes('llms.txt'));
  check(`${article.slug}: um único <h1>`, count(html, /<h1[\s>]/g) === 1);
  check(`${article.slug}: imagens com alt`, count(html, /<img(?![^>]*\balt=)[^>]*>/g) === 0);
  check(
    `${article.slug}: idioma e URL do SDK de captura`,
    html.includes(`"lang":"${articleLang}"`) && html.includes('capture.robsoncassiano.software/embed.js?v=3')
  );
  check(`${article.slug}: summary preenchido`, Boolean(article.summary && article.summary.trim()));
  check(`${article.slug}: description 140-160`, article.summary.length >= 140 && article.summary.length <= 160, `${article.summary.length}`);
  const titleMatch = html.match(/<title[^>]*>([^<]*)<\/title>/i);
  const titleLength = titleMatch ? titleMatch[1].length : 0;
  check(`${article.slug}: title 50-60`, titleLength >= 50 && titleLength <= 60, `${titleLength}`);
  check(
    `${article.slug}: FAQ schema preservado`,
    html.includes('"@type": "BlogPosting"') && html.includes('"@type": "BreadcrumbList"')
  );
  check(
    `${article.slug}: Person e Organization definidos e referenciados`,
    html.includes(`"@id": "${PERSON_ID}"`) &&
      html.includes(`"@id": "${ORGANIZATION_ID}"`) &&
      html.includes('"hasCredential"') &&
      !html.includes('"alumniOf"')
  );
  const articleSchemaMatch = html.match(/<script type="application\/ld\+json">\s*([\s\S]*?)\s*<\/script>/);
  if (articleSchemaMatch) {
    try {
      const articleLd = JSON.parse(articleSchemaMatch[1]);
      const graph = articleLd['@graph'] || [];
      const defined = new Set(graph.filter((node) => node['@id']).map((node) => node['@id']));
      const breadcrumbNode = graph.find((node) => node['@type'] === 'BreadcrumbList');
      check(
        `${article.slug}: author/publisher resolvem no grafo`,
        graph.some((node) => node['@type'] === 'BlogPosting' && node.author?.['@id'] === PERSON_ID && node.publisher?.['@id'] === ORGANIZATION_ID) &&
          defined.has(PERSON_ID) &&
          defined.has(ORGANIZATION_ID)
      );
      const expectedHome = article.lang === 'en' ? 'Home' : 'Início';
      check(
        `${article.slug}: breadcrumb no idioma do artigo`,
        breadcrumbNode?.itemListElement?.[0]?.name === expectedHome,
        breadcrumbNode?.itemListElement?.[0]?.name
      );
    } catch (error) {
      check(`${article.slug}: structured-data é JSON válido`, false, error.message);
    }
  }

  const md = path.join(distDir, 'artigos', `${article.slug}.md`);
  const markdown = read(md);
  if (markdown) {
    check(`${article.slug}.md: canonical declarada`, markdown.includes(`Canonical URL: ${canonical}`));
    check(`${article.slug}.md: corpo não vazio`, markdown.split('\n').length > 20);
    const expectedSourcesHeading = article.lang === 'en' ? /## Sources and references/ : /## Fontes e referências/;
    check(`${article.slug}.md: fontes externas`, expectedSourcesHeading.test(markdown) && /https:\/\//.test(markdown));
  }
  const sourcesSection = (html.match(/<section class="article-sources"[\s\S]*?<\/section>/) || [''])[0];
  check(`${article.slug}: fontes externas no HTML`, /href="https:\/\//.test(sourcesSection));

  const match = html.match(/<link rel="stylesheet" href="(\/styles-artigos\.[a-f0-9]+\.css)">/);
  if (match) stylesHref = match[1];
  else problems.push(`${article.slug}: stylesheet hasheado ausente`);

  const ogMatch = html.match(/<meta property="og:image" content="([^"]+)">/);
  check(`${article.slug}: og:image presente`, Boolean(ogMatch));
  if (ogMatch) {
    check(
      `${article.slug}: og:image é asset OG local`,
      ogMatch[1].startsWith('https://eu.robsoncassiano.software/assets/images/og/'),
      ogMatch[1]
    );
    if (ogMatch[1].startsWith('https://eu.robsoncassiano.software/')) {
      const relOgPath = ogMatch[1].slice('https://eu.robsoncassiano.software/'.length);
      check(
        `${article.slug}: arquivo og:image existe em dist (${relOgPath})`,
        fs.existsSync(path.join(distDir, relOgPath))
      );
    }
  }
  check(`${article.slug}: og:image 1200x630`, html.includes('property="og:image:width" content="1200"') && html.includes('property="og:image:height" content="630"'));
  const articleImages = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').match(/<img\b[^>]*>/g) || [];
  check(`${article.slug}: imagens do artigo com width/height`, articleImages.every((img) => /\bwidth="\d+"/.test(img) && /\bheight="\d+"/.test(img)));
}

check('CSS hasheado é referenciado de forma consistente', Boolean(stylesHref));
if (stylesHref) {
  check(`CSS hasheado existe em dist (${stylesHref})`, fs.existsSync(path.join(distDir, stylesHref)));
}

// ---------------------------------------------------------------------------
// 3. Blog hub, sitemap and agent catalogs.
// ---------------------------------------------------------------------------

const hub = read(path.join(distDir, 'artigos', 'index.html'));
check('hub: um único <h1>', count(hub, /<h1[\s>]/g) === 1);
check('hub: lista os artigos', count(hub, /class="hub-meta"/g) === articles.length, `${count(hub, /class="hub-meta"/g)}`);
check('hub: CollectionPage + ItemList', hub.includes('"@type": "CollectionPage"') && hub.includes('"@type": "ItemList"'));
check('hub: canonical com barra final', hub.includes('rel="canonical" href="https://eu.robsoncassiano.software/artigos/"'));
check('hub: markdown twin', fs.existsSync(path.join(distDir, 'artigos', 'index.md')));
{
  const hubLd = firstJsonLd(hub);
  const graph = Array.isArray(hubLd?.['@graph']) ? hubLd['@graph'] : [];
  check('hub: grafo JSON-LD válido', Boolean(hubLd) && graph.length > 0);
  check('hub: define ProfilePage referenciada', graph.some((node) => node['@type'] === 'ProfilePage' && node['@id'] === PROFILE_PAGE_ID));
  check('hub: define Person #person', graph.some((node) => node['@type'] === 'Person' && node['@id'] === PERSON_ID));
  check('hub: define Organization #organization', graph.some((node) => node['@type'] === 'Organization' && node['@id'] === ORGANIZATION_ID));
}

const sitemap = read(path.join(distDir, 'sitemap.xml'));
const locs = count(sitemap, /<loc>/g);
check(`sitemap: ${articles.length + 8} URLs`, locs === articles.length + 8, `${locs}`);
check('sitemap: hub presente', sitemap.includes('<loc>https://eu.robsoncassiano.software/artigos/</loc>'));
check('sitemap: funil /t3/ presente', sitemap.includes('<loc>https://eu.robsoncassiano.software/t3/</loc>'));
check('sitemap: privacidade presente', sitemap.includes('<loc>https://eu.robsoncassiano.software/privacidade/</loc>'));
check('sitemap: sobre presente', sitemap.includes('<loc>https://eu.robsoncassiano.software/sobre/</loc>'));
check('sitemap: depoimentos presente', sitemap.includes('<loc>https://eu.robsoncassiano.software/depoimentos/</loc>'));
check('sitemap: testimonials EN presente', sitemap.includes('<loc>https://eu.robsoncassiano.software/en/testimonials/</loc>'));
check('sitemap: /en/ com barra final', sitemap.includes('<loc>https://eu.robsoncassiano.software/en/</loc>'));
check('sitemap: nenhuma URL sem barra final além da raiz', !/<loc>https:\/\/[^<]*[a-z0-9]<\/loc>/.test(sitemap));

// ---------------------------------------------------------------------------
// 4. Privacy page: the URL is printed in every drip/broadcast email, so a missing
// or empty page would leave every outbound message with a dead compliance link.
// ---------------------------------------------------------------------------
const privacy = read(path.join(distDir, 'privacidade', 'index.html'));
check('privacidade: canonical', privacy.includes('rel="canonical" href="https://eu.robsoncassiano.software/privacidade/"'));
check('privacidade: indexável', /name="robots" content="index, follow/.test(privacy));
check('privacidade: um único <h1>', count(privacy, /<h1[\s>]/g) === 1);
for (const disclosure of ['PostHog', 'WhatsApp', 'data-consent-open', 'rc_consent', 'LGPD', 'consentimento', 'Cloudflare', 'contato@robsoncassiano.software', 'Turnstile', 'descadastr']) {
  check(`privacidade: divulga "${disclosure}"`, privacy.toLowerCase().includes(disclosure.toLowerCase()));
}
check('privacidade: sem AggregateRating/Review', !/aggregateRating|"@type":\s*"Review"/i.test(privacy));
{
  const privacyLd = firstJsonLd(privacy);
  const graph = Array.isArray(privacyLd?.['@graph']) ? privacyLd['@graph'] : [];
  check('privacidade: grafo JSON-LD válido', Boolean(privacyLd) && graph.length > 0);
  check('privacidade: define ProfilePage referenciada', graph.some((node) => node['@type'] === 'ProfilePage' && node['@id'] === PROFILE_PAGE_ID));
  check('privacidade: define Person #person', graph.some((node) => node['@type'] === 'Person' && node['@id'] === PERSON_ID));
  check('privacidade: define Organization #organization', graph.some((node) => node['@type'] === 'Organization' && node['@id'] === ORGANIZATION_ID));
}

const author = read(path.join(distDir, 'sobre', 'index.html'));
check('sobre: canonical', author.includes('rel="canonical" href="https://eu.robsoncassiano.software/sobre/"'));
check('sobre: indexável', /name="robots" content="index, follow/.test(author));
check('sobre: um único <h1>', count(author, /<h1[\s>]/g) === 1);
check('sobre: ProfilePage + Person', author.includes('"@type": "ProfilePage"') && author.includes('"@type": "Person"'));
{
  const authorLd = firstJsonLd(author);
  const graph = Array.isArray(authorLd?.['@graph']) ? authorLd['@graph'] : [];
  const types = (type) => graph.some((node) => node['@type'] === type);
  check('sobre: grafo JSON-LD válido', Boolean(authorLd) && graph.length > 0);
  check('sobre: define Organization #organization', graph.some((node) => node['@id'] === ORGANIZATION_ID));
  check('sobre: define Person #person unificado', graph.some((node) => node['@id'] === PERSON_ID && node.worksFor?.name === 'Epic Games' && node.hasCredential && !node.alumniOf));
  check('sobre: ProfilePage aponta para Person definido', graph.some((node) => node['@type'] === 'ProfilePage' && node.mainEntity?.['@id'] === PERSON_ID));
  check('sobre: sem BreadcrumbList de item único', graph.filter((node) => node['@type'] === 'BreadcrumbList').every((list) => (list.itemListElement || []).length > 1));
  check('sobre: tipos esperados', types('ProfilePage') && types('Person') && types('Organization'));
}
check('sobre: og:image local', author.includes('property="og:image" content="https://eu.robsoncassiano.software/assets/images/og/default.jpg"'));
check('sobre: link para privacidade', /href="\/privacidade\/"/.test(author));

// Links para a política precisam existir onde o visitante pode clicar.
for (const [file, html] of [
  ['index.html', read(path.join(distDir, 'index.html'))],
  [path.join('en', 'index.html'), read(path.join(distDir, 'en', 'index.html'))],
  ['artigos/index.html', hub],
  ['artigos/{slug}/index.html', read(path.join(distDir, 'artigos', articles[0].slug, 'index.html'))],
]) {
  check(`${file}: link para /privacidade/`, /href="\/privacidade\/"/.test(html));
  const isEnFile = file.startsWith('en');
  const expectedDepPattern = isEnFile ? /href="\/en\/testimonials\/"/ : /href="\/depoimentos\/"/;
  check(`${file}: link para depoimentos/testimonials`, expectedDepPattern.test(html));
}

// ---------------------------------------------------------------------------
// 4b. Testimonials pages (/depoimentos/ e /en/testimonials/) - pre-rendered.
// ---------------------------------------------------------------------------
const testimonialsFile = path.resolve('src/assets/content/testimonials.json');
const testimonials = fs.existsSync(testimonialsFile)
  ? JSON.parse(fs.readFileSync(testimonialsFile, 'utf8'))
  : [];
const consenting = testimonials.filter((t) => t.consent);
const dep = read(path.join(distDir, 'depoimentos', 'index.html'));
const depEn = read(path.join(distDir, 'en', 'testimonials', 'index.html'));

if (testimonials.length) {
  check('depoimentos: canonical', dep.includes('rel="canonical" href="https://eu.robsoncassiano.software/depoimentos/"'));
  check('depoimentos: hreflang pt-BR', dep.includes('hreflang="pt-BR" href="https://eu.robsoncassiano.software/depoimentos/"'));
  check('depoimentos: hreflang en', dep.includes('hreflang="en" href="https://eu.robsoncassiano.software/en/testimonials/"'));
  check('depoimentos: indexável', /name="robots" content="index, follow/.test(dep));
  check('depoimentos: um único <h1>', count(dep, /<h1[\s>]/g) === 1);
  check('depoimentos: CollectionPage + ItemList', dep.includes('"@type": "CollectionPage"') && dep.includes('"@type": "ItemList"'));
  check('depoimentos: sem AggregateRating/Review', !/aggregateRating|"@type"\s*:\s*"Review"/i.test(dep));
  check(`depoimentos: publica os ${consenting.length} relatos consentidos`, count(dep, /class="dep-card"/g) === consenting.length, `${count(dep, /class="dep-card"/g)} cards`);
  check('depoimentos: html lang pt-BR', /<html[^>]*lang="pt-BR"/.test(dep));
  check('depoimentos: markdown twin', fs.existsSync(path.join(distDir, 'depoimentos', 'index.md')));

  // Validação da página espelho em inglês (/en/testimonials/)
  check('testimonials EN: canonical', depEn.includes('rel="canonical" href="https://eu.robsoncassiano.software/en/testimonials/"'));
  check('testimonials EN: hreflang pt-BR', depEn.includes('hreflang="pt-BR" href="https://eu.robsoncassiano.software/depoimentos/"'));
  check('testimonials EN: hreflang en', depEn.includes('hreflang="en" href="https://eu.robsoncassiano.software/en/testimonials/"'));
  check('testimonials EN: indexável', /name="robots" content="index, follow/.test(depEn));
  check('testimonials EN: um único <h1>', count(depEn, /<h1[\s>]/g) === 1);
  check('testimonials EN: CollectionPage + ItemList', depEn.includes('"@type": "CollectionPage"') && depEn.includes('"@type": "ItemList"'));
  check('testimonials EN: sem AggregateRating/Review', !/aggregateRating|"@type"\s*:\s*"Review"/i.test(depEn));
  check(`testimonials EN: publica os ${consenting.length} relatos consentidos`, count(depEn, /class="dep-card"/g) === consenting.length, `${count(depEn, /class="dep-card"/g)} cards`);
  check('testimonials EN: html lang en', /<html[^>]*lang="en"/.test(depEn));
  check('testimonials EN: markdown twin', fs.existsSync(path.join(distDir, 'en', 'testimonials', 'index.md')));
  for (const [label, html, expectedProfileId, expectedLocale] of [
    ['depoimentos', dep, PROFILE_PAGE_ID, 'pt-BR'],
    ['testimonials EN', depEn, EN_PROFILE_PAGE_ID, 'en-US'],
  ]) {
    const ld = firstJsonLd(html);
    const graph = Array.isArray(ld?.['@graph']) ? ld['@graph'] : [];
    check(`${label}: grafo JSON-LD válido`, Boolean(ld) && graph.length > 0);
    check(
      `${label}: define ProfilePage do documento`,
      graph.some((node) => node['@type'] === 'ProfilePage' && node['@id'] === expectedProfileId)
    );
    check(
      `${label}: referência ao ProfilePage correto`,
      graph.some((node) => node['@type'] === 'CollectionPage' && node.isPartOf?.['@id'] === expectedProfileId && node.inLanguage === expectedLocale)
    );
    check(`${label}: define Person #person`, graph.some((node) => node['@type'] === 'Person' && node['@id'] === PERSON_ID));
    check(`${label}: define Organization #organization`, graph.some((node) => node['@type'] === 'Organization' && node['@id'] === ORGANIZATION_ID));
  }

  // SSG de verdade: o conteudo precisa estar no HTML inicial, sem JS.
  const depNoScripts = dep.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ');
  const depText = depNoScripts.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  for (const t of consenting) {
    check(`depoimentos: ${t.slug} presente no HTML estatico`, depText.includes(t.name), t.name);
    check(`depoimentos: ${t.slug} cita o resultado`, depText.includes(t.headline.slice(0, 30)));
    check(`depoimentos: ${t.slug} tem consentimento registrado`, t.consent === true);
    for (const image of t.images) {
      check(`depoimentos: imagem ${image} existe`, fs.existsSync(path.join(distDir, 'assets', 'images', 'depoimentos', image)));
    }
  }

  // Toda imagem publicada precisa de alt, dimensões explícitas e lazy loading (CLS/CWV).
  //
  // O atributo `width`/`height` só protege contra layout shift quando a proporção bate
  // com o arquivo: a página declarava 1200x800 fixos e o navegador reflowava ao carregar.
  // Por isso aqui a dimensão declarada é comparada com o próprio WebP, não só verificada
  // quanto à presença.
  for (const img of dep.match(/<img\b[^>]*>/g) || []) {
    check('depoimentos: img com alt', /\balt="[^"]{10,}"/.test(img));
    check('depoimentos: img com width/height', /\bwidth="\d+"/.test(img) && /\bheight="\d+"/.test(img));

    const src = (img.match(/\bsrc="([^"]+)"/) || [])[1];
    const declared = img.match(/\bwidth="(\d+)"\s+height="(\d+)"/);
    if (src && declared) {
      const file = path.join(distDir, src.replace(/^\//, ''));
      const real = fs.existsSync(file) ? readWebpDimensions(file) : null;
      if (real) {
        const declaredRatio = Number(declared[1]) / Number(declared[2]);
        const realRatio = real.width / real.height;
        check(
          `depoimentos: dimensões declaradas batem com ${path.basename(src)}`,
          Math.abs(declaredRatio - realRatio) <= 0.02,
          `declarado ${declared[1]}x${declared[2]} (${declaredRatio.toFixed(3)}), arquivo ${real.width}x${real.height} (${realRatio.toFixed(3)})`
        );
      } else {
        check(`depoimentos: ${path.basename(src)} é um WebP legível`, false, src);
      }
    }
    check('depoimentos: img com loading=lazy', /loading="lazy"/.test(img));
  }

  // O validador tambem exige que TODO depoimento publicado tenha passado pelo
  // processo de redacao/corte (as imagens vivem so em assets/images/depoimentos).
  check(
    'depoimentos: nenhuma imagem fora de /assets/images/depoimentos',
    !/<img\b[^>]*src="\/assets\/images\/(?!depoimentos\/)/.test(dep)
  );
}

// ---------------------------------------------------------------------------
// 5. Structured-data policy: reviews about ourselves are forbidden.
//
// Google treats reviews published on the same site as the entity they describe as
// self-serving: they are explicitly out of policy for Organization/LocalBusiness
// (and a grey area everywhere else), and marking them up anyway is handled as
// structured-data spam — which would strip the BlogPosting, FAQPage, VideoObject
// and BreadcrumbList rich results this site already earns. If a future change
// introduces rating markup, this check fails the build instead of the SERP.
// ---------------------------------------------------------------------------
const FORBIDDEN_SCHEMA = /aggregateRating|ratingValue|ratingCount|reviewCount|itemReviewed|reviewedBy|starRating|bestRating|"@type"\s*:\s*"Review"/i;

function collectHtml(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectHtml(full));
    else if (entry.name.endsWith('.html')) out.push(full);
  }
  return out;
}

const generatedHtml = collectHtml(distDir);
check('nenhum hreflang pt duplicado', !generatedHtml.some((file) => /hreflang="pt"/.test(fs.readFileSync(file, 'utf8'))));
const withoutPosthog = generatedHtml.filter((file) => count(fs.readFileSync(file, 'utf8'), /id="posthog-snippet"/g) !== 1);
check(
  'PostHog presente uma vez em cada página',
  withoutPosthog.length === 0,
  withoutPosthog.map((f) => path.relative(distDir, f)).join(', ')
);
const offenders = generatedHtml.filter((file) => FORBIDDEN_SCHEMA.test(fs.readFileSync(file, 'utf8')));
check(
  'nenhum markup de review/avaliação própria em páginas geradas',
  offenders.length === 0,
  offenders.map((f) => path.relative(distDir, f)).join(', ')
);

for (const catalog of ['llms.txt', 'llms-full.txt', 'index.md', 'index-en.md']) {
  const content = read(path.resolve(catalog));
  const listed = count(content, /eu\.robsoncassiano\.software\/artigos\/[a-z0-9-]+\//g);
  check(`${catalog}: cataloga os artigos`, listed >= articles.length, `${listed} referências`);
  check(`${catalog}: marcadores ARTICLES preservados`, content.includes('<!-- ARTICLES:START -->') && content.includes('<!-- ARTICLES:END -->'));
}

// ---------------------------------------------------------------------------
// 6. Feeds RSS 2.0 (/rss.xml), Atom 1.0 (/atom.xml), autodescoberta e headers.
// ---------------------------------------------------------------------------
const rss = read(path.join(distDir, 'rss.xml'));
if (rss) {
  check('rss.xml: cabeçalho XML UTF-8', rss.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  check('rss.xml: elemento <rss version="2.0"', rss.includes('<rss version="2.0"'));
  check(
    'rss.xml: atom:link self',
    rss.includes('<atom:link href="https://eu.robsoncassiano.software/rss.xml" rel="self"')
  );
  check(`rss.xml: ${articles.length} itens`, count(rss, /<item>/g) === articles.length, `${count(rss, /<item>/g)}`);
  check(
    `rss.xml: ${articles.length} guids permanentes`,
    count(rss, /<guid isPermaLink="true">/g) === articles.length
  );
  const pubDates = rss.match(/<pubDate>([^<]+)<\/pubDate>/g) || [];
  check(`rss.xml: ${articles.length} pubDates`, pubDates.length === articles.length, `${pubDates.length}`);
  const rfc822Re = /^<pubDate>(Sun|Mon|Tue|Wed|Thu|Fri|Sat), \d{2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4} \d{2}:\d{2}:\d{2} [+-]\d{4}<\/pubDate>$/;
  check('rss.xml: pubDates em formato RFC 822', pubDates.every((tag) => rfc822Re.test(tag)));
  check(
    `rss.xml: ${articles.length} blocos content:encoded`,
    count(rss, /<content:encoded>/g) === articles.length
  );
  check('rss.xml: sem src="/ ou href="/ relativos nos corpos', !/\b(?:src|href)=["']\//i.test(rss));
}

const atom = read(path.join(distDir, 'atom.xml'));
if (atom) {
  check('atom.xml: cabeçalho XML UTF-8', atom.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  check('atom.xml: elemento <feed xmlns="http://www.w3.org/2005/Atom"', atom.includes('<feed xmlns="http://www.w3.org/2005/Atom"'));
  check(
    'atom.xml: link self',
    atom.includes('<link href="https://eu.robsoncassiano.software/atom.xml" rel="self"')
  );
  check(`atom.xml: ${articles.length} entradas`, count(atom, /<entry>/g) === articles.length, `${count(atom, /<entry>/g)}`);
  const publishedTags = atom.match(/<published>([^<]+)<\/published>/g) || [];
  const updatedTags = atom.match(/<updated>([^<]+)<\/updated>/g) || [];
  check(`atom.xml: ${articles.length} published`, publishedTags.length === articles.length, `${publishedTags.length}`);
  check(`atom.xml: ${articles.length + 1} updated`, updatedTags.length === articles.length + 1, `${updatedTags.length}`);
  const rfc3339Re = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
  const allTimestamps = [
    ...publishedTags.map((t) => t.replace(/<\/?published>/g, '')),
    ...updatedTags.map((t) => t.replace(/<\/?updated>/g, '')),
  ];
  check('atom.xml: timestamps em formato RFC 3339', allTimestamps.every((ts) => rfc3339Re.test(ts)));
  check(
    'atom.xml: sem src=&quot;/ ou href=&quot;/ relativos nos corpos',
    !/\b(?:src|href)=(?:&quot;|&apos;)\//i.test(atom)
  );
}

for (const pageRel of [
  'index.html',
  path.join('en', 'index.html'),
  path.join('artigos', 'index.html'),
  path.join('artigos', articles[0].slug, 'index.html'),
  path.join('depoimentos', 'index.html'),
  path.join('en', 'testimonials', 'index.html'),
  path.join('privacidade', 'index.html'),
]) {
  const html = read(path.join(distDir, pageRel));
  if (!html) continue;
  check(
    `${pageRel}: autodescoberta RSS`,
    html.includes('application/rss+xml') && html.includes('https://eu.robsoncassiano.software/rss.xml')
  );
  check(
    `${pageRel}: autodescoberta Atom`,
    html.includes('application/atom+xml') && html.includes('https://eu.robsoncassiano.software/atom.xml')
  );
}

const distHeaders = read(path.join(distDir, '_headers'));
if (distHeaders) {
  check(
    '_headers: regra /rss.xml com application/rss+xml',
    /\/rss\.xml[\s\S]*?Content-Type:\s*application\/rss\+xml/i.test(distHeaders)
  );
  check(
    '_headers: regra /atom.xml com application/atom+xml',
    /\/atom\.xml[\s\S]*?Content-Type:\s*application\/atom\+xml/i.test(distHeaders)
  );
  check(
    '_headers: /rss.xml com X-Robots-Tag noindex',
    /\/rss\.xml[\s\S]*?X-Robots-Tag:\s*noindex,\s*nofollow/i.test(distHeaders)
  );
  check(
    '_headers: /atom.xml com X-Robots-Tag noindex',
    /\/atom\.xml[\s\S]*?X-Robots-Tag:\s*noindex,\s*nofollow/i.test(distHeaders)
  );
}

// ---------------------------------------------------------------------------
// 7. Faixa superior fixa (estática) do livro na Amazon em todas as páginas editoriais.
// ---------------------------------------------------------------------------
const BOOK_URL = 'https://link.amazon/B0bDaLRlW';
const bannerTargets = [
  ['index.html', 'br'],
  [path.join('en', 'index.html'), 'en'],
  [path.join('artigos', 'index.html'), 'br'],
  ...articles.map((art) => [path.join('artigos', art.slug, 'index.html'), 'br']),
  [path.join('sobre', 'index.html'), 'br'],
  [path.join('depoimentos', 'index.html'), 'br'],
  [path.join('en', 'testimonials', 'index.html'), 'en'],
];
for (const [pageRel, pageLang] of bannerTargets) {
  const html = read(path.join(distDir, pageRel));
  if (!html) continue;
  const bannerIdx = html.indexOf('<aside class="book-banner"');
  const headerIdx = html.indexOf('<header');
  check(`${pageRel}: faixa do livro presente antes do header`, bannerIdx !== -1 && (headerIdx === -1 || bannerIdx < headerIdx));
  check(
    `${pageRel}: faixa do livro aponta para ${BOOK_URL} com rel sponsored`,
    html.includes(`href="${BOOK_URL}"`) && /rel="[^"]*\bsponsored\b[^"]*"/.test(html)
  );
  if (pageLang === 'en') {
    check(`${pageRel}: faixa do livro identifica edição em português`, html.includes('Book (PT)'));
  }
}
const privacyHtml = read(path.join(distDir, 'privacidade', 'index.html'));
if (privacyHtml) {
  check('privacidade/index.html: sem faixa promocional do livro', !privacyHtml.includes('class="book-banner"'));
}

// ---------------------------------------------------------------------------
// 8. Paridade i18n, artigos em inglês e 404 bilíngue (Fase 1).
// ---------------------------------------------------------------------------
const brKeys = Object.keys(i18nBr);
const enKeys = Object.keys(i18nEn);
const onlyBr = brKeys.filter((k) => !(k in i18nEn));
const onlyEn = enKeys.filter((k) => !(k in i18nBr));
check('i18n: paridade total de chaves entre br.json e en.json', onlyBr.length === 0 && onlyEn.length === 0, `onlyBr=${onlyBr.join(',')} onlyEn=${onlyEn.join(',')}`);

for (const art of articles.filter((a) => a.lang === 'en')) {
  const rel = path.join('artigos', art.slug, 'index.html');
  const html = read(path.join(distDir, rel));
  if (!html) continue;
  check(`${rel}: artigo EN usa faixa Book (PT)`, html.includes('Book (PT)'));
  check(`${rel}: artigo EN localiza rodapé e CTA`, html.includes('All rights reserved.') && html.includes('Privacy Policy (PT)') && !html.includes('Todos os direitos reservados.'));
  check(`${rel}: artigo EN localiza fontes e referências`, !html.includes('Fontes e referências'));
  check(`${rel}: artigo EN não vaza modal de captura em PT`, !html.includes('Garantir Meu Acesso VIP'));
  check(`${rel}: artigo EN não vaza metadados de leitura/categoria em PT`, !html.includes('min de leitura') && !html.includes('Carreira &amp; Engenharia') && !html.includes('Carreira & Engenharia'));
}

const notFoundHtml = read(path.join(distDir, '404.html'));
if (notFoundHtml) {
  check('404.html: inclui bloco em inglês e link para /en/', notFoundHtml.includes('lang="en"') && notFoundHtml.includes('href="/en/"'));
}

// ---------------------------------------------------------------------------
const label = problems.length === 0 ? 'OK' : 'FALHOU';
console.log(`\n${problems.length === 0 ? '✓' : '✗'} Validação do build: ${label} (${checks.total} verificações)`);
if (problems.length) {
  for (const problem of problems) console.error(`  ✗ ${problem}`);
  process.exit(1);
}
