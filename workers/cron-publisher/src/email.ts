import { Env, SendMailPayload } from './types';

export async function sendEmail(payload: SendMailPayload, env: Env): Promise<boolean> {
  const fromName = payload.fromName || 'Robson Cassiano';
  const fromAddress = payload.fromAddress || 'contato@robsoncassiano.software';

  if (!env.EMAIL_ROUTER?.fetch) {
    console.error('[Cloudflare Email Router Error]: service binding EMAIL_ROUTER não configurado.');
    return false;
  }

  if (!env.ROUTER_SECRET) {
    console.error('[Cloudflare Email Router Error]: ROUTER_SECRET não configurado no cron-publisher.');
    return false;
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
      return true;
    }

    const err = await response.text();
    console.error('[Cloudflare Email Router Service Error]:', err);
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : String(e);
    console.error('[Cloudflare Email Router Service Fetch Error]:', message);
  }

  return false;
}
