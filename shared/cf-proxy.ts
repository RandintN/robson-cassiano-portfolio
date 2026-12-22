export interface CronPublisherEnv {
  CRON_PUBLISHER?: { fetch: typeof fetch };
}

const FALLBACK_ORIGIN = 'https://robson-cassiano-cron-publisher.robson-cassiano.workers.dev';

function forwardedHeaders(request: Request): Headers {
  const headers = new Headers(request.headers);
  if (!headers.has('X-Forwarded-Host')) {
    headers.set('X-Forwarded-Host', request.headers.get('Host') || 'eu.robsoncassiano.software');
  }
  return headers;
}

/**
 * Encaminha a requisição e devolve a resposta do destino com os cabeçalhos
 * intactos. A política CORS pertence ao worker de destino e nunca é fabricada aqui.
 */
export async function proxyWithFetch(
  request: Request,
  targetUrl: string,
  errorMessage: string
): Promise<Response> {
  try {
    const res = await fetch(targetUrl, {
      method: request.method,
      headers: forwardedHeaders(request),
      body: request.method === 'GET' || request.method === 'HEAD' ? undefined : request.body,
    });
    return new Response(res.body, {
      status: res.status,
      headers: res.headers,
    });
  } catch (err) {
    console.error('[Proxy Fetch Error]:', err);
    return new Response(JSON.stringify({ error: errorMessage }), {
      status: 502,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}

export async function proxyToCronPublisher(
  request: Request,
  env: CronPublisherEnv,
  targetPath: string,
  errorMessage: string
): Promise<Response> {
  if (env.CRON_PUBLISHER) {
    try {
      return await env.CRON_PUBLISHER.fetch(`http://internal${targetPath}`, request.clone());
    } catch (err) {
      console.error('[CRON_PUBLISHER Service Binding Error]:', err);
    }
  }

  return proxyWithFetch(request, `${FALLBACK_ORIGIN}${targetPath}`, errorMessage);
}
