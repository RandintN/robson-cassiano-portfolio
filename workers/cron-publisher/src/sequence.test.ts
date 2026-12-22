import { describe, it, expect } from 'bun:test';
import { processSequenceDispatch } from './sequence';
import { Env } from './types';

interface SentMessage {
  subject: string;
  html: string;
  text?: string;
  headers?: Record<string, string>;
}

function fakeEnv(
  sent: SentMessage[],
  onBindRun?: (sql: string, bindings: unknown[]) => void
): Env {
  const db = {
    prepare: (sql: string) => ({
      run: async () => ({ meta: { changes: 1 } }),
      bind: (...bindings: unknown[]) => ({
        run: async () => {
          onBindRun?.(sql, bindings);
          return { meta: { changes: 1 } };
        },
      }),
      all: async () => ({
        results: sql.includes('FROM subscribers')
          ? [{ id: 1, email: 'dev@exemplo.com', name: '<b>Leo</b>', sequence_step: 0, last_sequence_sent_at: null, created_at: '2026-01-01' }]
          : [],
      }),
      first: async () => null,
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
        const message = JSON.parse(String(init?.body ?? '{}')) as SentMessage;
        sent.push(message);
        return new Response(JSON.stringify({ success: true }), { status: 200 });
      },
    },
  };
}

describe('Sequence dispatch', () => {
  it('deve enviar o primeiro passo com cabeçalho List-Unsubscribe assinado', async () => {
    const sent: SentMessage[] = [];

    const result = await processSequenceDispatch(fakeEnv(sent));

    expect(result.success).toBe(true);
    expect(result.sentCount).toBe(1);
    expect(sent).toHaveLength(1);
    expect(sent[0].headers?.['List-Unsubscribe']).toContain('/api/unsubscribe?email=dev%40exemplo.com&token=');
    expect(sent[0].headers?.['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click');
  });

  it('deve escapar o nome do inscrito no corpo do e-mail', async () => {
    const sent: SentMessage[] = [];

    await processSequenceDispatch(fakeEnv(sent));

    expect(sent[0].html).toContain('Olá, &lt;b&gt;Leo&lt;/b&gt;!');
    expect(sent[0].html).not.toContain('Olá, <b>Leo</b>!');
  });

  it('deve marcar o inscrito como bounced quando o envio retorna E_RECIPIENT_SUPPRESSED', async () => {
    const sent: SentMessage[] = [];
    const updates: Array<{ sql: string; bindings: unknown[] }> = [];
    const env = fakeEnv(sent, (sql, bindings) => {
      if (sql.includes("SET status = 'bounced'")) {
        updates.push({ sql, bindings });
      }
    });
    env.EMAIL_ROUTER = {
      fetch: async () => new Response(
        JSON.stringify({
          success: false,
          code: 'E_RECIPIENT_SUPPRESSED',
          error: 'This email address has been suppressed.',
        }),
        { status: 400 }
      ),
    };

    const result = await processSequenceDispatch(env);

    expect(result.success).toBe(true);
    expect(result.sentCount).toBe(0);
    expect(result.details?.[0].status).toBe('suppressed');
    expect(updates).toHaveLength(1);
    expect(updates[0].sql).toContain("status = 'bounced'");
    expect(updates[0].sql).toContain('sequence_enabled = 0');
    expect(updates[0].bindings).toEqual(['dev@exemplo.com']);
  });
});
