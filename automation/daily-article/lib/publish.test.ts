import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadConfig } from '../config.ts';
import type { Candidate } from './keywords.ts';
import {
  autoBranchHasCommits,
  getCurrentBranch,
  publishArticle,
  restoreGeneratedCss,
  returnToMaster,
  syncMaster,
} from './publish.ts';

function git(cwd: string, args: string[]): string {
  const proc = Bun.spawnSync(['git', ...args], { cwd, stdout: 'pipe', stderr: 'pipe', stdin: 'ignore' });
  if (proc.exitCode !== 0) {
    throw new Error('git ' + args.join(' ') + ' falhou: ' + proc.stderr.toString());
  }
  return proc.stdout.toString().trim();
}

const TODAY = '2026-12-24';
const SLUG = 'artigo-de-teste-automacao';

const candidate: Candidate = {
  query: 'artigo de teste automacao',
  normalized: 'artigo teste automacao',
  slugHint: SLUG,
  volume: 1000,
  impressions: 100,
  clicks: 0,
  position: 12,
  pages: [],
  reasons: [],
  score: 1,
} as unknown as Candidate;

let root = '';
let remote = '';
let repo = '';
let binDir = '';
let savedPath = '';
const savedEnv: Record<string, string | undefined> = {};

function commitFile(dir: string, file: string, content: string, message: string): void {
  fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
  fs.writeFileSync(path.join(dir, file), content);
  git(dir, ['add', '-A']);
  git(dir, ['commit', '-m', message]);
}

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'publish-test-'));
  remote = path.join(root, 'remote.git');
  repo = path.join(root, 'repo');
  binDir = path.join(root, 'bin');
  fs.mkdirSync(binDir);
  git(root, ['init', '--bare', '-b', 'master', remote]);

  const seed = path.join(root, 'seed');
  git(root, ['clone', remote, seed]);
  git(seed, ['checkout', '-b', 'master']);
  commitFile(seed, 'content/articles/existente.md', '# existente\n', 'inicial');
  git(seed, ['push', '-u', 'origin', 'master']);
  git(root, ['clone', remote, repo]);

  for (const dir of [seed, repo]) {
    git(dir, ['config', 'user.name', 'Teste']);
    git(dir, ['config', 'user.email', 'teste@example.com']);
  }

  // gh falso: registra a chamada e imprime uma URL de PR.
  fs.writeFileSync(
    path.join(binDir, 'gh'),
    '#!/bin/sh\necho "$@" >> "' + path.join(root, 'gh-calls.txt') + '"\necho "https://github.com/example/repo/pull/1"\n',
    { mode: 0o755 }
  );
  savedPath = process.env.PATH ?? '';
  process.env.PATH = binDir + ':' + savedPath;
  for (const key of ['PUBLISH_MODE', 'GIT_REMOTE', 'GH_BIN']) savedEnv[key] = process.env[key];
  process.env.GIT_REMOTE = 'origin';
  process.env.GH_BIN = 'gh';
  process.env.PUBLISH_MODE = 'pr';
});

