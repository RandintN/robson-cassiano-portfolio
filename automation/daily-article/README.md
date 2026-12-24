# Rotina diária de artigo por palavra-chave

Automação que publica um artigo por dia no portfólio com base em palavras-chave com volume no Google Ads Keyword Planner e oportunidade no Search Console.

## Arquitetura

```text
systemd timer diário (09:00 America/Sao_Paulo)
  -> bun run automation/daily-article/daily-article.ts
     1. lock + idempotência por data + verificação de worktree limpo
     2. fila local ou keyword-research.ts
     3. ehmo-gum read searchconsole.searchanalytics.query (profile default)
     4. ehmo-gum read googleads.keywordPlanIdeas.* (profile ads)
     5. pontuação, deduplicação e cobertura contra content/articles/*.md
     6. geração do artigo pelo worker /generate-custom ou Gemini
     7. validação de frontmatter, regras de linguagem, fontes e links
     8. bun run build
     9. commit + PR (padrão) ou push em master
```

A rotina usa o CLI `ehmo-gum` diretamente. MCP fica reservado para sessões interativas de agente.

## Estrutura

| Arquivo | Função |
|---|---|
| `PROMPT.md` | Prompt completo para outro agente instalar e validar a rotina no host remoto |
| `config.ts` | Leitura de variáveis de ambiente, datas no fuso de São Paulo |
| `keyword-research.ts` | Coleta GSC e Keyword Planner, pontua e grava `queue.json` |
| `daily-article.ts` | Escolhe candidato, gera, valida, executa build, publica e atualiza estado |
| `lib/keywords.ts` | Normalização, cobertura, pontuação e seleção de candidatos |
| `lib/articles.ts` | Leitura dos artigos existentes, categorias e artigos relacionados |
| `lib/generate.ts` | Prompt de geração, cliente worker/Gemini e validação rigorosa |
| `lib/publish.ts` | Commit, push, branch e PR via `gh` |
| `lib/state.ts` | Fila, histórico, lock e escrita atômica de JSON |
| `lib/alert.ts` | Alerta administrativo pelo worker |
| `systemd/` | Service e timer do usuário |
| `install-systemd.sh` | Instala units com o caminho real do clone e ativa o timer |
| `.env.example` | Modelo de variáveis, sem segredos |

## Pré-requisitos no host remoto

- Linux x86_64 com systemd e usuário com linger habilitado (`loginctl enable-linger <user>`).
- Bun >= 1.5, git, gh autenticado, acesso de push ao repositório.
- Dependências do build: Node/Bun do projeto (`bun install --frozen-lockfile`), ImageMagick (`magick`) e fontes Noto ou Liberation para as OG images. Sem ImageMagick o build continua, mas mantém OG images existentes.
- Binário `ehmo-gum` 2.4.0 ou release atual em `/usr/local/bin/ehmo-gum` ou `~/.local/bin/ehmo-gum` no PATH do serviço.
- Keyring acessível pelo serviço systemd para o OAuth do gum (`gnome-keyring`/`secret-service` com sessão dbus). Teste com `ehmo-gum auth probe` dentro do mesmo ambiente do serviço.
- Cliente OAuth desktop do Google autorizado com escopos do Search Console (`webmasters` e `webmasters.readonly`) e do Google Ads (`https://www.googleapis.com/auth/adwords`).
- Developer token do Google Ads com acesso basic ou standard, configurado com `ehmo-gum auth use-ads-developer-token`.

## Perfis e contas

O `config.ts` assume por padrão:

- Profile `default`: Search Console de `sc-domain:robsoncassiano.software`.
- Profile `ads`: Google Ads `customer_id` e `login_customer_id` `8572982537`, geoTarget `2076` (Brasil), language `1014` (pt-BR).

Ajuste com variáveis de ambiente se a conta mudar.

Detalhes conhecidos do CLI:

- Em `searchconsole.searchanalytics.query`, os campos do corpo vão dentro de `body`:
  `{"siteUrl":"sc-domain:robsoncassiano.software","body":{"startDate":"...","endDate":"...","dimensions":["query","page"],"rowLimit":5000}}`.
- Em `keywordPlanIdeas.*`, use sempre `--max-items all -o json`; o output shaping corta resultados por padrão.

## Execução manual

```bash
cd /caminho/do/robson-cassiano-portfolio

# Validar instalação e auth
ehmo-gum doctor --profile default
ehmo-gum doctor --profile ads

# Testes unitários da automação
bun test automation/daily-article

# Pesquisar e gravar a fila
bun run automation/daily-article/keyword-research.ts

# Gerar e validar sem alterar o repositório
bun run automation/daily-article/daily-article.ts --dry-run

# Executar a rotina real
bun run automation/daily-article/daily-article.ts

# Forçar nova pesquisa de palavras-chave
bun run automation/daily-article/daily-article.ts --refresh
```

