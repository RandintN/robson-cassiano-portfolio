# Robson Cassiano Portfolio

Portfolio + sovereign Markdown CMS + email capture, hosted entirely on **Cloudflare Pages**
at `https://eu.robsoncassiano.software/`.

**PT-BR is the canonical language** (`/`); a full English portal lives at `/en/`.

## 🚀 Stack

- **Angular 21** — zoneless, standalone components, signals-first.
- **Tailwind CSS v4** — compiled AOT by the CLI (`bun run build:css`).
- **Bun** — runtime for every build script.
- **Cloudflare Pages** — static hosting + Pages Functions at the edge.
- **Cloudflare D1** — subscribers, newsletter log and drip-sequence state.
- **Markdown CMS** — `content/articles/*.md` is the single source of truth.

## 🧱 Architecture

### 1. Content pipeline (`bun run build`)

```
build:css  →  sync-content.js  →  ng build  →  generate-static-articles.js
```

| Step | What it does |
| :--- | :--- |
| `build:css` | Compiles `src/styles.css` → `src/assets/css/styles.css`. |
| `sync-content.js` | Parses frontmatter of `content/articles/*.md` → `src/assets/content/articles.json` (build input) and `articles-index.json` (runtime listing, no bodies), regenerates `sitemap.xml` and refreshes the `<!-- ARTICLES:START/END -->` catalog inside `llms.txt`, `llms-full.txt`, `index.md` and `index-en.md`. |
| `ng build` | Builds the SPA shell and copies root assets (`_headers`, `_redirects`, `robots.txt`, `llms.txt`, `404.html`, …) into `dist`. |
| `generate-static-articles.js` | Pre-renders `dist/artigos/{slug}/index.html` with semantic HTML + JSON-LD, its `.md` twin, the `/artigos/` hub, the `/en/` portal and the static shells. |

### 2. Pre-rendering and crawler visibility

- **Articles** are fully static: `<article>`, `<h1>`, tables, code blocks and per-language
  JSON-LD (`BlogPosting`, `BreadcrumbList`, `VideoObject`) are in the HTML payload, no JS required.
- **Home and `/en/`** ship a build-time *static shell* (`scripts/lib/static-shell.js`) injected inside
  `<app-root>`: navigation, the full article catalog, proof metrics, visible FAQ text and footer.
  Angular replaces that block on bootstrap, so JS users get the app and non-JS clients
  (GPTBot, ClaudeBot, PerplexityBot, CCBot, social bots) still get real content and internal links.
- **`/artigos/`** is a real collection page (`CollectionPage` + `ItemList`) instead of a 404.
- **Markdown negotiation** (`functions/_middleware.ts`): any request with
  `Accept: text/markdown` (or `?format=markdown`) to `/`, `/en/`, `/artigos/` or
  `/artigos/{slug}/` receives the Markdown twin plus `x-markdown-tokens` and a canonical `Link` header.
  An article drops from ~26 kB of HTML to ~5 kB of Markdown.

### 3. Edge

- `functions/api/subscribe.ts`, `unsubscribe.ts`, `broadcast.ts` — lead capture and dispatch.
- `functions/_middleware.ts` — content negotiation, CORS preflight, `Vary: Accept`.
- `workers/cron-publisher` — scheduled publishing, 7-day drip sequence, broadcast, unsubscribe.
- `workers/email-router` — envio de e-mail autenticado por service binding.

### 4. Caching (`_headers`)

> ⚠️ **Cloudflare concatenates `Cache-Control` from every matching rule** — it is not "last wins".
> Keep rules disjoint per path and never put `Cache-Control` under `/*`.

- `/*.js` and `/styles-*.css` → `max-age=31536000, immutable` (content-addressed builds).
- `/assets/images/*`, `/assets/icons/*` → immutable.
- `/assets/content/*`, `/assets/i18n/*`, HTML → `max-age=0, must-revalidate`.

The SSG pages reference a content-addressed `/styles-artigos.<hash>.css` on purpose: Cloudflare's
zone-level Browser Cache TTL caps the un-hashed `/assets/css/styles.css` at 4 hours.

