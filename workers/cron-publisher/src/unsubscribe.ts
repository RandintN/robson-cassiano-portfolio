import { Env } from './types';
import { escapeHtml, resolveTokenSecret, validateEmail, verifyUnsubscribeToken } from './security';

const PAGE_STYLES = `
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      background-color: #08080a;
      color: #f4f4f6;
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      padding: 24px;
    }
    .card {
      background-color: #141418;
      border: 1px solid #252530;
      border-radius: 16px;
      padding: 40px 32px;
      max-width: 480px;
      width: 100%;
      text-align: center;
      box-shadow: 0 20px 40px rgba(0, 0, 0, 0.6);
    }
    .badge {
      display: inline-block;
      background-color: rgba(223, 177, 91, 0.12);
      color: #dfb15b;
      border: 1px solid rgba(223, 177, 91, 0.25);
      padding: 4px 14px;
      border-radius: 9999px;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.05em;
      text-transform: uppercase;
      margin-bottom: 20px;
    }
    h1 {
      color: #ffffff;
      font-size: 24px;
      font-weight: 700;
      line-height: 1.3;
      margin-bottom: 16px;
    }
    p {
      color: #94a3b8;
      font-size: 15px;
      line-height: 1.6;
      margin-bottom: 28px;
    }
    p strong {
      color: #e2e8f0;
    }
    .btn-return {
      display: inline-block;
      background: linear-gradient(135deg, #dfb15b, #c99839);
      color: #08080a;
      font-weight: 800;
      text-decoration: none;
      padding: 12px 28px;
      border-radius: 8px;
      border: 0;
      cursor: pointer;
      font-size: 14px;
      transition: transform 0.15s ease, opacity 0.15s ease;
    }
    .btn-return:hover {
      opacity: 0.95;
      transform: translateY(-1px);
    }
`;

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}

function htmlResponse(html: string): Response {
  return new Response(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Frame-Options': 'DENY',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Content-Security-Policy': "default-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none';",
    },
  });
}

function renderDocument(title: string, body: string): string {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <title>${title} | Robson Cassiano</title>
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <style>${PAGE_STYLES}</style>
</head>
<body>
${body}
</body>
</html>`;
}

function renderConfirmationPage(email: string, token: string): string {
  const safeEmail = escapeHtml(email);
  const safeToken = escapeHtml(token);
  return renderDocument(
    'Confirmar Descadastro',
    `  <main class="card">
    <div class="badge">Confirmação de Descadastro</div>
    <h1>Confirmar descadastro?</h1>
    <p>
      O endereço <strong>${safeEmail}</strong> será removido da lista ativa de e-mails. Nenhuma alteração foi feita ainda.
    </p>
    <form method="POST" action="/api/unsubscribe">
      <input type="hidden" name="email" value="${safeEmail}">
      <input type="hidden" name="token" value="${safeToken}">
      <button type="submit" class="btn-return">Confirmar descadastro</button>
    </form>
    <p style="margin-top:20px;margin-bottom:0;font-size:13px;">
      Se preferir, feche esta página. A inscrição permanece ativa.
    </p>
  </main>`
  );
}

function renderSuccessPage(email: string): string {
  const safeEmail = escapeHtml(email);
  return renderDocument(
    'Descadastro Confirmado',
    `  <main class="card">
    <div class="badge">Privacidade e Descadastro Confirmados</div>
    <h1>Inscrição Encerrada com Sucesso</h1>
    <p>
      O endereço <strong>${safeEmail}</strong> foi retirado da lista ativa de e-mails. Respeitamos integralmente o seu tempo e a sua caixa de entrada. Os ensaios e análises de arquitetura continuam abertos ao público no portal.
    </p>
    <a href="https://eu.robsoncassiano.software/artigos" class="btn-return" rel="noreferrer">
      Acessar Ensaios Técnicos Públicos
    </a>
  </main>`
  );
}

export async function handleUnsubscribe(request: Request, env: Env): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'POST') {
    return jsonResponse({ error: 'Método não permitido. Use GET para confirmar ou POST para executar.' }, 405);
  }

  const url = new URL(request.url);
  let email = url.searchParams.get('email');
  let token = url.searchParams.get('token');

  // RFC 8058 One-Click Unsubscribe (POST) e confirmação por formulário (POST).
  if (request.method === 'POST') {
    try {
      const contentType = request.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const body = await request.json<{ email?: string; token?: string }>();
        if (body.email) email = body.email;
        if (body.token) token = body.token;
      } else if (contentType.includes('application/x-www-form-urlencoded')) {
        const formData = await request.formData();
        const formEmail = formData.get('email');
        const formToken = formData.get('token');
        if (typeof formEmail === 'string') email = formEmail;
        if (typeof formToken === 'string') token = formToken;
      }
    } catch {
      // Continua com query params se o corpo for vazio ou inválido.
    }
  }

  if (!email) {
    return jsonResponse({
      error: 'Informe o endereço de e-mail no parâmetro da URL (?email=seu-email@dominio.com) ou no corpo da requisição para concluir o cancelamento da inscrição.',
    }, 400);
  }

  const normalizedEmail = email.toLowerCase().trim();

  if (!validateEmail(normalizedEmail)) {
    return jsonResponse({ error: 'Formato de e-mail inválido.' }, 400);
  }

  if (!token) {
    return jsonResponse({
      error: 'Token de descadastro obrigatório. Use o link completo enviado no e-mail.',
    }, 400);
  }

  const secret = resolveTokenSecret(env);
  if (!secret) {
    console.error('[Unsubscribe Error]: ADMIN_SECRET/CRON_SECRET não configurado para validar token.');
    return jsonResponse({ error: 'Serviço de descadastro temporariamente indisponível.' }, 503);
  }

  const isValidToken = await verifyUnsubscribeToken(normalizedEmail, token, secret);
  if (!isValidToken) {
    return jsonResponse({ error: 'Token de descadastro inválido ou expirado.' }, 403);
  }

  const acceptHeader = request.headers.get('Accept') || '';

  // GET apenas exibe a confirmação; a mutação acontece só no POST.
  if (request.method === 'GET') {
    if (acceptHeader.includes('application/json')) {
      return jsonResponse({
        success: false,
        requiresConfirmation: true,
        message: 'Confirme o descadastro com uma requisição POST para /api/unsubscribe incluindo email e token.',
      }, 200);
    }
    return htmlResponse(renderConfirmationPage(normalizedEmail, token));
  }

  if (env.DB) {
    await env.DB.prepare(
      "UPDATE subscribers SET status = 'unsubscribed', sequence_status = 'unsubscribed', unsubscribed_at = CURRENT_TIMESTAMP WHERE LOWER(email) = LOWER(?)"
    ).bind(normalizedEmail).run();
  }

  if (acceptHeader.includes('application/json')) {
    return jsonResponse({
      success: true,
      message: `O endereço ${normalizedEmail} foi removido com sucesso de todas as transmissões e sequências ativas. Sua privacidade foi preservada.`,
    }, 200);
  }

  return htmlResponse(renderSuccessPage(normalizedEmail));
}
