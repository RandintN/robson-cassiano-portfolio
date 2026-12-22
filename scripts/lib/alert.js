const DEFAULT_ALERT_ENDPOINT = 'https://robson-cassiano-cron-publisher.robson-cassiano.workers.dev/api/alert';

export async function notifyAlert({ source = 'project', title, message, details }) {
  if (process.env.PORTFOLIO_BUILD_WRAPPER === '1') {
    return false;
  }

  const token = process.env.ALERT_SECRET || process.env.ADMIN_SECRET || process.env.CRON_SECRET;
  const endpoint = process.env.PORTFOLIO_ALERT_ENDPOINT || DEFAULT_ALERT_ENDPOINT;

  if (!token) {
    console.warn('[Alert] ADMIN_SECRET/CRON_SECRET não configurada; alerta por e-mail não enviado.');
    return false;
  }

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ source, title, message, details }),
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      console.warn(`[Alert] Falha ao enviar alerta: HTTP ${response.status}`);
      return false;
    }
    return true;
  } catch (error) {
    console.warn(`[Alert] Falha ao enviar alerta: ${error instanceof Error ? error.message : String(error)}`);
    return false;
  }
}
