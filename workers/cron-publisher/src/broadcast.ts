import { Env, BroadcastRequest, SendEmailResult } from './types';
import { sendEmail } from './email';
import { markSubscriberSuppressed } from './subscriber-status';
import { escapeHtml, generateUnsubscribeToken, resolveTokenSecret } from './security';

const ARTICLE_ORIGIN = 'https://eu.robsoncassiano.software';
const ALLOWED_CAMPAIGN_ORIGINS = new Set([
  'https://eu.robsoncassiano.software',
  'https://treinamento.robsoncassiano.software',
  'https://robsoncassiano.software',
]);

/** Erro de entrada do operador, distinto de falha de infraestrutura. */
export class BroadcastInputError extends Error {}

/**
 * Teto por chamada. Cada inscrito custa um envio sequencial, então o lote é
 * limitado e a resposta avisa quando a lista não foi coberta inteira.
 */
const BATCH_LIMIT = 200;

interface SubscriberRow {
  id: number;
  email: string;
  name: string;
}

export interface BroadcastResult {
  success: boolean;
  testMode: boolean;
  message: string;
  sentCount: number;
  hasMore: boolean;
  remaining: number;
  nextAfterId: number | null;
}

function validateTargetUrl(rawUrl: string, mode: 'article' | 'campaign'): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new BroadcastInputError(mode === 'campaign' ? 'A URL da campanha é inválida.' : 'A URL do artigo é inválida.');
  }

  if (mode === 'campaign') {
    if (!ALLOWED_CAMPAIGN_ORIGINS.has(parsed.origin)) {
      throw new BroadcastInputError(
        'A URL da campanha precisa pertencer a um domínio autorizado (eu.robsoncassiano.software, treinamento.robsoncassiano.software ou robsoncassiano.software).'
      );
    }
    return parsed;
  }

  // Comparação por origem, não por prefixo: startsWith aceitaria
  // https://eu.robsoncassiano.software.dominio-alheio.com como interno.
  if (parsed.origin !== ARTICLE_ORIGIN) {
    throw new BroadcastInputError('A URL do artigo precisa pertencer obrigatoriamente ao domínio eu.robsoncassiano.software');
  }

  return parsed;
}

