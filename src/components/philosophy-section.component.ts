import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslatePipe } from '../app/pipes/translate.pipe';

@Component({
  selector: 'app-philosophy-section',
  imports: [TranslatePipe],
  templateUrl: './philosophy-section.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PhilosophySectionComponent {}
