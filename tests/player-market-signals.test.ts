import type { MarketPlayer } from '../src/features/fantasy/api';
import { buildPlayerMarketSignals } from '../src/features/fantasy/player-market-signals';

function player(overrides: Partial<MarketPlayer> = {}): MarketPlayer {
  return {
    id: 1,
    name: 'Player One',
    in_game_name: null,
    primary_role: 'carry',
    profile_image_url: null,
    availability_status: 'available',
    professional_teams: null,
    current_price: 10,
    ownership_percentage: null,
    recent_points: 8.4,
    ...overrides,
  };
}

describe('buildPlayerMarketSignals', () => {
  it('keeps missing ownership unknown and ranks only by recorded recent average', () => {
    const signals = buildPlayerMarketSignals([
      player({ id: 1, name: 'Unknown ownership', ownership_percentage: null, recent_points: 8.4 }),
      player({ id: 2, name: 'Recorded differential', ownership_percentage: 12, recent_points: 5.2 }),
      player({ id: 3, name: 'No usable data', ownership_percentage: null, recent_points: null }),
    ]);

    expect(signals).toHaveLength(2);
    expect(signals[0]).toMatchObject({
      player: { name: 'Unknown ownership' },
      ownershipPercentage: null,
      recentAverage: 8.4,
    });
    expect(signals[1]).toMatchObject({
      player: { name: 'Recorded differential' },
      ownershipPercentage: 12,
      recentAverage: 5.2,
    });
  });

  it('omits unavailable players, invalid prices, and out-of-range ownership', () => {
    const signals = buildPlayerMarketSignals([
      player({ id: 1, ownership_percentage: 130 }),
      player({ id: 2, current_price: null }),
      player({ id: 3, availability_status: 'unavailable' }),
    ]);

    expect(signals).toHaveLength(1);
    expect(signals[0]).toMatchObject({
      ownershipPercentage: null,
      recentAverage: 8.4,
    });
  });
});
