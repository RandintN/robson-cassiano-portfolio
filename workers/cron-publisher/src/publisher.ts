import { BroadcastRequest, Env, PublishMode, YouTubeVideoItem } from './types';
import { processBroadcast } from './broadcast';
import { validateGeneratedArticle } from '../../../shared/article-validation.ts';

const DEFAULT_SITE_ORIGIN = 'https://eu.robsoncassiano.software';
const MAX_GITHUB_FRONTMATTER_READS = 40;
const MAX_BROADCAST_BATCHES = 20;

export interface PublishedIndex {
  slugs: Set<string>;
  videoIds: Set<string>;
  normalizedTitles: Set<string>;
}

export interface AutomatedPublishingOptions {
  healthCheckAttempts?: number;
  healthCheckDelayMs?: number;
  dryRun?: boolean;
}

export interface AutomatedPublishingResult {
  success: boolean;
  message: string;
  dryRun?: boolean;
  slug?: string;
  commitSha?: string;
  selectedType?: string;
  videoId?: string;
  videoTitle?: string;
  transcriptLength?: number;
  githubAuthOk?: boolean;
  githubCanPush?: boolean;
  githubAuthDetail?: string;
  previewTitle?: string;
  previewSummary?: string;
  markdownLength?: number;
  broadcastSentCount?: number;
  broadcastSkipped?: boolean;
}

export function isShortVideo(isLive: boolean, durationSeconds: number, title: string): boolean {
  if (isLive) return false;
  return (durationSeconds > 0 && durationSeconds <= 180) || /#shorts?\b/i.test(title);
}

export function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function truncateAtWordBoundary(value: string, maxLen: number): string {
  if (value.length <= maxLen) return value;
  const sliced = value.slice(0, maxLen);
  const lastDash = sliced.lastIndexOf('-');
  if (lastDash >= 15) {
    return sliced.slice(0, lastDash).replace(/-+$/g, '');
  }
  return sliced.replace(/-+$/g, '');
}

export function buildSafeSlug(
  rawSlug: string,
  existingSlugs: Set<string>,
  videoId: string,
  maxLen = 60
): string {
  const normalized = rawSlug
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');

  const fallback = videoId.toLowerCase().replace(/[^a-z0-9-]+/g, '') || 'artigo';
  let candidate = truncateAtWordBoundary(normalized || fallback, maxLen) || fallback.slice(0, maxLen);

  if (existingSlugs.has(candidate)) {
    const cleanId = videoId.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 6) || 'v';
    const suffix = `-${cleanId}`;
    const prefixLimit = Math.max(1, maxLen - suffix.length);
    const prefix =
      truncateAtWordBoundary(candidate, prefixLimit) ||
      candidate.slice(0, prefixLimit).replace(/-+$/g, '') ||
      'artigo'.slice(0, prefixLimit);
    candidate = `${prefix}${suffix}`;
  }

  return candidate;
}

function extractFrontmatterMeta(markdown: string): {
  slug?: string;
  title?: string;
  youtubeVideoId?: string;
} {
  const fmMatch = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!fmMatch) return {};
  const fm = fmMatch[1];

  const readField = (key: string): string | undefined => {
    const match = fm.match(new RegExp(`^${key}:\\s*["']?([^\\r\\n"']+)["']?`, 'im'));
    return match ? match[1].trim() : undefined;
  };

  return {
    slug: readField('slug'),
    title: readField('title'),
    youtubeVideoId: readField('youtubeVideoId'),
  };
}

