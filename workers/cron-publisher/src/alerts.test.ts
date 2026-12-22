import { describe, expect, it } from 'bun:test';
import worker from './index';
import { sendAdminAlert } from './alerts';
import { Env } from './types';

function createEnv(overrides: Partial<Env> = {}): { env: Env; sent: Array<{ to: string; subject: string; text: string }> } {
  const sent: Array<{ to: string; subject: string; text: string }> = [];
  const env: Env = {
    YOUTUBE_CLIENT_ID: 'client',
    YOUTUBE_CLIENT_SECRET: 'secret',
    YOUTUBE_REFRESH_TOKEN: 'refresh',
    GITHUB_TOKEN: 'github',
    ADMIN_SECRET: 'admin-secret',
    ROUTER_SECRET: 'router-secret',
    EMAIL_ROUTER: {
      fetch: async (_input, init) => {
        const body = JSON.parse(String(init?.body ?? '{}')) as { to: string; subject: string; text?: string };
        sent.push({ to: body.to, subject: body.subject, text: body.text || '' });
        return new Response(JSON.stringify({ success: true }), { status: 200 });
      },
    },
    ...overrides,
  };
  return { env, sent };
}

describe('admin email alerts', () => {
  it('envia alerta para o e-mail administrativo padrão', async () => {
    const { env, sent } = createEnv();
    const ok = await sendAdminAlert(env, {
      source: 'build',
      title: 'Build falhou',
      message: 'A validação encontrou erros.',
      details: { stage: 'validate' },
    });
    expect(ok).toBe(true);
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe('robson.cassiano.pro@gmail.com');
    expect(sent[0].subject).toContain('Build falhou');
    expect(sent[0].text).toContain('A validação encontrou erros.');
  });

  it('exige autenticação e envia alerta pela rota /api/alert', async () => {
    const { env, sent } = createEnv({ ADMIN_EMAIL: 'admin@example.com' });
    const ctx = { waitUntil: () => {}, passThroughOnException: () => {} } as unknown as ExecutionContext;

    const unauthorized = await worker.fetch(
      new Request('https://worker.local/api/alert', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: 'erro' }),
      }),
      env,
      ctx
    );
    expect(unauthorized.status).toBe(401);

    const authorized = await worker.fetch(
      new Request('https://worker.local/api/alert', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer admin-secret' },
        body: JSON.stringify({ source: 'pages-build', title: 'Erro de deploy', message: 'Falha no build.' }),
      }),
      env,
      ctx
    );
    expect(authorized.status).toBe(200);
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe('admin@example.com');
  });

  it('retorna 400 sem message na rota de alerta', async () => {
    const { env } = createEnv();
    const ctx = { waitUntil: () => {}, passThroughOnException: () => {} } as unknown as ExecutionContext;
    const res = await worker.fetch(
      new Request('https://worker.local/api/alert', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer admin-secret' },
        body: JSON.stringify({ title: 'sem mensagem' }),
      }),
      env,
      ctx
    );
    expect(res.status).toBe(400);
  });
});
