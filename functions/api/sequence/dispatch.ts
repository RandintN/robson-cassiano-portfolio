import { proxyToCronPublisher, type CronPublisherEnv } from '../../../shared/cf-proxy';

interface PagesEnv extends CronPublisherEnv {}

/**
 * Rota de Despacho de Sequência (Proxy com Service Binding para o Worker Dedicado)
 */
export const onRequestPost: PagesFunction<PagesEnv> = async (context) =>
  proxyToCronPublisher(
    context.request,
    context.env,
    '/api/sequence/dispatch',
    'Falha de comunicação com o worker dedicado de disparo.'
  );
