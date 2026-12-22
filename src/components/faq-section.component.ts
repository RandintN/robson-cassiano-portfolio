import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslatePipe } from '../app/pipes/translate.pipe';
import { FAQ_NUMBERS } from '../app/site-data';

@Component({
  selector: 'app-faq-section',
  imports: [TranslatePipe],
  templateUrl: './faq-section.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FaqSectionComponent {
  readonly faqNumbers = FAQ_NUMBERS;
}