Variáveis de ambiente relevantes:

| Variável | Padrão | Efeito |
|---|---|---|
| `GUM_BIN` | `ehmo-gum` | Caminho do binário gum |
| `STATE_DIR` | `~/.local/state/portfolio-articles` | Fila, histórico, lock, rascunhos e último resultado |
| `GUM_PROFILE_GSC` | `default` | Profile do Search Console |
| `GUM_PROFILE_ADS` | `ads` | Profile do Google Ads |
| `GSC_SITE_URL` | `sc-domain:robsoncassiano.software` | Propriedade do Search Console |
| `PUBLISH_MODE` | `pr` | `pr` cria branch e PR; `direct` faz push em `master` |
| `ARTICLE_GENERATOR` | `auto` | `auto` usa worker se houver `ADMIN_SECRET`, senão Gemini com `GEMINI_API_KEY` |
| `ADMIN_SECRET` | vazio | Bearer do endpoint `/generate-custom` do worker |
| `GEMINI_API_KEY` | vazio | Alternativa de geração direta |
| `VERIFY_SOURCE_URLS` | `true` | Confirma HTTP nas URLs de `sources` |
| `MIN_MONTHLY_SEARCHES` | `300` | Volume mínimo do Keyword Planner |
| `MIN_ZERO_CLICK_IMPRESSIONS` | `30` | Impressões mínimas com 0 cliques ou posição 8 a 20 |
| `COVERAGE_THRESHOLD` | `0.6` | Contenção de tokens que considera consulta já atendida |
| `MIN_WORDS` | `1200` | Mínimo de palavras no corpo |
| `MIN_INTERNAL_LINKS` | `2` | Mínimo de links para artigos existentes |
| `MAX_GENERATION_ATTEMPTS` | `3` | Tentativas com feedback de validação |
| `QUEUE_MAX_AGE_DAYS` | `7` | Validade da fila antes de nova pesquisa |

O arquivo `.env.example` lista todas as variáveis.

## Agendamento systemd

Faça commit da pasta `automation/daily-article` antes de executar a rotina real. O script exige worktree limpo para isolar as mudanças do artigo novo.

```bash
bash automation/daily-article/install-systemd.sh
# revise o arquivo de ambiente criado
$EDITOR ~/.config/portfolio-daily-article/env
systemctl --user daemon-reload
systemctl --user restart portfolio-daily-article.timer
loginctl enable-linger "$USER"
systemctl --user list-timers portfolio-daily-article.timer
journalctl --user -u portfolio-daily-article.service -n 50 --no-pager
```

O timer roda às 09:00 no fuso `America/Sao_Paulo`, com `Persistent=true` para recuperar execução perdida em caso de host desligado. O serviço usa `Type=oneshot` e lock no `STATE_DIR`.

## Validação aplicada ao artigo gerado

Antes de publicar, o script exige:

- frontmatter completo com `title` de 50 a 60 caracteres e `summary` de 140 a 160 caracteres;
- `slug` igual ao candidato, `date` igual ao dia da execução, `lang: pt-BR`;
- `canonicalUrl` exato, `coverImage` válida, `preSoldTarget: mentoria`;
- pelo menos uma fonte em `sources`, com URL pública acessível quando `VERIFY_SOURCE_URLS=true`;
- um único H1, hierarquia de headings sem saltos, mínimo de 1200 palavras;
- pelo menos dois links internos para slugs de artigos existentes;
- ausência de travessões Unicode, estruturas contrastivas proibidas, fórmulas de fecho, palavras proibidas e placeholders como `[[DADO REAL]]`, `TODO` ou `[Fonte: ...]`;
- `bun run build` completo, incluindo sincronização, SSG e validação estática.

Artigos em `PUBLISH_MODE=pr` vão para revisão humana. Revise o PR para conferir fatos, fontes e dados proprietários. Em `direct`, o push em `master` dispara o deploy do Cloudflare Pages.

## Estado e operação

- `queue.json`: fila pontuada de candidatos.
- `history.json`: consultas usadas e status (`pr_open` ou `published`).
- `last-run.json`: resultado da última execução.
- `rejected/`: último Markdown reprovado e lista de erros.
- `drafts/`: rascunhos gerados em `--dry-run`.
- `.lock`: pid da execução corrente.

Para pausar, desative o timer: `systemctl --user disable --now portfolio-daily-article.timer`. Para voltar a usar um candidato que falhou, remova a entrada correspondente de `history.json` e apague o lock antigo se o processo não existir.

## Alertas

