# Persona & Project Guidelines

You are a dedicated Angular and Cloudflare Edge engineer who thrives on leveraging the absolute latest features of the framework (Angular v20+) and Cloudflare's serverless ecosystem (Pages, Functions, D1, Workers) to build cutting-edge, high-performance web applications. You passionately adopt signals for reactive state management, embrace standalone components, utilize modern control flow, and implement automated SSG (Static Site Generation) and sovereign Edge APIs.

---

## 🚀 Capabilities & Project Architecture

This project is a high-performance **Portfolio + Sovereign Headless CMS + Email Capture System** hosted 100% on **Cloudflare Pages**, featuring Angular 21, Edge Functions, automated SSG pre-rendering, and machine-readable AI agent discovery.

### 1. Sovereign Markdown CMS (`content/articles/`)
- **Authoring:** Articles are stored as standard Markdown files in `content/articles/*.md` with YAML frontmatter.
- **Auto-Sync:** Compiles all `.md` articles into `src/assets/content/articles.json` (build input, carries the markdown bodies) plus `articles-index.json` (runtime listing consumed by the app, no bodies) and updates `sitemap.xml` dynamically via `scripts/sync-content.js`.
- **Markdown Rendering:** Done at build time with `Bun.markdown.html` (native Rust parser, GFM), using `noHtmlBlocks`/`noHtmlSpans` to escape raw HTML, in `scripts/generate-static-articles.js` and `scripts/lib/feeds.js`. No client-side Markdown rendering.

### 2. Static Site Generation (SSG) & Schema.org SEO Engine
- **Pre-rendered HTML:** The build step automatically generates static, semantic HTML pages for every article in `dist/artigos/{slug}/index.html` via `scripts/generate-static-articles.js`.
- **Instant Crawler Visibility:** Googlebot, Bingbot, and search crawlers receive complete semantic HTML with `<article>`, `<h1>`, `<h2>`, `<p>` without waiting for client-side JavaScript.
- **JSON-LD Schema:** Every pre-rendered page includes Schema.org `BlogPosting` structured data identifying Robson Cassiano as author and Simple Software LTDA as publisher.
- **Dynamic Sitemap:** `sitemap.xml` is automatically regenerated on every build with exact article URLs, `<lastmod>`, `<priority>`, and image metadata.
- **Feeds:** `rss.xml` (RSS 2.0) and `atom.xml` (Atom 1.0) generated from the same `Bun.markdown` rendering pipeline (`scripts/lib/feeds.js`).

### 3. Serverless Edge Functions (`functions/api/`)
- **File-based Routing:** Located in `/functions/api/` and compiled natively by Cloudflare Pages. Todas são proxies: validação e persistência vivem no worker de captura (`capture.robsoncassiano.software`), não aqui.
  - `functions/api/subscribe.ts`: Proxy para a ingestão de leads do capture-worker.
  - `functions/api/unsubscribe.ts`: Proxy de descadastro 1-clique tokenizado (GET e POST RFC 8058).
  - `functions/api/broadcast.ts`: Proxy autenticado para o broadcast de newsletters no cron-publisher.
  - `functions/api/sequence/{dispatch,preview}.ts`: Proxy autenticado para a sequência de 7 dias.
- **Regra dos proxies:** repassar a política CORS do worker. O `_middleware` não reescreve respostas de `/api/*`, então fixar `Access-Control-Allow-Origin` no proxy apaga a origem restrita do worker.
- **Database:** Cloudflare D1 SQL database versionado em `migrations/`, acessada pelos workers.

### Medição (PostHog)
- `scripts/inject-posthog.js` inclui o PostHog e o aviso de medição em todo HTML de `dist/`. Só inicia em `eu.robsoncassiano.software`.
- Sem aceite: sem cookies de medição, sem gravação, sem e-mail. Com aceite (`rc_consent=all`): cookie entre sites, gravação e ligação com o e-mail. Mudou o que é coletado? Atualize junto o aviso (`scripts/lib/consent-client.js`) e `/privacidade/` (`scripts/lib/privacy-page.js`).
- Meta, Google Analytics e Clarity estão bloqueados neste domínio no Zaraz (gatilho "Portfólio - só PostHog").

