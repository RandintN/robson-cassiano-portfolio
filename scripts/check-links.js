import fs from 'node:fs';
import path from 'node:path';

const distDir = path.resolve('dist');
const checkExternal = process.argv.includes('--external');
const errors = [];
const warnings = [];

function walk(directory) {
  if (!fs.existsSync(directory)) return [];
  const files = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...walk(fullPath));
    else files.push(fullPath);
  }
  return files;
}

function readText(file) {
  return fs.readFileSync(file, 'utf8');
}

if (!fs.existsSync(distDir)) {
  console.error('✗ dist não encontrado. Execute o build antes de validar links.');
  process.exit(1);
}

const redirectsFile = path.join(distDir, '_redirects');
const redirectRules = [];
if (fs.existsSync(redirectsFile)) {
  for (const line of readText(redirectsFile).split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const [source, destination, status] = trimmed.split(/\s+/);
    if (source && destination) {
      redirectRules.push({ source, destination, status: status || '301' });
    }
  }
}

function redirectMatches(route) {
  return redirectRules.some((rule) => {
    if (rule.source.endsWith('/*')) {
      return route.startsWith(rule.source.slice(0, -1));
    }
    return rule.source === route;
  });
}

function internalTargetExists(route) {
  const clean = decodeURIComponent(route.split('?')[0].split('#')[0]);
  const relative = clean.replace(/^\/+/, '');
  const candidates = [
    path.join(distDir, relative),
    path.join(distDir, relative, 'index.html'),
    path.join(distDir, `${relative}.html`),
    path.join(distDir, relative.replace(/\/$/, '')),
  ];
  return candidates.some((candidate) => candidate.startsWith(distDir) && fs.existsSync(candidate) && fs.statSync(candidate).isFile());
}

for (const rule of redirectRules) {
  if (/^https?:\/\//i.test(rule.destination)) continue;
  if (redirectMatches(rule.destination) && rule.destination !== rule.source) {
    errors.push(`redirect: cadeia detectada ${rule.source} -> ${rule.destination}`);
    continue;
  }
  if (!internalTargetExists(rule.destination)) {
    errors.push(`redirect: destino não existe ${rule.source} -> ${rule.destination}`);
  }
}

const htmlFiles = walk(distDir).filter((file) => file.endsWith('.html'));
const internalRoutes = new Set();
const externalUrls = new Set();

for (const file of htmlFiles) {
  const html = readText(file);
  const relativeFile = path.relative(distDir, file);
  const patterns = [
    /\b(?:href|src)=["'](\/[^"'#?]+)/gi,
    /\b(?:href|content)=["'](https?:\/\/[^"']+)["']/gi,
  ];

  for (const match of html.matchAll(patterns[0])) {
    const route = match[1];
    if (route.startsWith('//')) continue;
    if (/^\/(?:api|_next|cdn-cgi)\//.test(route)) continue;
    if (/\.(?:js|css|woff2?|webp|avif|png|jpe?g|svg|ico|xml|txt|md)$/i.test(route)) {
      if (!internalTargetExists(route) && !redirectMatches(route)) {
        errors.push(`${relativeFile}: recurso interno não existe: ${route}`);
      }
      continue;
    }
    internalRoutes.add(route);
    if (!internalTargetExists(route) && !redirectMatches(route)) {
      errors.push(`${relativeFile}: link interno não existe: ${route}`);
    }
  }

  for (const match of html.matchAll(patterns[1])) {
    externalUrls.add(match[1]);
  }
}

for (const file of walk(distDir).filter((candidate) => candidate.endsWith('.md'))) {
  const markdown = readText(file);
  const relativeFile = path.relative(distDir, file);
  for (const match of markdown.matchAll(/\[[^\]]*\]\((\/[^)\s#?]+)/g)) {
    const route = match[1];
    if (/^\/(?:api|_next|cdn-cgi)\//.test(route)) continue;
    if (!internalTargetExists(route) && !redirectMatches(route)) {
      errors.push(`${relativeFile}: link interno Markdown não existe: ${route}`);
    }
  }
}

if (checkExternal) {
  const queue = [...externalUrls];
  const seen = new Set();
  const unique = [];
  for (const url of queue) {
    if (seen.has(url)) continue;
    seen.add(url);
    if (/^https?:\/\/(?:eu\.)?robsoncassiano\.software|^https?:\/\/storage\.robsoncassiano\.software/i.test(url)) continue;
    unique.push(url);
  }

  const concurrency = 8;
  let cursor = 0;
  async function worker() {
    while (cursor < unique.length) {
      const url = unique[cursor++];
      try {
        const head = await fetch(url, {
          method: 'HEAD',
          redirect: 'follow',
          signal: AbortSignal.timeout(10000),
          headers: { 'User-Agent': 'robson-cassiano-portfolio-link-check/1.0' },
        });
        let status = head.status;
        if (status >= 400) {
          const get = await fetch(url, {
            method: 'GET',
            redirect: 'follow',
            signal: AbortSignal.timeout(15000),
            headers: { 'User-Agent': 'robson-cassiano-portfolio-link-check/1.0' },
          });
          status = get.status;
        }
        if (status >= 500 || status === 401 || status === 403 || status === 429) {
          warnings.push(`externo: HTTP ${status} ${url}`);
        } else if (status >= 400) {
          errors.push(`externo: HTTP ${status} ${url}`);
        }
      } catch (error) {
        warnings.push(`externo: falha de rede ${url}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, unique.length) }, () => worker()));
  console.log(`✓ Links externos verificados: ${unique.length}`);
}

for (const warning of warnings) console.warn(`  ⚠ ${warning}`);

if (errors.length > 0) {
  console.error(`✗ Validação de links falhou (${errors.length} erro(s)):`);
  for (const error of errors.slice(0, 80)) console.error(`  - ${error}`);
  process.exit(1);
}

console.log(`✓ Links internos OK (${htmlFiles.length} páginas HTML, ${internalRoutes.size} rotas verificadas)`);
