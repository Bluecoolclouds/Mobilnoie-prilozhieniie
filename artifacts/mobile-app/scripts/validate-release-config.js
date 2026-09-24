const required = [
  'EXPO_PUBLIC_API_URL',
  'EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY',
  'EXPO_PUBLIC_CLERK_PROXY_URL',
  'EXPO_PUBLIC_PRIVACY_URL',
  'EXPO_PUBLIC_SUPPORT_URL',
  'EXPO_PUBLIC_TERMS_URL',
];

function fail(message) {
  throw new Error(`Release configuration failed: ${message}`);
}

function productionUrl(name) {
  let url;
  try {
    url = new URL(process.env[name].trim());
  } catch {
    fail(`${name} must be a valid public https:// URL.`);
  }
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.port ||
    /(?:^localhost$|^127\.0\.0\.1$|\.replit\.dev$|\.repl\.co$)/i.test(url.hostname)
  ) {
    fail(`${name} must be a public https:// URL without credentials, a custom port, or a preview host.`);
  }
  return url;
}

function validateReleaseConfig() {
  if (process.env.EXPO_PUBLIC_MEDUHA_RELEASE !== '1') {
    fail('EXPO_PUBLIC_MEDUHA_RELEASE=1 is required for a native release.');
  }
  for (const name of required) {
    if (!process.env[name]?.trim()) fail(`${name} is required.`);
  }
  if (!process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY.trim().startsWith('pk_live_')) {
    fail('EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY must be a production Clerk key (pk_live_), not a development key.');
  }
  for (const name of [
    'EXPO_PUBLIC_API_URL',
    'EXPO_PUBLIC_CLERK_PROXY_URL',
    'EXPO_PUBLIC_PRIVACY_URL',
    'EXPO_PUBLIC_TERMS_URL',
  ]) {
    productionUrl(name);
  }
  const api = productionUrl('EXPO_PUBLIC_API_URL');
  const proxy = productionUrl('EXPO_PUBLIC_CLERK_PROXY_URL');
  if (api.pathname !== '/' || api.search || api.hash) {
    fail('EXPO_PUBLIC_API_URL must be the published API origin, without a path or query.');
  }
  if (proxy.origin !== api.origin || proxy.pathname !== '/api/__clerk' || proxy.search || proxy.hash) {
    fail('EXPO_PUBLIC_CLERK_PROXY_URL must point to /api/__clerk on the published API origin.');
  }
  const allowedHosts = (process.env.MEDUHA_CLERK_PROXY_ALLOWED_HOSTS ?? '')
    .split(',')
    .map((host) => host.trim().toLowerCase())
    .filter(Boolean);
  if (!allowedHosts.includes(api.hostname.toLowerCase())) {
    fail('MEDUHA_CLERK_PROXY_ALLOWED_HOSTS must contain the published API hostname.');
  }
  return { api, proxy };
}

if (require.main === module) {
  validateReleaseConfig();
  console.log('Native release configuration is valid.');
}

module.exports = { validateReleaseConfig };