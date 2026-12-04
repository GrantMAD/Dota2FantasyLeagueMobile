import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import {
  calculateSharePercentage,
  formatSignedPoints,
  getBestGameweek,
  getNonZeroCategories,
  hasTripleCaptainContributor,
  type GameweekPointsBreakdown,
  type PointsContributor,
} from '@/src/features/fantasy/points-breakdown';

export interface PointsModalPalette {
  surface: string;
  raisedSurface: string;
  cardSurface: string;
  selectedTileSurface: string;
  selectedTileBorder: string;
  border: string;
  divider: string;
  primaryText: string;
  secondaryText: string;
  mutedText: string;
  closeBackground: string;
  backdrop: string;
  eyebrowText: string;
  emeraldText: string;
  emeraldSurface: string;
  emeraldBorder: string;
  amberText: string;
  amberSurface: string;
  amberBorder: string;
  violetText: string;
  violetSurface: string;
  violetBorder: string;
  cyanText: string;
  cyanSurface: string;
  cyanBorder: string;
  barTrack: string;
  errorSurface: string;
  errorBorder: string;
  errorText: string;
}

export function getPointsModalPalette(isDark: boolean): PointsModalPalette {
  if (isDark) {
    return {
      surface: '#0f172a',
      raisedSurface: '#020617',
      cardSurface: 'rgba(2, 6, 23, 0.55)',
      selectedTileSurface: 'rgba(16, 185, 129, 0.14)',
      selectedTileBorder: 'rgba(52, 211, 153, 0.6)',
      border: '#334155',
      divider: '#1e293b',
      primaryText: '#f8fafc',
      secondaryText: '#cbd5e1',
      mutedText: '#94a3b8',
      closeBackground: '#1e293b',
      backdrop: 'rgba(2, 6, 23, 0.82)',
      eyebrowText: '#fcd34d',
      emeraldText: '#6ee7b7',
      emeraldSurface: 'rgba(16, 185, 129, 0.1)',
      emeraldBorder: 'rgba(16, 185, 129, 0.28)',
      amberText: '#fde68a',
      amberSurface: 'rgba(245, 158, 11, 0.16)',
      amberBorder: 'rgba(245, 158, 11, 0.35)',
      violetText: '#ddd6fe',
      violetSurface: 'rgba(139, 92, 246, 0.18)',
      violetBorder: 'rgba(139, 92, 246, 0.35)',
      cyanText: '#a5f3fc',
      cyanSurface: 'rgba(6, 182, 212, 0.16)',
      cyanBorder: 'rgba(6, 182, 212, 0.35)',
      barTrack: 'rgba(148, 163, 184, 0.18)',
      errorSurface: 'rgba(69, 10, 10, 0.5)',
      errorBorder: '#7f1d1d',
      errorText: '#fecaca',
    };
  }

  return {
    surface: '#ffffff',
    raisedSurface: '#f1f5f9',
    cardSurface: '#f8fafc',
    selectedTileSurface: '#ecfdf5',
    selectedTileBorder: '#059669',
    border: '#cbd5e1',
    divider: '#e2e8f0',
    primaryText: '#0f172a',
    secondaryText: '#334155',
    mutedText: '#475569',
    closeBackground: '#e2e8f0',
    backdrop: 'rgba(15, 23, 42, 0.55)',
    eyebrowText: '#b45309',
    emeraldText: '#047857',
    emeraldSurface: '#ecfdf5',
    emeraldBorder: '#a7f3d0',
    amberText: '#92400e',
    amberSurface: '#fef3c7',
    amberBorder: '#fcd34d',
    violetText: '#5b21b6',
    violetSurface: '#ede9fe',
    violetBorder: '#c4b5fd',
    cyanText: '#155e75',
    cyanSurface: '#cffafe',
    cyanBorder: '#67e8f9',
    barTrack: 'rgba(15, 23, 42, 0.1)',
    errorSurface: '#fef2f2',
    errorBorder: '#fecaca',
    errorText: '#991b1b',
  };
}

interface RoleTheme {
  accent: string;
  backgroundColor: string;
  textColor: string;
}

