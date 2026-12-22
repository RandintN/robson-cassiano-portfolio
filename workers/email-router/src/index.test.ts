import { describe, it, expect } from 'bun:test';
import worker, { type Env, type EmailMessageBuilder } from './index';

const ROUTER_SECRET = 'router-secret';
const payload = {
  to: 'dev@exemplo.com',
  subject: 'Assunto',
  html: '<p>Oi</p>',
};

function sendRequest(
  headers: Record<string, string> = {},
  body: Record<string, unknown> = payload
): Request {
  return new Request('http://internal/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
}

function envWith(sent: EmailMessageBuilder[], secret?: string): Env {
  return {
    ROUTER_SECRET: secret,
    EMAIL: {
      send: async (message: EmailMessageBuilder) => {
        sent.push(message);
        return { messageId: 'msg-1' };
      },
    },
  };
}

describe('Email Router Worker', () => {
  it('deve rejeitar métodos diferentes de POST', async () => {
    const res = await worker.fetch(new Request('http://internal/send', { method: 'GET' }), envWith([]));
    expect(res.status).toBe(405);
  });

  it('deve falhar fechado quando ROUTER_SECRET não está configurado', async () => {
    const sent: EmailMessageBuilder[] = [];
    const res = await worker.fetch(sendRequest(), envWith(sent, undefined));

    expect(res.status).toBe(500);
    expect(sent).toHaveLength(0);
  });

  it('deve rejeitar requisição sem Bearer token', async () => {
    const sent: EmailMessageBuilder[] = [];
    const res = await worker.fetch(sendRequest(), envWith(sent, ROUTER_SECRET));

    expect(res.status).toBe(401);
    expect(sent).toHaveLength(0);
  });

  it('deve rejeitar Bearer token inválido', async () => {
    const sent: EmailMessageBuilder[] = [];
    const res = await worker.fetch(sendRequest({ Authorization: 'Bearer errado' }), envWith(sent, ROUTER_SECRET));

    expect(res.status).toBe(401);
    expect(sent).toHaveLength(0);
  });

  it('deve enviar e-mail com Bearer token válido', async () => {
    const sent: EmailMessageBuilder[] = [];
    const res = await worker.fetch(
      sendRequest({ Authorization: `Bearer ${ROUTER_SECRET}` }),
      envWith(sent, ROUTER_SECRET)
    );

    expect(res.status).toBe(200);
    const body = (await res.json()) as { success: boolean; messageId: string };
    expect(body.success).toBe(true);
    expect(body.messageId).toBe('msg-1');
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe('dev@exemplo.com');
    expect(sent[0].subject).toBe('Assunto');
  });

  it('deve rejeitar fromAddress que não seja string', async () => {
    const sent: EmailMessageBuilder[] = [];
    const res = await worker.fetch(
      sendRequest(
        { Authorization: `Bearer ${ROUTER_SECRET}` },
        { ...payload, fromAddress: 123 }
      ),
      envWith(sent, ROUTER_SECRET)
    );

    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toContain('fromAddress deve ser uma string');
    expect(sent).toHaveLength(0);
  });

  it('deve rejeitar fromAddress com string de e-mail inválida', async () => {
    const sent: EmailMessageBuilder[] = [];
    const res = await worker.fetch(
      sendRequest(
        { Authorization: `Bearer ${ROUTER_SECRET}` },
        { ...payload, fromAddress: 'nao-e-um-email' }
      ),
      envWith(sent, ROUTER_SECRET)
    );

    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toContain('endereço de e-mail válido');
    expect(sent).toHaveLength(0);
  });

  it('deve encaminhar fromAddress e fromName válidos', async () => {
    const sent: EmailMessageBuilder[] = [];
    const res = await worker.fetch(
      sendRequest(
        { Authorization: `Bearer ${ROUTER_SECRET}` },
        { ...payload, fromName: 'Robson', fromAddress: 'contato@robsoncassiano.software' }
      ),
      envWith(sent, ROUTER_SECRET)
    );

    expect(res.status).toBe(200);
    expect(sent).toHaveLength(1);
    expect(sent[0].from).toEqual({ name: 'Robson', email: 'contato@robsoncassiano.software' });
  });

  it('deve rejeitar fromName que não seja string', async () => {
    const sent: EmailMessageBuilder[] = [];
    const res = await worker.fetch(
      sendRequest(
        { Authorization: `Bearer ${ROUTER_SECRET}` },
        { ...payload, fromName: ['Robson'] }
      ),
      envWith(sent, ROUTER_SECRET)
    );

    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toContain('fromName deve ser uma string');
    expect(sent).toHaveLength(0);
  });

  it('deve rejeitar remetente fora da lista permitida', async () => {
    const sent: EmailMessageBuilder[] = [];
    const res = await worker.fetch(
      sendRequest(
        { Authorization: `Bearer ${ROUTER_SECRET}` },
        { ...payload, fromAddress: 'outro@exemplo.com' }
      ),
      envWith(sent, ROUTER_SECRET)
    );

    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toContain('remetentes permitidos');
    expect(sent).toHaveLength(0);
  });

  it('deve encaminhar cabeçalhos de lista para o binding EMAIL', async () => {
    const sent: EmailMessageBuilder[] = [];
    const res = await worker.fetch(
      sendRequest(
        { Authorization: `Bearer ${ROUTER_SECRET}` },
        {
          ...payload,
          headers: {
            'List-Unsubscribe': '<https://eu.robsoncassiano.software/api/unsubscribe?email=dev%40exemplo.com&token=abc>',
            'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
          },
        }
      ),
      envWith(sent, ROUTER_SECRET)
    );

    expect(res.status).toBe(200);
    expect(sent).toHaveLength(1);
    expect(sent[0].headers).toEqual({
      'List-Unsubscribe': '<https://eu.robsoncassiano.software/api/unsubscribe?email=dev%40exemplo.com&token=abc>',
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    });
  });

  it('deve rejeitar cabeçalhos com valores inválidos', async () => {
    const sent: EmailMessageBuilder[] = [];
    const res = await worker.fetch(
      sendRequest(
        { Authorization: `Bearer ${ROUTER_SECRET}` },
        { ...payload, headers: { 'List-Unsubscribe': 'valor\r\ninjetado' } }
      ),
      envWith(sent, ROUTER_SECRET)
    );

    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toContain('Valor inválido para o cabeçalho List-Unsubscribe');
    expect(sent).toHaveLength(0);
  });

  it('deve rejeitar headers que não sejam objeto', async () => {
    const sent: EmailMessageBuilder[] = [];
    const res = await worker.fetch(
      sendRequest(
        { Authorization: `Bearer ${ROUTER_SECRET}` },
        { ...payload, headers: ['List-Unsubscribe'] }
      ),
      envWith(sent, ROUTER_SECRET)
    );

    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toContain('headers deve ser um objeto');
    expect(sent).toHaveLength(0);
  });
});
