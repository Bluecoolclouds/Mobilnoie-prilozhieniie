const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { validateReleaseConfig } = require('./validate-release-config');

const projectRoot = path.resolve(__dirname, '..');

function fail(message) {
  console.error(`Release preflight failed: ${message}`);
  process.exit(1);
}

const { api, proxy } = validateReleaseConfig();

async function verifyClerkProxy() {
  if (process.env.MEDUHA_SKIP_PROXY_NETWORK_CHECK === '1') {
    console.warn('Skipping live Clerk proxy check for an offline packaging-only validation.');
    return;
  }

  let response;
  try {
    response = await fetch(`${proxy.origin}/api/__clerk/v1/environment`, {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    fail(`Clerk proxy could not be reached: ${error instanceof Error ? error.message : 'unknown network error'}`);
  }
  if (!response.ok) {
    fail(`Clerk proxy returned HTTP ${response.status}. Verify its production allowlist, Clerk tenant and API deployment before release.`);
  }

  let protectedResponse;
  try {
    protectedResponse = await fetch(`${api.origin}/api/me`, {
      redirect: 'manual',
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    fail(`Published API could not be reached: ${error instanceof Error ? error.message : 'unknown network error'}`);
  }
  if (protectedResponse.status !== 401) {
    fail(`Unauthenticated /api/me returned HTTP ${protectedResponse.status} instead of 401.`);
  }
}

async function main() {
await verifyClerkProxy();

const typecheck = spawnSync('pnpm', ['run', 'typecheck'], {
  cwd: projectRoot,
  stdio: 'inherit',
  env: process.env,
});
if (typecheck.status !== 0) fail('mobile TypeScript validation failed.');

const config = spawnSync(
  'pnpm',
  ['exec', 'expo', 'config', '--type', 'public', '--json'],
  {
    cwd: projectRoot,
    stdio: 'pipe',
    encoding: 'utf8',
    env: process.env,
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
    env: { ...process.env, NODE_ENV: 'production' },
  },
);
if (bundle.status !== 0) fail('Android production JavaScript bundle failed.');

if (!fs.existsSync(exportDir)) fail('Android production bundle directory is missing.');
console.log(
  process.env.MEDUHA_SKIP_PROXY_NETWORK_CHECK === '1'
    ? 'Offline packaging check passed: types, Expo config, and Android bundle. Live proxy/API checks were skipped.'
    : 'Release preflight passed: live Clerk proxy, anonymous API guard, types, Expo config, and Android bundle.',
);
}

void main();