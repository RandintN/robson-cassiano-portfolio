import { ChangeDetectionStrategy, Component } from '@angular/core';
import { NgOptimizedImage } from '@angular/common';
import { TranslatePipe } from '../app/pipes/translate.pipe';
import { PROOF_NUMBERS } from '../app/site-data';

@Component({
  selector: 'app-hero-section',
  imports: [NgOptimizedImage, TranslatePipe],
  templateUrl: './hero-section.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HeroSectionComponent {
  readonly profileImage = '/assets/images/Robson-Cassiano-512.webp';
  readonly proofNumbers = PROOF_NUMBERS;
}
