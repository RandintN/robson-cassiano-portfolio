# Cloudflare platform: migração e decisões

## 1. Saída de Pages Functions para Workers com Static Assets

Estado atual: o site usa Cloudflare Pages com Angular estático em `dist/` e cinco arquivos em
`functions/`, além de `functions/_middleware.ts`. A documentação atual da Cloudflare recomenda
Workers com Static Assets para novos projetos full-stack. Pages continua suportado, mas os logs
de Pages Functions são apenas em tempo real e não persistem. Workers Logs, Issues e Traces já estão
habilitados nos workers `cron-publisher` e `email-router`.

### Arquitetura de destino

| Componente atual | Destino |
| :--- | :--- |
| `dist/` | `assets.directory` do Worker de site |
| `functions/_middleware.ts` | Entrypoint do Worker de site, antes de `env.ASSETS.fetch` |
| `functions/api/*.ts` | Rotas de API do Worker de site |
| `wrangler.toml` com `pages_build_output_dir` | Configuração do Worker de site com `assets` e `main` |
| Service binding `CRON_PUBLISHER` | Mantido no Worker de site |
| `_headers` e `_redirects` | Mantidos em `dist/` e aplicados pelo Static Assets |

### Fases

1. **Preparar o build do Worker.** Rodar `wrangler pages functions build --outdir=./dist/worker/`
   depois de `bun run build`. Validar que o script compilado preserva `ASSETS`, `CRON_PUBLISHER`
   e o middleware de negociação Markdown.
2. **Criar um Worker de staging.** Configurar `main` apontando para o bundle compilado,
   `assets.directory` para `./dist`, `assets.binding = "ASSETS"` e `assets.run_worker_first`
   para as mesmas rotas que hoje invocam `_middleware` e `/api/*`. Manter o site Pages ativo.
3. **Validar o staging.** Conferir `/`, `/en/`, `/artigos/`, `/artigos/{slug}/`, `/depoimentos/`,
   `/privacidade/`, `Accept: text/markdown`, `?format=markdown`, `/sitemap.xml`, `/rss.xml`,
   `/atom.xml`, `/llms.txt`, `/llms-full.txt`, `/api/subscribe`, `/api/unsubscribe` e os proxies
   de broadcast e sequência. Validar também os códigos `301` de `_redirects` e o `404.html`.
4. **Migrar observabilidade.** Confirmar Workers Logs, Issues, Traces e source maps no Worker de
   site. Verificar a redação de query strings e remover dados pessoais de logs de aplicação.
5. **Cutover de domínio.** Adicionar `eu.robsoncassiano.software` como custom domain no novo
   Worker e remover o domínio do projeto Pages. Manter o projeto Pages e o deployment anterior
   para rollback imediato.
6. **Desligar o legado.** Após uma janela de observação, remover `functions/`, `wrangler.toml` de
   Pages e a integração Git do Pages. O build e deploy passam a usar `cf deploy` no Worker de site.

### Critérios de aceite

- Paridade byte a byte de headers de cache e redirects entre Pages e Workers.
- `Vary: Accept` preservado em todas as respostas estáticas e de API.
- Nenhuma regressão de SEO: canonical, JSON-LD, sitemap, feeds e `llms*.txt` iguais.
- Nenhum erro 5xx em logs de observabilidade durante 7 dias.
- Rollback documentado para o último deployment Pages.

## 2. AI Gateway

A chamada ao Gemini é feita por `fetch` direto em `workers/cron-publisher/src/publisher.ts` e
`workers/cron-publisher/src/index.ts`, com fallback para o binding `AI` quando a chave Gemini não
está configurada. A frequência atual é de duas execuções agendadas por semana, mais chamadas
manuais ocasionais.

Decisão: não implantar AI Gateway neste momento. O volume não justifica uma camada adicional de
configuração e dependência operacional. Implantar quando houver necessidade de cache de prompts,
limites por cliente, fallback entre modelos, métricas de custo ou roteamento de mais de um modelo.
O binding `AI` permanece como fallback local.

## 3. Queues e Workflows

O cron de publicação e o envio de sequência rodam dentro do limite de 15 minutos de Cron Triggers.
O broadcast é síncrono no `cron-publisher`, com lotes de 200 inscritos por chamada; 127 envios
levaram cerca de 107 segundos. No porte atual (127 assinantes ativos, 50 candidatos por ciclo de
sequência), o fluxo cabe nos limites atuais.

Decisão: manter o fluxo atual e migrar para Workflows ou Queues quando um destes gatilhos ocorrer:

- lista ativa acima de 500 assinantes;
- broadcast com mais de um lote de 200 ou duração próxima de 5 minutos;
- necessidade de concluir o envio mesmo se o operador fechar o navegador;
- necessidade de retentativa por destinatário, agendamento por etapa ou pausa para aprovação.

Workflows é a opção preferida para publicar artigo, aguardar health check, fazer broadcast e
registrar o resultado como etapas duráveis. Queues é a opção preferida para fan-out de e-mails,
com um consumidor por lote e retentativa idempotente.
