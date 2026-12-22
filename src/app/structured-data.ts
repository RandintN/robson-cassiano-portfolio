import { FAQ_NUMBERS } from './site-data';

export type SchemaLang = 'br' | 'en';

export const SITE_URL = 'https://eu.robsoncassiano.software/';
export const EN_SITE_URL = `${SITE_URL}en/`;
export const ORGANIZATION_URL = 'https://www.robsoncassiano.software/';
export const PROGRAM_URL = 'https://global.robsoncassiano.software/';
export const ARCHIVE_URL = 'https://www.youtube.com/playlist?list=PLuL_sXVvkAaLvbKq4oSmzbgrn1iB3zwS-';

export const PERSON_ID = `${SITE_URL}#person`;
export const ORGANIZATION_ID = `${SITE_URL}#organization`;
export const LOGO_ID = `${SITE_URL}#logo`;
export const PROFILE_PAGE_ID = `${SITE_URL}#profilepage`;
export const EN_PROFILE_PAGE_ID = `${EN_SITE_URL}#profilepage`;

export const PERSON_IMAGE_URL = `${SITE_URL}assets/images/Robson-Cassiano-512.webp`;
export const PERSON_IMAGE_WIDTH = 512;
export const PERSON_IMAGE_HEIGHT = 512;
export const ORGANIZATION_LOGO_URL = `${SITE_URL}assets/icons/logo-header.webp`;
export const ORGANIZATION_LOGO_WIDTH = 72;
export const ORGANIZATION_LOGO_HEIGHT = 72;

export const PERSON_SAME_AS = [
  'https://www.robsoncassiano.software/',
  'https://global.robsoncassiano.software/',
  'https://eu.robsoncassiano.software/',
  'https://github.com/RandintN',
  'https://www.linkedin.com/in/robsoncassiano-software/',
  'https://www.amazon.com.br/stores/Robson-Cassiano/author/B0FLN1QMCJ',
  'https://www.goodreads.com/user/show/68023009-robson-cassiano',
  'https://twitter.com/RobsonDev',
  'https://www.youtube.com/@RobsonCassianoSoftware',
  'https://instagram.com/robsoncassiano.software',
  'https://www.facebook.com/RobsonCassianoSoftware/',
  'https://randintn.substack.com',
  'https://beacons.ai/robson.cassiano/portflio',
];

export const ORGANIZATION_SAME_AS = [
  'https://www.robsoncassiano.software/',
  'https://global.robsoncassiano.software/',
  'https://github.com/SimpleSoftwareLTDA',
  'https://www.linkedin.com/company/simple-software-ltda',
  'https://www.linkedin.com/in/robsoncassiano-software/',
  'https://www.youtube.com/@RobsonCassianoSoftware',
  'https://www.facebook.com/RobsonCassianoSoftware/',
];

const KNOWS_ABOUT = [
  'Software Engineering',
  'International Tech Careers',
  'Technical English for Developers',
  'System Design',
  'B2B Remote Contracts',
  'Simples Nacional Fator R',
  'Java Backend Development',
  'Spring Framework & Spring Boot',
  'PostgreSQL Database Optimization',
  'Software Architecture & Clean Architecture',
  'Classical Philosophy',
];

const KNOWS_LANGUAGE = [
  { '@type': 'Language', name: 'Portuguese', alternateName: 'pt-BR' },
  { '@type': 'Language', name: 'English', alternateName: 'en' },
  { '@type': 'Language', name: 'Japanese', alternateName: 'ja' },
  { '@type': 'Language', name: 'Latin', alternateName: 'la' },
  { '@type': 'Language', name: 'Ancient Greek', alternateName: 'grc' },
];

export const localeFor = (lang: SchemaLang): string => (lang === 'en' ? 'en-US' : 'pt-BR');

export const profilePageIdFor = (lang: SchemaLang): string =>
  lang === 'en' ? EN_PROFILE_PAGE_ID : PROFILE_PAGE_ID;

export const profilePageUrlFor = (lang: SchemaLang): string => (lang === 'en' ? EN_SITE_URL : SITE_URL);

export const stripHtml = (value: unknown): string =>
  String(value ?? '')
    .replace(/<[^>]*>/g, '')
    .trim();

