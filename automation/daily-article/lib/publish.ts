import type { AppConfig } from '../config.ts';
import type { Candidate } from './keywords.ts';

export interface PublishInput {
  config: AppConfig;
  slug: string;
  title: string;
  candidate: Candidate;
  today: string;
  validationSummary: string;
}

export interface PublishResult {
  mode: 'pr' | 'direct';
  branch?: string;
  url?: string;
  commit: string;
  files: string[];
}

function runCommand(
  args: string[],
  cwd: string,
  allowFailure = false
): { exitCode: number; stdout: string; stderr: string } {
  const proc = Bun.spawnSync(args, {
    cwd,
    stdout: 'pipe',
    stderr: 'pipe',
    stdin: 'ignore',
    env: process.env,
  });
  const result = {
    exitCode: proc.exitCode,
    stdout: proc.stdout.toString().trim(),
    stderr: proc.stderr.toString().trim(),
  };
  if (!allowFailure && result.exitCode !== 0) {
    throw new Error(
      `comando falhou (${result.exitCode}): ${args.join(' ')}\n${result.stderr || result.stdout}`
    );
  }
  return result;
}

export function gitStatusLines(repoDir: string): string[] {
  const proc = Bun.spawnSync(['git', 'status', '--porcelain=v1', '--untracked-files=all'], {
    cwd: repoDir,
    stdout: 'pipe',
    stderr: 'pipe',
    stdin: 'ignore',
    env: process.env,
  });
  if (proc.exitCode !== 0) {
    throw new Error(`git status falhou: ${proc.stderr.toString().trim()}`);
  }
  return proc.stdout
    .toString()
    .split('\n')
    .filter((line) => line.trim().length > 0);
}

export function getCurrentBranch(repoDir: string): string {
  return runCommand(['git', 'rev-parse', '--abbrev-ref', 'HEAD'], repoDir).stdout;
}

/**
 * Volta o clone para master quando estiver em uma branch de artigo automático
 * e o worktree estiver limpo. Retorna a branch final.
 */
export function returnToMaster(repoDir: string): string {
  const branch = getCurrentBranch(repoDir);
  if (branch === 'master') return branch;
  if (!branch.startsWith('content/auto-article-')) return branch;
  if (gitStatusLines(repoDir).length > 0) return branch;
  runCommand(['git', 'checkout', 'master'], repoDir);
  return 'master';
}

/**
 * Coloca o clone em master atualizado com <remote>/master antes de gerar o artigo.
 * Aceita master ou uma branch content/auto-article-* anterior como ponto de partida.
 */
export function syncMaster(repoDir: string, remote: string): void {
  ensureCleanWorktree(repoDir);
  const branch = getCurrentBranch(repoDir);
  if (branch !== 'master') {
    if (!branch.startsWith('content/auto-article-')) {
      throw new Error('Checkout em ' + branch + '; a rotina exige master ou uma branch content/auto-article-*');
    }
    runCommand(['git', 'checkout', 'master'], repoDir);
  }
  runCommand(['git', 'fetch', remote, 'master'], repoDir);
  runCommand(['git', 'merge', '--ff-only', remote + '/master'], repoDir);
}

/** Verdadeiro quando a branch do dia já tem commit à frente de master. */
export function autoBranchHasCommits(repoDir: string, today: string): boolean {
  const branch = 'content/auto-article-' + today;
  const exists = runCommand(['git', 'rev-parse', '--verify', '--quiet', 'refs/heads/' + branch], repoDir, true);
  if (exists.exitCode !== 0) return false;
  const count = runCommand(['git', 'rev-list', '--count', 'master..' + branch], repoDir).stdout;
  return Number(count) > 0;
}

const GENERATED_CSS_PATH = 'src/assets/css/styles.css';

/**
 * Descarta alterações do CSS gerado pelo build do Tailwind antes da checagem
 * de arquivos permitidos. Não mexe no arquivo quando ele não é rastreado.
 */
export function restoreGeneratedCss(repoDir: string): void {
  const tracked = runCommand(['git', 'ls-files', '--', GENERATED_CSS_PATH], repoDir, true);
  if (tracked.exitCode !== 0 || tracked.stdout.length === 0) return;
  const restore = runCommand(['git', 'restore', '--', GENERATED_CSS_PATH], repoDir, true);
  if (restore.exitCode !== 0) {
    console.warn('[daily] aviso: falha ao restaurar ' + GENERATED_CSS_PATH + ' após o build');
  }
}

export function ensureCleanWorktree(repoDir: string): void {
  const lines = gitStatusLines(repoDir);
  if (lines.length > 0) {
    throw new Error(`Worktree sujo, abortando para não misturar mudanças:\n${lines.join('\n')}`);
  }
}

const ALLOWED_CHANGE_PREFIXES = [
  'content/articles/',
  'src/assets/content/',
];

const ALLOWED_CHANGE_EXACT = new Set([
  'sitemap.xml',
  'index.md',
  'index-en.md',
  'llms.txt',
  'llms-full.txt',
]);