function renderCampaignEmail(params: {
  firstName: string;
  safeTitle: string;
  safeUrl: string;
  safeUrlHtml: string;
  unsubLink: string;
  body: BroadcastRequest;
}): { html: string; text: string } {
  const { firstName, safeTitle, safeUrl, safeUrlHtml, unsubLink, body } = params;
  const safeBadge = escapeHtml(body.badge?.trim() || 'Campanha Especial');
  const safeCtaText = escapeHtml(body.ctaText?.trim() || 'Acessar Oferta Agora');
  const rawParagraphs = Array.isArray(body.bodyParagraphs) && body.bodyParagraphs.length > 0
    ? body.bodyParagraphs.map((p) => p.trim()).filter(Boolean)
    : (body.previewText?.trim() ? [body.previewText.trim()] : []);

  const paragraphsHtml = rawParagraphs
    .map(
      (paragraph) =>
        `<p style="font-size: 15px; color: #cbd5e1; margin: 0 0 16px 0; line-height: 1.65;">${escapeHtml(paragraph)}</p>`
    )
    .join('\n            ');

  const box = body.highlightBox;
  const hasHighlight = Boolean(box && (box.label?.trim() || box.code?.trim() || box.text?.trim()));
  const highlightHtml = hasHighlight
    ? `
            <div style="background-color: #141418; padding: 18px; border-radius: 10px; border: 1px solid rgba(223, 177, 91, 0.35); border-left: 4px solid #dfb15b; margin: 20px 0 24px 0;">
              ${box?.label?.trim() ? `<p style="margin: 0 0 8px 0; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: #dfb15b;">${escapeHtml(box.label.trim())}</p>` : ''}
              ${box?.code?.trim() ? `<div style="display: inline-block; background-color: #08080a; color: #f6e0a4; border: 1px dashed #dfb15b; padding: 8px 16px; border-radius: 6px; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 18px; font-weight: 800; letter-spacing: 0.12em; margin-bottom: ${box?.text?.trim() ? '10px' : '0'};">${escapeHtml(box.code.trim())}</div>` : ''}
              ${box?.text?.trim() ? `<p style="margin: 0; font-size: 14px; color: #e2e8f0; line-height: 1.6;">${escapeHtml(box.text.trim())}</p>` : ''}
            </div>`
    : '';

  const html = `
          <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; background-color: #08080a; color: #f4f4f6; padding: 32px 24px; border-radius: 12px; border: 1px solid #252530; line-height: 1.6;">
            <div style="margin-bottom: 20px;">
              <span style="background-color: rgba(223, 177, 91, 0.15); color: #dfb15b; border: 1px solid rgba(223, 177, 91, 0.3); padding: 4px 12px; border-radius: 9999px; font-weight: 800; font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em;">
                ${safeBadge}
              </span>
            </div>
            <h1 style="color: #ffffff; font-size: 22px; line-height: 1.3; margin: 0 0 16px 0;">${safeTitle}</h1>
            <p style="font-size: 15px; color: #cbd5e1; margin: 0 0 16px 0;">
              Olá, ${firstName}!
            </p>
            ${paragraphsHtml}
            ${highlightHtml}
            <div style="margin: 24px 0 28px 0;">
              <a href="${safeUrlHtml}" style="display: inline-block; background: linear-gradient(135deg, #dfb15b, #c99839); color: #08080a; font-weight: 800; text-decoration: none; padding: 14px 28px; border-radius: 8px; font-size: 15px; box-shadow: 0 4px 12px rgba(223, 177, 91, 0.25);">
                ${safeCtaText} &rarr;
              </a>
            </div>
            <p style="font-size: 12px; color: #64748b; border-top: 1px solid #252530; padding-top: 20px; margin-top: 28px;">
              Você recebeu este e-mail como assinante da lista técnica em <a href="https://eu.robsoncassiano.software" style="color: #dfb15b;">eu.robsoncassiano.software</a>.<br />
              <a href="https://eu.robsoncassiano.software/privacidade" style="color: #94a3b8; text-decoration: none;">Política de Privacidade</a> • Para deixar de receber novos comunicados, <a href="${unsubLink}" style="color: #ef4444;">cancele sua inscrição aqui</a>.
            </p>
          </div>
        `;

  const textParts: string[] = [
    `Olá, ${firstName}!`,
    '',
    body.title?.trim() || body.subject.trim(),
    '',
    ...rawParagraphs,
  ];

  if (hasHighlight) {
    textParts.push('');
    if (box?.label?.trim()) textParts.push(box.label.trim());
    if (box?.code?.trim()) textParts.push(`Cupom: ${box.code.trim()}`);
    if (box?.text?.trim()) textParts.push(box.text.trim());
  }

  textParts.push(
    '',
    `${body.ctaText?.trim() || 'Acessar Oferta Agora'}: ${safeUrl}`,
    '',
    'Robson Cassiano',
    'Engenheiro de Software Sênior e Mentor Internacional',
    'eu.robsoncassiano.software',
    '',
    'Privacidade: https://eu.robsoncassiano.software/privacidade',
    `Para cancelar sua inscrição: ${unsubLink}`
  );

  return { html, text: textParts.join('\n') };
}

