import os from 'node:os';
import path from 'node:path';

export type PublishMode = 'pr' | 'direct';
export type GeneratorMode = 'auto' | 'worker' | 'gemini';

export interface AppConfig {
  repoDir: string;
  stateDir: string;
  gumBin: string;
  gscProfile: string;
  adsProfile: string;
  gscSiteUrl: string;
  gscDays: number;
  adsCustomerId: string;
  adsGeo: string[];
  adsLanguage: string;
  minMonthlySearches: number;
  minZeroClickImpressions: number;
  coverageThreshold: number;
  minWords: number;
  minInternalLinks: number;
  maxSeedKeywords: number;
  seedBatchSize: number;
  maxHistoricalCandidates: number;
  queueMaxAgeDays: number;
  publishMode: PublishMode;
  generator: GeneratorMode;
  workerUrl: string;
  adminSecret: string;
  geminiApiKey: string;
  geminiModel: string;
  verifySources: boolean;
  maxGenerationAttempts: number;
  alertSecret: string;
  alertEndpoint: string;
  gitRemote: string;
  ghBin: string;
  bunBin: string;
  timezone: string;
}

const DEFAULT_WORKER_URL = 'https://robson-cassiano-cron-publisher.robson-cassiano.workers.dev';
const DEFAULT_ALERT_ENDPOINT = `${DEFAULT_WORKER_URL}/api/alert`;

function envString(name: string, fallback: string): string {
  const value = process.env[name];
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

function envNumber(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function envBool(name: string, fallback: boolean): boolean {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') return fallback;
  return !['0', 'false', 'no', 'off'].includes(raw.trim().toLowerCase());
}

export function loadConfig(): AppConfig {
  const repoDir = path.resolve(
    envString('PORTFOLIO_REPO_DIR', path.resolve(import.meta.dirname, '../..'))
  );
  const publishMode = envString('PUBLISH_MODE', 'pr') === 'direct' ? 'direct' : 'pr';
  const generatorRaw = envString('ARTICLE_GENERATOR', 'auto');
  const generator: GeneratorMode =
    generatorRaw === 'worker' || generatorRaw === 'gemini' ? generatorRaw : 'auto';

  return {
    repoDir,
    stateDir: path.resolve(
      envString('STATE_DIR', path.join(os.homedir(), '.local', 'state', 'portfolio-articles'))
    ),
    gumBin: envString('GUM_BIN', 'ehmo-gum'),
    gscProfile: envString('GUM_PROFILE_GSC', 'default'),
    adsProfile: envString('GUM_PROFILE_ADS', 'ads'),
    gscSiteUrl: envString('GSC_SITE_URL', 'sc-domain:robsoncassiano.software'),
    gscDays: envNumber('GSC_DAYS', 28),
    adsCustomerId: envString('ADS_CUSTOMER_ID', '8572982537'),
    adsGeo: envString('ADS_GEO_TARGET_CONSTANTS', '2076')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean),
    adsLanguage: envString('ADS_LANGUAGE', '1014'),
    minMonthlySearches: envNumber('MIN_MONTHLY_SEARCHES', 300),
    minZeroClickImpressions: envNumber('MIN_ZERO_CLICK_IMPRESSIONS', 30),
    coverageThreshold: envNumber('COVERAGE_THRESHOLD', 0.6),
    minWords: envNumber('MIN_WORDS', 1200),
    minInternalLinks: envNumber('MIN_INTERNAL_LINKS', 2),
    maxSeedKeywords: envNumber('MAX_SEED_KEYWORDS', 20),
    seedBatchSize: envNumber('SEED_BATCH_SIZE', 10),
    maxHistoricalCandidates: envNumber('MAX_HISTORICAL_CANDIDATES', 30),
    queueMaxAgeDays: envNumber('QUEUE_MAX_AGE_DAYS', 7),
    publishMode,
    generator,
    workerUrl: envString('WORKER_BASE_URL', DEFAULT_WORKER_URL).replace(/\/+$/, ''),
    adminSecret: envString('ADMIN_SECRET', ''),
    geminiApiKey: envString('GEMINI_API_KEY', ''),
    geminiModel: envString('GEMINI_MODEL', 'gemini-3.8-flash'),
    verifySources: envBool('VERIFY_SOURCE_URLS', true),
    maxGenerationAttempts: envNumber('MAX_GENERATION_ATTEMPTS', 3),
    alertSecret: envString('ALERT_SECRET', envString('ADMIN_SECRET', envString('CRON_SECRET', ''))),
    alertEndpoint: envString('PORTFOLIO_ALERT_ENDPOINT', DEFAULT_ALERT_ENDPOINT),
    gitRemote: envString('GIT_REMOTE', 'origin'),
    ghBin: envString('GH_BIN', 'gh'),
    bunBin: envString('BUN_BIN', 'bun'),
    timezone: envString('TIMEZONE', 'America/Sao_Paulo'),
  };
}

export function dateInTimezone(timeZone: string, daysOffset = 0, now = new Date()): string {
  const target = new Date(now.getTime() - daysOffset * 86_400_000);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(target);
  const value = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return `${value('year')}-${value('month')}-${value('day')}`;
}

export function todayInTimezone(timeZone: string, now = new Date()): string {
  return dateInTimezone(timeZone, 0, now);
}
