import { Env } from './types';

/**
 * Desativa no D1 um assinante que a Cloudflare marcou como suprimido.
 * Mantém o status compatível com o schema existente ('bounced') e desliga
 * qualquer envio futuro da sequência automatizada.
 */
export async function markSubscriberSuppressed(env: Env, email: string): Promise<boolean> {
  if (!env.DB) {
    return false;
  }

  try {
    const result = await env.DB.prepare(
      `UPDATE subscribers
       SET status = 'bounced',
           sequence_enabled = 0
       WHERE LOWER(email) = LOWER(?)
         AND status = 'active'`
    ).bind(email).run();

    return Boolean(result.meta?.changes);
  } catch (err) {
    console.error('[Subscriber Suppression Update Error]:', err);
    return false;
  }
}
