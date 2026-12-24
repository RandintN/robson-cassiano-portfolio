# Prompt para agente remoto

Configure e coloque em operação em um host Linux remoto sempre ativo a rotina de artigo diário deste repositório.

## Contexto

- Repositório do portfólio `robson-cassiano-portfolio`, site `https://eu.robsoncassiano.software`.
- Stack Angular 21, Bun >= 1.5, conteúdo em `content/articles/*.md`, deploy Cloudflare Pages pela integração Git.
- A pasta `automation/daily-article/` já contém a implementação de referência: `keyword-research.ts`, `daily-article.ts`, `lib/`, testes, units systemd e `.env.example`.
- A rotina deve usar o CLI `ehmo-gum` diretamente, nunca MCP.
- O host remoto tem systemd, git, gh, Bun e acesso de rede ao Google APIs, ao worker e ao GitHub.
- Dados já validados nesta máquina: conta Google Ads `8572982537` com developer token basic, geoTarget `2076` (Brasil), language `1014` (pt-BR), propriedade Search Console `sc-domain:robsoncassiano.software`.
- Profiles: `default` para Search Console, `ads` para Google Ads.

## Objetivo

1. Revisar os arquivos de `automation/daily-article/` e corrigir qualquer incompatibilidade com o host remoto.
2. Instalar o binário `ehmo-gum` versão 2.4.0 ou release atual no PATH do serviço.
3. Configurar autenticação OAuth no keyring do host e o developer token basic do Google Ads.
4. Configurar `PUBLISH_MODE=pr` como padrão e `STATE_DIR` fora do repositório.
5. Instalar e ativar o timer systemd diário.
6. Testar ponta a ponta com `--dry-run` e uma execução real em PR.
7. Entregar relatório com comandos, resultados, caminhos e link do PR.

## Credenciais e segurança

- Nunca grave tokens OAuth, client secret, developer token, `ADMIN_SECRET`, `ALERT_SECRET`, `GEMINI_API_KEY` ou chaves SSH no repositório.
- O refresh token OAuth fica no keyring do usuário do serviço via `ehmo-gum auth login` ou `ehmo-gum auth use-oauth-client` com segredo enviado por stdin.
- Segredos de geração e alerta ficam em `~/.config/portfolio-daily-article/env` com `chmod 600` ou em mecanismo externo escolhido pelo operador.
- Push no GitHub via chave SSH de deploy restrita ao repositório ou token fine-grained com permissões `Contents: write` e `Pull requests: write`.
- Se o operador preferir armazenar segredos no GitHub, use GitHub Actions Secrets com runner self-hosted e Environment protegido, ou SOPS+age com chave privada fora do repo. Documente a escolha no README e não invente valores.
- Valide que o serviço systemd enxerga o keyring. Se não enxergar, ajuste o ambiente dbus/keyring e prove com `ehmo-gum auth probe --profile default --scopes https://www.googleapis.com/auth/webmasters.readonly` e o equivalente `adwords` no profile `ads`.

## Checklist de autenticação

```bash
ehmo-gum doctor --profile default
ehmo-gum doctor --profile ads
ehmo-gum read searchconsole.sites.list --profile default -o json
ehmo-gum read googleads.googleAds.search --profile ads -o json --args '{"customerId":"8572982537","query":"SELECT customer.id, customer.descriptive_name FROM customer LIMIT 1"}'
ehmo-gum read googleads.keywordPlanIdeas.generateKeywordIdeas --profile ads --max-items all -o json --args '{"customerId":"8572982537","geoTargetConstants":["2076"],"language":"1014","keywords":["engenheiro de software salario"]}'
```

Se qualquer comando falhar, pare e reporte o erro exato e o passo pendente. Não use mocks nem dados fabricados.

## Ajustes obrigatórios no código

- Revise `automation/daily-article/config.ts`: caminho do repositório, `GUM_BIN`, profiles, IDs, timezone e `STATE_DIR`.
- Revise `keyword-research.ts`: a consulta GSC deve enviar o corpo dentro de `body`, com `dimensions: ["query", "page"]` e `rowLimit: 5000`; o Keyword Planner usa `--max-items all -o json`.
- Revise `daily-article.ts`: lock, idempotência por data, worktree limpo, `bun run build` antes de publicar, commit/PR em caso de sucesso, limpeza em caso de build reprovado.
- Revise `lib/generate.ts`: validação de frontmatter, `title` 50 a 60 caracteres, `summary` 140 a 160, `sources` com URL real, links internos para pelo menos 2 slugs existentes, mínimo 1200 palavras, proibição de travessões, palavras proibidas, estruturas contrastivas e placeholders. O validador do site rejeita `[[DADO REAL]]` e `TODO`, então o prompt não pode pedir marcadores no artigo final.
- Revise `lib/publish.ts`: branch `content/auto-article-AAAA-MM-DD`, commit, push e `gh pr create` em `PUBLISH_MODE=pr`; push em `master` somente em `PUBLISH_MODE=direct`.
- Se o host não tiver systemd, adapte para cron preservando lock, idempotência diária, alerta e logs.

## Instalação e operação

```bash
cd /caminho/do/robson-cassiano-portfolio
bun install --frozen-lockfile
bun test automation/daily-article
bun run automation/daily-article/keyword-research.ts
bun run automation/daily-article/daily-article.ts --dry-run
bash automation/daily-article/install-systemd.sh
# revise ~/.config/portfolio-daily-article/env
systemctl --user daemon-reload
systemctl --user enable --now portfolio-daily-article.timer
loginctl enable-linger "$USER"
systemctl --user list-timers portfolio-daily-article.timer
```

O timer sugerido roda às 09:00 no fuso `America/Sao_Paulo`, com `Persistent=true`. O serviço deve passar pelo build completo `bun run build`, incluindo validação estática e links internos.

## Critérios de aceite

- Testes de `automation/daily-article` passam.
- `keyword-research.ts` grava fila real com consultas do Search Console e volume do Keyword Planner.
- `daily-article.ts --dry-run` gera um artigo que passa em todas as validações sem modificar o repositório.
- Execução real em `PUBLISH_MODE=pr` cria branch, commit, push e PR com o artigo novo e os artefatos gerados pelo build.
- Reexecutar no mesmo dia termina sem duplicar artigo.
- Worktree volta limpo após falha de build.
- Timer está ativo, com `last-run.json` preenchido e journal acessível.
- Nenhum segredo foi gravado em arquivos versionados.

## Entregáveis

1. Relatório com comandos executados, versões, resultados de testes e link do PR.
2. Lista de variáveis configuradas em `~/.config/portfolio-daily-article/env` com valores ocultos.
3. Estado da fila e do histórico em `STATE_DIR`.
4. Instruções para pausar, reativar e alternar `PUBLISH_MODE`.
