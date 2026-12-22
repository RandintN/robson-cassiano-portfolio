import { proxyToCronPublisher, type CronPublisherEnv } from '../../shared/cf-proxy';

interface PagesEnv extends CronPublisherEnv {}

/**
 * Rota de Descadastro Soberana (Proxy de Borda com Service Binding para o Worker Dedicado)
 * Encaminha chamadas GET e POST prioritariamente em memória via CRON_PUBLISHER.
 */
export const onRequest: PagesFunction<PagesEnv> = async (context) => {
  const url = new URL(context.request.url);
  return proxyToCronPublisher(
    context.request,
    context.env,
    `/api/unsubscribe${url.search}`,
    'Falha de comunicação com o serviço de descadastro.'
  );
};
