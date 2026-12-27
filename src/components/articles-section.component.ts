import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ContentService } from '../app/services/content.service';
import { LanguageService } from '../app/services/language.service';
import { TranslatePipe } from '../app/pipes/translate.pipe';
import { ArticleCardComponent } from './article-card.component';

@Component({
  selector: 'app-articles-section',
  imports: [ArticleCardComponent, TranslatePipe],
  templateUrl: './articles-section.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ArticlesSectionComponent {
  readonly contentService = inject(ContentService);
  readonly languageService = inject(LanguageService);
}
