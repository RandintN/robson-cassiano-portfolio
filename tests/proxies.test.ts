/**
 * Os proxies de /api são camada de transporte: a política CORS vem do worker e não
 * pode ser sobrescrita no caminho. Nenhum proxy pode fabricar `*` quando o destino
 * omite o cabeçalho.
 */
import { afterEach, describe, it, expect, mock } from 'bun:test';
import { onRequest as subscribeProxy } from '../functions/api/subscribe';
import { onRequest as unsubscribeProxy } from '../functions/api/unsubscribe';
import { onRequestPost as broadcastProxy } from '../functions/api/broadcast';
import { onRequestPost as dispatchProxy } from '../functions/api/sequence/dispatch';
import { onRequestPost as previewProxy } from '../functions/api/sequence/preview';

const realFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = realFetch;
});

interface ProxyContext {
  request: Request;
  env: { CRON_PUBLISHER?: { fetch: typeof fetch } };
}

function call<T>(handler: (context: T) => Promise<Response>, context: ProxyContext): Promise<Response> {
  return handler(context as unknown as T);
}

function workerResponse(withCors = true): Response {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (withCors) {
    headers['Access-Control-Allow-Origin'] = 'https://eu.robsoncassiano.software';
    headers.Vary = 'Origin';
  }
  return new Response(JSON.stringify({ success: true }), { status: 200, headers });
}

function makeContext(method: 'GET' | 'POST', url: string, env: ProxyContext['env']): ProxyContext {
  const body = method === 'POST' ? JSON.stringify({ ok: true }) : undefined;
  return {
    request: new Request(url, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body,
    }),
    env,
  };
}

const cronProxyCases: Array<{
  name: string;
  handler: (context: never) => Promise<Response>;
  method: 'GET' | 'POST';
  url: string;
  workerPath: string;
}> = [
  {
    name: 'unsubscribe',
    handler: unsubscribeProxy as (context: never) => Promise<Response>,
    method: 'GET',
    url: 'https://eu.robsoncassiano.software/api/unsubscribe?email=a%40b.com&token=abc',
    workerPath: '/api/unsubscribe?email=a%40b.com&token=abc',
  },
  {
    name: 'broadcast',
    handler: broadcastProxy as (context: never) => Promise<Response>,
    method: 'POST',
    url: 'https://eu.robsoncassiano.software/api/broadcast',
    workerPath: '/api/broadcast',
  },
  {
    name: 'sequence dispatch',
    handler: dispatchProxy as (context: never) => Promise<Response>,
    method: 'POST',
    url: 'https://eu.robsoncassiano.software/api/sequence/dispatch',
    workerPath: '/api/sequence/dispatch',
  },
  {
    name: 'sequence preview',
    handler: previewProxy as (context: never) => Promise<Response>,
    method: 'POST',
    url: 'https://eu.robsoncassiano.software/api/sequence/preview',
    workerPath: '/api/sequence/preview',
  },
];

describe('Proxies CRON_PUBLISHER', () => {
  for (const scenario of cronProxyCases) {
    it(`${scenario.name}: repassa a origem restrita e o Vary pelo service binding`, async () => {
      let calledUrl = '';
      const binding = {
        fetch: async (input: RequestInfo | URL) => {
          calledUrl = String(input);
          return workerResponse(true);
        },
      };

      const res = await call(scenario.handler, makeContext(scenario.method, scenario.url, { CRON_PUBLISHER: binding }));

      expect(calledUrl).toBe(`http://internal${scenario.workerPath}`);
      expect(res.headers.get('Access-Control-Allow-Origin')).toBe('https://eu.robsoncassiano.software');
      expect(res.headers.get('Vary')).toBe('Origin');
    });

    it(`${scenario.name}: não fabrica curinga no fallback HTTPS quando o worker omite CORS`, async () => {
      const fetchMock = mock(async () => workerResponse(false));
      globalThis.fetch = fetchMock as unknown as typeof fetch;

      const res = await call(scenario.handler, makeContext(scenario.method, scenario.url, {}));

      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(res.headers.get('Access-Control-Allow-Origin')).toBeNull();

      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe(`https://robson-cassiano-cron-publisher.robson-cassiano.workers.dev${scenario.workerPath}`);
      expect(new Headers(init.headers).get('X-Forwarded-Host')).toBe('eu.robsoncassiano.software');
    });
  }

  it('preserva a origem restrita vinda do fallback HTTPS', async () => {
    const fetchMock = mock(async () => workerResponse(true));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const res = await call(
      broadcastProxy as (context: never) => Promise<Response>,
      makeContext('POST', 'https://eu.robsoncassiano.software/api/broadcast', {})
    );

    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('https://eu.robsoncassiano.software');
    expect(res.headers.get('Vary')).toBe('Origin');
  });

  it('retorna 502 sem curinga quando o fallback HTTPS falha', async () => {
    const fetchMock = mock(async () => {
      throw new Error('network down');
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const res = await call(
      dispatchProxy as (context: never) => Promise<Response>,
      makeContext('POST', 'https://eu.robsoncassiano.software/api/sequence/dispatch', {})
    );

    expect(res.status).toBe(502);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });
});

describe('Proxy de /api/subscribe', () => {
  it('repassa a origem restrita do capture-worker e encaminha X-Forwarded-Host', async () => {
    const fetchMock = mock(async () => workerResponse(true));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const context = makeContext('POST', 'https://eu.robsoncassiano.software/api/subscribe', {});
    context.request.headers.set('Host', 'eu.robsoncassiano.software');
    const res = await call(subscribeProxy as (context: never) => Promise<Response>, context);

    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('https://eu.robsoncassiano.software');
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://capture.robsoncassiano.software/api/subscribe');
    expect(new Headers(init.headers).get('X-Forwarded-Host')).toBe('eu.robsoncassiano.software');
  });

  it('não fabrica curinga quando o capture-worker omite CORS', async () => {
    const fetchMock = mock(async () => workerResponse(false));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const res = await call(
      subscribeProxy as (context: never) => Promise<Response>,
      makeContext('POST', 'https://eu.robsoncassiano.software/api/subscribe', {})
    );

    expect(res.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });

  it('retorna 502 sem curinga quando o capture-worker está inacessível', async () => {
    const fetchMock = mock(async () => {
      throw new Error('network down');
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const res = await call(
      subscribeProxy as (context: never) => Promise<Response>,
      makeContext('POST', 'https://eu.robsoncassiano.software/api/subscribe', {})
    );

    expect(res.status).toBe(502);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });
});
