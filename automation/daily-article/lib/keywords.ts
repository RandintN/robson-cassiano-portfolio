export interface ArticleDoc {
  slug: string;
  title: string;
  summary: string;
  tags: string[];
  category: string;
  date: string;
  body: string;
  metadataTokens: Set<string>;
  allTokens: Set<string>;
}

export interface GscQueryStats {
  query: string;
  impressions: number;
  clicks: number;
  ctr: number;
  position: number;
  pages: string[];
}

export interface AdsMetric {
  query: string;
  volume: number;
  competition?: string;
  competitionIndex?: number;
  source: 'ideas' | 'historical';
}

export interface Candidate {
  query: string;
  normalized: string;
  slugHint: string;
  volume: number;
  competition?: string;
  competitionIndex?: number;
  impressions: number;
  clicks: number;
  ctr: number;
  position: number;
  pages: string[];
  coverage: number;
  coveredBy: string | null;
  score: number;
  reasons: string[];
}

export interface KeywordQueue {
  generatedAt: string;
  window: { startDate: string; endDate: string };
  gsc: { siteUrl: string; rows: number };
  ads: { ideas: number; historical: number };
  candidates: Candidate[];
}

const STOPWORDS: Record<string, true> = {
  a: true, o: true, as: true, os: true, um: true, uma: true, uns: true, umas: true,
  de: true, da: true, do: true, das: true, dos: true, em: true, no: true, na: true, nos: true, nas: true,
  e: true, ou: true, que: true, se: true, ao: true, aos: true, para: true, pra: true, pro: true, por: true,
  com: true, sem: true, sobre: true, entre: true, como: true, mais: true, mas: true, ja: true, nao: true, sim: true,
  ser: true, sao: true, foi: true, era: true, tem: true, ter: true, vai: true, voce: true, seu: true, sua: true, seus: true, suas: true,
  meu: true, minha: true, isso: true, isto: true, esse: true, essa: true, este: true, esta: true, qual: true, quais: true,
  quando: true, onde: true, porque: true, tambem: true, muito: true, muita: true, pelo: true, pela: true, pelos: true, pelas: true,
  eu: true, me: true, te: true, ele: true, ela: true,
};

const BRAND_PATTERN = /\b(robson|cassiano|robsoncassiano)\b|\bsimple\s+software\b/i;

const PILLAR_TOKENS = [
  'salario', 'salarios', 'remuneracao', 'entrevista', 'entrevistas', 'ats', 'curriculo',
  'gringa', 'dolar', 'euro', 'contrato', 'contratos', 'negociacao', 'remoto', 'remota',
  'vaga', 'vagas', 'java', 'backend', 'carreira', 'portfolio', 'linkedin', 'github',
  'tecnologia', 'programacao', 'desenvolvedor', 'desenvolvedores', 'engenheiro', 'engenheira',
  'senior', 'junior', 'pleno', 'pj', 'internacional', 'ingles', 'mentoria', 'freelance',
  'clt', 'arquitetura', 'spring', 'springboot', 'api', 'apis', 'cloud', 'cloudflare',
  // Currículo e entrevista em inglês
  'resume', 'behavioral', 'coding', 'recrutador', 'recrutadores', 'emprego', 'empregos',
  // PJ, impostos e recebimento do exterior
  'cnpj', 'cnae', 'imposto', 'impostos', 'tributacao', 'exterior', 'invoice', 'w8ben',
  'remessa', 'cambio', 'wise', 'husky', 'exportacao',
  // Canais de vagas e contractor
  'contractor', 'deel', 'turing', 'bairesdev', 'toptal', 'wellfound', 'staffing', 'consultoria',
  // Relocation e vistos
  'visto', 'vistos', 'relocation', 'imigrar', 'europa', 'portugal', 'alemanha', 'irlanda',
  'holanda', 'espanha', 'canada',
];

// Frases do pilar: cobrem termos que, soltos, casariam ruído (card, blue, star, take, home, conta, live, fator).
export const PILLAR_PHRASES = [
  'fator r',
  'simples nacional',
  'blue card',
  'take home',
  'live coding',
  'living coding',
  'system design',
  'conta em dolar',
  'conta em euro',
  'cover letter',
  'behavioral interview',
  'metodo star',
  'w 8ben',
  'exportacao de servicos',
  'receber do exterior',
  'anexo iii',
  'anexo v',
];

export const PILLAR_SEEDS = [
  'salario engenheiro de software',
  'entrevista tecnica internacional',
  'curriculo ats',
  'trabalho remoto desenvolvedor',
  'dev na gringa salario',
  'negociacao contrato desenvolvedor',
  'java backend entrevista',
  'portfolio desenvolvedor',
  'linkedin recrutador tecnologia',
  'ingles para desenvolvedores',
  'curriculo em ingles',
  'entrevista em ingles',
  'fator r simples nacional',
  'receber em dolar pj',
  'trabalhar no exterior',
  'vagas remotas exterior',
  'abrir cnpj ti',
  'exportacao de servicos ti',
  'visto de trabalho europa',
  'system design entrevista',
];

