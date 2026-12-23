import { ChangeDetectionStrategy, Component } from '@angular/core';
import { NgOptimizedImage } from '@angular/common';
import { TranslatePipe } from '../app/pipes/translate.pipe';
import { PROOF_NUMBERS, SOCIAL_LINKS } from '../app/site-data';

@Component({
  selector: 'app-hero-section',
  imports: [NgOptimizedImage, TranslatePipe],
  templateUrl: './hero-section.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HeroSectionComponent {
  readonly profileImage = 'https://storage.robsoncassiano.software/Robson-Cassiano.webp';
  readonly proofNumbers = PROOF_NUMBERS;
  readonly socialProfiles = SOCIAL_LINKS.map(social => ({
    ...social,
    followers: {
      linkedin: '6 mil+',
      twitter: '11',
      instagram: '334',
      youtube: '6.795',
      github: '28',
    }[social.id],
    name: social.id === 'twitter' ? 'X' : social.name,
  }));
}
