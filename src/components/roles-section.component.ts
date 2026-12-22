import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RoleCardComponent } from './role-card.component';
import { TranslatePipe } from '../app/pipes/translate.pipe';

@Component({
  selector: 'app-roles-section',
  imports: [RoleCardComponent, TranslatePipe],
  templateUrl: './roles-section.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RolesSectionComponent {}
