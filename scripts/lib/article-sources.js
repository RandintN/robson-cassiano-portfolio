/**
 * Fontes externas verificadas para os artigos. Todas as URLs foram checadas
 * com resposta 200 antes de entrarem no mapa. O gerador publica a seção em HTML
 * e no espelho Markdown, mantendo o artigo citável por buscadores e LLMs.
 */
export const ARTICLE_SOURCES = {
  'a-mecanica-oculta-dos-ats-workable-vs-greenhouse': [
    ['Workable', 'https://www.workable.com/'],
    ['Greenhouse', 'https://www.greenhouse.com/'],
  ],
  'alem-do-binario-computador-setun-simulador': [
    ['Setun, Wikipedia', 'https://en.wikipedia.org/wiki/Setun'],
    ['Balanced ternary, Wikipedia', 'https://en.wikipedia.org/wiki/Balanced_ternary'],
  ],
  'camada-view-backend-json-template-engines': [
    ['Spring Web MVC View Technologies', 'https://docs.spring.io/spring-framework/reference/web/webmvc-view.html'],
  ],
  'coding-interview-preparation-week-by-week-study-plan': [
    ['LeetCode', 'https://leetcode.com/'],
    ['HackerRank', 'https://www.hackerrank.com/'],
  ],
  'como-criar-diferencial-era-inteligencia-artificial': [
    ['Carl Jung, Wikipedia', 'https://en.wikipedia.org/wiki/Carl_Jung'],
  ],
  'como-negociar-contratos-8k-mes-dev-java': [
    ['Levels.fyi', 'https://www.levels.fyi/'],
  ],
  'como-passar-em-entrevistas-tecnicas-internacionais-feitas-por-ia': [
    ['Pramp', 'https://www.pramp.com/'],
    ['Acervo de entrevistas de Robson Cassiano', 'https://www.youtube.com/@RobsonCassianoSoftware'],
  ],
  'comunicacao-tecnica-daily-ingles-desenvolvedores': [
    ['Atlassian: Daily Standups', 'https://www.atlassian.com/agile/scrum/standups'],
  ],
  'engenharia-da-certeza-autonomia-tecnica-mercado-global': [
    ['Systems engineering, Wikipedia', 'https://en.wikipedia.org/wiki/Systems_engineering'],
  ],
  'entrevista-java-senior-portugal-finops-carreira': [
    ['FinOps Foundation', 'https://www.finops.org/'],
    ['Oracle Java Documentation', 'https://docs.oracle.com/en/java/'],
  ],
  'fase-3-live-coding-java-senior-5k-usd': [
    ['Oracle: Virtual Threads', 'https://docs.oracle.com/en/java/javase/21/core/virtual-threads.html'],
    ['Oracle Java Documentation', 'https://docs.oracle.com/en/java/'],
  ],
  'filosofia-classica-e-arquitetura-de-software': [
    ['Stanford Encyclopedia: Aristotle on Causality', 'https://plato.stanford.edu/entries/aristotle-causality/'],
  ],
  'mercado-real-engenharia-software-clecius-martinkoski': [
    ['Conversa original no YouTube', 'https://www.youtube.com/watch?v=PAERGtw-0mk'],
    ['Software engineering, Wikipedia', 'https://en.wikipedia.org/wiki/Software_engineering'],
  ],
  'o-botao-vermelho-da-desqualificacao': [
    ['Acervo de entrevistas de Robson Cassiano', 'https://www.youtube.com/@RobsonCassianoSoftware'],
  ],
  'o-framework-operacional-de-quatro-pilares': [
    ['GitHub Docs: Pull Requests', 'https://docs.github.com/en/pull-requests'],
  ],
  'o-sistema-do-joinha-no-ats': [
    ['Greenhouse', 'https://www.greenhouse.com/'],
    ['Lever', 'https://www.lever.co/'],
  ],
  'otimizacao-com-open-telemetry-e-grafana': [
    ['OpenTelemetry Documentation', 'https://opentelemetry.io/docs/'],
    ['Grafana Documentation', 'https://grafana.com/docs/'],
  ],
  'polyworking-estrategia-multiplos-contratos-remotos': [
    ['Overemployment, Wikipedia', 'https://en.wikipedia.org/wiki/Overemployment'],
  ],
  'por-que-recrutadores-nao-olham-github': [
    ['LinkedIn', 'https://www.linkedin.com/'],
    ['Greenhouse', 'https://www.greenhouse.com/'],
  ],
  'por-que-spring-boot-domina-backend-global': [
    ['Spring Boot', 'https://spring.io/projects/spring-boot'],
    ['Spring Boot Documentation', 'https://docs.spring.io/spring-boot/'],
  ],
  'programador-portugal-salario-euro-visto-negociacao': [
    ['Portal ePortugal', 'https://www.gov.pt/'],
  ],
  'quanto-ganha-dev-junior-pleno-senior-gringa': [
    ['Levels.fyi', 'https://www.levels.fyi/'],
  ],
  'quanto-pedir-salario-dolar-entrevista-gringa': [
    ['Levels.fyi', 'https://www.levels.fyi/'],
    ['Anchoring effect, Wikipedia', 'https://en.wikipedia.org/wiki/Anchoring_effect'],
  ],
  'resiliencia-arquitetural-circuit-breaker-falhas-cascata': [
    ['Martin Fowler: CircuitBreaker', 'https://martinfowler.com/bliki/CircuitBreaker.html'],
    ['Resilience4j Documentation', 'https://resilience4j.readme.io/docs'],
  ],
  'the-reflected-shadow-arquitetura-e-ilusao-de-software': [
    ['Abstraction, Wikipedia', 'https://en.wikipedia.org/wiki/Abstraction_(computer_science)'],
  ],
  'vontade-de-concretizacao-engenharia-de-software': [
    ['Stanford Encyclopedia: Nietzsche', 'https://plato.stanford.edu/entries/nietzsche/'],
  ],
  'workable-como-ats-avalia-engenheiros-entrevistas-internacionais': [
    ['Workable', 'https://www.workable.com/'],
    ['Lever', 'https://www.lever.co/'],
  ],
};

export function renderArticleSourcesHtml(sources, lang = 'pt-BR') {
  if (!sources?.length) return '';
  const heading = lang === 'en' ? 'Sources and references' : 'Fontes e referências';
  const escape = (value) =>
    String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const items = sources
    .map(([label, url]) => `<li><a href="${escape(url)}" target="_blank" rel="noopener noreferrer">${escape(label)}</a></li>`)
    .join('\n          ');

  return `
      <section class="article-sources" aria-label="${heading}">
        <h2>${heading}</h2>
        <ul>
          ${items}
        </ul>
      </section>`;
}

export function renderArticleSourcesMarkdown(sources, lang = 'pt-BR') {
  if (!sources?.length) return '';
  const heading = lang === 'en' ? 'Sources and references' : 'Fontes e referências';
  return `\n\n## ${heading}\n\n${sources.map(([label, url]) => `- [${label}](${url})`).join('\n')}\n`;
}
