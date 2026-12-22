import { Env } from './types';
import { sendEmail } from './email';
import { escapeHtml } from './security';

export interface AdminAlert {
  source?: string;
  title?: string;
  message?: string;
  details?: unknown;
  url?: string;
}

const DEFAULT_ADMIN_EMAIL = 'robson.cassiano.pro@gmail.com';

function formatDetails(details: unknown): string {
  if (details === undefined || details === null) return '';
  if (typeof details === 'string') return details;
  try {
    return JSON.stringify(details, null, 2);
  } catch {
    return String(details);
  }
}

export async function sendAdminAlert(env: Env, alert: AdminAlert): Promise<boolean> {
  const to = (env.ADMIN_EMAIL || DEFAULT_ADMIN_EMAIL).trim();
  if (!to) {
    console.error('[Admin Alert Error]: ADMIN_EMAIL não configurado.');
    return false;
  }

  const source = (alert.source || 'project').replace(/[\r\n]+/g, ' ').trim();
  const title = (alert.title || 'Erro detectado').replace(/[\r\n]+/g, ' ').trim();
  const message = (alert.message || 'Erro sem descrição').trim();
  const details = formatDetails(alert.details).trim();
  const url = (alert.url || '').trim();

  const subject = `[Portfólio] ${title} (${source})`;
  const textParts = [
    `Fonte: ${source}`,
    `Erro: ${title}`,
    '',
    message,
  ];
  if (details) textParts.push('', 'Detalhes:', details);
  if (url) textParts.push('', `URL: ${url}`);
  textParts.push('', `Gerado em: ${new Date().toISOString()}`);

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 680px; margin: 0 auto; background: #08080a; color: #f4f4f6; padding: 28px; border-radius: 10px; border: 1px solid #252530; line-height: 1.6;">
      <p style="margin: 0 0 8px; color: #ef4444; font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.06em;">Alerta de erro no portfólio</p>
      <h1 style="margin: 0 0 16px; font-size: 20px; color: #fff;">${escapeHtml(title)}</h1>
      <p style="margin: 0 0 16px; color: #cbd5e1;"><strong>Fonte:</strong> ${escapeHtml(source)}</p>
      <p style="margin: 0 0 16px; white-space: pre-wrap; color: #e2e8f0;">${escapeHtml(message)}</p>
      ${details ? `<pre style="margin: 16px 0; padding: 14px; background: #141418; border: 1px solid #252530; border-radius: 8px; color: #cbd5e1; white-space: pre-wrap; word-break: break-word; font-size: 12px;">${escapeHtml(details)}</pre>` : ''}
      ${url ? `<p style="margin: 0 0 16px;"><a href="${escapeHtml(url)}" style="color: #dfb15b;">Abrir ocorrência</a></p>` : ''}
      <p style="margin: 20px 0 0; color: #64748b; font-size: 12px;">Gerado em ${escapeHtml(new Date().toISOString())}</p>
    </div>`;

  const delivery = await sendEmail({ to, subject, html, text: textParts.join('\n') }, env);
  if (!delivery.ok) {
    console.error(`[Admin Alert Error]: ${delivery.code || 'UNKNOWN'} ${delivery.message || ''}`);
    return false;
  }
  return true;
}

export async function notifyAdminError(
  env: Env,
  source: string,
  title: string,
  error: unknown,
  details?: unknown
): Promise<void> {
  const message = error instanceof Error ? error.message : String(error);
  const stack = error instanceof Error && error.stack ? error.stack : undefined;
  await sendAdminAlert(env, {
    source,
    title,
    message,
    details: details ?? stack,
  });
}
