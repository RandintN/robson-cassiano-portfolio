import { expect, test } from 'bun:test';
import { injectPosthog, measureOptions, posthogSnippet, redactEvent } from '../scripts/lib/posthog-snippet.js';

test('apaga e-mail e token e preserva UTM', () => {
  const event = redactEvent({
    event: '$pageview',
    properties: {
      token: 'phc_abc',
      $referrer: 'https://eu.robsoncassiano.software/api/unsubscribe?email=dev%40exemplo.com&token=segredo',
      $current_url: 'https://eu.robsoncassiano.software/t3/?utm_source=pinterest&utm_content=pin-01',
      nested: { text: 'fale com dev@exemplo.com' },
    },
    $set_once: { $initial_referrer: 'https://x.test/?email=a%40b.co' },
  });
  expect(JSON.stringify(event)).not.toMatch(/segredo|exemplo\.com|b\.co/);
  expect(event.properties.$current_url).toContain('utm_source=pinterest&utm_content=pin-01');
  expect(event.properties.token).toBe('phc_abc');
});

test('injeta uma vez, antes de </head>, com JavaScript válido', () => {
  const once = injectPosthog('<html><head></head><body></body></html>', '/c.js');
  expect(injectPosthog(once, '/c.js')).toBe(once);
  expect(once.indexOf('posthog.init')).toBeLessThan(once.indexOf('</head>'));
  const code = posthogSnippet('/c.js').split('</script>')[0].replace(/^<script[^>]*>/, '');
  expect(() => new Function(code)).not.toThrow();
});

test('sem aceite não há cookie nem gravação', () => {
  for (const choice of [null, 'basic']) {
    expect(measureOptions(choice)).toEqual({ persistence: 'localStorage', disable_session_recording: true });
  }
  expect(measureOptions('all')).toEqual({ persistence: 'localStorage+cookie', disable_session_recording: false });
});

test('o e-mail só passa como propriedade da pessoa', () => {
  const event = redactEvent({
    event: '$set',
    properties: { $set: { email: 'dev@exemplo.com' }, note: 'dev@exemplo.com' },
  });
  expect(event.properties).toEqual({ $set: { email: 'dev@exemplo.com' }, note: '[REDACTED]' });
});
