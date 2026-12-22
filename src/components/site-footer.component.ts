import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { LanguageService } from '../app/services/language.service';
import { TranslatePipe } from '../app/pipes/translate.pipe';
import { SOCIAL_LINKS } from '../app/site-data';

@Component({
  selector: 'app-site-footer',
  imports: [TranslatePipe],
  templateUrl: './site-footer.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SiteFooterComponent {
  private readonly languageService = inject(LanguageService);

  readonly currentLanguage = this.languageService.language;
  readonly currentYear = signal(new Date().getFullYear());
  readonly socials = SOCIAL_LINKS;
}
