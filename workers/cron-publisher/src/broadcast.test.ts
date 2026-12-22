import { describe, it, expect } from 'bun:test';
import { processBroadcast } from './broadcast';
import { Env } from './types';

interface SentEmailPayload {
  html?: string;
  text?: string;
  to?: string;
}

function fakeEnv(onMessage?: (message: SentEmailPayload) => void): Env {
  const db = {
    prepare: (sql: string) => ({
      bind: () => ({
        run: async () => ({ meta: { changes: 1 } }),
      }),
      all: async () => ({
        results: sql.includes('FROM subscribers')
          ? [{ id: 1, email: 'dev@exemplo.com', name: 'Dev' }]
          : [],
      }),
      first: async () => ({ total: 1 }),
    }),
  };

  return {
    YOUTUBE_CLIENT_ID: '',
    YOUTUBE_CLIENT_SECRET: '',
    YOUTUBE_REFRESH_TOKEN: '',
    GITHUB_TOKEN: '',
    ADMIN_SECRET: 'segredo-de-teste',
    ROUTER_SECRET: 'router-secret',
    DB: db as unknown as D1Database,
    EMAIL_ROUTER: {
      fetch: async (_input: RequestInfo | URL, init?: RequestInit) => {
        const message = JSON.parse(String(init?.body ?? '{}')) as SentEmailPayload;
        onMessage?.(message);
        return new Response(JSON.stringify({ success: true }), { status: 200 });
      },
    },
  };
}

