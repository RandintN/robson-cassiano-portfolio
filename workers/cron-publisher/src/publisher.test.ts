import { afterEach, describe, expect, it } from 'bun:test';
import worker from './index';
import {
  buildSafeSlug,
  buildValidationRepairPrompt,
  generateEssayWithAI,
  isShortVideo,
  normalizeEssayMarkdown,
  processAutomatedPublishing,
} from './publisher';
import { Env, YouTubeVideoItem } from './types';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

interface MockSubscriber {
  id: number;
  email: string;
  name: string;
}

interface MockDbState {
  publishedVideos: Array<{ video_id: string; slug: string; title: string }>;
  subscribers: MockSubscriber[];
  sentEmails: Array<{ to: string; subject: string }>;
  newslettersSent: Array<{ slug: string; count: number }>;
}

function createMockEnv(state: MockDbState): Env {
  const db = {
    prepare: (sql: string) => {
      const normalizedSql = sql.replace(/\s+/g, ' ').trim();

      const executeAll = async (bindings: unknown[]) => {
        if (normalizedSql.includes('FROM published_videos')) {
          return { results: state.publishedVideos };
        }
        if (normalizedSql.includes('FROM subscribers') && normalizedSql.includes("status = 'active'")) {
          const afterId = typeof bindings[0] === 'number' ? bindings[0] : 0;
          const batch = state.subscribers.filter(s => s.id > afterId).slice(0, 200);
          return { results: batch };
        }
        return { results: [] };
      };

      const executeFirst = async (bindings: unknown[]) => {
        if (normalizedSql.includes('COUNT(*) AS total FROM subscribers')) {
          const afterId = typeof bindings[0] === 'number' ? bindings[0] : 0;
          const total = state.subscribers.filter(s => s.id > afterId).length;
          return { total };
        }
        return null;
      };

      const executeRun = async (bindings: unknown[]) => {
        if (normalizedSql.startsWith('INSERT OR IGNORE INTO published_videos')) {
          const [video_id, slug, title] = bindings as [string, string, string];
          if (!state.publishedVideos.some(v => v.video_id === video_id)) {
            state.publishedVideos.push({ video_id, slug, title });
          }
        } else if (normalizedSql.startsWith('INSERT INTO newsletters_sent')) {
          const [slug, , count] = bindings as [string, string, number];
          state.newslettersSent.push({ slug, count });
        }
        return { meta: { changes: 1 } };
      };

      return {
        all: () => executeAll([]),
        first: () => executeFirst([]),
        run: () => executeRun([]),
        bind: (...bindings: unknown[]) => ({
          all: () => executeAll(bindings),
          first: () => executeFirst(bindings),
          run: () => executeRun(bindings),
        }),
      };
    },
  };

  return {
    YOUTUBE_CLIENT_ID: 'yt-client-id',
    YOUTUBE_CLIENT_SECRET: 'yt-client-secret',
    YOUTUBE_REFRESH_TOKEN: 'yt-refresh-token',
    GITHUB_TOKEN: 'gh-token',
    GEMINI_API_KEY: 'gemini-secret-key',
    GEMINI_MODEL: 'gemini-3.8-flash',
    ADMIN_SECRET: 'admin-secret',
    ROUTER_SECRET: 'router-secret',
    DB: db as unknown as D1Database,
    EMAIL_ROUTER: {
      fetch: async (_input: RequestInfo | URL, init?: RequestInit) => {
        const msg = JSON.parse(String(init?.body ?? '{}')) as { to: string; subject: string };
        state.sentEmails.push({ to: msg.to, subject: msg.subject });
        return new Response(JSON.stringify({ success: true }), { status: 200 });
      },
    },
  };
}

describe('isShortVideo', () => {
  it('classifica corretamente lives curtas, Shorts até 180s, #shorts e vídeos longos', () => {
    expect(isShortVideo(true, 120, 'Live relâmpago #shorts')).toBe(false);
    expect(isShortVideo(false, 90, 'Dica rápida de Java')).toBe(true);
    expect(isShortVideo(false, 180, 'Explicação em três minutos')).toBe(true);
    expect(isShortVideo(false, 240, 'Recrutadores não olham GitHub #shorts')).toBe(true);
    expect(isShortVideo(false, 600, 'Arquitetura Spring Boot em produção')).toBe(false);
  });
});

