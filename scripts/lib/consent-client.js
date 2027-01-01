/**
 * Aviso de medição (aceitar/recusar). Roda no navegador, em todas as páginas.
 * scripts/inject-posthog.js publica este arquivo com hash no nome.
 * O que cada escolha liga está em window.rcMeasure (posthog-snippet.js) e em /privacidade/.
 */
(() => {
  const measure = window.rcMeasure;
  // Sempre pela window: o objeto provisório do snippet é trocado quando o PostHog carrega.
  const ph = () => window.posthog;
  if (!ph() || !measure || navigator.doNotTrack === '1') return;

  const en = document.documentElement.lang.toLowerCase().startsWith('en');
  const text = en
    ? {
        title: 'Can we measure your visit in more detail?',
        body: 'If you accept, we use PostHog and a cookie to recognize you across Robson Cassiano’s sites and record your browsing on this site (never what you type). If you subscribe, we link that browsing to your email. If you decline, the site works just the same.',
        more: 'Privacy Policy (PT)',
        no: 'Decline',
        yes: 'Accept',
        form: 'You accepted detailed measurement: by subscribing, your browsing is linked to your email.',
      }
    : {
        title: 'Podemos medir sua visita com mais detalhes?',
        body: 'Se você aceitar, usamos o PostHog e um cookie para reconhecer você entre os sites de Robson Cassiano e gravar sua navegação neste site (nunca o que você digita). Se você se inscrever, ligamos essa navegação ao seu e-mail. Se recusar, o site funciona do mesmo jeito.',
        more: 'Política de Privacidade',
        no: 'Recusar',
        yes: 'Aceitar',
        form: 'Você aceitou a medição detalhada: ao se inscrever, sua navegação é ligada ao seu e-mail.',
      };

  const sharedId = () => {
    try {
      const name = `ph_${measure.token}_posthog=`;
      const found = document.cookie.split('; ').find((item) => item.startsWith(name));
      return found ? JSON.parse(decodeURIComponent(found.slice(name.length))).distinct_id : undefined;
    } catch {
      return undefined;
    }
  };

  const choose = (choice) => {
    const before = measure.choice();
    measure.save(choice);
    if (choice === 'all' && before !== 'all') {
      // Quem já tem o cookie de outro site do Robson continua sendo a mesma pessoa.
      const id = sharedId();
      if (id) ph().register({ distinct_id: id });
      ph().set_config(measure.options('all'));
      ph().startSessionRecording();
    }
    if (choice === 'basic' && before === 'all') {
      ph().stopSessionRecording();
      // Novo identificador: o que vier depois não se liga mais ao e-mail.
      ph().reset(true);
      ph().set_config(measure.options('basic'));
    }
    ph().capture('measurement_choice', { choice });
  };

  let banner;
  const close = () => {
    banner?.remove();
    banner = undefined;
    document.documentElement.style.scrollPaddingBottom = '';
  };

  const open = (focus) => {
    if (!banner) {
      banner = document.createElement('section');
      banner.id = 'rc-consent';
      banner.setAttribute('aria-labelledby', 'rc-consent-title');
      banner.innerHTML = `
        <style>
          #rc-consent{position:fixed;z-index:9000;left:1rem;right:1rem;bottom:1rem;max-width:34rem;box-sizing:border-box;padding:1rem 1.125rem;border:1px solid #6b5630;border-radius:.875rem;background:#141418;color:#e2e8f0;font:400 .875rem/1.5 Inter,system-ui,sans-serif;box-shadow:0 12px 40px rgb(0 0 0/.55);max-height:calc(100dvh - 2rem);overflow:auto}
          #rc-consent h2{margin:0 0 .375rem;color:#fff;font:700 1rem/1.35 Inter,system-ui,sans-serif}
          #rc-consent p{margin:0 0 .875rem;color:inherit;font-size:inherit}
          #rc-consent a{color:#dfb15b;text-decoration:underline}
          #rc-consent div{display:flex;gap:.625rem}
          #rc-consent button{flex:1;min-height:2.75rem;border:1px solid #dfb15b;border-radius:.625rem;background:#0e0e12;color:#f6e0a4;font:700 .9375rem/1 Inter,system-ui,sans-serif;cursor:pointer}
          #rc-consent button:hover{background:#2a2418}
          #rc-consent :focus-visible{outline:3px solid #fff;outline-offset:2px}
          @media print{#rc-consent{display:none}}
        </style>
        <h2 id="rc-consent-title" tabindex="-1">${text.title}</h2>
        <p>${text.body} <a href="/privacidade/">${text.more}</a></p>
        <div>
          <button type="button" data-choice="basic">${text.no}</button>
          <button type="button" data-choice="all">${text.yes}</button>
        </div>`;
      banner.addEventListener('click', (event) => {
        const choice = event.target.closest('[data-choice]')?.dataset.choice;
        if (!choice) return;
        close();
        choose(choice);
      });
      document.body.prepend(banner);
      // O foco do teclado não pode ficar escondido atrás do aviso.
      document.documentElement.style.scrollPaddingBottom = `${banner.offsetHeight + 24}px`;
    }
    if (focus) banner.querySelector('h2').focus();
  };

  document.addEventListener('click', (event) => {
    if (event.target instanceof Element && event.target.closest('[data-consent-open]')) open(true);
  });

  // O formulário vive em outro projeto (capture-worker) e, de propósito, não informa o
  // e-mail no evento rc:subscribed. Ele só é lido aqui depois do aceite, e só sai da
  // página quando a inscrição é concluída.
  let email = '';
  const onField = (event) => {
    if (measure.choice() !== 'all') return;
    const field = event.composedPath()[0];
    if (!(field instanceof HTMLInputElement) || !field.classList.contains('rc-input-email')) return;
    email = field.value.trim().toLowerCase();
    const note = field.getRootNode().querySelector('.rc-privacy');
    if (note && !note.querySelector('[data-consent-note]')) {
      const extra = document.createElement('span');
      extra.dataset.consentNote = '';
      extra.style.display = 'block';
      extra.textContent = text.form;
      note.append(extra);
    }
  };
  for (const type of ['focusin', 'input', 'change']) document.addEventListener(type, onField, true);

  window.addEventListener('rc:subscribed', () => {
    if (email && measure.choice() === 'all') ph().setPersonProperties({ email });
    email = '';
  });

  if (!measure.choice()) open(false);
})();
