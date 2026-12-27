import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
/*
 * Markdown nativo do Bun (Bun.markdown.html), parser Rust com GFM.
 * API unstable: exige Bun com suporte a Bun.markdown (1.5.0+).
 * noHtmlBlocks/noHtmlSpans escapa HTML cru como texto (inclui aspas),
 * defesa em profundidade contra injeção vinda de conteúdo externo.
 */
const renderMarkdown = (source) =>
  Bun.markdown.html(source, {
    autolinks: true,
    noHtmlBlocks: true,
    noHtmlSpans: true,
  });
import {
  buildStaticShell,
  buildArticlesHub,
  buildArticlesHubMarkdown,
  injectShell,
} from './lib/static-shell.js';
 import { buildPrivacyPage } from './lib/privacy-page.js';
import { buildAuthorPage } from './lib/author-page.js';
import { buildBookBanner } from './lib/book-banner.js';
import { ARTICLE_SOURCES, renderArticleSourcesHtml, renderArticleSourcesMarkdown } from './lib/article-sources.js';
import { buildTestimonialsPage, buildTestimonialsMarkdown, readWebpDimensions } from './lib/testimonials-page.js';
import { buildRssFeed, buildAtomFeed } from './lib/feeds.js';
import {
  buildHomeStructuredData,
  buildPerson,
  buildOrganization,
  ORGANIZATION_ID,
  PERSON_ID,
} from '../src/app/structured-data.ts';

const articlesFile = path.resolve('src/assets/content/articles.json');
const articlesEnFile = path.resolve('src/assets/content/articles.en.json');
const testimonialsFile = path.resolve('src/assets/content/testimonials.json');
const distDir = path.resolve('dist');

function injectLocalImageDimensions(html) {
  return html.replace(/<img\b([^>]*)\bsrc="([^"]+)"([^>]*)>/gi, (match, before, src, after) => {
    if (/\bwidth=/.test(match) && /\bheight=/.test(match)) return match;
    if (!src.startsWith('/')) return match;

    const file = path.join(distDir, src.replace(/^\//, ''));
    if (!fs.existsSync(file)) return match;

    const dims = src.toLowerCase().endsWith('.webp') ? readWebpDimensions(file) : null;
    if (!dims) return match;

    return match.replace(/\s*\/?>$/, ` width="${dims.width}" height="${dims.height}" loading="lazy" decoding="async">`);
  });
}

if (!fs.existsSync(articlesFile)) {
  console.error('Arquivo articles.json não encontrado para pré-renderização.');
  process.exit(1);
}

if (!fs.existsSync(distDir)) {
  fs.mkdirSync(distDir, { recursive: true });
}

// The un-hashed /assets/css/styles.css is capped by Cloudflare's zone-level
// Browser Cache TTL (4h), which would leave the SSG pages on stale CSS after a
// deploy. Emitting a content-addressed copy in the root lets the existing
// /styles-*.css rule serve it as immutable.
const cssSource = path.resolve('src/assets/css/styles.css');
let stylesHref = '/assets/css/styles.css';
if (fs.existsSync(cssSource)) {
  const css = await Bun.file(cssSource).text();
  const hash = createHash('sha256').update(css).digest('hex').slice(0, 10);
  const hashedFile = `styles-artigos.${hash}.css`;
  await Bun.write(path.join(distDir, hashedFile), css);
  stylesHref = `/${hashedFile}`;
}

// Sincronizar sitemap.xml gerado para o dist
const rootSitemap = path.resolve('sitemap.xml');
const distSitemap = path.join(distDir, 'sitemap.xml');
if (fs.existsSync(rootSitemap)) {
  fs.copyFileSync(rootSitemap, distSitemap);
  console.log('✓ sitemap.xml sincronizado em dist/sitemap.xml');
}

const articles = await Bun.file(articlesFile).json();
const articlesEn = fs.existsSync(articlesEnFile) ? await Bun.file(articlesEnFile).json() : {};
const testimonials = fs.existsSync(testimonialsFile) ? await Bun.file(testimonialsFile).json() : [];

const escapeAttr = (value = '') =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

function wrapResponsiveTables(html, isEn) {
  const label = isEn
    ? 'Data table (scroll horizontally if needed)'
    : 'Tabela de dados (role horizontalmente se necessário)';
  return html.replace(
    /<table\b[\s\S]*?<\/table>/gi,
    (table) => `<div class="article-table-wrap" tabindex="0" role="region" aria-label="${label}">${table}</div>`
  );
}

