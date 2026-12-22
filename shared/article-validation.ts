export interface ParsedFrontmatter {
  meta: Record<string, unknown>;
  body: string;
  errors: string[];
}

export interface ValidateArticleOptions {
  fileName?: string;
  canonicalBase?: string;
  hasExternalSources?: boolean;
  requireSources?: boolean;
  strictGeneration?: boolean;
  fileExists?: (relativePath: string) => boolean;
}

export interface ValidatedArticle {
  valid: boolean;
  errors: string[];
  meta: Record<string, unknown>;
  body: string;
  slug: string;
  lang: 'pt-BR' | 'en';
}

const PLACEHOLDER_PATTERNS = [
  /Título Analítico e Preciso/i,
  /\[Desenvolvimento textual/i,
  /\[Dado real/i,
  /\[Exemplo propriet[aá]rio/i,
  /\[Fonte:/i,
  /Lorem ipsum/i,
  /(^|\s)TODO(\s|:|$)/,
];

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const URL_PATTERN = /^https?:\/\//i;

function unquote(value: string): string {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).replace(/\\"/g, '"').replace(/\\'/g, "'");
  }
  return trimmed;
}

function parseInlineValue(raw: string): unknown {
  const trimmed = raw.trim();
  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    try {
      return JSON.parse(trimmed);
    } catch {
      return trimmed
        .slice(1, -1)
        .split(',')
        .map((item) => unquote(item))
        .filter(Boolean);
    }
  }
  if (trimmed === 'true') return true;
  if (trimmed === 'false') return false;
  return unquote(trimmed);
}

export function parseFrontmatter(raw: string): ParsedFrontmatter {
  const normalized = raw.replace(/\r\n/g, '\n');
  const errors: string[] = [];
  const lines = normalized.split('\n');

  if (lines[0]?.trim() !== '---') {
    return { meta: {}, body: normalized.trim(), errors: ['frontmatter YAML ausente no início do arquivo'] };
  }

  let closeIndex = -1;
  for (let index = 1; index < lines.length; index++) {
    if (lines[index].trim() === '---') {
      closeIndex = index;
      break;
    }
  }

  if (closeIndex === -1) {
    return { meta: {}, body: normalized.trim(), errors: ['frontmatter YAML sem delimitador de fechamento'] };
  }

  const meta: Record<string, unknown> = {};
  const seenKeys = new Set<string>();
  const frontmatterLines = lines.slice(1, closeIndex);
  let currentListKey: string | null = null;

  for (const line of frontmatterLines) {
    if (!line.trim() || line.trim().startsWith('#')) continue;

    const listMatch = line.match(/^\s*-\s+(.*)$/);
    if (listMatch) {
      if (!currentListKey) {
        errors.push(`item de lista fora de um campo: ${line.trim()}`);
        continue;
      }
      const existing = meta[currentListKey];
      const list = Array.isArray(existing) ? existing : [];
      list.push(parseInlineValue(listMatch[1]));
      meta[currentListKey] = list;
      continue;
    }

    const colonIndex = line.indexOf(':');
    if (colonIndex === -1) {
      errors.push(`linha inválida no frontmatter: ${line.trim()}`);
      continue;
    }

    const key = line.slice(0, colonIndex).trim();
    const rawValue = line.slice(colonIndex + 1).trim();
    if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(key)) {
      errors.push(`chave inválida no frontmatter: ${key}`);
      continue;
    }
    if (seenKeys.has(key)) {
      errors.push(`chave duplicada no frontmatter: ${key}`);
      continue;
    }
    seenKeys.add(key);

    if (!rawValue) {
      currentListKey = key;
      meta[key] = [];
      continue;
    }

    currentListKey = null;
    meta[key] = parseInlineValue(rawValue);
  }

  const body = lines.slice(closeIndex + 1).join('\n').trim();

  if (/(^|\n)---\n(?:title|slug|summary|date|author)\s*:/m.test(body)) {
    errors.push('segundo bloco de frontmatter detectado no corpo do artigo');
  }

  return { meta, body, errors };
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function stripFencedCode(body: string): string[] {
  const lines = body.split('\n');
  const outsideFence: string[] = [];
  let inFence = false;
  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (!inFence) outsideFence.push(line);
  }
  return outsideFence;
}

