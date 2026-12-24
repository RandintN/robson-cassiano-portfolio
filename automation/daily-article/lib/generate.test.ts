import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { validateArticleMarkdown } from './generate.ts';

const SLUG = 'java-virtual-threads-pratica';
const TODAY = '2026-12-24';
const TITLE = 'Java e Virtual Threads na Prática: Escalabilidade em Backend';
const SUMMARY =
  'Aplique Virtual Threads no Java 21 para escalar serviços backend com I/O bloqueante, reduzir custo de threads e manter observabilidade em produção.';

let repoDir = '';

function makeBody(): string {
  const paragraph =
    'Virtual threads simplificam o atendimento concorrente em serviços backend com Java moderno, reduzem o consumo de memória e mantêm a observabilidade prática em produção.';
  const lines = [
    `# ${TITLE}`,
    '',
    paragraph,
    '',
    '## Migração prática',
    '',
    'Comece migrando o executor fixo para executores virtuais e valide latência, consumo de CPU e conexões de banco sob carga.',
    '',
    `Veja também [Entrevista Java](/artigos/entrevista-java-senior/) e [Otimização com OpenTelemetry](/artigos/otimizacao-com-open-telemetry-e-grafana/).`,
    '',
  ];
  for (let index = 0; index < 75; index += 1) {
    lines.push(`### Bloco ${index + 1}`, '', paragraph, '');
  }
  return lines.join('\n');
}

function makeMarkdown(overrides: Record<string, string> = {}): string {
  const title = overrides.title ?? TITLE;
  const summary = overrides.summary ?? SUMMARY;
  const date = overrides.date ?? TODAY;
  const slug = overrides.slug ?? SLUG;
  const body = overrides.body ?? makeBody();
  const sources = overrides.sources ?? '["https://docs.oracle.com/en/java/javase/21/core/virtual-threads.html"]';
  return `---
title: "${title}"
slug: "${slug}"
date: "${date}"
author: "Robson Cassiano"
category: "Carreira & Engenharia"
readTime: "9 min de leitura"
tags: ["Java", "Virtual Threads", "Backend", "Concorrência"]
summary: "${summary}"
coverImage: "assets/images/robson-cassiano-mentor.jpg"
canonicalUrl: "https://eu.robsoncassiano.software/artigos/${slug}/"
preSoldTarget: "mentoria"
lang: "pt-BR"
sources: ${sources}
---

${body}`;
}

const options = () => ({
  slug: SLUG,
  today: TODAY,
  existingSlugs: new Set(['entrevista-java-senior', 'otimizacao-com-open-telemetry-e-grafana']),
  repoDir,
  minWords: 1200,
  minInternalLinks: 2,
});

beforeAll(() => {
  repoDir = fs.mkdtempSync(path.join(os.tmpdir(), 'daily-article-test-'));
  const dir = path.join(repoDir, 'src', 'assets', 'images');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'robson-cassiano-mentor.jpg'), '');
});

afterAll(() => {
  fs.rmSync(repoDir, { recursive: true, force: true });
});

describe('generated article validation', () => {
  it('aceita artigo completo com links internos e fontes', () => {
    const result = validateArticleMarkdown(makeMarkdown(), options());
    expect(result.errors).toEqual([]);
    expect(result.wordCount).toBeGreaterThanOrEqual(1200);
  });

  it('rejeita travessão, palavra proibida e placeholder', () => {
    const withDash = makeMarkdown({ body: makeBody().replace('Virtual threads', 'Virtual threads \u2014') });
    expect(validateArticleMarkdown(withDash, options()).errors.join('\n')).toContain('travessão');

    const withBanned = makeMarkdown({ body: makeBody().replace('serviços backend', 'serviços com coaching backend') });
    expect(validateArticleMarkdown(withBanned, options()).errors.join('\n')).toContain('palavra proibida');

    const withPlaceholder = makeMarkdown({
      body: makeBody().replace('Migração prática', 'Migração prática [[DADO REAL: x]]'),
    });
    expect(validateArticleMarkdown(withPlaceholder, options()).errors.join('\n')).toContain('placeholder');
  });

  it('rejeita link interno inexistente, data errada e corpo curto', () => {
    const badLink = makeMarkdown({
      body: makeBody().replace('/artigos/entrevista-java-senior/', '/artigos/slug-inexistente/'),
    });
    expect(validateArticleMarkdown(badLink, options()).errors.join('\n')).toContain(
      'slug inexistente'
    );

    const badDate = makeMarkdown({ date: '2020-01-01' });
    expect(validateArticleMarkdown(badDate, options()).errors.join('\n')).toContain('date deve ser');

    const shortBody = makeMarkdown({
      body: `# ${TITLE}\n\nTexto curto com [um link](/artigos/entrevista-java-senior/) e [outro](/artigos/otimizacao-com-open-telemetry-e-grafana/).`,
    });
    expect(validateArticleMarkdown(shortBody, options()).errors.join('\n')).toContain('palavras');
  });

  it('rejeita título e summary fora do intervalo', () => {
    const badTitle = makeMarkdown({ title: 'Título curto demais' });
    expect(validateArticleMarkdown(badTitle, options()).errors.join('\n')).toContain(
      'title deve ter 50-60'
    );

    const badSummary = makeMarkdown({ summary: 'Resumo curto.' });
    expect(validateArticleMarkdown(badSummary, options()).errors.join('\n')).toContain(
      'summary deve ter 140-160'
    );
  });
});
