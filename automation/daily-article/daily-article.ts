import fs from 'node:fs';
import path from 'node:path';
import { loadConfig, todayInTimezone, type AppConfig } from './config.ts';
import { runKeywordResearch } from './keyword-research.ts';
import {
  coverageScore,
  normalizeText,
  type ArticleDoc,
  type Candidate,
  type KeywordQueue,
} from './lib/keywords.ts';
import {
  findTodayArticles,
  loadExistingArticles,
} from './lib/articles.ts';
import {
  ArticleValidationError,
  generateArticleForCandidate,
  type GeneratedArticle,
} from './lib/generate.ts';
import {
  autoBranchHasCommits,
  ensureCleanWorktree,
  publishArticle,
  returnToMaster,
  syncMaster,
} from './lib/publish.ts';
import {
  acquireLock,
  appendHistory,
  ensureDir,
  queuePath,
  readHistory,
  readJsonFile,
  writeJsonAtomic,
} from './lib/state.ts';
import { notifyAdminAlert } from './lib/alert.ts';

function printHelp(): void {
  console.log(`Uso: bun run automation/daily-article/daily-article.ts [opções]

Opções:
  --dry-run    gera e valida o artigo, mas grava rascunho no STATE_DIR sem alterar o repo
  --refresh    força nova pesquisa de palavras-chave antes de escolher o candidato
  --help       mostra esta ajuda

Variáveis principais: PUBLISH_MODE=pr|direct, STATE_DIR, GUM_BIN, ARTICLE_GENERATOR.`);
}

function queueIsStale(queue: KeywordQueue, config: AppConfig): boolean {
  const generatedAt = Date.parse(queue.generatedAt);
  if (!Number.isFinite(generatedAt)) return true;
  return Date.now() - generatedAt > config.queueMaxAgeDays * 86_400_000;
}

function pickCandidate(
  queue: KeywordQueue,
  historyNormalized: Set<string>,
  existingSlugs: Set<string>,
  articles: ArticleDoc[],
  config: AppConfig
): Candidate | null {
  for (const candidate of queue.candidates) {
    if (historyNormalized.has(candidate.normalized)) continue;
    if (existingSlugs.has(candidate.slugHint)) continue;
    if (coverageScore(candidate.query, articles).score >= config.coverageThreshold) continue;
    return candidate;
  }
  return null;
}

async function runBunStep(
  config: AppConfig,
  args: string[]
): Promise<{ ok: boolean; output: string }> {
  const proc = Bun.spawn([config.bunBin, ...args], {
    cwd: config.repoDir,
    stdout: 'pipe',
    stderr: 'pipe',
    stdin: 'ignore',
    env: { ...process.env, PORTFOLIO_BUILD_WRAPPER: '1' },
  });
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    proc.kill();
  }, 900_000);
  const [exitCode, stdout, stderr] = await Promise.all([
    proc.exited,
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
  ]).finally(() => clearTimeout(timer));
  const output = `${stdout}\n${stderr}`.trim();
  return { ok: exitCode === 0 && !timedOut, output };
}

async function runBuild(config: AppConfig): Promise<{ ok: boolean; output: string }> {
  const stages = [
    ['run', 'sync'],
    ['run', 'og:images'],
    ['run', 'build'],
  ];
  let combined = '';
  for (const args of stages) {
    const result = await runBunStep(config, args);
    combined += `\n$ ${config.bunBin} ${args.join(' ')}\n${result.output}`;
    if (!result.ok) return { ok: false, output: combined.trim() };
  }
  return { ok: true, output: combined.trim() };
}

function restoreStaleOgImages(repoDir: string): void {
  const result = Bun.spawnSync(['git', 'restore', '--', 'src/assets/images/og'], {
    cwd: repoDir,
    stdout: 'pipe',
    stderr: 'pipe',
  });
  if (result.exitCode !== 0) {
    console.warn('[daily] aviso: falha ao restaurar OG images existentes após o build');
  }
}

