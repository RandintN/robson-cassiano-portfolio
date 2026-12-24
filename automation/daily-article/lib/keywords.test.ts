import { describe, expect, it } from 'bun:test';
import {
  aggregateGscRows,
  coverageScore,
  isBrandedQuery,
  normalizeText,
  selectCandidates,
  slugifyQuery,
  tokenize,
  type ArticleDoc,
  type GscQueryStats,
} from './keywords.ts';

function makeArticle(
  slug: string,
  title: string,
  tags: string[],
  body: string,
  category = 'Carreira & Engenharia'
): ArticleDoc {
  const metadataTokens = new Set(tokenize([slug, title, tags.join(' ')].join(' ')));
  const allTokens = new Set(metadataTokens);
  for (const token of tokenize(body)) allTokens.add(token);
  return {
    slug,
    title,
    summary: title,
    tags,
    category,
    date: '2026-12-01',
    body,
    metadataTokens,
    allTokens,
  };
}

describe('keyword normalization and coverage', () => {
  it('normaliza acentos, pontuação e stopwords', () => {
    expect(normalizeText('  Entrevista Técnica: Guia Prático! ')).toBe('entrevista tecnica guia pratico');
    expect(tokenize('como passar na entrevista técnica de Java')).toEqual([
      'passar',
      'entrevista',
      'tecnica',
      'java',
    ]);
  });

  it('identifica consultas de marca', () => {
    expect(isBrandedQuery('robson cassiano salario')).toBe(true);
    expect(isBrandedQuery('Simple Software vagas')).toBe(true);
    expect(isBrandedQuery('salario engenheiro de software')).toBe(false);
  });

  it('calcula cobertura contra artigos existentes', () => {
    const article = makeArticle(
      'entrevista-java-senior',
      'Entrevista Java Sênior',
      ['Java', 'Entrevista'],
      'Guia prático de entrevista técnica para vagas sêniores de Java backend.'
    );
    const covered = coverageScore('entrevista java senior', [article]);
    expect(covered.score).toBe(1);
    expect(covered.slug).toBe('entrevista-java-senior');

    const uncovered = coverageScore('curriculo ats', [article]);
    expect(uncovered.score).toBe(0);
  });

  it('agrega linhas do Search Console por consulta', () => {
    const rows = [
      { keys: ['salario dev', 'https://site/a'], clicks: 1, impressions: 10, ctr: 0.1, position: 4 },
      { keys: ['salario dev', 'https://site/b'], clicks: 0, impressions: 30, ctr: 0, position: 8 },
    ];
    const result = aggregateGscRows(rows);
    expect(result).toHaveLength(1);
    expect(result[0].impressions).toBe(40);
    expect(result[0].clicks).toBe(1);
    expect(result[0].ctr).toBeCloseTo(0.025, 4);
    expect(result[0].position).toBeCloseTo(7, 4);
    expect(result[0].pages).toEqual(['https://site/a', 'https://site/b']);
  });

  it('gera slug estável com colisão', () => {
    expect(slugifyQuery('A exceção é a regra do burro', new Set(), '2026-12-24')).toBe(
      'excecao-regra-burro'
    );
    expect(
      slugifyQuery('Salário engenheiro de software', new Set(['salario-engenheiro-software']), '2026-12-24')
    ).toBe('salario-engenheiro-software-2026');
  });
});

describe('candidate selection', () => {
  const articles = [
    makeArticle(
      'entrevista-java-senior',
      'Entrevista Java Sênior',
      ['Java', 'Entrevista'],
      'Guia completo de entrevista técnica para vagas seniores de Java backend.'
    ),
  ];

  const gsc: GscQueryStats[] = [
    {
      query: 'a exceção é a regra do burro',
      impressions: 37,
      clicks: 0,
      ctr: 0,
      position: 10,
      pages: ['https://eu.robsoncassiano.software/artigos/outro/'],
    },
    {
      query: 'entrevista java senior',
      impressions: 500,
      clicks: 0,
      ctr: 0,
      position: 12,
      pages: ['https://eu.robsoncassiano.software/artigos/entrevista-java-senior/'],
    },
    {
      query: 'robson cassiano salario',
      impressions: 1000,
      clicks: 0,
      ctr: 0,
      position: 1,
      pages: [],
    },
    {
      query: 'texto sem demanda',
      impressions: 5,
      clicks: 0,
      ctr: 0,
      position: 30,
      pages: [],
    },
  ];

  const baseInput = {
    gsc,
    adsIdeas: [
      {
        query: 'engenheiro de software salario',
        volume: 500,
        competition: 'HIGH',
        source: 'ideas' as const,
      },
      {
        query: 'entrevista java senior',
        volume: 5000,
        competition: 'HIGH',
        source: 'ideas' as const,
      },
      {
        query: 'salario dev',
        volume: 9000,
        competition: 'LOW',
        source: 'ideas' as const,
      },
      {
        query: 'curriculo ats',
        volume: 2400,
        competition: 'MEDIUM',
        source: 'ideas' as const,
      },
    ],
    adsHistorical: [
      {
        query: 'engenheiro de software salario',
        volume: 8700,
        competition: 'LOW',
        source: 'historical' as const,
      },
    ],
    articles,
    historyNormalized: new Set(['salario dev']),
    existingSlugs: new Set(['entrevista-java-senior']),
    minMonthlySearches: 300,
    minZeroClickImpressions: 30,
    coverageThreshold: 0.6,
    today: '2026-12-24',
  };

  it('exclui marca, coberto, histórico e baixa demanda e prioriza volume', () => {
    const candidates = selectCandidates(baseInput);
    const queries = candidates.map((candidate) => candidate.query);
    expect(queries).not.toContain('robson cassiano salario');
    expect(queries).not.toContain('entrevista java senior');
    expect(queries).not.toContain('salario dev');
    expect(queries).not.toContain('texto sem demanda');
    expect(queries).toContain('a exceção é a regra do burro');
    expect(queries).toContain('engenheiro de software salario');
    expect(queries).toContain('curriculo ats');

    const top = candidates[0];
    expect(top.query).toBe('engenheiro de software salario');
    expect(top.volume).toBe(8700);
    expect(top.competition).toBe('LOW');
    expect(top.reasons.length).toBeGreaterThan(0);
    expect(top.slugHint).toBe('engenheiro-software-salario');
  });

  it('mantém candidato com zero cliques mesmo sem volume do Ads', () => {
    const candidates = selectCandidates(baseInput);
    const burro = candidates.find((candidate) => candidate.query === 'a exceção é a regra do burro');
    expect(burro).toBeDefined();
    expect(burro!.volume).toBe(0);
    expect(burro!.impressions).toBe(37);
    expect(burro!.slugHint).toBe('excecao-regra-burro');
  });

  it('evita slugs duplicados entre candidatos', () => {
    const duplicated = selectCandidates({
      ...baseInput,
      gsc: [],
      adsHistorical: [],
      adsIdeas: [
        { query: 'salario dev', volume: 2000, source: 'ideas' },
        { query: 'salario dev 2026', volume: 1800, source: 'ideas' },
      ],
      historyNormalized: new Set(),
    });
    expect(duplicated).toHaveLength(2);
    expect(duplicated[0].slugHint).not.toBe(duplicated[1].slugHint);
  });
});