export function validateArticle(raw: string, options: ValidateArticleOptions = {}): ValidatedArticle {
  const fileName = options.fileName || 'artigo';
  const parsed = parseFrontmatter(raw);
  const errors = [...parsed.errors];
  const meta = parsed.meta;
  const body = parsed.body;

  const slug = asString(meta.slug);
  const title = asString(meta.title);
  const summary = asString(meta.summary);
  const author = asString(meta.author);
  const date = asString(meta.date);
  const updated = asString(meta.updated);
  const langValue = asString(meta.lang);
  const lang: 'pt-BR' | 'en' = langValue === 'en' ? 'en' : 'pt-BR';

  if (!slug) errors.push(`${fileName}: campo slug obrigatório`);
  else if (!SLUG_PATTERN.test(slug)) errors.push(`${fileName}: slug deve usar kebab-case: ${slug}`);

  if (!title) errors.push(`${fileName}: campo title obrigatório`);
  else {
    const length = Array.from(title).length;
    if (length < 50 || length > 60) errors.push(`${fileName}: title deve ter 50-60 caracteres (atual ${length})`);
    for (const pattern of PLACEHOLDER_PATTERNS) {
      if (pattern.test(title)) errors.push(`${fileName}: title contém placeholder`);
    }
  }

  if (!summary) errors.push(`${fileName}: campo summary obrigatório`);
  else {
    const length = Array.from(summary).length;
    if (length < 140 || length > 160) errors.push(`${fileName}: summary deve ter 140-160 caracteres (atual ${length})`);
  }

  if (!author) errors.push(`${fileName}: campo author obrigatório`);
  if (!date || !ISO_DATE.test(date) || Number.isNaN(Date.parse(date))) {
    errors.push(`${fileName}: date deve estar em YYYY-MM-DD`);
  }
  if (updated) {
    if (!ISO_DATE.test(updated) || Number.isNaN(Date.parse(updated))) {
      errors.push(`${fileName}: updated deve estar em YYYY-MM-DD`);
    } else if (date && updated < date) {
      errors.push(`${fileName}: updated anterior à data de publicação`);
    }
  }

  const tags = meta.tags;
  if (!Array.isArray(tags) || tags.length === 0 || tags.some((tag) => typeof tag !== 'string' || !tag.trim())) {
    errors.push(`${fileName}: tags deve ser uma lista não vazia`);
  }

  if (langValue && langValue !== 'pt-BR' && langValue !== 'en') {
    errors.push(`${fileName}: lang deve ser pt-BR ou en (atual ${langValue})`);
  }
  if (options.strictGeneration && !langValue) {
    errors.push(`${fileName}: lang obrigatório em artigo gerado`);
  }

  const canonicalBase = (options.canonicalBase || 'https://eu.robsoncassiano.software').replace(/\/+$/, '');
  const canonicalUrl = asString(meta.canonicalUrl);
  if (canonicalUrl && canonicalUrl !== `${canonicalBase}/artigos/${slug}/`) {
    errors.push(`${fileName}: canonicalUrl não corresponde ao slug`);
  }

  const coverImage = asString(meta.coverImage);
  if (options.fileExists && coverImage && !URL_PATTERN.test(coverImage) && !options.fileExists(coverImage)) {
    errors.push(`${fileName}: coverImage não existe: ${coverImage}`);
  }

  const explicitSources = Array.isArray(meta.sources)
    ? meta.sources.filter((source): source is string => typeof source === 'string')
    : [];
  if (meta.sources !== undefined && explicitSources.length === 0) {
    errors.push(`${fileName}: sources deve ser uma lista de URLs`);
  }
  for (const source of explicitSources) {
    if (!URL_PATTERN.test(source)) errors.push(`${fileName}: fonte inválida: ${source}`);
  }
  const hasSources = explicitSources.length > 0 || Boolean(options.hasExternalSources);
  if ((options.requireSources || options.strictGeneration) && !hasSources) {
    errors.push(`${fileName}: pelo menos uma fonte externa ou URL do vídeo é obrigatória`);
  }

  if (body.length < 200) errors.push(`${fileName}: corpo do artigo muito curto`);

  const outsideFence = stripFencedCode(body);
  const headings: Array<{ level: number; text: string }> = [];
  for (const line of outsideFence) {
    const match = line.match(/^(#{1,6})\s+(.+)$/);
    if (match) headings.push({ level: match[1].length, text: match[2].trim() });
  }

  const h1Count = headings.filter((heading) => heading.level === 1).length;
  if (h1Count !== 1) errors.push(`${fileName}: deve conter exatamente um h1 (atual ${h1Count})`);
  if (headings.length > 0 && headings[0].level !== 1) {
    errors.push(`${fileName}: o primeiro heading deve ser h1`);
  }
  let previousLevel = 0;
  for (const heading of headings) {
    if (heading.level > previousLevel + 1 && previousLevel !== 0) {
      errors.push(`${fileName}: salto de heading h${previousLevel} para h${heading.level}: ${heading.text}`);
    }
    previousLevel = heading.level;
  }

  const fenceLines = body.split('\n').filter((line) => /^\s*```/.test(line));
  if (fenceLines.length % 2 !== 0) errors.push(`${fileName}: bloco de código (\`\`\`) sem fechamento`);

  for (const pattern of PLACEHOLDER_PATTERNS) {
    if (pattern.test(body)) errors.push(`${fileName}: corpo contém placeholder`);
  }

  return {
    valid: errors.length === 0,
    errors,
    meta,
    body,
    slug,
    lang,
  };
}

export function validateGeneratedArticle(markdown: string, options: ValidateArticleOptions = {}): ValidatedArticle {
  return validateArticle(markdown, {
    ...options,
    requireSources: true,
    strictGeneration: true,
  });
}
