import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { LanguageService, Language } from '../app/services/language.service';
import { TranslatePipe } from '../app/pipes/translate.pipe';
import { buildNavItems } from '../app/site-data';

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

  changeLanguage(lang: Language) {
    this.languageService.setLanguage(lang);
  }
}
