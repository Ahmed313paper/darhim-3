export type DetectedPlatform = 'android' | 'harmony' | 'ios' | 'windows' | 'macos' | 'linux';

export interface PlatformInfo {
  id: DetectedPlatform;
  badgeName: string;
  headingAr: string;
  headingEn: string;
  supportsApk: boolean;
}

const PLATFORM_MAP: Record<DetectedPlatform, PlatformInfo> = {
  android: {
    id: 'android',
    badgeName: 'Android',
    headingAr: 'أندرويد (Android)',
    headingEn: 'Android',
    supportsApk: true,
  },
  harmony: {
    id: 'harmony',
    badgeName: 'HarmonyOS',
    headingAr: 'هواوي (HarmonyOS)',
    headingEn: 'HarmonyOS',
    supportsApk: true,
  },
  ios: {
    id: 'ios',
    badgeName: 'iOS',
    headingAr: 'آيفون وآيباد (iOS)',
    headingEn: 'iPhone & iPad (iOS)',
    supportsApk: false,
  },
  windows: {
    id: 'windows',
    badgeName: 'Windows',
    headingAr: 'ويندوز (Windows)',
    headingEn: 'Windows',
    supportsApk: false,
  },
  macos: {
    id: 'macos',
    badgeName: 'macOS',
    headingAr: 'ماك (macOS)',
    headingEn: 'macOS',
    supportsApk: false,
  },
  linux: {
    id: 'linux',
    badgeName: 'Linux',
    headingAr: 'لينكس (Linux)',
    headingEn: 'Linux',
    supportsApk: false,
  },
};

export function detectDevicePlatform(
  userAgent: string,
  hints?: { isAndroid?: boolean; isIOS?: boolean; maxTouchPoints?: number }
): PlatformInfo {
  const ua = (userAgent || '').toLowerCase();

  if (ua.includes('harmonyos') || ua.includes('openharmony') || ua.includes('hmscore')) {
    return PLATFORM_MAP.harmony;
  }

  if (hints?.isIOS || /iphone|ipad|ipod/.test(ua) || (ua.includes('macintosh') && (hints?.maxTouchPoints ?? 0) > 1)) {
    return PLATFORM_MAP.ios;
  }

  if (hints?.isAndroid || ua.includes('android')) {
    return PLATFORM_MAP.android;
  }

  if (ua.includes('windows') || ua.includes('win32') || ua.includes('win64')) {
    return PLATFORM_MAP.windows;
  }

  if (ua.includes('macintosh') || ua.includes('mac os x')) {
    return PLATFORM_MAP.macos;
  }

  if (ua.includes('linux') || ua.includes('x11')) {
    return PLATFORM_MAP.linux;
  }

  return PLATFORM_MAP.linux;
}

export function buildCacheBustedReloadUrl(currentHref: string, timestamp: number): string {
  try {
    const url = new URL(currentHref);
    url.searchParams.set('v', String(timestamp));
    return url.toString();
  } catch {
    const base = currentHref.split('?')[0].split('#')[0] || '/';
    return `${base}?v=${timestamp}`;
  }
}
