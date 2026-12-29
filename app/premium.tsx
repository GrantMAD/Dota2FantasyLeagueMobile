import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { ScreenScrollView as ScrollView } from '@/src/components/ScreenScrollView';
import { Link, Redirect } from 'expo-router';
import { PREMIUM_ENABLED } from '@/src/lib/premium';
import { Screen } from '@/src/components/Screen';
import { TextField } from '@/src/components/TextField';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getPremiumWaitlistStatus, joinPremiumWaitlist, removePremiumWaitlistEntry } from '@/src/features/premium/api';
import { useAuth } from '@/src/lib/auth';
import { useMobileFeedback } from '@/src/components/MobileFeedbackProvider';

const features = [
  {
    title: 'Historical Match-Score Range & Volatility',
    description: 'Score ranges and variation from recorded player performances. These describe past results, not calibrated future outcomes.',
    status: 'In app · entitlement-gated',
  },
  {
    title: 'Weighted Historical Form Estimate',
    description: 'A weighted summary of recent match scores, not a validated prediction of future points.',
    status: 'In app · entitlement-gated',
  },
  {
    title: 'Differential Scout & Market Signals',
    description: 'Recorded overall ownership and recent scores only. This is not AI, a forecast, or private-league scouting.',
    status: 'In app · entitlement-gated',
  },
  {
    title: 'Position Benchmark (+/- vs Role)',
    description: 'A role-relative benchmark is not currently populated in the mobile app.',
    status: 'Future roadmap',
  },
  {
    title: 'Squad & Lineup Optimiser',
    description: 'A future feature dependent on validated forecasts; it is not currently available.',
    status: 'Future roadmap',
  },
  {
    title: 'Expanded Price Intelligence',
    description: 'Recorded price history and actual price-change alerts already exist. Future additions will not predict changes without reliable, timely data.',
    status: 'Existing basics · future expansion',
  },
];

const capabilities = [
  { label: 'Squad building and transfers', status: 'Free' },
  { label: 'Classic and H2H leagues', status: 'Free' },
  { label: 'Global leaderboard & standings', status: 'Free' },
  { label: 'Basic match stats & box scores', status: 'Free' },
  { label: 'Price history and actual price-change alerts', status: 'Free' },
  { label: 'Historical match-score range and volatility', status: 'Entitlement-gated' },
  { label: 'Weighted historical form estimate', status: 'Entitlement-gated' },
  { label: 'Data-based player scouting', status: 'Entitlement-gated' },
  { label: 'Role benchmark index (+/- vs position)', status: 'Future roadmap' },
  { label: 'Validated forecasts and lineup optimisation', status: 'Future roadmap' },
];

export default function PremiumScreen() {
  if (!PREMIUM_ENABLED) {
    return <Redirect href="/" />;
  }
  return <PremiumScreenInner />;
}

