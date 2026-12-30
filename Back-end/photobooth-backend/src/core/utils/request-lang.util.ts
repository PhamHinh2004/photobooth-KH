export type RequestLang = 'vi' | 'en';

export function resolveRequestLang(
  acceptLanguage?: string | string[],
  explicitLang?: string,
): RequestLang {
  const rawExplicit = (explicitLang || '').trim().toLowerCase();
  if (rawExplicit.startsWith('en')) return 'en';
  if (rawExplicit.startsWith('vi')) return 'vi';

  const headerVal = Array.isArray(acceptLanguage)
    ? acceptLanguage[0]
    : acceptLanguage;
  if (headerVal && headerVal.trim().toLowerCase().startsWith('en')) {
    return 'en';
  }
  return 'vi';
}
