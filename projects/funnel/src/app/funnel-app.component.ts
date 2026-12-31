import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { NgOptimizedImage } from '@angular/common';
import { FUNNEL } from './funnel.config';
import { FunnelService } from './funnel.service';
import { FunnelGateComponent } from './funnel-gate.component';
import { FunnelMaterialComponent } from './funnel-material.component';
import { FunnelOfferComponent } from './funnel-offer.component';

@Component({
  selector: 'app-funnel-root',
  imports: [NgOptimizedImage, FunnelGateComponent, FunnelMaterialComponent, FunnelOfferComponent],
  template: `
    <div class="min-h-screen bg-[#08080a] text-[#f4f4f6] relative overflow-hidden">
      <a href="#conteudo" class="skip-link">Pular para o conteúdo principal</a>

      <div class="absolute inset-0 -z-10 pointer-events-none overflow-hidden">
        <div class="absolute -top-24 -right-24 h-[520px] w-[520px] rounded-full bg-[#dfb15b]/10 blur-[120px]"></div>
        <div class="absolute bottom-0 -left-32 h-[560px] w-[560px] rounded-full bg-[#967432]/10 blur-[140px]"></div>
      </div>

      <header class="container mx-auto flex items-center justify-between gap-4 px-6 py-6">
        <a href="/" class="flex items-center gap-3 group">
          <img
            ngSrc="/assets/icons/logo-header.webp"
            width="36"
            height="36"
            alt="Robson Cassiano"
            class="h-9 w-9 object-contain transition-transform group-hover:scale-105"
          />
          <span class="flex flex-col">
            <span class="text-xl font-bold tracking-tight text-white">Robson<span class="text-[#dfb15b]">Cassiano</span></span>
            <span class="font-mono text-[10px] font-semibold uppercase tracking-widest text-[#967432]">T3 Code · Mestre Arsenal</span>
          </span>
        </a>
        <a href="/" class="rounded-xl border border-[#252530] px-4 py-2 text-sm font-semibold text-slate-300 transition-colors hover:border-[#dfb15b]/60 hover:text-[#dfb15b]">
          Voltar ao portfólio
        </a>
      </header>

      <main id="conteudo" tabindex="-1" class="container mx-auto px-6 pb-20 pt-8">
        <section class="mb-12 grid items-center gap-10 lg:grid-cols-2">
          <div>
            <div class="mb-5 inline-flex items-center gap-2 rounded-full border border-[#dfb15b]/30 bg-[#141418] px-3.5 py-1.5 text-xs font-bold uppercase tracking-wide text-[#dfb15b]">
              <span class="h-2 w-2 rounded-full bg-[#dfb15b]"></span>
              T3 Code · {{ config.materialName }}
            </div>

            @if (!unlocked()) {
              <h1 id="titulo" tabindex="-1" class="text-4xl font-extrabold leading-tight text-white sm:text-5xl lg:text-6xl">
                Seu T3 Code organizado como um <span class="text-[#dfb15b]">time</span>.
              </h1>
              <p class="mt-5 max-w-2xl text-lg leading-relaxed text-slate-300">
                O {{ config.materialName }} monta a estrutura: um líder geral, um líder por projeto e os agentes de cada
                frente. Você fala com o líder geral e ele delega.
              </p>
            } @else {
              <h1 id="titulo" tabindex="-1" class="text-4xl font-extrabold leading-tight text-white sm:text-5xl lg:text-6xl">
                Pronto, <span class="text-[#dfb15b]">liberado</span>.
              </h1>
              <p class="mt-5 max-w-2xl text-lg leading-relaxed text-slate-300">
                Baixe o {{ config.materialName }} e siga os 3 passos para colocar o seu T3 Code no ritmo.
              </p>
            }
          </div>

          <div class="flex justify-center lg:justify-end">
            <div class="relative w-full max-w-2xl">
              <div class="absolute inset-0 rotate-3 rounded-3xl bg-[#dfb15b] opacity-15 blur-sm"></div>
              <div class="absolute inset-0 -rotate-2 rounded-3xl border border-[#dfb15b]/25 bg-[#141418] shadow-2xl"></div>
              <img
                ngSrc="https://storage.robsoncassiano.software/mestre-arsenal-t3-code.webp"
                width="814"
                height="767"
                priority
                alt="Conversa no T3 Code em que o Mestre Arsenal organiza cinco projetos em grupos, cada um com o seu líder, e pergunta quais trabalhos se repetem toda semana"
                class="relative h-auto w-full rounded-2xl border-2 border-[#dfb15b]/30 shadow-2xl"
              />
            </div>
          </div>
        </section>

        @if (!unlocked()) {
          <div class="mx-auto max-w-3xl">
            <app-funnel-gate (unlocked)="onUnlocked()" />
          </div>
        }

        @if (unlocked()) {
          <app-funnel-material />
          <div class="mt-16">
            <app-funnel-offer />
          </div>
        }
      </main>

      <footer class="border-t border-[#252530] bg-[#08080a] py-8">
        <div class="container mx-auto flex flex-col items-center justify-between gap-3 px-6 text-sm text-slate-400 sm:flex-row">
          <p>&copy; {{ year }} Simple Software LTDA.</p>
          <p class="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
            <a href="/" class="transition-colors hover:text-[#dfb15b]">Portfólio</a>
            <span aria-hidden="true">·</span>
            <a href="/artigos/" class="transition-colors hover:text-[#dfb15b]">Blog</a>
            <span aria-hidden="true">·</span>
            <a href="/privacidade/" class="transition-colors hover:text-[#dfb15b]">Privacidade</a>
          </p>
        </div>
      </footer>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FunnelAppComponent implements OnInit {
  private readonly funnel = inject(FunnelService);
  readonly config = FUNNEL;
  readonly year = new Date().getFullYear();

  readonly unlocked = signal(false);

  ngOnInit(): void {
    if (this.funnel.isUnlocked()) {
      this.unlocked.set(true);
    }
    this.funnel.track('page_view');
  }

  onUnlocked(): void {
    this.unlocked.set(true);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      setTimeout(() => document.getElementById('titulo')?.focus({ preventScroll: true }), 0);
    }
  }
}
