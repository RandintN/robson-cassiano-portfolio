import { notifyAlert } from './lib/alert.js';

const stages = [
  { name: 'CSS', command: ['bun', 'run', 'build:css'] },
  { name: 'sincronização de conteúdo', command: ['bun', 'scripts/sync-content.js'] },
  { name: 'geração de imagens OG', command: ['bun', 'scripts/generate-og-images.js'] },
  { name: 'build Angular', command: ['bunx', 'ng', 'build'] },
  { name: 'build do funil', command: ['bunx', 'ng', 'build', 'funnel'] },
  { name: 'geração estática', command: ['bun', 'scripts/generate-static-articles.js'] },
  { name: 'PostHog', command: ['bun', 'scripts/inject-posthog.js'] },
  { name: 'validação estática', command: ['bun', 'scripts/validate-static-output.js'] },
  { name: 'validação de links internos', command: ['bun', 'scripts/check-links.js'] },
  { name: 'orçamento de assets', command: ['bun', 'scripts/check-assets-budget.js'] },
];

const env = {
  ...process.env,
  PORTFOLIO_BUILD_WRAPPER: '1',
};

for (const stage of stages) {
  console.log(`\n[build] ${stage.name}: ${stage.command.join(' ')}`);
  const proc = Bun.spawn(stage.command, {
    stdout: 'inherit',
    stderr: 'inherit',
    stdin: 'inherit',
    env,
  });
  const exitCode = await proc.exited;

  if (exitCode !== 0) {
    console.error(`\n[build] Falhou em "${stage.name}" (código ${exitCode}).`);
    await notifyAlert({
      source: 'cloudflare-pages-build',
      title: `Build falhou: ${stage.name}`,
      message: `A etapa "${stage.name}" terminou com código de saída ${exitCode}.`,
      details: {
        stage: stage.name,
        command: stage.command.join(' '),
        exitCode,
        commit: process.env.CF_PAGES_COMMIT_SHA || process.env.GITHUB_SHA || null,
        branch: process.env.CF_PAGES_BRANCH || process.env.GITHUB_REF_NAME || null,
        url: process.env.CF_PAGES_URL || process.env.DEPLOY_URL || null,
      },
    });
    process.exit(exitCode);
  }
}

console.log('\n[build] Build concluído com todas as validações.');