function parsePorcelainPath(line: string): string {
  let value = line.slice(3).trim();
  if (value.includes(' -> ')) value = value.split(' -> ').pop()!.trim();
  if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1);
  return value;
}

export async function publishArticle(input: PublishInput): Promise<PublishResult> {
  const { config, slug, title, candidate, today, validationSummary } = input;
  const repoDir = config.repoDir;
  // O build regenera o CSS do Tailwind; classes citadas no markdown do artigo
  // entram no arquivo gerado e não fazem parte do conteúdo publicado.
  restoreGeneratedCss(repoDir);

  const statusLines = gitStatusLines(repoDir);
  if (statusLines.length === 0) {
    throw new Error('Nenhuma alteração encontrada para publicar');
  }

  const allowedChanged = (file: string) =>
    ALLOWED_CHANGE_EXACT.has(file) ||
    ALLOWED_CHANGE_PREFIXES.some((prefix) => file.startsWith(prefix)) ||
    file === `content/articles/${slug}.md` ||
    file === `src/assets/images/og/${slug}.jpg`;

  const files = statusLines.map(parsePorcelainPath);
  for (const file of files) {
    if (!allowedChanged(file)) {
      throw new Error(`Arquivo inesperado alterado durante a geração: ${file}`);
    }
  }
  if (!files.includes(`content/articles/${slug}.md`)) {
    throw new Error(`Artigo novo não encontrado em content/articles/${slug}.md`);
  }

  const currentBranch = runCommand(['git', 'rev-parse', '--abbrev-ref', 'HEAD'], repoDir).stdout;
  if (config.publishMode === 'direct' && currentBranch !== 'master') {
    throw new Error(`PUBLISH_MODE=direct exige checkout em master; atual: ${currentBranch}`);
  }

  const branch = config.publishMode === 'pr' ? `content/auto-article-${today}` : 'master';
  if (config.publishMode === 'pr') {
    if (getCurrentBranch(repoDir) !== 'master') {
      throw new Error(`PUBLISH_MODE=pr exige partir de master; atual: ${getCurrentBranch(repoDir)}`);
    }
    const exists = runCommand(['git', 'rev-parse', '--verify', '--quiet', `refs/heads/${branch}`], repoDir, true);
    if (exists.exitCode === 0) {
      if (autoBranchHasCommits(repoDir, today)) {
        throw new Error(`Branch ${branch} já existe com commits; remova antes de reexecutar`);
      }
      runCommand(['git', 'branch', '-D', branch], repoDir);
    }
    runCommand(['git', 'checkout', '-b', branch], repoDir);
  }

  runCommand(['git', 'add', '-A'], repoDir);
  const staged = runCommand(['git', 'diff', '--cached', '--name-only'], repoDir)
    .stdout.split('\n')
    .filter(Boolean);
  for (const file of staged) {
    if (!allowedChanged(file)) {
      runCommand(['git', 'reset'], repoDir, true);
      throw new Error(`Arquivo fora da lista permitida ficou staged: ${file}`);
    }
  }

  runCommand(['git', 'commit', '-m', `content(auto): ${title}`], repoDir);
  const commit = runCommand(['git', 'rev-parse', '--short', 'HEAD'], repoDir).stdout;

  if (config.publishMode === 'pr') {
    try {
      return publishPullRequest({ config, slug, title, candidate, today, validationSummary, branch, commit, staged });
    } finally {
      returnToMaster(repoDir);
    }
  }

  runCommand(['git', 'push', config.gitRemote, 'master'], repoDir);
  return { mode: 'direct', branch: 'master', commit, files: staged };
}

function publishPullRequest(
  input: PublishInput & { branch: string; commit: string; staged: string[] }
): PublishResult {
  const { config, slug, title, candidate, today, validationSummary, branch, commit, staged } = input;
  const repoDir = config.repoDir;
  {
    runCommand(['git', 'push', '-u', config.gitRemote, branch], repoDir);
    const prBody = [
      '## Artigo automático',
      '',
      `- Consulta alvo: ${candidate.query}`,
      `- Volume mensal médio: ${candidate.volume}`,
      `- Search Console: ${candidate.impressions} impressões, ${candidate.clicks} cliques, posição ${candidate.position.toFixed(1)}`,
      `- Pontuação: ${candidate.score}`,
      `- Slug: ${slug}`,
      `- Data: ${today}`,
      '',
      '## Validação',
      '',
      validationSummary,
      '',
      'Revise copy, fontes e dados proprietários antes do merge.',
    ].join('\n');
    const pr = runCommand(
      [
        config.ghBin,
        'pr',
        'create',
        '--base',
        'master',
        '--head',
        branch,
        '--title',
        `content(auto): ${title}`,
        '--body',
        prBody,
      ],
      repoDir
    );
    return { mode: 'pr', branch, url: pr.stdout.split('\n').pop()?.trim(), commit, files: staged };
  }
}