export function buildPerson(lang: SchemaLang) {
  const isBr = lang === 'br';
  return {
    '@type': 'Person',
    '@id': PERSON_ID,
    name: 'Robson Cassiano',
    alternateName: ['RobsonDev', 'Robson Cassiano Software', 'randintn'],
    url: SITE_URL,
    image: {
      '@type': 'ImageObject',
      url: PERSON_IMAGE_URL,
      width: PERSON_IMAGE_WIDTH,
      height: PERSON_IMAGE_HEIGHT,
      caption: isBr
        ? 'Robson Cassiano - Software Engineer na Epic Games & Cambridge CELTA Certified Teacher'
        : 'Robson Cassiano - Software Engineer at Epic Games & Cambridge CELTA Certified Teacher',
    },
    jobTitle: isBr
      ? 'Software Engineer na Epic Games & Cambridge CELTA Certified Teacher'
      : 'Software Engineer at Epic Games & Cambridge CELTA Certified Teacher',
    description: isBr
      ? 'Software Engineer na Epic Games. Ex-BTG Pactual, Fundador da Simple Software, Autor de Livros de Tecnologia na Amazon e Professor de Inglês certificado por Cambridge (CELTA). Mentor de carreira internacional para desenvolvedores.'
      : 'Software Engineer at Epic Games. Ex-BTG Pactual, Founder of Simple Software, Amazon Author, and Cambridge CELTA Certified English Teacher. International career mentor for developers.',
    email: 'contato@robsoncassiano.software',
    worksFor: {
      '@type': 'Organization',
      name: 'Epic Games',
    },
    hasCredential: {
      '@type': 'EducationalOccupationalCredential',
      name: 'CELTA (Certificate in Teaching English to Speakers of Other Languages)',
      credentialCategory: 'certificate',
      recognizedBy: {
        '@type': 'Organization',
        name: 'University of Cambridge',
      },
    },
    sameAs: PERSON_SAME_AS,
    subjectOf: {
      '@type': 'ItemList',
      name: isBr
        ? 'Acervo de Entrevistas Técnicas e Mentoria Internacional (+500 Horas Gravadas)'
        : 'Technical Interview & International Mentorship Archive (500+ Recorded Hours)',
      description: isBr
        ? 'Acervo público e auditável de mais de 500 horas de gravações de entrevistas técnicas reais, mock interviews e análises com desenvolvedores de software.'
        : 'Public, auditable archive of 500+ hours of real technical interviews, mock sessions and engineering analyses with software developers.',
      url: ARCHIVE_URL,
    },
    knowsAbout: KNOWS_ABOUT,
    knowsLanguage: KNOWS_LANGUAGE,
    founder: {
      '@type': 'Organization',
      '@id': ORGANIZATION_ID,
    },
  };
}

export function buildOrganization(lang: SchemaLang) {
  const isBr = lang === 'br';
  return {
    '@type': 'Organization',
    '@id': ORGANIZATION_ID,
    name: 'Simple Software LTDA',
    url: ORGANIZATION_URL,
    logo: {
      '@type': 'ImageObject',
      '@id': LOGO_ID,
      url: ORGANIZATION_LOGO_URL,
      width: ORGANIZATION_LOGO_WIDTH,
      height: ORGANIZATION_LOGO_HEIGHT,
      caption: 'Simple Software',
    },
    founder: {
      '@type': 'Person',
      '@id': PERSON_ID,
    },
    description: isBr
      ? 'Software house e consultoria de alta engenharia fundada por Robson Cassiano.'
      : 'High-engineering software house and consultancy founded by Robson Cassiano.',
    sameAs: ORGANIZATION_SAME_AS,
  };
}

interface ProfilePageOptions {
  id: string;
  url: string;
  name: string;
  description?: string;
  lang?: SchemaLang;
}

export function buildProfilePage({ id, url, name, description, lang = 'br' }: ProfilePageOptions) {
  return {
    '@type': 'ProfilePage',
    '@id': id,
    url,
    name,
    ...(description ? { description } : {}),
    inLanguage: localeFor(lang),
    mainEntity: {
      '@type': 'Person',
      '@id': PERSON_ID,
    },
  };
}

export function buildHomeProfilePage(lang: SchemaLang) {
  return buildProfilePage({
    id: profilePageIdFor(lang),
    url: profilePageUrlFor(lang),
    name:
      lang === 'en'
        ? 'Robson Cassiano | Senior Software Engineer, International Career Mentor and Philosopher'
        : 'Robson Cassiano | Senior Software Engineer, Mentor de Carreira Internacional e Filósofo',
    lang,
  });
}

export function buildCourse(lang: SchemaLang) {
  const isBr = lang === 'br';
  return {
    '@type': 'Course',
    '@id': `${PROGRAM_URL}#program`,
    name: isBr
      ? 'Descomplica DEV Na Gringa - Mentoria de Carreira Internacional'
      : 'Descomplica DEV Na Gringa - International Career Mentorship',
    description: isBr
      ? 'Programa de mentoria e aceleração para desenvolvedores conquistarem contratos internacionais acima de R$ 30.000 mensais, fundamentado em um acervo auditável de mais de 500 horas de entrevistas técnicas reais.'
      : 'Mentorship and career acceleration program for engineers targeting international contracts above US$ 6,000/month, grounded in an auditable archive of 500+ hours of real technical interviews.',
    provider: {
      '@type': 'Person',
      '@id': PERSON_ID,
    },
    url: PROGRAM_URL,
    inLanguage: localeFor(lang),
    hasCourseInstance: {
      '@type': 'CourseInstance',
      courseMode: 'online',
      courseWorkload: 'P3M',
    },
    hasPart: {
      '@type': 'ItemList',
      name: isBr
        ? 'Acervo de +500 Horas de Entrevistas Gravadas'
        : 'Archive of 500+ Hours of Recorded Interviews',
      url: ARCHIVE_URL,
    },
  };
}

export function buildFaqPage(lang: SchemaLang, t: (key: string) => string) {
  return {
    '@type': 'FAQPage',
    '@id': `${SITE_URL}#faq`,
    inLanguage: localeFor(lang),
    mainEntity: FAQ_NUMBERS.map((number) => ({
      '@type': 'Question',
      name: stripHtml(t(`FAQ_Q${number}`)),
      acceptedAnswer: {
        '@type': 'Answer',
        text: stripHtml(t(`FAQ_A${number}`)),
      },
    })),
  };
}

export function buildHomeStructuredData({ lang, t }: { lang: SchemaLang; t: (key: string) => string }) {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      buildHomeProfilePage(lang),
      buildPerson(lang),
      buildOrganization(lang),
      buildCourse(lang),
      buildFaqPage(lang, t),
    ],
  };
}