describe('Broadcast', () => {
  it('deve rejeitar domínio parecido que apenas começa com o domínio do site', async () => {
    const env = fakeEnv();

    await expect(
      processBroadcast(env, {
        subject: 'Assunto',
        title: 'Título',
        previewText: 'Resumo',
        articleUrl: 'https://eu.robsoncassiano.software.dominio-alheio.com/artigos/x/',
      })
    ).rejects.toThrow('domínio eu.robsoncassiano.software');
  });

  it('deve escapar o & da URL no href sem perder o destino', async () => {
    let html = '';
    const env = fakeEnv((message) => {
      html = message.html ?? '';
    });

    const result = await processBroadcast(env, {
      subject: 'Assunto',
      title: 'Título',
      previewText: 'Resumo',
      articleUrl: 'https://eu.robsoncassiano.software/artigos/x/?utm=a&ref=b',
    });

    expect(result.sentCount).toBe(1);
    expect(html).toContain('href="https://eu.robsoncassiano.software/artigos/x/?utm=a&amp;ref=b"');
  });

  it('deve informar que a lista continua quando o lote enche', async () => {
    const env = fakeEnv();

    const rows = Array.from({ length: 200 }, (_, index) => ({
      id: index + 1,
      email: `dev${index}@exemplo.com`,
      name: 'Dev',
    }));

    const base = env.DB as unknown as { prepare: (sql: string) => Record<string, unknown> };
    const original = base.prepare.bind(base);

    base.prepare = (sql: string) => {
      if (sql.includes('COUNT(*)')) {
        return { ...original(sql), first: async () => ({ total: 260 }) };
      }
      if (sql.includes('FROM subscribers') && sql.includes('LIMIT')) {
        return { ...original(sql), all: async () => ({ results: rows }) };
      }
      return original(sql);
    };

    const result = await processBroadcast(env, {
      subject: 'Assunto',
      title: 'Título',
      previewText: 'Resumo',
      articleUrl: 'https://eu.robsoncassiano.software/artigos/x/',
    });

    expect(result.hasMore).toBe(true);
    expect(result.remaining).toBe(60);
    expect(result.nextAfterId).toBe(200);
    expect(result.message).toContain('Restam 60');
  });

  it('deve aceitar domínio autorizado e renderizar campanha de Black Friday sem travessões', async () => {
    let sentHtml = '';
    let sentText = '';
    const env = fakeEnv((message) => {
      sentHtml = message.html ?? '';
      sentText = message.text ?? '';
    });

    const result = await processBroadcast(env, {
      mode: 'campaign',
      subject: 'Black Friday: 30% OFF no Descomplica DEV na Gringa',
      badge: 'BLACK FRIDAY • 30% OFF ATÉ 30/11',
      title: '30% OFF no Descomplica DEV na Gringa até 30/11',
      previewText: 'Acesso vitalício por R$ 697 à vista com o cupom BLACKFRIDAY.',
      bodyParagraphs: [
        'A campanha de Black Friday está ativa até 30/11 às 23h59.',
        'Garanta acesso vitalício ao treinamento completo por R$ 697 à vista.',
      ],
      highlightBox: {
        label: 'Cupom obrigatório no checkout:',
        code: 'BLACKFRIDAY',
        text: 'Aplique no checkout para ativar 30% de desconto.',
      },
      ctaText: 'Garantir 30% OFF com Cupom BLACKFRIDAY',
      articleUrl: 'https://robsoncassiano.software/descomplica-dev-na-gringa-checkout?cupom=BLACKFRIDAY',
    });

    expect(result.sentCount).toBe(1);
    expect(result.testMode).toBe(false);
    expect(sentHtml).toContain('BLACK FRIDAY • 30% OFF ATÉ 30/11');
    expect(sentHtml).toContain('BLACKFRIDAY');
    expect(sentHtml).toContain('Garantir 30% OFF com Cupom BLACKFRIDAY');
    expect(sentHtml).toContain('href="https://robsoncassiano.software/descomplica-dev-na-gringa-checkout?cupom=BLACKFRIDAY"');
    expect(sentHtml).not.toMatch(/[—–]/);
    expect(sentText).not.toMatch(/[—–]/);
  });

  it('deve rejeitar domínio externo mesmo no modo campaign', async () => {
    const env = fakeEnv();

    await expect(
      processBroadcast(env, {
        mode: 'campaign',
        subject: 'Campanha',
        title: 'Título',
        previewText: 'Resumo',
        articleUrl: 'https://exemplo-externo.com/checkout',
      })
    ).rejects.toThrow('domínio autorizado');
  });

  it('deve enviar apenas para testEmail sem consultar subscribers nem registrar em newsletters_sent', async () => {
    let dbCalled = false;
    let sentTo = '';
    const env: Env = {
      YOUTUBE_CLIENT_ID: '',
      YOUTUBE_CLIENT_SECRET: '',
      YOUTUBE_REFRESH_TOKEN: '',
      GITHUB_TOKEN: '',
      ADMIN_SECRET: 'segredo-de-teste',
      ROUTER_SECRET: 'router-secret',
      DB: {
        prepare: () => {
          dbCalled = true;
          throw new Error('DB não deve ser consultado em testMode');
        },
      } as unknown as D1Database,
      EMAIL_ROUTER: {
        fetch: async (_input: RequestInfo | URL, init?: RequestInit) => {
          const message = JSON.parse(String(init?.body ?? '{}')) as { to?: string };
          sentTo = message.to ?? '';
          return new Response(JSON.stringify({ success: true }), { status: 200 });
        },
      },
    };

    const result = await processBroadcast(env, {
      mode: 'campaign',
      testEmail: 'robson.cassiano.pro@gmail.com',
      testName: 'Robson',
      subject: 'Teste Black Friday',
      title: 'Oferta de Teste',
      previewText: 'Resumo de teste',
      articleUrl: 'https://treinamento.robsoncassiano.software/',
    });

    expect(dbCalled).toBe(false);
    expect(sentTo).toBe('robson.cassiano.pro@gmail.com');
    expect(result.testMode).toBe(true);
    expect(result.sentCount).toBe(1);
    expect(result.hasMore).toBe(false);
    expect(result.nextAfterId).toBeNull();
  });

  it('deve marcar assinante como bounced quando o email-router retorna E_RECIPIENT_SUPPRESSED', async () => {
    const updates: Array<{ sql: string; bindings: unknown[] }> = [];
    const db = {
      prepare: (sql: string) => ({
        all: async () => ({
          results: sql.includes('FROM subscribers')
            ? [{ id: 1, email: 'suppressed@exemplo.com', name: 'Suprimido' }]
            : [],
        }),
        first: async () => ({ total: 1 }),
        bind: (...bindings: unknown[]) => ({
          run: async () => {
            if (sql.includes("SET status = 'bounced'")) {
              updates.push({ sql, bindings });
            }
            return { meta: { changes: 1 } };
          },
        }),
      }),
    };

    const env: Env = {
      YOUTUBE_CLIENT_ID: '',
      YOUTUBE_CLIENT_SECRET: '',
      YOUTUBE_REFRESH_TOKEN: '',
      GITHUB_TOKEN: '',
      ADMIN_SECRET: 'segredo-de-teste',
      ROUTER_SECRET: 'router-secret',
      DB: db as unknown as D1Database,
      EMAIL_ROUTER: {
        fetch: async () => new Response(
          JSON.stringify({
            success: false,
            code: 'E_RECIPIENT_SUPPRESSED',
            error: 'This email address has been suppressed.',
          }),
          { status: 400 }
        ),
      },
    };

    const result = await processBroadcast(env, {
      subject: 'Assunto',
      title: 'Título',
      previewText: 'Resumo',
      articleUrl: 'https://eu.robsoncassiano.software/artigos/x/',
    });

    expect(result.sentCount).toBe(0);
    expect(updates).toHaveLength(1);
    expect(updates[0].sql).toContain("status = 'bounced'");
    expect(updates[0].sql).toContain('sequence_enabled = 0');
    expect(updates[0].bindings).toEqual(['suppressed@exemplo.com']);
  });

  it('deve paginar com afterId e retornar nextAfterId quando houver mais inscritos', async () => {
    const rows = Array.from({ length: 200 }, (_, index) => ({
      id: 201 + index,
      email: `dev${201 + index}@exemplo.com`,
      name: 'Dev',
    }));

    const preparedSqls: string[] = [];
    const boundArgs: unknown[][] = [];

    const db = {
      prepare: (sql: string) => {
        preparedSqls.push(sql);
        return {
          bind: (...args: unknown[]) => {
            boundArgs.push(args);
            return {
              all: async () => ({ results: sql.includes('FROM subscribers') ? rows : [] }),
              first: async () => ({ total: 15 }),
              run: async () => ({ meta: { changes: 1 } }),
            };
          },
        };
      },
    };

    const env: Env = {
      YOUTUBE_CLIENT_ID: '',
      YOUTUBE_CLIENT_SECRET: '',
      YOUTUBE_REFRESH_TOKEN: '',
      GITHUB_TOKEN: '',
      ADMIN_SECRET: 'segredo-de-teste',
      ROUTER_SECRET: 'router-secret',
      DB: db as unknown as D1Database,
      EMAIL_ROUTER: {
        fetch: async () => new Response(JSON.stringify({ success: true }), { status: 200 }),
      },
    };

    const result = await processBroadcast(env, {
      mode: 'campaign',
      afterId: 200,
      subject: 'Campanha Lote 2',
      title: 'Título',
      previewText: 'Resumo',
      articleUrl: 'https://robsoncassiano.software/descomplica-dev-na-gringa-checkout?cupom=BLACKFRIDAY',
    });

    expect(preparedSqls[0]).toContain('id > ?');
    expect(boundArgs[0]).toEqual([200]);
    expect(boundArgs[2]).toEqual([400]);
    expect(result.sentCount).toBe(200);
    expect(result.hasMore).toBe(true);
    expect(result.remaining).toBe(15);
    expect(result.nextAfterId).toBe(400);
  });
});
