import { proxyWithFetch } from '../../shared/cf-proxy';

/**
 * Rota de Encaminhamento Soberano (Proxy de Contingência)
 * Redireciona e despacha chamadas legadas para o microsserviço capture-worker centralizado.
 */
export const onRequest: PagesFunction = async (context) =>
  proxyWithFetch(
    context.request,
    'https://capture.robsoncassiano.software/api/subscribe',
    'Falha de comunicação com o serviço central de captura.'
  );
