import fs from 'node:fs';
import path from 'node:path';

const distDir = path.resolve('dist');
const imagesDir = path.join(distDir, 'assets', 'images');

const MAX_IMAGE_BYTES = 250 * 1024;
const MAX_TOTAL_IMAGE_BYTES = 3 * 1024 * 1024;
const TEXT_EXTENSIONS = /\.(?:html|css|js|mjs|json|xml|txt|md)$/i;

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

if (!fs.existsSync(imagesDir)) {
  console.error('✗ dist/assets/images não encontrado. Execute o build antes de validar assets.');
  process.exit(1);
}

const imageFiles = walk(imagesDir);
const distFiles = walk(distDir);
const textContent = distFiles
  .filter((file) => TEXT_EXTENSIONS.test(file) || path.basename(file) === '_headers' || path.basename(file) === '_redirects')
  .map((file) => fs.readFileSync(file, 'utf8'))
  .join('\n');

const errors = [];
let totalBytes = 0;

for (const image of imageFiles) {
  const size = fs.statSync(image).size;
  totalBytes += size;
  const relativeDist = path.relative(distDir, image).replace(/\\/g, '/');
  if (size > MAX_IMAGE_BYTES) {
    errors.push(`imagem acima do limite de 250 KB: ${relativeDist} (${Math.round(size / 1024)} KB)`);
  }
  if (!textContent.includes(relativeDist) && !textContent.includes(path.basename(image))) {
    errors.push(`imagem sem referência no build: ${relativeDist}`);
  }
}

if (totalBytes > MAX_TOTAL_IMAGE_BYTES) {
  errors.push(`total de imagens acima de 3 MB: ${(totalBytes / 1024 / 1024).toFixed(2)} MB`);
}

console.log(`[assets] ${imageFiles.length} imagens, ${(totalBytes / 1024).toFixed(1)} KB no total.`);

if (errors.length > 0) {
  console.error(`✗ Orçamento de assets falhou (${errors.length} erro(s)):`);
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}

console.log('✓ Orçamento de assets e referências de imagens OK.');
