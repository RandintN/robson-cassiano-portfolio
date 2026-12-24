import { loadConfig, dateInTimezone, todayInTimezone, type AppConfig } from './config.ts';
import { GumError, runGumJson } from './lib/gum.ts';
import {
  PILLAR_SEEDS,
  aggregateGscRows,
  isBrandedQuery,
  normalizeText,
  selectCandidates,
  tokenize,
  type AdsMetric,
  type Candidate,
  type GscQueryStats,
  type KeywordQueue,
} from './lib/keywords.ts';
import { loadExistingArticles } from './lib/articles.ts';
import { ensureDir, queuePath, readHistory, writeJsonAtomic } from './lib/state.ts';
import { notifyAdminAlert } from './lib/alert.ts';
import { isRecord } from './lib/json.ts';

function arrayField(value: unknown, key: string): unknown[] {
  if (!isRecord(value) || !(key in value)) return [];
  const field = value[key];
  return Array.isArray(field) ? field : [];
}

function stringField(record: Record<string, unknown>, key: string): string {
  return key in record && typeof record[key] === 'string' ? record[key] : '';
}

function numberField(record: Record<string, unknown>, key: string): number {
  if (!(key in record)) return 0;
  const value = Number(record[key]);
  return Number.isFinite(value) ? value : 0;
}

function optionalNumberField(record: Record<string, unknown>, key: string): number | undefined {
  if (!(key in record)) return undefined;
  const value = Number(record[key]);
  return Number.isFinite(value) ? value : undefined;
}

async function fetchGscStats(
  config: AppConfig,
  startDate: string,
  endDate: string
): Promise<GscQueryStats[]> {
  const args = [
    'read',
    'searchconsole.searchanalytics.query',
    '--profile',
    config.gscProfile,
    '-o',
    'json',
    '--args',
    JSON.stringify({
      siteUrl: config.gscSiteUrl,
      body: {
        startDate,
        endDate,
        dimensions: ['query', 'page'],
        rowLimit: 5000,
      },
    }),
  ];
  const data = await runGumJson<unknown>(config.gumBin, args);
  const rows = arrayField(data, 'rows').filter(isRecord);
  return aggregateGscRows(rows);
}

function buildSeeds(config: AppConfig, gscStats: GscQueryStats[]): string[] {
  const seeds = new Map<string, string>();
  const addSeed = (value: string) => {
    const trimmed = value.trim();
    const normalized = normalizeText(trimmed);
    if (!normalized || isBrandedQuery(trimmed) || tokenize(trimmed).length === 0) return;
    if (!seeds.has(normalized)) seeds.set(normalized, trimmed);
  };

  const gscLimit = Math.max(0, config.maxSeedKeywords - PILLAR_SEEDS.length);
  for (const row of gscStats.slice(0, gscLimit)) addSeed(row.query);
  for (const seed of PILLAR_SEEDS) addSeed(seed);
  for (const row of gscStats) {
    if (seeds.size >= config.maxSeedKeywords) break;
    addSeed(row.query);
  }
  return [...seeds.values()].slice(0, config.maxSeedKeywords);
}

function chunk<T>(items: T[], size: number): T[][] {
  const result: T[][] = [];
  const width = Math.max(1, size);
  for (let index = 0; index < items.length; index += width) {
    result.push(items.slice(index, index + width));
  }
  return result;
}

async function fetchAdsIdeas(config: AppConfig, seeds: string[]): Promise<AdsMetric[]> {
  const merged = new Map<string, AdsMetric>();
  for (const batch of chunk(seeds, config.seedBatchSize)) {
    const args = [
      'read',
      'googleads.keywordPlanIdeas.generateKeywordIdeas',
      '--profile',
      config.adsProfile,
      '--max-items',
      'all',
      '-o',
      'json',
      '--args',
      JSON.stringify({
        customerId: config.adsCustomerId,
        geoTargetConstants: config.adsGeo,
        language: config.adsLanguage,
        keywords: batch,
      }),
    ];
    const data = await runGumJson<unknown>(config.gumBin, args);
    for (const result of arrayField(data, 'results').filter(isRecord)) {
      const query = stringField(result, 'text').trim();
      if (!query) continue;
      const metrics =
        'keywordIdeaMetrics' in result && isRecord(result.keywordIdeaMetrics)
          ? result.keywordIdeaMetrics
          : {};
      const metric: AdsMetric = {
        query,
        volume: numberField(metrics, 'avgMonthlySearches'),
        competition: stringField(metrics, 'competition') || undefined,
        competitionIndex: optionalNumberField(metrics, 'competitionIndex'),
        source: 'ideas',
      };
      const normalized = normalizeText(query);
      const existing = merged.get(normalized);
      if (!existing || metric.volume > existing.volume) merged.set(normalized, metric);
    }
  }
  return [...merged.values()];
}

function chooseHistoricalKeywords(
  config: AppConfig,
  gscStats: GscQueryStats[],
  ideas: AdsMetric[]
): string[] {
  const selected = new Map<string, string>();
  const add = (query: string) => {
    const normalized = normalizeText(query);
    if (!normalized || isBrandedQuery(query) || tokenize(query).length === 0) return;
    if (!selected.has(normalized)) selected.set(normalized, query);
  };
  for (const row of gscStats) {
    if (selected.size >= config.maxHistoricalCandidates) break;
    add(row.query);
  }
  const sortedIdeas = [...ideas].sort((a, b) => b.volume - a.volume);
  for (const idea of sortedIdeas) {
    if (selected.size >= config.maxHistoricalCandidates) break;
    add(idea.query);
  }
  return [...selected.values()].slice(0, config.maxHistoricalCandidates);
}

