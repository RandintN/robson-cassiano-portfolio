/**
 * PostHog em todas as páginas geradas (injetado por scripts/inject-posthog.js).
 *
 * - O token phc_ é público por natureza: só permite enviar eventos.
 * - Só inicia no domínio de produção: previews *.pages.dev e localhost ficam de fora.
 * - Cookie compartilhado, gravação de tela e ligação com o e-mail só depois do aceite
 *   no aviso (consent-client.js). Sem aceite: sem cookies e sem gravação.
 *   Google Analytics, Meta e Clarity ficam bloqueados neste domínio no Zaraz (painel da
 *   Cloudflare). Religar qualquer um exige incluí-lo no aviso e na política.
 *   Mudar `measureOptions` exige atualizar /privacidade/.
 * - before_send apaga e-mail e token: quem chega de /api/unsubscribe traz os dois no referrer.
 */
export const POSTHOG_TOKEN = 'phc_qDvkacrQ3Bt2DyXGGMhqsZ4NUxy4bYQdPFsHLxQthdCs';
export const POSTHOG_HOSTNAME = 'eu.robsoncassiano.software';

// Trecho oficial: https://posthog.com/docs/web-analytics/installation/html-snippet
const LOADER = '!function(t,e){var o,n,p,r;e.__SV||(window.posthog && window.posthog.__loaded)||(window.posthog=e,e._i=[],e.init=function(i,s,a){function g(t,e){var o=e.split(".");2==o.length&&(t=t[o[0]],e=o[1]),t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}}p||((p=t.createElement("script")).type="text/javascript",p.crossOrigin="anonymous",p.async=!0,p.src=s.api_host.replace(".i.posthog.com","-assets.i.posthog.com")+"/static/array.js",p.onerror=function(){p=null},(r=t.getElementsByTagName("script")[0]).parentNode.insertBefore(p,r));var u=e;for(void 0!==a?u=e[a]=[]:a="posthog",u.people=u.people||[],Object.defineProperty(u,"toString",{configurable:!0,enumerable:!0,writable:!0,value:function(t){var e="posthog";return"posthog"!==a&&(e+="."+a),t||(e+=" (stub)"),e}}),Object.defineProperty(u.people,"toString",{configurable:!0,enumerable:!0,writable:!0,value:function(){return u.toString(1)+".people (stub)"}}),o="init capture register register_once register_for_session unregister unregister_for_session getFeatureFlag getFeatureFlagResult isFeatureEnabled reloadFeatureFlags updateEarlyAccessFeatureEnrollment getEarlyAccessFeatures on onFeatureFlags onSessionId getSurveys getActiveMatchingSurveys renderSurvey canRenderSurvey getNextSurveyStep identify setPersonProperties group resetGroups setPersonPropertiesForFlags resetPersonPropertiesForFlags setGroupPropertiesForFlags resetGroupPropertiesForFlags reset get_distinct_id getGroups get_session_id get_session_replay_url alias set_config startSessionRecording stopSessionRecording sessionRecordingStarted captureException loadToolbar get_property getSessionProperty createPersonProfile opt_in_capturing opt_out_capturing has_opted_in_capturing has_opted_out_capturing clear_opt_in_out_capturing debug".split(" "),n=0;n<o.length;n++)g(u,o[n]);e._i.push([i,s,a])},e.__SV=1)}(document,window.posthog||[]);';

// Roda no navegador: é serializada com toString(), então não pode usar nada de fora.
export function redactEvent(event) {
  // Gravação: vem comprimida (reescrever corrompe) e já sai com os campos mascarados.
  if (!event || event.event === '$snapshot') return event;
  const clean = (value, depth, parent) => {
    if (typeof value === 'string') {
      return value
        .replace(/((?:^|[?&#])(?:email|e-mail|token|key|secret|password|senha)=)[^&#\s]*/gi, '$1[REDACTED]')
        .replace(/[A-Z0-9._%+-]+(?:@|%40)[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[REDACTED]');
    }
    if (!value || typeof value !== 'object' || depth > 6) return value;
    if (Array.isArray(value)) return value.map((item) => clean(item, depth + 1, parent));
    if (Object.getPrototypeOf(value) !== Object.prototype) return value;
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        // Único e-mail permitido: o que consent-client.js grava na pessoa após o aceite.
        parent === '$set' && key === 'email' ? item : clean(item, depth + 1, key),
      ])
    );
  };
  for (const field of ['properties', '$set', '$set_once']) {
    if (event[field]) event[field] = clean(event[field], 0, field);
  }
  return event;
}

// Também serializada: o que cada escolha do aviso liga.
export function measureOptions(choice) {
  const all = choice === 'all';
  return {
    persistence: all ? 'localStorage+cookie' : 'localStorage',
    disable_session_recording: !all,
  };
}

export const posthogSnippet = (consentSrc) => `<script id="posthog-snippet">
if (location.hostname === '${POSTHOG_HOSTNAME}') {
  ${LOADER}
  window.rcMeasure = {
    token: '${POSTHOG_TOKEN}',
    choice: () => document.cookie.match(/(?:^|; )rc_consent=(all|basic)/)?.[1] ?? null,
    save(value) { document.cookie = 'rc_consent=' + value + '; path=/; max-age=31536000; secure; samesite=lax'; },
    options: ${measureOptions.toString()},
  };
  posthog.init('${POSTHOG_TOKEN}', {
    ...rcMeasure.options(rcMeasure.choice()),
    api_host: 'https://us.i.posthog.com',
    defaults: '2026-08-30',
    respect_dnt: true,
    enable_recording_console_log: false,
    session_recording: {
      maskAllInputs: true,
      maskCapturedNetworkRequestFn: (request) => {
        if (request.name) request.name = request.name.split(/[?#]/)[0];
        return request;
      },
    },
    before_send: ${redactEvent.toString()},
  });
}
</script>
<script defer src="${consentSrc}"></script>
`;

export function injectPosthog(html, consentSrc) {
  if (html.includes('id="posthog-snippet"')) return html;
  const headEnd = html.indexOf('</head>');
  if (headEnd === -1) throw new Error('página sem </head>');
  return `${html.slice(0, headEnd)}${posthogSnippet(consentSrc)}${html.slice(headEnd)}`;
}
