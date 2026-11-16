export enum SubscriptionTier {
  FREE = 'free',
  PLUS = 'plus',
  PRO = 'pro',
}

export const TIER_RANK: Record<SubscriptionTier, number> = {
  [SubscriptionTier.FREE]: 0,
  [SubscriptionTier.PLUS]: 1,
  [SubscriptionTier.PRO]: 2,
};

export function canAccessTier(
  userTier: SubscriptionTier | string | undefined | null,
  requiredTier: SubscriptionTier | string | undefined | null,
): boolean {
  const effectiveRequired = (requiredTier as SubscriptionTier) || SubscriptionTier.FREE;
  if (effectiveRequired === SubscriptionTier.FREE) return true;
  const effectiveUser = (userTier as SubscriptionTier) || SubscriptionTier.FREE;
  return (TIER_RANK[effectiveUser] ?? 0) >= (TIER_RANK[effectiveRequired] ?? 0);
}
