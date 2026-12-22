import { describe, it, expect } from 'bun:test';
import { sendEmail } from './email';
import { Env } from './types';

function baseEnv(overrides: Partial<Env> = {}): Env {
  return {
    YOUTUBE_CLIENT_ID: '',
    YOUTUBE_CLIENT_SECRET: '',
    YOUTUBE_REFRESH_TOKEN: '',
    GITHUB_TOKEN: '',
    ...overrides,
  };
}

const payload = {
  to: 'dev@exemplo.com',
  subject: 'Assunto',
  html: '<p>Oi</p>',
};

describe('sendEmail e autenticação do email-router', () => {
  it('deve enviar Authorization Bearer ao email-router pelo service binding', async () => {
    let calledUrl = '';
    let authHeader: string | null = null;
    let body = '';

    const env = baseEnv({
      ROUTER_SECRET: 'router-secret',
      EMAIL_ROUTER: {
        fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
          calledUrl = String(input);
          authHeader = new Headers(init?.headers).get('Authorization');
          body = String(init?.body ?? '');
          return new Response(JSON.stringify({ success: true }), { status: 200 });
        },
      },
    });

    const ok = await sendEmail(payload, env);

    expect(ok).toBe(true);
    expect(calledUrl).toBe('http://internal/send');
    expect(authHeader).toBe('Bearer router-secret');
    expect(body).toContain('dev@exemplo.com');
  });

  it('não deve chamar o email-router sem ROUTER_SECRET', async () => {
    let called = false;
    const env = baseEnv({
      EMAIL_ROUTER: {
        fetch: async () => {
          called = true;
          return new Response('{}', { status: 200 });
        },
      },
    });

    const ok = await sendEmail(payload, env);

    expect(ok).toBe(false);
    expect(called).toBe(false);
  });

  it('não deve despachar quando o service binding EMAIL_ROUTER não está disponível', async () => {
    const ok = await sendEmail(payload, baseEnv({ ROUTER_SECRET: 'router-secret' }));

    expect(ok).toBe(false);
  });

  it('deve retornar false quando o email-router responde erro', async () => {
    const env = baseEnv({
      ROUTER_SECRET: 'router-secret',
      EMAIL_ROUTER: {
        fetch: async () => new Response(JSON.stringify({ error: 'falha' }), { status: 500 }),
      },
    });

    const ok = await sendEmail(payload, env);

    expect(ok).toBe(false);
  });
});