describe('buildSafeSlug', () => {
  it('trunca em fronteira de palavra com no máximo 60 caracteres', () => {
    const slug = buildSafeSlug(
      'workable-como-ats-avalia-engenheiros-entrevistas-internacionais',
      new Set(),
      'q7Ybokodyhk'
    );
    expect(slug.length).toBeLessThanOrEqual(60);
    expect(slug).toBe('workable-como-ats-avalia-engenheiros-entrevistas');
    expect(slug.endsWith('-')).toBe(false);
  });

  it('resolve colisões anexando sufixo do videoId sem exceder 60 caracteres', () => {
    const existing = new Set(['workable-como-ats-avalia-engenheiros-entrevistas']);
    const slug = buildSafeSlug(
      'workable-como-ats-avalia-engenheiros-entrevistas-internacionais',
      existing,
      'AbC123xyz'
    );
    expect(slug.length).toBeLessThanOrEqual(60);
    expect(slug).toEndWith('-abc123');
    expect(existing.has(slug)).toBe(false);
  });
});

describe('normalizeEssayMarkdown', () => {
  it('sincroniza slug, canonicalUrl, youtubeVideoId e videoDuration e limpa pontuações proibidas', () => {
    const video: YouTubeVideoItem = {
      id: 'vidXYZ123',
      title: 'Arquitetura Distribuída na Prática',
      publishedAt: '2026-11-30',
      isLive: true,
      isShort: false,
      typeLabel: 'LIVE',
      durationSeconds: 3600,
      durationIso: 'PT1H',
      privacyStatus: 'public',
    };

    const raw = `\`\`\`markdown
---
title: "Arquitetura Distribuída na Prática"
slug: "slug-errado-que-deve-ser-normalizado-para-caber-no-limite-sem-quebrar-palavra"
date: "2026-11-30"
author: "Robson Cassiano"
summary: "Resumo direto."
---

# Arquitetura Distribuída na Prática

Texto com travessão — e outro – aqui. O ponto reside na clareza.

## Conclusão: Fechamento

Por fim, aplique no código.
\`\`\``;

    const normalized = normalizeEssayMarkdown(raw, video, new Set());
    expect(normalized.slug.length).toBeLessThanOrEqual(60);
    expect(normalized.canonicalUrl).toBe(`https://eu.robsoncassiano.software/artigos/${normalized.slug}/`);
    expect(normalized.markdown).toContain(`slug: "${normalized.slug}"`);
    expect(normalized.markdown).toContain(`canonicalUrl: "${normalized.canonicalUrl}"`);
    expect(normalized.markdown).toContain('youtubeVideoId: "vidXYZ123"');
    expect(normalized.markdown).toContain('videoDuration: "PT1H"');
    expect(normalized.markdown).not.toContain('—');
    expect(normalized.markdown).not.toContain('–');
    expect(normalized.markdown).not.toMatch(/\breside\b/i);
    expect(normalized.markdown).not.toMatch(/\bPor fim\b/i);
  });
});

describe('buildValidationRepairPrompt', () => {
  it('inclui os erros exatos de validação, limites de caracteres e o markdown atual', () => {
    const markdown = '---\ntitle: "Título de teste"\nsummary: "Resumo curto"\n---\n\n# Título\n\nConteúdo atual.';
    const errors = [
      'como-gestores-pensam-entrevistas-tecnicas.md: summary deve ter 140-160 caracteres (atual 137)',
      'como-gestores-pensam-entrevistas-tecnicas.md: title deve ter 50-60 caracteres (atual 42)',
    ];

    const prompt = buildValidationRepairPrompt(markdown, errors);

    expect(prompt).toContain(errors[0]);
    expect(prompt).toContain(errors[1]);
    expect(prompt).toContain('50 e 60 caracteres');
    expect(prompt).toContain('140 e 160 caracteres');
    expect(prompt).toContain(markdown);
  });
});

