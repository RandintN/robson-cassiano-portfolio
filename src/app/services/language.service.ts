import { Injectable, signal, effect } from '@angular/core';
import brTranslations from '../../assets/i18n/br.json';
import enTranslations from '../../assets/i18n/en.json';

export type Language = 'br' | 'en';

@Injectable({
  providedIn: 'root'
})
export class LanguageService {
  private currentLanguage = signal<Language>(this.getInitialLanguage());

  // Bundled dictionaries remove the fetch dependency from the initial render path.
  private translations = signal<Record<Language, Record<string, string>>>({
    br: brTranslations as Record<string, string>,
    en: enTranslations as Record<string, string>
  });

  language = this.currentLanguage.asReadonly();

  constructor() {
    // Sync HTML lang attribute with the active language
    effect(() => {
      const lang = this.currentLanguage();
      if (typeof window !== 'undefined') {
        document.documentElement.lang = lang === 'br' ? 'pt-BR' : 'en';
      }
    });

    if (typeof window !== 'undefined') {
      window.addEventListener('popstate', () => {
        const isEn = window.location.pathname.startsWith('/en');
        this.currentLanguage.set(isEn ? 'en' : 'br');
      });
    }
  }

  private getInitialLanguage(): Language {
    // A rota é a fonte de verdade do idioma: /en/ é inglês, / é português.
    // Preferência salva em localStorage não pode trocar o idioma da raiz, pois
    // o Angular reescreveria title/description do PT com a copy EN.
    if (typeof window !== 'undefined' && window.location.pathname.startsWith('/en')) {
      return 'en';
    }
    return 'br';
  }

  setLanguage(lang: Language) {
    this.currentLanguage.set(lang);

    if (typeof window !== 'undefined') {
      const currentPath = window.location.pathname;
      const hash = window.location.hash || '';

      if (lang === 'en' && !currentPath.startsWith('/en')) {
        window.history.pushState(null, '', '/en/' + hash);
      } else if (lang === 'br' && currentPath.startsWith('/en')) {
        window.history.pushState(null, '', '/' + hash);
      }
    }
  }

  translate(key: string): string {
    const lang = this.currentLanguage();
    const translations = this.translations();
    const current = translations[lang]?.[key];
    if (current) return current;

    // Fall back to the other language before exposing the raw key (never leak KEY_NAME to users)
    const fallbackLang: Language = lang === 'br' ? 'en' : 'br';
    const fallback = translations[fallbackLang]?.[key];
    if (fallback) return fallback;

    console.warn(`[i18n] Missing translation for "${key}" in both br and en.`);
    return key;
  }
}
