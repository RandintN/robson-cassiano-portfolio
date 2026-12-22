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

    const result = await sendEmail(payload, env);

    expect(result).toEqual({ ok: true });
    expect(calledUrl).toBe('http://internal/send');
    expect(authHeader).toBe('Bearer router-secret');
    expect(body).toContain('dev@exemplo.com');
  });

  it('deve encaminhar os cabeçalhos de lista no corpo da requisição', async () => {
    let body = '';
    const env = baseEnv({
      ROUTER_SECRET: 'router-secret',
      EMAIL_ROUTER: {
        fetch: async (_input: RequestInfo | URL, init?: RequestInit) => {
          body = String(init?.body ?? '');
          return new Response(JSON.stringify({ success: true }), { status: 200 });
        },
      },
    });

    const result = await sendEmail(
      {
        ...payload,
        headers: {
          'List-Unsubscribe': '<https://eu.robsoncassiano.software/api/unsubscribe?email=dev%40exemplo.com&token=abc>',
          'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        },
      },
      env
    );

    expect(result).toEqual({ ok: true });
    expect(body).toContain('List-Unsubscribe');
    expect(body).toContain('List-Unsubscribe=One-Click');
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

    const result = await sendEmail(payload, env);

    expect(result.ok).toBe(false);
    expect(result.code).toBe('ROUTER_SECRET_NOT_CONFIGURED');
    expect(called).toBe(false);
  });

  it('não deve despachar quando o service binding EMAIL_ROUTER não está disponível', async () => {
    const result = await sendEmail(payload, baseEnv({ ROUTER_SECRET: 'router-secret' }));

    expect(result.ok).toBe(false);
    expect(result.code).toBe('EMAIL_ROUTER_NOT_CONFIGURED');
  });

  it('deve propagar o código do email-router quando o envio falha', async () => {
    const env = baseEnv({
      ROUTER_SECRET: 'router-secret',
      EMAIL_ROUTER: {
        fetch: async () => new Response(JSON.stringify({ error: 'falha' }), { status: 500 }),
      },
    });

    const result = await sendEmail(payload, env);

    expect(result.ok).toBe(false);
    expect(result.code).toBe('HTTP_500');
    expect(result.message).toBe('falha');
  });

  it('deve propagar E_RECIPIENT_SUPPRESSED do email-router', async () => {
    const env = baseEnv({
      ROUTER_SECRET: 'router-secret',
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
    });

    const result = await sendEmail(payload, env);

    expect(result.ok).toBe(false);
    expect(result.code).toBe('E_RECIPIENT_SUPPRESSED');
    expect(result.message).toBe('This email address has been suppressed.');
  });
});