function cleanupFailedBuild(repoDir: string, slug: string): void {
  const articlePath = path.join(repoDir, 'content', 'articles', `${slug}.md`);
  fs.rmSync(articlePath, { force: true });
  const ogPath = path.join(repoDir, 'src', 'assets', 'images', 'og', `${slug}.jpg`);
  if (fs.existsSync(ogPath)) fs.rmSync(ogPath, { force: true });
  const restore = Bun.spawnSync(['git', 'restore', '--', '.'], {
    cwd: repoDir,
    stdout: 'pipe',
    stderr: 'pipe',
  });
  if (restore.exitCode !== 0) {
    console.warn('[daily] aviso: git restore falhou após build reprovado');
  }
}

async function main(): Promise<void> {
  const args = new Set(process.argv.slice(2));
  if (args.has('--help') || args.has('-h')) {
    printHelp();
    return;
  }
  const dryRun = args.has('--dry-run');
  const forceRefresh = args.has('--refresh');
  const config = loadConfig();
  ensureDir(config.stateDir);
  const today = todayInTimezone(config.timezone);

  const release = acquireLock(config.stateDir);
  try {
    if (!dryRun) {
      ensureCleanWorktree(config.repoDir);
      returnToMaster(config.repoDir);
    }

    let articles = loadExistingArticles(config.repoDir);
    const todayArticles = findTodayArticles(articles, today);
    if (todayArticles.length > 0) {
      console.log(`[daily] já existe artigo com data ${today}: ${todayArticles[0].slug}`);
      return;
    }

    const history = readHistory(config.stateDir);
    if (history.some((entry) => entry.date === today)) {
      console.log(`[daily] histórico já registra execução em ${today}; nada a fazer`);
      return;
    }

    if (!dryRun && autoBranchHasCommits(config.repoDir, today)) {
      console.log(`[daily] branch content/auto-article-${today} já tem commit; nada a fazer`);
      return;
    }

    if (!dryRun) {
      syncMaster(config.repoDir, config.gitRemote);
      console.log(`[daily] master atualizado com ${config.gitRemote}/master`);
      articles = loadExistingArticles(config.repoDir);
    }

    const historyNormalized = new Set(history.map((entry) => normalizeText(entry.query)));
    const existingSlugs = new Set(articles.map((article) => article.slug));

    let queue = readJsonFile<KeywordQueue | null>(queuePath(config.stateDir), null);
    let refreshed = false;
    if (forceRefresh || !queue || !Array.isArray(queue.candidates) || queueIsStale(queue, config)) {
      queue = (await runKeywordResearch(config)).queue;
      refreshed = true;
    }

    let candidate = pickCandidate(queue, historyNormalized, existingSlugs, articles, config);
    if (!candidate && !refreshed) {
      queue = (await runKeywordResearch(config)).queue;
      refreshed = true;
      candidate = pickCandidate(queue, historyNormalized, existingSlugs, articles, config);
    }
    if (!candidate) {
      throw new Error('Nenhum candidato qualificado não atendido encontrado na fila');
    }

    console.log(
      `[daily] candidato=${candidate.query} slug=${candidate.slugHint} volume=${candidate.volume} imp=${candidate.impressions} cliques=${candidate.clicks} pos=${candidate.position.toFixed(1)} score=${candidate.score}`
    );

    if (!dryRun) ensureCleanWorktree(config.repoDir);

    let generated: GeneratedArticle;
    try {
      generated = await generateArticleForCandidate(config, candidate, articles, today);
    } catch (error) {
      if (error instanceof ArticleValidationError) {
        const rejectedDir = path.join(config.stateDir, 'rejected');
        ensureDir(rejectedDir);
        writeJsonAtomic(path.join(rejectedDir, `${today}-${candidate.slugHint}.json`), {
          date: today,
          query: candidate.query,
          errors: error.errors,
          markdown: error.markdown,
        });
      }
      throw error;
    }

    const { markdown, validation } = generated;
    console.log(`[daily] artigo validado: ${validation.wordCount} palavras`);

    if (dryRun) {
      const draftsDir = path.join(config.stateDir, 'drafts');
      ensureDir(draftsDir);
      const draftPath = path.join(draftsDir, `${today}-${candidate.slugHint}.md`);
      fs.writeFileSync(draftPath, markdown, 'utf8');
      console.log(`[daily] dry-run: rascunho salvo em ${draftPath}`);
      return;
    }

    const articlePath = path.join(config.repoDir, 'content', 'articles', `${candidate.slugHint}.md`);
    if (fs.existsSync(articlePath)) {
      throw new Error(`Artigo já existe em ${articlePath}`);
    }
    writeJsonAtomic(path.join(config.stateDir, 'candidate-pending.json'), {
      date: today,
      candidate,
    });
    fs.writeFileSync(articlePath, markdown, 'utf8');

    const build = await runBuild(config);
    if (!build.ok) {
      console.error(`[daily] build reprovado:\n${build.output.slice(-3000)}`);
      cleanupFailedBuild(config.repoDir, candidate.slugHint);
      throw new Error(`bun run build falhou para ${candidate.slugHint}`);
    }
    restoreStaleOgImages(config.repoDir);
    console.log('[daily] build concluído com validação');

    const title =
      typeof validation.meta.title === 'string' && validation.meta.title.trim()
        ? validation.meta.title.trim()
        : candidate.slugHint;
    const result = await publishArticle({
      config,
      slug: candidate.slugHint,
      title,
      candidate,
      today,
      validationSummary: `bun run build concluído com ${validation.wordCount} palavras e validação estática OK.`,
    });

    const remaining = queue.candidates.filter((item) => item.normalized !== candidate.normalized);
    writeJsonAtomic(queuePath(config.stateDir), { ...queue, candidates: remaining });
    appendHistory(config.stateDir, {
      date: today,
      query: candidate.query,
      normalized: candidate.normalized,
      slug: candidate.slugHint,
      status: result.mode === 'pr' ? 'pr_open' : 'published',
      url: result.url,
      branch: result.branch,
      commit: result.commit,
    });
    writeJsonAtomic(path.join(config.stateDir, 'last-run.json'), {
      date: today,
      status: 'ok',
      query: candidate.query,
      slug: candidate.slugHint,
      mode: result.mode,
      branch: result.branch,
      url: result.url,
      commit: result.commit,
      files: result.files,
      finishedAt: new Date().toISOString(),
    });
    fs.rmSync(path.join(config.stateDir, 'candidate-pending.json'), { force: true });

    console.log(
      `[daily] publicado (${result.mode}): ${result.url ?? result.branch} commit=${result.commit}`
    );
  } finally {
    if (!dryRun) {
      try {
        const branch = returnToMaster(config.repoDir);
        if (branch !== 'master') console.warn('[daily] aviso: clone permanece em ' + branch);
      } catch (error) {
        console.warn('[daily] aviso: falha ao voltar para master: ' + (error instanceof Error ? error.message : String(error)));
      }
    }
    release();
  }
}

main().catch(async (error) => {
  const config = loadConfig();
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[daily] erro: ${message}`);
  try {
    writeJsonAtomic(path.join(config.stateDir, 'last-run.json'), {
      date: todayInTimezone(config.timezone),
      status: 'error',
      error: message,
      stack: error instanceof Error ? error.stack : undefined,
      finishedAt: new Date().toISOString(),
    });
  } catch {
    // ignore state write failure during error handling
  }
  await notifyAdminAlert(
    {
      source: 'daily-article',
      title: 'Falha na rotina diária de artigo',
      message,
      details: error instanceof Error ? error.stack : undefined,
    },
    config.alertEndpoint,
    config.alertSecret
  );
  process.exit(1);
});
