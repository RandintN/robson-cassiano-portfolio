import { ChangeDetectionStrategy, Component, inject, output, signal } from '@angular/core';
import { FUNNEL } from './funnel.config';
import { FunnelService } from './funnel.service';

type GateState = 'locked' | 'repost';

@Component({
  selector: 'app-funnel-gate',
  template: `
    <section id="instalar" class="rounded-2xl border border-[#dfb15b]/30 bg-gradient-to-br from-[#141418] via-[#0e0e12] to-[#08080a] p-6 sm:p-8 shadow-2xl">
      <p class="text-xs font-bold uppercase tracking-wider text-[#dfb15b] mb-3">
        Passo {{ state() === 'locked' ? '1' : '2' }} de 2
      </p>
      <h2 id="gate-title" class="text-2xl sm:text-3xl font-bold text-white mb-3">
        Libere o {{ config.materialName }}
      </h2>

      @if (state() === 'locked') {
        <p class="text-slate-300 leading-relaxed max-w-2xl">
          Cole o link do post do <strong class="text-white">{{ '@' + config.xHandle }}</strong> no X.
          Depois reposte esse post para liberar o material.
        </p>

        <form (submit)="submitPost($event)" novalidate class="mt-5">
          <label for="gate-post" class="block text-sm font-semibold text-slate-300 mb-2">
            Link do post
          </label>
          <input
            id="gate-post"
            type="url"
            inputmode="url"
            autocomplete="off"
            spellcheck="false"
            placeholder="https://x.com/RobsonDev/status/..."
            [value]="postUrl()"
            (input)="postUrl.set($any($event.target).value)"
            [attr.aria-invalid]="error() ? 'true' : null"
            aria-describedby="gate-error"
            class="w-full rounded-xl border border-[#dfb15b]/50 bg-[#08080a] px-4 py-3.5 font-mono text-base text-white placeholder:text-slate-500 focus:border-[#dfb15b] focus:outline-none"
          />
          @if (error()) {
            <p id="gate-error" role="alert" class="mt-2 text-sm text-red-400">{{ error() }}</p>
          }
          <button
            type="submit"
            class="mt-4 inline-flex w-full items-center justify-center rounded-xl bg-gradient-to-r from-[#dfb15b] to-[#c99839] px-5 py-3.5 font-extrabold text-[#08080a] transition-all hover:from-[#f6e0a4] hover:to-[#dfb15b]"
          >
            Continuar
          </button>
        </form>
      } @else {
        <p class="text-slate-300 leading-relaxed max-w-2xl">
          Post encontrado. Agora reposte no X. O botão de liberar aparece depois do clique.
        </p>

        <div id="gate-step-2" tabindex="-1" class="mt-5 space-y-3">
          <a
            [href]="repostUrl()"
            target="_blank"
            rel="noopener noreferrer"
            (click)="markRepost()"
            class="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#dfb15b]/60 bg-[#141418] px-5 py-3.5 font-bold text-white transition-colors hover:border-[#dfb15b] hover:text-[#dfb15b]"
          >
            Repostar no X
            <span aria-hidden="true">↗</span>
          </a>

          <button
            type="button"
            [disabled]="!repostClicked()"
            (click)="unlock()"
            class="inline-flex w-full items-center justify-center rounded-xl bg-gradient-to-r from-[#dfb15b] to-[#c99839] px-5 py-3.5 font-extrabold text-[#08080a] transition-all hover:from-[#f6e0a4] hover:to-[#dfb15b] disabled:cursor-not-allowed disabled:opacity-40"
          >
            Liberar material
          </button>

          @if (!repostClicked()) {
            <p class="text-sm text-slate-400">Clique em Repostar no X para liberar o botão.</p>
          }
          <button type="button" (click)="back()" class="text-sm text-slate-400 underline underline-offset-4 hover:text-white">
            Voltar
          </button>
        </div>
      }
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FunnelGateComponent {
  private readonly funnel = inject(FunnelService);
  readonly config = FUNNEL;

  readonly unlocked = output<void>();

  readonly state = signal<GateState>('locked');
  readonly postUrl = signal('');
  readonly postId = signal<string | null>(null);
  readonly error = signal('');
  readonly repostClicked = signal(false);
  readonly repostUrl = signal('');

  constructor() {
    const saved = this.funnel.savedPostId();
    if (saved) {
      this.postId.set(saved);
      this.repostUrl.set(this.funnel.repostIntentUrl(saved));
      this.repostClicked.set(this.funnel.isReposted(saved));
      this.state.set('repost');
    }
  }

  submitPost(event: Event): void {
    event.preventDefault();
    const raw = this.postUrl().trim();
    const id = this.funnel.extractPostId(raw);
    this.error.set('');

    if (!id) {
      this.error.set(
        raw
          ? 'Esse link não é de um post do @RobsonDev. Abra o post, toque em compartilhar e copie o link.'
          : 'Faltou colar o link do post.'
      );
      this.focus('gate-post');
      return;
    }

    this.postId.set(id);
    this.repostUrl.set(this.funnel.repostIntentUrl(id));
    this.state.set('repost');
    this.funnel.track('gate_post_valid', { postId: id });
    this.focus('gate-step-2');
  }

  markRepost(): void {
    const id = this.postId();
    if (!id) return;
    this.repostClicked.set(true);
    this.funnel.markReposted(id);
    this.funnel.track('repost_click', { postId: id });
  }

  unlock(): void {
    const id = this.postId();
    if (!id || !this.repostClicked()) return;
    this.funnel.unlock(id);
    this.funnel.track('unlock', { postId: id });
    this.unlocked.emit();
  }

  back(): void {
    this.state.set('locked');
    this.repostClicked.set(false);
    this.funnel.resetGate();
    this.focus('gate-post');
  }

  private focus(id: string): void {
    if (typeof document === 'undefined') return;
    setTimeout(() => document.getElementById(id)?.focus(), 0);
  }
}
