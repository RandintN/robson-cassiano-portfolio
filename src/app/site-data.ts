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

export interface BookBannerCopy {
  ariaLabel: string;
  badge: string;
  title: string;
  subtitle: string;
  cta: string;
  newTabHint: string;
}

export const BOOK_BANNER = {
  url: 'https://link.amazon/B0bDaLRlW',
  rel: 'noopener noreferrer sponsored',
  copy: {
    br: {
      ariaLabel: 'Livro na Amazon',
      badge: 'Livro',
      title: 'Receba Sua Oferta em Dólar',
      subtitle: 'Guia de carreira internacional para devs',
      cta: 'Ver na Amazon',
      newTabHint: '(abre em nova aba)',
    },
    en: {
      ariaLabel: 'Book on Amazon',
      badge: 'Book (PT)',
      title: 'Receba Sua Oferta em Dólar',
      subtitle: 'International tech career guide for devs',
      cta: 'View on Amazon',
      newTabHint: '(opens in a new tab)',
    },
  } satisfies Record<'br' | 'en', BookBannerCopy>,
} as const;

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
  const hashBase = lang === 'en' ? '/en/' : '';
  return [
    { href: `${hashBase}#sobre`, labelKey: 'NAV_ABOUT' },
    { href: `${hashBase}#atuacao`, labelKey: 'NAV_ROLES' },
    { href: `${hashBase}#artigos`, labelKey: 'NAV_ARTICLES' },
    {
      href: lang === 'en' ? '/en/testimonials/' : '/depoimentos/',
      labelKey: 'NAV_TESTIMONIALS',
      hreflang: lang === 'en' ? 'en' : 'pt-BR',
    },
    { href: `${hashBase}#comparativo`, labelKey: 'NAV_COMPARISON' },
    { href: `${hashBase}#faq`, labelKey: 'NAV_FAQ' },
    { href: `${hashBase}#contato`, labelKey: 'NAV_CONTACT' },
  ];
}
