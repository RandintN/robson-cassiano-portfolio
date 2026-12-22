/**
 * /sobre/ — página estática do autor para E-E-A-T.
 * Fatos derivados do schema Person já publicado no site e dos perfis oficiais.
 */

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const PERSON_SAME_AS = [
  'https://www.robsoncassiano.software/',
  'https://global.robsoncassiano.software/',
  'https://eu.robsoncassiano.software/',
  'https://github.com/RandintN',
  'https://www.linkedin.com/in/robsoncassiano-software/',
  'https://www.amazon.com.br/stores/Robson-Cassiano/author/B0FLN1QMCJ',
  'https://www.goodreads.com/user/show/68023009-robson-cassiano',
  'https://twitter.com/RobsonDev',
  'https://www.youtube.com/@RobsonCassianoSoftware',
  'https://instagram.com/robsoncassiano.software',
  'https://www.facebook.com/RobsonCassianoSoftware/',
  'https://randintn.substack.com',
  'https://beacons.ai/robson.cassiano/portflio',
];

export function buildAuthorPage({ stylesHref }) {
  const canonicalUrl = 'https://eu.robsoncassiano.software/sobre/';
  const title = 'Sobre Robson Cassiano: Engenheiro Java Sênior e Mentor';
  const description =
    'Conheça Robson Cassiano: engenheiro Java sênior, fundador da Simple Software, professor CELTA e mentor de carreiras internacionais. Veja credenciais e links.';
  const ogImage = 'https://eu.robsoncassiano.software/assets/images/og/default.jpg';

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'ProfilePage',
        '@id': `${canonicalUrl}#profilepage`,
        url: canonicalUrl,
        name: title,
        description,
        inLanguage: 'pt-BR',
        mainEntity: { '@id': 'https://eu.robsoncassiano.software/#person' },
        isPartOf: { '@id': 'https://eu.robsoncassiano.software/#profilepage' },
      },
      {
        '@type': 'Person',
        '@id': 'https://eu.robsoncassiano.software/#person',
        name: 'Robson Cassiano',
        jobTitle: 'Senior Software Engineer & Global Career Mentor',
        email: 'contato@robsoncassiano.software',
        url: canonicalUrl,
        worksFor: { '@type': 'Organization', name: 'Simple Software LTDA' },
        alumniOf: { '@type': 'Organization', name: 'University of Cambridge (CELTA Certification)' },
        knowsAbout: ['Java', 'Spring Boot', 'PostgreSQL', 'Microservices', 'Software Architecture', 'Career Mentoring'],
        sameAs: PERSON_SAME_AS,
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${canonicalUrl}#breadcrumb`,
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Início', item: 'https://eu.robsoncassiano.software/' },
          { '@type': 'ListItem', position: 2, name: 'Sobre o autor', item: canonicalUrl },
        ],
      },
    ],
  };

  const links = [
    ['LinkedIn', 'https://www.linkedin.com/in/robsoncassiano-software/'],
    ['GitHub', 'https://github.com/RandintN'],
    ['YouTube', 'https://www.youtube.com/@RobsonCassianoSoftware'],
    ['Acervo de entrevistas', 'https://www.youtube.com/playlist?list=PLuL_sXVvkAaLvbKq4oSmzbgrn1iB3zwS-'],
    ['Amazon Author', 'https://www.amazon.com.br/stores/Robson-Cassiano/author/B0FLN1QMCJ'],
    ['Substack', 'https://randintn.substack.com'],
    ['Mentoria internacional', 'https://global.robsoncassiano.software/'],
  ];

  return `<!DOCTYPE html>
<html lang="pt-BR" class="dark scroll-smooth">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">
  <link rel="canonical" href="${canonicalUrl}">
  <link rel="alternate" hreflang="pt-BR" href="${canonicalUrl}">
  <link rel="alternate" hreflang="x-default" href="${canonicalUrl}">
  <link rel="icon" type="image/png" sizes="32x32" href="/assets/icons/favicon-32x32.png">
  <link rel="icon" type="image/png" sizes="16x16" href="/assets/icons/favicon-16x16.png">
  <link rel="shortcut icon" href="/assets/icons/favicon.ico">
  <link rel="apple-touch-icon" sizes="180x180" href="/assets/icons/apple-touch-icon.png">
  <link rel="manifest" href="/assets/icons/site.webmanifest">
  <link rel="alternate" type="application/rss+xml" href="https://eu.robsoncassiano.software/rss.xml" title="Robson Cassiano (RSS)">
  <link rel="alternate" type="application/atom+xml" href="https://eu.robsoncassiano.software/atom.xml" title="Robson Cassiano (Atom)">

  <meta property="og:type" content="profile">
  <meta property="og:locale" content="pt_BR">
  <meta property="og:locale:alternate" content="en_US">
  <meta property="og:title" content="${escapeHtml(title)}">
  <meta property="og:description" content="${escapeHtml(description)}">
  <meta property="og:url" content="${canonicalUrl}">
  <meta property="og:image" content="${ogImage}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:site_name" content="Robson Cassiano - Senior Software Engineer">

  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:site" content="@RobsonDev">
  <meta name="twitter:title" content="${escapeHtml(title)}">
  <meta name="twitter:description" content="${escapeHtml(description)}">
  <meta name="twitter:image" content="${ogImage}">

  <script type="application/ld+json">
${JSON.stringify(jsonLd, null, 2)}
  </script>

  <link rel="stylesheet" href="${stylesHref}">
  <style>
    body { background-color: #08080a; color: #cbd5e1; font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; margin: 0; line-height: 1.7; }
    .about-wrap { max-width: 52rem; margin: 0 auto; padding: 0 24px; }
    .about-header { border-bottom: 1px solid #252530; position: sticky; top: 0; background: #08080a; z-index: 20; }
    .about-header-in { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 16px 24px; max-width: 52rem; margin: 0 auto; }
    .about-brand { font-weight: 700; color: #fff; font-size: 18px; text-decoration: none; }
    .about-brand em { color: #dfb15b; font-style: normal; }
    .about-back { color: #94a3b8; font-size: 14px; font-weight: 600; text-decoration: none; }
    .about-back:hover { color: #dfb15b; }
    .about-hero { display: flex; flex-wrap: wrap; align-items: center; gap: 24px; padding: 40px 0 24px; border-bottom: 1px solid #252530; }
    .about-hero img { width: 120px; height: 120px; border-radius: 18px; object-fit: cover; border: 1px solid rgba(223,177,91,.35); }
    .about-badge { display: inline-block; color: #dfb15b; font-weight: 800; text-transform: uppercase; font-size: 11px; letter-spacing: .06em; border: 1px solid rgba(223,177,91,.3); background: rgba(223,177,91,.1); border-radius: 99px; padding: 5px 12px; margin-bottom: 10px; }
    h1 { font-size: clamp(1.8rem, 4.5vw, 2.4rem); font-weight: 800; color: #fff; line-height: 1.2; margin: 0 0 10px; }
    h2 { font-size: 1.35rem; font-weight: 700; color: #fff; margin: 36px 0 12px; }
    h3 { font-size: 1.05rem; font-weight: 700; color: #dfb15b; margin: 22px 0 8px; }
    p, li { color: #cbd5e1; }
    ul { padding-left: 22px; margin: 0 0 18px; }
    li { margin-bottom: 6px; }
    a { color: #dfb15b; }
    a:hover { color: #f6e0a4; }
    .about-facts { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px; list-style: none; padding: 0; margin: 20px 0; }
    .about-facts li { background: #0e0e12; border: 1px solid #252530; border-radius: 12px; padding: 14px; }
    .about-facts strong { display: block; color: #dfb15b; font-size: 1.25rem; }
    .about-facts span { font-size: 12px; color: #94a3b8; }
    .about-links { display: flex; flex-wrap: wrap; gap: 10px; list-style: none; padding: 0; }
    .about-links li { margin: 0; }
    .about-links a { display: inline-block; border: 1px solid #252530; background: #141418; border-radius: 10px; padding: 8px 12px; text-decoration: none; font-size: 14px; font-weight: 600; }
    footer { border-top: 1px solid #252530; margin-top: 48px; padding: 28px 0; text-align: center; font-size: 13px; color: #94a3b8; }
  </style>
</head>
<body>
  <header class="about-header">
    <div class="about-header-in">
      <a class="about-brand" href="/"><span>Robson<em>Cassiano</em></span></a>
      <a class="about-back" href="/artigos/">Artigos</a>
    </div>
  </header>

  <main class="about-wrap">
    <section class="about-hero">
      <img src="/assets/images/Robson-Cassiano-512.webp" width="120" height="120" alt="Robson Cassiano" loading="lazy" decoding="async">
      <div>
        <span class="about-badge">Autor e engenheiro</span>
        <h1>Sobre Robson Cassiano</h1>
        <p>Engenheiro Java sênior, fundador da Simple Software LTDA, professor de inglês certificado pela Cambridge e mentor de carreiras internacionais. Escrevo sobre backend corporativo, arquitetura, entrevistas técnicas e negociação de contratos em moeda forte.</p>
      </div>
    </section>

    <section>
      <h2>Experiência e credenciais</h2>
      <ul class="about-facts">
        <li><strong>+10 anos</strong><span>Java Backend corporativo</span></li>
        <li><strong>+500h</strong><span>Entrevistas técnicas gravadas</span></li>
        <li><strong>5</strong><span>Idiomas em estudo ativo</span></li>
        <li><strong>US$ 5k a 12k</strong><span>Faixa de contratos dos mentorados</span></li>
      </ul>
      <p>Atuo com Java, Spring Boot, PostgreSQL, microsserviços e arquitetura limpa em sistemas de alta disponibilidade. Também sou fundador da <strong>Simple Software LTDA</strong> e autor de livros técnicos na Amazon.</p>
      <p>Como mentor, ajudo desenvolvedores sêniores a se posicionarem para vagas remotas internacionais, com foco em entrevistas técnicas em inglês, comunicação profissional e negociação salarial.</p>

      <h2>O que você encontra nos artigos</h2>
      <ul>
        <li>Bastidores técnicos de entrevistas, live coding e sistemas de contratação.</li>
        <li>Arquitetura Java, Spring, observabilidade e resiliência em produção.</li>
        <li>Carreira internacional, negociação em dólar e comunicação em inglês.</li>
        <li>Ensaios sobre filosofia clássica aplicada à engenharia de software.</li>
      </ul>

      <h2>Perfis e canais oficiais</h2>
      <ul class="about-links">
        ${links.map(([label, href]) => `<li><a href="${href}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a></li>`).join('\n        ')}
      </ul>

      <h2>Contato</h2>
      <p>Para assuntos profissionais, escreva para <a href="mailto:contato@robsoncassiano.software">contato@robsoncassiano.software</a>. Para o programa de mentoria, visite <a href="https://global.robsoncassiano.software/" target="_blank" rel="noopener noreferrer">global.robsoncassiano.software</a>.</p>
    </section>
  </main>

  <footer>
    <div class="about-wrap">
      <p>&copy; ${new Date().getFullYear()} Robson Cassiano · <a href="/">eu.robsoncassiano.software</a> · <a href="/artigos/">Blog</a> · <a href="/depoimentos/">Depoimentos</a> · <a href="/privacidade/">Política de Privacidade</a></p>
    </div>
  </footer>
</body>
</html>
`;
}
