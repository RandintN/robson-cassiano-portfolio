export interface EmailAddress {
  email: string;
  name?: string;
}

export interface EmailMessageBuilder {
  to: string | EmailAddress | (string | EmailAddress)[];
  from: string | EmailAddress;
  subject: string;
  html?: string;
  text?: string;
  replyTo?: string | EmailAddress;
  headers?: { [key: string]: string };
}

export interface EmailSendResult {
  messageId: string;
}

export interface Env {
  EMAIL?: {
    send: (message: EmailMessageBuilder) => Promise<EmailSendResult>;
  };
  ROUTER_SECRET?: string;
}

export interface SendMailRequest {
  to: string | EmailAddress | (string | EmailAddress)[];
  subject: string;
  html: string;
  text?: string;
  fromName?: string;
  fromAddress?: string;
  headers?: Record<string, string>;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_SENDERS: Record<string, true> = {
  'contato@robsoncassiano.software': true,
};

function isRecipient(value: unknown): value is SendMailRequest['to'] {
  if (typeof value === 'string') {
    return value.trim().length > 0;
  }
  if (Array.isArray(value)) {
    return value.length > 0 && value.every((item) => isRecipient(item));
  }
  if (!value || typeof value !== 'object') {
    return false;
  }
  const address = value as Record<string, unknown>;
  return (
    typeof address.email === 'string' &&
    address.email.trim().length > 0 &&
    (address.name === undefined || typeof address.name === 'string')
  );
}

function parseSendMailRequest(value: unknown): { request: SendMailRequest } | { error: string } {
  if (!value || typeof value !== 'object') {
    return { error: 'Corpo da requisição inválido.' };
  }

  const record = value as Record<string, unknown>;

  if (!isRecipient(record.to)) {
    return { error: 'Campo to inválido: use string, EmailAddress ou lista de destinatários.' };
  }

  const subject = record.subject;
  if (typeof subject !== 'string' || !subject.trim()) {
    return { error: 'Campo subject deve ser uma string não vazia.' };
  }

  const html = record.html;
  if (html !== undefined && typeof html !== 'string') {
    return { error: 'Campo html deve ser uma string.' };
  }

  const text = record.text;
  if (text !== undefined && typeof text !== 'string') {
    return { error: 'Campo text deve ser uma string.' };
  }

  if ((!html || !html.trim()) && (!text || !text.trim())) {
    return { error: 'Campos to, subject e html/text são obrigatórios.' };
  }

  const fromName = record.fromName;
  if (fromName !== undefined && typeof fromName !== 'string') {
    return { error: 'Campo fromName deve ser uma string.' };
  }

  const fromAddress = record.fromAddress;
  if (fromAddress !== undefined) {
    if (typeof fromAddress !== 'string') {
      return { error: 'Campo fromAddress deve ser uma string.' };
    }
    const normalizedSender = fromAddress.trim().toLowerCase();
    if (normalizedSender && !EMAIL_PATTERN.test(normalizedSender)) {
      return { error: 'Campo fromAddress deve ser um endereço de e-mail válido.' };
    }
    if (normalizedSender && !ALLOWED_SENDERS[normalizedSender]) {
      return { error: 'Campo fromAddress não pertence aos remetentes permitidos.' };
    }
  }

  let headers: Record<string, string> | undefined;
  if (record.headers !== undefined) {
    if (!record.headers || typeof record.headers !== 'object' || Array.isArray(record.headers)) {
      return { error: 'Campo headers deve ser um objeto de cabeçalhos.' };
    }

    headers = {};
    for (const [name, value] of Object.entries(record.headers as Record<string, unknown>)) {
      if (!name.trim() || name.length > 100 || /[\r\n:]/.test(name)) {
        return { error: 'Nome de cabeçalho inválido.' };
      }
      if (typeof value !== 'string' || !value.trim() || value.length > 2048 || /[\r\n]/.test(value)) {
        return { error: `Valor inválido para o cabeçalho ${name}.` };
      }
      headers[name] = value;
    }
  }

  return {
    request: {
      to: record.to,
      subject,
      html: html ?? '',
      text,
      fromName,
      fromAddress,
      headers,
    },
  };
}

async function isTimingSafeEqual(a: string, b: string): Promise<boolean> {
  const encoder = new TextEncoder();
  const bufA = encoder.encode(a);
  const bufB = encoder.encode(b);

  if (bufA.byteLength !== bufB.byteLength) {
    return false;
  }

  const subtle = crypto.subtle as SubtleCrypto & {
    timingSafeEqual?: (a: Uint8Array, b: Uint8Array) => boolean;
  };

  if (typeof subtle.timingSafeEqual === 'function') {
    return subtle.timingSafeEqual(bufA, bufB);
  }

  let diff = 0;
  for (let i = 0; i < bufA.byteLength; i += 1) {
    diff |= bufA[i] ^ bufB[i];
  }
  return diff === 0;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method !== 'POST') {
      return new Response(JSON.stringify({ error: 'Método não permitido. Use POST.' }), {
        status: 405,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (!env.ROUTER_SECRET) {
      console.error('[Cloudflare Email Router Error]: ROUTER_SECRET não configurado.');
      return new Response(JSON.stringify({ error: 'Serviço de e-mail não configurado.' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const authHeader = request.headers.get('Authorization');
    if (!authHeader || !(await isTimingSafeEqual(authHeader, `Bearer ${env.ROUTER_SECRET}`))) {
      return new Response(JSON.stringify({ error: 'Não autorizado.' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    try {
      const parsed = parseSendMailRequest(await request.json());
      if ('error' in parsed) {
        return new Response(
          JSON.stringify({ error: parsed.error }),
          { status: 400, headers: { 'Content-Type': 'application/json' } }
        );
      }

      const body = parsed.request;

      if (!env.EMAIL) {
        console.error('[Cloudflare Email Router Error]: Binding EMAIL (send_email) não configurado.');
        return new Response(
          JSON.stringify({ error: 'Binding de envio de e-mail não disponível na Cloudflare.' }),
          { status: 500, headers: { 'Content-Type': 'application/json' } }
        );
      }

      const senderName = body.fromName?.trim() || 'Robson Cassiano';
      const senderAddr = body.fromAddress?.trim() || 'contato@robsoncassiano.software';

      // Uso da API Estruturada oficial recomendada pela Cloudflare (EmailMessageBuilder)
      const result = await env.EMAIL.send({
        from: {
          name: senderName,
          email: senderAddr,
        },
        to: body.to,
        subject: body.subject,
        html: body.html,
        text: body.text,
        ...(body.headers && Object.keys(body.headers).length > 0 ? { headers: body.headers } : {}),
      });

      return new Response(
        JSON.stringify({
          success: true,
          messageId: result?.messageId,
          message: 'E-mail enviado com sucesso via Cloudflare Email Service.',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    } catch (error: unknown) {
      const errorCode =
        error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
          ? error.code
          : 'E_UNKNOWN';
      const errorMessage = error instanceof Error ? error.message : 'Falha ao enviar e-mail.';

      console.error('[Cloudflare Email Error]:', errorCode, errorMessage);

      // Tratamento refinado de erros com base nos códigos oficiais da Cloudflare
      switch (errorCode) {
        case 'E_SENDER_NOT_VERIFIED':
          return new Response(
            JSON.stringify({ success: false, code: errorCode, error: 'O domínio ou remetente de envio não está verificado no Cloudflare Email Service.' }),
            { status: 400, headers: { 'Content-Type': 'application/json' } }
          );
        case 'E_RECIPIENT_NOT_ALLOWED':
          return new Response(
            JSON.stringify({ success: false, code: errorCode, error: 'Destinatário não autorizado pelas regras da Cloudflare.' }),
            { status: 403, headers: { 'Content-Type': 'application/json' } }
          );
        case 'E_RATE_LIMIT_EXCEEDED':
        case 'E_DAILY_LIMIT_EXCEEDED':
          return new Response(
            JSON.stringify({ success: false, code: errorCode, error: 'Limite de envio de e-mails da Cloudflare atingido. Tente novamente mais tarde.' }),
            { status: 429, headers: { 'Content-Type': 'application/json' } }
          );
        default:
          return new Response(
            JSON.stringify({ success: false, code: errorCode, error: errorMessage }),
            { status: 500, headers: { 'Content-Type': 'application/json' } }
          );
      }
    }
  },
};

