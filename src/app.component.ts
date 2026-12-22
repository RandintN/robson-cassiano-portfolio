import { Component, inject, effect, ChangeDetectionStrategy } from '@angular/core';
import { CaptureEmbedComponent } from './components/capture-embed.component';
import { SiteHeaderComponent } from './components/site-header.component';
import { HeroSectionComponent } from './components/hero-section.component';
import { PhilosophySectionComponent } from './components/philosophy-section.component';
import { RolesSectionComponent } from './components/roles-section.component';
import { ComparisonSectionComponent } from './components/comparison-section.component';
import { ArticlesSectionComponent } from './components/articles-section.component';
import { FaqSectionComponent } from './components/faq-section.component';
import { SiteFooterComponent } from './components/site-footer.component';
import { LanguageService } from './app/services/language.service';
import { TranslatePipe } from './app/pipes/translate.pipe';
import { buildHomeStructuredData } from './app/structured-data';
import { Title, Meta } from '@angular/platform-browser';

@Component({
  selector: 'app-root',
  imports: [
    SiteHeaderComponent,
    HeroSectionComponent,
    PhilosophySectionComponent,
    RolesSectionComponent,
    ComparisonSectionComponent,
    ArticlesSectionComponent,
    FaqSectionComponent,
    SiteFooterComponent,
    CaptureEmbedComponent,
    TranslatePipe,
  ],
  templateUrl: './app.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppComponent {
  private languageService = inject(LanguageService);
  private titleService = inject(Title);
  private metaService = inject(Meta);

  currentLanguage = this.languageService.language;
  fullCanonicalImageUrl = 'https://storage.robsoncassiano.software/Robson-Cassiano.webp';

  constructor() {
    effect(() => {
      const title = this.languageService.translate('SEO_TITLE');
      const description = this.languageService.translate('SEO_DESCRIPTION');
      const isBr = this.currentLanguage() === 'br';
      const locale = isBr ? 'pt_BR' : 'en_US';
      const languageTag = isBr ? 'pt-BR' : 'en-US';

      this.titleService.setTitle(title);
      this.metaService.updateTag({ name: 'description', content: description });
      this.metaService.updateTag({ name: 'robots', content: 'index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1' });

      this.metaService.updateTag({ property: 'og:type', content: 'profile' });
      this.metaService.updateTag({ property: 'og:site_name', content: 'Robson Cassiano' });
      this.metaService.updateTag({ property: 'og:title', content: title });
      this.metaService.updateTag({ property: 'og:description', content: description });
      const isEnUrl = typeof window !== 'undefined' ? window.location.pathname.startsWith('/en') : !isBr;
      this.metaService.updateTag({ property: 'og:url', content: isEnUrl ? 'https://eu.robsoncassiano.software/en/' : 'https://eu.robsoncassiano.software/' });
      this.metaService.updateTag({ property: 'og:image', content: this.fullCanonicalImageUrl });
      this.metaService.updateTag({ property: 'og:locale', content: locale });

      this.metaService.updateTag({ name: 'twitter:card', content: 'summary_large_image' });
      this.metaService.updateTag({ name: 'twitter:title', content: title });
      this.metaService.updateTag({ name: 'twitter:description', content: description });
      this.metaService.updateTag({ name: 'twitter:image', content: this.fullCanonicalImageUrl });

      this.metaService.updateTag({ name: 'language', content: languageTag });

      if (typeof document !== 'undefined') {
        const canonical = document.querySelector('link[rel="canonical"]') as HTMLLinkElement;
        if (canonical) {
          canonical.href = isEnUrl ? 'https://eu.robsoncassiano.software/en/' : 'https://eu.robsoncassiano.software/';
        }
      }

      this.updateStructuredData();
    });
  }

  private updateStructuredData() {
    const lang = this.currentLanguage();

    let scriptTag = document.getElementById('structured-data') as HTMLScriptElement;
    if (!scriptTag) {
      scriptTag = document.createElement('script');
      scriptTag.id = 'structured-data';
      scriptTag.type = 'application/ld+json';
      document.head.appendChild(scriptTag);
    }
    scriptTag.text = JSON.stringify(
      buildHomeStructuredData({
        lang,
        t: (key) => this.languageService.translate(key),
      })
    );
  }
}
