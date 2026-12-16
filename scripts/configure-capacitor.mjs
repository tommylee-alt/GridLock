import fs from 'node:fs';
import path from 'node:path';

const configPath = path.resolve(process.cwd(), 'capacitor.config.json');

function loadEnvFallback() {
  const envPath = path.resolve(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf8');
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = value;
    }
  }
}

loadEnvFallback();

const rawConfig = JSON.parse(fs.readFileSync(configPath, 'utf8'));
const rawServerUrl = (process.env.CAPACITOR_SERVER_URL || '').trim();
const rawAllowNav = (process.env.CAPACITOR_ALLOW_NAVIGATION || '').trim();

const nextServer = {
  androidScheme: 'https',
  errorPath: 'index.html',
};

if (rawServerUrl && !rawServerUrl.includes('MY_APP_URL')) {
  let parsedUrl;
  try {
    parsedUrl = new URL(rawServerUrl);
  } catch {
    console.error(`Invalid CAPACITOR_SERVER_URL: "${rawServerUrl}". Expected a valid http(s) URL.`);
    process.exit(1);
  }

  if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
    console.error(`Unsupported CAPACITOR_SERVER_URL protocol: "${parsedUrl.protocol}".`);
    process.exit(1);
  }

  nextServer.url = parsedUrl.toString().replace(/\/+$/, '');
  if (parsedUrl.protocol === 'http:') {
    nextServer.cleartext = true;
  }

  const navHosts = new Set([parsedUrl.hostname]);
  if (rawAllowNav) {
    for (const host of rawAllowNav.split(',')) {
      const cleaned = host.trim();
      if (cleaned) navHosts.add(cleaned);
    }
  }
  nextServer.allowNavigation = Array.from(navHosts);

  console.log(`Configured Capacitor live server URL: ${nextServer.url} (offline fallback: index.html)`);
} else {
  console.log('No CAPACITOR_SERVER_URL set; Capacitor configured for local bundled dist assets.');
}

const nextConfig = {
  ...rawConfig,
  server: nextServer,
};

fs.writeFileSync(configPath, `${JSON.stringify(nextConfig, null, 2)}\n`, 'utf8');
