import fs from 'node:fs';
import path from 'node:path';
import { parseFrontmatter, validateArticle } from '../../../shared/article-validation.ts';
import type { AppConfig } from '../config.ts';
import { existingCategories, findRelatedArticles } from './articles.ts';
import type { ArticleDoc, Candidate } from './keywords.ts';

export const DEFAULT_COVER_IMAGE = 'assets/images/robson-cassiano-mentor.jpg';
export const CANONICAL_BASE = 'https://eu.robsoncassiano.software';

export interface ValidatedMarkdown {
  errors: string[];
  meta: Record<string, unknown>;
  body: string;
  wordCount: number;
}

export interface GeneratedArticle {
  markdown: string;
  validation: ValidatedMarkdown;
  related: ArticleDoc[];
}

export class ArticleValidationError extends Error {
  errors: string[];
  markdown: string;

  constructor(errors: string[], markdown: string) {
    super(`Artigo reprovado na validação:\n- ${errors.join('\n- ')}`);
    this.name = 'ArticleValidationError';
    this.errors = errors;
    this.markdown = markdown;
  }
}

const LANGUAGE_RULES: Array<[string, RegExp]> = [
  ['travessão Unicode (U+2013 ou U+2014)', /[\u2013\u2014]/],
  ['estrutura contrastiva proibida', /\bn[aã]o\s+[ée]\s+[^.!?\n]{1,60}?,\s*[ée]\s+/i],
  ['estrutura contrastiva proibida', /\bn[aã]o\s+apenas\b[^.!?\n]{0,80}\bmas\b/i],
  ['estrutura contrastiva proibida', /\blonge\s+de\s+ser\b/i],
  ['fórmula de fecho proibida', /\b(em\s+conclus[aã]o|por\s+fim|finalmente)\b/i],
  ['palavra proibida', /\b(coach|coaching|executivo|ru[ií]do|reside|assertivo|deliberado)\b/i],
  [
    'expressão proibida',
    /\b(deixar\s+dinheiro\s+na\s+mesa|(mudar|virar|inverter)\s+o\s+jogo)\b/i,
  ],
];

