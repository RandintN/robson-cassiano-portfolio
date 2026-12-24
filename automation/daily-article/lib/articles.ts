import fs from 'node:fs';
import path from 'node:path';
import { parseFrontmatter } from '../../../shared/article-validation.ts';
import { tokenize, type ArticleDoc } from './keywords.ts';

export function loadExistingArticles(repoDir: string): ArticleDoc[] {
  const dir = path.join(repoDir, 'content', 'articles');
  if (!fs.existsSync(dir)) return [];

  const articles: ArticleDoc[] = [];
  for (const file of fs.readdirSync(dir).filter((name) => name.endsWith('.md')).sort()) {
    const raw = fs.readFileSync(path.join(dir, file), 'utf8');
    const parsed = parseFrontmatter(raw);
    const meta = parsed.meta;
    const slug = typeof meta.slug === 'string' ? meta.slug.trim() : file.replace(/\.md$/, '');
    const title = typeof meta.title === 'string' ? meta.title.trim() : '';
    const summary = typeof meta.summary === 'string' ? meta.summary.trim() : '';
    const tags = Array.isArray(meta.tags)
      ? meta.tags.filter((tag): tag is string => typeof tag === 'string')
      : [];
    const category = typeof meta.category === 'string' ? meta.category.trim() : '';
    const date = typeof meta.date === 'string' ? meta.date.trim() : '';
    const body = parsed.body;
    const metadataTokens = new Set(tokenize([slug, title, summary, tags.join(' ')].join(' ')));
    const allTokens = new Set(metadataTokens);
    for (const token of tokenize(body)) allTokens.add(token);

    articles.push({
      slug,
      title,
      summary,
      tags,
      category,
      date,
      body,
      metadataTokens,
      allTokens,
    });
  }
  return articles;
}

export function findTodayArticles(articles: ArticleDoc[], today: string): ArticleDoc[] {
  return articles.filter((article) => article.date === today);
}

export function findRelatedArticles(
  query: string,
  articles: ArticleDoc[],
  limit = 5
): ArticleDoc[] {
  const queryTokens = tokenize(query);
  return articles
    .map((article) => {
      let hits = 0;
      for (const token of queryTokens) if (article.allTokens.has(token)) hits += 1;
      const dateBoost = article.date ? Date.parse(article.date) / 1e14 : 0;
      return { article, score: hits + dateBoost };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || b.article.date.localeCompare(a.article.date))
    .slice(0, limit)
    .map((item) => item.article);
}

export function existingCategories(articles: ArticleDoc[]): string[] {
  return [...new Set(articles.map((article) => article.category).filter(Boolean))];
}