function upsertFrontmatterField(frontmatter: string, key: string, value: string): string {
  const lineRegex = new RegExp(`^${key}:.*$`, 'im');
  const escapedValue = value.replace(/"/g, '\\"');
  const newLine = `${key}: "${escapedValue}"`;
  if (lineRegex.test(frontmatter)) {
    return frontmatter.replace(lineRegex, () => newLine);
  }
  return `${frontmatter.trimEnd()}\n${newLine}`;
}

function upsertFrontmatterArrayField(frontmatter: string, key: string, values: string[]): string {
  const lineRegex = new RegExp(`^${key}:.*$`, 'im');
  const newLine = `${key}: ${JSON.stringify(values)}`;
  if (lineRegex.test(frontmatter)) {
    return frontmatter.replace(lineRegex, () => newLine);
  }
  return `${frontmatter.trimEnd()}\n${newLine}`;
}

export function normalizeEssayMarkdown(
  rawMarkdown: string,
  video: YouTubeVideoItem,
  existingSlugs: Set<string>,
  siteOrigin = DEFAULT_SITE_ORIGIN
): { title: string; slug: string; summary: string; canonicalUrl: string; markdown: string } {
  let markdown = rawMarkdown
    .replace(/^```(?:markdown)?\r?\n/, '')
    .replace(/\r?\n```$/, '')
    .replace(/—/g, ', ')
    .replace(/–/g, ', ')
    .replace(/\b(reside|residem)\b/gi, 'consiste')
    .replace(/##\s*Conclusão:?\s*/gi, '## ')
    .replace(/\b(Em conclusão|Por fim|Finalmente|E por fim)[,\s]*/gi, '')
    .trim();

  const meta = extractFrontmatterMeta(markdown);
  const summaryMatch = markdown.match(/^summary:\s*["']([^"']+)["']/im);
  const rawSlug = meta.slug || video.title;
  const slug = buildSafeSlug(rawSlug, existingSlugs, video.id);
  const title = meta.title || video.title;
  const summary = summaryMatch ? summaryMatch[1] : '';
  const cleanOrigin = siteOrigin.replace(/\/+$/, '');
  const canonicalUrl = `${cleanOrigin}/artigos/${slug}/`;

  const fmBlockMatch = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---(\r?\n[\s\S]*)?$/);
  if (fmBlockMatch) {
    let fm = fmBlockMatch[1];
    const body = fmBlockMatch[2] || '';
    fm = upsertFrontmatterField(fm, 'slug', slug);
    fm = upsertFrontmatterField(fm, 'canonicalUrl', canonicalUrl);
    fm = upsertFrontmatterField(fm, 'youtubeVideoId', video.id);
    fm = upsertFrontmatterField(fm, 'lang', 'pt-BR');
    if (!/^sources:\s*/im.test(fm)) {
      fm = upsertFrontmatterArrayField(fm, 'sources', [`https://www.youtube.com/watch?v=${video.id}`]);
    }
    if (video.durationIso) {
      fm = upsertFrontmatterField(fm, 'videoDuration', video.durationIso);
    }
    markdown = `---\n${fm}\n---${body}`;
  } else {
    const durationLine = video.durationIso ? `\nvideoDuration: "${video.durationIso}"` : '';
    const escapedTitle = title.replace(/"/g, '\\"');
    markdown = `---\ntitle: "${escapedTitle}"\nslug: "${slug}"\ndate: "${video.publishedAt}"\nauthor: "Robson Cassiano"\ncategory: "Carreira & Engenharia"\nyoutubeVideoId: "${video.id}"${durationLine}\nlang: "pt-BR"\nsources: ${JSON.stringify([`https://www.youtube.com/watch?v=${video.id}`])}\ncoverImage: "assets/images/robson-cassiano-mentor.jpg"\ncanonicalUrl: "${canonicalUrl}"\n---\n\n${markdown}`;
  }

  return { title, slug, summary, canonicalUrl, markdown };
}

export function isVideoAlreadyPublished(video: YouTubeVideoItem, index: PublishedIndex): boolean {
  if (index.videoIds.has(video.id) || index.slugs.has(video.id)) {
    return true;
  }
  const normalized = normalizeTitle(video.title);
  return normalized.length >= 12 && index.normalizedTitles.has(normalized);
}

const DEFAULT_HEALTH_CHECK_ATTEMPTS = 30;
const DEFAULT_HEALTH_CHECK_DELAY_MS = 10000;

async function waitForArticleLive(
  url: string,
  maxAttempts = DEFAULT_HEALTH_CHECK_ATTEMPTS,
  delayMs = DEFAULT_HEALTH_CHECK_DELAY_MS
): Promise<boolean> {
  console.log(`[HealthCheck] Aguardando propagação do artigo em ${url} (${maxAttempts} tentativas)...`);
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetch(url, {
        method: 'HEAD',
        headers: {
          'User-Agent': 'Cloudflare-Worker-Cron-Publisher-HealthCheck',
        },
        cache: 'no-store',
      });
      if (res.status === 200) {
        console.log(`[HealthCheck] Artigo disponível em produção na tentativa ${attempt}! Status 200.`);
        return true;
      }
      console.log(`[HealthCheck] Tentativa ${attempt}/${maxAttempts} retornou status ${res.status}. Aguardando ${delayMs / 1000}s...`);
    } catch (e: any) {
      console.log(`[HealthCheck] Tentativa ${attempt}/${maxAttempts} falhou na requisição: ${e?.message || e}`);
    }
    if (attempt < maxAttempts && delayMs > 0) {
      await new Promise(r => setTimeout(r, delayMs));
    }
  }
  console.warn('[HealthCheck] Limite de espera atingido sem status 200. Broadcast cancelado para evitar envio de link indisponível.');
  return false;
}

function parseDurationInSeconds(isoDuration?: string): number {
  if (!isoDuration) return 0;
  const match = isoDuration.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return 0;
  const hours = parseInt(match[1] || '0', 10);
  const minutes = parseInt(match[2] || '0', 10);
  const seconds = parseInt(match[3] || '0', 10);
  return hours * 3600 + minutes * 60 + seconds;
}

function cleanSrtToText(srtContent: string): string {
  const lines = srtContent.split(/\r?\n/);
  const textLines: string[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (/^\d+$/.test(line)) continue;
    if (/^\d{2}:\d{2}:\d{2}/.test(line) || line.includes('-->')) continue;

    const cleaned = line.replace(/<[^>]+>/g, '').trim();
    if (cleaned && (textLines.length === 0 || textLines[textLines.length - 1] !== cleaned)) {
      textLines.push(cleaned);
    }
  }

  return textLines.join(' ');
}

