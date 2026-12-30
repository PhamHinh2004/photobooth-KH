const prohibitedTerms = [
  'địt',
  'đụ',
  'đéo',
  'đĩ',
  'lồn',
  'cặc',
  'buồi',
  'mẹ mày',
  'đồ chó',
  'fuck',
  'shit',
  'bitch',
  'asshole',
];

export function screenContent(content: string): string[] {
  const normalized = content
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('vi')
    .replace(/đ/g, 'd');

  const reasons = new Set<string>();
  const normalizedTerms = prohibitedTerms.map((term) =>
    term.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('vi').replace(/đ/g, 'd'),
  );
  if (normalizedTerms.some((term) => new RegExp(`(^|[^a-z0-9])${escapeRegExp(term)}([^a-z0-9]|$)`).test(normalized))) {
    reasons.add('Có từ ngữ tục tĩu hoặc xúc phạm; cần admin xem xét');
  }

  const urlCount = (content.match(/https?:\/\/|www\./gi) || []).length;
  if (urlCount >= 3 || /(.)\1{9,}/u.test(content)) {
    reasons.add('Nội dung có dấu hiệu spam; cần admin xem xét');
  }

  return [...reasons];
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
