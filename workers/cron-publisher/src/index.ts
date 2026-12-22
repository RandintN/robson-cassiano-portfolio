import { Env, PublishMode } from './types';
import { processAutomatedPublishing } from './publisher';
import { processSequenceDispatch, previewSequenceStep } from './sequence';
import { processBroadcast, BroadcastInputError } from './broadcast';
import { handleUnsubscribe } from './unsubscribe';
import { isTimingSafeEqual, getSecurityCorsHeaders } from './security';
import { notifyAdminError, sendAdminAlert } from './alerts';

export * from './types';
export * from './publisher';
export * from './sequence';
export * from './broadcast';
export * from './unsubscribe';
export * from './security';
export * from './alerts';

async function isAuthorized(request: Request, env: Env): Promise<boolean> {
  const authHeader = request.headers.get('Authorization');
  if (!authHeader) return false;

  const secrets = [env.CRON_SECRET, env.ADMIN_SECRET].filter((secret): secret is string => Boolean(secret));
  for (const secret of secrets) {
    if (await isTimingSafeEqual(authHeader, `Bearer ${secret}`)) {
      return true;
    }
  }
  return false;
}

async function isAlertAuthorized(request: Request, env: Env): Promise<boolean> {
  const authHeader = request.headers.get('Authorization');
  if (!authHeader) return false;
  const secrets = [env.ALERT_SECRET, env.CRON_SECRET, env.ADMIN_SECRET].filter(
    (secret): secret is string => Boolean(secret)
  );
  for (const secret of secrets) {
    if (await isTimingSafeEqual(authHeader, `Bearer ${secret}`)) {
      return true;
    }
  }
  return false;
}

