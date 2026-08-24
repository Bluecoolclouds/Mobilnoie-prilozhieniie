const baseConfig = require('./app.json');

const isRelease = process.env.MEDUHA_RELEASE === '1';
const apiUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
const clerkKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY?.trim();
const clerkProxyUrl = process.env.EXPO_PUBLIC_CLERK_PROXY_URL?.trim();
const privacyUrl = process.env.EXPO_PUBLIC_PRIVACY_URL?.trim();
const supportUrl = process.env.EXPO_PUBLIC_SUPPORT_URL?.trim();
const termsUrl = process.env.EXPO_PUBLIC_TERMS_URL?.trim();

function requireReleaseValue(name, value) {
  if (isRelease && !value) {
    throw new Error(
      `Meduha release configuration is incomplete: set ${name} before building. ` +
        'Preview/Replit domains are not valid production configuration.',
    );
  }
  return value || null;
}

function requireHttpsProductionUrl(name, value) {
  const configured = requireReleaseValue(name, value);
  if (!configured) return configured;
  if (!/^https:\/\//i.test(configured)) {
    throw new Error(`${name} must be an https:// production URL.`);
  }
  if (isRelease && /replit\.(dev|app)|repl\.co/i.test(configured)) {
    throw new Error(`${name} must not point to a Replit preview domain.`);
  }
  return configured.replace(/\/+$/, '');
}

module.exports = {
  ...baseConfig,
  expo: {
    ...baseConfig.expo,
    extra: {
      ...(baseConfig.expo.extra || {}),
      apiUrl: requireHttpsProductionUrl('EXPO_PUBLIC_API_URL', apiUrl),
      clerkPublishableKey: requireReleaseValue(
        'EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY',
        clerkKey,
      ),
      clerkProxyUrl: requireHttpsProductionUrl(
        'EXPO_PUBLIC_CLERK_PROXY_URL',
        clerkProxyUrl,
      ),
      privacyUrl: requireHttpsProductionUrl('EXPO_PUBLIC_PRIVACY_URL', privacyUrl),
      supportUrl: requireReleaseValue('EXPO_PUBLIC_SUPPORT_URL', supportUrl),
      termsUrl: requireHttpsProductionUrl('EXPO_PUBLIC_TERMS_URL', termsUrl),
    },
  },
};