import { Env, SendEmailResult, SendMailPayload } from './types';

export async function sendEmail(payload: SendMailPayload, env: Env): Promise<SendEmailResult> {
  const fromName = payload.fromName || 'Robson Cassiano';
  const fromAddress = payload.fromAddress || 'contato@robsoncassiano.software';

  if (!env.EMAIL_ROUTER?.fetch) {
    const message = 'service binding EMAIL_ROUTER não configurado';
    console.error('[Cloudflare Email Router Error]:', message);
    return { ok: false, code: 'EMAIL_ROUTER_NOT_CONFIGURED', message };
  }

  if (!env.ROUTER_SECRET) {
    const message = 'ROUTER_SECRET não configurado no cron-publisher';
    console.error('[Cloudflare Email Router Error]:', message);
    return { ok: false, code: 'ROUTER_SECRET_NOT_CONFIGURED', message };
  }

  try {
    const response = await env.EMAIL_ROUTER.fetch('http://internal/send', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.ROUTER_SECRET}`,
        ...(payload.headers || {}),
      },
      body: JSON.stringify({
        to: payload.to,
        subject: payload.subject,
        html: payload.html,
        text: payload.text,
        fromName,
        fromAddress,
        headers: payload.headers,
      }),
      signal: AbortSignal.timeout(6000),
    });

    if (response.ok) {
      return { ok: true };
    }

    const err = await response.text();
    let code = `HTTP_${response.status}`;
    let message = err || `HTTP ${response.status}`;

    try {
      const parsed = JSON.parse(err) as { code?: unknown; error?: unknown; message?: unknown };
      if (typeof parsed.code === 'string' && parsed.code.trim()) {
        code = parsed.code;
      }
      if (typeof parsed.error === 'string' && parsed.error.trim()) {
        message = parsed.error;
      } else if (typeof parsed.message === 'string' && parsed.message.trim()) {
        message = parsed.message;
      }
    } catch {
      // Resposta não JSON: mantém o texto original e o código HTTP.
    }

    console.error('[Cloudflare Email Router Service Error]:', err);
    return { ok: false, code, message };
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : String(e);
    console.error('[Cloudflare Email Router Service Fetch Error]:', message);
    return { ok: false, code: 'NETWORK_ERROR', message };
  }
}
