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
  readonly profileImage = 'https://storage.robsoncassiano.software/Robson-Cassiano.webp';
  readonly proofNumbers = PROOF_NUMBERS;
}
