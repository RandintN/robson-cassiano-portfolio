export interface AlertPayload {
  source: string;
  title: string;
  message: string;
  details?: unknown;
}

export async function notifyAdminAlert(
  payload: AlertPayload,
  endpoint: string,
  secret: string
): Promise<boolean> {
  if (!secret) {
    console.warn('[alert] ALERT_SECRET, ADMIN_SECRET ou CRON_SECRET ausente; alerta não enviado.');
    return false;
  }

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${secret}`,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
      console.warn(`[alert] falha HTTP ${response.status}`);
      return false;
    }
    return true;
  } catch (error) {
    console.warn(`[alert] falha: ${error instanceof Error ? error.message : String(error)}`);
    return false;
  }
}
