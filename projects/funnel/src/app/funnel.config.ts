export const FUNNEL = {
  path: '/t3/',
  title: 'Mestre Arsenal: organize seu T3 Code como um time',
  description:
    'Baixe o Mestre Arsenal, o pacote que organiza seu T3 Code com um líder geral, um líder por projeto e agentes especializados. Libere após repostar no X.',
  canonical: 'https://eu.robsoncassiano.software/t3/',
  photo: 'https://storage.robsoncassiano.software/Robson-Cassiano.webp',
  logo: '/assets/icons/logo-header.webp',
  xHandle: 'RobsonDev',
  xProfileUrl: 'https://x.com/RobsonDev',
  materialName: 'Mestre Arsenal',
  materialUrl: 'https://storage.robsoncassiano.software/Mestre-Arsenal-T3.zip',
  trainingName: 'Descomplica DEV Na Gringa',
  trainingUrl: 'https://treinamento.robsoncassiano.software/',
  captureScript: 'https://capture.robsoncassiano.software/embed.js?v=3',
  captureSource: 'funil_t3',
  captureSite: 'portfolio',
  offerEndpoint: '/api/funnel/offer',
  eventEndpoint: '/api/funnel/event',
  skillCommand: '$mestre-arsenal organiza o meu T3 Code',
} as const;

export type FunnelConfig = typeof FUNNEL;