function getRoleTheme(role: string, isDark: boolean): RoleTheme {
  switch (role) {
    case 'Carry':
      return {
        accent: '#fb7185',
        backgroundColor: isDark ? 'rgba(244, 63, 94, 0.16)' : '#ffe4e6',
        textColor: isDark ? '#fda4af' : '#9f1239',
      };
    case 'Mid':
      return {
        accent: '#fbbf24',
        backgroundColor: isDark ? 'rgba(245, 158, 11, 0.16)' : '#fef3c7',
        textColor: isDark ? '#fde68a' : '#92400e',
      };
    case 'Offlane':
      return {
        accent: '#a78bfa',
        backgroundColor: isDark ? 'rgba(139, 92, 246, 0.16)' : '#ede9fe',
        textColor: isDark ? '#ddd6fe' : '#5b21b6',
      };
    case 'Support':
      return {
        accent: '#34d399',
        backgroundColor: isDark ? 'rgba(16, 185, 129, 0.16)' : '#d1fae5',
        textColor: isDark ? '#6ee7b7' : '#065f46',
      };
    case 'Hard Support':
      return {
        accent: '#38bdf8',
        backgroundColor: isDark ? 'rgba(14, 165, 233, 0.16)' : '#e0f2fe',
        textColor: isDark ? '#bae6fd' : '#075985',
      };
    default:
      return {
        accent: '#94a3b8',
        backgroundColor: isDark ? 'rgba(148, 163, 184, 0.16)' : '#e2e8f0',
        textColor: isDark ? '#cbd5e1' : '#334155',
      };
  }
}

function StatusPill({
  label,
  backgroundColor,
  textColor,
  borderColor,
}: {
  label: string;
  backgroundColor: string;
  textColor: string;
  borderColor?: string;
}) {
  return (
    <View
      className="rounded-full px-2 py-0.5"
      style={{
        backgroundColor,
        borderWidth: borderColor ? 1 : 0,
        borderColor,
      }}
    >
      <Text className="text-[10px] font-bold uppercase tracking-wider" style={{ color: textColor }}>
        {label}
      </Text>
    </View>
  );
}

function GameweekTile({
  gameweek,
  widthPercent,
  selected,
  isCurrent,
  isBest,
  maxPoints,
  palette,
  onSelect,
}: {
  gameweek: GameweekPointsBreakdown;
  widthPercent: '50%' | '33.333%';
  selected: boolean;
  isCurrent: boolean;
  isBest: boolean;
  maxPoints: number;
  palette: PointsModalPalette;
  onSelect: () => void;
}) {
  const ratio = maxPoints > 0 && gameweek.points > 0
    ? Math.max(0.06, Math.min(1, gameweek.points / maxPoints))
    : 0;
  const tagText = isCurrent ? 'Now' : isBest ? 'Best' : null;
  const tagColor = isCurrent ? palette.emeraldText : palette.amberText;

  return (
    <View style={{ width: widthPercent, padding: 4 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected }}
        accessibilityLabel={`Gameweek ${gameweek.gameweekNumber}, ${gameweek.points.toFixed(2)} points${isCurrent ? ', current gameweek' : ''}${isBest ? ', best gameweek' : ''}`}
        onPress={onSelect}
        className="justify-between rounded-xl border p-2.5"
        style={{
          minHeight: 74,
          backgroundColor: selected ? palette.selectedTileSurface : palette.cardSurface,
          borderColor: selected ? palette.selectedTileBorder : palette.divider,
        }}
      >
        <View className="flex-row items-center justify-between gap-1">
          <Text
            numberOfLines={1}
            className="text-xs font-bold"
            style={{ color: selected ? palette.primaryText : palette.secondaryText }}
          >
            GW {gameweek.gameweekNumber}
          </Text>
          {tagText ? (
            <Text className="text-[10px] font-bold uppercase tracking-wider" style={{ color: tagColor }}>
              {tagText}
            </Text>
          ) : null}
        </View>

        <View className="mt-1 flex-row items-baseline gap-1">
          <Text
            numberOfLines={1}
            className="font-mono text-sm font-bold"
            style={{
              color: gameweek.points > 0 ? palette.emeraldText : palette.mutedText,
              fontVariant: ['tabular-nums'],
            }}
          >
            {gameweek.points.toFixed(2)}
          </Text>
          <Text className="text-[10px]" style={{ color: palette.mutedText }}>pts</Text>
        </View>

        <View className="mt-2 h-1 overflow-hidden rounded-full" style={{ backgroundColor: palette.barTrack }}>
          {ratio > 0 ? (
            <View
              className="h-full rounded-full"
              style={{
                width: `${Math.round(ratio * 100)}%`,
                backgroundColor: isBest ? '#f59e0b' : '#10b981',
              }}
            />
          ) : null}
        </View>
      </Pressable>
    </View>
  );
}

