import { ActivityIndicator, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { getDashboardPointsBreakdown } from '@/src/features/fantasy/api';
import {
  CATEGORY_ACCENTS,
  formatSignedPoints,
  getBestGameweek,
  getCurrentGameweekContributions,
  POINT_CATEGORIES,
} from '@/src/features/fantasy/points-breakdown';
import {
  GameweekContributionsSection,
  getPointsModalPalette,
} from '@/src/features/dashboard/GameweekContributionsSection';
import { useMobileTheme } from '@/src/lib/theme';

interface DashboardPointsModalProps {
  visible: boolean;
  onClose: () => void;
  currentGameweekId: number | null;
  currentGameweekNumber: number | null;
}

/**
 * Displays the full season points breakdown modal, including category totals
 * and an interactive per-gameweek and per-player contribution spotlight.
 */
export function DashboardPointsModal({
  visible,
  onClose,
  currentGameweekId,
  currentGameweekNumber,
}: DashboardPointsModalProps) {
  const { theme } = useMobileTheme();
  const isDark = theme === 'dark';
  const palette = getPointsModalPalette(isDark);
  const breakdownQuery = useQuery({
    queryKey: ['dashboard-points-breakdown'],
    queryFn: getDashboardPointsBreakdown,
    enabled: visible,
    staleTime: 60_000,
  });
  const breakdown = breakdownQuery.data;
  const gameweekContributions = getCurrentGameweekContributions(
    breakdown?.gameweeks ?? [],
    currentGameweekId,
    currentGameweekNumber,
  );
  const bestGameweek = getBestGameweek(gameweekContributions);
  const scoredGameweeksCount = gameweekContributions.filter(
    (gameweek) => gameweek.contributors.length > 0 || Math.abs(gameweek.points) >= 0.01,
  ).length;
  const categorySubtotal = breakdown
    ? POINT_CATEGORIES.reduce((sum, [key]) => sum + breakdown.categoryTotals[key], 0)
    : 0;

  return (
    <Modal
      accessibilityViewIsModal
      animationType="slide"
      onRequestClose={onClose}
      presentationStyle="overFullScreen"
      statusBarTranslucent
      transparent
      visible={visible}
    >
      <View
        className="flex-1 justify-end"
        style={{
          position: 'absolute',
          top: 0,
          right: 0,
          bottom: 0,
          left: 0,
          width: '100%',
          height: '100%',
          justifyContent: 'flex-end',
          backgroundColor: palette.backdrop,
        }}
      >
        <View
          className="overflow-hidden rounded-t-3xl border"
          style={{
            width: '100%',
            height: '92%',
            maxHeight: '92%',
            flex: 1,
            alignSelf: 'stretch',
            overflow: 'hidden',
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            borderColor: palette.border,
            backgroundColor: palette.surface,
          }}
        >
          <View
            className="flex-row items-start justify-between gap-4 border-b px-5 py-4"
            style={{ borderColor: palette.divider }}
          >
            <View className="flex-1">
              <Text
                className="text-xs font-bold uppercase tracking-[2px]"
                style={{ color: palette.eyebrowText }}
              >
                Season points
              </Text>
              <Text
                accessibilityRole="header"
                className="mt-1 text-xl font-bold"
                style={{ color: palette.primaryText }}
              >
                Where your points came from
              </Text>
              {breakdown?.seasonName ? (
                <Text className="mt-1 text-sm" style={{ color: palette.mutedText }}>
                  {breakdown.seasonName}
                </Text>
              ) : null}
            </View>
            <Pressable
              accessibilityLabel="Close total points breakdown"
              accessibilityRole="button"
              className="min-h-11 min-w-11 items-center justify-center rounded-full"
              style={{ backgroundColor: palette.closeBackground }}
              onPress={onClose}
            >
              <Text className="text-xl" style={{ color: palette.secondaryText }}>×</Text>
            </Pressable>
          </View>

          <ScrollView
            className="px-5"
            style={{ flex: 1, minHeight: 0 }}
            contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 20, paddingBottom: 28, gap: 22 }}
          >
            {breakdownQuery.isPending ? (
              <View
                accessibilityLabel="Loading points breakdown"
                className="min-h-40 items-center justify-center gap-3"
              >
                <ActivityIndicator color="#fbbf24" />
                <Text className="text-sm" style={{ color: palette.secondaryText }}>
                  Loading your score details…
                </Text>
              </View>
            ) : breakdownQuery.isError ? (
              <View
                accessibilityRole="alert"
                className="gap-3 rounded-xl border p-4"
                style={{ backgroundColor: palette.errorSurface, borderColor: palette.errorBorder }}
              >
                <Text className="text-sm leading-5" style={{ color: palette.errorText }}>
                  {breakdownQuery.error instanceof Error
                    ? breakdownQuery.error.message
                    : 'Unable to load your points breakdown.'}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  className="min-h-10 justify-center self-start"
                  onPress={() => void breakdownQuery.refetch()}
                >
                  <Text className="font-semibold" style={{ color: palette.primaryText }}>Try again</Text>
                </Pressable>
              </View>
            ) : breakdown ? (
              <>
                <View
                  className="gap-3 rounded-2xl border p-4"
                  style={{ backgroundColor: palette.emeraldSurface, borderColor: palette.emeraldBorder }}
                >
                  <View className="flex-row items-start justify-between gap-3">
                    <View className="flex-1">
                      <Text
                        className="text-xs font-semibold uppercase tracking-wider"
                        style={{ color: palette.mutedText }}
                      >
                        Season total
                      </Text>
                      <Text
                        className="mt-1 font-mono text-3xl font-bold"
                        style={{ color: palette.emeraldText, fontVariant: ['tabular-nums'] }}
                      >
                        {breakdown.totalPoints.toFixed(2)}{' '}
                        <Text className="font-sans text-sm font-semibold" style={{ color: palette.mutedText }}>
                          pts
                        </Text>
                      </Text>
                    </View>
                    {bestGameweek ? (
                      <View
                        className="items-end rounded-xl border px-3 py-2"
                        style={{ backgroundColor: palette.surface, borderColor: palette.divider }}
                      >
                        <Text
                          className="text-[10px] font-bold uppercase tracking-wider"
                          style={{ color: palette.amberText }}
                        >
                          Best week
                        </Text>
                        <Text
                          className="mt-0.5 font-mono text-sm font-bold"
                          style={{ color: palette.primaryText, fontVariant: ['tabular-nums'] }}
                        >
                          GW {bestGameweek.gameweekNumber} · {bestGameweek.points.toFixed(2)}
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  <Text className="text-xs leading-5" style={{ color: palette.mutedText }}>
                    Saved total across {scoredGameweeksCount} scored{' '}
                    {scoredGameweeksCount === 1 ? 'gameweek' : 'gameweeks'}, including captain multipliers and chips.
                  </Text>
                </View>

                <View
                  className="gap-3 rounded-2xl border p-4"
                  style={{ backgroundColor: palette.cardSurface, borderColor: palette.border }}
                >
                  <View className="flex-row items-center justify-between gap-3">
                    <View>
                      <Text
                        className="text-sm font-semibold uppercase tracking-wider"
                        style={{ color: palette.secondaryText }}
                      >
                        Scoring categories
                      </Text>
                      <Text className="mt-1 text-xs" style={{ color: palette.mutedText }}>
                        Category subtotal
                      </Text>
                    </View>
                    <Text
                      className="font-mono text-base font-bold"
                      style={{ color: palette.primaryText, fontVariant: ['tabular-nums'] }}
                    >
                      {formatSignedPoints(categorySubtotal)} pts
                    </Text>
                  </View>
                  <View className="flex-row flex-wrap justify-between gap-y-2">
                    {POINT_CATEGORIES.map(([key, label]) => (
                      <View
                        key={key}
                        className="gap-2 rounded-xl border p-3"
                        style={{
                          width: '48.5%',
                          minHeight: 68,
                          backgroundColor: palette.surface,
                          borderColor: palette.divider,
                        }}
                      >
                        <View className="flex-row items-center gap-2">
                          <View
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: CATEGORY_ACCENTS[key] }}
                          />
                          <Text
                            numberOfLines={1}
                            className="flex-1 text-xs font-medium"
                            style={{ color: palette.mutedText }}
                          >
                            {label}
                          </Text>
                        </View>
                        <Text
                          className="font-mono text-base font-semibold"
                          style={{
                            color: breakdown.categoryTotals[key] < 0 ? palette.errorText : palette.primaryText,
                            fontVariant: ['tabular-nums'],
                          }}
                        >
                          {formatSignedPoints(breakdown.categoryTotals[key])}
                          <Text className="font-sans text-xs font-medium" style={{ color: palette.mutedText }}>
                            {' '}pts
                          </Text>
                        </Text>
                      </View>
                    ))}
                  </View>
                  {Math.abs(breakdown.unitemizedPoints) >= 0.01 ? (
                    <View className="gap-2 border-t pt-3" style={{ borderColor: palette.divider }}>
                      <View className="flex-row items-center justify-between gap-3">
                        <Text className="text-sm font-medium" style={{ color: palette.secondaryText }}>
                          Unitemized adjustment
                        </Text>
                        <Text
                          className="font-mono text-sm font-semibold"
                          style={{ color: palette.primaryText, fontVariant: ['tabular-nums'] }}
                        >
                          {formatSignedPoints(breakdown.unitemizedPoints)} pts
                        </Text>
                      </View>
                      <Text className="text-xs leading-4" style={{ color: palette.mutedText }}>
                        Historical scoring details may be incomplete for this portion of the saved total.
                      </Text>
                    </View>
                  ) : null}
                </View>

                <GameweekContributionsSection
                  gameweeks={gameweekContributions}
                  currentGameweekId={currentGameweekId}
                  seasonTotalPoints={breakdown.totalPoints}
                  isDark={isDark}
                />
              </>
            ) : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