function PremiumScreenInner() {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const { confirm } = useMobileFeedback();
  const userId = session?.user.id ?? null;
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [editingEmail, setEditingEmail] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const waitlistQueryKey = ['premium-waitlist', userId] as const;
  const waitlistQuery = useQuery({
    queryKey: waitlistQueryKey,
    queryFn: getPremiumWaitlistStatus,
    enabled: userId !== null,
    staleTime: 0,
  });
  const saveMutation = useMutation({
    mutationFn: () => joinPremiumWaitlist(email),
    onSuccess: (status) => {
      queryClient.setQueryData(waitlistQueryKey, status);
      setEmail(status.email);
      setConsent(false);
      setEditingEmail(false);
      setFeedback('You are on the Premium waitlist. No email has been sent.');
    },
  });
  const removeMutation = useMutation({
    mutationFn: removePremiumWaitlistEntry,
    onSuccess: (status) => {
      queryClient.setQueryData(waitlistQueryKey, status);
      setConsent(false);
      setEditingEmail(false);
      setFeedback('Your waitlist entry has been removed.');
    },
  });
  const busy = saveMutation.isPending || removeMutation.isPending;

  function confirmRemoveWaitlistEntry() {
    void confirm({
      title: 'Remove waitlist entry?',
      message: 'This deletes your saved email and withdraws your consent for Premium launch updates.',
      confirmLabel: 'Remove me',
      destructive: true,
    }).then((confirmed) => {
      if (confirmed) removeMutation.mutate();
    });
  }

  return (
    <Screen>
      <ScrollView className="flex-1" contentContainerClassName="gap-6 px-5 pb-8 pt-5">
        <View className="gap-4 rounded-2xl border border-amber-500/30 bg-slate-900 p-5">
          <Text className="text-xs font-semibold uppercase tracking-[3px] text-amber-300">Advanced fantasy tools</Text>
          <Text className="text-3xl font-bold text-slate-50">Turn information into an edge.</Text>
          <Text className="text-sm leading-6 text-slate-300">
            The app includes historical player analytics and market signals for entitled accounts. These describe past results, not future points; a paid Premium purchase flow is not available yet.
          </Text>
          <Text className="text-xs leading-5 text-slate-400">Some tools already exist behind entitlement checks; validated forecasts and lineup optimisation remain planned. Core fantasy gameplay remains free. Joining the waitlist does not start a subscription, and no email is sent when you join.</Text>
          <Link href="/analytics" asChild>
            <Pressable className="min-h-11 self-start justify-center rounded-lg bg-brand-500 px-4">
              <Text className="font-bold text-on-accent">Use free analytics →</Text>
            </Pressable>
          </Link>
        </View>

        <View className="gap-4 rounded-2xl border border-amber-500/25 bg-amber-500/5 p-5">
          <View className="gap-2">
            <Text className="text-xs font-semibold uppercase tracking-wider text-amber-300">Premium updates</Text>
            <Text className="text-xl font-bold text-slate-50">Join the waitlist</Text>
            <Text className="text-sm leading-5 text-slate-300">
              Your email and consent are saved with your account for future Premium launch updates. Joining does not start a subscription, and no email is sent now.
            </Text>
          </View>
          {waitlistQuery.isPending ? (
            <View accessibilityLabel="Loading Premium waitlist status" className="items-start py-2">
              <ActivityIndicator color="#f59e0b" />
            </View>
          ) : waitlistQuery.isError ? (
            <View accessibilityRole="alert" className="gap-3">
              <Text className="text-sm leading-5 text-red-200">{waitlistQuery.error.message}</Text>
              <Pressable accessibilityRole="button" onPress={() => void waitlistQuery.refetch()}>
                <Text className="font-semibold text-slate-50">Try again</Text>
              </Pressable>
            </View>
          ) : waitlistQuery.data?.waitlisted && !editingEmail ? (
            <View className="gap-4">
              <View className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
                <Text className="font-semibold text-emerald-200">You are on the Premium waitlist</Text>
                <Text className="mt-1 text-sm text-slate-200">{waitlistQuery.data.email}</Text>
                <Text className="mt-2 text-xs leading-5 text-slate-400">We are not sending emails yet.</Text>
              </View>
              {removeMutation.isError ? <Text accessibilityRole="alert" className="text-sm leading-5 text-red-200">{removeMutation.error.message}</Text> : null}
              {feedback ? <Text accessibilityRole="alert" className="text-sm text-brand-300">{feedback}</Text> : null}
              <View className="flex-row flex-wrap gap-3">
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={() => {
                    setEmail(waitlistQuery.data.email);
                    setFeedback(null);
                    setEditingEmail(true);
                  }}
                  className="min-h-11 justify-center rounded-lg border border-slate-600 px-4"
                >
                  <Text className="font-semibold text-slate-200">Change email</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={confirmRemoveWaitlistEntry}
                  className="min-h-11 justify-center rounded-lg border border-red-900 px-4"
                >
                  <Text className="font-semibold text-red-200">Remove me</Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <View className="gap-4">
              <TextField
                label="Email address"
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
                maxLength={254}
                editable={!busy}
                placeholder="you@example.com"
              />
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: consent }}
                disabled={busy}
                onPress={() => setConsent((checked) => !checked)}
                className="min-h-12 flex-row items-start gap-3"
              >
                <View className={`mt-0.5 h-5 w-5 items-center justify-center rounded border ${consent ? 'border-amber-400 bg-amber-400' : 'border-slate-500'}`}>
                  {consent ? <Text className="text-xs font-black text-amber-950">✓</Text> : null}
                </View>
                <Text className="flex-1 text-sm leading-5 text-slate-300">
                  I agree to receive Premium launch updates at this address. I can remove my waitlist entry at any time.
                </Text>
              </Pressable>
              {saveMutation.isError ? <Text accessibilityRole="alert" className="text-sm leading-5 text-red-200">{saveMutation.error.message}</Text> : null}
              {removeMutation.isError ? <Text accessibilityRole="alert" className="text-sm leading-5 text-red-200">{removeMutation.error.message}</Text> : null}
              {feedback ? <Text accessibilityRole="alert" className="text-sm text-brand-300">{feedback}</Text> : null}
              <View className="flex-row justify-end gap-3">
                {waitlistQuery.data?.waitlisted ? (
                  <Pressable
                    accessibilityRole="button"
                    disabled={busy}
                    onPress={() => {
                      setEditingEmail(false);
                      setConsent(false);
                      saveMutation.reset();
                    }}
                    className="min-h-11 justify-center rounded-lg border border-slate-600 px-4"
                  >
                    <Text className="font-semibold text-slate-200">Cancel</Text>
                  </Pressable>
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ disabled: busy || !consent }}
                  disabled={busy || !consent || email.trim().length === 0}
                  onPress={() => {
                    setFeedback(null);
                    saveMutation.mutate();
                  }}
                  className={`min-h-11 justify-center rounded-lg px-4 ${consent && !busy ? 'bg-amber-500' : 'bg-slate-700'}`}
                >
                  <Text className="font-bold text-amber-950">{busy ? 'Saving…' : waitlistQuery.data?.waitlisted ? 'Update email' : 'Join waitlist'}</Text>
                </Pressable>
              </View>
            </View>
          )}
        </View>

        <View className="gap-3">
          <View>
            <Text className="text-xs font-semibold uppercase tracking-wider text-amber-300">The toolkit</Text>
            <Text className="mt-1 text-xl font-bold text-slate-50">Make every decision count</Text>
          </View>
          {features.map((feature) => (
            <View key={feature.title} className="gap-2 rounded-xl border border-slate-800 bg-slate-900 p-4">
              <View className="flex-row items-start justify-between gap-2">
                <Text className="flex-1 font-bold text-slate-50">{feature.title}</Text>
                <Text className="rounded-full border border-amber-500/25 bg-amber-500/10 px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-amber-300">{feature.status}</Text>
              </View>
              <Text className="text-sm leading-5 text-slate-400">{feature.description}</Text>
            </View>
          ))}
        </View>

        <View className="gap-3 rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <Text className="text-xs font-semibold uppercase tracking-wider text-slate-500">Access model</Text>
          <Text className="text-xl font-bold text-slate-50">Free foundation, optional depth</Text>
          <View className="flex-row border-b border-slate-700 bg-slate-800/60 px-2 py-3">
            <Text className="flex-1 text-xs font-semibold uppercase tracking-wider text-slate-400">Capability</Text>
            <Text className="w-14 text-center text-xs font-semibold text-slate-200">Free</Text>
            <Text className="w-24 text-center text-xs font-semibold text-amber-300">Premium status</Text>
          </View>
          {capabilities.map(({ label, status }) => (
            <View key={label} className="flex-row items-center border-b border-slate-800 px-2 py-3">
              <Text className="flex-1 text-sm text-slate-300">{label}</Text>
              <Text
                accessible
                accessibilityLabel={status === 'Free' ? 'Included in free' : 'Not included in free'}
                className={`w-14 text-center text-lg font-bold ${status === 'Free' ? 'text-emerald-300' : 'text-slate-500'}`}
              >
                {status === 'Free' ? '✓' : '−'}
              </Text>
              <Text
                accessible
                accessibilityLabel={status === 'Free' ? 'Included for free' : status}
                className="w-24 text-center text-[10px] font-semibold leading-4 text-amber-300"
                numberOfLines={2}
              >
                {status === 'Free' ? 'Included' : status}
              </Text>
            </View>
          ))}
        </View>

        <View className="gap-4">
          <View className="gap-2 rounded-2xl border border-emerald-500/25 bg-emerald-500/5 p-5">
            <Text className="text-xs font-semibold uppercase tracking-wider text-emerald-300">Available now</Text>
            <Text className="text-lg font-bold text-slate-50">The core game stays free</Text>
            <Text className="text-sm leading-5 text-slate-300">
              Build your squad, make transfers, join leagues, follow the leaderboard, and use free analytics, recorded price history, and actual price-change alerts. Some player analytics and scouting screens require an existing Premium entitlement.
            </Text>
          </View>
          <View className="gap-2 rounded-2xl border border-amber-500/25 bg-amber-500/5 p-5">
            <Text className="text-xs font-semibold uppercase tracking-wider text-amber-300">Planned</Text>
            <Text className="text-lg font-bold text-slate-50">More ways to plan your season</Text>
            <Text className="text-sm leading-5 text-slate-300">
              Future work includes backtested forecasts, uncertainty ranges, lineup optimisation, league-aware scouting, and richer price intelligence. Historical metrics will not be presented as predictions.
            </Text>
          </View>
        </View>
      </ScrollView>
    </Screen>
  );
}
