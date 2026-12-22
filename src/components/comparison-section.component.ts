import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslatePipe } from '../app/pipes/translate.pipe';

@Component({
  selector: 'app-comparison-section',
  imports: [TranslatePipe],
  templateUrl: './comparison-section.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ComparisonSectionComponent {}
