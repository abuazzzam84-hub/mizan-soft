import { PlatformKind } from '../types/accounting';
import { DIRECT_DOWNLOAD_URLS, openExternalSystemUrl } from '../components/QuickModals';

export const APP_VERSION = '1.0.0';
export const APP_VERSION_CODE = 100;

export const REMOTE_VERSION_JSON_URLS = [
  'https://raw.githubusercontent.com/abuazzzam84-hub/mizan-soft-releases/main/version.json',
  'https://github.com/abuazzzam84-hub/mizan-soft-releases/releases/latest/download/version.json',
];

export interface RemoteVersionManifest {
  version: string;
  versionCode?: number;
  releaseDate?: string;
  notesAr?: string;
  notesEn?: string;
  downloads?: {
    android?: string;
    windows?: string;
    linuxDeb?: string;
    linuxAppImage?: string;
    web?: string;
  };
}

export interface UpdateCheckResult {
  hasUpdate: boolean;
  currentVersion: string;
  latestVersion: string;
  latestVersionCode: number;
  releaseDate?: string;
  notesAr?: string;
  notesEn?: string;
  downloadUrl: string;
  source: 'remote' | 'local' | 'error';
}

function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const da = pa[i] || 0;
    const db = pb[i] || 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  return 0;
}

export function getPlatformUpdateUrl(
  platform: PlatformKind,
  downloads?: RemoteVersionManifest['downloads']
): string {
  if (platform === 'Android' || platform === 'Smart TV') {
    return downloads?.android || DIRECT_DOWNLOAD_URLS.androidApk;
  }
  if (platform === 'Windows') {
    return downloads?.windows || DIRECT_DOWNLOAD_URLS.windowsExe;
  }
  if (platform === 'Linux') {
    return downloads?.linuxDeb || downloads?.linuxAppImage || DIRECT_DOWNLOAD_URLS.linuxDeb;
  }
  return downloads?.web || DIRECT_DOWNLOAD_URLS.webPwaZip;
}

export async function checkForAppUpdates(platform: PlatformKind): Promise<UpdateCheckResult> {
  const fallback: UpdateCheckResult = {
    hasUpdate: false,
    currentVersion: APP_VERSION,
    latestVersion: APP_VERSION,
    latestVersionCode: APP_VERSION_CODE,
    downloadUrl: getPlatformUpdateUrl(platform),
    source: 'error',
  };

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return fallback;
  }

  for (const endpoint of REMOTE_VERSION_JSON_URLS) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(`${endpoint}?t=${Date.now()}`, {
        cache: 'no-store',
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) continue;
      const data = (await res.json()) as RemoteVersionManifest;
      if (!data?.version) continue;

      const remoteCode = Number(data.versionCode) || APP_VERSION_CODE;
      const newerByVersion = compareSemver(data.version, APP_VERSION) > 0;
      const newerByCode = remoteCode > APP_VERSION_CODE;

      return {
        hasUpdate: newerByVersion || newerByCode,
        currentVersion: APP_VERSION,
        latestVersion: data.version,
        latestVersionCode: remoteCode,
        releaseDate: data.releaseDate,
        notesAr: data.notesAr,
        notesEn: data.notesEn,
        downloadUrl: getPlatformUpdateUrl(platform, data.downloads),
        source: 'remote',
      };
    } catch {
      // Try next endpoint
    }
  }

  return fallback;
}

export function launchUpdateDownload(url: string): void {
  openExternalSystemUrl(url);
}
