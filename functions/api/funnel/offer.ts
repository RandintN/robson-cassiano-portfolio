interface Env {
  FUNNEL_CHECKOUT_URL?: string;
}

const DEFAULT_CHECKOUT_URL = 'https://treinamento.robsoncassiano.software/';

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  return new Response(
    JSON.stringify({
      aberto: true,
      checkoutUrl: env.FUNNEL_CHECKOUT_URL || DEFAULT_CHECKOUT_URL,
      bonus: '',
      opensAt: null,
    }),
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=60',
      },
    }
  );
};