function renderArticleEmail(params: {
  firstName: string;
  safeTitle: string;
  safePreviewText: string;
  safeUrl: string;
  safeUrlHtml: string;
  unsubLink: string;
  body: BroadcastRequest;
}): { html: string; text: string } {
  const { firstName, safeTitle, safePreviewText, safeUrl, safeUrlHtml, unsubLink, body } = params;

  const html = `
          <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; background-color: #08080a; color: #f4f4f6; padding: 32px 24px; border-radius: 12px; border: 1px solid #252530; line-height: 1.6;">
            <div style="margin-bottom: 20px;">
              <span style="background-color: rgba(223, 177, 91, 0.15); color: #dfb15b; border: 1px solid rgba(223, 177, 91, 0.3); padding: 4px 12px; border-radius: 9999px; font-weight: 800; font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em;">
                Análise Técnica de Engenharia
              </span>
            </div>
            <h1 style="color: #ffffff; font-size: 22px; line-height: 1.3; margin-bottom: 16px;">${safeTitle}</h1>
            <p style="font-size: 15px; color: #cbd5e1; margin-bottom: 20px;">
              Olá, ${firstName}! Decisões de arquitetura e comunicação em equipes internacionais exigem clareza técnica e previsibilidade.
            </p>
            <div style="background-color: #141418; padding: 18px; border-radius: 8px; border-left: 4px solid #dfb15b; margin-bottom: 24px;">
              <p style="margin: 0; font-size: 14px; color: #e2e8f0; line-height: 1.6;">
                ${safePreviewText}
              </p>
            </div>
            <div style="margin-bottom: 28px;">
              <a href="${safeUrlHtml}" style="display: inline-block; background: linear-gradient(135deg, #dfb15b, #c99839); color: #08080a; font-weight: 800; text-decoration: none; padding: 14px 28px; border-radius: 8px; font-size: 15px; box-shadow: 0 4px 12px rgba(223, 177, 91, 0.25);">
                Ler Análise Técnica Completa &rarr;
              </a>
            </div>
            <p style="font-size: 12px; color: #64748b; border-top: 1px solid #252530; padding-top: 20px; margin-top: 28px;">
              Você recebeu este e-mail como assinante da lista técnica em <a href="https://eu.robsoncassiano.software" style="color: #dfb15b;">eu.robsoncassiano.software</a>.<br />
              <a href="https://eu.robsoncassiano.software/privacidade" style="color: #94a3b8; text-decoration: none;">Política de Privacidade</a> • Para deixar de receber novos ensaios, <a href="${unsubLink}" style="color: #ef4444;">cancele sua inscrição aqui</a>.
            </p>
          </div>
        `;

  const text = `Olá, ${firstName}!\n\nDecisões de arquitetura e comunicação em equipes internacionais exigem clareza técnica e previsibilidade:\n\n"${body.title}"\n\n${body.previewText}\n\nAcesse o ensaio completo e os diagramas técnicos no blog:\n${safeUrl}\n\nRobson Cassiano\nEngenheiro de Software Sênior e Mentor Internacional\neu.robsoncassiano.software\n\nPrivacidade: https://eu.robsoncassiano.software/privacidade\nPara cancelar sua inscrição: ${unsubLink}`;

  return { html, text };
}

