export type SocialPlatform = 'linkedin' | 'github' | 'instagram' | 'youtube' | 'twitter';

export interface SocialLink {
  id: SocialPlatform;
  name: string;
  url: string;
}

export interface NavItem {
  href: string;
  labelKey: string;
  hreflang?: string;
}

export const SOCIAL_LINKS: readonly SocialLink[] = [
  { id: 'linkedin', name: 'LinkedIn', url: 'https://www.linkedin.com/in/robsoncassiano-software/' },
  { id: 'github', name: 'GitHub', url: 'https://github.com/randintn' },
  { id: 'instagram', name: 'Instagram', url: 'https://www.instagram.com/robsoncassiano.software/' },
  { id: 'youtube', name: 'YouTube', url: 'https://www.youtube.com/@RobsonCassianoSoftware' },
  { id: 'twitter', name: 'Twitter / X', url: 'https://x.com/RobsonDev' },
];

export const PROOF_NUMBERS = [1, 2, 3, 4] as const;

export const FAQ_NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

export function buildNavItems(lang: 'br' | 'en'): NavItem[] {
  return [
    { href: '#sobre', labelKey: 'NAV_ABOUT' },
    { href: '#atuacao', labelKey: 'NAV_ROLES' },
    { href: '#artigos', labelKey: 'NAV_ARTICLES' },
    {
      href: lang === 'en' ? '/en/testimonials/' : '/depoimentos/',
      labelKey: 'NAV_TESTIMONIALS',
      hreflang: lang === 'en' ? 'en' : 'pt-BR',
    },
    { href: '#comparativo', labelKey: 'NAV_COMPARISON' },
    { href: '#faq', labelKey: 'NAV_FAQ' },
    { href: '#contato', labelKey: 'NAV_CONTACT' },
  ];
}