for (const art of articles) {
  const isEnArticle = art.lang === 'en';
  const articleLang = isEnArticle ? 'en' : 'pt-BR';
  const ui = isEnArticle
    ? {
        homeHref: '/en/',
        homeLabel: 'Home',
        blogHref: '/artigos/',
        blogLabel: 'Blog (PT)',
        langSwitchHref: '/artigos/',
        langSwitchHreflang: 'pt-BR',
        langSwitchTitle: 'Read articles in Portuguese',
        langSwitchLabel: 'PT',
        backHref: '/en/#artigos',
        backPrefix: 'All ',
        backLabel: 'Articles',
        videoBadge: 'Original Broadcast',
        videoPrompt: 'Want to go deeper? Watch the live session behind this essay:',
        videoIframeTitle: 'Original Broadcast - Robson Cassiano',
        videoObjectPrefix: 'Original Broadcast',
        authorSubtitle: 'Software Engineer at Epic Games & Cambridge CELTA Certified Teacher',
        authorHrefLang: 'pt-BR',
        bannerLang: 'en',
        ctaBadge: 'International Technical Advisory',
        ctaTitle: 'Land Global Senior Engineering Roles ($5k–$12k/mo)',
        ctaDesc: 'Work directly on <strong class="text-white">system design, technical English, and international contract negotiation</strong> with someone shipping enterprise Java in production.',
        ctaPrimary: 'Explore Advisory & Real Cases',
        ctaEbook: 'Download Free Playbook',
        ctaMore: 'Explore More Articles',
        footerRights: 'All rights reserved.',
        testimonialsHref: '/en/testimonials/',
        testimonialsLabel: 'Testimonials',
        privacyLabel: 'Privacy Policy (PT)',
        privacyHreflang: 'pt-BR',
        capture: {
          badge: '🎁 Free Ebook & VIP Briefing',
          title: 'Download Free Playbook: 7 Simple Steps to Land a Global Remote Dev Job',
          description: "Subscribe for free to get the '7 Simple Steps' playbook, along with architectural insights and international engineering models.",
          button: 'Download Free Ebook',
        },
      }
    : {
        homeHref: '/',
        homeLabel: 'Início',
        blogHref: '/artigos/',
        blogLabel: 'Blog',
        langSwitchHref: '/en/',
        langSwitchHreflang: 'en',
        langSwitchTitle: 'Read the English portfolio',
        langSwitchLabel: 'EN',
        backHref: '/#artigos',
        backPrefix: 'Todos os ',
        backLabel: 'Artigos',
        videoBadge: 'Gravação Original',
        videoPrompt: '🎥 Quer se aprofundar? Assista à transmissão que deu origem a este ensaio:',
        videoIframeTitle: 'Transmissão Original - Robson Cassiano',
        videoObjectPrefix: 'Transmissão Original',
        authorSubtitle: 'Software Engineer na Epic Games & Cambridge CELTA Certified Teacher',
        authorHrefLang: null,
        bannerLang: 'br',
        ctaBadge: 'Mentoria Internacional',
        ctaTitle: 'Conquiste Contratos de R$ 30k a R$ 60k+/mês como Dev Sênior no Exterior',
        ctaDesc: 'No programa <strong class="text-white">Descomplica DEV Na Gringa</strong>, você domina entrevistas técnicas em inglês ("Real English"), negociação salarial em moeda forte (USD/EUR) e posicionamento estratégico global.',
        ctaPrimary: 'Conhecer o Método 30k+ & Casos Reais',
        ctaEbook: 'Baixar E-book Gratuito',
        ctaMore: 'Explorar Outros Artigos',
        footerRights: 'Todos os direitos reservados.',
        testimonialsHref: '/depoimentos/',
        testimonialsLabel: 'Depoimentos',
        privacyLabel: 'Política de Privacidade',
        privacyHreflang: null,
        capture: {
          badge: '📬 Acesso Exclusivo & E-book Gratuito',
          title: 'Conquiste Vagas Internacionais de R$ 30k+/mês',
          description: 'Receba o e-book 7 Passos Simples DEV na Gringa e acompanhe os bastidores de arquitetura de grandes sistemas globais.',
          button: 'Garantir Meu Acesso VIP',
        },
      };

  let rawContent = art.content || '';
  rawContent = rawContent.replace(/^#\s+[^\n]+\n+/, '');
  let articleHtml = renderMarkdown(rawContent);
  articleHtml = injectLocalImageDimensions(articleHtml);
  articleHtml = wrapResponsiveTables(articleHtml, isEnArticle);
  const sources = Array.isArray(art.sources) && art.sources.length
    ? art.sources
    : (ARTICLE_SOURCES[art.slug] || []);
  const sourcesHtml = renderArticleSourcesHtml(sources, articleLang);

  if (art.youtubeVideoId) {
    const videoCallout = `
      <div class="article-video-callout">
        <div class="flex items-center gap-2 mb-2">
          <span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-red-500/10 text-red-400 border border-red-500/20 uppercase tracking-wider">${ui.videoBadge}</span>
          <span class="text-xs text-slate-300 font-semibold">${ui.videoPrompt}</span>
        </div>
        <div class="video-wrapper">
          <iframe 
            src="https://www.youtube.com/embed/${art.youtubeVideoId}?rel=0" 
            title="${ui.videoIframeTitle}" 
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" 
            referrerpolicy="strict-origin-when-cross-origin"
            allowfullscreen
            loading="lazy"
          ></iframe>
        </div>
      </div>
    `;

    let count = 0;
    let injected = false;
    articleHtml = articleHtml.replace(/<\/h2>/g, (match) => {
      count++;
      if (count === 2) {
        injected = true;
        return match + videoCallout;
      }
      return match;
    });

    if (!injected) {
      if (count === 1) {
        articleHtml = articleHtml.replace(/<\/h2>/, (match) => match + videoCallout);
      } else {
        articleHtml += videoCallout;
      }
    }
  }
  const targetDir = path.join(distDir, 'artigos', art.slug);
  fs.mkdirSync(targetDir, { recursive: true });

  const toAbsoluteUrl = (value = '') =>
    /^https?:\/\//i.test(value)
      ? value
      : `https://eu.robsoncassiano.software/${String(value).replace(/^\/+/, '')}`;

  const canonicalUrl = `https://eu.robsoncassiano.software/artigos/${art.slug}/`;
  const ogLocale = articleLang === 'en' ? 'en_US' : 'pt_BR';
  const ogLocaleAlt = articleLang === 'en' ? 'pt_BR' : 'en_US';
  const coverImageUrl = toAbsoluteUrl(art.coverImage || '');
  const ogImageUrl = toAbsoluteUrl(art.ogImage || art.coverImage || '');
  const articleSchemaLang = articleLang === 'en' ? 'en' : 'br';
  const schemaLocale = articleSchemaLang === 'en' ? 'en-US' : 'pt-BR';

  // Keep the <title> within the 50-60 char SERP budget: append the brand only if it still fits.
  const brandedTitle = `${art.title} | Robson Cassiano`;
  const metaTitle = brandedTitle.length <= 60 ? brandedTitle : art.title;

  const graphItems = [
    {
      "@type": "BlogPosting",
      "@id": `${canonicalUrl}#article`,
      "mainEntityOfPage": {
        "@type": "WebPage",
        "@id": canonicalUrl
      },
      "headline": art.title,
      "description": art.summary,
      "image": ogImageUrl,
      "author": {
        "@type": "Person",
        "@id": PERSON_ID
      },
      "publisher": {
        "@type": "Organization",
        "@id": ORGANIZATION_ID
      },
      "datePublished": `${art.date}T10:00:00-03:00`,
      "dateModified": `${art.updated || art.date}T10:00:00-03:00`,
      "articleSection": art.category,
      "keywords": art.tags.join(', '),
      "inLanguage": schemaLocale
    },
    {
      "@type": "BreadcrumbList",
      "@id": `${canonicalUrl}#breadcrumb`,
      "itemListElement": [
        {
          "@type": "ListItem",
          "position": 1,
          "name": articleSchemaLang === 'en' ? "Home" : "Início",
          "item": "https://eu.robsoncassiano.software/"
        },
        {
          "@type": "ListItem",
          "position": 2,
          "name": "Blog",
          "item": "https://eu.robsoncassiano.software/artigos/"
        },
        {
          "@type": "ListItem",
          "position": 3,
          "name": art.title,
          "item": canonicalUrl
        }
      ]
    },
    buildPerson(articleSchemaLang),
    buildOrganization(articleSchemaLang)
  ];

  if (art.youtubeVideoId) {
    const videoObject = {
      "@type": "VideoObject",
      "@id": `${canonicalUrl}#video`,
      "name": `${ui.videoObjectPrefix}: ${art.title}`,
      "description": art.summary,
      "thumbnailUrl": `https://i.ytimg.com/vi/${art.youtubeVideoId}/hqdefault.jpg`,
      "uploadDate": `${art.date}T10:00:00-03:00`,
      "contentUrl": `https://www.youtube.com/watch?v=${art.youtubeVideoId}`,
      "embedUrl": `https://www.youtube.com/embed/${art.youtubeVideoId}`
    };
    // duration is required for Google video rich results; only emit it when a real ISO-8601 value exists.
    if (art.videoDuration) videoObject.duration = art.videoDuration;
    graphItems.push(videoObject);
  }

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": graphItems
  };

  const htmlContent = `<!DOCTYPE html>
<html lang="${articleLang}" class="dark scroll-smooth">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeAttr(metaTitle)}</title>
  <meta name="description" content="${escapeAttr(art.summary)}">
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">
  <link rel="canonical" href="${canonicalUrl}">
  <link rel="alternate" hreflang="${articleLang}" href="${canonicalUrl}">
  <link rel="alternate" hreflang="x-default" href="${canonicalUrl}">
  <link rel="icon" type="image/png" sizes="32x32" href="/assets/icons/favicon-32x32.png">
  <link rel="icon" type="image/png" sizes="16x16" href="/assets/icons/favicon-16x16.png">
  <link rel="shortcut icon" href="/assets/icons/favicon.ico">
  <link rel="apple-touch-icon" sizes="180x180" href="/assets/icons/apple-touch-icon.png">
  <link rel="manifest" href="/assets/icons/site.webmanifest">
  <link rel="alternate" type="text/markdown" href="https://eu.robsoncassiano.software/artigos/${art.slug}.md" title="Markdown Version for AI Agents">
  <link rel="alternate" type="text/plain" href="https://eu.robsoncassiano.software/llms.txt" title="LLMs.txt">
  <link rel="alternate" type="application/rss+xml" href="https://eu.robsoncassiano.software/rss.xml" title="Robson Cassiano (RSS)">
  <link rel="alternate" type="application/atom+xml" href="https://eu.robsoncassiano.software/atom.xml" title="Robson Cassiano (Atom)">

  <!-- Open Graph / Facebook / LinkedIn -->
  <meta property="og:type" content="article">
  <meta property="og:locale" content="${ogLocale}">
  <meta property="og:locale:alternate" content="${ogLocaleAlt}">
  <meta property="og:title" content="${escapeAttr(art.title)}">
  <meta property="og:description" content="${escapeAttr(art.summary)}">
  <meta property="og:url" content="${canonicalUrl}">
  <meta property="og:image" content="${ogImageUrl}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${escapeAttr(art.title)}">
  <meta property="og:site_name" content="Robson Cassiano - Senior Software Engineer">
  <meta property="article:published_time" content="${art.date}">
  <meta property="article:modified_time" content="${art.updated || art.date}">
  <meta property="article:author" content="Robson Cassiano">
  <meta property="article:section" content="${escapeAttr(art.category)}">

  <!-- Twitter Card -->
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:site" content="@RobsonDev">
  <meta name="twitter:creator" content="@RobsonDev">
  <meta name="twitter:title" content="${escapeAttr(art.title)}">
  <meta name="twitter:description" content="${escapeAttr(art.summary)}">
  <meta name="twitter:image" content="${ogImageUrl}">
  <meta name="twitter:image:alt" content="${escapeAttr(art.title)}">

  <!-- Schema.org JSON-LD Structured Data for Googlebot & LLMs -->
  <script type="application/ld+json">
${JSON.stringify(jsonLd, null, 2)}
  </script>

  <link rel="stylesheet" href="${stylesHref}">
  <script>
    class LiteYouTube extends HTMLElement {
      connectedCallback() {
        const videoId = this.getAttribute('videoid');
        if (!videoId || this.dataset.initialized) return;
        this.dataset.initialized = 'true';

        const playLabel = this.getAttribute('playlabel') || 'Assistir transmissão';
        this.innerHTML = \`
          <div class="relative w-full aspect-video bg-slate-950 rounded-xl overflow-hidden cursor-pointer group shadow-2xl border border-slate-800 transition-all">
            <img 
              src="https://i.ytimg.com/vi/\${videoId}/hqdefault.jpg" 
              alt="\${playLabel}"
              loading="lazy"
              class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 opacity-90 group-hover:opacity-100"
            />
            <div class="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-slate-950/20 flex items-center justify-center">
              <div class="w-16 h-12 bg-red-600/90 group-hover:bg-red-600 rounded-2xl flex items-center justify-center text-white shadow-xl transition-all group-hover:scale-110">
                <svg class="w-6 h-6 fill-current ml-1" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
              </div>
            </div>
          </div>
        \`;

        this.firstElementChild?.addEventListener('click', (e) => {
          e.preventDefault();
          const origin = encodeURIComponent(window.location.origin);
          this.innerHTML = \`
            <iframe 
              src="https://www.youtube.com/embed/\${videoId}?autoplay=1&origin=\${origin}"
              title="\${playLabel}"
              class="w-full aspect-video rounded-xl shadow-2xl border border-slate-800"
              frameborder="0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              referrerpolicy="strict-origin-when-cross-origin"
              allowfullscreen
            ></iframe>
          \`;
        }, { once: true });
      }
    }
    if (!customElements.get('lite-youtube')) {
      customElements.define('lite-youtube', LiteYouTube);
    }
  </script>
  <style>
    html { scroll-padding-top: 5rem; }
    body { background-color: #08080a; color: #cbd5e1; font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; }
    .article-body h1 { font-size: 1.875rem; font-weight: 800; color: #ffffff; margin-top: 2rem; margin-bottom: 1rem; line-height: 1.3; }
    .article-body h2 { font-size: 1.5rem; font-weight: 700; color: #ffffff; margin-top: 2rem; margin-bottom: 0.75rem; border-left: 4px solid #dfb15b; padding-left: 0.75rem; }
    .article-body h3 { font-size: 1.25rem; font-weight: 700; color: #dfb15b; margin-top: 1.5rem; margin-bottom: 0.5rem; }
    .article-body p { margin-bottom: 1.25rem; line-height: 1.8; color: #cbd5e1; font-size: 1.05rem; }
    .article-body ul, .article-body ol { margin-left: 1.5rem; margin-bottom: 1.25rem; color: #cbd5e1; list-style-type: disc; }
    .article-body ol { list-style-type: decimal; }
    .article-body li { margin-bottom: 0.5rem; line-height: 1.6; }
    .article-body strong { color: #ffffff; font-weight: 700; }
    .article-body em { color: #e2e8f0; font-style: italic; }
    .article-body blockquote { border-left: 4px solid #dfb15b; padding: 1rem 1.25rem; margin: 1.5rem 0; background: rgba(22, 22, 28, 0.7); border-radius: 0 0.75rem 0.75rem 0; color: #f6e0a4; font-style: italic; }
    .article-body blockquote p { margin-bottom: 0; }
    .article-body pre { background: #0e0e12; border: 1px solid #252530; border-radius: 0.75rem; padding: 1.25rem; overflow-x: auto; margin: 1.5rem 0; font-family: ui-monospace, monospace; font-size: 0.9rem; color: #f8fafc; }
    .article-body code { font-family: ui-monospace, monospace; font-size: 0.875rem; color: #dfb15b; background: rgba(20, 20, 24, 0.9); padding: 0.2rem 0.4rem; border-radius: 0.25rem; }
    .article-body pre code { color: #f8fafc; background: transparent; padding: 0; }
    .article-table-wrap { overflow-x: auto; max-inline-size: 100%; margin: 1.5rem 0; border: 1px solid #252530; border-radius: 0.75rem; -webkit-overflow-scrolling: touch; }
    .article-table-wrap:focus-visible { outline: 2px solid #dfb15b; outline-offset: 2px; }
    .article-body table { width: 100%; border-collapse: collapse; margin: 0; border-style: hidden; }
    .article-body th { background-color: #16161c; color: #ffffff; font-weight: 700; text-align: left; padding: 0.75rem 1rem; border: 1px solid #252530; font-size: 0.9rem; }
    .article-body td { padding: 0.75rem 1rem; border: 1px solid #252530; color: #cbd5e1; font-size: 0.95rem; }
    .article-body tr:nth-child(even) { background-color: rgba(22, 22, 28, 0.4); }
    .article-body hr { border: 0; height: 1px; background: linear-gradient(90deg, transparent, rgba(223, 177, 91, 0.3) 50%, transparent); margin: 2.5rem 0; }
    .article-body a { color: #dfb15b; text-decoration: underline; text-underline-offset: 3px; }
    .article-body a:hover { color: #f6e0a4; }
    .article-body img { max-width: 100%; height: auto; border-radius: 0.875rem; border: 1px solid #252530; margin: 1.75rem auto; display: block; box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.5); }
    .article-body figure { margin: 2rem 0; text-align: center; }
    .article-body figcaption { margin-top: 0.5rem; font-size: 0.875rem; color: #94a3b8; font-style: italic; }
    .article-video-callout { margin: 2.5rem 0; padding: 1.5rem; background: linear-gradient(135deg, rgba(20, 20, 24, 0.95), rgba(8, 8, 10, 0.95)); border: 1px solid rgba(223, 177, 91, 0.35); border-radius: 1rem; box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.5); }
    .article-video-callout .video-wrapper { position: relative; width: 100%; padding-bottom: 56.25%; height: 0; border-radius: 0.75rem; overflow: hidden; border: 1px solid #252530; background-color: #08080a; box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.5); margin-top: 0.75rem; }
    .article-video-callout .video-wrapper iframe { position: absolute; top: 0; left: 0; width: 100%; height: 100%; border: 0; }
    .article-sources { margin: 2.5rem 0 0; padding-top: 1.25rem; border-top: 1px solid #252530; }
    .article-sources h2 { font-size: 1.25rem; font-weight: 700; color: #ffffff; margin: 0 0 0.75rem; }
    .article-sources ul { margin: 0; padding-left: 1.25rem; }
    .article-sources li { color: #94a3b8; margin-bottom: 0.4rem; }
    .article-sources a { color: #dfb15b; text-decoration: underline; text-underline-offset: 3px; }
  </style>
</head>
<body class="min-h-screen antialiased selection:bg-[#dfb15b] selection:text-[#08080a] bg-[#08080a] text-[#f4f4f6]">

  ${buildBookBanner(ui.bannerLang)}

  <!-- Header -->
  <header class="border-b border-[#252530] bg-[#08080a]/90 backdrop-blur-md sticky top-0 z-50">
    <div class="max-w-4xl mx-auto px-4 sm:px-6 py-3.5 sm:py-4 flex items-center justify-between gap-3">
      <a href="${ui.homeHref}" class="flex items-center gap-2 sm:gap-3 min-w-0 shrink-0 group">
        <img
          src="/assets/icons/logo-header.webp"
          width="36"
          height="36"
          alt="Robson Cassiano"
          class="w-8 h-8 sm:w-9 sm:h-9 shrink-0 object-contain group-hover:scale-105 transition-transform drop-shadow-[0_2px_10px_rgba(223,177,91,0.25)]" />
        <div class="flex flex-col min-w-0">
          <span class="font-bold text-base sm:text-lg tracking-tight text-white group-hover:text-[#dfb15b] transition-colors whitespace-nowrap">Robson<span class="text-[#dfb15b]">Cassiano</span></span>
          <span class="text-[9px] tracking-widest uppercase font-semibold text-[#967432] font-mono whitespace-nowrap"><span lang="ja">迅貫</span> · Jinkan</span>
        </div>
      </a>
      <div class="flex items-center gap-2 sm:gap-4 shrink-0">
        <a href="${ui.langSwitchHref}" hreflang="${ui.langSwitchHreflang}" lang="${ui.langSwitchHreflang}" title="${ui.langSwitchTitle}" class="text-xs sm:text-sm font-bold text-slate-400 hover:text-[#dfb15b] transition-colors border border-[#252530] hover:border-[#dfb15b]/40 rounded-lg px-2.5 sm:px-3 py-1.5 whitespace-nowrap">${ui.langSwitchLabel}</a>
        <a href="${ui.backHref}" class="text-xs sm:text-sm font-semibold text-slate-300 hover:text-[#dfb15b] transition-colors flex items-center gap-1.5 whitespace-nowrap group">
          <span class="group-hover:-translate-x-1 transition-transform" aria-hidden="true">&larr;</span> <span><span class="hidden sm:inline">${ui.backPrefix}</span>${ui.backLabel}</span>
        </a>
      </div>
    </div>
  </header>

  <!-- Breadcrumb -->
  <nav aria-label="Breadcrumb" class="max-w-4xl mx-auto px-6 pt-6">
    <ol class="flex items-center gap-2 text-xs text-slate-400">
      <li><a href="${ui.homeHref}" class="hover:text-[#dfb15b] transition-colors">${ui.homeLabel}</a></li>
      <li>/</li>
      <li><a href="${ui.blogHref}"${isEnArticle ? ' hreflang="pt-BR"' : ''} class="hover:text-[#dfb15b] transition-colors">${ui.blogLabel}</a></li>
      <li>/</li>
      <li class="text-[#dfb15b] truncate max-w-xs">${art.title}</li>
    </ol>
  </nav>

  <!-- Main Article Content -->
  <main class="max-w-4xl mx-auto px-6 py-8">
    <article>
      
      <!-- Header -->
      <header class="mb-10 pb-8 border-b border-[#252530]">
        <div class="flex flex-wrap items-center gap-2 mb-4">
          <span class="px-3 py-1 rounded-full text-xs font-bold bg-[#dfb15b]/10 text-[#dfb15b] border border-[#dfb15b]/25 uppercase tracking-wider">
            ${art.category}
          </span>
          <span class="text-slate-600">•</span>
          <time datetime="${art.date}" class="text-slate-400 text-xs">${art.date}</time>
          <span class="text-slate-600">•</span>
          <span class="text-slate-400 text-xs">${art.readTime}</span>
        </div>

        <h1 class="text-3xl sm:text-4xl md:text-5xl font-extrabold text-white leading-tight mb-6">
          ${art.title}
        </h1>

        <p class="text-lg text-slate-400 leading-relaxed mb-6 font-medium">
          ${art.summary}
        </p>

         <!-- Author Card -->
         <div class="flex items-center gap-4 pt-4 border-t border-[#252530]">
           <img src="https://storage.robsoncassiano.software/Robson-Cassiano.webp" width="48" height="48" alt="Robson Cassiano" class="w-12 h-12 rounded-full border border-[#dfb15b]/30 object-cover shadow-md shadow-[#dfb15b]/10">
           <div>
             <a href="/sobre/"${ui.authorHrefLang ? ` hreflang="${ui.authorHrefLang}"` : ''} class="text-base font-bold text-white block hover:text-[#dfb15b] transition-colors">Robson Cassiano</a>
             <span class="text-xs text-slate-400 block">${ui.authorSubtitle}</span>
           </div>
         </div>
      </header>

      <!-- Semantic Body -->
      <div class="article-body">
        ${articleHtml}
      </div>
      ${sourcesHtml}

      <!-- Pre-Sold Authority / Mentorship Banner -->
      <section class="mt-12 p-8 rounded-2xl bg-gradient-to-b from-[#141418] to-[#0e0e12] border border-[#dfb15b]/30 shadow-2xl shadow-[#dfb15b]/5 relative overflow-hidden">
        <div class="inline-block px-3 py-1 rounded-full bg-[#dfb15b]/10 border border-[#dfb15b]/25 text-[#dfb15b] text-xs font-bold mb-3 uppercase tracking-wider">
          ${ui.ctaBadge}
        </div>
        <h3 class="text-2xl font-bold text-white mb-3">
          ${ui.ctaTitle}
        </h3>
        <p class="text-slate-400 text-sm sm:text-base leading-relaxed mb-6">
          ${ui.ctaDesc}
        </p>
        <div class="flex flex-wrap gap-4">
          <a href="https://global.robsoncassiano.software/" target="_blank" rel="noopener noreferrer" class="px-6 py-3 bg-gradient-to-r from-[#dfb15b] to-[#c99839] hover:from-[#f6e0a4] hover:to-[#dfb15b] text-[#08080a] font-extrabold rounded-xl text-sm transition-all shadow-lg shadow-[#dfb15b]/20 hover:shadow-[#dfb15b]/35 inline-flex items-center gap-2">
            <span>${ui.ctaPrimary}</span>
            <span aria-hidden="true">&rarr;</span>
          </a>
          <a href="https://robsoncassiano.software/7-passos-simples-dev-na-gringa" data-capture-open target="_blank" rel="noopener noreferrer" class="px-5 py-3 rounded-xl bg-[#16161c] hover:bg-[#1f1f27] border border-[#252530] hover:border-[#dfb15b]/40 text-[#dfb15b] hover:text-[#f6e0a4] text-sm font-semibold transition-colors flex items-center gap-2 cursor-pointer">
            <span>📖 ${ui.ctaEbook}</span>
          </a>
          <a href="${ui.backHref}" class="px-5 py-3 rounded-xl bg-[#16161c] hover:bg-[#1f1f27] border border-[#252530] hover:border-[#dfb15b]/40 text-slate-300 hover:text-white text-sm font-semibold transition-colors">
            ${ui.ctaMore}
          </a>
        </div>
      </section>

    </article>
  </main>

  <!-- Footer -->
  <footer class="border-t border-[#252530] py-10 mt-16 bg-[#08080a] text-center text-xs text-slate-500">
    <p>© ${new Date().getFullYear()} Robson Cassiano. ${ui.footerRights}</p>
    <p class="mt-2"><a href="${ui.homeHref}" class="text-[#dfb15b] hover:text-[#f6e0a4] hover:underline transition-colors">eu.robsoncassiano.software</a> | <a href="https://global.robsoncassiano.software/" class="text-[#dfb15b] hover:text-[#f6e0a4] hover:underline transition-colors">global.robsoncassiano.software</a> | <a href="${ui.testimonialsHref}" class="text-slate-400 hover:text-[#dfb15b] hover:underline transition-colors">${ui.testimonialsLabel}</a> | <a href="/privacidade/"${ui.privacyHreflang ? ` hreflang="${ui.privacyHreflang}"` : ''} class="text-slate-400 hover:text-[#dfb15b] hover:underline transition-colors">${ui.privacyLabel}</a> | <a href="/rss.xml" class="text-slate-400 hover:text-[#dfb15b] hover:underline transition-colors">RSS</a> | <a href="/atom.xml" class="text-slate-400 hover:text-[#dfb15b] hover:underline transition-colors">Atom</a></p>
  </footer>

  <!-- Sovereign Cloudflare Lead Capture Modal (lazy, fora da dobra) -->
  <script>
    (() => {
      const attrs = ${JSON.stringify({
        site: 'portfolio',
        source: 'artigo-' + art.slug,
        mode: 'modal',
        lang: articleLang === 'en' ? 'en' : 'pt-BR',
        badge: ui.capture.badge,
        title: ui.capture.title,
        description: ui.capture.description,
        button: ui.capture.button
      })};
      let loaded = false;
      const loadCapture = () => {
        if (loaded) return;
        loaded = true;
        const script = document.createElement('script');
        script.src = 'https://capture.robsoncassiano.software/embed.js?v=3';
        script.async = true;
        for (const [key, value] of Object.entries(attrs)) script.setAttribute('data-' + key, value);
        document.body.appendChild(script);
      };
      const trigger = document.querySelector('[data-capture-open]');
      if (trigger && 'IntersectionObserver' in window) {
        const observer = new IntersectionObserver((entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            observer.disconnect();
            loadCapture();
          }
        }, { rootMargin: '300px 0px', threshold: 0 });
        observer.observe(trigger);
      }
      document.addEventListener('click', (event) => {
        const target = event.target instanceof Element ? event.target.closest('[data-capture-open]') : null;
        if (target) loadCapture();
      });
      window.addEventListener('scroll', () => {
        if (window.innerHeight + window.scrollY >= document.body.scrollHeight - 800) loadCapture();
      }, { passive: true, once: true });
    })();
  </script>
</body>
</html>`;

  await Bun.write(path.join(targetDir, 'index.html'), htmlContent);
  console.log(`✓ Pré-renderizado HTML semântico com JSON-LD em dist/artigos/${art.slug}/index.html`);

  // Markdown alternate for AI agents: the same content minus HTML noise, served at
  // /artigos/{slug}.md and negotiated by functions/_middleware.ts on Accept: text/markdown.
  const markdownBody = (art.content || '').replace(/^#\s+[^\n]+\n+/, '').trim();
  const markdownMeta = [
    `# ${art.title}`,
    '',
    `> ${art.summary}`,
    '',
    `- Canonical URL: ${canonicalUrl}`,
    '- Author: Robson Cassiano (https://eu.robsoncassiano.software/#person)',
    `- Published: ${art.date}${art.updated && art.updated !== art.date ? ` (updated: ${art.updated})` : ''}`,
    `- Category: ${art.category} · ${art.readTime}`,
    `- Language: ${articleLang}`,
    `- Tags: ${art.tags.join(', ')}`
  ];
  if (art.youtubeVideoId) {
    markdownMeta.push(`- Original broadcast: https://www.youtube.com/watch?v=${art.youtubeVideoId}`);
  }
  const markdownDoc = `${markdownMeta.join('\n')}\n\n---\n\n${markdownBody}${renderArticleSourcesMarkdown(sources, articleLang)}`;
  await Bun.write(path.join(distDir, 'artigos', `${art.slug}.md`), markdownDoc);
}

console.log(`✓ Geração estática de ${articles.length} artigos finalizada com sucesso.`);

// ---------------------------------------------------------------------------
// Structured data (Schema.org JSON-LD) built from the i18n source of truth, so
// both / (pt-BR) and /en (en-US) ship language-correct schema to crawlers that
// do not execute JavaScript (Googlebot, Bingbot, most AI crawlers).
// ---------------------------------------------------------------------------
const i18nBr = await Bun.file(path.resolve('src/assets/i18n/br.json')).json();
const i18nEn = await Bun.file(path.resolve('src/assets/i18n/en.json')).json();

function buildStructuredData(lang) {
  const dict = lang === 'en' ? i18nEn : i18nBr;
  return buildHomeStructuredData({
    lang: lang === 'en' ? 'en' : 'br',
    t: (key) => dict[key] || key,
  });
}

/**
 * Hoists the discovery of the Angular entry bundle.
 *
 * Angular emits `<script src="main-<hash>.js" type="module">` as the last node of
 * the document, so with the ~28 KB of inlined critical CSS in the head the browser
 * only starts the 184 KB bundle download after parsing 98% of the HTML. A
 * `modulepreload` in the head moves that request next to the stylesheet.
 *
 * The href is copied verbatim from the script tag so both requests share one
 * cache entry, and `crossorigin` matches the CORS mode module scripts are
 * fetched with.
 */
function injectModulePreload(html) {
  const entry = html.match(/<script[^>]+src="([^"]*main-[^"]*\.js)"[^>]*>/i);
  if (!entry) {
    console.warn('⚠ bundle main-*.js não encontrado para injetar modulepreload.');
    return html;
  }
  if (/rel="modulepreload"/i.test(html)) return html;

  const anchor = /(<meta name="viewport"[^>]*>)/i;
  if (!anchor.test(html)) {
    console.warn('⚠ <meta name="viewport"> não encontrado para injetar modulepreload.');
    return html;
  }

  const tag = `<link rel="modulepreload" crossorigin href="${entry[1]}">`;
  return html.replace(anchor, (_match, viewport) => `${viewport}\n  ${tag}`);
}

function injectStructuredData(html, lang) {
  const jsonLd = JSON.stringify(buildStructuredData(lang), null, 2);
  const scriptTag = `  <script id="structured-data" type="application/ld+json">\n${jsonLd}\n  </script>`;
  const pattern = /<script id="structured-data" type="application\/ld\+json">[\s\S]*?<\/script>/;
  if (!pattern.test(html)) {
    console.warn(`⚠ structured-data não encontrado para injeção (${lang}).`);
    return html;
  }
  // Function replacer keeps "$1"/"$&" sequences in the copy literal.
  return html.replace(pattern, () => scriptTag);
}

// 3. Gerar a versão estática pré-renderizada em Inglês para /en/index.html
const rootDistIndex = path.join(distDir, 'index.html');
const enDir = path.join(distDir, 'en');

if (fs.existsSync(rootDistIndex)) {
  fs.mkdirSync(enDir, { recursive: true });

  // 3a. Rebuild the PT structured data from br.json (single source of truth)
  const rawHtml = injectStructuredData(await Bun.file(rootDistIndex).text(), 'br');

  // 3b. Static semantic shell for the PT host document: navigation, the full
  // article catalogue, proof metrics and FAQ text, served to clients that never
  // run JavaScript. Angular replaces the whole block on bootstrap.
  const ptShellHtml = injectModulePreload(injectShell(rawHtml, buildStaticShell({
    lang: 'br',
    t: (key) => i18nBr[key] || key,
    articles,
    translations: {},
  })));
  await Bun.write(rootDistIndex, ptShellHtml);

  const enIndexHtml = ptShellHtml
    .replace('<html lang="pt-BR"', '<html lang="en"')
    .replace(
      /<title>.*?<\/title>/i,
      '<title>Robson Cassiano: Senior Java Backend Engineer | 2026</title>'
    )
    .replace(
      /<meta\s+name=["']description["']\s+content=["'].*?["']\s*\/?>/i,
      '<meta name="description" content="Senior Software Engineer with 10+ years architecting high-throughput Java/Spring systems and resilient PostgreSQL databases for global enterprises.">'
    )
    .replace(
      /<link\s+rel=["']canonical["']\s+href=["'].*?["']\s*\/?>/i,
      '<link rel="canonical" href="https://eu.robsoncassiano.software/en/" />'
    )
    // The EN portal is its own document: every self-referencing URL must use the
    // final /en/ form (the bare /en 308-redirects to it) and every social/agent
    // alternate must point to the English artefacts, never back to the PT ones.
    .replace(/(<link\s+rel=["']alternate["']\s+hreflang=["']en["']\s+href=["'])[^"']*(["'])/i, '$1https://eu.robsoncassiano.software/en/$2')
    .replace(/(<meta\s+property=["']og:url["']\s+content=["'])[^"']*(["'])/i, '$1https://eu.robsoncassiano.software/en/$2')
    .replace(/(<link\s+rel=["']alternate["']\s+type=["']text\/markdown["']\s+href=["'])[^"']*(["'])/i, '$1https://eu.robsoncassiano.software/index-en.md$2')
    .replace(
      /<meta\s+property=["']og:title["']\s+content=["'].*?["']\s*\/?>/i,
      '<meta property="og:title" content="Robson Cassiano: Senior Java Backend Engineer | 2026">'
    )
    .replace(
      /<meta\s+property=["']og:description["']\s+content=["'].*?["']\s*\/?>/i,
      '<meta property="og:description" content="Senior Software Engineer with 10+ years architecting high-throughput Java/Spring systems and resilient PostgreSQL databases for global enterprises.">'
    )
    // og:locale must be en_US and its alternate the original pt_BR; a naive swap
    // would leave both on en_US.
    .replace(/(<meta\s+property=["']og:locale["']\s+content=["'])[^"']*(["'])/i, '$1en_US$2')
    .replace(/(<meta\s+property=["']og:locale:alternate["']\s+content=["'])[^"']*(["'])/i, '$1pt_BR$2')
    .replace(
      /<meta\s+name=["']twitter:title["']\s+content=["'].*?["']\s*\/?>/i,
      '<meta name="twitter:title" content="Robson Cassiano: Senior Java Backend Engineer | 2026">'
    )
    .replace(
      /<meta\s+name=["']twitter:description["']\s+content=["'].*?["']\s*\/?>/i,
      '<meta name="twitter:description" content="Senior Software Engineer with 10+ years architecting high-throughput Java/Spring systems and resilient PostgreSQL databases for global enterprises.">'
    );

  // 3c. Inject EN structured data (en-US) so non-JS crawlers never see PT schema on /en,
  // then swap the PT shell for an EN shell built from en.json + articles.en.json.
  const enIndexWithSchema = injectStructuredData(enIndexHtml, 'en');
  const enShellHtml = injectShell(enIndexWithSchema, buildStaticShell({
    lang: 'en',
    t: (key) => i18nEn[key] || key,
    articles,
    translations: articlesEn,
  }));
  await Bun.write(path.join(enDir, 'index.html'), enShellHtml);
  console.log('✓ Pré-renderizado portal em Inglês em dist/en/index.html (SEO Internacional /en + shell EN)');
}

// 4. Blog hub: a real /artigos/ collection page for the article cluster, which also
// gives the host shell a stable internal-linking target.
const hubDir = path.join(distDir, 'artigos');
fs.mkdirSync(hubDir, { recursive: true });
await Bun.write(
  path.join(hubDir, 'index.html'),
  buildArticlesHub({ articles, t: (key) => i18nBr[key] || key, stylesHref })
);
await Bun.write(
  path.join(hubDir, 'index.md'),
  buildArticlesHubMarkdown({ articles, t: (key) => i18nBr[key] || key })
);
console.log(`✓ Hub de artigos gerado em dist/artigos/index.html (+ index.md, ${articles.length} artigos)`);

// 5. Política de Privacidade: a URL é impressa em todos os e-mails da régua e do
// broadcast, então precisa existir e ser indexável.
const privacyDir = path.join(distDir, 'privacidade');
fs.mkdirSync(privacyDir, { recursive: true });
 await Bun.write(path.join(privacyDir, 'index.html'), buildPrivacyPage({ stylesHref }));
 console.log('✓ Política de Privacidade gerada em dist/privacidade/index.html');

const authorDir = path.join(distDir, 'sobre');
fs.mkdirSync(authorDir, { recursive: true });
await Bun.write(path.join(authorDir, 'index.html'), buildAuthorPage({ stylesHref }));
console.log('✓ Página do autor gerada em dist/sobre/index.html');

// 6. Depoimentos (/depoimentos/ e /en/testimonials/) - SSG: relatos, citações e prints de evidência no
// HTML inicial, sem depender de JavaScript.
if (testimonials.length) {
  // Português: /depoimentos/
  const depDir = path.join(distDir, 'depoimentos');
  fs.mkdirSync(depDir, { recursive: true });
  await Bun.write(path.join(depDir, 'index.html'), buildTestimonialsPage({ testimonials, stylesHref, lang: 'pt' }));
  await Bun.write(path.join(depDir, 'index.md'), buildTestimonialsMarkdown({ testimonials, lang: 'pt' }));

  // Inglês: /en/testimonials/
  const enDepDir = path.join(distDir, 'en', 'testimonials');
  fs.mkdirSync(enDepDir, { recursive: true });
  await Bun.write(path.join(enDepDir, 'index.html'), buildTestimonialsPage({ testimonials, stylesHref, lang: 'en' }));
  await Bun.write(path.join(enDepDir, 'index.md'), buildTestimonialsMarkdown({ testimonials, lang: 'en' }));

  const publicados = testimonials.filter((t) => t.consent).length;
  console.log(`✓ Depoimentos gerados em dist/depoimentos/ e dist/en/testimonials/ (${publicados}/${testimonials.length} com consentimento, + index.md)`);
}

// 7. Feeds RSS 2.0 (/rss.xml) e Atom 1.0 (/atom.xml)
await Bun.write(path.join(distDir, 'rss.xml'), buildRssFeed(articles));
await Bun.write(path.join(distDir, 'atom.xml'), buildAtomFeed(articles));
console.log(`✓ Feeds RSS 2.0 e Atom 1.0 gerados em dist/rss.xml e dist/atom.xml (${articles.length} artigos)`);
