import {APP_VERSION} from './version';

export const APK_DISMISSED_UNTIL_REOPEN_KEY = 'gridlock_xo_apk_prompt_deferred_v1';

export function isRunningNativeAndroidApk(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as unknown as {Capacitor?: {isNativePlatform?: () => boolean}}).Capacitor;
  return Boolean(cap?.isNativePlatform?.());
}

export function sanitizeApkUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Invalid URL
  }
  return '';
}

export async function checkLocalServerApk(): Promise<string | null> {
  try {
    const res = await fetch('/api/apk-status', {cache: 'no-store'});
    if (!res.ok) return null;
    const data = (await res.json()) as {available?: boolean; url?: string | null};
    if (data.available && typeof data.url === 'string' && data.url) {
      return sanitizeApkUrl(data.url) || null;
    }
  } catch {
    // Ignore offline / static host error
  }
  return null;
}

export function resolveConfiguredApkUrl(remoteApkUrl?: string): string {
  const fromRemote = sanitizeApkUrl(remoteApkUrl);
  if (fromRemote) return fromRemote;

  const fromEnv = sanitizeApkUrl(
    (import.meta as unknown as {env?: Record<string, string | undefined>}).env?.VITE_APK_DOWNLOAD_URL
  );
  if (fromEnv) return fromEnv;

  return '';
}

export const APK_FILENAME = `Gridlock-XO-v${APP_VERSION}.apk`;
