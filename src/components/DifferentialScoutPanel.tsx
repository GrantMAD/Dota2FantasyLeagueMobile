import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { Link } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { SymbolView } from 'expo-symbols';
import { getManagerProfile } from '@/src/features/account/api';
import { buildPlayerMarketSignals } from '@/src/features/fantasy/player-market-signals';
import type { MarketPlayer } from '@/src/features/fantasy/api';
import { useMobileTheme } from '@/src/lib/theme';
import { canUsePremiumFeature, PREMIUM_ENABLED } from '@/src/lib/premium';
import { formatPlayerPriceCompact } from '../lib/format-price';

interface DifferentialScoutPanelProps {
  candidates: MarketPlayer[];
  selectedPlayerInId: number | null;
  onSelectPlayerIn: (player: MarketPlayer) => void;
  onScrollToReview?: () => void;
  defaultCollapsed?: boolean;
}

type FilterType = 'all' | 'differential';

export function DifferentialScoutPanel(props: DifferentialScoutPanelProps) {
  if (!PREMIUM_ENABLED) return null;
  return <DifferentialScoutPanelInner {...props} />;
}

function DifferentialScoutPanelInner({
  candidates,
  selectedPlayerInId,
  onSelectPlayerIn,
  onScrollToReview,
  defaultCollapsed = true,
}: DifferentialScoutPanelProps) {
  const { theme } = useMobileTheme();
  const isDark = theme === 'dark';
  const [isCollapsed, setIsCollapsed] = useState(defaultCollapsed);
  const [activeFilter, setActiveFilter] = useState<FilterType>('all');
  const [selectedPlayer, setSelectedPlayer] = useState<MarketPlayer | null>(null);
  const profileQuery = useQuery({
    queryKey: ['manager-profile'],
    queryFn: getManagerProfile,
    enabled: !isCollapsed,
    staleTime: 60_000,
  });
  const hasPremium = canUsePremiumFeature(profileQuery.data, 'player-scouting');
  const signals = useMemo(() => buildPlayerMarketSignals(candidates), [candidates]);
  const filtered = activeFilter === 'all'
    ? signals
    : signals.filter((signal) => (signal.ownershipPercentage ?? 100) < 15);

  const filterTabs: { id: FilterType; label: string }[] = [
    { id: 'all', label: 'All signals' },
    { id: 'differential', label: 'Low ownership (<15%)' },
  ];

  return (
    <View
      className="overflow-hidden rounded-2xl border"
      style={{
        borderColor: isDark ? 'rgba(245, 158, 11, 0.35)' : 'rgba(217, 119, 6, 0.35)',
        backgroundColor: isDark ? '#0f172a' : '#f8fafc',
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Toggle historical player signals"
        accessibilityState={{ expanded: !isCollapsed }}
        className="flex-row items-center justify-between gap-2 p-3.5"
        style={{ backgroundColor: isDark ? 'rgba(15, 23, 42, 0.8)' : '#ffffff' }}
        onPress={() => setIsCollapsed((collapsed) => !collapsed)}
      >
        <View className="flex-1 flex-row items-center gap-2.5 pr-1">
          <View
            className="h-8 w-8 shrink-0 items-center justify-center rounded-xl border"
            style={{
              borderColor: isDark ? 'rgba(245, 158, 11, 0.4)' : 'rgba(217, 119, 6, 0.4)',
              backgroundColor: isDark ? 'rgba(245, 158, 11, 0.15)' : 'rgba(254, 243, 199, 0.8)',
            }}
          >
            <SymbolView
              name={{ ios: 'chart.bar', android: 'bar_chart', web: 'bar_chart' }}
              size={16}
              tintColor={isDark ? '#fbbf24' : '#b45309'}
            />
          </View>
          <View className="min-w-0 flex-1">
            <View className="flex-row flex-wrap items-center gap-1.5">
              <Text
                className="min-w-0 flex-1 text-xs font-bold sm:text-sm"
                style={{ color: isDark ? '#f8fafc' : '#0f172a' }}
                numberOfLines={1}
                ellipsizeMode="tail"
              >
                Historical player signals
              </Text>
              <View className="shrink-0 rounded-full border border-amber-500/40 bg-amber-500/20 px-1.5 py-0.2">
                <Text className="text-[9px] font-bold text-amber-400">PRO</Text>
              </View>
            </View>
            <Text className="mt-0.5 text-[10px] text-slate-400 sm:text-[11px]" numberOfLines={1}>
              Recorded ownership and recent scores, not forecasts or private-league scouting
            </Text>
          </View>
        </View>
        <SymbolView
          name={isCollapsed ? { ios: 'chevron.down', android: 'expand_more', web: 'expand_more' } : { ios: 'chevron.up', android: 'expand_less', web: 'expand_less' }}
          size={18}
          tintColor={isDark ? '#94a3b8' : '#64748b'}
        />
      </Pressable>

      {!isCollapsed ? (
        <View className="gap-3 border-t p-4 pt-3" style={{ borderColor: isDark ? '#1e293b' : '#e2e8f0' }}>
          {profileQuery.isPending ? (
            <ActivityIndicator accessibilityLabel="Checking Premium access" color="#f59e0b" />
          ) : profileQuery.isError ? (
            <View className="gap-2">
              <Text accessibilityRole="alert" className="text-sm leading-5 text-red-300">
                {profileQuery.error instanceof Error
                  ? profileQuery.error.message
                  : 'Premium access could not be verified.'}
              </Text>
              <Pressable
                accessibilityRole="button"
                className="min-h-10 justify-center self-start"
                onPress={() => void profileQuery.refetch()}
              >
                <Text className="font-semibold text-brand-300">Try again</Text>
              </Pressable>
            </View>
          ) : !hasPremium ? (
            <View className="items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/5 p-4">
              <Text className="font-semibold text-slate-50">Unlock historical player signals</Text>
              <Text className="text-sm leading-5 text-slate-300">
                Premium access is required. The panel uses recorded overall ownership and recent scores only.
              </Text>
              <Link href="/premium" asChild>
                <Pressable accessibilityRole="button" className="min-h-10 justify-center rounded-lg bg-amber-500 px-4">
                  <Text className="font-bold text-amber-950">Explore Premium</Text>
                </Pressable>
              </Link>
            </View>
          ) : (
            <>
              <Text className="text-xs leading-5 text-slate-400">
                Historical market data is shown as recorded. Missing ownership stays unavailable; these signals do not forecast future points or inspect private-league squads.
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2 pb-1">
                {filterTabs.map((tab) => {
                  const active = activeFilter === tab.id;
                  return (
                    <Pressable
                      key={tab.id}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      onPress={() => setActiveFilter(tab.id)}
                      className="rounded-full border px-3 py-1.5"
                      style={{
                        borderColor: active
                          ? (isDark ? '#f59e0b' : '#d97706')
                          : (isDark ? '#334155' : '#cbd5e1'),
                        backgroundColor: active
                          ? (isDark ? 'rgba(245, 158, 11, 0.2)' : 'rgba(254, 243, 199, 1)')
                          : (isDark ? '#1e293b' : '#f1f5f9'),
                      }}
                    >
                      <Text
                        className="text-xs font-semibold"
                        style={{
                          color: active
                            ? (isDark ? '#fef08a' : '#92400e')
                            : (isDark ? '#94a3b8' : '#475569'),
                        }}
                      >
                        {tab.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              {selectedPlayer ? (
                <View className="flex-row items-center justify-between rounded-xl border border-emerald-500/40 bg-emerald-950/30 p-3">
                  <Text className="flex-1 text-xs font-medium text-emerald-200" numberOfLines={2}>
                    Added <Text className="font-bold">{selectedPlayer.in_game_name || selectedPlayer.name}</Text> to trade.
                  </Text>
                  {onScrollToReview ? (
                    <Pressable accessibilityRole="button" onPress={onScrollToReview} className="rounded-lg border border-emerald-500 px-2.5 py-1">
                      <Text className="text-[11px] font-bold text-emerald-300">Review trade ↓</Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}

              {filtered.length === 0 ? (
                <Text className="py-2 text-xs text-slate-400">
                  {signals.length === 0
                    ? 'No available players have usable recorded price, ownership, or scoring data.'
                    : 'No players in this ownership range have recorded data.'}
                </Text>
              ) : (
                <View className="gap-2.5">
                  {filtered.map((signal) => {
                    const player = signal.player;
                    const isSelected = selectedPlayerInId === player.id;
                    const isDifferential = signal.ownershipPercentage !== null && signal.ownershipPercentage < 15;
                    return (
                      <View
                        key={player.id}
                        className="gap-2 rounded-xl border p-3"
                        style={{
                          borderColor: isSelected
                            ? (isDark ? '#14b8a6' : '#0f766e')
                            : (isDark ? '#334155' : '#cbd5e1'),
                          borderWidth: isSelected ? 2 : 1,
                          backgroundColor: isSelected
                            ? (isDark ? 'rgba(20, 184, 166, 0.12)' : '#f0fdfa')
                            : (isDark ? '#020617' : '#ffffff'),
                        }}
                      >
                        <View className="flex-row items-start justify-between gap-2">
                          <View className="flex-1">
                            <Text className="font-bold text-sm" style={{ color: isDark ? '#f8fafc' : '#0f172a' }}>
                              {player.in_game_name || player.name}
                            </Text>
                            <Text className="mt-0.5 text-[11px] text-slate-400">
                              {player.primary_role ?? 'Role unavailable'} · {player.professional_teams?.name ?? 'Team unavailable'} · {player.current_price === null ? 'Price unavailable' : formatPlayerPriceCompact(player.current_price)}
                            </Text>
                          </View>
                          {isDifferential ? (
                            <View className="rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5">
                              <Text className="text-[9px] font-bold uppercase text-amber-300">Low ownership</Text>
                            </View>
                          ) : null}
                        </View>
                        <View className="flex-row justify-between gap-2">
                          <Text className="text-xs text-slate-400">
                            {signal.ownershipPercentage === null
                              ? 'Ownership unavailable'
                              : `${signal.ownershipPercentage.toFixed(1)}% recorded ownership`}
                          </Text>
                          <Text className="text-xs font-semibold text-cyan-300">
                            Recent average: {signal.recentAverage === null ? '—' : `${signal.recentAverage.toFixed(1)} pts`}
                          </Text>
                        </View>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityState={{ selected: isSelected }}
                          onPress={() => {
                            setSelectedPlayer(player);
                            onSelectPlayerIn(player);
                          }}
                          className="min-h-9 items-center justify-center rounded-lg border border-amber-500/50 bg-amber-500/15 py-1.5"
                        >
                          <Text className="text-xs font-bold text-amber-300">
                            {isSelected ? 'Selected in Trade' : 'Select as Transfer In'}
                          </Text>
                        </Pressable>
                      </View>
                    );
                  })}
                </View>
              )}
            </>
          )}
        </View>
      ) : null}
    </View>
  );
}