const PLACEHOLDER_PATTERNS: RegExp[] = [
  /Título Analítico e Preciso/i,
  /\[Desenvolvimento textual/i,
  /\[\[?\s*dado\s+real/i,
  /\[Exemplo propriet[aá]rio/i,
  /\[Fonte:/i,
  /\bTODO\b/,
  /Lorem ipsum/i,
  /\[(?:inserir|preencher)[^\]]*\]/i,
];

export function countWords(markdownBody: string): number {
  const text = markdownBody
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' ');
  return text.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
}

export function validateArticleMarkdown(
  markdown: string,
  options: {
    slug: string;
    today: string;
    existingSlugs: Set<string>;
    repoDir: string;
    minWords: number;
    minInternalLinks: number;
  }
): ValidatedMarkdown {
  const fileName = `${options.slug}.md`;
  const shared = validateArticle(markdown, {
    fileName,
    hasExternalSources: false,
    requireSources: true,
    strictGeneration: true,
    canonicalBase: CANONICAL_BASE,
    fileExists: (relativePath) =>
      fs.existsSync(path.resolve(options.repoDir, 'src', relativePath)),
  });

  const errors = [...shared.errors];
  const parsed = parseFrontmatter(markdown);
  const meta = parsed.meta;
  const body = parsed.body;

  if (typeof meta.slug === 'string' && meta.slug.trim() !== options.slug) {
    errors.push(`${fileName}: slug deve ser exatamente "${options.slug}"`);
  }
  if (typeof meta.date === 'string' && meta.date.trim() !== options.today) {
    errors.push(`${fileName}: date deve ser "${options.today}"`);
  }
  if (meta.lang !== 'pt-BR') {
    errors.push(`${fileName}: lang deve ser "pt-BR"`);
  }
  if (typeof meta.canonicalUrl !== 'string' || meta.canonicalUrl.trim() !== `${CANONICAL_BASE}/artigos/${options.slug}/`) {
    errors.push(`${fileName}: canonicalUrl deve ser "${CANONICAL_BASE}/artigos/${options.slug}/"`);
  }
  if (meta.coverImage !== DEFAULT_COVER_IMAGE) {
    errors.push(`${fileName}: coverImage deve ser "${DEFAULT_COVER_IMAGE}"`);
  }
  if (meta.preSoldTarget !== 'mentoria') {
    errors.push(`${fileName}: preSoldTarget deve ser "mentoria"`);
  }
  if (typeof meta.category !== 'string' || !meta.category.trim()) {
    errors.push(`${fileName}: category obrigatória`);
  }

  const wordCount = countWords(body);
  if (wordCount < options.minWords) {
    errors.push(`${fileName}: corpo com ${wordCount} palavras, mínimo ${options.minWords}`);
  }

  for (const [label, pattern] of LANGUAGE_RULES) {
    if (pattern.test(markdown)) {
      errors.push(`${fileName}: ${label} detectado`);
    }
  }
  for (const pattern of PLACEHOLDER_PATTERNS) {
    if (pattern.test(markdown)) {
      errors.push(`${fileName}: placeholder detectado (${pattern.source})`);
    }
  }

  const linkedSlugs = new Set<string>();
  const linkPattern = /\((?:https:\/\/eu\.robsoncassiano\.software)?\/artigos\/([a-z0-9-]+)(?:\.md|\/)?\)/g;
  for (const match of body.matchAll(linkPattern)) {
    const linked = match[1];
    if (linked !== options.slug) linkedSlugs.add(linked);
  }
  for (const linked of linkedSlugs) {
    if (!options.existingSlugs.has(linked)) {
      errors.push(`${fileName}: link interno aponta para slug inexistente: ${linked}`);
    }
  }
  if (linkedSlugs.size < options.minInternalLinks) {
    errors.push(
      `${fileName}: precisa de pelo menos ${options.minInternalLinks} links internos para artigos existentes (atual ${linkedSlugs.size})`
    );
  }

  return { errors, meta, body, wordCount };
}

function isPrivateOrLocalHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.local') || host === '::1') return true;
  if (/^(10|127)\./.test(host)) return true;
  if (/^192\.168\./.test(host)) return true;
  if (/^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(host)) return true;
  if (/^169\.254\./.test(host)) return true;
  return false;
}

export async function verifySourceUrls(urls: string[]): Promise<string[]> {
  const errors: string[] = [];
  for (const raw of urls) {
    let url: URL;
    try {
      url = new URL(raw);
    } catch {
      errors.push(`fonte com URL inválida: ${raw}`);
      continue;
    }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') {
      errors.push(`fonte com protocolo não permitido: ${raw}`);
      continue;
    }
    if (isPrivateOrLocalHost(url.hostname)) {
      errors.push(`fonte aponta para host local ou privado: ${raw}`);
      continue;
    }
    try {
      const response = await fetch(url, {
        method: 'GET',
        redirect: 'follow',
        headers: { 'user-agent': 'portfolio-daily-article/1.0' },
        signal: AbortSignal.timeout(10_000),
      });
      await response.body?.cancel();
      if (response.status >= 400) {
        errors.push(`fonte respondeu HTTP ${response.status}: ${raw}`);
      }
    } catch (error) {
      errors.push(
        `fonte inacessível (${error instanceof Error ? error.message : String(error)}): ${raw}`
      );
    }
  }
  return errors;
}

export function buildArticlePrompt(input: {
  candidate: Candidate;
  today: string;
  related: ArticleDoc[];
  categories: string[];
  previousErrors?: string[];
}): string {
  const { candidate, today, related, categories } = input;
  const category = related.find((article) => article.category)?.category || categories[0] || 'Carreira & Engenharia';
  const relatedLines = related
    .map((article) => `- [${article.title}](/artigos/${article.slug}/)`)
    .join('\n');
  const relatedSlugs = related.map((article) => article.slug).join(', ') || 'nenhum';
  const categoryList = (categories.length > 0 ? categories : ['Carreira & Engenharia']).join('; ');

  const frontmatter = `---
title: "Título com 50 a 60 caracteres exatos"
slug: "${candidate.slugHint}"
date: "${today}"
author: "Robson Cassiano"
category: "${category}"
readTime: "9 min de leitura"
tags: ["Tag 1", "Tag 2", "Tag 3", "Tag 4"]
summary: "Resumo com 140 a 160 caracteres exatos, objetivo e útil para SEO."
coverImage: "${DEFAULT_COVER_IMAGE}"
canonicalUrl: "${CANONICAL_BASE}/artigos/${candidate.slugHint}/"
preSoldTarget: "mentoria"
lang: "pt-BR"
sources: ["https://url-real-e-acessivel-1", "https://url-real-e-acessivel-2"]
---`;

  const validationLines = input.previousErrors?.length
    ? `\n\nA tentativa anterior foi reprovada. Corrija exatamente estes erros:\n${input.previousErrors
        .map((error) => `- ${error}`)
        .join('\n')}\n`
    : '';

  return `Você escreve para o blog técnico de Robson Cassiano em português do Brasil.

Tarefa: produzir um artigo original que atenda à intenção de busca da palavra-chave abaixo e que não duplique os artigos existentes.

Palavra-chave alvo: ${candidate.query}
Data de publicação: ${today}
Slug obrigatório: ${candidate.slugHint}
Volume mensal médio no Google Ads (Brasil, pt-BR): ${candidate.volume}
Concorrência no Google Ads: ${candidate.competition ?? 'desconhecida'}
Impressões no Search Console nos últimos 28 dias: ${candidate.impressions}
Cliques no Search Console: ${candidate.clicks}
Posição média no Search Console: ${candidate.position.toFixed(1)}
Páginas que já aparecem no Search Console: ${candidate.pages.join(', ') || 'nenhuma'}
Motivo da escolha: ${candidate.reasons.join('; ')}

Artigos existentes que podem receber links internos (use pelo menos 2 links reais para slugs existentes):
${relatedLines || '- nenhum artigo relacionado disponível; ainda assim inclua links internos conforme o repertório do site'}
Slugs existentes de referência: ${relatedSlugs}

Categorias já usadas no site (escolha uma): ${categoryList}

Regras de frontmatter:
- Retorne um único arquivo Markdown completo, sem cercas de código.
- O frontmatter deve seguir exatamente o formato abaixo, substituindo os valores pelos dados reais do artigo:
${frontmatter}
- title deve ter de 50 a 60 caracteres, contando espaços.
- summary deve ter de 140 a 160 caracteres, contando espaços.
- slug deve ser exatamente "${candidate.slugHint}".
- date deve ser exatamente "${today}".
- author deve ser "Robson Cassiano".
- category deve ser uma das categorias existentes listadas.
- readTime deve ser coerente com o tamanho, por exemplo "9 min de leitura".
- tags deve ser uma lista de 4 a 7 strings relevantes.
- coverImage deve ser exatamente "${DEFAULT_COVER_IMAGE}".
- canonicalUrl deve ser exatamente "${CANONICAL_BASE}/artigos/${candidate.slugHint}/".
- preSoldTarget deve ser "mentoria".
- lang deve ser "pt-BR".
- sources deve conter de 1 a 3 URLs públicas existentes, reais e relacionadas ao conteúdo. Nunca invente URL. Prefira documentação oficial, instituições ou fontes conhecidas verificáveis.

Regras do corpo:
- Comece com um único H1 e nenhum outro H1 no restante.
- Tenha pelo menos ${1200} palavras de conteúdo real e útil, com seções H2 claras e sem saltos de heading.
- Use links internos no formato [texto](/artigos/slug/) para pelo menos 2 artigos existentes listados acima. Todos os slugs precisam existir.
- Explique a palavra-chave na prática, com passos, critérios, exemplos e erros comuns, sem enchimento.
- Inclua uma seção de perguntas frequentes curta com respostas objetivas.
- Baseie afirmativas em fatos verificáveis ou nas fontes do frontmatter. Não invente estatísticas, salários, número de vagas, casos do Robson, depoimentos ou dados proprietários.
- Se o tema exigir dado interno que você não tem, escreva sem o número ou cites apenas o que estiver comprovado nas fontes. É proibido usar marcadores como [[DADO REAL]], TODO, [Fonte: ...], [inserir ...] ou texto entre colchetes.
- Use português do Brasil com tom técnico, direto e prático.

Regras de linguagem obrigatórias:
- Proibido travessões Unicode U+2013 e U+2014 no título, resumo, frontmatter ou corpo. Use vírgula, dois-pontos ou parênteses.
- Proibidas construções contrastivas retóricas como negação de um conceito seguida de afirmação equivalente.
- Proibidas fórmulas de fecho como "em conclusão", "por fim" e "finalmente". Termine no último argumento concreto.
- Palavras e expressões proibidas: coach, coaching, executivo, ruído, reside, assertivo, deliberado, deixar dinheiro na mesa, virar o jogo, mudar o jogo, inverter o jogo.
- Sem introduções bajuladoras, tom motivacional ou promessas de resultado.
${validationLines}`;
}

function stripMarkdownFences(markdown: string): string {
  let value = markdown.trim();
  value = value.replace(/^```(?:markdown|md)?\r?\n/i, '').replace(/\r?\n```$/i, '').trim();
  return value;
}

async function callWorkerGenerator(config: AppConfig, prompt: string): Promise<string> {
  const response = await fetch(`${config.workerUrl}/generate-custom`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.adminSecret}`,
    },
    body: JSON.stringify({ prompt }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`worker /generate-custom respondeu HTTP ${response.status}: ${text.slice(0, 1000)}`);
  }
  const data: unknown = await response.json();
  if (
    !data ||
    typeof data !== 'object' ||
    !('success' in data) ||
    data.success !== true ||
    !('markdown' in data) ||
    typeof data.markdown !== 'string'
  ) {
    throw new Error('worker /generate-custom devolveu JSON inesperado');
  }
  return data.markdown;
}

async function callGeminiGenerator(config: AppConfig, prompt: string): Promise<string> {
  if (!config.geminiApiKey) {
    throw new Error('GEMINI_API_KEY ausente para gerar com Gemini');
  }
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    config.geminiModel
  )}:generateContent`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': config.geminiApiKey,
    },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.35,
        maxOutputTokens: 8192,
      },
    }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Gemini respondeu HTTP ${response.status}: ${text.slice(0, 1000)}`);
  }
  const data: unknown = await response.json();
  if (!data || typeof data !== 'object' || !('candidates' in data) || !Array.isArray(data.candidates)) {
    throw new Error('Gemini devolveu JSON inesperado');
  }
  const candidate = data.candidates[0];
  if (!candidate || typeof candidate !== 'object' || !('content' in candidate)) return '';
  const content = candidate.content;
  if (!content || typeof content !== 'object' || !('parts' in content) || !Array.isArray(content.parts)) {
    return '';
  }
  return content.parts
    .map((part: unknown) => {
      if (part && typeof part === 'object' && 'text' in part && typeof part.text === 'string') {
        return part.text;
      }
      return '';
    })
    .join('');
}

async function callGenerator(config: AppConfig, prompt: string): Promise<string> {
  if (config.generator === 'worker') return callWorkerGenerator(config, prompt);
  if (config.generator === 'gemini') return callGeminiGenerator(config, prompt);
  if (config.adminSecret) return callWorkerGenerator(config, prompt);
  if (config.geminiApiKey) return callGeminiGenerator(config, prompt);
  throw new Error('Configure ADMIN_SECRET para o worker ou GEMINI_API_KEY para o Gemini');
}

export async function generateArticleForCandidate(
  config: AppConfig,
  candidate: Candidate,
  articles: ArticleDoc[],
  today: string
): Promise<GeneratedArticle> {
  const related = findRelatedArticles(candidate.query, articles, 5);
  const categories = existingCategories(articles);
  const existingSlugs = new Set(articles.map((article) => article.slug));
  let previousErrors: string[] = [];
  let lastMarkdown = '';

  for (let attempt = 1; attempt <= Math.max(1, config.maxGenerationAttempts); attempt += 1) {
    const prompt = buildArticlePrompt({
      candidate,
      today,
      related,
      categories,
      previousErrors,
    });
    const raw = await callGenerator(config, prompt);
    const markdown = stripMarkdownFences(raw);
    lastMarkdown = markdown;

    const validation = validateArticleMarkdown(markdown, {
      slug: candidate.slugHint,
      today,
      existingSlugs,
      repoDir: config.repoDir,
      minWords: config.minWords,
      minInternalLinks: config.minInternalLinks,
    });
    const errors = [...validation.errors];

    if (config.verifySources && Array.isArray(validation.meta.sources)) {
      const urls = validation.meta.sources.filter(
        (source): source is string => typeof source === 'string' && source.length > 0
      );
      errors.push(...(await verifySourceUrls(urls)));
    }

    if (errors.length === 0) {
      return { markdown, validation, related };
    }
    previousErrors = errors;
    console.warn(`[generate] tentativa ${attempt} reprovada:\n- ${errors.join('\n- ')}`);
  }

  throw new ArticleValidationError(previousErrors, lastMarkdown);
}
