export type PremiumFeature = 'advanced-analytics' | 'player-scouting' | 'extended-history';

/**
 * Global feature flag controlling whether user-facing Premium UI and routes are shown.
 * Defaults to false so Premium can be launched later by setting EXPO_PUBLIC_PREMIUM_ENABLED=true.
 */
export const PREMIUM_ENABLED = process.env.EXPO_PUBLIC_PREMIUM_ENABLED === 'true';

export function isPremiumUser(
  profile: {
    is_premium?: boolean;
    subscription_tier?: string | null;
    isPremium?: boolean;
    subscriptionTier?: string | null;
  } | null | undefined
): boolean {
  if (!profile) return false;
  return (
    profile.is_premium === true ||
    profile.isPremium === true ||
    profile.subscription_tier === 'premium' ||
    profile.subscription_tier === 'pro' ||
    profile.subscriptionTier === 'premium' ||
    profile.subscriptionTier === 'pro'
  );
}

export function canUsePremiumFeature(
  profile: {
    is_premium?: boolean;
    subscription_tier?: string | null;
    isPremium?: boolean;
    subscriptionTier?: string | null;
  } | null | undefined,
  feature: PremiumFeature
): boolean {
  return isPremiumUser(profile) && ['advanced-analytics', 'player-scouting', 'extended-history'].includes(feature);
}