async function dispatchToRecipient(params: {
  env: Env;
  email: string;
  name: string;
  mode: 'article' | 'campaign';
  safeTitle: string;
  safePreviewText: string;
  safeUrl: string;
  safeUrlHtml: string;
  secret: string;
  body: BroadcastRequest;
}): Promise<SendEmailResult> {
  const { env, email, name, mode, safeTitle, safePreviewText, safeUrl, safeUrlHtml, secret, body } = params;
  const token = await generateUnsubscribeToken(email, secret);
  const unsubLink = `https://eu.robsoncassiano.software/api/unsubscribe?email=${encodeURIComponent(email)}&token=${token}`;
  const firstName = name ? escapeHtml(name.split(' ')[0]) : 'dev';

  const rendered = mode === 'campaign'
    ? renderCampaignEmail({ firstName, safeTitle, safeUrl, safeUrlHtml, unsubLink, body })
    : renderArticleEmail({ firstName, safeTitle, safePreviewText, safeUrl, safeUrlHtml, unsubLink, body });

  return sendEmail({
    // O resultado detalhado preserva o código de erro para a desativação automática de suprimidos.
    to: email,
    subject: body.subject,
    html: rendered.html,
    text: rendered.text,
    headers: {
      'List-Unsubscribe': `<${unsubLink}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    },
  }, env);
}

export async function processBroadcast(env: Env, body: BroadcastRequest): Promise<BroadcastResult> {
  if (!body.subject || !body.articleUrl) {
    throw new BroadcastInputError('Campos subject e articleUrl são obrigatórios.');
  }

  const mode: 'article' | 'campaign' = body.mode === 'campaign' ? 'campaign' : 'article';
  const targetUrl = validateTargetUrl(body.articleUrl, mode);
  const safeUrl = targetUrl.toString();
  const safeUrlHtml = escapeHtml(safeUrl);

  const safeTitle = escapeHtml(body.title ? body.title.trim() : body.subject.trim());
  const safePreviewText = escapeHtml(body.previewText ? body.previewText.trim() : '');
  const secret = resolveTokenSecret(env);
  if (!secret) {
    throw new Error('ADMIN_SECRET ou CRON_SECRET não configurado para assinar links de descadastro.');
  }

  if (body.testEmail !== undefined) {
    const testEmail = body.testEmail.trim();
    if (!testEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(testEmail)) {
      throw new BroadcastInputError('O e-mail de teste informado é inválido.');
    }

    const delivery = await dispatchToRecipient({
      env,
      email: testEmail,
      name: body.testName?.trim() || 'Robson',
      mode,
      safeTitle,
      safePreviewText,
      safeUrl,
      safeUrlHtml,
      secret,
      body,
    });

    return {
      success: delivery.ok,
      testMode: true,
      message: delivery.ok
        ? `E-mail de teste enviado para ${testEmail}.`
        : `Falha ao enviar e-mail de teste para ${testEmail}.`,
      sentCount: delivery.ok ? 1 : 0,
      hasMore: false,
      remaining: 0,
      nextAfterId: null,
    };
  }

  if (!env.DB) {
    throw new Error('Banco D1 não configurado no ambiente do Worker.');
  }

  if (body.afterId !== undefined && (!Number.isInteger(body.afterId) || body.afterId < 0)) {
    throw new BroadcastInputError('O cursor afterId precisa ser um número inteiro não negativo.');
  }

  const afterId = body.afterId ?? 0;
  const sourceFilter = body.source?.trim() || '';

  // Busca inscritos ativos com limite defensivo de lote para estabilidade de runtime
  let results: SubscriberRow[] = [];
  if (afterId === 0 && !sourceFilter) {
    const query = await env.DB.prepare(
      `SELECT id, email, name FROM subscribers WHERE status = 'active' ORDER BY id ASC LIMIT ${BATCH_LIMIT}`
    ).all<SubscriberRow>();
    results = query.results ?? [];
  } else {
    const conditions = ["status = 'active'", 'id > ?'];
    const bindings: (string | number)[] = [afterId];
    if (sourceFilter) {
      conditions.push('source = ?');
      bindings.push(sourceFilter);
    }
    const query = await env.DB.prepare(
      `SELECT id, email, name FROM subscribers WHERE ${conditions.join(' AND ')} ORDER BY id ASC LIMIT ${BATCH_LIMIT}`
    ).bind(...bindings).all<SubscriberRow>();
    results = query.results ?? [];
  }

  let sentCount = 0;
  let lastProcessedId: number | null = null;

  if (results.length > 0) {
    for (const subscriber of results) {
      lastProcessedId = subscriber.id;
      try {
        const delivery = await dispatchToRecipient({
          env,
          email: subscriber.email,
          name: subscriber.name,
          mode,
          safeTitle,
          safePreviewText,
          safeUrl,
          safeUrlHtml,
          secret,
          body,
        });

        if (delivery.ok) {
          sentCount++;
          continue;
        }

        if (delivery.code === 'E_RECIPIENT_SUPPRESSED') {
          const marked = await markSubscriberSuppressed(env, subscriber.email);
          console.warn(`[Broadcast Suppression] subscriber_id=${subscriber.id} bounced marked=${marked}`);
        } else {
          console.error(
            `[Broadcast Dispatch Error] subscriber_id=${subscriber.id}:`,
            delivery.code || 'UNKNOWN',
            delivery.message || ''
          );
        }
      } catch (e) {
        console.error(`[Broadcast Dispatch Error] subscriber_id=${subscriber.id}:`, e);
      }
    }
  }

  // Registra envio
  await env.DB.prepare(
    "INSERT INTO newsletters_sent (article_slug, subject, sent_count) VALUES (?, ?, ?)"
  ).bind(body.articleSlug || 'custom', body.subject, sentCount).run();

  const batchFull = results.length >= BATCH_LIMIT;
  let remaining = 0;

  if (batchFull) {
    if (afterId === 0 && !sourceFilter) {
      const counted = await env.DB.prepare(
        "SELECT COUNT(*) AS total FROM subscribers WHERE status = 'active'"
      ).first<{ total: number }>();
      remaining = Math.max((counted?.total ?? 0) - sentCount, 0);
    } else if (lastProcessedId !== null) {
      const conditions = ["status = 'active'", 'id > ?'];
      const bindings: (string | number)[] = [lastProcessedId];
      if (sourceFilter) {
        conditions.push('source = ?');
        bindings.push(sourceFilter);
      }
      const counted = await env.DB.prepare(
        `SELECT COUNT(*) AS total FROM subscribers WHERE ${conditions.join(' AND ')}`
      ).bind(...bindings).first<{ total: number }>();
      remaining = counted?.total ?? 0;
    }
  }

  const nextAfterId = remaining > 0 && lastProcessedId !== null ? lastProcessedId : null;

  return {
    success: true,
    testMode: false,
    message: remaining > 0
      ? `Lote de ${sentCount} e-mails enviado. Restam ${remaining} inscritos ativos fora deste lote.`
      : `Newsletter enviada com sucesso para ${sentCount} inscritos.`,
    sentCount,
    hasMore: remaining > 0,
    remaining,
    nextAfterId,
  };
}
