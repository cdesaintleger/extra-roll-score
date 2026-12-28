import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const sourcePath = path.join(rootDir, 'src', 'privacy-policy.html');
const targetPath = path.join(rootDir, 'public', 'privacy.html');

export function buildPrivacyPage({ source = sourcePath, target = targetPath } = {}) {
  const html = fs.readFileSync(source, 'utf8');
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, html, 'utf8');
  return target;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = buildPrivacyPage();
  console.log(`Generated ${path.relative(rootDir, out)}`);
}
