import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { GameweekContributionsSection } from '@/src/features/dashboard/GameweekContributionsSection';
import type { GameweekPointsBreakdown } from '@/src/features/fantasy/points-breakdown';

const categories = (overrides: Partial<GameweekPointsBreakdown['categories']> = {}) => ({
  combat: 0,
  economy: 0,
  objective: 0,
  teamfight: 0,
  win: 0,
  series: 0,
  performance: 0,
  consistency: 0,
  penalty: 0,
  ...overrides,
});

const SAMPLE_GAMEWEEKS: GameweekPointsBreakdown[] = [
  {
    gameweekId: 10,
    gameweekNumber: 10,
    points: 44,
    benchBoost: false,
    categories: categories({ combat: 24, economy: 20 }),
    contributors: [
      {
        playerId: 1,
        name: 'Carry Alpha',
        role: 'Carry',
        basePoints: 14,
        points: 28,
        multiplier: 2,
        isCaptain: true,
        isViceCaptain: false,
        isAutoSub: false,
        categories: categories({ combat: 18, economy: 10 }),
      },
      {
        playerId: 2,
        name: 'Support Beta',
        role: 'Support',
        basePoints: 16,
        points: 16,
        multiplier: 1,
        isCaptain: false,
        isViceCaptain: false,
        isAutoSub: true,
        categories: categories({ combat: 6, economy: 10 }),
      },
    ],
  },
  {
    gameweekId: 9,
    gameweekNumber: 9,
    points: 88,
    benchBoost: true,
    categories: categories({ teamfight: 50, win: 38 }),
    contributors: [
      {
        playerId: 3,
        name: 'Mid Gamma',
        role: 'Mid',
        basePoints: 20,
        points: 60,
        multiplier: 3,
        isCaptain: true,
        isViceCaptain: false,
        isAutoSub: false,
        categories: categories({ teamfight: 36, win: 24 }),
      },
    ],
  },
];

describe('GameweekContributionsSection', () => {
  it('renders an empty state when no gameweeks are saved', () => {
    const { getByText } = render(
      <GameweekContributionsSection
        gameweeks={[]}
        currentGameweekId={null}
        seasonTotalPoints={0}
      />,
    );

    expect(getByText('No saved gameweek lineups are available yet.')).toBeTruthy();
  });

  it('switches gameweeks via the Best GW shortcut and toggles player category chips', () => {
    const { getByLabelText, getByText, queryByText } = render(
      <GameweekContributionsSection
        gameweeks={SAMPLE_GAMEWEEKS}
        currentGameweekId={10}
        seasonTotalPoints={132}
        isDark={false}
      />,
    );

    expect(getByText('Gameweek 10')).toBeTruthy();
    expect(getByText('Current')).toBeTruthy();
    expect(getByText('2 scoring players · 33% of season total')).toBeTruthy();
    expect(getByText('14.00 × 2 · 64% of week')).toBeTruthy();
    expect(getByText('36% of week')).toBeTruthy();
    expect(queryByText('+18.00')).toBeNull();

    fireEvent.press(getByLabelText('Carry Alpha, Carry, 28.00 points, tap for category breakdown'));
    expect(getByText('+18.00')).toBeTruthy();

    fireEvent.press(getByLabelText('Jump to best gameweek, Gameweek 9'));
    expect(getByText('Gameweek 9')).toBeTruthy();
    expect(getByText('Best GW')).toBeTruthy();
    expect(getByText('Bench Boost')).toBeTruthy();
    expect(getByText('Triple Captain')).toBeTruthy();
    expect(getByText('Mid Gamma')).toBeTruthy();
  });

  it('renders every gameweek tile in a wrapping grid even for long seasons', () => {
    const longSeason: GameweekPointsBreakdown[] = Array.from({ length: 12 }, (_, idx) => {
      const gwNum = 12 - idx;
      return {
        gameweekId: gwNum,
        gameweekNumber: gwNum,
        points: gwNum * 5,
        benchBoost: false,
        contributors: [],
        categories: categories(),
      };
    });

    const { getByText } = render(
      <GameweekContributionsSection
        gameweeks={longSeason}
        currentGameweekId={12}
        seasonTotalPoints={390}
      />,
    );

    expect(getByText('12 GW')).toBeTruthy();
    for (let gw = 1; gw <= 12; gw += 1) {
      expect(getByText(`GW ${gw}`)).toBeTruthy();
    }
  });
});
