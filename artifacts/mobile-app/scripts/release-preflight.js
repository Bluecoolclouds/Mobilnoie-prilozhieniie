const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const projectRoot = path.resolve(__dirname, '..');
const required = [
  'EXPO_PUBLIC_API_URL',
  'EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY',
  'EXPO_PUBLIC_CLERK_PROXY_URL',
  'EXPO_PUBLIC_PRIVACY_URL',
  'EXPO_PUBLIC_SUPPORT_URL',
  'EXPO_PUBLIC_TERMS_URL',
];
const proxyAllowedHosts = (process.env.MEDUHA_CLERK_PROXY_ALLOWED_HOSTS ?? '')
  .split(',')
  .map((host) => host.trim().toLowerCase())
  .filter(Boolean);

function fail(message) {
  console.error(`Release preflight failed: ${message}`);
  process.exit(1);
}

for (const name of required) {
  if (!process.env[name]?.trim()) fail(`${name} is required.`);
}

for (const name of [
  'EXPO_PUBLIC_API_URL',
  'EXPO_PUBLIC_CLERK_PROXY_URL',
  'EXPO_PUBLIC_PRIVACY_URL',
  'EXPO_PUBLIC_TERMS_URL',
]) {
  const value = process.env[name].trim();
  if (!/^https:\/\//i.test(value)) fail(`${name} must be an https:// URL.`);
  if (/replit\.(dev|app)|repl\.co/i.test(value)) {
    fail(`${name} must not use a Replit preview domain.`);
  }
}

let apiHost;
try {
  apiHost = new URL(process.env.EXPO_PUBLIC_API_URL).host.toLowerCase();
} catch {
  fail('EXPO_PUBLIC_API_URL must contain a valid host.');
}
if (proxyAllowedHosts.length === 0) {
  fail('MEDUHA_CLERK_PROXY_ALLOWED_HOSTS is required and must mirror the API deployment allowlist.');
}
if (!proxyAllowedHosts.includes(apiHost)) {
  fail(`MEDUHA_CLERK_PROXY_ALLOWED_HOSTS must include the API host (${apiHost}).`);
}

async function verifyClerkProxy() {
  if (process.env.MEDUHA_SKIP_PROXY_NETWORK_CHECK === '1') {
    console.warn('Skipping live Clerk proxy check for an offline packaging-only validation.');
    return;
  }

  let response;
  try {
    response = await fetch(process.env.EXPO_PUBLIC_CLERK_PROXY_URL, {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    fail(`Clerk proxy could not be reached: ${error instanceof Error ? error.message : 'unknown network error'}`);
  }
  if (response.status === 503) {
    fail('Clerk proxy returned 503. Deploy CLERK_PROXY_ALLOWED_HOSTS and the matching Clerk server configuration before release.');
  }
}

async function main() {
await verifyClerkProxy();

const typecheck = spawnSync('pnpm', ['run', 'typecheck'], {
  cwd: projectRoot,
  stdio: 'inherit',
  env: { ...process.env, MEDUHA_RELEASE: '1' },
});
if (typecheck.status !== 0) fail('mobile TypeScript validation failed.');

const config = spawnSync(
  'pnpm',
  ['exec', 'expo', 'config', '--type', 'public', '--json'],
  {
    cwd: projectRoot,
    stdio: 'pipe',
    encoding: 'utf8',
    env: { ...process.env, MEDUHA_RELEASE: '1' },
  },
);
if (config.status !== 0) {
  process.stderr.write(config.stderr || '');
  fail('Expo public configuration is invalid.');
}

let parsedConfig;
try {
  parsedConfig = JSON.parse(config.stdout);
} catch {
  fail('Expo did not return valid JSON configuration.');
}

const expo = parsedConfig.expo || parsedConfig;
if (expo.android?.package !== 'ru.meduha.app') {
  fail('Android package name must remain ru.meduha.app.');
}
if (!/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(expo.version ?? '')) {
  fail('Expo version must use a valid semantic version, such as 1.0.0.');
}
if (!Number.isInteger(expo.android?.versionCode) || expo.android.versionCode < 1) {
  fail('Android versionCode must be a positive integer and increase for each RuStore upload.');
}

const exportDir = path.join(projectRoot, '.release-bundle');
fs.rmSync(exportDir, { recursive: true, force: true });
const bundle = spawnSync(
  'pnpm',
  ['exec', 'expo', 'export', '--platform', 'android', '--output-dir', '.release-bundle'],
  {
    cwd: projectRoot,
    stdio: 'inherit',
    env: { ...process.env, MEDUHA_RELEASE: '1', NODE_ENV: 'production' },
  },
);
if (bundle.status !== 0) fail('Android production JavaScript bundle failed.');

if (!fs.existsSync(exportDir)) fail('Android production bundle directory is missing.');
console.log('Release preflight passed: Clerk proxy, types, Expo config, and Android bundle.');
}

void main();