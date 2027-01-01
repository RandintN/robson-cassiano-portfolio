import path from 'node:path';
import { injectPosthog } from './lib/posthog-snippet.js';

const distDir = path.resolve('dist');
let total = 0;

// _headers serve *.js como imutável: o nome precisa mudar junto com o conteúdo.
const consent = await new Bun.Transpiler({ loader: 'js', minifyWhitespace: true }).transform(
  await Bun.file(path.join(import.meta.dir, 'lib/consent-client.js')).text()
);
const consentSrc = `/assets/js/consent-${Bun.hash(consent).toString(36)}.js`;
await Bun.write(path.join(distDir, consentSrc), consent);

for await (const file of new Bun.Glob('**/*.html').scan({ cwd: distDir, absolute: true })) {
  const html = await Bun.file(file).text();
  try {
    await Bun.write(file, injectPosthog(html, consentSrc));
  } catch (error) {
    console.error(`[posthog] ${path.relative(distDir, file)}: ${error.message}`);
    process.exit(1);
  }
  total += 1;
}

if (total === 0) {
  console.error('[posthog] nenhum HTML encontrado em dist');
  process.exit(1);
}
console.log(`[posthog] incluído em ${total} páginas`);