export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenize(value: string): string[] {
  return normalizeText(value)
    .split(' ')
    .filter((token) => token.length >= 2 && !STOPWORDS[token]);
}

export function isBrandedQuery(query: string): boolean {
  return BRAND_PATTERN.test(normalizeText(query));
}

export function coverageScore(query: string, articles: ArticleDoc[]): { score: number; slug: string | null } {
  const queryTokens = tokenize(query);
  if (queryTokens.length === 0) return { score: 1, slug: null };

  let best = 0;
  let bestSlug: string | null = null;
  for (const article of articles) {
    let hits = 0;
    for (const token of queryTokens) {
      if (article.allTokens.has(token)) hits += 1;
    }
    const score = hits / queryTokens.length;
    if (score > best) {
      best = score;
      bestSlug = article.slug;
    }
  }
  return { score: best, slug: bestSlug };
}

function matchesPillarPhrase(query: string): boolean {
  const padded = ' ' + normalizeText(query) + ' ';
  return PILLAR_PHRASES.some((phrase) => padded.includes(' ' + normalizeText(phrase) + ' '));
}

/** Verdadeiro quando a consulta casa ao menos um token ou uma frase do pilar. */
export function isPillarRelevant(query: string): boolean {
  const tokens = tokenize(query);
  return tokens.some((token) => PILLAR_TOKENS.includes(token)) || matchesPillarPhrase(query);
}

function pillarWeight(query: string): number {
  return isPillarRelevant(query) ? 1.2 : 1;
}

export function scoreCandidate(input: {
  volume: number;
  impressions: number;
  clicks: number;
  ctr: number;
  position: number;
  query: string;
}): number {
  const volumeScore = Math.log1p(Math.max(0, input.volume));
  let gscScore = 0;
  if (input.impressions > 0) {
    gscScore += Math.log1p(input.impressions);
    if (input.clicks === 0) gscScore += 2.5;
    else if (input.ctr < 0.01) gscScore += 1.5;
    if (input.position >= 8 && input.position <= 20) gscScore += 1.5;
  }
  const raw = (volumeScore + gscScore * 1.25) * pillarWeight(input.query);
  return Number(raw.toFixed(4));
}

export function slugifyQuery(query: string, reservedSlugs: Set<string>, today: string): string {
  let tokens = tokenize(query).slice(0, 7);
  if (tokens.length === 0) {
    tokens = normalizeText(query).split(' ').filter(Boolean).slice(0, 7);
  }
  let base = tokens.join('-').replace(/[^a-z0-9-]/g, '').replace(/-+/g, '-').replace(/^-|-$/g, '');
  if (!base) base = 'artigo';
  if (base.length > 70) base = base.slice(0, 70).replace(/-[^-]*$/, '');
  if (!reservedSlugs.has(base)) return base;

  const withYear = `${base}-${today.slice(0, 4)}`;
  if (!reservedSlugs.has(withYear)) return withYear;

  let suffix = 2;
  while (reservedSlugs.has(`${base}-${suffix}`)) suffix += 1;
  return `${base}-${suffix}`;
}

export function aggregateGscRows(rows: Array<Record<string, unknown>>): GscQueryStats[] {
  const map = new Map<
    string,
    { query: string; impressions: number; clicks: number; weightedPosition: number; pages: Set<string> }
  >();

  for (const row of rows) {
    const keys = Array.isArray(row.keys) ? row.keys : [];
    const query = typeof keys[0] === 'string' ? keys[0].trim() : '';
    if (!query) continue;
    const page = typeof keys[1] === 'string' ? keys[1].trim() : '';
    const impressions = Number(row.impressions) || 0;
    const clicks = Number(row.clicks) || 0;
    const position = Number(row.position) || 0;
    const normalized = normalizeText(query);
    if (!normalized) continue;

    let acc = map.get(normalized);
    if (!acc) {
      acc = { query, impressions: 0, clicks: 0, weightedPosition: 0, pages: new Set() };
      map.set(normalized, acc);
    }
    acc.impressions += impressions;
    acc.clicks += clicks;
    acc.weightedPosition += position * impressions;
    if (page) acc.pages.add(page);
  }

  return [...map.values()]
    .map((item) => ({
      query: item.query,
      impressions: item.impressions,
      clicks: item.clicks,
      ctr: item.impressions > 0 ? item.clicks / item.impressions : 0,
      position: item.impressions > 0 ? item.weightedPosition / item.impressions : 0,
      pages: [...item.pages],
    }))
    .sort((a, b) => b.impressions - a.impressions || a.query.localeCompare(b.query));
}