async function fetchAdsHistorical(
  config: AppConfig,
  keywords: string[]
): Promise<AdsMetric[]> {
  const merged = new Map<string, AdsMetric>();
  const requested = new Set(keywords.map((keyword) => normalizeText(keyword)));
  for (const batch of chunk(keywords, config.seedBatchSize)) {
    const args = [
      'read',
      'googleads.keywordPlanIdeas.generateKeywordHistoricalMetrics',
      '--profile',
      config.adsProfile,
      '--max-items',
      'all',
      '-o',
      'json',
      '--args',
      JSON.stringify({
        customerId: config.adsCustomerId,
        geoTargetConstants: config.adsGeo,
        language: config.adsLanguage,
        keywords: batch,
      }),
    ];
    const data = await runGumJson<unknown>(config.gumBin, args);
    for (const result of arrayField(data, 'results').filter(isRecord)) {
      const query = stringField(result, 'text').trim();
      if (!query) continue;
      const normalized = normalizeText(query);
      if (!requested.has(normalized)) continue;
      const metrics =
        'keywordMetrics' in result && isRecord(result.keywordMetrics)
          ? result.keywordMetrics
          : {};
      merged.set(normalized, {
        query,
        volume: numberField(metrics, 'avgMonthlySearches'),
        competition: stringField(metrics, 'competition') || undefined,
        competitionIndex: optionalNumberField(metrics, 'competitionIndex'),
        source: 'historical',
      });
    }
  }
  return [...merged.values()];
}

export async function runKeywordResearch(
  config: AppConfig,
  options: { write?: boolean } = {}
): Promise<{ queue: KeywordQueue; queuePath: string }> {
  ensureDir(config.stateDir);
  const today = todayInTimezone(config.timezone);
  const startDate = dateInTimezone(config.timezone, Math.max(0, config.gscDays - 1));

  const gsc = await fetchGscStats(config, startDate, today);
  if (gsc.length === 0) {
    throw new Error(`Search Console sem consultas em ${config.gscSiteUrl} (${startDate}..${today})`);
  }

  const seeds = buildSeeds(config, gsc);
  const ideas = await fetchAdsIdeas(config, seeds);
  if (ideas.length === 0) {
    throw new Error('Keyword Planner retornou zero ideias; verifique auth, developer token e customer ID');
  }

  const historicalKeywords = chooseHistoricalKeywords(config, gsc, ideas);
  const historical = await fetchAdsHistorical(config, historicalKeywords);

  const articles = loadExistingArticles(config.repoDir);
  const history = readHistory(config.stateDir);
  const historyNormalized = new Set(history.map((entry) => normalizeText(entry.query)));
  const existingSlugs = new Set(articles.map((article) => article.slug));

  const candidates: Candidate[] = selectCandidates({
    gsc,
    adsIdeas: ideas,
    adsHistorical: historical,
    articles,
    historyNormalized,
    existingSlugs,
    minMonthlySearches: config.minMonthlySearches,
    minZeroClickImpressions: config.minZeroClickImpressions,
    coverageThreshold: config.coverageThreshold,
    today,
  }).slice(0, 100);

  const queue: KeywordQueue = {
    generatedAt: new Date().toISOString(),
    window: { startDate, endDate: today },
    gsc: { siteUrl: config.gscSiteUrl, rows: gsc.length },
    ads: { ideas: ideas.length, historical: historical.length },
    candidates,
  };

  const target = queuePath(config.stateDir);
  if (options.write !== false) writeJsonAtomic(target, queue);
  return { queue, queuePath: target };
}

function printSummary(queue: KeywordQueue, path: string): void {
  console.log(
    `[research] GSC ${queue.gsc.rows} consultas; Ads ${queue.ads.ideas} ideias e ${queue.ads.historical} métricas históricas; ${queue.candidates.length} candidatos.`
  );
  console.log(`[research] Janela: ${queue.window.startDate} a ${queue.window.endDate}`);
  for (const candidate of queue.candidates.slice(0, 10)) {
    console.log(
      `- score=${candidate.score} volume=${candidate.volume} imp=${candidate.impressions} cliques=${candidate.clicks} pos=${candidate.position.toFixed(1)} :: ${candidate.query}`
    );
  }
  console.log(`[research] Fila gravada em ${path}`);
}

if (import.meta.main) {
  const config = loadConfig();
  runKeywordResearch(config)
    .then(({ queue, queuePath: path }) => printSummary(queue, path))
    .catch(async (error) => {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`[research] erro: ${message}`);
      if (error instanceof GumError) {
        console.error(`[research] stderr: ${error.stderr.slice(0, 1000)}`);
      }
      await notifyAdminAlert(
        {
          source: 'daily-article-research',
          title: 'Falha na pesquisa diária de palavras-chave',
          message,
          details: error instanceof Error ? error.stack : undefined,
        },
        config.alertEndpoint,
        config.alertSecret
      );
      process.exit(1);
    });
}