function ContributorRow({
  rank,
  player,
  gameweekPoints,
  expanded,
  isDark,
  palette,
  onToggle,
}: {
  rank: number;
  player: PointsContributor;
  gameweekPoints: number;
  expanded: boolean;
  isDark: boolean;
  palette: PointsModalPalette;
  onToggle: () => void;
}) {
  const roleTheme = getRoleTheme(player.role, isDark);
  const sharePercent = calculateSharePercentage(player.points, gameweekPoints);
  const categories = getNonZeroCategories(player.categories);

  return (
    <View className="border-t" style={{ borderColor: palette.divider }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={`${player.name}, ${player.role}, ${player.points.toFixed(2)} points, tap for category breakdown`}
        onPress={onToggle}
        className="gap-2 px-4 py-3"
      >
        <View className="flex-row items-start justify-between gap-3">
          <View className="flex-1 gap-1.5">
            <View className="flex-row flex-wrap items-center gap-1.5">
              <Text className="font-mono text-xs font-bold" style={{ color: palette.mutedText }}>
                #{rank}
              </Text>
              <Text className="text-sm font-semibold" style={{ color: palette.primaryText }}>
                {player.name}
              </Text>
              <StatusPill
                label={player.role}
                backgroundColor={roleTheme.backgroundColor}
                textColor={roleTheme.textColor}
              />
              {player.isCaptain ? (
                <StatusPill
                  label={`C ${player.multiplier}x`}
                  backgroundColor={palette.amberSurface}
                  textColor={palette.amberText}
                  borderColor={palette.amberBorder}
                />
              ) : null}
              {!player.isCaptain && player.isViceCaptain && player.multiplier > 1 ? (
                <StatusPill
                  label={`VC ${player.multiplier}x`}
                  backgroundColor={palette.amberSurface}
                  textColor={palette.amberText}
                  borderColor={palette.amberBorder}
                />
              ) : null}
              {player.isAutoSub ? (
                <StatusPill
                  label="Auto-sub"
                  backgroundColor={palette.cyanSurface}
                  textColor={palette.cyanText}
                  borderColor={palette.cyanBorder}
                />
              ) : null}
            </View>

            <Text className="text-xs" style={{ color: palette.mutedText }}>
              {player.multiplier > 1
                ? `${player.basePoints.toFixed(2)} × ${player.multiplier} · ${sharePercent}% of week`
                : `${sharePercent}% of week`}
            </Text>
          </View>

          <View className="items-end">
            <Text
              className="font-mono text-sm font-bold"
              style={{
                color: player.points >= 0 ? palette.emeraldText : palette.errorText,
                fontVariant: ['tabular-nums'],
              }}
            >
              {player.points.toFixed(2)} pts
            </Text>
            <Text className="mt-0.5 text-[10px] font-medium" style={{ color: palette.mutedText }}>
              {expanded ? 'Hide ▴' : 'Details ▾'}
            </Text>
          </View>
        </View>

        <View className="h-1.5 overflow-hidden rounded-full" style={{ backgroundColor: palette.barTrack }}>
          {sharePercent > 0 ? (
            <View
              className="h-full rounded-full"
              style={{
                width: `${sharePercent}%`,
                backgroundColor: roleTheme.accent,
              }}
            />
          ) : null}
        </View>

        {expanded ? (
          <View
            className="mt-1 rounded-xl border p-2.5"
            style={{ backgroundColor: palette.surface, borderColor: palette.divider }}
          >
            {categories.length === 0 ? (
              <Text className="text-xs" style={{ color: palette.mutedText }}>
                No itemized category points recorded for this player.
              </Text>
            ) : (
              <View className="flex-row flex-wrap gap-1.5">
                {categories.map((category) => (
                  <View
                    key={category.key}
                    className="flex-row items-center gap-1.5 rounded-lg border px-2 py-1"
                    style={{ backgroundColor: palette.cardSurface, borderColor: palette.divider }}
                  >
                    <View className="h-2 w-2 rounded-full" style={{ backgroundColor: category.accent }} />
                    <Text className="text-[11px] font-medium" style={{ color: palette.secondaryText }}>
                      {category.label}
                    </Text>
                    <Text
                      className="font-mono text-[11px] font-bold"
                      style={{
                        color: category.points < 0 ? palette.errorText : palette.primaryText,
                        fontVariant: ['tabular-nums'],
                      }}
                    >
                      {formatSignedPoints(category.points)}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        ) : null}
      </Pressable>
    </View>
  );
}

interface GameweekContributionsSectionProps {
  gameweeks: GameweekPointsBreakdown[];
  currentGameweekId: number | null;
  seasonTotalPoints: number;
  isDark?: boolean;
}

/**
 * Displays a wrapping grid of all scored gameweeks paired with an interactive
 * spotlight breakdown for the selected gameweek and its squad contributors.
 */
export function GameweekContributionsSection({
  gameweeks,
  currentGameweekId,
  seasonTotalPoints,
  isDark = true,
}: GameweekContributionsSectionProps) {
  const palette = getPointsModalPalette(isDark);
  const [selectedGameweekId, setSelectedGameweekId] = useState<number | null>(
    () => gameweeks[0]?.gameweekId ?? null,
  );
  const [expandedContributorKey, setExpandedContributorKey] = useState<string | null>(null);

  const bestGameweek = getBestGameweek(gameweeks);
  const selectedGameweek =
    gameweeks.find((gw) => gw.gameweekId === selectedGameweekId) ?? gameweeks[0] ?? null;
  const maxGameweekPoints = gameweeks.reduce((max, gw) => Math.max(max, gw.points), 0);

  if (!selectedGameweek) {
    return (
      <View className="gap-2">
        <Text
          className="text-sm font-semibold uppercase tracking-wider"
          style={{ color: palette.secondaryText }}
        >
          Gameweek contributions
        </Text>
        <View
          className="rounded-xl border p-4"
          style={{ backgroundColor: palette.cardSurface, borderColor: palette.border }}
        >
          <Text className="text-sm" style={{ color: palette.secondaryText }}>
            No saved gameweek lineups are available yet.
          </Text>
        </View>
      </View>
    );
  }

  const nonZeroWeekCategories = getNonZeroCategories(selectedGameweek.categories);
  const positiveWeekCategories = nonZeroWeekCategories.filter((item) => item.points > 0);
  const seasonShare = calculateSharePercentage(selectedGameweek.points, seasonTotalPoints);
  const hasTripleCaptain = hasTripleCaptainContributor(selectedGameweek.contributors);
  const isSelectedCurrent = selectedGameweek.gameweekId === currentGameweekId;
  const isSelectedBest = bestGameweek?.gameweekId === selectedGameweek.gameweekId && gameweeks.length > 1;
  const tileWidthPercent = gameweeks.length <= 2 ? '50%' : '33.333%';

  return (
    <View className="gap-3">
      <View className="flex-row flex-wrap items-center justify-between gap-2">
        <View className="flex-row items-center gap-2">
          <Text
            className="text-sm font-semibold uppercase tracking-wider"
            style={{ color: palette.secondaryText }}
          >
            Gameweek contributions
          </Text>
          <View
            className="rounded-full border px-2 py-0.5"
            style={{ backgroundColor: palette.cardSurface, borderColor: palette.divider }}
          >
            <Text className="text-[11px] font-semibold" style={{ color: palette.mutedText }}>
              {gameweeks.length} GW
            </Text>
          </View>
        </View>

        {bestGameweek && gameweeks.length > 1 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Jump to best gameweek, Gameweek ${bestGameweek.gameweekNumber}`}
            onPress={() => {
              setSelectedGameweekId(bestGameweek.gameweekId);
              setExpandedContributorKey(null);
            }}
            className="rounded-full border px-2.5 py-1"
            style={{
              backgroundColor: isSelectedBest ? palette.amberSurface : palette.cardSurface,
              borderColor: isSelectedBest ? palette.amberBorder : palette.border,
            }}
          >
            <Text
              className="text-[11px] font-bold"
              style={{ color: isSelectedBest ? palette.amberText : palette.secondaryText }}
            >
              Best: GW {bestGameweek.gameweekNumber}
            </Text>
          </Pressable>
        ) : null}
      </View>

      <View className="flex-row flex-wrap" style={{ marginHorizontal: -4 }}>
        {gameweeks.map((gameweek) => (
          <GameweekTile
            key={gameweek.gameweekId}
            gameweek={gameweek}
            widthPercent={tileWidthPercent}
            selected={gameweek.gameweekId === selectedGameweek.gameweekId}
            isCurrent={gameweek.gameweekId === currentGameweekId}
            isBest={bestGameweek?.gameweekId === gameweek.gameweekId && gameweeks.length > 1}
            maxPoints={maxGameweekPoints}
            palette={palette}
            onSelect={() => {
              setSelectedGameweekId(gameweek.gameweekId);
              setExpandedContributorKey(null);
            }}
          />
        ))}
      </View>

      <View
        className="overflow-hidden rounded-2xl border"
        style={{ backgroundColor: palette.cardSurface, borderColor: palette.border }}
      >
        <View className="gap-3 p-4">
          <View className="flex-row items-start justify-between gap-3">
            <View className="flex-1 gap-1.5">
              <View className="flex-row flex-wrap items-center gap-1.5">
                <Text className="text-base font-bold" style={{ color: palette.primaryText }}>
                  Gameweek {selectedGameweek.gameweekNumber}
                </Text>
                {isSelectedCurrent ? (
                  <StatusPill
                    label="Current"
                    backgroundColor={palette.emeraldSurface}
                    textColor={palette.emeraldText}
                    borderColor={palette.emeraldBorder}
                  />
                ) : null}
                {isSelectedBest ? (
                  <StatusPill
                    label="Best GW"
                    backgroundColor={palette.amberSurface}
                    textColor={palette.amberText}
                    borderColor={palette.amberBorder}
                  />
                ) : null}
                {selectedGameweek.benchBoost ? (
                  <StatusPill
                    label="Bench Boost"
                    backgroundColor={palette.violetSurface}
                    textColor={palette.violetText}
                    borderColor={palette.violetBorder}
                  />
                ) : null}
                {hasTripleCaptain ? (
                  <StatusPill
                    label="Triple Captain"
                    backgroundColor={palette.cyanSurface}
                    textColor={palette.cyanText}
                    borderColor={palette.cyanBorder}
                  />
                ) : null}
              </View>

              <Text className="text-xs" style={{ color: palette.mutedText }}>
                {selectedGameweek.contributors.length > 0
                  ? `${selectedGameweek.contributors.length} scoring players · ${seasonShare}% of season total`
                  : 'No scoring players recorded yet'}
              </Text>
            </View>

            <View className="items-end">
              <Text
                className="font-mono text-xl font-bold"
                style={{
                  color: selectedGameweek.points >= 0 ? palette.emeraldText : palette.errorText,
                  fontVariant: ['tabular-nums'],
                }}
              >
                {selectedGameweek.points.toFixed(2)}
              </Text>
              <Text className="text-[11px] font-medium" style={{ color: palette.mutedText }}>
                pts
              </Text>
            </View>
          </View>

          {nonZeroWeekCategories.length > 0 ? (
            <View className="gap-2">
              {positiveWeekCategories.length > 0 ? (
                <View
                  className="h-2 flex-row overflow-hidden rounded-full"
                  style={{ backgroundColor: palette.barTrack }}
                >
                  {positiveWeekCategories.map((category) => (
                    <View
                      key={category.key}
                      style={{ flex: category.points, backgroundColor: category.accent }}
                    />
                  ))}
                </View>
              ) : null}
              <View className="flex-row flex-wrap gap-1.5">
                {nonZeroWeekCategories.map((category) => (
                  <View
                    key={category.key}
                    className="flex-row items-center gap-1.5 rounded-full border px-2 py-0.5"
                    style={{ backgroundColor: palette.surface, borderColor: palette.divider }}
                  >
                    <View className="h-2 w-2 rounded-full" style={{ backgroundColor: category.accent }} />
                    <Text className="text-[11px]" style={{ color: palette.secondaryText }}>
                      {category.label}
                    </Text>
                    <Text
                      className="font-mono text-[11px] font-bold"
                      style={{
                        color: category.points < 0 ? palette.errorText : palette.primaryText,
                        fontVariant: ['tabular-nums'],
                      }}
                    >
                      {formatSignedPoints(category.points)}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}
        </View>

        {selectedGameweek.contributors.length === 0 ? (
          <View className="border-t px-4 py-3" style={{ borderColor: palette.divider }}>
            <Text className="text-sm" style={{ color: palette.mutedText }}>
              No player scoring details are available for this gameweek.
            </Text>
          </View>
        ) : (
          <View>
            <View
              className="border-t px-4 py-2"
              style={{ borderColor: palette.divider, backgroundColor: palette.surface }}
            >
              <Text className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: palette.mutedText }}>
                Contributors (tap for category breakdown)
              </Text>
            </View>
            {selectedGameweek.contributors.map((player, index) => {
              const contributorKey = `${selectedGameweek.gameweekId}-${player.playerId}`;
              return (
                <ContributorRow
                  key={contributorKey}
                  rank={index + 1}
                  player={player}
                  gameweekPoints={selectedGameweek.points}
                  expanded={expandedContributorKey === contributorKey}
                  isDark={isDark}
                  palette={palette}
                  onToggle={() =>
                    setExpandedContributorKey((current) =>
                      current === contributorKey ? null : contributorKey,
                    )
                  }
                />
              );
            })}
          </View>
        )}
      </View>
    </View>
  );
}