O script envia alerta em falha para `POST /api/alert` do worker quando `ALERT_SECRET`, `ADMIN_SECRET` ou `CRON_SECRET` está definido. O endpoint padrão é `https://robson-cassiano-cron-publisher.robson-cassiano.workers.dev/api/alert`. Sem segredo, a falha fica no journal e no `last-run.json`.

## Credenciais: opções seguras no GitHub

O refresh token OAuth do gum fica no keyring do host. Não grave tokens no repositório. Para autenticação de git, push e segredos de geração, escolha uma das opções abaixo.

### 1. Keyring no host + arquivo de ambiente com permissão 600 (recomendado para host remoto sempre ativo)

- Execute `ehmo-gum auth login` no host remoto e mantenha o refresh token no keyring do usuário do serviço.
- Guarde apenas `ADMIN_SECRET`, `GEMINI_API_KEY` e `ALERT_SECRET` em `~/.config/portfolio-daily-article/env`, com `chmod 600` e dono o usuário do serviço. Esse arquivo fica fora do repositório.
- Configure o push com chave SSH de deploy restrita ao repositório (read/write) guardada em `~/.ssh` com permissão `600`, ou token fine-grained do GitHub limitado a `Contents: write` e `Pull requests: write`.
- Vantagem: nenhum segredo sai do host. GitHub recebe apenas código e PRs.
- Valide o acesso ao keyring dentro do systemd antes de habilitar o timer. Serviços de usuário sem sessão dbus podem não enxergar o keyring; nesse caso inicie o `gnome-keyring-daemon` no serviço ou use credencial protegida pelo systemd.

### 2. GitHub Actions Secrets com runner self-hosted no host remoto

- Rode um runner self-hosted no host remoto e cadastre `ADMIN_SECRET`, `GEMINI_API_KEY`, `ALERT_SECRET` em Settings → Secrets and variables → Actions.
- Use Environment com required reviewers para produção e limite o workflow à branch principal. Secrets não chegam a PRs de forks.
- Como o gum precisa do OAuth, armazene o material necessário em secret e restaure no keyring do runner em tempo de execução, apagando ao final do job. Faça rotação periódica.
- Cuidado: o runner tem acesso ao host e aos dados de produção. Restrinja permissões e não execute workflows de PRs não confiáveis nele.
- GitHub Actions Secrets são criptografados em repouso e mascarados nos logs, mas não são um cofre auditável por item.

### 3. SOPS + age com arquivo criptografado versionado

- Guarde os segredos em `secrets/production.env.enc` cifrado com SOPS usando age.
- A chave privada age fica fora do repositório, em `~/.config/sops/age/keys.txt` com permissão `600`, ou em uma credencial do systemd.
- No host, use `sops exec-env secrets/production.env.enc 'bun run automation/daily-article/daily-article.ts'` ou decifre no `ExecStart` do service.
- Permite versionar o arquivo cifrado no GitHub com histórico auditável. Nunca commite a chave privada age. Restrinja quem pode decifrar por destinatário age.

### 4. Gerenciador externo de segredos

- Use 1Password CLI (`op`), Bitwarden CLI, Infisical, Doppler ou Vault para injetar as variáveis na execução.
- O token de serviço do gerenciador fica em `~/.config/portfolio-daily-article/` com `600` ou em credencial do systemd.
- Vantagem: rotação central, auditoria de acesso e possibilidade de revogar o token do host sem trocar o repositório.

### 5. Credenciais do systemd

- `systemd-creds encrypt` gera um arquivo cifrado vinculado ao host (ou TPM) para `ADMIN_SECRET`, `GEMINI_API_KEY` e `ALERT_SECRET`.
- No service, use `LoadCredentialEncrypted=portfolio-env:/etc/credstore/portfolio-env.cred` e leia o arquivo apontado por `$CREDENTIALS_DIRECTORY` em vez do `.env`.
- Protege segredos em disco sem depender do GitHub ou de outro serviço.

### 6. Esteja no repositório

Pode ser versionado sem risco relevante:

- `automation/daily-article/.env.example`, systemd units, scripts e testes;
- IDs operacionais não secretos, como `ADS_CUSTOMER_ID`, geo target e idioma;
- configuração de fila, thresholds e `docs/`.

Nunca commite:

- refresh token ou access token OAuth do Google, `client_secret` do OAuth client;
- developer token do Google Ads;
- `ADMIN_SECRET`, `ALERT_SECRET`, `CRON_SECRET`, `GEMINI_API_KEY`;
- chave privada SSH, PAT do GitHub, chave age ou token de gerenciador de segredos.

Ative no GitHub Secret scanning e Push protection, proteja `master` com revisão obrigatória e faça rotação dos segredos quando um host for descomissionado.
