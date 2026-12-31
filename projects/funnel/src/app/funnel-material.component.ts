import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FUNNEL } from './funnel.config';
import { FunnelService } from './funnel.service';

@Component({
  selector: 'app-funnel-material',
  template: `
    <div class="space-y-16">
      <section id="instalar" class="rounded-2xl border border-[#252530] bg-[#0e0e12] p-6 sm:p-8">
        <p class="text-xs font-bold uppercase tracking-wider text-[#dfb15b] mb-3">Download gratuito</p>
        <h2 class="text-2xl sm:text-3xl font-bold text-white mb-3">Instale o {{ config.materialName }}</h2>
        <p class="text-slate-300 leading-relaxed max-w-3xl">
          O {{ config.materialName }} organiza o seu T3 Code como um time: um líder geral, um líder por projeto e os
          agentes de cada frente. Você fala com o líder geral e ele delega.
        </p>

        <ol class="mt-8 space-y-6">
          <li class="grid grid-cols-[2rem_minmax(0,1fr)] gap-3">
            <span class="font-mono text-[#dfb15b]">1</span>
            <div>
              <h3 class="font-bold text-white">Ligue os grupos</h3>
              <p class="mt-1 text-slate-400">
                No T3 Code, vá em <strong class="text-slate-200">Settings → Labs</strong> e ligue
                <strong class="text-slate-200">Thread groups</strong>. Vem desligado.
              </p>
            </div>
          </li>
          <li class="grid grid-cols-[2rem_minmax(0,1fr)] gap-3">
            <span class="font-mono text-[#dfb15b]">2</span>
            <div>
              <h3 class="font-bold text-white">Baixe e instale o {{ config.materialName }}</h3>
              <p class="mt-1 text-slate-400">
                Baixe o ZIP, extraia o conteúdo e siga o README incluído. No Claude, a pasta de skills fica em
                <code class="rounded bg-[#141418] px-1.5 py-0.5 text-slate-200">~/.claude/skills</code>. No Codex, em
                <code class="rounded bg-[#141418] px-1.5 py-0.5 text-slate-200">~/.agents/skills</code>.
              </p>
              <a
                [href]="config.materialUrl"
                (click)="onDownload()"
                target="_blank"
                rel="noopener noreferrer"
                class="mt-4 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#dfb15b] to-[#c99839] px-5 py-3 font-extrabold text-[#08080a] transition-all hover:from-[#f6e0a4] hover:to-[#dfb15b]"
              >
                Baixar o {{ config.materialName }} (.zip)
                <span aria-hidden="true">↓</span>
              </a>
            </div>
          </li>
          <li class="grid grid-cols-[2rem_minmax(0,1fr)] gap-3">
            <span class="font-mono text-[#dfb15b]">3</span>
            <div>
              <h3 class="font-bold text-white">Reinicie e chame o {{ config.materialName }}</h3>
              <p class="mt-1 text-slate-400">
                Aperte <strong class="text-slate-200">Cmd K</strong> no Mac ou
                <strong class="text-slate-200">Ctrl K</strong> no Windows, rode
                <strong class="text-slate-200">Restart agent session</strong> e mande:
              </p>
              <div class="mt-3 rounded-xl border border-[#252530] bg-[#08080a]">
                <div class="flex items-center justify-between gap-3 border-b border-[#252530] px-4 py-2.5">
                  <span class="font-mono text-xs text-slate-400">copia e cola</span>
                  <button
                    type="button"
                    (click)="copy(config.skillCommand, 'command')"
                    class="rounded-md border border-[#252530] px-2.5 py-1 font-mono text-xs font-medium text-white transition-colors hover:bg-[#dfb15b] hover:text-[#08080a]"
                  >
                    {{ copied() === 'command' ? 'copiado' : 'copiar' }}
                  </button>
                </div>
                <pre class="overflow-x-auto px-4 py-3 font-mono text-sm text-slate-200">{{ config.skillCommand }}</pre>
              </div>
            </div>
          </li>
        </ol>
      </section>

      <section id="caminho">
        <p class="text-xs font-bold uppercase tracking-wider text-[#dfb15b] mb-3">Como funciona</p>
        <h2 class="text-2xl sm:text-3xl font-bold text-white">Você fala com um agente só.</h2>
        <p class="mt-2 text-slate-400 max-w-2xl">
          O {{ config.materialName }} vê de qual projeto é o pedido e delega para o líder certo.
        </p>

        <div class="mt-6 grid gap-4 lg:grid-cols-2">
          <div class="rounded-2xl border border-[#252530] bg-[#0e0e12] divide-y divide-[#252530]">
            <div class="grid grid-cols-[9rem_minmax(0,1fr)] gap-3 px-5 py-4">
              <strong class="text-white">Você</strong>
              <span class="text-slate-400">Pede com as palavras que quiser. Não precisa saber quem vai fazer.</span>
            </div>
            <div class="grid grid-cols-[9rem_minmax(0,1fr)] gap-3 px-5 py-4">
              <strong class="text-white">⚔️ Mestre Arsenal</strong>
              <span class="text-slate-400">É o líder geral. Passa para o líder daquele projeto.</span>
            </div>
            <div class="grid grid-cols-[9rem_minmax(0,1fr)] gap-3 px-5 py-4">
              <strong class="text-white">🛡️ Líder do projeto</strong>
              <span class="text-slate-400">Divide entre os bots e confere o que eles fizeram.</span>
            </div>
            <div class="grid grid-cols-[9rem_minmax(0,1fr)] gap-3 px-5 py-4">
              <strong class="text-white">🗡️ Bots</strong>
              <span class="text-slate-400">Cada um cuida de uma coisa só.</span>
            </div>
            <div class="grid grid-cols-[9rem_minmax(0,1fr)] gap-3 px-5 py-4">
              <strong class="text-white">Resposta</strong>
              <span class="text-slate-400">O líder geral confere de novo e responde. Só te chama antes se precisar de uma decisão.</span>
            </div>
          </div>

          <div class="rounded-2xl border border-[#dfb15b]/25 bg-[#141418] overflow-hidden">
            <div class="border-b border-[#252530] px-5 py-3 font-mono text-xs text-slate-400">como fica o seu T3</div>
            <div class="p-5 space-y-2 text-sm">
              <div class="rounded-lg border border-[#252530] bg-[#08080a] px-4 py-3 font-semibold text-white">
                ⚔️ Mestre Arsenal <span class="font-normal text-slate-400">só falo com ele</span>
              </div>
              <div class="pt-2 font-semibold text-[#dfb15b]">Descomplica DEV Na Gringa</div>
              <div class="pl-4 text-slate-300">🛡️ Regente <span class="text-slate-500">líder do projeto</span></div>
              <div class="pl-4 text-slate-400">🗡️ Aulas <span class="text-slate-500">conteúdo</span></div>
              <div class="pl-4 text-slate-400">🗡️ Alunos <span class="text-slate-500">suporte</span></div>
              <div class="pt-2 font-semibold text-[#dfb15b]">Portfólio</div>
              <div class="pl-4 text-slate-300">🛡️ Regente <span class="text-slate-500">líder do projeto</span></div>
              <div class="pl-4 text-slate-400">🗡️ Artigos <span class="text-slate-500">conteúdo</span></div>
              <div class="pl-4 text-slate-400">🗡️ Site <span class="text-slate-500">código</span></div>
              <div class="pt-2 font-semibold text-[#dfb15b]">Simple Software</div>
              <div class="pl-4 text-slate-300">🛡️ Regente <span class="text-slate-500">líder do projeto</span></div>
              <div class="pl-4 text-slate-400">🗡️ Projetos <span class="text-slate-500">entrega</span></div>
              <div class="pl-4 text-slate-400">🗡️ Clientes <span class="text-slate-500">relacionamento</span></div>
            </div>
          </div>
        </div>
      </section>

      <section id="pecas">
        <p class="text-xs font-bold uppercase tracking-wider text-[#dfb15b] mb-3">O que tem por trás</p>
        <h2 class="text-2xl sm:text-3xl font-bold text-white">Os grupos e o arsenal são a parte bonita.</h2>
        <p class="mt-2 text-slate-400 max-w-2xl">
          O que faz funcionar são arquivos de texto numa pasta do seu computador. O {{ config.materialName }} cria todos.
        </p>

        <div class="mt-6 divide-y divide-[#252530] rounded-2xl border border-[#252530] bg-[#0e0e12]">
          <article class="grid gap-1 px-5 py-5 sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-6">
            <h3 class="font-bold text-white">Grupos</h3>
            <p class="text-slate-400">Um por projeto, com ícone e cor. Bateu o olho, achou.</p>
          </article>
          <article class="grid gap-1 px-5 py-5 sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-6">
            <h3 class="font-bold text-white">Líderes 🛡️</h3>
            <p class="text-slate-400">Um por projeto. Sem líder, quem vira gerente dos bots é você.</p>
          </article>
          <article class="grid gap-1 px-5 py-5 sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-6">
            <h3 class="font-bold text-white">Ficha</h3>
            <p class="text-slate-400">
              Quando a conversa fica grande, o agente esquece quem ele é. A ficha fala o que ele faz, para quem
              responde e o que precisa ler.
            </p>
          </article>
          <article class="grid gap-1 px-5 py-5 sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-6">
            <h3 class="font-bold text-white">Regras</h3>
            <p class="text-slate-400">
              Valem para todo mundo. É aqui que você escreve o que ninguém faz sem um ok, como gastar dinheiro ou
              publicar.
            </p>
          </article>
          <article class="grid gap-1 px-5 py-5 sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-6">
            <h3 class="font-bold text-white">Passagem</h3>
            <p class="text-slate-400">
              O agente anota onde parou. Assim você pode limpar a conversa e ele continua do mesmo ponto.
            </p>
          </article>
          <article class="grid gap-1 px-5 py-5 sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-6">
            <h3 class="font-bold text-white">Rotinas</h3>
            <p class="text-slate-400">
              O que você pede todo dia vira tarefa agendada. Quer mudar? Edita o arquivo da rotina e pronto.
            </p>
          </article>
          <article class="grid gap-1 px-5 py-5 sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-6">
            <h3 class="font-bold text-white">Revisor</h3>
            <p class="text-slate-400">
              Quem fez sempre acha que ficou bom. Antes de publicar, outro agente que não viu nada entra só para
              achar defeito.
            </p>
          </article>
        </div>
      </section>

      <section id="cuidado">
        <p class="text-xs font-bold uppercase tracking-wider text-[#dfb15b] mb-3">Erros para não cometer</p>
        <h2 class="text-2xl sm:text-3xl font-bold text-white">O que trava o time.</h2>
        <ul class="mt-6 divide-y divide-[#252530] rounded-2xl border border-[#252530] bg-[#0e0e12]">
          <li class="px-5 py-4 text-slate-400">
            <strong class="text-white">Criar bot demais.</strong> Comece com o Mestre Arsenal e um líder por projeto. O
            resto você cria quando tiver trabalho para ele.
          </li>
          <li class="px-5 py-4 text-slate-400">
            <strong class="text-white">Usar o modelo mais caro em tudo.</strong> O limite vai embora. Deixe ele nos
            líderes e no que é difícil.
          </li>
          <li class="px-5 py-4 text-slate-400">
            <strong class="text-white">Rodar duas coisas pesadas juntas.</strong> Dois agentes renderizando vídeo ao
            mesmo tempo já travaram o computador.
          </li>
          <li class="px-5 py-4 text-slate-400">
            <strong class="text-white">Fechar o T3 Code.</strong> Rotina só roda com ele aberto e o computador
            acordado.
          </li>
          <li class="px-5 py-4 text-slate-400">
            <strong class="text-white">Arquivar conversa que tem rotina.</strong> A rotina para. Use
            <strong class="text-white">Settle</strong>.
          </li>
          <li class="px-5 py-4 text-slate-400">
            <strong class="text-white">Colocar senha na ficha.</strong> Escreva só onde ela está guardada.
          </li>
        </ul>
      </section>

      <section id="celular">
        <p class="text-xs font-bold uppercase tracking-wider text-[#dfb15b] mb-3">Para usar do celular</p>
        <h2 class="text-2xl sm:text-3xl font-bold text-white">O computador fica ligado em casa.</h2>
        <p class="mt-2 text-slate-400 max-w-2xl">Você manda tudo pelo celular.</p>
        <ol class="mt-6 space-y-5">
          <li class="grid grid-cols-[2rem_minmax(0,1fr)] gap-3">
            <span class="font-mono text-[#dfb15b]">1</span>
            <div>
              <h3 class="font-bold text-white">No computador</h3>
              <p class="mt-1 text-slate-400">
                Vá em <strong class="text-slate-200">Settings → Sharing &amp; access</strong>, entre na conta e ligue o
                <strong class="text-slate-200">T3 Connect</strong>.
              </p>
            </div>
          </li>
          <li class="grid grid-cols-[2rem_minmax(0,1fr)] gap-3">
            <span class="font-mono text-[#dfb15b]">2</span>
            <div>
              <h3 class="font-bold text-white">No celular</h3>
              <p class="mt-1 text-slate-400">
                Baixe o app do T3 Code e entre na mesma conta. O computador aparece lá.
              </p>
            </div>
          </li>
          <li class="grid grid-cols-[2rem_minmax(0,1fr)] gap-3">
            <span class="font-mono text-[#dfb15b]">3</span>
            <div>
              <h3 class="font-bold text-white">Fale com o Mestre Arsenal</h3>
              <p class="mt-1 text-slate-400">
                Ele fica fixado no topo. Deixe o computador ligado e pode sair de casa.
              </p>
            </div>
          </li>
        </ol>
      </section>

      <section class="rounded-2xl border border-[#dfb15b]/25 bg-[#141418] p-6 sm:p-8">
        <h2 class="text-2xl font-bold text-white">Montou o seu?</h2>
        <p class="mt-2 text-slate-400 max-w-2xl">
          Posta o print e me marca no X. Se achou útil, repostar o post fixado no meu perfil ajuda outras pessoas a encontrar, mas é opcional.
        </p>
        <a
          [href]="config.xProfileUrl"
          target="_blank"
          rel="noopener noreferrer"
          class="mt-5 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#dfb15b] to-[#c99839] px-5 py-3 font-extrabold text-[#08080a] transition-all hover:from-[#f6e0a4] hover:to-[#dfb15b]"
        >
          Seguir o @{{ config.xHandle }}
          <span aria-hidden="true">↗</span>
        </a>
      </section>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FunnelMaterialComponent {
  private readonly funnel = inject(FunnelService);
  readonly config = FUNNEL;
  readonly copied = signal<string | null>(null);

  onDownload(): void {
    this.funnel.track('download');
  }

  async copy(text: string, id: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      this.copied.set(id);
    } catch {
      this.copied.set(null);
    }
    setTimeout(() => {
      if (this.copied() === id) this.copied.set(null);
    }, 1800);
  }
}
