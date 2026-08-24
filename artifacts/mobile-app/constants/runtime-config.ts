function required(value: string | undefined, name: string) {
  const normalized = value?.trim();
  if (!normalized) {
    throw new Error(
      `Meduha is not configured for this build: ${name} is missing. ` +
        'Set the production release variables and rebuild the app.',
    );
  }
  return normalized;
}

function httpsUrl(value: string | undefined, name: string) {
  const normalized = required(value, name);
  if (!/^https:\/\//i.test(normalized)) {
    throw new Error(`${name} must use https:// in a release build.`);
  }
  return normalized.replace(/\/+$/, '');
}

export const runtimeConfig = {
  apiUrl: httpsUrl(process.env.EXPO_PUBLIC_API_URL, 'EXPO_PUBLIC_API_URL'),
  clerkPublishableKey: required(
    process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY,
    'EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY',
  ),
  clerkProxyUrl: process.env.EXPO_PUBLIC_CLERK_PROXY_URL?.trim()
    ? httpsUrl(process.env.EXPO_PUBLIC_CLERK_PROXY_URL, 'EXPO_PUBLIC_CLERK_PROXY_URL')
    : undefined,
  privacyUrl: httpsUrl(
    process.env.EXPO_PUBLIC_PRIVACY_URL || 'https://meduha.app/privacy',
    'EXPO_PUBLIC_PRIVACY_URL',
  ),
  supportUrl: required(
    process.env.EXPO_PUBLIC_SUPPORT_URL || 'mailto:support@meduha.app',
    'EXPO_PUBLIC_SUPPORT_URL',
  ),
  termsUrl: httpsUrl(
    process.env.EXPO_PUBLIC_TERMS_URL || 'https://meduha.app/terms',
    'EXPO_PUBLIC_TERMS_URL',
  ),
} as const;