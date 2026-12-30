import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import { FUNNEL } from './funnel.config';
import { FunnelService } from './funnel.service';

@Component({
  selector: 'app-funnel-offer',
  template: `
    <section id="treinamento" class="rounded-2xl border border-[#dfb15b]/30 bg-gradient-to-br from-[#141418] via-[#0e0e12] to-[#08080a] p-6 sm:p-8">
      <p class="text-xs font-bold uppercase tracking-wider text-[#dfb15b] mb-3">Treinamento</p>
      <h2 class="text-2xl sm:text-3xl font-bold text-white mb-3">
        Quer o time inteiro montado com acompanhamento?
      </h2>
      <p class="text-slate-300 leading-relaxed max-w-3xl">
        O {{ config.trainingName }} prepara engenheiros brasileiros para entrevistas internacionais, posicionamento
        profissional e negociação em dólar. As inscrições ficam abertas o ano inteiro.
      </p>

      <a
        [href]="checkoutUrl()"
        target="_blank"
        rel="noopener noreferrer"
        (click)="onCheckoutClick()"
        class="mt-5 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#dfb15b] to-[#c99839] px-5 py-3.5 font-extrabold text-[#08080a] transition-all hover:from-[#f6e0a4] hover:to-[#dfb15b]"
      >
        Conhecer o Treinamento {{ config.trainingName }}
        <span aria-hidden="true">→</span>
      </a>

      <div class="mt-8 border-t border-[#252530] pt-7">
        <p class="text-xs font-bold uppercase tracking-wider text-[#dfb15b] mb-2">Lista VIP</p>
        <h3 class="text-xl font-bold text-white">Receba os próximos materiais</h3>
        <p class="mt-1 text-sm text-slate-400 max-w-2xl">
          Entre na lista para receber novidades sobre T3 Code, carreira internacional e o {{ config.trainingName }}.
        </p>

        <div id="funnel-capture" class="mt-5" [class.hidden]="leadCaptured()"></div>

        @if (leadCaptured()) {
          <div class="mt-5 rounded-xl border border-[#dfb15b]/30 bg-[#dfb15b]/10 p-5" role="status">
            <p class="font-bold text-white">Pronto, você está na lista.</p>
            <p class="mt-1 text-sm text-slate-300">
              O próximo passo é conhecer o treinamento. O botão acima abre a página oficial.
            </p>
          </div>
        }
      </div>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FunnelOfferComponent implements OnInit, AfterViewInit, OnDestroy {
  private readonly funnel = inject(FunnelService);
  readonly config = FUNNEL;

  readonly checkoutUrl = signal<string>(FUNNEL.trainingUrl);
  readonly leadCaptured = signal(false);

  private readonly onSubscribed = () => {
    this.leadCaptured.set(true);
    this.funnel.track('lead');
  };

  ngOnInit(): void {
    fetch(FUNNEL.offerEndpoint)
      .then((response) => (response.ok ? response.json() : null))
      .then((offer: { checkoutUrl?: string } | null) => {
        if (offer?.checkoutUrl) this.checkoutUrl.set(offer.checkoutUrl);
      })
      .catch(() => {});
  }

  ngAfterViewInit(): void {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    this.funnel.track('offer_view');
    window.addEventListener('rc:subscribed', this.onSubscribed);

    const existing = document.querySelector('script[data-source="funil_t3"]');
    existing?.remove();

    const script = document.createElement('script');
    script.src = FUNNEL.captureScript;
    script.async = true;
    script.setAttribute('data-source', FUNNEL.captureSource);
    script.setAttribute('data-mode', 'inline');
    script.setAttribute('data-target', '#funnel-capture');
    script.setAttribute('data-site', FUNNEL.captureSite);
    script.setAttribute('data-lang', 'pt-BR');
    script.setAttribute('data-badge', 'Lista VIP');
    script.setAttribute('data-title', 'Receba os próximos materiais');
    script.setAttribute(
      'data-description',
      `Entre na lista para receber novidades sobre T3 Code, carreira internacional e o ${FUNNEL.trainingName}.`
    );
    script.setAttribute('data-button', 'Entrar na lista');
    script.setAttribute('data-ebook-url', FUNNEL.trainingUrl);
    document.body.appendChild(script);
  }

  ngOnDestroy(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('rc:subscribed', this.onSubscribed);
    }
    document.querySelector('script[data-source="funil_t3"]')?.remove();
  }

  onCheckoutClick(): void {
    this.funnel.track('checkout_click');
  }
}
