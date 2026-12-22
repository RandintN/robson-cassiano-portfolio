import { describe, it, expect } from 'bun:test';
import { handleUnsubscribe } from './unsubscribe';
import { generateUnsubscribeToken } from './security';
import { Env } from './types';

const SECRET = 'segredo-de-teste';

function baseEnv(overrides: Partial<Env> = {}): Env {
  return {
    YOUTUBE_CLIENT_ID: '',
    YOUTUBE_CLIENT_SECRET: '',
    YOUTUBE_REFRESH_TOKEN: '',
    GITHUB_TOKEN: '',
    ...overrides,
  };
}

function fakeDb(onRun: (email: string) => void) {
  return {
    prepare: (sql: string) => {
      expect(sql).toContain("UPDATE subscribers SET status = 'unsubscribed'");
      return {
        bind: (email: string) => ({
          run: async () => {
            onRun(email);
            return { meta: { changes: 1 } };
          },
        }),
      };
    },
  } as unknown as D1Database;
}

describe('Unsubscribe Handler', () => {
  it('deve retornar 400 se o e-mail não for informado no GET', async () => {
    const req = new Request('https://worker.internal/api/unsubscribe', { method: 'GET' });
    const res = await handleUnsubscribe(req, baseEnv());

    expect(res.status).toBe(400);
    const body = (await res.json()) as { error?: string };
    expect(body.error).toBeDefined();
    expect(body.error).toContain('Informe o endereço de e-mail');
  });

  it('deve exigir token no GET', async () => {
    const req = new Request('https://worker.internal/api/unsubscribe?email=dev@exemplo.com', {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    const res = await handleUnsubscribe(req, baseEnv({ ADMIN_SECRET: SECRET }));

    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toContain('Token de descadastro obrigatório');
  });

  it('deve exibir confirmação no GET com token válido sem alterar o banco', async () => {
    let queryExecuted = false;
    const env = baseEnv({ ADMIN_SECRET: SECRET, DB: fakeDb(() => { queryExecuted = true; }) });
    const token = await generateUnsubscribeToken('dev@exemplo.com', SECRET);
    const req = new Request(
      `https://worker.internal/api/unsubscribe?email=dev@exemplo.com&token=${token}`,
      { method: 'GET' }
    );

    const res = await handleUnsubscribe(req, env);

    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toContain('text/html');
    const html = await res.text();
    expect(html).toContain('Confirmar descadastro?');
    expect(html).toContain('dev@exemplo.com');
    expect(html).toContain('method="POST"');
    expect(html).toContain(`value="${token}"`);
    expect(html).not.toContain('—');
    expect(html).not.toContain('–');
    expect(queryExecuted).toBe(false);
  });

  it('deve retornar JSON de confirmação pendente quando o GET pede JSON', async () => {
    const env = baseEnv({ ADMIN_SECRET: SECRET });
    const token = await generateUnsubscribeToken('dev@exemplo.com', SECRET);
    const req = new Request(
      `https://worker.internal/api/unsubscribe?email=dev@exemplo.com&token=${token}`,
      { method: 'GET', headers: { Accept: 'application/json' } }
    );

    const res = await handleUnsubscribe(req, env);

    expect(res.status).toBe(200);
    const body = (await res.json()) as { success: boolean; requiresConfirmation: boolean };
    expect(body.success).toBe(false);
    expect(body.requiresConfirmation).toBe(true);
  });

  it('deve executar o descadastro no POST com JSON e token válido', async () => {
    let executedEmail = '';
    const env = baseEnv({
      ADMIN_SECRET: SECRET,
      DB: fakeDb((email) => { executedEmail = email; }),
    });
    const token = await generateUnsubscribeToken('rfc8058@exemplo.com', SECRET);
    const req = new Request('https://worker.internal/api/unsubscribe', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ email: 'rfc8058@exemplo.com', token }),
    });

    const res = await handleUnsubscribe(req, env);

    expect(res.status).toBe(200);
    const data = (await res.json()) as { success: boolean };
    expect(data.success).toBe(true);
    expect(executedEmail).toBe('rfc8058@exemplo.com');
  });

  it('deve suportar RFC 8058 One-Click Unsubscribe via POST de formulário com token na URL', async () => {
    let executedEmail = '';
    const env = baseEnv({
      ADMIN_SECRET: SECRET,
      DB: fakeDb((email) => { executedEmail = email; }),
    });
    const token = await generateUnsubscribeToken('dev@exemplo.com', SECRET);
    const req = new Request(
      `https://worker.internal/api/unsubscribe?email=dev%40exemplo.com&token=${token}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'List-Unsubscribe=One-Click',
      }
    );

    const res = await handleUnsubscribe(req, env);

    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toContain('text/html');
    const html = await res.text();
    expect(html).toContain('Inscrição Encerrada com Sucesso');
    expect(html).toContain('dev@exemplo.com');
    expect(executedEmail).toBe('dev@exemplo.com');
  });

  it('deve rejeitar token inválido com segredo configurado', async () => {
    const req = new Request(
      'https://worker.internal/api/unsubscribe?email=dev@exemplo.com&token=deadbeefdeadbeefdeadbeefdeadbeef',
      { method: 'GET', headers: { Accept: 'application/json' } }
    );

    const res = await handleUnsubscribe(req, baseEnv({ ADMIN_SECRET: SECRET }));

    expect(res.status).toBe(403);
    const body = (await res.json()) as { error: string };
    expect(body.error).toContain('Token de descadastro inválido');
  });

  it('deve falhar fechado com 503 quando o segredo não está configurado', async () => {
    const token = await generateUnsubscribeToken('dev@exemplo.com', SECRET);
    const req = new Request(
      `https://worker.internal/api/unsubscribe?email=dev@exemplo.com&token=${token}`,
      { method: 'GET', headers: { Accept: 'application/json' } }
    );

    const res = await handleUnsubscribe(req, baseEnv());

    expect(res.status).toBe(503);
    const body = (await res.json()) as { error: string };
    expect(body.error).toContain('temporariamente indisponível');
  });

  it('deve rejeitar métodos diferentes de GET e POST', async () => {
    const req = new Request('https://worker.internal/api/unsubscribe?email=dev@exemplo.com', {
      method: 'DELETE',
    });

    const res = await handleUnsubscribe(req, baseEnv({ ADMIN_SECRET: SECRET }));

    expect(res.status).toBe(405);
  });

  it('não deve gerar token sem segredo', async () => {
    await expect(generateUnsubscribeToken('dev@exemplo.com', '')).rejects.toThrow('Segredo');
  });
});
