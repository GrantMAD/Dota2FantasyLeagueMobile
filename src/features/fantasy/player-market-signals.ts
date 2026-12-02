import type { MarketPlayer } from './api';

export interface PlayerMarketSignal {
  player: MarketPlayer;
  ownershipPercentage: number | null;
  recentAverage: number | null;
}

export function buildPlayerMarketSignals(candidates: MarketPlayer[]): PlayerMarketSignal[] {
  return candidates
    .filter((player) =>
      player.current_price !== null &&
      Number.isFinite(player.current_price) &&
      player.current_price > 0 &&
      (!player.availability_status || player.availability_status === 'available')
    )
    .map((player) => {
      const rawOwnership = player.ownership_percentage;
      const ownershipPercentage =
        typeof rawOwnership === 'number' &&
        Number.isFinite(rawOwnership) &&
        rawOwnership >= 0 &&
        rawOwnership <= 100
          ? rawOwnership
          : null;
      const recentAverage =
        typeof player.recent_points === 'number' && Number.isFinite(player.recent_points)
          ? player.recent_points
          : null;

      return { player, ownershipPercentage, recentAverage };
    })
    .filter((signal) => signal.ownershipPercentage !== null || signal.recentAverage !== null)
    .sort((left, right) => {
      if (left.recentAverage === null) return right.recentAverage === null ? 0 : 1;
      if (right.recentAverage === null) return -1;
      return right.recentAverage - left.recentAverage;
    })
    .slice(0, 10);
}