describe('generateEssayWithAI', () => {
  const sampleVideo: YouTubeVideoItem = {
    id: 'vidGest1',
    title: 'Como gestores pensam em entrevistas técnicas',
    publishedAt: '2026-12-25',
    isLive: false,
    isShort: false,
    typeLabel: 'VIDEO LONGO',
    durationSeconds: 1800,
    durationIso: 'PT30M',
    privacyStatus: 'public',
  };

  const validTitle = 'Como Gestores Avaliam Engenheiros em Entrevistas Reais';
  const shortSummary137 = 'Entenda como gestores avaliam risco, clareza e autonomia em entrevistas técnicas para defender suas decisões de arquitetura com segurança';
  const validSummary = 'Entenda como gestores avaliam risco, clareza e autonomia em entrevistas técnicas para defender suas decisões de arquitetura com segurança real hoje.';

  function buildArticleMarkdown(summary: string): string {
    return `---
title: "${validTitle}"
slug: "como-gestores-pensam-entrevistas-tecnicas"
date: "2026-12-25"
author: "Robson Cassiano"
category: "Carreira & Engenharia"
readTime: "8 min de leitura"
tags: ["Carreira", "Entrevistas"]
lang: "pt-BR"
sources: ["https://www.youtube.com/watch?v=vidGest1"]
summary: "${summary}"
coverImage: "assets/images/robson-cassiano-mentor.jpg"
---

# ${validTitle}

Em entrevistas técnicas, gestores examinam como o engenheiro lida com incerteza, restrições de prazo e impacto de decisões em sistemas em produção. Quando o candidato traduz experiência concreta em critérios claros de arquitetura, a conversa ganha objetividade.

## Critérios observados na prática

Explicar trade-offs de banco de dados, filas, observabilidade e custo operacional mostra maturidade técnica. Cada decisão carrega consequências diretas para a equipe e para a estabilidade do produto entregue.`;
  }

  function createEmptyDbState(): MockDbState {
    return {
      publishedVideos: [],
      subscribers: [],
      sentEmails: [],
      newslettersSent: [],
    };
  }

  it('faz 1 retry automático quando summary inicial tem 137 caracteres e retorna ensaio válido', async () => {
    expect(Array.from(shortSummary137).length).toBe(137);
    expect(Array.from(validSummary).length).toBeGreaterThanOrEqual(140);
    expect(Array.from(validSummary).length).toBeLessThanOrEqual(160);
    expect(Array.from(validTitle).length).toBeGreaterThanOrEqual(50);
    expect(Array.from(validTitle).length).toBeLessThanOrEqual(60);

    let callCount = 0;
    const capturedPrompts: string[] = [];
    globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      callCount++;
      const body = JSON.parse(String(init?.body ?? '{}')) as {
        contents?: Array<{ parts?: Array<{ text?: string }> }>;
      };
      capturedPrompts.push(body.contents?.[0]?.parts?.[0]?.text ?? '');

      const text = callCount === 1
        ? buildArticleMarkdown(shortSummary137)
        : buildArticleMarkdown(validSummary);

      return new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }),
        { status: 200 }
      );
    }) as typeof fetch;

    const essay = await generateEssayWithAI(
      createMockEnv(createEmptyDbState()),
      sampleVideo,
      'Transcrição longa sobre entrevistas técnicas e avaliação de risco. '.repeat(20),
      new Set(),
      'https://eu.robsoncassiano.software'
    );

    expect(callCount).toBe(2);
    expect(capturedPrompts[1]).toContain(
      'como-gestores-pensam-entrevistas-tecnicas.md: summary deve ter 140-160 caracteres (atual 137)'
    );
    expect(capturedPrompts[1]).toContain(shortSummary137);
    expect(essay.slug).toBe('como-gestores-pensam-entrevistas-tecnicas');
    expect(essay.summary).toBe(validSummary);
  });

  it('lança erro contendo "após tentativa de correção" quando geração inicial e retry falham na validação', async () => {
    let callCount = 0;
    globalThis.fetch = (async () => {
      callCount++;
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: buildArticleMarkdown(shortSummary137) }] } }],
        }),
        { status: 200 }
      );
    }) as typeof fetch;

    await expect(
      generateEssayWithAI(
        createMockEnv(createEmptyDbState()),
        sampleVideo,
        'Transcrição longa sobre entrevistas técnicas e avaliação de risco. '.repeat(20),
        new Set(),
        'https://eu.robsoncassiano.software'
      )
    ).rejects.toThrow(
      /após tentativa de correção.*como-gestores-pensam-entrevistas-tecnicas\.md: summary deve ter 140-160 caracteres \(atual 137\)/
    );

    expect(callCount).toBe(2);
  });

  it('lança erro contendo "após tentativa de correção" quando o retry não retorna resposta da IA', async () => {
    let callCount = 0;
    globalThis.fetch = (async () => {
      callCount++;
      if (callCount === 1) {
        return new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: buildArticleMarkdown(shortSummary137) }] } }],
          }),
          { status: 200 }
        );
      }
      return new Response('rate limit', { status: 429 });
    }) as typeof fetch;

    await expect(
      generateEssayWithAI(
        createMockEnv(createEmptyDbState()),
        sampleVideo,
        'Transcrição longa sobre entrevistas técnicas e avaliação de risco. '.repeat(20),
        new Set(),
        'https://eu.robsoncassiano.software'
      )
    ).rejects.toThrow(
      /após tentativa de correção.*summary deve ter 140-160 caracteres \(atual 137\).*429|após tentativa de correção.*summary deve ter 140-160 caracteres \(atual 137\).*rate limit/
    );

    expect(callCount).toBe(2);
  });
});