export default {
  // Disparos agendados na Cloudflare (Crons nativos)
  async scheduled(event: ScheduledEvent, env: Env, ctx: ExecutionContext): Promise<void> {
    const isDailySequenceCron = event.cron === '0 14 * * *';
    const isLatestLiveCron = event.cron === '0 15 * * MON';
    const isRandomArchiveCron = event.cron === '0 15 * * FRI';
    const isPublishCron = isLatestLiveCron || isRandomArchiveCron;

    // Unknown trigger (including the local manual run, which arrives with an empty
    // `cron`) runs only the sequence dispatch, which is guarded by a lock and by
    // the 20h window.
    if (isDailySequenceCron || !isPublishCron) {
      ctx.waitUntil(
        processSequenceDispatch(env)
          .then(res => console.log('[Cron Sequence Dispatch Result]:', JSON.stringify({
            success: res.success,
            message: res.message,
            eligibleCount: res.eligibleCount,
            sentCount: res.sentCount,
            skipped: res.skipped,
          })))
          .catch(async err => {
            console.error('[Cron Sequence Dispatch Error]:', err?.message || String(err), err?.stack || '');
            await notifyAdminError(env, 'cron-sequence', 'Falha no cron de sequência', err);
          })
      );
      if (!isDailySequenceCron && !isPublishCron) {
        console.warn('[Cron Warning]: Gatilho cron não reconhecido, executada a sequência diária:', event.cron);
      }
      return;
    }

    // Publicação automatizada de artigos (Segundas e Sextas às 15:00 UTC)
    const mode: PublishMode | null = isLatestLiveCron
      ? 'LATEST_LIVE'
      : isRandomArchiveCron
      ? 'RANDOM_ARCHIVE'
      : null;

    if (mode) {
      ctx.waitUntil(
        processAutomatedPublishing(env, mode)
          .then(async res => {
            console.log(`[Cron Auto-Publish ${mode} Result]:`, JSON.stringify(res));
            if (res.success === false) {
              await sendAdminAlert(env, {
                source: `cron-publish:${mode}`,
                title: 'Geração de artigo falhou',
                message: res.message,
                details: res,
              });
            } else if (res.broadcastSkipped && res.commitSha) {
              await sendAdminAlert(env, {
                source: `cron-publish:${mode}`,
                title: 'Artigo publicado sem broadcast',
                message: res.message,
                details: res,
              });
            }
          })
          .catch(async err => {
            console.error(`[Cron Auto-Publish ${mode} Error]:`, err?.message || String(err), err?.stack || '');
            await notifyAdminError(env, `cron-publish:${mode}`, 'Erro na geração automática de artigo', err);
          })
      );
    }
  },

  // Handlers HTTP para rotas públicas e operacionais
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    const corsHeaders = getSecurityCorsHeaders(request);

    // Resposta para preflight CORS
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: corsHeaders,
      });
    }

    // 1. Rota Soberana de Descadastro (Pública: GET e POST)
    if (path === '/api/unsubscribe' || path === '/unsubscribe') {
      return handleUnsubscribe(request, env);
    }

    // 2. Healthcheck operacional
    if (path === '/' || path === '/health') {
      return new Response(JSON.stringify({
        status: 'healthy',
        service: 'robson-cassiano-cron-publisher',
        time: new Date().toISOString(),
      }), {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          ...corsHeaders,
        },
      });
    }

    // Alerta administrativo usado por scripts de build e validação
    if ((path === '/api/alert' || path === '/alert') && request.method === 'POST') {
      if (!(await isAlertAuthorized(request, env))) {
        return new Response(JSON.stringify({ error: 'Não autorizado.' }), {
          status: 401,
          headers: {
            'Content-Type': 'application/json',
            ...corsHeaders,
          },
        });
      }
      try {
        const body = await request.json<any>();
        if (!body || typeof body.message !== 'string' || !body.message.trim()) {
          return new Response(JSON.stringify({ error: 'Campo message é obrigatório.' }), {
            status: 400,
            headers: {
              'Content-Type': 'application/json',
              ...corsHeaders,
            },
          });
        }
        const sent = await sendAdminAlert(env, {
          source: typeof body.source === 'string' ? body.source : 'project',
          title: typeof body.title === 'string' ? body.title : 'Erro no projeto',
          message: body.message,
          details: body.details,
          url: typeof body.url === 'string' ? body.url : undefined,
        });
        return new Response(JSON.stringify({ success: sent }), {
          status: sent ? 200 : 500,
          headers: {
            'Content-Type': 'application/json',
            ...corsHeaders,
          },
        });
      } catch (err: any) {
        console.error('[Alert Route Error]:', err?.message || String(err));
        return new Response(JSON.stringify({ error: 'Falha ao processar alerta.' }), {
          status: 500,
          headers: {
            'Content-Type': 'application/json',
            ...corsHeaders,
          },
        });
      }
    }

    // 3. Rotas Protegidas (Exigem autenticação Bearer Token)
    const authorized = await isAuthorized(request, env);
    if (!authorized) {
      return new Response(JSON.stringify({ error: 'Não autorizado.' }), {
        status: 401,
        headers: {
          'Content-Type': 'application/json',
          ...corsHeaders,
        },
      });
    }

    // Disparo manual da sequência cadenciada
    if (path === '/api/sequence/dispatch' && request.method === 'POST') {
      try {
        const result = await processSequenceDispatch(env);
        if (!result.success && !result.skipped) {
          await sendAdminAlert(env, {
            source: 'sequence-dispatch',
            title: 'Falha no disparo manual da sequência',
            message: result.message || 'Disparo retornou success=false.',
            details: result,
          });
        }
        return new Response(JSON.stringify(result, null, 2), {
          status: result.success ? 200 : (result.skipped ? 409 : 500),
          headers: {
            'Content-Type': 'application/json',
            ...corsHeaders,
          },
        });
      } catch (err: any) {
        console.error('[Sequence Dispatch Error]:', err);
        await notifyAdminError(env, 'sequence-dispatch', 'Erro no disparo manual da sequência', err);
        return new Response(JSON.stringify({ error: 'Erro interno no processamento do disparo.' }), {
          status: 500,
          headers: {
            'Content-Type': 'application/json',
            ...corsHeaders,
          },
        });
      }
    }

    // Preview manual de passos da sequência (Teste individual)
    if (path === '/api/sequence/preview' && request.method === 'POST') {
      try {
        const body = await request.json<any>();
        const result = await previewSequenceStep(env, body);
        if (!result.success) {
          await sendAdminAlert(env, {
            source: 'sequence-preview',
            title: 'Falha no preview da sequência',
            message: result.message || 'Preview retornou success=false.',
            details: result,
          });
        }
        return new Response(JSON.stringify(result, null, 2), {
          status: result.success ? 200 : 500,
          headers: {
            'Content-Type': 'application/json',
            ...corsHeaders,
          },
        });
      } catch (err: any) {
        console.error('[Sequence Preview Error]:', err);
        await notifyAdminError(env, 'sequence-preview', 'Erro no preview da sequência', err);
        return new Response(JSON.stringify({ error: 'Erro no disparo de teste de pré-visualização.' }), {
          status: 500,
          headers: {
            'Content-Type': 'application/json',
            ...corsHeaders,
          },
        });
      }
    }

    // Disparo manual de broadcast de artigos
    if (path === '/api/broadcast' && request.method === 'POST') {
      try {
        const body = await request.json<any>();
        const result = await processBroadcast(env, body);
        if (!result.success) {
          await sendAdminAlert(env, {
            source: 'broadcast',
            title: 'Falha no broadcast de artigos',
            message: result.message || 'Broadcast retornou success=false.',
            details: result,
          });
        }
        return new Response(JSON.stringify(result, null, 2), {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            ...corsHeaders,
          },
        });
      } catch (err: any) {
        console.error('[Broadcast Error]:', err);
        const isInput = err instanceof BroadcastInputError;
        if (!isInput) {
          await notifyAdminError(env, 'broadcast', 'Erro no broadcast de artigos', err);
        }
        return new Response(JSON.stringify({
          error: isInput ? err.message : 'Erro no processamento do broadcast de e-mails.',
        }), {
          status: isInput ? 400 : 500,
          headers: {
            'Content-Type': 'application/json',
            ...corsHeaders,
          },
        });
      }
    }

    // Geração sob demanda via prompt customizado (segurança de cabeçalho x-goog-api-key)
    if (path === '/generate-custom' && request.method === 'POST') {
      try {
        const body = await request.json<{ prompt: string }>();
        const endpoint = env.GEMINI_MODEL || 'gemini-3.8-flash';
        const aiRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${endpoint}:generateContent`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': env.GEMINI_API_KEY || '',
          },
          body: JSON.stringify({
            contents: [{ parts: [{ text: body.prompt }] }],
            generationConfig: {
              temperature: 0.3,
              maxOutputTokens: 8192,
              thinkingConfig: {
                thinkingBudget: 0
              }
            }
          }),
          signal: AbortSignal.timeout(35000),
        });

        if (!aiRes.ok) {
          const errText = await aiRes.text();
          console.error('[Gemini Custom Generation Error]:', errText);
          await sendAdminAlert(env, {
            source: 'generate-custom',
            title: 'Falha no provedor de IA',
            message: `Gemini respondeu HTTP ${aiRes.status}.`,
            details: errText.slice(0, 2000),
          });
          return new Response(JSON.stringify({ error: 'Falha no provedor de IA.' }), {
            status: aiRes.status,
            headers: {
              'Content-Type': 'application/json',
              ...corsHeaders,
            },
          });
        }

        const aiData = await aiRes.json<{ candidates?: Array<{ content: { parts: Array<{ text: string }> } }> }>();
        const markdown = aiData.candidates?.[0]?.content?.parts?.[0]?.text || '';

        return new Response(JSON.stringify({ success: true, markdown }), {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            ...corsHeaders,
          },
        });
      } catch (err: any) {
        console.error('[Generate Custom Exception]:', err);
        await notifyAdminError(env, 'generate-custom', 'Erro na geração customizada de artigo', err);
        return new Response(JSON.stringify({ error: 'Erro interno ao processar geração customizada.' }), {
          status: 500,
          headers: {
            'Content-Type': 'application/json',
            ...corsHeaders,
          },
        });
      }
    }

    // Disparo manual da publicação de artigos (?mode=latest-live ou ?mode=random-archive, opcional ?dryRun=true)
    if (path === '/publish' || path === '/api/publish') {
      const modeParam = url.searchParams.get('mode');
      let mode: PublishMode = 'AUTO';
      if (modeParam === 'latest-live') mode = 'LATEST_LIVE';
      if (modeParam === 'random-archive') mode = 'RANDOM_ARCHIVE';
      const dryRunParam = url.searchParams.get('dryRun') ?? url.searchParams.get('dry-run');
      const dryRun = dryRunParam === 'true' || dryRunParam === '1';

      try {
        const result = await processAutomatedPublishing(env, mode, { dryRun });
        if (result.success === false) {
          await sendAdminAlert(env, {
            source: `publish:${mode}`,
            title: 'Geração de artigo falhou',
            message: result.message,
            details: result,
          });
        } else if (result.broadcastSkipped && result.commitSha) {
          await sendAdminAlert(env, {
            source: `publish:${mode}`,
            title: 'Artigo publicado sem broadcast',
            message: result.message,
            details: result,
          });
        }
        return new Response(JSON.stringify(result, null, 2), {
          status: result.success ? 200 : 400,
          headers: {
            'Content-Type': 'application/json',
            ...corsHeaders,
          },
        });
      } catch (err: any) {
        const detail = err?.message || String(err);
        console.error('[Automated Publishing Error]:', detail, err?.stack || '');
        await notifyAdminError(env, `publish:${mode}`, 'Erro na geração automática de artigo', err);
        return new Response(JSON.stringify({ error: 'Erro na esteira de publicação automatizada.', detail }), {
          status: 500,
          headers: {
            'Content-Type': 'application/json',
            ...corsHeaders,
          },
        });
      }
    }

    return new Response(JSON.stringify({ error: 'Rota não encontrada.' }), {
      status: 404,
      headers: {
        'Content-Type': 'application/json',
        ...corsHeaders,
      },
    });
  },
};