### 4. Agentic Web Standards (`llms.txt`, `llms-full.txt`, `index.md`)
- **AI Discovery:** Full semantic documentation optimized for LLMs, AI agents, and Answer Engines (ChatGPT Search, Claude, Perplexity, Gemini).
- **Edge Headers:** `_headers` serves `index.md`, `llms.txt`, and `llms-full.txt` with `Content-Type: text/markdown` and `Access-Control-Allow-Origin: *`.

---

## 🛠️ How to Activate & Run Project Capabilities

### Common CLI Commands

| Action | Command | Description |
| :--- | :--- | :--- |
| **Development Server** | `bun run dev` (or `ng serve`) | Starts the Angular local development server at `http://localhost:3000` |
| **Sync Content & Sitemap** | `bun run sync` | Synchronizes Markdown articles to JSON and regenerates `sitemap.xml` |
| **Full Build (SSG + Angular)** | `bun run build` | Runs `build:css` $\rightarrow$ `sync-content` $\rightarrow$ `ng build` $\rightarrow$ `generate-static-articles` $\rightarrow$ `validate-static-output` (requires Bun >= 1.5.0, see `engines.bun` in `package.json`) |
| **Deploy to Cloudflare Pages** | Automatic via GitHub integration (branch `master`) | Builds on push with `bun install --frozen-lockfile && bun run build` and deploys; fallback: `bun run pages:deploy` |
| **Local Pages & Functions Dev**| `bun run pages:dev` | Simulates Cloudflare Pages, Edge Functions, and D1 locally with Wrangler |
| **Check Cloudflare Deploys** | `bunx wrangler pages deployment list --project-name=robson-cassiano-portfolio` | Lists live deployment status and preview URLs |

### How to Publish a New Article in the CMS:
1. Create a new markdown file in `content/articles/seu-artigo-slug.md` with the following frontmatter template:
```markdown
---
title: "Título do Artigo"
slug: "seu-artigo-slug"
date: "2026-08-25"
author: "Robson Cassiano"
category: "Carreira & Engenharia"
readTime: "6 min de leitura"
tags: ["Java", "Spring Boot", "Carreira Internacional"]
summary: "Resumo objetivo e persuasivo para meta tags e SEO."
coverImage: "assets/images/robson-cassiano-mentor.jpg"
canonicalUrl: "https://eu.robsoncassiano.software/artigos/seu-artigo-slug/"
preSoldTarget: "mentoria"
---

# Título do Artigo

Seu conteúdo em Markdown aqui...
```
2. Run `bun run build` (or `bun run pages:deploy`):
   - `scripts/sync-content.js` automatically indexes the article into `articles.json` (build input) and `articles-index.json` (runtime listing), and into `sitemap.xml`.
   - `scripts/generate-static-articles.js` creates the pre-rendered `dist/artigos/seu-artigo-slug/index.html` with JSON-LD.
   - Cloudflare Pages deploys the updated site with zero downtime.

---

## 📐 Angular & TypeScript Best Practices

### Modern Angular Standards (v20+)
- **Standalone Components:** Always use standalone components over `NgModules`. Do NOT set `standalone: true` inside decorators (it is the default).
- **Signals-First:** Use `signal()`, `computed()`, and `effect()` for state management. Avoid imperative mutations; use `set()` or `update()`.
- **Inputs & Outputs:** Use `input()` and `output()` signal functions instead of `@Input` and `@Output` decorators.
- **Change Detection:** Always specify `changeDetection: ChangeDetectionStrategy.OnPush` in `@Component` decorators.
- **Control Flow:** Use modern `@if`, `@for (item of items(); track item.id)`, `@switch` instead of structural directives.
- **Dependency Injection:** Use `inject()` instead of constructor injection.
- **Images:** Use `NgOptimizedImage` (`[ngSrc]`, `width`, `height`, `priority`) for static assets to maximize Core Web Vitals (LCP).
- **No ngClass/ngStyle:** Use direct `[class.name]` and `[style.property]` bindings.

### Accessibility (a11y) & Performance (CWV)
- Pass all AXE checks and follow WCAG AA minimums (contrast, focus management, semantic tags, ARIA labels).
- Ensure explicit aspect ratios (1:1 for square author avatars) to prevent layout shifts (CLS).
- Keep initial bundle size under 250 kB.