interface Env {
  DB?: D1Database;
  HOTMART_HOTTOK?: string;
}

interface HotmartPayload {
  event?: string;
  data?: {
    product?: { name?: string };
    buyer?: { email?: string };
    purchase?: {
      transaction?: string;
      price?: { value?: number | string; currency_value?: string };
    };
  };
}

function clean(value: unknown, max = 120): string {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, max);
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const token = request.headers.get('x-hotmart-hottok') || '';
  if (!env.HOTMART_HOTTOK || token !== env.HOTMART_HOTTOK) {
    return new Response('Unauthorized', { status: 401 });
  }

  let body: HotmartPayload | null = null;
  try {
    body = (await request.json()) as HotmartPayload;
  } catch {
    return new Response('Bad Request', { status: 400 });
  }

  if (body?.event !== 'PURCHASE_COMPLETE' && body?.event !== 'PURCHASE_APPROVED') {
    return new Response(null, { status: 204 });
  }

  const email = clean(body.data?.buyer?.email, 254);
  const transaction = clean(body.data?.purchase?.transaction, 80);
  const rawValue = Number(body.data?.purchase?.price?.value ?? 0);
  const valueCents = Number.isFinite(rawValue) ? Math.round(rawValue * 100) : 0;
  const currency = clean(body.data?.purchase?.price?.currency_value || 'BRL', 8);
  const meta = JSON.stringify({
    product: clean(body.data?.product?.name, 120),
    transaction,
    email,
  }).slice(0, 2000);

  if (env.DB && transaction) {
    try {
      await env.DB.prepare(
        'INSERT OR IGNORE INTO funnel_events (event, email, value_cents, currency, transaction_id, meta) VALUES (?, ?, ?, ?, ?, ?)'
      )
        .bind('purchase', email, valueCents, currency, transaction, meta)
        .run();
    } catch (error) {
      console.error('[funnel/hotmart] insert failed', error);
    }
  }

  return new Response(null, { status: 204 });
};