afterEach(() => {
  process.env.PATH = savedPath;
  for (const [key, value] of Object.entries(savedEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  fs.rmSync(root, { recursive: true, force: true });
});

function writeNewArticle(): void {
  fs.writeFileSync(path.join(repo, 'content/articles', SLUG + '.md'), '# novo\n');
}

function publish() {
  return publishArticle({
    config: { ...loadConfig(), repoDir: repo },
    slug: SLUG,
    title: 'Artigo de teste',
    candidate,
    today: TODAY,
    validationSummary: 'ok',
  });
}

describe('syncMaster e returnToMaster', () => {
  test('volta de branch automática anterior e avança master até origin/master', () => {
    const other = path.join(root, 'other');
    git(root, ['clone', remote, other]);
    git(other, ['config', 'user.name', 'Teste']);
    git(other, ['config', 'user.email', 'teste@example.com']);
    commitFile(other, 'content/articles/novo-remoto.md', '# remoto\n', 'remoto');
    git(other, ['push', 'origin', 'master']);

    git(repo, ['checkout', '-b', 'content/auto-article-2026-12-23']);
    syncMaster(repo, 'origin');

    expect(getCurrentBranch(repo)).toBe('master');
    expect(git(repo, ['rev-parse', 'HEAD'])).toBe(git(remote, ['rev-parse', 'master']));
    expect(fs.existsSync(path.join(repo, 'content/articles/novo-remoto.md'))).toBe(true);
  });

  test('recusa branch que não é master nem automática', () => {
    git(repo, ['checkout', '-b', 'feature']);
    expect(() => syncMaster(repo, 'origin')).toThrow(/exige master/);
    expect(returnToMaster(repo)).toBe('feature');
  });

  test('não troca de branch com worktree sujo', () => {
    git(repo, ['checkout', '-b', 'content/auto-article-2026-12-23']);
    fs.writeFileSync(path.join(repo, 'sujo.txt'), 'x');
    expect(returnToMaster(repo)).toBe('content/auto-article-2026-12-23');
    expect(() => syncMaster(repo, 'origin')).toThrow(/Worktree sujo/);
  });
});

describe('publishArticle em PUBLISH_MODE=pr', () => {
  test('cria branch, commit, PR e volta para master', async () => {
    writeNewArticle();
    const result = await publish();
    expect(result.mode).toBe('pr');
    expect(result.branch).toBe('content/auto-article-' + TODAY);
    expect(result.url).toBe('https://github.com/example/repo/pull/1');
    expect(getCurrentBranch(repo)).toBe('master');
    expect(git(repo, ['status', '--porcelain'])).toBe('');
    expect(git(remote, ['rev-parse', 'content/auto-article-' + TODAY])).toBe(
      git(repo, ['rev-parse', 'content/auto-article-' + TODAY])
    );
    expect(git(remote, ['rev-parse', 'master'])).toBe(git(repo, ['rev-parse', 'master']));
    expect(fs.readFileSync(path.join(root, 'gh-calls.txt'), 'utf8')).toContain('--head content/auto-article-' + TODAY);
    expect(autoBranchHasCommits(repo, TODAY)).toBe(true);
  });

  test('parte da branch automática do dia anterior sem carregar o artigo dela', async () => {
    git(repo, ['checkout', '-b', 'content/auto-article-2026-12-23']);
    commitFile(repo, 'content/articles/ontem.md', '# ontem\n', 'ontem');
    git(repo, ['checkout', 'master']);
    git(repo, ['checkout', 'content/auto-article-2026-12-23']);

    syncMaster(repo, 'origin');
    writeNewArticle();
    await publish();

    const files = git(repo, ['diff', '--name-only', 'master..content/auto-article-' + TODAY]);
    expect(files).toBe('content/articles/' + SLUG + '.md');
    expect(getCurrentBranch(repo)).toBe('master');
  });

  test('volta para master quando o push falha após o commit', async () => {
    git(repo, ['remote', 'set-url', 'origin', path.join(root, 'inexistente.git')]);
    writeNewArticle();
    await expect(publish()).rejects.toThrow(/comando falhou/);
    expect(getCurrentBranch(repo)).toBe('master');
    expect(autoBranchHasCommits(repo, TODAY)).toBe(true);
  });

  test('remove branch do dia sem commits e reaproveita o nome', async () => {
    git(repo, ['branch', 'content/auto-article-' + TODAY]);
    expect(autoBranchHasCommits(repo, TODAY)).toBe(false);
    writeNewArticle();
    await publish();
    expect(autoBranchHasCommits(repo, TODAY)).toBe(true);
    expect(getCurrentBranch(repo)).toBe('master');
  });

  test('recusa branch do dia que já tem commit', async () => {
    git(repo, ['checkout', '-b', 'content/auto-article-' + TODAY]);
    commitFile(repo, 'content/articles/anterior.md', '# anterior\n', 'anterior');
    git(repo, ['checkout', 'master']);
    writeNewArticle();
    await expect(publish()).rejects.toThrow(/já existe com commits/);
    expect(getCurrentBranch(repo)).toBe('master');
  });
});

describe('publishArticle em PUBLISH_MODE=direct', () => {
  test('faz push em master e permanece em master', async () => {
    process.env.PUBLISH_MODE = 'direct';
    writeNewArticle();
    const result = await publish();
    expect(result.mode).toBe('direct');
    expect(getCurrentBranch(repo)).toBe('master');
    expect(git(remote, ['rev-parse', 'master'])).toBe(git(repo, ['rev-parse', 'master']));
  });
});

describe('restoreGeneratedCss', () => {
  const cssPath = 'src/assets/css/styles.css';

  test('descarta o CSS regenerado pelo build e publica o artigo em PR', async () => {
    commitFile(repo, cssPath, 'css original\n', 'css');
    git(repo, ['push', 'origin', 'master']);
    fs.writeFileSync(path.join(repo, cssPath), 'css original\n.classe-do-artigo{}\n');
    writeNewArticle();

    const result = await publish();

    expect(result.mode).toBe('pr');
    expect(result.files).toEqual(['content/articles/' + SLUG + '.md']);
    const committed = git(repo, ['diff', '--name-only', 'master..content/auto-article-' + TODAY]);
    expect(committed).toBe('content/articles/' + SLUG + '.md');
    expect(fs.readFileSync(path.join(repo, cssPath), 'utf8')).toBe('css original\n');
    expect(getCurrentBranch(repo)).toBe('master');
    expect(git(repo, ['status', '--porcelain'])).toBe('');
  });

  test('continua recusando outros arquivos inesperados', async () => {
    commitFile(repo, cssPath, 'css original\n', 'css');
    fs.writeFileSync(path.join(repo, cssPath), 'css alterado\n');
    fs.writeFileSync(path.join(repo, 'inesperado.txt'), 'x');
    writeNewArticle();

    await expect(publish()).rejects.toThrow(/inesperado\.txt/);
    expect(fs.readFileSync(path.join(repo, cssPath), 'utf8')).toBe('css original\n');
  });

  test('não mexe no CSS quando ele não é rastreado', () => {
    fs.mkdirSync(path.join(repo, 'src/assets/css'), { recursive: true });
    fs.writeFileSync(path.join(repo, cssPath), 'css solto\n');
    restoreGeneratedCss(repo);
    expect(fs.readFileSync(path.join(repo, cssPath), 'utf8')).toBe('css solto\n');
  });
});
