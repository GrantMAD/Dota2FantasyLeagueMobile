import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ManagerProfile } from '../src/features/account/api';
import type { MarketPlayer } from '../src/features/fantasy/api';
import { getManagerProfile } from '../src/features/account/api';
import { DifferentialScoutPanel } from '../src/components/DifferentialScoutPanel';
import { useMobileTheme } from '../src/lib/theme';

jest.mock('expo-router', () => ({
  Link: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock('../src/features/account/api', () => ({
  getManagerProfile: jest.fn(),
}));

jest.mock('../src/lib/premium', () => ({
  ...jest.requireActual('../src/lib/premium'),
  PREMIUM_ENABLED: true,
}));

jest.mock('../src/lib/theme', () => ({
  useMobileTheme: jest.fn(),
}));

const mockedGetManagerProfile = jest.mocked(getManagerProfile);
const mockedUseMobileTheme = jest.mocked(useMobileTheme);
let activeQueryClient: QueryClient | null = null;

function createProfile(isPremium: boolean): ManagerProfile {
  return {
    id: 'manager-1',
    email: null,
    username: 'manager',
    displayName: null,
    avatarUrl: null,
    bio: null,
    countryCode: null,
    timezone: null,
    role: 'user',
    isPremium,
    subscriptionTier: isPremium ? 'premium' : 'free',
    emailNotifications: false,
    pushNotifications: false,
    memberSince: '2026-01-01',
    themePreference: 'dark',
  };
}

function createPlayer(overrides: Partial<MarketPlayer> = {}): MarketPlayer {
  return {
    id: 1,
    name: 'Unknown Ownership',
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

function renderPanel(profile: ManagerProfile | null, candidates: MarketPlayer[]) {
  mockedGetManagerProfile.mockResolvedValue(profile);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  activeQueryClient = queryClient;

  return render(
    <QueryClientProvider client={queryClient}>
      <DifferentialScoutPanel
        candidates={candidates}
        selectedPlayerInId={null}
        onSelectPlayerIn={jest.fn()}
      />
    </QueryClientProvider>,
  );
}

describe('DifferentialScoutPanel', () => {
  afterEach(() => {
    activeQueryClient?.clear();
    activeQueryClient = null;
    jest.clearAllMocks();
  });

  beforeEach(() => {
    mockedUseMobileTheme.mockReturnValue({
      theme: 'dark',
      colors: {
        placeholder: '#94a3b8',
        onAccent: '#ffffff',
        tabBarBackground: '#020617',
        tabBarBorder: '#1e293b',
        tabBarActive: '#14b8a6',
        tabBarInactive: '#94a3b8',
      },
      isLoading: false,
      isSaving: false,
      error: null,
      setTheme: async (theme) => theme,
    });
  });

  it('shows only recorded ownership and scoring for Premium managers', async () => {
    renderPanel(createProfile(true), [
      createPlayer(),
      createPlayer({
        id: 2,
        name: 'Recorded Differential',
        ownership_percentage: 12,
        recent_points: 5.2,
      }),
    ]);

    fireEvent.press(screen.getByLabelText('Toggle historical player signals'));

    expect(await screen.findByText('Unknown Ownership')).toBeTruthy();
    expect(screen.getByText('Ownership unavailable')).toBeTruthy();
    expect(screen.getByText('Recent average: 8.4 pts')).toBeTruthy();
    expect(screen.getByText('12.0% recorded ownership')).toBeTruthy();
    expect(screen.queryByText('Proj. GW')).toBeNull();
    expect(screen.queryByText('High ceiling')).toBeNull();
  });

  it('locks the historical signals panel for free accounts', async () => {
    renderPanel(null, [createPlayer()]);

    fireEvent.press(screen.getByLabelText('Toggle historical player signals'));

    await waitFor(() => {
      expect(screen.getByText('Unlock historical player signals')).toBeTruthy();
    });
    expect(screen.queryByText('Unknown Ownership')).toBeNull();
  });
});