describe('processAutomatedPublishing', () => {
  function setupMockFetch(options: {
    healthStatus: number;
    geminiCapturedRequests?: Array<{ url: string; headers: Headers }>;
    committedBodies?: Array<{ path: string; markdown: string }>;
    articlesIndex?: Array<{ slug: string; title: string; youtubeVideoId?: string }>;
    githubFiles?: Array<{ name: string; download_url?: string; rawContent?: string }>;
  }) {
    const videos = [
      {
        id: 'vidIndex1',
        snippet: { title: 'Live já publicada no articles-index', publishedAt: '2026-11-28T12:00:00Z' },
        contentDetails: { duration: 'PT45M' },
        liveStreamingDetails: { actualStartTime: '2026-11-28T12:00:00Z' },
        status: { privacyStatus: 'public' },
      },
      {
        id: 'vidGh2',
        snippet: { title: 'Live recém commitada no GitHub', publishedAt: '2026-11-29T12:00:00Z' },
        contentDetails: { duration: 'PT40M' },
        liveStreamingDetails: { actualStartTime: '2026-11-29T12:00:00Z' },
        status: { privacyStatus: 'public' },
      },
      {
        id: 'vidD13',
        snippet: { title: 'Live registrada na tabela published_videos', publishedAt: '2026-11-30T12:00:00Z' },
        contentDetails: { duration: 'PT50M' },
        liveStreamingDetails: { actualStartTime: '2026-11-30T12:00:00Z' },
        status: { privacyStatus: 'public' },
      },
      {
        id: 'vidNew4',
        snippet: { title: 'Live Inédita de Java e Virtual Threads', publishedAt: '2026-12-01T12:00:00Z' },
        contentDetails: { duration: 'PT1H10M' },
        liveStreamingDetails: { actualStartTime: '2026-12-01T12:00:00Z' },
        status: { privacyStatus: 'public' },
      },
    ];

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;

      if (url === 'https://oauth2.googleapis.com/token') {
        return new Response(JSON.stringify({ access_token: 'yt-access-token' }), { status: 200 });
      }
      if (url.startsWith('https://www.googleapis.com/youtube/v3/channels')) {
        return new Response(
          JSON.stringify({ items: [{ contentDetails: { relatedPlaylists: { uploads: 'UU123' } } }] }),
          { status: 200 }
        );
      }
      if (url.startsWith('https://www.googleapis.com/youtube/v3/playlistItems')) {
        return new Response(
          JSON.stringify({
            items: videos.map(v => ({ snippet: { resourceId: { videoId: v.id } } })),
          }),
          { status: 200 }
        );
      }
      if (url.startsWith('https://www.googleapis.com/youtube/v3/videos')) {
        return new Response(JSON.stringify({ items: videos }), { status: 200 });
      }
      if (url.endsWith('/assets/content/articles-index.json')) {
        return new Response(
          JSON.stringify(
            options.articlesIndex ?? [
              {
                slug: 'artigo-da-live-1',
                title: 'Título diferente do YouTube',
                youtubeVideoId: 'vidIndex1',
              },
            ]
          ),
          { status: 200 }
        );
      }
      if (url.endsWith('/repos/RandintN/robson-cassiano-portfolio')) {
        return new Response(JSON.stringify({ permissions: { push: true } }), { status: 200 });
      }
      if (url.includes('/contents/content/articles') && (!init?.method || init.method === 'GET')) {
        const files = options.githubFiles ?? [
          {
            name: 'artigo-recem-commitado.md',
            download_url: 'https://raw.githubusercontent.com/test/artigo-recem-commitado.md',
            rawContent: '---\ntitle: "Outro Título"\nslug: "artigo-recem-commitado"\nyoutubeVideoId: "vidGh2"\n---\nCorpo',
          },
        ];
        return new Response(JSON.stringify(files), { status: 200 });
      }
      if (url.startsWith('https://raw.githubusercontent.com/test/')) {
        const matched = (options.githubFiles ?? []).find(f => f.download_url === url);
        const content =
          matched?.rawContent ??
          '---\ntitle: "Outro Título"\nslug: "artigo-recem-commitado"\nyoutubeVideoId: "vidGh2"\n---\nCorpo';
        return new Response(content, { status: 200 });
      }
      if (url.startsWith('https://www.googleapis.com/youtube/v3/captions?')) {
        return new Response(JSON.stringify({ items: [{ id: 'cap-1', snippet: { language: 'pt' } }] }), {
          status: 200,
        });
      }
      if (url.startsWith('https://www.googleapis.com/youtube/v3/captions/cap-1')) {
        const longText = 'Conversa técnica aprofundada sobre Virtual Threads no Java 21 e sistemas distribuídos. '.repeat(
          15
        );
        return new Response(`1\n00:00:01,000 --> 00:00:10,000\n${longText}\n`, { status: 200 });
      }
      if (url.startsWith('https://generativelanguage.googleapis.com/')) {
        options.geminiCapturedRequests?.push({ url, headers: new Headers(init?.headers) });
        const generated = `---\ntitle: "Java e Virtual Threads na Prática: Escalabilidade em Backend"\nslug: "java-e-virtual-threads-na-pratica"\ndate: "2026-12-01"\nauthor: "Robson Cassiano"\ncategory: "Carreira & Engenharia"\nreadTime: "8 min de leitura"\ntags: ["Java", "Virtual Threads"]\nlang: "pt-BR"\nsources: ["https://www.youtube.com/watch?v=vidNew4"]\nsummary: "Aplique Virtual Threads no Java 21 para escalar serviços backend com I/O bloqueante, reduzir custo de threads e manter observabilidade em produção."\ncoverImage: "assets/images/robson-cassiano-mentor.jpg"\n---\n\n# Java e Virtual Threads na Prática: Escalabilidade em Backend\n\nVirtual Threads permitem executar milhares de tarefas concorrentes sem criar uma thread de sistema operacional para cada requisição. Em serviços que passam a maior parte do tempo esperando banco de dados, filas ou APIs externas, o modelo reduz o consumo de memória e simplifica o código bloqueante que já existe.\n\n## Migração prática\n\nA migração começa pela versão do runtime, pela troca de pools fixos por executores virtuais e pela observabilidade de latência e consumo de CPU. Testes de carga precisam validar o comportamento sob limite de conexões e o efeito de bibliotecas que ainda fazem pinning de threads.`;
        return new Response(
          JSON.stringify({ candidates: [{ content: { parts: [{ text: generated }] } }] }),
          { status: 200 }
        );
      }
      if (url.includes('/contents/content/articles/') && init?.method === 'PUT') {
        const body = JSON.parse(String(init.body)) as { content: string };
        const decoded = decodeURIComponent(escape(atob(body.content)));
        options.committedBodies?.push({ path: url, markdown: decoded });
        return new Response(JSON.stringify({ commit: { sha: 'abc123sha' } }), { status: 201 });
      }
      if (init?.method === 'HEAD') {
        return new Response(null, { status: options.healthStatus });
      }
      return new Response('Not Found', { status: 404 });
    }) as typeof fetch;
  }

  it('deduplica pelas 3 camadas, envia x-goog-api-key no header, grava D1 e cancela broadcast em 404', async () => {
    const geminiRequests: Array<{ url: string; headers: Headers }> = [];
    const committedBodies: Array<{ path: string; markdown: string }> = [];
    const state: MockDbState = {
      publishedVideos: [{ video_id: 'vidD13', slug: 'live-no-d1', title: 'Live no D1' }],
      subscribers: [{ id: 1, email: 'inscrito@exemplo.com', name: 'Ana' }],
      sentEmails: [],
      newslettersSent: [],
    };

    setupMockFetch({
      healthStatus: 404,
      geminiCapturedRequests: geminiRequests,
      committedBodies,
    });

    const result = await processAutomatedPublishing(createMockEnv(state), 'LATEST_LIVE', {
      healthCheckAttempts: 2,
      healthCheckDelayMs: 0,
    });

    expect(result.success).toBe(true);
    expect(result.broadcastSkipped).toBe(true);
    expect(result.broadcastSentCount).toBe(0);
    expect(result.slug).toBe('java-e-virtual-threads-na-pratica');
    expect(state.sentEmails).toHaveLength(0);
    expect(state.newslettersSent).toHaveLength(0);

    // Chave Gemini via header, nunca na query string
    expect(geminiRequests).toHaveLength(1);
    expect(geminiRequests[0].url).not.toContain('?key=');
    expect(geminiRequests[0].headers.get('x-goog-api-key')).toBe('gemini-secret-key');

    // Frontmatter commitado contém youtubeVideoId e videoDuration do vídeo inédito
    expect(committedBodies).toHaveLength(1);
    expect(committedBodies[0].markdown).toContain('youtubeVideoId: "vidNew4"');
    expect(committedBodies[0].markdown).toContain('videoDuration: "PT1H10M"');

    // Registrado em published_videos
    expect(state.publishedVideos.some(v => v.video_id === 'vidNew4')).toBe(true);
  });

  it('pagina todos os lotes quando há mais de 200 inscritos ativos e artigo retorna 200', async () => {
    const subscribers: MockSubscriber[] = Array.from({ length: 205 }, (_, idx) => ({
      id: idx + 1,
      email: `dev${idx + 1}@exemplo.com`,
      name: `Dev ${idx + 1}`,
    }));
    const state: MockDbState = {
      publishedVideos: [{ video_id: 'vidD13', slug: 'live-no-d1', title: 'Live no D1' }],
      subscribers,
      sentEmails: [],
      newslettersSent: [],
    };

    setupMockFetch({ healthStatus: 200 });

    const result = await processAutomatedPublishing(createMockEnv(state), 'LATEST_LIVE', {
      healthCheckAttempts: 1,
      healthCheckDelayMs: 0,
    });

    expect(result.success).toBe(true);
    expect(result.broadcastSkipped).toBe(false);
    expect(result.broadcastSentCount).toBe(205);
    expect(state.sentEmails).toHaveLength(205);
    expect(state.newslettersSent).toHaveLength(2);
    expect(state.newslettersSent.map(n => n.count)).toEqual([200, 5]);
  });

  it('executa RANDOM_ARCHIVE em dryRun validando GitHub e Gemini sem commit, D1 ou broadcast', async () => {
    const committedBodies: Array<{ path: string; markdown: string }> = [];
    const state: MockDbState = {
      publishedVideos: [{ video_id: 'vidD13', slug: 'live-no-d1', title: 'Live no D1' }],
      subscribers: [{ id: 1, email: 'inscrito@exemplo.com', name: 'Ana' }],
      sentEmails: [],
      newslettersSent: [],
    };

    setupMockFetch({ healthStatus: 200, committedBodies });

    const result = await processAutomatedPublishing(createMockEnv(state), 'RANDOM_ARCHIVE', {
      dryRun: true,
    });

    expect(result.success).toBe(true);
    expect(result.dryRun).toBe(true);
    expect(result.githubAuthOk).toBe(true);
    expect(result.githubCanPush).toBe(true);
    expect(result.videoId).toBe('vidNew4');
    expect(result.slug).toBe('java-e-virtual-threads-na-pratica');
    expect(result.markdownLength).toBeGreaterThan(100);
    expect(result.broadcastSentCount).toBe(0);
    expect(result.broadcastSkipped).toBe(true);
    expect(committedBodies).toHaveLength(0);
    expect(state.publishedVideos.some(v => v.video_id === 'vidNew4')).toBe(false);
    expect(state.sentEmails).toHaveLength(0);
    expect(state.newslettersSent).toHaveLength(0);
  });

  it('rota GET /api/publish?mode=random-archive&dryRun=true exige Bearer token e retorna diagnóstico', async () => {
    const state: MockDbState = {
      publishedVideos: [{ video_id: 'vidD13', slug: 'live-no-d1', title: 'Live no D1' }],
      subscribers: [],
      sentEmails: [],
      newslettersSent: [],
    };
    const env = createMockEnv(state);
    const ctx = { waitUntil: () => {}, passThroughOnException: () => {} } as unknown as ExecutionContext;

    const unauthorized = await worker.fetch(
      new Request('https://worker.local/api/publish?mode=random-archive&dryRun=true'),
      env,
      ctx
    );
    expect(unauthorized.status).toBe(401);

    setupMockFetch({ healthStatus: 200 });
    const authorized = await worker.fetch(
      new Request('https://worker.local/api/publish?mode=random-archive&dryRun=true', {
        headers: { Authorization: 'Bearer admin-secret' },
      }),
      env,
      ctx
    );
    expect(authorized.status).toBe(200);
    const json = (await authorized.json()) as { dryRun?: boolean; githubCanPush?: boolean; videoId?: string };
    expect(json.dryRun).toBe(true);
    expect(json.githubCanPush).toBe(true);
    expect(json.videoId).toBe('vidNew4');
  });

  it('aceita CRON_SECRET como Bearer mesmo com ADMIN_SECRET configurado', async () => {
    const state: MockDbState = {
      publishedVideos: [{ video_id: 'vidD13', slug: 'live-no-d1', title: 'Live no D1' }],
      subscribers: [],
      sentEmails: [],
      newslettersSent: [],
    };
    const env = { ...createMockEnv(state), CRON_SECRET: 'cron-secret-rotated' };
    const ctx = { waitUntil: () => {}, passThroughOnException: () => {} } as unknown as ExecutionContext;
    setupMockFetch({ healthStatus: 200 });

    const res = await worker.fetch(
      new Request('https://worker.local/api/publish?mode=random-archive&dryRun=true', {
        headers: { Authorization: 'Bearer cron-secret-rotated' },
      }),
      env,
      ctx
    );

    expect(res.status).toBe(200);
    const json = (await res.json()) as { dryRun?: boolean };
    expect(json.dryRun).toBe(true);
  });
});

