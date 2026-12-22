import { describe, expect, it } from 'bun:test';
import { parseFrontmatter, validateArticle, validateGeneratedArticle } from '../shared/article-validation.ts';

const validArticle = `---
title: "Java e Virtual Threads na Prática: Escalabilidade em Backend"
slug: "java-e-virtual-threads-na-pratica"
date: "2026-12-01"
author: "Robson Cassiano"
tags: ["Java", "Virtual Threads"]
summary: "Aplique Virtual Threads no Java 21 para escalar serviços backend com I/O bloqueante, reduzir custo de threads e manter observabilidade em produção."
lang: "pt-BR"
sources: ["https://www.youtube.com/watch?v=vidNew4"]
---

# Java e Virtual Threads na Prática: Escalabilidade em Backend

Virtual Threads permitem executar milhares de tarefas concorrentes sem criar uma thread de sistema operacional para cada requisição. Em serviços que passam a maior parte do tempo esperando banco de dados, filas ou APIs externas, o modelo reduz o consumo de memória e simplifica o código bloqueante que já existe.

## Migração prática

A migração começa pela versão do runtime, pela troca de pools fixos por executores virtuais e pela observabilidade de latência e consumo de CPU. Testes de carga precisam validar o comportamento sob limite de conexões e o efeito de bibliotecas que ainda fazem pinning de threads.`;

describe('article validation', () => {
  it('aceita um artigo gerado completo', () => {
    const result = validateGeneratedArticle(validArticle, { fileName: 'valid.md' });
    expect(result.errors).toEqual([]);
    expect(result.valid).toBe(true);
    expect(result.slug).toBe('java-e-virtual-threads-na-pratica');
  });

  it('detecta frontmatter duplicado e bloco de código sem fechamento', () => {
    const raw = `---
title: "Java e Virtual Threads na Prática: Escalabilidade em Backend"
slug: "java-e-virtual-threads-na-pratica"
date: "2026-12-01"
author: "Robson Cassiano"
tags: ["Java"]
summary: "Aplique Virtual Threads no Java 21 para escalar serviços backend com I/O bloqueante, reduzir custo de threads e manter observabilidade em produção."
---
# Título
---
slug: "outro"
---
\`\`\`bash
echo test
`;
    const errors = validateArticle(raw, { fileName: 'broken.md' }).errors.join('\n');
    expect(errors).toContain('segundo bloco de frontmatter');
    expect(errors).toContain('bloco de código');
  });

  it('rejeita título fora do intervalo, summary curto e placeholder', () => {
    const raw = validArticle
      .replace('Java e Virtual Threads na Prática: Escalabilidade em Backend', 'Título Analítico e Preciso')
      .replace(
        'Aplique Virtual Threads no Java 21 para escalar serviços backend com I/O bloqueante, reduzir custo de threads e manter observabilidade em produção.',
        'Resumo curto.'
      );
    const errors = validateArticle(raw, { fileName: 'bad-meta.md', requireSources: true, strictGeneration: true }).errors.join('\n');
    expect(errors).toContain('title deve ter 50-60 caracteres');
    expect(errors).toContain('summary deve ter 140-160 caracteres');
    expect(errors).toContain('placeholder');
  });

  it('exige fonte externa em artigo gerado', () => {
    const raw = validArticle.replace('sources: ["https://www.youtube.com/watch?v=vidNew4"]\n', '');
    const errors = validateGeneratedArticle(raw, { fileName: 'no-source.md' }).errors.join('\n');
    expect(errors).toContain('fonte externa');
  });

  it('ignora headings dentro de blocos de código', () => {
    const raw = validArticle.replace('## Migração prática', '## Migração prática\n\n```bash\n# comentário falso\n```');
    const result = validateArticle(raw, { fileName: 'fence.md', requireSources: true });
    expect(result.valid).toBe(true);
  });

  it('detecta chave duplicada no frontmatter', () => {
    const raw = validArticle.replace('slug: "java-e-virtual-threads-na-pratica"', 'slug: "java-e-virtual-threads-na-pratica"\nslug: "duplicado"');
    const parsed = parseFrontmatter(raw);
    expect(parsed.errors.join('\n')).toContain('chave duplicada');
  });
});