export function selectCandidates(input: {
  gsc: GscQueryStats[];
  adsIdeas: AdsMetric[];
  adsHistorical: AdsMetric[];
  articles: ArticleDoc[];
  historyNormalized: Set<string>;
  existingSlugs: Set<string>;
  minMonthlySearches: number;
  minZeroClickImpressions: number;
  coverageThreshold: number;
  today: string;
}): Candidate[] {
  interface Draft {
    query: string;
    normalized: string;
    volume: number;
    competition?: string;
    competitionIndex?: number;
    impressions: number;
    clicks: number;
    ctr: number;
    position: number;
    pages: string[];
  }

  const drafts = new Map<string, Draft>();

  const ensure = (normalized: string, query: string): Draft => {
    let item = drafts.get(normalized);
    if (!item) {
      item = {
        query,
        normalized,
        volume: 0,
        impressions: 0,
        clicks: 0,
        ctr: 0,
        position: 0,
        pages: [],
      };
      drafts.set(normalized, item);
    }
    return item;
  };

  for (const row of input.gsc) {
    const normalized = normalizeText(row.query);
    if (!normalized) continue;
    const item = ensure(normalized, row.query);
    item.impressions += row.impressions;
    item.clicks += row.clicks;
    if (row.impressions > 0) {
      const weighted = item.position * Math.max(0, item.impressions - row.impressions);
      item.position = (weighted + row.position * row.impressions) / item.impressions;
    }
    for (const page of row.pages) {
      if (!item.pages.includes(page)) item.pages.push(page);
    }
  }

  for (const idea of input.adsIdeas) {
    const normalized = normalizeText(idea.query);
    if (!normalized) continue;
    const item = ensure(normalized, idea.query);
    if (idea.volume > item.volume) {
      item.volume = idea.volume;
      item.competition = idea.competition;
      item.competitionIndex = idea.competitionIndex;
    }
  }

  for (const metric of input.adsHistorical) {
    const normalized = normalizeText(metric.query);
    if (!normalized) continue;
    const existing = drafts.get(normalized);
    if (!existing) continue;
    existing.volume = metric.volume;
    if (metric.competition) existing.competition = metric.competition;
    if (metric.competitionIndex !== undefined) existing.competitionIndex = metric.competitionIndex;
  }

  const raw: Array<Omit<Candidate, 'slugHint'>> = [];
  for (const item of drafts.values()) {
    if (input.historyNormalized.has(item.normalized)) continue;
    if (isBrandedQuery(item.query)) continue;
    if (!isPillarRelevant(item.query)) continue;
    const normalizedWords = item.normalized.split(' ').filter(Boolean);
    if (normalizedWords.length === 0 || normalizedWords.length > 8) continue;
    const tokens = tokenize(item.query);
    if (tokens.length === 0) continue;

    const coverage = coverageScore(item.query, input.articles);
    if (coverage.score >= input.coverageThreshold) continue;

    const zeroClickGap =
      item.impressions >= input.minZeroClickImpressions && item.clicks === 0;
    const rankingGap =
      item.impressions >= input.minZeroClickImpressions &&
      item.position >= 8 &&
      item.position <= 20 &&
      item.ctr < 0.02;
    const volumeGap = item.volume >= input.minMonthlySearches;
    if (!volumeGap && !zeroClickGap && !rankingGap) continue;

    const ctr = item.impressions > 0 ? item.clicks / item.impressions : 0;
    const reasons: string[] = [];
    if (item.volume > 0) reasons.push(`volume ${item.volume}/mês`);
    if (item.impressions > 0) {
      reasons.push(
        `GSC ${item.impressions} impressões, ${item.clicks} cliques, posição ${item.position.toFixed(1)}`
      );
    }
    if (coverage.slug) reasons.push(`cobertura parcial em ${coverage.slug} (${coverage.score.toFixed(2)})`);
    else reasons.push('sem cobertura em artigo existente');

    const score = scoreCandidate({
      volume: item.volume,
      impressions: item.impressions,
      clicks: item.clicks,
      ctr,
      position: item.position,
      query: item.query,
    });

    raw.push({
      query: item.query,
      normalized: item.normalized,
      volume: item.volume,
      competition: item.competition,
      competitionIndex: item.competitionIndex,
      impressions: item.impressions,
      clicks: item.clicks,
      ctr,
      position: item.position,
      pages: item.pages,
      coverage: Number(coverage.score.toFixed(4)),
      coveredBy: coverage.slug,
      score,
      reasons,
    });
  }

  raw.sort(
    (a, b) =>
      b.score - a.score ||
      b.volume - a.volume ||
      b.impressions - a.impressions ||
      a.query.localeCompare(b.query)
  );

  const reserved = new Set(input.existingSlugs);
  return raw.map((item) => {
    const slugHint = slugifyQuery(item.query, reserved, input.today);
    reserved.add(slugHint);
    return { ...item, slugHint };
  });
}
