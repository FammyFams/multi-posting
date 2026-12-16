// Deterministic secret scan over files tracked or staged by git. Run before every commit/push.
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const patterns = [
  ['Google API key', /AIza[0-9A-Za-z_-]{35}/],
  ['Google OAuth client secret', /GOCSPX-[0-9A-Za-z_-]{20,}/],
  ['Google OAuth token', /ya29\.[0-9A-Za-z_-]{20,}/],
  ['Google refresh token', /1\/\/0[0-9A-Za-z_-]{30,}/],
  ['Meta/Instagram token', /\b(EAA|IGQV|IGAA)[0-9A-Za-z_-]{30,}/],
  ['Private key', /-----BEGIN (RSA |EC |OPENSSH |)PRIVATE KEY-----/],
  ['Apple .p8 key header', /-----BEGIN PRIVATE KEY-----/],
  [
    'Generic secret assignment',
    /(client_secret|app_secret|api_secret|password)\s*[:=]\s*['"][^'"\s]{12,}['"]/i,
  ],
  ['AWS key', /AKIA[0-9A-Z]{16}/],
  ['GitHub token', /gh[pousr]_[0-9A-Za-z]{36,}/],
];
const blockedExtensions = /\.(mp4|mov|m4v|p8|p12|jks|keystore|mobileprovision|pem|env)$/i;

const files = execSync('git ls-files --cached --others --exclude-standard', { encoding: 'utf8' })
  .split('\n')
  .filter(Boolean);

const findings = [];
for (const file of files) {
  if (blockedExtensions.test(file)) {
    findings.push(`${file}: blocked file type`);
    continue;
  }
  if (file === 'scripts/scan-secrets.mjs') continue;
  if (/\.(png|jpg|jpeg|gif|ico|icon|ttf|otf|lock)$/i.test(file) || file.endsWith('package-lock.json'))
    continue;
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    continue;
  }
  text.split('\n').forEach((line, i) => {
    for (const [name, re] of patterns) {
      if (re.test(line)) findings.push(`${file}:${i + 1}: ${name}`);
    }
  });
}

if (findings.length) {
  console.error('Possible secrets found:\n' + findings.join('\n'));
  process.exit(1);
}
console.log(`Secret scan clean (${files.length} files).`);