## 🛠️ Commands

| Action | Command |
| :--- | :--- |
| Dev server | `bun run dev` |
| Sync content + sitemap + catalogs | `bun run sync` |
| Full build (SSG included) | `bun run build` |
| CI build with frozen lockfile | `bun run build:ci` |
| Regenerate OG images (needs ImageMagick, run **after** sync) | `bun run og:images` |
| Validate static SEO output | `bun run seo:check` |
| Validate internal links | `bun run links:check` |
| Validate external links | `bun run links:check:external` |
| Check image budget and unused images | `bun run assets:budget` |
| Deploy to Cloudflare Pages | `bun run pages:deploy` |
| Local Pages + Functions emulation | `bun run pages:dev` |
| Apply D1 migrations | `bun run db:migrate` |
| Export D1 snapshot | `bun run db:backup` |
| Deploy cron-publisher | `cd workers/cron-publisher && bun run deploy` |
| Deploy email-router | `cd workers/email-router && bun run deploy` |
| Worker tests | `cd workers/cron-publisher && bun test` |

Wrangler is authenticated via OAuth, so `pages:deploy` works without `CLOUDFLARE_API_TOKEN`.
Os dois workers usam `cloudflare.config.ts` e `cf deploy`. O `wrangler.toml` da raiz permanece
apenas para o projeto Pages e para o comando `wrangler pages functions build`.

## ✍️ Publishing an article

Create `content/articles/my-slug.md`:

```markdown
---
title: "Article title (≤60 chars)"
slug: "my-slug"
date: "2026-09-12"
updated: "2026-09-12"
author: "Robson Cassiano"
category: "Career & Engineering"
readTime: "6 min de leitura"
tags: ["Java", "Spring Boot"]
summary: "140–160 char summary used for meta description and social cards."
coverImage: "assets/images/robson-cassiano-mentor.jpg"
canonicalUrl: "https://eu.robsoncassiano.software/artigos/my-slug/"
youtubeVideoId: "optional"
videoDuration: "PT1H12M"
---

# Article title

Body in Markdown…
```

Then `bun run build` (or push — the Cloudflare Pages Git integration builds and deploys).

Optional English metadata for cards and the `/en` shell lives in
`src/assets/content/articles.en.json` (keyed by slug: `title`, `summary`, `category`, `readTime`).

`sync-content.js` emits two catalogues from the same source and they are not interchangeable:

| File | Consumer | Contents |
| :--- | :--- | :--- |
| `src/assets/content/articles.json` | build only (`generate-static-articles.js`, `generate-og-images.js`, `auto-publish.ts`) | Full entries, including the `content` markdown bodies. Excluded from `dist` via the `ignore` list in `angular.json`. |
| `src/assets/content/articles-index.json` | the Angular app at runtime | The same entries without `content`. 12 KB instead of 115 KB, because the bodies are 85% of the payload and the cards never read them. |

Publishing the full catalogue is what makes the homepage pay 40 KB per visit, and dropping the
listing one empties the article grid; `validate-static-output.js` fails the build on either.

## 🌐 Bilingual layer

| Surface | PT | EN |
| :--- | :--- | :--- |
| Page | `/` | `/en/` |
| Markdown alternate | `index.md` | `index-en.md` |
| UI strings | `src/assets/i18n/br.json` | `src/assets/i18n/en.json` |
| Article listing (runtime) | `articles-index.json` | `articles.en.json` |
| Schema `inLanguage` | `pt-BR` | `en-US` |

Both dictionaries must keep identical key sets (currently 112 each). Articles themselves are
Portuguese-only today, so article pages declare `pt-BR` + `x-default` without an `en` alternate.

## 🗄️ D1 migrations e recuperação

O schema do D1 vive em `migrations/`. A migração inicial `0001_initial_schema.sql` é idempotente
e foi aplicada ao banco de produção. Novas alterações de schema devem ser arquivos novos em
`migrations/` e aplicadas com:

```bash
bun run db:migrate
```

