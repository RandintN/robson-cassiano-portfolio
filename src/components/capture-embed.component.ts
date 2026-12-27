import { AfterViewInit, ChangeDetectionStrategy, Component, OnDestroy, effect, inject } from '@angular/core';
import { Language, LanguageService } from '../app/services/language.service';

@Component({
  selector: 'app-capture-embed',
  template: `
    <div id="newsletter-container" class="w-full min-h-[440px] sm:min-h-[380px]">
      <!-- Skeleton de estabilidade visual para neutralizar Layout Shift (CLS) -->
      <div id="newsletter-skeleton" class="w-full h-full min-h-[380px] rounded-2xl bg-gradient-to-br from-[#141418] via-[#0e0e12] to-[#08080a] border border-[#dfb15b]/20 p-8 flex flex-col justify-center animate-pulse">
        <div class="w-48 h-6 bg-[#dfb15b]/10 rounded-full mb-4"></div>
        <div class="w-3/4 h-8 bg-white/10 rounded-lg mb-3"></div>
        <div class="w-full max-w-lg h-4 bg-slate-700/30 rounded mb-2"></div>
        <div class="w-2/3 h-4 bg-slate-700/30 rounded mb-6"></div>
        <div class="w-full h-12 bg-[#16161c] rounded-xl border border-[#252530]"></div>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CaptureEmbedComponent implements AfterViewInit, OnDestroy {
  private readonly languageService = inject(LanguageService);
  private observer?: IntersectionObserver;
  private mutationObserver?: MutationObserver;
  private mountedLang: Language | null = null;
  private isActivated = false;

  constructor() {
    effect(() => {
      const lang = this.languageService.language();
      if (!this.isActivated || this.mountedLang === lang || typeof window === 'undefined') {
        return;
      }
      this.reloadCaptureEmbed(lang);
    });
  }

  ngAfterViewInit() {
    if (typeof window === 'undefined') return;

    const container = document.getElementById('newsletter-container');
    if (!container) return;

    if (!('IntersectionObserver' in window)) {
      this.activateCaptureEmbed();
      return;
    }

    // O formulário fica abaixo da dobra. Carregar o widget e o Turnstile só ao
    // se aproximar evita ~350 KB de terceiros na carga inicial.
    this.observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        this.observer?.disconnect();
        this.observer = undefined;
        this.activateCaptureEmbed();
      }
    }, { rootMargin: '300px 0px', threshold: 0 });

    this.observer.observe(container);
  }

  ngOnDestroy() {
    this.observer?.disconnect();
    this.mutationObserver?.disconnect();
  }

  private reloadCaptureEmbed(lang: Language) {
    const container = document.getElementById('newsletter-container');
    if (!container) return;
    this.mutationObserver?.disconnect();
    this.mutationObserver = undefined;
    document.querySelectorAll('script[src*="capture.robsoncassiano.software/embed.js"]').forEach((el) => el.remove());
    container.replaceChildren();
    this.injectScript(container, lang);
  }

  private activateCaptureEmbed() {
    const container = document.getElementById('newsletter-container');
    if (!container) return;

    this.isActivated = true;

    if (document.querySelector('script[src*="capture.robsoncassiano.software/embed.js"]')) {
      this.mountedLang = this.languageService.language();
      return;
    }

    this.injectScript(container, this.languageService.language());
  }

  private injectScript(container: HTMLElement, lang: Language) {
    const removeSkeleton = () => {
      const skeleton = document.getElementById('newsletter-skeleton');
      if (skeleton) skeleton.remove();
    };

    this.mutationObserver?.disconnect();
    this.mutationObserver = new MutationObserver(() => {
      const hasOtherChildren = Array.from(container.children).some((child) => child.id !== 'newsletter-skeleton');
      if (hasOtherChildren) {
        removeSkeleton();
        this.mutationObserver?.disconnect();
        this.mutationObserver = undefined;
      }
    });
    this.mutationObserver.observe(container, { childList: true });

    const script = document.createElement('script');
    script.src = 'https://capture.robsoncassiano.software/embed.js?v=3';
    script.async = true;
    script.setAttribute('data-source', 'portfolio_home');
    script.setAttribute('data-mode', 'both');
    script.setAttribute('data-target', '#newsletter-container');
    // Sitekey, ação do Turnstile e e-book vêm do catálogo do worker, resolvidos
    // pelo Origin. Aqui só a identidade do site e a apresentação.
    script.setAttribute('data-site', 'portfolio');
    // Os textos internos do SDK (placeholders, autocorreção de e-mail, estados de
    // carregamento/erro/sucesso) vêm do dicionário do próprio embed.
    script.setAttribute('data-lang', lang === 'en' ? 'en' : 'pt-BR');

    script.onload = removeSkeleton;

    script.setAttribute('data-badge', this.languageService.translate('NEWSLETTER_BADGE'));
    script.setAttribute('data-title', this.languageService.translate('NEWSLETTER_TITLE'));
    script.setAttribute('data-description', this.languageService.translate('NEWSLETTER_DESC'));
    script.setAttribute('data-button', this.languageService.translate('NEWSLETTER_BUTTON'));
    this.mountedLang = lang;
    document.body.appendChild(script);
  }
}