describe('scheduled cron routing', () => {
  async function runScheduled(cron: string) {
    const calledUrls: string[] = [];
    const state: MockDbState = {
      publishedVideos: [],
      subscribers: [],
      sentEmails: [],
      newslettersSent: [],
    };

    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      calledUrls.push(url);
      if (url === 'https://oauth2.googleapis.com/token') {
        return new Response(JSON.stringify({ access_token: 'yt-token' }), { status: 200 });
      }
      if (url.startsWith('https://www.googleapis.com/youtube/v3/channels')) {
        return new Response(
          JSON.stringify({ items: [{ contentDetails: { relatedPlaylists: { uploads: 'UU123' } } }] }),
          { status: 200 }
        );
      }
      if (url.startsWith('https://www.googleapis.com/youtube/v3/playlistItems')) {
        return new Response(JSON.stringify({ items: [] }), { status: 200 });
      }
      return new Response('{}', { status: 200 });
    }) as typeof fetch;

    const pending: Promise<unknown>[] = [];
    const ctx = {
      waitUntil: (promise: Promise<unknown>) => {
        pending.push(promise);
      },
      passThroughOnException: () => {},
    } as unknown as ExecutionContext;

    await worker.scheduled(
      { cron, scheduledTime: Date.now(), noRetry: () => {} } as ScheduledEvent,
      createMockEnv(state),
      ctx
    );
    await Promise.all(pending);
    return calledUrls;
  }

  it('0 14 * * * executa apenas a sequência diária e nunca dispara publicação de artigos', async () => {
    const called = await runScheduled('0 14 * * *');
    expect(called.some(u => u.includes('googleapis.com/youtube'))).toBe(false);
    expect(called.some(u => u.includes('oauth2.googleapis.com'))).toBe(false);
  });

  it('0 15 * * MON dispara pipeline de publicação (LATEST_LIVE)', async () => {
    const called = await runScheduled('0 15 * * MON');
    expect(called.some(u => u.includes('playlistItems') && u.includes('maxResults=30'))).toBe(true);
  });

  it('0 15 * * FRI dispara pipeline de publicação (RANDOM_ARCHIVE)', async () => {
    const called = await runScheduled('0 15 * * FRI');
    expect(called.some(u => u.includes('playlistItems') && u.includes('maxResults=50'))).toBe(true);
  });
});
