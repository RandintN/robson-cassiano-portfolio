import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { LanguageService, Language } from '../app/services/language.service';
import { TranslatePipe } from '../app/pipes/translate.pipe';
import { BOOK_BANNER, buildNavItems } from '../app/site-data';

@Component({
  selector: 'app-site-header',
  imports: [TranslatePipe],
  templateUrl: './site-header.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SiteHeaderComponent {
  private readonly languageService = inject(LanguageService);

  readonly currentLanguage = this.languageService.language;
  readonly navPrefix = computed(() => (this.currentLanguage() === 'en' ? '/en/' : ''));
  readonly navItems = computed(() => buildNavItems(this.currentLanguage()));
  readonly bookBanner = computed(() => ({
    url: BOOK_BANNER.url,
    rel: BOOK_BANNER.rel,
    ...BOOK_BANNER.copy[this.currentLanguage()],
  }));

  switchLanguage(event: MouseEvent, lang: Language) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
      return;
    }
    event.preventDefault();
    this.languageService.setLanguage(lang);
  }
}
