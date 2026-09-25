import { Platform } from 'react-native';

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

const isNativeRelease = process.env.EXPO_PUBLIC_MEDUHA_RELEASE === '1';

function httpsUrl(value: string | undefined, name: string) {
  const normalized = required(value, name);
  if (!/^https:\/\//i.test(normalized)) {
    throw new Error(`${name} must use https:// in a release build.`);
  }
  const url = new URL(normalized);
  if (url.username || url.password || (url.port && isNativeRelease)) {
    throw new Error(`${name} must be a public URL without credentials or a custom port.`);
  }
  if (isNativeRelease && (/\.replit\.dev$/i.test(url.hostname) || /\.repl\.co$/i.test(url.hostname) || /^(localhost|127\.0\.0\.1)$/i.test(url.hostname))) {
    throw new Error(`${name} must not use a preview or local host in a release build.`);
  }
  return normalized.replace(/\/+$/, '');
}

const apiUrl = httpsUrl(process.env.EXPO_PUBLIC_API_URL, 'EXPO_PUBLIC_API_URL');
const clerkPublishableKey = required(
  process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY,
  'EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY',
);
const clerkProxyUrl = process.env.EXPO_PUBLIC_CLERK_PROXY_URL?.trim()
  ? httpsUrl(process.env.EXPO_PUBLIC_CLERK_PROXY_URL, 'EXPO_PUBLIC_CLERK_PROXY_URL')
  : undefined;

if (isNativeRelease) {
  if (!clerkPublishableKey.startsWith('pk_live_')) {
    throw new Error('Release builds require a production Clerk publishable key (pk_live_).');
  }
  const api = new URL(apiUrl);
  if (api.pathname !== '/' || api.search || api.hash) {
    throw new Error('Release builds require the published API origin without a path or query.');
  }
  if (!clerkProxyUrl || clerkProxyUrl !== `${api.origin}/api/__clerk`) {
    throw new Error('Release builds require the Clerk proxy at the published API /api/__clerk URL.');
  }
}

export const runtimeConfig = {
  apiUrl,
  clerkPublishableKey,
  clerkProxyUrl,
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

export function apiRequestBaseUrl(): string {
  // Replit routes /api on the Expo preview host to the shared API service.
  // Same-origin requests avoid a browser-only preflight that can block signed-in
  // simulator sessions. Native and release builds keep their explicit API URL.
  if (
    Platform.OS === 'web'
    && !isNativeRelease
    && typeof window !== 'undefined'
    && /\.expo\.[^.]+\.replit\.dev$/i.test(window.location.hostname)
  ) {
    return window.location.origin;
  }
  return runtimeConfig.apiUrl;
}