import { proxyToCronPublisher, type CronPublisherEnv } from '../../../shared/cf-proxy';

interface PagesEnv extends CronPublisherEnv {}

/**
 * Rota de Preview de Sequência (Proxy com Service Binding para o Worker Dedicado)
 */
export const onRequestPost: PagesFunction<PagesEnv> = async (context) =>
  proxyToCronPublisher(
    context.request,
    context.env,
    '/api/sequence/preview',
    'Falha de comunicação com o worker dedicado de preview.'
  );