async function getGoogleAccessToken(env: Env): Promise<string> {
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env.YOUTUBE_CLIENT_ID,
      client_secret: env.YOUTUBE_CLIENT_SECRET,
      refresh_token: env.YOUTUBE_REFRESH_TOKEN,
      grant_type: 'refresh_token',
    }),
  });

  if (!tokenRes.ok) {
    const err = await tokenRes.text();
    throw new Error(`Falha ao renovar token OAuth do Google: ${err}`);
  }

  const tokenData = await tokenRes.json<{ access_token: string }>();
  return tokenData.access_token;
}

async function fetchChannelVideos(accessToken: string, mode: PublishMode): Promise<YouTubeVideoItem[]> {
  const channelRes = await fetch('https://www.googleapis.com/youtube/v3/channels?mine=true&part=contentDetails,snippet', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  const channelData = await channelRes.json<{ items?: Array<{ contentDetails: { relatedPlaylists: { uploads: string } } }> }>();
  const uploadsId = channelData.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;

  if (!uploadsId) {
    throw new Error('Playlist de uploads não encontrada no canal.');
  }

  const maxResults = mode === 'RANDOM_ARCHIVE' ? 50 : 30;
  let pageToken = '';

  if (mode === 'RANDOM_ARCHIVE') {
    const randomPage = Math.floor(Math.random() * 3);
    for (let p = 0; p < randomPage; p++) {
      const pageRes = await fetch(`https://www.googleapis.com/youtube/v3/playlistItems?playlistId=${uploadsId}&part=snippet&maxResults=50${pageToken ? `&pageToken=${pageToken}` : ''}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const pageData = await pageRes.json<{ nextPageToken?: string }>();
      if (pageData.nextPageToken) {
        pageToken = pageData.nextPageToken;
      } else {
        break;
      }
    }
  }

  const playlistRes = await fetch(`https://www.googleapis.com/youtube/v3/playlistItems?playlistId=${uploadsId}&part=snippet&maxResults=${maxResults}${pageToken ? `&pageToken=${pageToken}` : ''}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  const playlistData = await playlistRes.json<{ items?: Array<{ snippet: { resourceId: { videoId: string } } }> }>();
  const videoIds = (playlistData.items || []).map(i => i.snippet.resourceId.videoId).filter(Boolean);

  if (videoIds.length === 0) return [];

  const videoDetailsRes = await fetch(`https://www.googleapis.com/youtube/v3/videos?id=${videoIds.join(',')}&part=snippet,contentDetails,liveStreamingDetails,status`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  const videoDetails = await videoDetailsRes.json<{
    items?: Array<{
      id: string;
      snippet: { title: string; publishedAt: string };
      contentDetails: { duration: string };
      liveStreamingDetails?: unknown;
      status?: { privacyStatus: string };
    }>;
  }>();

  return (videoDetails.items || [])
    .filter(v => v.status?.privacyStatus === 'public')
    .map(v => {
      const durationIso = v.contentDetails?.duration || '';
      const durationSeconds = parseDurationInSeconds(durationIso);
      const isLive = !!v.liveStreamingDetails;
      const isShort = isShortVideo(isLive, durationSeconds, v.snippet.title);
      const typeLabel = isLive ? 'LIVE' : isShort ? 'SHORT' : 'VIDEO LONGO';

      return {
        id: v.id,
        title: v.snippet.title,
        publishedAt: v.snippet.publishedAt.slice(0, 10),
        isLive,
        isShort,
        typeLabel,
        durationSeconds,
        durationIso,
        privacyStatus: v.status?.privacyStatus || 'public',
      };
    });
}

export async function fetchPublishedIndex(env: Env): Promise<PublishedIndex> {
  const slugs = new Set<string>();
  const videoIds = new Set<string>();
  const normalizedTitles = new Set<string>();
  const indexedSlugs = new Set<string>();

  const siteOrigin = (env.SITE_ORIGIN || DEFAULT_SITE_ORIGIN).replace(/\/+$/, '');

  // Camada 1: índice publicado em produção (articles-index.json)
  try {
    const indexRes = await fetch(`${siteOrigin}/assets/content/articles-index.json`, {
      signal: AbortSignal.timeout(10000),
      headers: { 'User-Agent': 'Cloudflare-Worker-Cron-Publisher' },
    });
    if (indexRes.ok) {
      const items = await indexRes.json<Array<{ slug?: string; title?: string; youtubeVideoId?: string }>>();
      for (const item of items || []) {
        if (item.slug) {
          slugs.add(item.slug);
          indexedSlugs.add(item.slug);
        }
        if (item.youtubeVideoId) {
          videoIds.add(item.youtubeVideoId);
        }
        if (item.title) {
          const norm = normalizeTitle(item.title);
          if (norm) normalizedTitles.add(norm);
        }
      }
    }
  } catch (err: any) {
    console.warn('[PublishedIndex] Falha ao consultar articles-index.json:', err?.message || err);
  }

  // Camada 2: repositório GitHub (master) para capturar artigos recém-commitados
  const owner = env.GITHUB_REPO_OWNER || 'RandintN';
  const repo = env.GITHUB_REPO_NAME || 'robson-cassiano-portfolio';
  const githubHeaders: Record<string, string> = {
    'User-Agent': 'Cloudflare-Worker-Cron-Publisher',
    Accept: 'application/vnd.github.v3+json',
  };
  if (env.GITHUB_TOKEN) {
    githubHeaders.Authorization = `token ${env.GITHUB_TOKEN}`;
  }

  try {
    const res = await fetch(`https://api.github.com/repos/${owner}/${repo}/contents/content/articles`, {
      headers: githubHeaders,
    });

    if (res.ok) {
      const files = await res.json<Array<{ name: string; url?: string; download_url?: string }>>();
      const unindexedFiles: Array<{ name: string; url?: string; download_url?: string }> = [];

      for (const file of files || []) {
        if (!file.name.endsWith('.md')) continue;
        const fileSlug = file.name.replace(/\.md$/, '');
        slugs.add(fileSlug);
        if (!indexedSlugs.has(fileSlug)) {
          unindexedFiles.push(file);
        }
      }

      for (const file of unindexedFiles.slice(0, MAX_GITHUB_FRONTMATTER_READS)) {
        const rawUrl = file.download_url || file.url;
        if (!rawUrl) continue;
        try {
          const rawRes = await fetch(rawUrl, {
            headers: file.download_url
              ? { 'User-Agent': 'Cloudflare-Worker-Cron-Publisher' }
              : { ...githubHeaders, Accept: 'application/vnd.github.raw' },
          });
          if (!rawRes.ok) continue;
          const markdown = await rawRes.text();
          const meta = extractFrontmatterMeta(markdown);
          if (meta.slug) slugs.add(meta.slug);
          if (meta.youtubeVideoId) videoIds.add(meta.youtubeVideoId);
          if (meta.title) {
            const norm = normalizeTitle(meta.title);
            if (norm) normalizedTitles.add(norm);
          }
        } catch (readErr: any) {
          console.warn(`[PublishedIndex] Falha ao ler frontmatter de ${file.name}:`, readErr?.message || readErr);
        }
      }
    }
  } catch (err: any) {
    console.warn('[PublishedIndex] Falha ao consultar GitHub:', err?.message || err);
  }

  // Camada 3: tabela permanente published_videos no Cloudflare D1
  if (env.DB) {
    try {
      await env.DB.prepare(
        'CREATE TABLE IF NOT EXISTS published_videos (video_id TEXT PRIMARY KEY, slug TEXT NOT NULL, title TEXT NOT NULL, published_at DATETIME DEFAULT CURRENT_TIMESTAMP)'
      ).run();
      const rows = await env.DB.prepare('SELECT video_id, slug, title FROM published_videos').all<{
        video_id: string;
        slug: string;
        title: string;
      }>();
      for (const row of rows.results ?? []) {
        if (row.video_id) videoIds.add(row.video_id);
        if (row.slug) slugs.add(row.slug);
        if (row.title) {
          const norm = normalizeTitle(row.title);
          if (norm) normalizedTitles.add(norm);
        }
      }
    } catch (dbErr: any) {
      console.warn('[PublishedIndex] Falha ao consultar tabela published_videos no D1:', dbErr?.message || dbErr);
    }
  }

  return { slugs, videoIds, normalizedTitles };
}

async function downloadCaption(accessToken: string, videoId: string): Promise<string | null> {
  const listRes = await fetch(`https://www.googleapis.com/youtube/v3/captions?videoId=${videoId}&part=snippet`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  const captionData = await listRes.json<{ items?: Array<{ id: string; snippet: { language: string } }> }>();
  const items = captionData.items || [];
  if (items.length === 0) return null;

  const selected = items.find(i => i.snippet.language?.startsWith('pt')) || items[0];

  const downloadRes = await fetch(`https://www.googleapis.com/youtube/v3/captions/${selected.id}?tfmt=srt`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!downloadRes.ok) return null;

  const rawSrt = await downloadRes.text();
  return cleanSrtToText(rawSrt);
}

function buildEssayPrompt(
  video: YouTubeVideoItem,
  transcriptChunk: string,
  siteOrigin: string
): string {
  const cleanOrigin = siteOrigin.replace(/\/+$/, '');
  const durationLine = video.durationIso ? `\nvideoDuration: "${video.durationIso}"` : '';

  return `Você é um refinado editor e filósofo de tecnologia trabalhando em conjunto com o engenheiro de software sênior e mentor internacional Robson Cassiano (+10 anos de experiência, passagens por Epic Games e fundador da Simple Software).

Sua missão é transformar a transcrição bruta da transmissão do canal de Robson em um ensaio técnico aprofundado e persuasivo para o blog soberano (eu.robsoncassiano.software/artigos).

INFORMAÇÕES DO VÍDEO:
- Título Original: "${video.title}"
- Data de Publicação: ${video.publishedAt}
- Formato Original: ${video.typeLabel}
- URL do Vídeo: https://www.youtube.com/watch?v=${video.id}

TRANSCRIÇÃO BRUTA:
${transcriptChunk}

REGRAS DE LINGUAGEM E ESTILO OBRIGATÓRIAS (RIGOR MÁXIMO):
1. TOM INFORMAL E CONVERSACIONAL: Redija em tom informal, direto e autêntico, como um desenvolvedor experiente conversando diretamente com outro profissional. Linguagem próxima e franca, sem formalismo acadêmico acartonado ou burocrático.
2. PROIBIDO ESTRUTURAS CONTRASTIVAS RETÓRICAS ("não é X, é Y", "not merely X but Y", "não apenas X—Y", "longe de ser X, trata-se de Y"). Se algo tem duas dimensões, nomeie ambas diretamente sem andaimes de negação.
3. PROIBIDO TRAVESSÕES (— ou –). Substitua qualquer pontuação de travessão por vírgulas, dois-pontos ou parênteses.
4. USO MANDATÓRIO DE ETIMOLOGIA GRECO-LATINA: Conecte os conceitos tratados às raízes linguísticas greco-latinas de forma orgânica e fluida na conversa (ex: carreira do latim carraria; experiência do latim experientia, ex + periri; técnica do grego techne; disciplina do latim disciplina; problema do grego pro + ballein; escola do grego schole; mercado do latim mercatus; trabalho do latim tripalium; contrato do latim contractus; valor do latim valere; comunicação do latim communicare, communis; decisão do latim decidere, de + caedere; salário do latim salarium; autoridade do latim auctoritas).
5. PROIBIDO TOM MOTIVACIONAL, COACH, CORPORATIVO OU SYCOPHANTIC: Sem introduções bajuladoras, sem jargões de autoajuda. Fale a verdade com franqueza técnica e prática real de mercado.
6. LISTA DE PALAVRAS E EXPRESSÕES PROIBIDAS: coach, coaching, executivo, ruído, reside, assertivo, deliberado, "deixar dinheiro na mesa", "virar o jogo", "mudar o jogo", "inverter o jogo".
7. PROIBIDO FÓRMULAS DE FECHO: Proibido encerrar com "em conclusão", "por fim", "finalmente", "e por fim". Finalize diretamente no último ponto prático ou argumento factual.
8. CITAÇÕES E RELATOS REAIS: Inclua falas fiéis de Robson Cassiano e preserve os casos reais relatados durante a transmissão.
9. DIRETRIZ FIX-MY-COPY (ESPELHO DO LEITOR): O texto deve atuar como um espelho da realidade prática do desenvolvedor leitor. Aplique o princípio de foco no cliente/leitor ('mesmo fato, dono diferente'): ao apresentar experiências, ferramentas ou cases de Robson Cassiano, traduza imediatamente para o ganho prático do leitor ('o que isso muda na sua rotina, na sua visibilidade e no seu código'). Mantenha fatos e provas concretas ancorados nos desafios diários enfrentados pelo profissional.
10. METADADOS OBRIGATÓRIOS: title entre 50 e 60 caracteres; summary entre 140 e 160 caracteres; tags com pelo menos 1 item; lang "pt-BR"; sources com a URL do vídeo; corpo com um único h1 seguido de h2/h3 sem pular níveis.
11. PROIBIDO PLACEHOLDER: não devolva textos como "Título Analítico e Preciso", "Resumo objetivo" ou colchetes de instrução como conteúdo final.

ESTRUTURA DE RESPOSTA OBRIGATÓRIA:
Retorne EXCLUSIVAMENTE o conteúdo do arquivo Markdown com frontmatter YAML completo no início:

---
title: "Título analítico com 50 a 60 caracteres sobre o tema da live"
slug: "slug-otimizado-em-kebab-case"
date: "${video.publishedAt}"
author: "Robson Cassiano"
category: "Carreira & Engenharia"
readTime: "8 min de leitura"
tags: ["Tag1", "Tag2", "Tag3"]
youtubeVideoId: "${video.id}"${durationLine}
lang: "pt-BR"
sources: ["https://www.youtube.com/watch?v=${video.id}"]
summary: "Resumo objetivo com 140 a 160 caracteres explicando a tese central, o problema e o ganho prático para o leitor."
coverImage: "assets/images/robson-cassiano-mentor.jpg"
canonicalUrl: "${cleanOrigin}/artigos/slug-otimizado-em-kebab-case/"
preSoldTarget: "mentoria"
---

# Título Principal do Ensaio

[Desenvolvimento textual com subtítulos h2, tópicos analíticos, diagramas textuais em caixas ASCII e conclusão sólida.]`;
}

export function buildValidationRepairPrompt(markdown: string, errors: string[]): string {
  const errorList = errors.map(err => `- ${err}`).join('\n');

  return `O artigo Markdown abaixo foi reprovado na validação automática de publicação.

ERROS DE VALIDAÇÃO ENCONTRADOS:
${errorList}

INSTRUÇÕES OBRIGATÓRIAS:
1. Corrija TODOS os erros listados acima mantendo o restante do conteúdo, da estrutura de headings e do frontmatter YAML intactos.
2. Conte exatamente os caracteres (incluindo espaços, pontuação e acentos) antes de responder:
   - title: obrigatoriamente entre 50 e 60 caracteres.
   - summary: obrigatoriamente entre 140 e 160 caracteres.
3. Preserve as regras de estilo do texto (sem travessões, sem estruturas contrastivas retóricas, sem placeholders e sem fórmulas de fecho).
4. Retorne EXCLUSIVAMENTE o arquivo Markdown completo corrigido, iniciando em "---", sem comentários antes ou depois e sem cercar o arquivo inteiro com blocos de código.

ARTIGO MARKDOWN ATUAL:
${markdown}`;
}

async function callAiForEssay(
  env: Env,
  primaryPrompt: string,
  fallbackPrompt: string
): Promise<{ rawMarkdown: string; lastAiError: string }> {
  let rawMarkdown = '';
  let lastAiError = '';
  const geminiModel = env.GEMINI_MODEL || 'gemini-3.8-flash';

  // 1. Motor Primário: Google Gemini API (AI Studio)
  if (env.GEMINI_API_KEY) {
    try {
      const aiRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:generateContent`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': env.GEMINI_API_KEY,
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: primaryPrompt }] }],
          generationConfig: {
            temperature: 0.3,
            maxOutputTokens: 8192,
            thinkingConfig: {
              thinkingBudget: 0,
            },
          },
        }),
        signal: AbortSignal.timeout(45000),
      });

      if (aiRes.ok) {
        const aiData = await aiRes.json<{ candidates?: Array<{ content: { parts: Array<{ text: string }> } }> }>();
        rawMarkdown = aiData.candidates?.[0]?.content?.parts?.[0]?.text || '';
      } else {
        const errText = await aiRes.text();
        lastAiError = `Gemini (${geminiModel}) Error: ${errText}`;
      }
    } catch (e: any) {
      lastAiError = `Gemini Fetch Error: ${e.message}`;
    }
  }

  // 2. Fallback de contingência: Cloudflare Workers AI no Edge
  if (!rawMarkdown && env.AI) {
    try {
      const aiRes: any = await env.AI.run('@cf/meta/llama-3.2-3b-instruct', {
        messages: [
          { role: 'system', content: 'Você é um escritor técnico e filósofo rigoroso.' },
          { role: 'user', content: fallbackPrompt },
        ],
        max_tokens: 4096,
        temperature: 0.3,
      });
      rawMarkdown = aiRes?.response || '';
    } catch (err: any) {
      const workersErr = `Workers AI Error: ${err?.message || err}`;
      lastAiError = lastAiError ? `${lastAiError} | ${workersErr}` : workersErr;
    }
  }

  return { rawMarkdown, lastAiError };
}

export async function generateEssayWithAI(
  env: Env,
  video: YouTubeVideoItem,
  transcript: string,
  existingSlugs: Set<string>,
  siteOrigin: string
): Promise<{ title: string; slug: string; summary: string; canonicalUrl: string; markdown: string }> {
  const primaryPrompt = buildEssayPrompt(video, transcript.slice(0, 90000), siteOrigin);
  // Transcrição reduzida para caber na janela do modelo 3B de contingência
  const fallbackPrompt = buildEssayPrompt(video, transcript.slice(0, 12000), siteOrigin);

  const initial = await callAiForEssay(env, primaryPrompt, fallbackPrompt);
  if (!initial.rawMarkdown) {
    throw new Error(`Falha ao gerar o ensaio. Detalhes: ${initial.lastAiError}`);
  }

  const essay = normalizeEssayMarkdown(initial.rawMarkdown, video, existingSlugs, siteOrigin);
  const validation = validateGeneratedArticle(essay.markdown, {
    fileName: `${essay.slug}.md`,
    canonicalBase: siteOrigin,
  });
  if (validation.valid) {
    return essay;
  }

  console.warn(
    `[EssayValidation] Ensaio '${essay.slug}' reprovado na validação inicial (${validation.errors.join(' | ')}). Iniciando tentativa automática de correção.`
  );

  const repairPrompt = buildValidationRepairPrompt(essay.markdown, validation.errors);
  const repair = await callAiForEssay(env, repairPrompt, repairPrompt);
  if (!repair.rawMarkdown) {
    const aiDetail = repair.lastAiError ? ` | Detalhes IA: ${repair.lastAiError}` : '';
    throw new Error(
      `Ensaio gerado reprovado na validação após tentativa de correção (sem resposta da IA): ${validation.errors.join(' | ')}${aiDetail}`
    );
  }

  const repairedEssay = normalizeEssayMarkdown(repair.rawMarkdown, video, existingSlugs, siteOrigin);
  const repairedValidation = validateGeneratedArticle(repairedEssay.markdown, {
    fileName: `${repairedEssay.slug}.md`,
    canonicalBase: siteOrigin,
  });
  if (!repairedValidation.valid) {
    throw new Error(
      `Ensaio gerado reprovado na validação após tentativa de correção: ${repairedValidation.errors.join(' | ')}`
    );
  }

  return repairedEssay;
}

async function commitArticleToGitHub(env: Env, slug: string, markdown: string, videoTitle: string): Promise<string> {
  const owner = env.GITHUB_REPO_OWNER || 'RandintN';
  const repo = env.GITHUB_REPO_NAME || 'robson-cassiano-portfolio';
  const filePath = `content/articles/${slug}.md`;

  const contentBase64 = btoa(unescape(encodeURIComponent(markdown)));

  const commitRes = await fetch(`https://api.github.com/repos/${owner}/${repo}/contents/${filePath}`, {
    method: 'PUT',
    headers: {
      'User-Agent': 'Cloudflare-Worker-Cron-Publisher',
      Authorization: `token ${env.GITHUB_TOKEN}`,
      Accept: 'application/vnd.github.v3+json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      message: `feat(blog): publicar automaticamente ensaio '${videoTitle}' via Cloudflare Worker Cron`,
      content: contentBase64,
      branch: 'master',
    }),
  });

  if (!commitRes.ok) {
    const err = await commitRes.text();
    throw new Error(`Falha ao realizar commit no GitHub (Status ${commitRes.status}): ${err}`);
  }

  const commitData = await commitRes.json<{ commit?: { sha?: string } }>();
  return commitData.commit?.sha || 'commit-concluido';
}

async function verifyGitHubTokenPermission(env: Env): Promise<{
  ok: boolean;
  canPush: boolean;
  detail: string;
}> {
  if (!env.GITHUB_TOKEN) {
    return { ok: false, canPush: false, detail: 'GITHUB_TOKEN não configurado.' };
  }
  const owner = env.GITHUB_REPO_OWNER || 'RandintN';
  const repo = env.GITHUB_REPO_NAME || 'robson-cassiano-portfolio';

  try {
    const res = await fetch(`https://api.github.com/repos/${owner}/${repo}`, {
      headers: {
        'User-Agent': 'Cloudflare-Worker-Cron-Publisher',
        Authorization: `token ${env.GITHUB_TOKEN}`,
        Accept: 'application/vnd.github.v3+json',
      },
      signal: AbortSignal.timeout(10000),
    });

    if (!res.ok) {
      const errText = (await res.text()).slice(0, 200);
      return { ok: false, canPush: false, detail: `HTTP ${res.status}: ${errText}` };
    }

    const repoData = await res.json<{ permissions?: { push?: boolean } }>();
    const canPush = Boolean(repoData.permissions?.push);
    return { ok: true, canPush, detail: `HTTP ${res.status} (push=${canPush})` };
  } catch (err: any) {
    return { ok: false, canPush: false, detail: `Fetch error: ${err?.message || err}` };
  }
}

export async function dispatchArticleBroadcast(env: Env, payload: BroadcastRequest): Promise<number> {
  let totalSent = 0;
  let afterId: number | undefined;

  for (let batch = 0; batch < MAX_BROADCAST_BATCHES; batch++) {
    const requestPayload: BroadcastRequest = afterId !== undefined ? { ...payload, afterId } : payload;
    const res = await processBroadcast(env, requestPayload);
    totalSent += res.sentCount;

    if (!res.hasMore || res.nextAfterId === null) {
      break;
    }
    afterId = res.nextAfterId;
  }

  return totalSent;
}

export async function processAutomatedPublishing(
  env: Env,
  mode: PublishMode = 'AUTO',
  options?: AutomatedPublishingOptions
): Promise<AutomatedPublishingResult> {
  const dryRun = Boolean(options?.dryRun);
  const githubCheck = dryRun ? await verifyGitHubTokenPermission(env) : null;

  const accessToken = await getGoogleAccessToken(env);
  const videos = await fetchChannelVideos(accessToken, mode);

  if (videos.length === 0) {
    return {
      success: false,
      message: 'Nenhum vídeo encontrado no canal.',
      ...(dryRun
        ? {
            dryRun: true,
            githubAuthOk: githubCheck?.ok,
            githubCanPush: githubCheck?.canPush,
            githubAuthDetail: githubCheck?.detail,
          }
        : {}),
    };
  }

  const publishedIndex = await fetchPublishedIndex(env);
  const pendingVideos = videos.filter(v => !isVideoAlreadyPublished(v, publishedIndex));

  let selectedVideo: YouTubeVideoItem | undefined;

  if (mode === 'LATEST_LIVE') {
    selectedVideo = pendingVideos.find(v => v.isLive);
  } else if (mode === 'RANDOM_ARCHIVE') {
    const unindexed = pendingVideos.filter(v => !v.isShort);
    if (unindexed.length > 0) {
      selectedVideo = unindexed[Math.floor(Math.random() * unindexed.length)];
    }
  } else {
    selectedVideo = pendingVideos.find(v => v.isLive);
    if (!selectedVideo) {
      const unindexed = pendingVideos.filter(v => !v.isShort);
      if (unindexed.length > 0) {
        selectedVideo = unindexed[Math.floor(Math.random() * unindexed.length)];
      }
    }
  }

  if (!selectedVideo) {
    return {
      success: true,
      message: `Nenhum conteúdo pendente encontrado para o modo [${mode}]. Todos os itens recentes já possuem artigos.`,
      ...(dryRun
        ? {
            dryRun: true,
            githubAuthOk: githubCheck?.ok,
            githubCanPush: githubCheck?.canPush,
            githubAuthDetail: githubCheck?.detail,
            broadcastSentCount: 0,
            broadcastSkipped: true,
          }
        : {}),
    };
  }

  const transcript = await downloadCaption(accessToken, selectedVideo.id);
  if (!transcript || transcript.length < 500) {
    return {
      success: false,
      message: `Legenda não encontrada ou insuficiente para o vídeo [${selectedVideo.id}] ${selectedVideo.title}`,
      ...(dryRun
        ? {
            dryRun: true,
            videoId: selectedVideo.id,
            videoTitle: selectedVideo.title,
            selectedType: selectedVideo.typeLabel,
            transcriptLength: transcript?.length || 0,
            githubAuthOk: githubCheck?.ok,
            githubCanPush: githubCheck?.canPush,
            githubAuthDetail: githubCheck?.detail,
          }
        : {}),
    };
  }

  const siteOrigin = (env.SITE_ORIGIN || DEFAULT_SITE_ORIGIN).replace(/\/+$/, '');
  const essay = await generateEssayWithAI(env, selectedVideo, transcript, publishedIndex.slugs, siteOrigin);

  if (dryRun) {
    return {
      success: true,
      dryRun: true,
      message: `Dry run concluído para '${essay.title}' (${selectedVideo.id}) sem commit no GitHub, sem gravação no D1 e sem envio de e-mail.`,
      slug: essay.slug,
      selectedType: selectedVideo.typeLabel,
      videoId: selectedVideo.id,
      videoTitle: selectedVideo.title,
      transcriptLength: transcript.length,
      githubAuthOk: githubCheck?.ok,
      githubCanPush: githubCheck?.canPush,
      githubAuthDetail: githubCheck?.detail,
      previewTitle: essay.title,
      previewSummary: essay.summary,
      markdownLength: essay.markdown.length,
      broadcastSentCount: 0,
      broadcastSkipped: true,
    };
  }

  const commitSha = await commitArticleToGitHub(env, essay.slug, essay.markdown, selectedVideo.title);

  if (env.DB) {
    try {
      await env.DB.prepare(
        'INSERT OR IGNORE INTO published_videos (video_id, slug, title) VALUES (?, ?, ?)'
      ).bind(selectedVideo.id, essay.slug, selectedVideo.title).run();
    } catch (dbErr: any) {
      console.warn('[D1 Published Video Record Warning]:', dbErr?.message || dbErr);
    }
  }

  // Aguarda propagação no Cloudflare Pages antes de notificar assinantes
  const articleUrl = essay.canonicalUrl || `${siteOrigin}/artigos/${essay.slug}/`;
  const isArticleLive = await waitForArticleLive(
    articleUrl,
    options?.healthCheckAttempts ?? DEFAULT_HEALTH_CHECK_ATTEMPTS,
    options?.healthCheckDelayMs ?? DEFAULT_HEALTH_CHECK_DELAY_MS
  );

  if (!isArticleLive) {
    return {
      success: true,
      message: `Ensaio '${essay.title}' commitado (${commitSha}), mas broadcast cancelado porque ${articleUrl} não retornou 200 dentro do limite de espera.`,
      slug: essay.slug,
      commitSha,
      selectedType: selectedVideo.typeLabel,
      broadcastSentCount: 0,
      broadcastSkipped: true,
    };
  }

  let broadcastSentCount = 0;
  if (env.DB) {
    try {
      broadcastSentCount = await dispatchArticleBroadcast(env, {
        subject: essay.title,
        title: essay.title,
        previewText: essay.summary || 'Acesse a nova análise técnica no blog.',
        articleUrl,
        articleSlug: essay.slug,
      });
      console.log(`[Automated Broadcast Success]: Notificados ${broadcastSentCount} inscritos para o ensaio '${essay.slug}'.`);
    } catch (broadcastErr: any) {
      console.error('[Automated Broadcast Error]:', broadcastErr?.message || broadcastErr);
    }
  }

  return {
    success: true,
    message: `Ensaio '${essay.title}' publicado e notificado para ${broadcastSentCount} inscritos! [Modo: ${mode}] Commit: ${commitSha}`,
    slug: essay.slug,
    commitSha,
    selectedType: selectedVideo.typeLabel,
    broadcastSentCount,
    broadcastSkipped: false,
  };
}
