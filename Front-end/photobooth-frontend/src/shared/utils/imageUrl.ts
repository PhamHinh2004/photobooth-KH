import { API_BASE_URL } from '@/shared/api/apiConfig';
import i18n from '@/shared/i18n';
import { isEnglishLang } from '@/shared/i18n/backend-i18n';

const DEFAULT_R2_PUBLIC_URL = 'https://pub-4eb303709ef24609a3b420990203812a.r2.dev';

function getR2BaseUrl(): string {
  const configured = import.meta.env.VITE_R2_PUBLIC_URL as string | undefined;
  return (configured || DEFAULT_R2_PUBLIC_URL).replace(/\/$/, '');
}

export function isR2PublicUrl(url: string): boolean {
  if (!url.startsWith('http://') && !url.startsWith('https://')) return false;
  try {
    const parsed = new URL(url);
    const r2Base = new URL(getR2BaseUrl());
    return parsed.origin === r2Base.origin || parsed.hostname.endsWith('.r2.dev');
  } catch {
    return false;
  }
}

export function getBackendProxyImageUrl(url: string): string {
  if (!url || !/^https?:\/\//i.test(url)) return url;
  if (url.includes('/photos/proxy-image')) return url;
  const base = API_BASE_URL.replace(/\/$/, '');
  return `${base}/photos/proxy-image?url=${encodeURIComponent(url)}`;
}

function appendCorsCacheBuster(url: string): string {
  try {
    const parsed = new URL(url);
    if (!parsed.searchParams.has('_cors')) {
      parsed.searchParams.set('_cors', '1');
    }
    return parsed.toString();
  } catch {
    const separator = url.includes('?') ? '&' : '?';
    return `${url}${separator}_cors=1`;
  }
}

export function getCorsImageCandidates(
  url: string,
  options?: { includeThirdPartyFallback?: boolean },
): string[] {
  if (!url) return [];
  if (url.startsWith('data:') || url.startsWith('blob:') || url.startsWith('/')) {
    return [url];
  }
  if (!/^https?:\/\//i.test(url)) {
    return [url];
  }

  const candidates: string[] = [url];

  if (isR2PublicUrl(url)) {
    // Bypass non-CORS disk cache entries created by regular <img> tags on earlier steps
    candidates.push(appendCorsCacheBuster(url));

    if (import.meta.env.DEV) {
      try {
        const parsed = new URL(url);
        const r2Base = new URL(getR2BaseUrl());
        if (parsed.origin === r2Base.origin) {
          candidates.push(`/r2-proxy${parsed.pathname}${parsed.search}`);
        }
      } catch {
        // Ignore invalid URL
      }
    }
  }

  candidates.push(getBackendProxyImageUrl(url));

  if (options?.includeThirdPartyFallback) {
    candidates.push(`https://wsrv.nl/?url=${encodeURIComponent(url)}`);
  }

  return [...new Set(candidates)];
}

export async function loadCorsImage(
  url: string,
  options?: {
    timeoutMs?: number;
    includeThirdPartyFallback?: boolean;
  },
): Promise<HTMLImageElement> {
  const candidates = getCorsImageCandidates(url, {
    includeThirdPartyFallback: options?.includeThirdPartyFallback,
  });
  const timeoutMs = options?.timeoutMs ?? 15000;

  let lastError: unknown;
  for (const candidate of candidates) {
    try {
      return await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        let settled = false;

        const cleanup = () => {
          window.clearTimeout(timeoutId);
          img.removeEventListener('load', onLoad);
          img.removeEventListener('error', onError);
        };

        const onLoad = () => {
          if (settled) return;
          settled = true;
          cleanup();
          resolve(img);
        };

        const onError = () => {
          if (settled) return;
          settled = true;
          cleanup();
          reject(new Error(isEnglishLang(i18n.language) ? `Failed to load image (${candidate})` : `Lỗi tải ảnh (${candidate})`));
        };

        const timeoutId = window.setTimeout(() => {
          if (settled) return;
          settled = true;
          cleanup();
          img.src = '';
          reject(new Error(isEnglishLang(i18n.language) ? `Timed out loading image (${candidate})` : `Timeout chờ ảnh (${candidate})`));
        }, timeoutMs);

        if (/^https?:\/\//i.test(candidate) || candidate.startsWith('/')) {
          img.crossOrigin = 'anonymous';
        }
        img.addEventListener('load', onLoad);
        img.addEventListener('error', onError);
        img.src = candidate;
      });
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError instanceof Error ? lastError : new Error(isEnglishLang(i18n.language) ? 'Failed to load image' : 'Lỗi tải ảnh');
}
