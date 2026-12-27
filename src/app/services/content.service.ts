import { Injectable, signal, computed } from '@angular/core';

/**
 * Item do catálogo de listagem (assets/content/articles-index.json).
 *
 * Os corpos em markdown não fazem parte deste payload: são insumo de build das
 * páginas pré-renderizadas em /artigos/{slug}/. Ver scripts/sync-content.js.
 */
export interface Article {
  slug: string;
  title: string;
  date: string;
  author: string;
  category: string;
  readTime: string;
  tags: string[];
  summary: string;
  coverImage: string;
  canonicalUrl: string;
  youtubeVideoId?: string;
}

export interface ArticleTranslation {
  title: string;
  summary: string;
  category: string;
  readTime: string;
}

@Injectable({
  providedIn: 'root'
})
export class ContentService {
  private readonly articlesData = signal<Article[]>([]);
  private readonly articlesEnData = signal<Record<string, ArticleTranslation>>({});
  readonly selectedCategory = signal<string>('all');
  readonly searchQuery = signal('');

  readonly articles = computed(() => {
    const category = this.selectedCategory();
    const query = this.normalize(this.searchQuery());
    const all = this.articlesData();
    const translations = this.articlesEnData();
    return all.filter(article => {
      const matchesCategory = category === 'all' || article.category.toLowerCase() === category.toLowerCase();
      if (!matchesCategory) return false;
      if (!query) return true;

      const searchableText = this.normalize([
        article.title,
        article.summary,
        article.category,
        ...article.tags,
        translations[article.slug]?.title ?? '',
        translations[article.slug]?.summary ?? '',
        translations[article.slug]?.category ?? '',
      ].join(' '));
      return searchableText.includes(query);
    });
  });

  readonly articlesEn = this.articlesEnData.asReadonly();

  readonly categories = computed(() => {
    const set = new Set<string>();
    this.articlesData().forEach(a => set.add(a.category));
    return ['all', ...Array.from(set)];
  });

  readonly categoryLabelsEn = computed(() => {
    const map = new Map<string, string>();
    const translations = this.articlesEnData();
    for (const article of this.articlesData()) {
      const enCategory = translations[article.slug]?.category;
      if (enCategory && !map.has(article.category)) {
        map.set(article.category, enCategory);
      }
    }
    return map;
  });

  categoryLabel(category: string, lang: 'br' | 'en'): string {
    if (lang === 'en') {
      return this.categoryLabelsEn().get(category) || category;
    }
    return category;
  }

  constructor() {
    void this.loadArticles();
  }

  /**
   * Busca o catálogo de listagem, que traz apenas os campos usados nos cards.
   * O articles.json completo (com os corpos markdown) fica restrito ao build.
   */
  async loadArticles(): Promise<void> {
    try {
      const [res, resEn] = await Promise.all([
        fetch('assets/content/articles-index.json'),
        fetch('assets/content/articles.en.json')
      ]);

      if (res.ok) {
        this.articlesData.set(await res.json());
      } else {
        console.error(`Falha ao carregar o catálogo de artigos: HTTP ${res.status}`);
      }

      if (resEn.ok) {
        this.articlesEnData.set(await resEn.json());
      }
    } catch (error) {
      console.error('Falha ao carregar artigos:', error);
    }
  }

  setCategory(cat: string) {
    this.selectedCategory.set(cat);
  }

  setSearchQuery(query: string) {
    this.searchQuery.set(query);
  }

  private normalize(value: string): string {
    return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().trim();
  }
}
