import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { NgOptimizedImage } from '@angular/common';
import { TranslatePipe } from '../app/pipes/translate.pipe';
import { LanguageService } from '../app/services/language.service';
import { PROOF_NUMBERS, SOCIAL_LINKS } from '../app/site-data';

@Component({
  selector: 'app-hero-section',
  imports: [NgOptimizedImage, TranslatePipe],
  templateUrl: './hero-section.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HeroSectionComponent {
  private readonly languageService = inject(LanguageService);

  readonly profileImage = 'https://storage.robsoncassiano.software/Robson-Cassiano.webp';
  readonly proofNumbers = PROOF_NUMBERS;
  readonly socialProfiles = computed(() => {
    const isEn = this.languageService.language() === 'en';
    const counts = {
      linkedin: isEn ? '6k+' : '6 mil+',
      twitter: '11',
      instagram: '334',
      youtube: isEn ? '6,795' : '6.795',
      github: '28',
    };
    return SOCIAL_LINKS.map((social) => ({
      ...social,
      followers: counts[social.id],
      name: social.id === 'twitter' ? 'X' : social.name,
    }));
  });
}
