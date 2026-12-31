interface Env {
  DB?: D1Database;
}

const ALLOWED_EVENTS = new Set([
  'page_view',
  'gate_post_valid',
  'repost_click',
  'unlock',
  'download',
  'offer_view',
  'lead',
  'checkout_click',
  'purchase',
]);

function clean(value: unknown, max = 120): string {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, max);
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const contentType = request.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    return new Response('Bad Request', { status: 400 });
  }

  let body: { e?: unknown; v?: unknown; de?: unknown; meta?: unknown } | null = null;
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return new Response('Bad Request', { status: 400 });
  }

  const event = clean(body?.e, 40);
  if (!ALLOWED_EVENTS.has(event)) {
    return new Response('Bad Request', { status: 400 });
  }

  const visitor = clean(body?.v, 64);
  const source = clean(body?.de, 80);
  let meta = '{}';
  if (body?.meta && typeof body.meta === 'object') {
    try {
      meta = JSON.stringify(body.meta).slice(0, 2000);
    } catch {
      meta = '{}';
    }
  }

  if (env.DB) {
    try {
      await env.DB.prepare(
        'INSERT INTO funnel_events (event, visitor_id, source, meta) VALUES (?, ?, ?, ?)'
      )
        .bind(event, visitor, source, meta)
        .run();
    } catch (error) {
      console.error('[funnel/event] insert failed', error);
    }
  }

  return new Response(null, { status: 204 });
};