O comando usa `cf d1 migrations apply 0bfffdf2-cba9-4abb-90e4-72325fb1b640` e registra o histórico
na tabela `d1_migrations`. Para desenvolvimento local, use `bun run db:migrate:local`.

O D1 de produção usa o backend `production` e tem Time Travel sempre ativo, com retenção de
30 dias no Workers Paid ou 7 dias no Workers Free. Consulte o ponto atual e restaure quando
necessário:

```bash
cf d1 time-travel get-bookmark 0bfffdf2-cba9-4abb-90e4-72325fb1b640
cf d1 time-travel get-bookmark 0bfffdf2-cba9-4abb-90e4-72325fb1b640 --timestamp "2026-12-22T17:00:00+00:00"
cf d1 time-travel restore 0bfffdf2-cba9-4abb-90e4-72325fb1b640 --bookmark <BOOKMARK>
```

A restauração sobrescreve o banco no lugar e cancela consultas em voo. O retorno informa um
bookmark anterior para desfazer a restauração. Para retenção além de 30 dias, o caminho indicado
pela Cloudflare é exportar o D1 para R2 por um Workflow; o script `bun run db:backup` mantém um
dump SQL local via `wrangler d1 export` para backup fora da conta.

## ⚠️ Operational notes

1. **Build/deploy runs on the Cloudflare Pages Git integration.** Configure the Pages build
    command as `bun install --frozen-lockfile && bun run build` (same as `bun run build:ci`).
    There is no GitHub Actions workflow on purpose; do not recreate one.
2. **Worker secrets.** O `email-router` só aceita chamadas via service binding e exige
    `ROUTER_SECRET` no header `Authorization: Bearer`. Configure o mesmo valor com
    `cf workers secrets update ROUTER_SECRET --worker robson-cassiano-email-router`
    e `cf workers secrets update ROUTER_SECRET --worker robson-cassiano-cron-publisher`.
    O descadastro exige token HMAC e falha fechado quando `ADMIN_SECRET`/`CRON_SECRET`
    não está configurado.
    Alertas de erro são enviados para `robson.cassiano.pro@gmail.com` via
    `POST /api/alert` autenticado e binding `EMAIL_ROUTER`. O destino pode ser trocado
    pela variável `ADMIN_EMAIL` no worker. Para o build do Pages, configure
    `ALERT_SECRET` no worker e nas variáveis de produção do projeto Pages com o mesmo
    valor; o wrapper usa esse segredo para chamar `/api/alert`.
3. A production deploy takes ~1 minute; the new alias can serve stale HTML until propagation
   finishes. Re-check with a cache-busting query before assuming a bug.
4. **Two images still carry a pre-`_headers`-rewrite cached response**
   (`/assets/images/Robson-Cassiano-512.webp`, `/assets/icons/logo-header.webp` →
   `max-age=31536000, must-revalidate, immutable`). Harmless (ETag revalidation), but the only fix
   is a purge: Cloudflare dashboard → Caching → Purge by URL, or a token with the `cache_purge` scope.
5. `scripts/publish-transcript.ts` is intentionally untracked; it requires `ZERNIO_API_KEY` from
   the environment (Bun loads `.env`) and must never carry a hardcoded key.
6. OG images are generated by `bun scripts/generate-og-images.js` inside `bun run build`.
   The build wrapper `scripts/build.js` also sends an alert e-mail when any stage fails.
7. `scripts/sync-content.js` valida frontmatter, metadados, headings, code fences, placeholders
   e fontes antes de gerar catálogos. O worker valida o artigo gerado antes do commit no GitHub;
   artigo reprovado não é publicado e dispara alerta para o e-mail administrativo.

## 🔗 Related documents

- `AGENTS.md` — engineering guidelines for this repository.
- `SEO-AEO-IMPLEMENTATION.md` — the original SEO/AEO/GEO audit.
- `docs/cloudflare-platform.md`: plano de saída do Pages Functions para Workers Static Assets e decisões sobre AI Gateway, Queues e Workflows.
- `.agents/skills/` — operational skills (publishing articles, email capture, Turnstile).
