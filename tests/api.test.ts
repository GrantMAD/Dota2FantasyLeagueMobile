import type { Session } from '@supabase/supabase-js';
import { activateChip, activateWildcard, addPlayersToSquad, getDashboardFantasyContext, getFantasyContext, getFixtureDifficultyForTeams, getPlayerMarket, getTransferHistory, getTransferHistoryAnalytics, getUpcomingFixturesForTeams, getUpcomingTeamFixtures, processTransfer, saveLineup, updateGoals } from '../src/features/fantasy/api';
import { getSupabaseClient } from '../src/lib/supabase';
import { getGameweekHistory, getGameweeks } from '../src/features/gameweeks/api';
import {
  aggregateLatestGameweekScoreBreakdown,
  getPlayerDetail,
  getPlayers,
  getProfessionalTeams,
  normalizePlayerComparisonIds,
} from '../src/features/players/api';
import {
  getMatchDetails,
  getMatches,
  getMatchesPage,
  getTournamentDetails,
  getTournaments,
} from '../src/features/competition/api';
import {
  createLeague,
  getLeagueActivity,
  getLeagues,
  getLatestRankChangeForUser,
  joinLeague,
  sortLeagueStandings,
} from '../src/features/leagues/api';
import { getLeaderboard, getLeaderboardCountries } from '../src/features/leaderboard/api';
import { getAnalytics } from '../src/features/analytics/api';
import { getDashboardWhatsNew, getTransferRush } from '../src/features/dashboard/api';
import {
  getSeasonRecaps,
  getSeasonRecapSharingConsent,
  updateSeasonRecapSharingConsent,
} from '../src/features/season-recap/api';
import {
  getPremiumWaitlistStatus,
  joinPremiumWaitlist,
  removePremiumWaitlistEntry,
} from '../src/features/premium/api';
import {
  createManagerAccount,
  exchangeMobileAuthCode,
  getManagerProfile,
  getLiveSquadMatchAlertsEnabled,
  getMatchLifecycleNotificationPreferences,
  getThemePreference,
  resendManagerConfirmation,
  requestManagerPasswordReset,
  registerPushToken,
  removePushToken,
  updateManagerProfile,
  updateLiveSquadMatchAlertsEnabled,
  updateMatchLifecycleNotificationPreference,
  updateBannerTheme,
  updateManagerPassword,
  updatePushNotificationPreference,
  updateThemePreference,
  uploadManagerAvatar,
} from '../src/features/account/api';
import {
  clearReadNotifications,
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  matchesNotificationCategory,
  notificationActionFor,
  notificationCategoryForType,
} from '../src/features/notifications/api';

process.env.EXPO_PUBLIC_WEB_URL = 'https://web.example.test';
process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://project.example.test';
process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'test-anon-key';

const session: Session = {
  access_token: 'test-access-token',
  token_type: 'bearer',
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  refresh_token: 'test-refresh-token',
  user: {
    id: 'test-user',
    aud: 'authenticated',
    role: 'authenticated',
    email: 'test@example.com',
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: {},
    created_at: new Date().toISOString(),
  },
};

describe('mobile data access', () => {
  const supabase = getSupabaseClient();
  let getSession: jest.SpyInstance;
  let refreshSession: jest.SpyInstance;
  let signUp: jest.SpyInstance;
  let mobileFantasyContextRpc: jest.SpyInstance;

  beforeEach(() => {
    getSession = jest.spyOn(supabase.auth, 'getSession');
    refreshSession = jest.spyOn(supabase.auth, 'refreshSession');
    signUp = jest.spyOn(supabase.auth, 'signUp');
    getSession.mockResolvedValue({ data: { session }, error: null });
    refreshSession.mockResolvedValue({ data: { session, user: session.user }, error: null });
    mobileFantasyContextRpc = jest.spyOn(supabase, 'rpc');
    jest.spyOn(globalThis, 'fetch');
  });

  function mockFantasyContextRpc(value: unknown): void {
    mobileFantasyContextRpc.mockResolvedValue({ data: value, error: null });
  }

  it('validates the fantasy context response before exposing dashboard data', async () => {
    mockFantasyContextRpc({
        fantasySeasonId: null,
        seasonId: null,
        hasSquad: false,
        budget: 100,
        freeTransfers: 2,
        totalPoints: 0,
        globalRank: null,
        gameweek: null,
        defaultGameweekId: null,
        availableGameweeks: [],
        chips: {
          tripleCaptainUsed: false,
          tripleCaptainGameweekId: null,
          benchBoostUsed: false,
          benchBoostGameweekId: null,
          wildcardUsed: false,
          wildcardUsedGameweekId: null,
        },
        lineup: [],
        ownedPlayers: [],
      });

    await expect(getFantasyContext()).resolves.toMatchObject({
      budget: 100,
      freeTransfers: 2,
      hasSquad: false,
      ownedPlayers: [],
    });
    expect(mobileFantasyContextRpc).toHaveBeenCalledWith('mobile_get_fantasy_lineup_context', {
      p_gameweek_id: null,
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('loads the dashboard lineup through the current-gameweek fantasy RPC', async () => {
    mockFantasyContextRpc({
      fantasySeasonId: 12,
      seasonId: 3,
      hasSquad: true,
      hasCompleteLineup: true,
      budget: 45,
      freeTransfers: 1,
      totalPoints: 0,
      globalRank: null,
      gameweek: {
        id: 7,
        gameweekNumber: 7,
        deadline: '2026-11-20T00:00:00Z',
        status: 'active',
        isLocked: true,
        hasUpcoming: true,
      },
      defaultGameweekId: 7,
      availableGameweeks: [],
      chips: {
        tripleCaptainUsed: false,
        tripleCaptainGameweekId: null,
        benchBoostUsed: false,
        benchBoostGameweekId: null,
        wildcardUsed: false,
        wildcardUsedGameweekId: null,
      },
      lineup: [],
      ownedPlayers: [],
    });

    await expect(getDashboardFantasyContext()).resolves.toMatchObject({
      hasCompleteLineup: true,
      gameweek: { id: 7, status: 'active', isLocked: true },
    });
    expect(mobileFantasyContextRpc).toHaveBeenCalledWith('mobile_get_dashboard_fantasy_context');
  });

  it('resolves historical used chip gameweek numbers through the authenticated gameweek RPC', async () => {
    mobileFantasyContextRpc.mockImplementation(async (name: string) => {
      if (name === 'mobile_get_fantasy_lineup_context') {
        return {
          data: {
            fantasySeasonId: 12,
            seasonId: 3,
            hasSquad: false,
            budget: 100,
            freeTransfers: 1,
            totalPoints: 0,
            globalRank: null,
            gameweek: null,
            defaultGameweekId: null,
            availableGameweeks: [],
            chips: {
              tripleCaptainUsed: true,
              tripleCaptainGameweekId: 42,
              benchBoostUsed: true,
              benchBoostGameweekId: 43,
              wildcardUsed: true,
              wildcardUsedGameweekId: 44,
            },
            lineup: [],
            ownedPlayers: [],
          },
          error: null,
        };
      }
      if (name === 'mobile_get_gameweeks') {
        return {
          data: { gameweeks: [
            { id: 42, gameweek_number: 11 },
            { id: 43, gameweek_number: 12 },
            { id: 44, gameweek_number: 13 },
          ] },
          error: null,
        };
      }
      return { data: null, error: null };
    });

    await expect(getFantasyContext()).resolves.toMatchObject({
      chips: {
        tripleCaptainGameweekId: 42,
        tripleCaptainGameweekNumber: 11,
        benchBoostGameweekId: 43,
        benchBoostGameweekNumber: 12,
        wildcardUsed: true,
        wildcardUsedGameweekId: 44,
        wildcardUsedGameweekNumber: 13,
      },
    });
    expect(mobileFantasyContextRpc).toHaveBeenCalledWith('mobile_get_gameweeks');
  });

  it('surfaces errors when resolving used chip gameweeks', async () => {
    mobileFantasyContextRpc.mockImplementation(async (name: string) => {
      if (name === 'mobile_get_fantasy_lineup_context') {
        return {
          data: {
            fantasySeasonId: 12,
            seasonId: 3,
            hasSquad: false,
            budget: 100,
            freeTransfers: 1,
            totalPoints: 0,
            globalRank: null,
            gameweek: null,
            defaultGameweekId: null,
            availableGameweeks: [],
            chips: {
              tripleCaptainUsed: false,
              tripleCaptainGameweekId: null,
              benchBoostUsed: false,
              benchBoostGameweekId: null,
              wildcardUsed: true,
              wildcardUsedGameweekId: 42,
            },
            lineup: [],
            ownedPlayers: [],
          },
          error: null,
        };
      }
      return { data: null, error: { message: 'Gameweek schedule unavailable.' } };
    });

    await expect(getFantasyContext()).rejects.toThrow(
      'Unable to load chip usage details: Gameweek schedule unavailable.'
    );
  });

  it('requests a selected gameweek lineup and validates available planning weeks', async () => {
    mockFantasyContextRpc({
      fantasySeasonId: 12,
      seasonId: 3,
      hasSquad: false,
      budget: 100,
      freeTransfers: 1,
      totalPoints: 0,
      globalRank: null,
      gameweek: {
        id: 25,
        gameweekNumber: 8,
        deadline: '2026-10-20T12:00:00.000Z',
        status: 'upcoming',
        isLocked: false,
        hasUpcoming: true,
      },
      defaultGameweekId: 24,
      availableGameweeks: [
        { id: 24, gameweekNumber: 7, deadline: '2026-10-13T12:00:00.000Z', status: 'active', isLocked: false },
        { id: 25, gameweekNumber: 8, deadline: '2026-10-20T12:00:00.000Z', status: 'upcoming', isLocked: false },
      ],
      chips: {
        tripleCaptainUsed: false,
        tripleCaptainGameweekId: null,
        benchBoostUsed: false,
        benchBoostGameweekId: null,
        wildcardUsed: false,
        wildcardUsedGameweekId: null,
      },
      lineup: [],
      ownedPlayers: [],
    });

    await expect(getFantasyContext(25)).resolves.toMatchObject({
      gameweek: { id: 25, gameweekNumber: 8 },
      defaultGameweekId: 24,
      availableGameweeks: [{ id: 24 }, { id: 25 }],
    });
    expect(mobileFantasyContextRpc).toHaveBeenCalledWith('mobile_get_fantasy_lineup_context', {
      p_gameweek_id: 25,
    });
  });

  it('updates personal milestones via mobile_update_goals RPC', async () => {
    mobileFantasyContextRpc.mockResolvedValue({
      data: {
        targetPoints: 500,
        targetRank: 100,
        totalPoints: 240,
        globalRank: 150,
      },
      error: null,
    });

    await expect(updateGoals({ targetPoints: 500, targetRank: 100 })).resolves.toEqual({
      targetPoints: 500,
      targetRank: 100,
      totalPoints: 240,
      globalRank: 150,
    });
    expect(mobileFantasyContextRpc).toHaveBeenCalledWith('mobile_update_goals', {
      p_target_points: 500,
      p_target_rank: 100,
    });
  });

  it('handles errors when updating personal milestones', async () => {
    mobileFantasyContextRpc.mockResolvedValue({
      data: null,
      error: { message: 'Target points must be a positive number up to 100,000.' },
    });

    await expect(updateGoals({ targetPoints: -5 })).rejects.toThrow(
      'Unable to update personal goals: Target points must be a positive number up to 100,000.'
    );
  });

  it('surfaces errors returned by the direct fantasy-context RPC', async () => {
    mobileFantasyContextRpc.mockResolvedValue({
      data: null,
      error: { message: 'Authentication is required.' },
    });

    await expect(getFantasyContext()).rejects.toThrow('Unable to load fantasy context: Authentication is required.');
  });

  it('falls back to mobile_get_fantasy_context when lineup planning rejects the default gameweek', async () => {
    mobileFantasyContextRpc.mockImplementation(async (name: string) => {
      if (name === 'mobile_get_fantasy_lineup_context') {
        return {
          data: null,
          error: { message: 'The selected gameweek is not available for lineup planning.' },
        };
      }
      if (name === 'mobile_get_fantasy_context') {
        return {
          data: {
            fantasySeasonId: 10,
            seasonId: 1,
            hasSquad: true,
            budget: 95.5,
            freeTransfers: 1,
            totalPoints: 120,
            globalRank: 4,
            gameweek: {
              id: 2,
              gameweekNumber: 2,
              deadline: '2026-10-06T12:00:00.000Z',
              status: 'active',
              isLocked: true,
              hasUpcoming: true,
            },
            chips: {
              tripleCaptainUsed: false,
              tripleCaptainGameweekId: null,
              benchBoostUsed: false,
              benchBoostGameweekId: null,
              wildcardUsed: false,
              wildcardUsedGameweekId: null,
            },
            lineup: [],
            ownedPlayers: [],
          },
          error: null,
        };
      }
      if (name === 'mobile_get_gameweeks') {
        return {
          data: {
            gameweeks: [
              {
                id: 3,
                gameweek_number: 3,
                deadline: '2099-01-01T12:00:00.000Z',
                status: 'upcoming',
              },
            ],
          },
          error: null,
        };
      }
      return { data: null, error: null };
    });

    const result = await getFantasyContext();
    expect(result.budget).toBe(95.5);
    expect(result.hasSquad).toBe(true);
    expect(result.defaultGameweekId).toBe(2);
    expect(result.availableGameweeks).toHaveLength(1);
    expect(result.availableGameweeks[0].id).toBe(3);
  });

  it('loads dashboard announcements through the authenticated Supabase RPC', async () => {
    mobileFantasyContextRpc
      .mockResolvedValueOnce({ data: {
        events: [{
          kind: 'tournament',
          id: 10,
          title: 'Autumn Cup',
          startedAt: '2026-10-08T00:00:00.000Z',
          href: '/tournaments/10',
          tier: 'S',
          seriesCount: 3,
          matchCount: 6,
          bestOfFormats: [3],
        }],
        gameweek: {
          id: 7,
          number: 3,
          status: 'active',
          startsAt: '2026-10-08T00:00:00.000Z',
          isCurrent: true,
          endsSoon: false,
          deadline: '2026-10-10T12:00:00.000Z',
          matchCount: 6,
          matchStatuses: { scheduled: 6 },
        },
        updates: [{
          id: 22,
          kind: 'price_change',
          title: 'Price update',
          message: 'Player price changed.',
          createdAt: '2026-10-08T12:00:00.000Z',
          href: '/players/41',
        }],
      }, error: null })
      .mockResolvedValueOnce({ data: [{
        id: 23,
        kind: 'live_match',
        matchId: 55,
        title: 'Your squad is in a live match',
        message: 'Carry is playing in a live match.',
        createdAt: '2026-10-08T12:30:00.000Z',
      }, {
        id: 24,
        kind: 'match_finished',
        matchId: 56,
        title: 'Squad match finished',
        message: 'The match has finished.',
        createdAt: '2026-10-08T12:40:00.000Z',
      }, {
        id: 25,
        kind: 'match_data_processed',
        matchId: 57,
        title: 'Match data processed',
        message: 'Player data is ready.',
        createdAt: '2026-10-08T12:50:00.000Z',
      }, {
        id: 26,
        kind: 'fantasy_points_calculated',
        matchId: 58,
        title: 'Fantasy points calculated',
        message: 'Match points are ready.',
        createdAt: '2026-10-08T13:00:00.000Z',
      }], error: null });

    await expect(getDashboardWhatsNew()).resolves.toMatchObject({
      events: [{ id: 10, title: 'Autumn Cup', matchCount: 6 }],
      gameweek: { id: 7, number: 3, matchStatuses: { scheduled: 6 } },
      updates: [
        { id: 26, matchId: 58, kind: 'fantasy_points_calculated' },
        { id: 25, matchId: 57, kind: 'match_data_processed' },
        { id: 24, matchId: 56, kind: 'match_finished' },
        { id: 23, matchId: 55, kind: 'live_match' },
        { id: 22, playerId: 41, kind: 'price_change' },
      ],
    });
    expect(mobileFantasyContextRpc).toHaveBeenCalledWith('mobile_get_dashboard_whats_new');
    expect(mobileFantasyContextRpc).toHaveBeenCalledWith('mobile_get_live_squad_match_updates');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('surfaces dashboard announcement RPC errors', async () => {
    mobileFantasyContextRpc.mockResolvedValue({
      data: null,
      error: { message: 'Authentication is required.' },
    });

    await expect(getDashboardWhatsNew()).rejects.toThrow(
      'Unable to load dashboard updates: Authentication is required.',
    );
  });

  it('rejects malformed dashboard announcement RPC data', async () => {
    mobileFantasyContextRpc.mockResolvedValue({
      data: { events: [{}], gameweek: null, updates: [] },
      error: null,
    });

    await expect(getDashboardWhatsNew()).rejects.toMatchObject({
      name: 'ApiError',
      status: 502,
    });
  });

  it('loads transfer rush data successfully via mobile_get_transfer_rush RPC', async () => {
    mobileFantasyContextRpc.mockResolvedValue({
      data: {
        gameweek: {
          id: 5,
          gameweek_number: 2,
          deadline: '2026-10-26T12:00:00Z',
          status: 'upcoming',
          is_locked: false,
          seconds_remaining: 3600,
        },
        window_minutes: 60,
        total_transfers_in_window: 12,
        transfers_per_minute: 0.2,
        top_transferred_in: [
          {
            id: 501,
            name: 'Wang Chunyu',
            in_game_name: 'Ame',
            team_name: 'Xtreme Gaming',
            team_logo_url: null,
            role: 'Carry',
            current_price: 6.0,
            transfer_count: 8,
          },
        ],
        top_transferred_out: [],
        activity_pulses: [
          {
            id: 'top-in-milestone',
            type: 'milestone',
            message: 'Surging demand: 8 managers transferred in Ame.',
            timestamp: '2026-10-25T19:00:00Z',
          },
        ],
        is_rush_active: true,
      },
      error: null,
    });

    const res = await getTransferRush(60);
    expect(res.gameweek?.gameweek_number).toBe(2);
    expect(res.top_transferred_in[0].in_game_name).toBe('Ame');
    expect(res.is_rush_active).toBe(true);
    expect(mobileFantasyContextRpc).toHaveBeenCalledWith('mobile_get_transfer_rush', {
      p_window_minutes: 60,
    });
  });

  it('rejects unexpected fantasy context shapes instead of assuming defaults', async () => {
    mockFantasyContextRpc({});

    await expect(getFantasyContext()).rejects.toMatchObject({
      name: 'ApiError',
      status: 502,
    });
  });

  it('preserves professional team details from fantasy context for planner use', async () => {
    mockFantasyContextRpc({
      fantasySeasonId: 9,
      seasonId: 2,
      hasSquad: true,
      budget: 10,
      freeTransfers: 2,
      totalPoints: 0,
      globalRank: null,
      gameweek: null,
      defaultGameweekId: null,
      availableGameweeks: [],
      chips: {
        tripleCaptainUsed: false,
        tripleCaptainGameweekId: null,
        benchBoostUsed: false,
        benchBoostGameweekId: null,
        wildcardUsed: false,
        wildcardUsedGameweekId: null,
      },
      lineup: [],
      ownedPlayers: [{
        id: 19,
        name: 'Player',
        in_game_name: null,
        primary_role: 'Carry',
        professional_teams: { id: 4, name: 'Radiant', slug: 'radiant' },
        availability_status: 'available',
        availability_reason: null,
        current_price: 8,
        last_gw_points: 0,
        recent_points: 0,
      }],
    });

    await expect(getFantasyContext()).resolves.toMatchObject({
      hasSquad: true,
      ownedPlayers: [{
        id: 19,
        professional_teams: { id: 4, name: 'Radiant', slug: 'radiant' },
      }],
    });
  });

  it('validates the authenticated gameweek schedule RPC response', async () => {
    mobileFantasyContextRpc.mockResolvedValue({ data: {
      gameweeks: [{
        id: 7,
        gameweek_number: 3,
        start_date: '2026-10-01T00:00:00.000Z',
        end_date: '2026-10-05T00:00:00.000Z',
        deadline: '2026-10-01T12:00:00.000Z',
        status: 'closed',
        match_count: 4,
        tournaments: [{ id: 8, name: 'Autumn Cup', slug: 'autumn-cup' }],
        flags: [{ id: 11, flag: 'double', team_id: 2, team_name: 'Radiant' }],
        top_scorer: {
          id: 19,
          name: 'Player One',
          in_game_name: 'One',
          primary_role: 'carry',
          profile_image_url: 'https://images.example.test/player.png',
          total_points: 18,
          matches_played: 2,
        },
        user_score: 42,
        global_average: 38.5,
      }],
    }, error: null });

    await expect(getGameweeks()).resolves.toMatchObject([{
      id: 7,
      gameweek_number: 3,
      status: 'closed',
      match_count: 4,
      tournaments: [{ id: 8, name: 'Autumn Cup' }],
      flags: [{ id: 11, flag: 'double', team_id: 2, team_name: 'Radiant' }],
      user_score: 42,
      global_average: 38.5,
      top_scorer: { id: 19, total_points: 18, matches_played: 2 },
    }]);
    expect(mobileFantasyContextRpc).toHaveBeenCalledWith('mobile_get_gameweeks');
  });

  it('loads and validates historical lineup and score data for a gameweek', async () => {
    mobileFantasyContextRpc.mockResolvedValue({
      data: {
        gameweek: { id: 7, number: 3 },
        managerScore: 42,
        globalAverage: 38.5,
        starters: [{
          id: 19,
          name: 'Player One',
          role: 'Carry',
          points: 18,
          profileImageUrl: 'https://images.example.test/player.png',
          isCaptain: true,
          isViceCaptain: false,
        }],
        bench: [],
      },
      error: null,
    });

    await expect(getGameweekHistory(7)).resolves.toMatchObject({
      gameweek: { id: 7, number: 3 },
      managerScore: 42,
      globalAverage: 38.5,
      starters: [{ id: 19, points: 18, isCaptain: true }],
      bench: [],
    });
    expect(mobileFantasyContextRpc).toHaveBeenCalledWith('mobile_get_gameweek_history', {
      p_gameweek_id: 7,
    });
  });

  it('parses player team details and upcoming scheduled fixtures for the squad planner', async () => {
    mobileFantasyContextRpc.mockResolvedValue({ data: {
      total: 1,
      matches: [{
        id: 31,
        status: 'scheduled',
        scheduled_time: new Date(Date.now() + 60_000).toISOString(),
        team_a_id: 4,
        team_b_id: 5,
        radiant_team: { name: 'Radiant' },
        dire_team: { name: 'Dire' },
        tournaments: { name: 'Autumn Cup' },
      }],
    }, error: null });

    await expect(getUpcomingTeamFixtures(4, 7)).resolves.toMatchObject([{
      id: 31,
      team_a_id: 4,
      team_b_id: 5,
      team_a: { name: 'Radiant' },
      team_b: { name: 'Dire' },
      tournament_name: 'Autumn Cup',
    }]);
    expect(mobileFantasyContextRpc).toHaveBeenCalledWith('mobile_get_matches', {
      p_status: 'scheduled',
      p_gameweek_id: 7,
      p_team_id: 4,
      p_tournament_id: null,
      p_page: 1,
      p_limit: 100,
    });
  });

  it('loads all upcoming pages when no specific gameweek is selected', async () => {
    const makeFixture = (id: number) => ({
      id,
      status: 'scheduled',
      scheduled_time: new Date(Date.now() + 60_000 * id).toISOString(),
      team_a_id: 4,
      team_b_id: 5,
      radiant_team: { name: 'Radiant' },
      dire_team: { name: 'Dire' },
      tournaments: null,
    });
    mobileFantasyContextRpc
      .mockResolvedValueOnce({
        data: { total: 101, matches: Array.from({ length: 100 }, (_, index) => makeFixture(index + 1)) },
        error: null,
      })
      .mockResolvedValueOnce({ data: { total: 101, matches: [makeFixture(101)] }, error: null });

    await expect(getUpcomingTeamFixtures(4)).resolves.toHaveLength(101);
    expect(mobileFantasyContextRpc).toHaveBeenNthCalledWith(1, 'mobile_get_matches', {
      p_status: 'scheduled',
      p_gameweek_id: null,
      p_team_id: 4,
      p_tournament_id: null,
      p_page: 1,
      p_limit: 100,
    });
    expect(mobileFantasyContextRpc).toHaveBeenNthCalledWith(2, 'mobile_get_matches', {
      p_status: 'scheduled',
      p_gameweek_id: null,
      p_team_id: 4,
      p_tournament_id: null,
      p_page: 2,
      p_limit: 100,
    });
  });

  it('keeps successful squad fixtures and identifies teams whose fixture request failed', async () => {
    mobileFantasyContextRpc
      .mockResolvedValueOnce({ data: {
        total: 1,
        matches: [{
          id: 31,
          status: 'scheduled',
          scheduled_time: new Date(Date.now() + 60_000).toISOString(),
          team_a_id: 4,
          team_b_id: 5,
          radiant_team: { name: 'Radiant' },
          dire_team: { name: 'Dire' },
          tournaments: { name: 'Autumn Cup' },
        }],
      }, error: null })
      .mockResolvedValueOnce({ data: null, error: { message: 'Fixture service unavailable.' } });

    await expect(getUpcomingFixturesForTeams([4, 5])).resolves.toMatchObject({
      fixtures: [{ id: 31, team_a_id: 4, team_b_id: 5 }],
      failedTeamIds: [5],
    });
    expect(mobileFantasyContextRpc).toHaveBeenCalledTimes(2);
  });

  it('calculates fixture difficulty from the latest completed team results', async () => {
    mobileFantasyContextRpc.mockResolvedValue({ data: {
      matches: Array.from({ length: 5 }, (_, index) => ({
        team_a_id: 8,
        team_b_id: 9,
        winner_team_id: index < 3 ? 9 : 8,
        scheduled_at: new Date(Date.now() - index * 60_000).toISOString(),
      })),
    }, error: null });

    await expect(getFixtureDifficultyForTeams([9])).resolves.toEqual({
      9: {
        games: 5,
        wins: 3,
        losses: 2,
        winRate: 60,
        rating: 4,
        label: 'Hard',
      },
    });
    expect(mobileFantasyContextRpc).toHaveBeenCalledWith('mobile_get_matches', {
      p_status: 'completed',
      p_gameweek_id: null,
      p_team_id: 9,
      p_tournament_id: null,
      p_search: null,
      p_page: 1,
      p_limit: 10,
    });
  });

  it('returns unknown fixture difficulty when recent history is too small', async () => {
    mobileFantasyContextRpc.mockResolvedValue({ data: {
      matches: [{
        team_a_id: 8,
        team_b_id: 9,
        winner_team_id: 8,
        scheduled_at: new Date().toISOString(),
      }],
    }, error: null });

    await expect(getFixtureDifficultyForTeams([9])).resolves.toEqual({
      9: {
        games: 1,
        wins: 0,
        losses: 0,
        winRate: null,
        rating: null,
        label: 'Unknown',
      },
    });
  });

  it('queries and validates the authenticated player directory RPC contract', async () => {
    mobileFantasyContextRpc.mockResolvedValue({ data: {
      data: [{
        id: 41,
        name: 'Player Name',
        in_game_name: 'PlayerTag',
        primary_role: 'Carry',
        availability_status: 'available',
        current_price: 9.5,
        gameweek_points: 12,
        recent_points: 8.4,
        profile_image_url: 'https://images.example.test/player.png',
        professional_teams: { name: 'Radiant' },
      }],
      total: 38,
      limit: 20,
      offset: 0,
    }, error: null });

    await expect(getPlayers({
      search: 'Tag',
      role: 'Carry',
      teamId: 4,
      availableOnly: true,
      offset: 0,
      limit: 20,
    })).resolves.toMatchObject({
      total: 38,
      players: [{
        id: 41,
        in_game_name: 'PlayerTag',
        current_price: 9.5,
        team_name: 'Radiant',
        profile_image_url: 'https://images.example.test/player.png',
      }],
    });
    expect(mobileFantasyContextRpc).toHaveBeenCalledWith('mobile_get_players', {
      p_search: 'Tag',
      p_role: 'Carry',
      p_team_id: 4,
      p_available_only: true,
      p_offset: 0,
      p_limit: 20,
    });
  });

  it('loads and validates professional team filter options', async () => {
    mobileFantasyContextRpc.mockResolvedValue({ data: {
      teams: [{ id: 4, name: 'Radiant', logo_url: 'https://images.example.test/radiant.png' }],
    }, error: null });

    await expect(getProfessionalTeams()).resolves.toEqual([{
      id: 4,
      name: 'Radiant',
      logo_url: 'https://images.example.test/radiant.png',
    }]);
    expect(mobileFantasyContextRpc).toHaveBeenCalledWith('mobile_get_professional_teams');
  });

  it('validates player detail and recent performance from the authenticated RPC', async () => {
    mobileFantasyContextRpc.mockResolvedValue({ data: {
      player: {
        id: 41,
        name: 'Player Name',
        in_game_name: 'PlayerTag',
        primary_role: 'Carry',
        availability_status: 'available',
        availability_reason: null,
        current_price: 9.5,
        gameweek_points: 12,
        last_gw_points: 12,
        recent_points: 8.4,
        country: 'SE',
        ownership_percentage: 14.2,
        total_season_points: 104.5,
        professional_teams: { id: 3, name: 'Radiant', slug: 'radiant' },
        performances: [{
          id: 501,
          gameweek_id: 7,
          gameweek_number: 5,
          kills: 8,
          deaths: 2,
          assists: 11,
          gold_per_minute: 620,
          experience_per_minute: 710,
          last_hits: 355,
          denies: 12,
          hero_damage: 24567,
          building_damage: 4832,
          healing: 1275,
          wards_placed: 8,
          wards_destroyed: 3,
          tower_participation: 2,
          roshan_participation: 1,
          price: 9.5,
          fantasy_points_breakdown: { total_points: 12 },
          score_breakdown: {
            combat: 3,
            economy: 2,
            objective: 1,
            teamfight: 2,
            win: 1,
            series: 1,
            performance: 1,
            consistency: 1,
            penalty: 0,
            total: 12,
          },
        }, {
          id: 500,
          gameweek_id: 6,
          gameweek_number: 4,
          kills: 5,
          deaths: 3,
          assists: 8,
          price: 8.5,
          fantasy_points_breakdown: { total_points: 7 },
        }],
      },
    }, error: null });

    await expect(getPlayerDetail(41)).resolves.toMatchObject({
      id: 41,
      team_name: 'Radiant',
      total_season_points: 104.5,
      performances: [
        {
          gameweek_id: 7,
          gameweek_number: 5,
          kills: 8,
          deaths: 2,
          assists: 11,
          gold_per_minute: 620,
          experience_per_minute: 710,
          last_hits: 355,
          denies: 12,
          hero_damage: 24567,
          building_damage: 4832,
          healing: 1275,
          wards_placed: 8,
          wards_destroyed: 3,
          tower_participation: 2,
          roshan_participation: 1,
          total_points: 12,
          price: 9.5,
          score_breakdown: {
            combat: 3,
            economy: 2,
            objective: 1,
            teamfight: 2,
            win: 1,
            series: 1,
            performance: 1,
            consistency: 1,
            penalty: 0,
            total: 12,
          },
        },
        { gameweek_id: 6, gameweek_number: 4, kills: 5, deaths: 3, assists: 8, total_points: 7, price: 8.5 },
      ],
      analytics: {
        matches: 2,
        averagePoints: 9.5,
        latestPoints: 12,
        latestPrice: 9.5,
        priceChange: 1,
        form: [7, 12],
        historicalFormEstimate: 9.5,
        bestPoints: 12,
      },
    });
    expect(mobileFantasyContextRpc).toHaveBeenCalledWith('mobile_get_player_detail', {
      p_player_id: 41,
    });
  });

  it('does not substitute the current price when a performance gameweek has no price snapshot', async () => {
    mobileFantasyContextRpc.mockResolvedValue({ data: {
      player: {
        id: 42,
        name: 'Price Gap Player',
        in_game_name: 'PriceGap',
        primary_role: 'Mid',
        current_price: 10,
        gameweek_points: 15,
        recent_points: 15,
        professional_teams: null,
        ownership_percentage: 5,
        total_season_points: 22,
        last_gw_points: 15,
        performances: [{
          id: 502,
          gameweek_id: 8,
          gameweek_number: 6,
          kills: 3,
          deaths: 4,
          assists: 10,
          price: null,
          fantasy_points_breakdown: { total_points: 15 },
        }, {
          id: 501,
          gameweek_id: 7,
          gameweek_number: 5,
          kills: 2,
          deaths: 1,
          assists: 5,
          price: 8.5,
          fantasy_points_breakdown: { total_points: 7 },
        }],
      },
    }, error: null });

    await expect(getPlayerDetail(42)).resolves.toMatchObject({
      analytics: {
        latestPrice: 8.5,
        priceChange: 0,
        form: [7, 15],
      },
    });
  });

  it('aggregates every score category across performances in the latest gameweek', () => {
    const categoryBreakdown = {
      combat: 2,
      economy: 1,
      objective: 0,
      teamfight: 1,
      win: 0,
      series: 0,
      performance: 0.5,
      consistency: 0,
      penalty: -1,
      total: 3.5,
    };
    const secondBreakdown = {
      combat: 1,
      economy: 0,
      objective: 2,
      teamfight: 0,
      win: 1,
      series: 0,
      performance: 0,
      consistency: 0,
      penalty: 0,
      total: 4,
    };

    expect(aggregateLatestGameweekScoreBreakdown([
      {
        id: 1, gameweek_id: 8, gameweek_number: 6, kills: 1, deaths: 2, assists: 3, total_points: 3.5, price: null,
        score_breakdown: categoryBreakdown,
      },
      {
        id: 2, gameweek_id: 8, gameweek_number: 6, kills: 2, deaths: 1, assists: 4, total_points: 4, price: null,
        score_breakdown: secondBreakdown,
      },
      {
        id: 3, gameweek_id: 7, gameweek_number: 5, kills: 2, deaths: 1, assists: 4, total_points: 4, price: null,
        score_breakdown: secondBreakdown,
      },
    ])).toEqual({
      gameweekId: 8,
      breakdown: {
        combat: 3,
        economy: 1,
        objective: 2,
        teamfight: 1,
        win: 1,
        series: 0,
        performance: 0.5,
        consistency: 0,
        penalty: -1,
        total: 7.5,
      },
    });
  });

  it('normalizes player comparison IDs to unique positive IDs and caps the selection at four', () => {
    expect(normalizePlayerComparisonIds('4,4,2,-1,5,7,8,9,invalid')).toEqual([4, 2, 5, 7]);
  });

  it('loads and filters match results through the authenticated RPC', async () => {
    mobileFantasyContextRpc.mockResolvedValue({ data: {
      matches: [{
        id: 81,
        status: 'scheduled',
        scheduled_at: new Date(Date.now() + 60_000).toISOString(),
        gameweek_id: 7,
        match_number: 1,
        best_of: 3,
        radiant_team_id: 4,
        dire_team_id: 5,
        player_ids: [41, 52],
        radiant_team: { name: 'Radiant', tag: 'RAD' },
        dire_team: { name: 'Dire', tag: 'DIR' },
        tournaments: { id: 9, name: 'Autumn Cup', tier: 'Tier 1' },
      }],
      total: 1,
      page: 1,
      limit: 24,
      counts: { all: 1, live: 0, upcoming: 1, completed: 0 },
    }, error: null });

    await expect(getMatches('upcoming')).resolves.toMatchObject([{
      id: 81,
      status: 'scheduled',
      player_ids: [41, 52],
      radiant_team: { name: 'Radiant' },
      tournament: { id: 9, name: 'Autumn Cup' },
    }]);
    expect(mobileFantasyContextRpc).toHaveBeenCalledWith('mobile_get_matches', {
      p_status: 'scheduled',
      p_gameweek_id: null,
      p_team_id: null,
      p_tournament_id: null,
      p_search: null,
      p_page: 1,
      p_limit: 100,
    });
  });

  it('filters match pages remotely and normalizes status and team tags', async () => {
    mobileFantasyContextRpc.mockResolvedValue({ data: {
      matches: [{
        id: 82,
        series_id: 9,
        status: 'live',
        scheduled_at: '2026-10-07T10:00:00.000Z',
        duration_seconds: 2100,
        gameweek_id: 7,
        match_number: 1,
        best_of: 3,
        radiant_team_id: 4,
        dire_team_id: 5,
        player_ids: [41],
        radiant_team: { name: 'Team Liquid', tag: 'TEAM' },
        dire_team: { name: 'T1', tag: 'wrong' },
        tournaments: { id: 9, name: 'Autumn Cup', tier: 'Tier 1' },
        series_matches: [{
          id: 82,
          series_id: 9,
          status: 'live',
          scheduled_at: '2026-10-07T10:00:00.000Z',
          duration_seconds: 2100,
          gameweek_id: 7,
          match_number: 1,
          best_of: 3,
          radiant_team_id: 4,
          dire_team_id: 5,
          player_ids: [41],
          radiant_team: { name: 'Team Liquid', tag: 'TEAM' },
          dire_team: { name: 'T1', tag: 'wrong' },
          tournaments: { id: 9, name: 'Autumn Cup', tier: 'Tier 1' },
        }, {
          id: 83,
          series_id: 9,
          status: 'scheduled',
          scheduled_at: '2026-10-07T12:00:00.000Z',
          duration_seconds: null,
          gameweek_id: 7,
          match_number: 2,
          best_of: 3,
          radiant_team_id: 5,
          dire_team_id: 4,
          player_ids: [],
          radiant_team: { name: 'T1', tag: 'T1' },
          dire_team: { name: 'Team Liquid', tag: 'TL' },
          tournaments: { id: 9, name: 'Autumn Cup', tier: 'Tier 1' },
        }],
      }],
      total: 23,
      page: 2,
      limit: 12,
      counts: { all: 23, live: 2, upcoming: 9, completed: 12 },
    }, error: null });

    await expect(getMatchesPage({
      status: 'live',
      search: '  liquid  ',
      tournamentId: 9,
      page: 2,
      limit: 12,
    })).resolves.toMatchObject({
      total: 23,
      page: 2,
      counts: { all: 23, live: 2, upcoming: 9, completed: 12 },
      matches: [{
        status: 'live',
        series_id: 9,
        duration_seconds: 2100,
        player_ids: [41],
        series_matches: [
          { id: 82, match_number: 1, player_ids: [41] },
          { id: 83, match_number: 2, player_ids: [] },
        ],
        radiant_team: { name: 'Team Liquid', tag: 'TL' },
        dire_team: { name: 'T1', tag: 'T1' },
      }],
    });
    expect(mobileFantasyContextRpc).toHaveBeenCalledWith('mobile_get_matches', {
      p_status: 'in_progress',
      p_gameweek_id: null,
      p_team_id: null,
      p_tournament_id: 9,
      p_search: 'liquid',
      p_page: 2,
      p_limit: 12,
    });
  });

  it('validates match detail player statistics and fantasy points from the RPC', async () => {
    getSession.mockResolvedValue({ data: { session: null }, error: null });
    mobileFantasyContextRpc.mockResolvedValue({ data: {
      match: {
        id: 81,
        series_id: 9,
        status: 'completed',
        scheduled_at: '2026-10-07T10:00:00.000Z',
        duration_seconds: 1800,
        gameweek_id: 7,
        match_number: 1,
        best_of: 3,
        radiant_team_id: 4,
        dire_team_id: 5,
        radiant_team: { name: 'Radiant', tag: 'RAD' },
        dire_team: { name: 'Dire', tag: 'DIR' },
        tournaments: { id: 9, name: 'Autumn Cup', tier: 'Tier 1' },
      },
      playerStats: [{
        id: 501,
        player_id: 41,
        series_player_key: 'steam-account:41',
        team_id: 4,
        hero_name: 'Crystal Maiden',
        kills: 3,
        deaths: 1,
        assists: 15,
        gold_per_minute: 321,
        professional_players: { id: 41, name: 'Player Name', in_game_name: 'PlayerTag' },
      }],
      fantasyBreakdown: [{
        player_id: 41,
        total_points: 12.5,
        combat_points: 4.2,
        economy_points: 3.1,
      }],
      seriesMatches: [{
        id: 81,
        series_id: 9,
        status: 'completed',
        scheduled_at: '2026-10-07T10:00:00.000Z',
        duration_seconds: 1800,
        gameweek_id: 7,
        match_number: 1,
        best_of: 3,
        radiant_team_id: 4,
        dire_team_id: 5,
        player_ids: [41],
        radiant_team: { name: 'Radiant', tag: 'RAD' },
        dire_team: { name: 'Dire', tag: 'DIR' },
        tournaments: { id: 9, name: 'Autumn Cup', tier: 'Tier 1' },
      }],
    }, error: null });

    await expect(getMatchDetails(81)).resolves.toMatchObject({
      match: { id: 81, series_id: 9, duration_seconds: 1800, status: 'completed' },
      seriesMatches: [{ id: 81, match_number: 1, player_ids: [41] }],
      playerStats: [{
        id: 501,
        player_id: 41,
        series_player_key: 'steam-account:41',
        hero_name: 'Crystal Maiden',
        kills: 3,
        assists: 15,
      }],
      fantasyBreakdown: [{
        player_id: 41,
        total_points: 12.5,
        combat_points: 4.2,
        economy_points: 3.1,
      }],
    });
    expect(mobileFantasyContextRpc).toHaveBeenCalledWith('mobile_get_match_details', {
      p_match_id: 81,
    });
  });

  it('rejects malformed match player statistics rather than silently ignoring them', async () => {
    mobileFantasyContextRpc.mockResolvedValue({ data: {
      match: {
        id: 81,
        status: 'completed',
        scheduled_at: '2026-10-07T10:00:00.000Z',
        gameweek_id: 7,
        match_number: 1,
        best_of: 3,
        radiant_team_id: 4,
        dire_team_id: 5,
        radiant_team: null,
        dire_team: null,
        tournaments: null,
      },
      playerStats: [{ id: 501, player_id: 'invalid', team_id: 4, kills: 2, deaths: 1, assists: 3 }],
      fantasyBreakdown: [],
    }, error: null });

    await expect(getMatchDetails(81)).rejects.toMatchObject({ name: 'ApiError', status: 502 });
  });

  it('rejects malformed match participant IDs from the paged RPC', async () => {
    mobileFantasyContextRpc.mockResolvedValue({ data: {
      matches: [{
        id: 82,
        status: 'live',
        scheduled_at: '2026-10-07T10:00:00.000Z',
        gameweek_id: 7,
        match_number: 1,
        best_of: 3,
        radiant_team_id: 4,
        dire_team_id: 5,
        player_ids: ['invalid'],
        radiant_team: null,
        dire_team: null,
        tournaments: null,
      }],
      total: 1,
      page: 1,
      limit: 24,
      counts: { all: 1, live: 1, upcoming: 0, completed: 0 },
    }, error: null });

    await expect(getMatchesPage()).rejects.toMatchObject({ name: 'ApiError', status: 502 });
  });

  it('validates the tournament directory RPC response', async () => {
    mobileFantasyContextRpc.mockResolvedValue({ data: {
      tournaments: [{
        id: 9,
        name: 'Autumn Cup',
        slug: 'autumn-cup',
        status: 'eligible',
        tier: 'Tier 1',
        start_date: '2026-10-01T00:00:00.000Z',
        end_date: '2026-10-10T00:00:00.000Z',
        eligible: true,
        series_count: 4,
        participating_teams: [{ id: 4, name: 'Radiant' }],
      }],
    }, error: null });

    await expect(getTournaments()).resolves.toMatchObject([{
      id: 9,
      name: 'Autumn Cup',
      eligible: true,
      participating_teams: [{ id: 4, name: 'Radiant' }],
    }]);
    expect(mobileFantasyContextRpc).toHaveBeenCalledWith('mobile_get_tournaments');
  });

  it('validates tournament detail data and its enriched schedule from the RPC', async () => {
    mobileFantasyContextRpc.mockResolvedValue({ data: {
      tournament: { id: 9, name: 'Autumn Cup', tier: 'Tier 1' },
      matches: [{
        id: 81,
        series_id: 12,
        status: 'scheduled',
        scheduled_at: '2026-10-07T10:00:00.000Z',
        gameweek_id: 7,
        match_number: 1,
        best_of: 3,
        radiant_team_id: 4,
        dire_team_id: 5,
        radiant_team: { name: 'Radiant', tag: 'RADI' },
        dire_team: { name: 'Dire', tag: 'DIRE' },
        tournaments: { id: 9, name: 'Autumn Cup', tier: 'Tier 1' },
      }],
    }, error: null });

    await expect(getTournamentDetails(9)).resolves.toMatchObject({
      tournament: { id: 9, name: 'Autumn Cup', tier: 'Tier 1' },
      matches: [{ id: 81, series_id: 12, radiant_team: { name: 'Radiant' }, gameweek_id: 7 }],
    });
    expect(mobileFantasyContextRpc).toHaveBeenCalledWith('mobile_get_tournament_details', {
      p_tournament_id: 9,
    });
  });

  it('loads and validates league standings and head-to-head fixtures', async () => {
    mobileFantasyContextRpc.mockResolvedValue({ data: {
      leagues: [{
        id: 21,
        name: 'Weekend League',
        type: 'h2h',
        privacyLevel: 'private',
        description: 'Friends league',
        maxParticipants: 10,
        currentParticipants: 2,
        inviteCode: 'WEE-1234',
        status: 'active',
        createdAt: '2026-10-01T00:00:00.000Z',
        standings: [{
          userId: 'manager-1',
          manager: 'Manager One',
          points: 84,
          gwPoints: 12,
          rank: 1,
          wins: 3,
          losses: 1,
          draws: 0,
        }],
        fixtures: [{
          id: 31,
          gameweekId: 5,
          home: 'Manager One',
          away: 'Manager Two',
          homePoints: 12,
          awayPoints: 8,
          winnerId: 7,
          isBye: false,
        }],
      }],
    }, error: null });

    await expect(getLeagues()).resolves.toMatchObject([{
      id: 21,
      type: 'h2h',
      standings: [{ userId: 'manager-1', gameweekPoints: 12, wins: 3, leaguePoints: 9 }],
      fixtures: [{ gameweekId: 5, homePoints: 12, awayPoints: 8 }],
    }]);
    expect(mobileFantasyContextRpc).toHaveBeenCalledWith('mobile_get_leagues');
  });

  it('orders standings by stored rank and keeps equal H2H ranks independent of fantasy totals', () => {
    const standings = [
      {
        userId: 'manager-z',
        manager: 'Zeta',
        username: null,
        displayName: null,
        avatarUrl: null,
        bio: null,
        points: 240,
        gameweekPoints: 10,
        rank: 1,
        wins: 2,
        losses: 0,
        draws: 0,
        leaguePoints: 6,
      },
      {
        userId: 'manager-a',
        manager: 'Alpha',
        username: null,
        displayName: null,
        avatarUrl: null,
        bio: null,
        points: 120,
        gameweekPoints: 8,
        rank: 1,
        wins: 2,
        losses: 0,
        draws: 0,
        leaguePoints: 6,
      },
      {
        userId: 'manager-b',
        manager: 'Beta',
        username: null,
        displayName: null,
        avatarUrl: null,
        bio: null,
        points: 300,
        gameweekPoints: 12,
        rank: 2,
        wins: 1,
        losses: 1,
        draws: 0,
        leaguePoints: 3,
      },
    ];

    expect(sortLeagueStandings(standings, 'h2h').map(({ manager }) => manager)).toEqual([
      'Alpha',
      'Zeta',
      'Beta',
    ]);
  });

  it('loads and validates the authenticated league activity feed', async () => {
    mobileFantasyContextRpc.mockResolvedValue({ data: {
      activities: [{
        id: 1,
        type: 'transfer',
        createdAt: '2026-10-18T12:00:00Z',
        actorUserId: '4c4fc28e-2b47-41e9-a8f7-c2e85a4ba5af',
        manager: 'Manager One',
        gameweekNumber: 4,
        fromRank: null,
        toRank: null,
        playersIn: ['Player In'],
        playersOut: ['Player Out'],
        captain: null,
        viceCaptain: null,
      }],
    }, error: null });

    await expect(getLeagueActivity(21)).resolves.toMatchObject([{
      id: 1,
      type: 'transfer',
      actorUserId: '4c4fc28e-2b47-41e9-a8f7-c2e85a4ba5af',
      manager: 'Manager One',
      playersIn: ['Player In'],
      playersOut: ['Player Out'],
    }]);
    expect(mobileFantasyContextRpc).toHaveBeenCalledWith('mobile_get_league_activity', {
      p_league_id: 21,
      p_limit: 50,
    });
  });

  it('rejects malformed league activity responses', async () => {
    mobileFantasyContextRpc.mockResolvedValue({ data: { activities: [{ id: 'invalid' }] }, error: null });

    await expect(getLeagueActivity(21)).rejects.toThrow('League activity entry was returned in an unexpected format.');
  });

  it('requires an actor user ID in league activity entries', async () => {
    mobileFantasyContextRpc.mockResolvedValue({ data: {
      activities: [{
        id: 1,
        type: 'rank_change',
        createdAt: '2026-10-18T12:00:00Z',
        manager: 'Manager One',
        gameweekNumber: 4,
        fromRank: 8,
        toRank: 5,
        playersIn: [],
        playersOut: [],
        captain: null,
        viceCaptain: null,
      }],
    }, error: null });

    await expect(getLeagueActivity(21)).rejects.toThrow('League activity entry was returned in an unexpected format.');
  });

  it('selects the newest rank activity for the matching manager ID', () => {
    const newest = {
      id: 2,
      type: 'rank_change' as const,
      createdAt: '2026-10-19T12:00:00Z',
      actorUserId: 'manager-1',
      manager: 'Same Display Name',
      gameweekNumber: 5,
      fromRank: 8,
      toRank: 4,
      playersIn: [],
      playersOut: [],
      captain: null,
      viceCaptain: null,
    };
    const older = {
      ...newest,
      id: 1,
      createdAt: '2026-10-18T12:00:00Z',
      fromRank: 10,
      toRank: 8,
    };
    const otherManager = { ...newest, id: 3, actorUserId: 'manager-2' };

    expect(getLatestRankChangeForUser([older, otherManager, newest], 'manager-1')).toEqual(newest);
    expect(getLatestRankChangeForUser([newest], 'manager-3')).toBeNull();
  });

  it('creates and joins leagues through authenticated RPCs', async () => {
    mobileFantasyContextRpc
      .mockResolvedValueOnce({ data: {
        data: { id: 21, name: 'Weekend League' },
        message: 'League created successfully.',
      }, error: null })
      .mockResolvedValueOnce({ data: {
        data: { id: 22, name: 'Open League' },
        message: 'Joined Open League successfully.',
      }, error: null });

    await expect(createLeague({
      name: 'Weekend League',
      description: 'Friends league',
      type: 'h2h',
      privacyLevel: 'private',
      maxParticipants: 10,
    })).resolves.toMatchObject({ id: 21, name: 'Weekend League' });
    await expect(joinLeague('abc-1234')).resolves.toMatchObject({ id: 22, name: 'Open League' });

    expect(mobileFantasyContextRpc).toHaveBeenNthCalledWith(1, 'mobile_create_league', {
      p_name: 'Weekend League',
      p_description: 'Friends league',
      p_type: 'h2h',
      p_privacy_level: 'private',
      p_max_participants: 10,
    });
    expect(mobileFantasyContextRpc).toHaveBeenNthCalledWith(2, 'mobile_join_league', {
      p_invite_code: 'ABC-1234',
    });
  });

  it('loads paginated overall or gameweek leaderboard data from the authenticated RPC', async () => {
    mobileFantasyContextRpc.mockResolvedValue({ data: {
      leaderboard: [{
        id: 88,
        rank: 3,
        previous_rank: 4,
        total_points: 112,
        gameweek_points: 14,
        is_pinned: true,
        fantasy_teams: {
          id: 19,
          name: 'Team Radiant',
          user_id: 'manager-19',
          profiles: {
            username: 'radiant',
            display_name: 'Radiant Manager',
            avatar_url: null,
            bio: null,
            country_code: 'GB',
          },
        },
      }],
      lastRecalculatedAt: '2026-10-07T10:00:00.000Z',
      pagination: { page: 2, limit: 50, total: 72 },
      topGameweekScorer: { fantasySeasonId: 19, manager: 'Radiant Manager', points: 14 },
      currentUserEntry: null,
    }, error: null });

    await expect(getLeaderboard({ page: 2, gameweekId: 7, countryCode: 'GB' })).resolves.toMatchObject({
      page: 2,
      limit: 50,
      total: 72,
      entries: [{
        rank: 3,
        previousRank: 4,
        isPinned: true,
        totalPoints: 112,
        fantasyTeam: {
          name: 'Team Radiant',
          userId: 'manager-19',
          managerName: 'Radiant Manager',
          countryCode: 'GB',
        },
      }],
      topGameweekScorer: { fantasySeasonId: 19, manager: 'Radiant Manager', points: 14 },
    });
    expect(mobileFantasyContextRpc).toHaveBeenCalledWith('mobile_get_leaderboard_v3', {
      p_page: 2,
      p_gameweek_id: 7,
      p_country_code: 'GB',
    });
  });

  it('loads and validates available leaderboard countries from the authenticated RPC', async () => {
    mobileFantasyContextRpc.mockResolvedValue({
      data: { countries: [{ code: 'GB' }, { code: 'US' }] },
      error: null,
    });

    await expect(getLeaderboardCountries()).resolves.toEqual(['GB', 'US']);
    expect(mobileFantasyContextRpc).toHaveBeenCalledWith('mobile_get_leaderboard_countries');
  });

  it('accepts legacy leaderboard profile objects without optional mobile profile fields', async () => {
    mobileFantasyContextRpc.mockResolvedValue({
      data: {
        leaderboard: [{
          id: 8,
          rank: 1,
          previous_rank: null,
          total_points: 100,
          gameweek_points: 20,
          is_pinned: false,
          fantasy_teams: {
            id: 12,
            name: 'Team One',
            user_id: 'manager-12',
            profiles: { username: 'managerone', display_name: 'Manager One', country: 'GB' },
          },
        }],
        lastRecalculatedAt: null,
        pagination: { page: 1, limit: 50, total: 1 },
        topGameweekScorer: null,
        currentUserEntry: null,
      },
      error: null,
    });

    await expect(getLeaderboard({ page: 1, gameweekId: null })).resolves.toMatchObject({
      entries: [{
        fantasyTeam: {
          managerName: 'Manager One',
          avatarUrl: null,
          bio: null,
          countryCode: 'GB',
        },
      }],
    });
  });

  it('validates manager analytics and leaderboard-related trends from the authenticated RPC', async () => {
    mobileFantasyContextRpc.mockResolvedValue({ data: {
      user: { totalPoints: 151, globalRank: 28, budget: 12.5, squadValue: 87.5, freeTransfers: 2 },
      trend: [{ gameweekId: 3, userScore: 48, globalAverage: 41.2, rank: 42 }],
      roleBreakdown: [{ role: 'Carry', points: 34.5 }],
      captainEfficiency: { captainPoints: 16, idealCapPoints: 20, efficiency: 80 },
      market: [{ playerName: 'Carry Player', team: 'Radiant', role: 'Carry', ownership: 12, price: 8, roi: 15 }],
      dreamTeam: [{ playerName: 'Carry Player', team: 'Radiant', role: 'Carry', points: 18 }],
      valueForMoney: [{ playerName: 'Carry Player', team: 'Radiant', role: 'Carry', points: 18, ownership: 12, price: 8, roi: 15 }],
    }, error: null });

    await expect(getAnalytics()).resolves.toMatchObject({
      user: { totalPoints: 151, globalRank: 28 },
      trend: [{ gameweekId: 3, userScore: 48, rank: 42 }],
      captainEfficiency: { efficiency: 80 },
      dreamTeam: [{ playerName: 'Carry Player', points: 18 }],
    });
    expect(mobileFantasyContextRpc).toHaveBeenCalledWith('mobile_get_analytics');
  });

  it('validates finished season recap data and optional statistics from the authenticated RPC', async () => {
    mobileFantasyContextRpc.mockResolvedValue({ data: {
      recaps: [{
        seasonId: 2,
        fantasySeasonId: 19,
        seasonName: 'Autumn Season',
        startDate: '2026-08-01T00:00:00.000Z',
        endDate: '2026-10-01T00:00:00.000Z',
        totalPoints: 318.5,
        finalGlobalRank: 25,
        bestGameweek: { gameweek: 4, points: 62 },
        rankProgression: { startingRank: 80, finalRank: 25 },
        topPlayer: { name: 'Carry Player', points: 89 },
        transferCount: 7,
        bestLeagueRank: 2,
      }],
    }, error: null });

    await expect(getSeasonRecaps()).resolves.toMatchObject([{
      seasonName: 'Autumn Season',
      totalPoints: 318.5,
      finalGlobalRank: 25,
      bestGameweek: { gameweek: 4, points: 62 },
      transferCount: 7,
    }]);
    expect(mobileFantasyContextRpc).toHaveBeenCalledWith('mobile_get_season_recaps');
  });

  it('loads and updates account-persisted Season Recap sharing consent', async () => {
    mobileFantasyContextRpc
      .mockResolvedValueOnce({ data: false, error: null })
      .mockResolvedValueOnce({ data: true, error: null });

    await expect(getSeasonRecapSharingConsent()).resolves.toBe(false);
    await expect(updateSeasonRecapSharingConsent(true)).resolves.toBe(true);
    expect(mobileFantasyContextRpc).toHaveBeenNthCalledWith(
      1,
      'mobile_get_season_recap_sharing_consent',
    );
    expect(mobileFantasyContextRpc).toHaveBeenNthCalledWith(
      2,
      'mobile_set_season_recap_sharing_consent',
      { p_enabled: true },
    );
  });

  it('loads manager notifications and unread count by category', async () => {
    mobileFantasyContextRpc.mockResolvedValueOnce({
      data: {
        notifications: [{
          id: 91,
          type: 'league_result',
          title: 'League result',
          message: 'Your league standings changed.',
          is_read: false,
          created_at: '2026-10-07T10:00:00.000Z',
          metadata: { league_id: 21 },
        }],
        unreadCount: 4,
        nextCursor: null,
      },
      error: null,
    });

    await expect(getNotifications('league')).resolves.toMatchObject({
      unreadCount: 4,
      notifications: [{ id: 91, type: 'league_result', is_read: false, metadata: { league_id: 21 } }],
    });
    expect(mobileFantasyContextRpc).toHaveBeenCalledWith('mobile_get_notifications', {
      p_category: 'league',
      p_limit: 30,
      p_cursor_created_at: null,
      p_cursor_id: null,
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('supports a bounded notification preview', async () => {
    mobileFantasyContextRpc.mockResolvedValueOnce({
      data: { notifications: [], unreadCount: 0, nextCursor: null },
      error: null,
    });

    await expect(getNotifications('all', 5)).resolves.toEqual({
      notifications: [],
      unreadCount: 0,
      nextCursor: null,
    });
    expect(mobileFantasyContextRpc).toHaveBeenCalledWith('mobile_get_notifications', {
      p_category: 'all',
      p_limit: 5,
      p_cursor_created_at: null,
      p_cursor_id: null,
    });
  });

  it('loads live squad alerts from the Live notification category', async () => {
    mobileFantasyContextRpc.mockResolvedValueOnce({
      data: {
        notifications: [{
          id: 93,
          type: 'live_squad_match',
          title: 'Your squad is in a live match',
          message: 'Carry is playing in a live match.',
          is_read: false,
          created_at: '2026-10-07T10:00:00.000Z',
          metadata: { match_id: 177 },
        }],
        unreadCount: 1,
        nextCursor: null,
      },
      error: null,
    });

    await expect(getNotifications('live')).resolves.toMatchObject({
      notifications: [{ id: 93, type: 'live_squad_match', metadata: { match_id: 177 } }],
      unreadCount: 1,
    });
    expect(mobileFantasyContextRpc).toHaveBeenCalledWith('mobile_get_notifications', {
      p_category: 'live',
      p_limit: 30,
      p_cursor_created_at: null,
      p_cursor_id: null,
    });
  });

  it('filters league invitations into the League category on mobile', () => {
    const invitation = {
      id: 92,
      type: 'league_invite',
      title: 'League invitation',
      message: 'A manager joined your league.',
      is_read: false,
      created_at: '2026-10-07T10:00:00.000Z',
      metadata: { league_id: 21 },
    };

    expect(notificationCategoryForType(invitation.type)).toBe('league');
    expect(matchesNotificationCategory(invitation, 'league')).toBe(true);
    expect(matchesNotificationCategory(invitation, 'unread')).toBe(true);
    expect(matchesNotificationCategory(invitation, 'scoring')).toBe(false);
  });

  it('filters live squad match alerts and routes them to the matching mobile match', () => {
    const liveAlert = {
      id: 93,
      type: 'live_squad_match',
      title: 'Your squad is in a live match',
      message: 'Carry is playing in a live match.',
      is_read: false,
      created_at: '2026-10-07T10:00:00.000Z',
      metadata: { match_id: 55, player_ids: [501], player_names: ['Carry'] },
    };

    expect(notificationCategoryForType(liveAlert.type)).toBe('live');
    expect(matchesNotificationCategory(liveAlert, 'live')).toBe(true);
    expect(matchesNotificationCategory(liveAlert, 'league')).toBe(false);
    expect(notificationActionFor(liveAlert)).toEqual({
      label: 'View match',
      href: { pathname: '/match/[id]', params: { id: '55' } },
    });
  });

  it('fetches notification pages with a stable server-side cursor', async () => {
    mobileFantasyContextRpc.mockResolvedValueOnce({
      data: {
        notifications: [],
        unreadCount: 2,
        nextCursor: { createdAt: '2026-10-07T10:00:00', id: 91 },
      },
      error: null,
    });

    await expect(getNotifications('scoring', 30, {
      createdAt: '2026-10-08T10:00:00',
      id: 95,
    })).resolves.toMatchObject({
      unreadCount: 2,
      nextCursor: { createdAt: '2026-10-07T10:00:00', id: 91 },
    });
    expect(mobileFantasyContextRpc).toHaveBeenCalledWith('mobile_get_notifications', {
      p_category: 'scoring',
      p_limit: 30,
      p_cursor_created_at: '2026-10-08T10:00:00',
      p_cursor_id: 95,
    });
  });

  it('routes issue report status notifications to the matching report without adding a non-web category', () => {
    const issueUpdate = {
      id: 95,
      type: 'issue_report_status',
      title: 'Issue report updated',
      message: 'Your report has been resolved.',
      is_read: false,
      created_at: '2026-10-26T10:00:00.000Z',
      metadata: { issue_report_id: 42 },
    };

    expect(notificationCategoryForType(issueUpdate.type)).toBeNull();
    expect(notificationActionFor(issueUpdate)).toEqual({
      label: 'View issue report',
      href: { pathname: '/report-issue', params: { reportId: '42' } },
    });
  });

  it('opens the issue reports screen when a status alert has no valid report ID', () => {
    expect(notificationActionFor({
      id: 96,
      type: 'issue_report_status',
      title: 'Issue report updated',
      message: 'Your report status changed.',
      is_read: false,
      created_at: '2026-10-26T10:00:00.000Z',
      metadata: { issue_report_id: '../admin' },
    })).toEqual({ label: 'View issue reports', href: '/report-issue' });
  });

  it('routes notification actions to the associated player or league when metadata IDs are valid', () => {
    const base = {
      id: 93,
      title: 'Update',
      message: 'Notification message',
      is_read: false,
      created_at: '2026-10-07T10:00:00.000Z',
      metadata: null as Record<string, unknown> | null,
    };

    expect(notificationActionFor({
      ...base,
      type: 'price_change',
      metadata: { player_id: 17 },
    })).toEqual({
      label: 'View player',
      href: { pathname: '/player/[id]', params: { id: '17' } },
    });
    expect(notificationActionFor({
      ...base,
      type: 'league_invite',
      metadata: { league_id: '23' },
    })).toEqual({
      label: 'View league',
      href: { pathname: '/league/[id]', params: { id: '23' } },
    });
    expect(notificationActionFor({
      ...base,
      type: 'rank_update',
      metadata: { gameweek_id: 8 },
    })).toEqual({ label: 'View leaderboard', href: '/leaderboard' });
    expect(notificationActionFor({
      ...base,
      type: 'player_removed',
    })).toEqual({
      label: 'Replace player',
      href: { pathname: '/team', params: { tab: 'transfers' } },
    });
    expect(notificationActionFor({
      ...base,
      type: 'system',
      metadata: { player_id: 17 },
    })).toEqual({
      label: 'View player',
      href: { pathname: '/player/[id]', params: { id: '17' } },
    });
  });

  it('falls back to category destinations for missing or invalid notification metadata IDs', () => {
    const base = {
      id: 94,
      title: 'Update',
      message: 'Notification message',
      is_read: false,
      created_at: '2026-10-07T10:00:00.000Z',
    };

    expect(notificationActionFor({
      ...base,
      type: 'price_change',
      metadata: { player_id: '../admin' },
    })).toEqual({
      label: 'Open transfer market',
      href: { pathname: '/team', params: { tab: 'transfers' } },
    });
    expect(notificationActionFor({
      ...base,
      type: 'league_result',
      metadata: null,
    })).toEqual({ label: 'Open leagues', href: '/leagues' });
  });

  it('marks and clears notifications through authenticated Supabase functions', async () => {
    mobileFantasyContextRpc
      .mockResolvedValueOnce({ data: true, error: null })
      .mockResolvedValueOnce({ data: true, error: null })
      .mockResolvedValueOnce({ data: true, error: null });

    await expect(markNotificationRead(91)).resolves.toBeUndefined();
    await expect(markAllNotificationsRead()).resolves.toBeUndefined();
    await expect(clearReadNotifications()).resolves.toBeUndefined();

    expect(mobileFantasyContextRpc).toHaveBeenNthCalledWith(1, 'mobile_mark_notification_read', {
      p_notification_id: 91,
    });
    expect(mobileFantasyContextRpc).toHaveBeenNthCalledWith(2, 'mobile_mark_all_notifications_read');
    expect(mobileFantasyContextRpc).toHaveBeenNthCalledWith(3, 'mobile_clear_read_notifications');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('loads and updates manager profile fields through authenticated Supabase RPCs', async () => {
    mobileFantasyContextRpc
      .mockResolvedValueOnce({
        data: { profile: {
          id: 'test-user',
          username: 'captain',
          display_name: 'Captain',
          email: 'test@example.com',
          email_notifications: true,
          push_notifications: false,
          theme_preference: 'dark',
          is_premium: true,
          subscription_tier: 'pro',
          member_since: '2026-01-01T00:00:00.000Z',
        } },
        error: null,
      })
      .mockResolvedValueOnce({
        data: { profile: {
          id: 'test-user',
          username: 'manager',
          display_name: 'Manager',
          bio: 'League champion',
          country_code: 'GB',
          timezone: 'Europe/London',
          avatar_url: null,
          role: 'user',
          email: 'test@example.com',
          email_notifications: true,
          push_notifications: true,
          theme_preference: 'light',
          is_premium: true,
          subscription_tier: 'pro',
          member_since: '2026-01-01T00:00:00.000Z',
        } },
        error: null,
      })
      .mockResolvedValueOnce({
        data: { profile: {
          id: 'test-user',
          username: 'manager',
          display_name: 'Manager',
          bio: 'League champion',
          country_code: 'GB',
          timezone: 'Europe/London',
          avatar_url: null,
          role: 'user',
          email: 'test@example.com',
          email_notifications: true,
          push_notifications: true,
          theme_preference: 'light',
          banner_theme: 'dire-crimson',
          is_premium: true,
          subscription_tier: 'pro',
          member_since: '2026-01-01T00:00:00.000Z',
        } },
        error: null,
      });

    await expect(getManagerProfile()).resolves.toMatchObject({
      id: 'test-user',
      email: 'test@example.com',
      username: 'captain',
      displayName: 'Captain',
      emailNotifications: true,
      pushNotifications: false,
      themePreference: 'dark',
      isPremium: true,
      subscriptionTier: 'pro',
    });
    await expect(updateManagerProfile({
      username: 'manager',
      displayName: 'Manager',
      bio: 'League champion',
      countryCode: 'gb',
      timezone: 'Europe/London',
      pushNotifications: true,
    })).resolves.toMatchObject({
      username: 'manager',
      displayName: 'Manager',
      bio: 'League champion',
      countryCode: 'GB',
      timezone: 'Europe/London',
      emailNotifications: true,
      pushNotifications: true,
      themePreference: 'light',
      bannerTheme: 'dire-crimson',
    });

    expect(mobileFantasyContextRpc).toHaveBeenNthCalledWith(1, 'mobile_get_profile');
    expect(mobileFantasyContextRpc).toHaveBeenNthCalledWith(2, 'mobile_update_profile', {
      p_updates: {
        username: 'manager',
        display_name: 'Manager',
        bio: 'League champion',
        country_code: 'gb',
        timezone: 'Europe/London',
        push_notifications: true,
      },
    });
    expect(mobileFantasyContextRpc).toHaveBeenNthCalledWith(3, 'mobile_get_profile');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('saves and verifies a banner theme through the dedicated authenticated RPC', async () => {
    mobileFantasyContextRpc.mockResolvedValueOnce({
      data: { profile: {
        id: 'test-user',
        username: 'captain',
        display_name: 'Captain',
        email: 'test@example.com',
        email_notifications: true,
        push_notifications: false,
        theme_preference: 'dark',
        banner_theme: 'dire-crimson',
        member_since: '2026-01-01T00:00:00.000Z',
      } },
      error: null,
    });

    await expect(updateBannerTheme('dire-crimson')).resolves.toMatchObject({
      id: 'test-user',
      bannerTheme: 'dire-crimson',
    });
    expect(mobileFantasyContextRpc).toHaveBeenCalledWith('mobile_update_banner_theme', {
      p_theme_id: 'dire-crimson',
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('loads and saves the live squad match alert preference through authenticated RPCs', async () => {
    mobileFantasyContextRpc
      .mockResolvedValueOnce({ data: true, error: null })
      .mockResolvedValueOnce({ data: false, error: null });

    await expect(getLiveSquadMatchAlertsEnabled()).resolves.toBe(true);
    await expect(updateLiveSquadMatchAlertsEnabled(false)).resolves.toBe(false);

    expect(mobileFantasyContextRpc).toHaveBeenNthCalledWith(1, 'mobile_get_live_squad_match_alerts_enabled');
    expect(mobileFantasyContextRpc).toHaveBeenNthCalledWith(2, 'mobile_update_live_squad_match_alerts_enabled', {
      p_enabled: false,
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('loads and saves the match lifecycle preferences through dedicated authenticated RPCs', async () => {
    mobileFantasyContextRpc
      .mockResolvedValueOnce({
        data: {
          match_data_processed_notifications: true,
          fantasy_points_calculated_notifications: false,
        },
        error: null,
      })
      .mockResolvedValueOnce({ data: false, error: null });

    await expect(getMatchLifecycleNotificationPreferences()).resolves.toEqual({
      matchDataProcessedNotifications: true,
      fantasyPointsCalculatedNotifications: false,
    });
    await expect(updateMatchLifecycleNotificationPreference(
      'match_data_processed_notifications',
      false,
    )).resolves.toBe(false);

    expect(mobileFantasyContextRpc).toHaveBeenNthCalledWith(
      1,
      'mobile_get_match_lifecycle_notification_preferences',
    );
    expect(mobileFantasyContextRpc).toHaveBeenNthCalledWith(
      2,
      'mobile_update_match_lifecycle_notification_preference',
      { p_preference: 'match_data_processed_notifications', p_enabled: false },
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  it('rejects a banner theme update when the database returns a different theme', async () => {
    mobileFantasyContextRpc.mockResolvedValueOnce({
      data: { profile: {
        id: 'test-user',
        username: 'captain',
        display_name: 'Captain',
        email: 'test@example.com',
        email_notifications: true,
        push_notifications: false,
        theme_preference: 'dark',
        banner_theme: 'radiant-dawn',
        member_since: '2026-01-01T00:00:00.000Z',
      } },
      error: null,
    });

    await expect(updateBannerTheme('dire-crimson')).rejects.toThrow('Apply migration 059');
  });

  it('loads and saves the account theme preference through authenticated Supabase RPCs', async () => {
    mobileFantasyContextRpc
      .mockResolvedValueOnce({
        data: { profile: {
          id: 'test-user',
          username: 'captain',
          display_name: 'Captain',
          email: 'test@example.com',
          email_notifications: true,
          push_notifications: false,
          theme_preference: 'dark',
          member_since: '2026-01-01T00:00:00.000Z',
        } },
        error: null,
      })
      .mockResolvedValueOnce({
        data: { profile: {
          id: 'test-user',
          username: 'captain',
          display_name: 'Captain',
          email: 'test@example.com',
          email_notifications: true,
          push_notifications: false,
          theme_preference: 'light',
          member_since: '2026-01-01T00:00:00.000Z',
        } },
        error: null,
      });

    await expect(getThemePreference()).resolves.toBe('dark');
    await expect(updateThemePreference('light')).resolves.toBe('light');

    expect(mobileFantasyContextRpc).toHaveBeenNthCalledWith(1, 'mobile_get_profile');
    expect(mobileFantasyContextRpc).toHaveBeenNthCalledWith(2, 'mobile_update_profile', {
      p_updates: { theme_preference: 'light' },
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('uploads a manager avatar directly to Supabase Storage and saves its URL with the mobile RPC', async () => {
    const imageBytes = Uint8Array.from([1, 2, 3, 4]).buffer;
    jest.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      arrayBuffer: async () => imageBytes,
    } as Response);
    const storage = {
      upload: jest.fn().mockResolvedValue({ data: { path: 'test-user/avatar.png' }, error: null }),
      getPublicUrl: jest.fn().mockReturnValue({
        data: { publicUrl: 'https://project.example.test/storage/v1/object/public/profile-avatars/test-user/avatar.png' },
      }),
      remove: jest.fn().mockResolvedValue({ data: [], error: null }),
    };
    jest.spyOn(supabase.storage, 'from').mockReturnValue(storage as unknown as ReturnType<typeof supabase.storage.from>);
    mobileFantasyContextRpc.mockResolvedValueOnce({
      data: { avatar_url: 'https://project.example.test/storage/v1/object/public/profile-avatars/test-user/avatar.png' },
      error: null,
    });

    await expect(uploadManagerAvatar({
      uri: 'file:///avatar.png',
      mimeType: 'image/png',
      currentAvatarUrl: null,
    })).resolves.toMatchObject({
      avatarUrl: 'https://project.example.test/storage/v1/object/public/profile-avatars/test-user/avatar.png',
      userId: 'test-user',
    });

    expect(storage.upload).toHaveBeenCalledWith(
      expect.stringMatching(/^test-user\/.+\.png$/),
      imageBytes,
      expect.objectContaining({ contentType: 'image/png', upsert: false }),
    );
    expect(mobileFantasyContextRpc).toHaveBeenCalledWith('mobile_update_profile_avatar', {
      p_avatar_url: 'https://project.example.test/storage/v1/object/public/profile-avatars/test-user/avatar.png',
      p_object_path: expect.stringMatching(/^test-user\/.+\.png$/),
    });
    expect(fetch).toHaveBeenCalledWith('file:///avatar.png');
  });

  it('rejects unsupported image types without uploading to Storage', async () => {
    await expect(uploadManagerAvatar({
      uri: 'file:///avatar.heic',
      mimeType: 'image/heic',
      currentAvatarUrl: null,
    })).rejects.toMatchObject({ message: 'Choose a JPEG, PNG, or WebP image.', status: 400 });
    expect(mobileFantasyContextRpc).not.toHaveBeenCalledWith(
      'mobile_update_profile_avatar',
      expect.anything(),
    );
  });

  it('updates the push preference and registers or removes the current device token', async () => {
    mobileFantasyContextRpc
      .mockResolvedValueOnce({
        data: { profile: {
          id: 'test-user',
          username: 'captain',
          display_name: 'Captain',
          email: 'test@example.com',
          email_notifications: true,
          push_notifications: true,
          theme_preference: 'dark',
          member_since: '2026-01-01T00:00:00.000Z',
        } },
        error: null,
      })
      .mockResolvedValueOnce({ data: true, error: null })
      .mockResolvedValueOnce({ data: true, error: null });

    await expect(updatePushNotificationPreference(true)).resolves.toMatchObject({
      id: 'test-user',
      pushNotifications: true,
    });
    await expect(registerPushToken('ExponentPushToken[device-123]', 'ios')).resolves.toBeUndefined();
    await expect(removePushToken('ExponentPushToken[device-123]')).resolves.toBeUndefined();

    expect(mobileFantasyContextRpc).toHaveBeenCalledWith('mobile_update_profile', {
      p_updates: { push_notifications: true },
    });
    expect(mobileFantasyContextRpc).toHaveBeenCalledWith('mobile_register_push_token', {
      p_token: 'ExponentPushToken[device-123]',
      p_platform: 'ios',
    });
    expect(mobileFantasyContextRpc).toHaveBeenCalledWith('mobile_remove_push_token', {
      p_token: 'ExponentPushToken[device-123]',
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('creates a manager account through Supabase Auth with mobile profile metadata', async () => {
    signUp.mockResolvedValue({
      data: { user: { ...session.user, id: 'new-user', email: 'new@example.com' }, session: null },
      error: null,
    });

    await expect(createManagerAccount({
      email: ' NEW@example.com ',
      username: ' new-manager ',
      password: 'long-password',
      emailRedirectTo: 'fantasydota2://callback',
    })).resolves.toEqual({
      message: 'If an account can be created with this email, a confirmation link will arrive in your inbox. Open it on this device to confirm your address and continue.',
      requiresEmailConfirmation: true,
    });

    expect(signUp).toHaveBeenCalledWith({
      email: 'new@example.com',
      password: 'long-password',
      options: {
        data: {
          username: 'new-manager',
          display_name: 'new-manager',
          mobile_client: 'fantasy-dota-mobile',
        },
        emailRedirectTo: 'fantasydota2://callback',
      },
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('resends mobile account confirmation to the callback deep link', async () => {
    const resend = jest.spyOn(supabase.auth, 'resend').mockResolvedValue({
      data: { user: null, session: null },
      error: null,
    });

    await expect(resendManagerConfirmation(
      ' MANAGER@EXAMPLE.TEST ',
      'fantasydota2://callback',
    )).resolves.toBeUndefined();

    expect(resend).toHaveBeenCalledWith({
      type: 'signup',
      email: 'manager@example.test',
      options: { emailRedirectTo: 'fantasydota2://callback' },
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('sends mobile password recovery requests directly through Supabase Auth', async () => {
    const resetPasswordForEmail = jest.spyOn(supabase.auth, 'resetPasswordForEmail')
      .mockResolvedValue({ data: {}, error: null });

    await expect(requestManagerPasswordReset(
      ' MANAGER@EXAMPLE.TEST ',
      'fantasydota2://reset-password',
    )).resolves.toBeUndefined();

    expect(resetPasswordForEmail).toHaveBeenCalledWith('manager@example.test', {
      redirectTo: 'fantasydota2://reset-password',
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('exchanges mobile auth links and updates passwords directly through Supabase Auth', async () => {
    const exchangeCodeForSession = jest.spyOn(supabase.auth, 'exchangeCodeForSession')
      .mockResolvedValue({ data: { user: session.user, session }, error: null });
    const updateUser = jest.spyOn(supabase.auth, 'updateUser')
      .mockResolvedValue({ data: { user: session.user }, error: null });

    await expect(exchangeMobileAuthCode('verification-code')).resolves.toBeUndefined();
    await expect(updateManagerPassword('a-secure-password')).resolves.toBeUndefined();

    expect(exchangeCodeForSession).toHaveBeenCalledWith('verification-code');
    expect(updateUser).toHaveBeenCalledWith({ password: 'a-secure-password' });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('submits a lineup through the authenticated ownership-checking RPC', async () => {
    mobileFantasyContextRpc.mockResolvedValue({ data: true, error: null });
    const lineup = [
      { playerId: 1, slot: 'carry', isCaptain: true, isViceCaptain: false },
      { playerId: 2, slot: 'mid', isCaptain: false, isViceCaptain: true },
      { playerId: 3, slot: 'offlane', isCaptain: false, isViceCaptain: false },
      { playerId: 4, slot: 'support', isCaptain: false, isViceCaptain: false },
      { playerId: 5, slot: 'hard_support', isCaptain: false, isViceCaptain: false },
    ];

    await expect(saveLineup({ fantasySeasonId: 9, gameweekId: 7, lineup })).resolves.toBeUndefined();

    expect(mobileFantasyContextRpc).toHaveBeenCalledWith('mobile_save_lineup', {
      p_fantasy_season_id: 9,
      p_gameweek_id: 7,
      p_lineup: lineup,
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('adds selected players through the authenticated ownership-checking RPC', async () => {
    mobileFantasyContextRpc.mockResolvedValue({
      data: { budget: 12.5, squadSize: 3, squadMaxSize: 8 },
      error: null,
    });

    await expect(addPlayersToSquad({
      fantasySeasonId: 9,
      playerIds: [101, 102],
    })).resolves.toEqual({
      budget: 12.5,
      squadSize: 3,
      squadMaxSize: 8,
    });

    expect(mobileFantasyContextRpc).toHaveBeenCalledWith('mobile_add_players_to_squad', {
      p_fantasy_season_id: 9,
      p_player_ids: [101, 102],
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('submits a transfer through the authenticated ownership-checking RPC', async () => {
    mobileFantasyContextRpc.mockResolvedValue({
      data: { success: true, budget: 12.5, free_transfers_remaining: 1, penalty_points: 4 },
      error: null,
    });

    await expect(processTransfer({
      fantasySeasonId: 9,
      transfersIn: [101],
      transfersOut: [202],
    })).resolves.toEqual({
      budget: 12.5,
      freeTransfersRemaining: 1,
      penaltyPoints: 4,
    });

    expect(mobileFantasyContextRpc).toHaveBeenCalledWith('mobile_process_fantasy_transfer', {
      p_fantasy_season_id: 9,
      p_transfers_in: [101],
      p_transfers_out: [202],
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('submits multiple Wildcard transfers together and validates the server result', async () => {
    mobileFantasyContextRpc.mockResolvedValue({
      data: { success: true, budget: 14, free_transfers_remaining: 97, penalty_points: 0 },
      error: null,
    });

    await expect(processTransfer({
      fantasySeasonId: 9,
      transfersIn: [101, 102],
      transfersOut: [201, 202],
    })).resolves.toEqual({
      budget: 14,
      freeTransfersRemaining: 97,
      penaltyPoints: 0,
    });

    expect(mobileFantasyContextRpc).toHaveBeenCalledWith('mobile_process_fantasy_transfer', {
      p_fantasy_season_id: 9,
      p_transfers_in: [101, 102],
      p_transfers_out: [201, 202],
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('surfaces database transfer validation errors without disguising them as successful results', async () => {
    mobileFantasyContextRpc.mockResolvedValue({
      data: { success: false, message: 'No upcoming gameweek available for transfers.' },
      error: null,
    });

    await expect(processTransfer({
      fantasySeasonId: 9,
      transfersIn: [101],
      transfersOut: [202],
    })).rejects.toThrow('No upcoming gameweek available for transfers.');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('loads transfer history using an authenticated Supabase function', async () => {
    mobileFantasyContextRpc.mockResolvedValue({
      data: {
        transfers: [{
          id: 15,
          createdAt: '2026-10-07T10:00:00.000Z',
          gameweekNumber: 4,
          penaltyPoints: 4,
          moves: [{ playerOut: 'Player Out', playerIn: 'Player In' }],
        }],
      },
      error: null,
    });

    await expect(getTransferHistory()).resolves.toEqual([{
      id: 15,
      createdAt: '2026-10-07T10:00:00.000Z',
      gameweekNumber: 4,
      penaltyPoints: 4,
      moves: [{ playerOut: 'Player Out', playerIn: 'Player In' }],
    }]);
    expect(mobileFantasyContextRpc).toHaveBeenCalledWith('mobile_get_transfer_history', {
      p_limit: 100,
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('loads and validates authenticated transfer history analytics', async () => {
    mobileFantasyContextRpc.mockResolvedValue({
      data: {
        transfers: [{
          id: 15,
          createdAt: '2026-10-07T10:00:00.000Z',
          gameweekNumber: 1,
          penaltyPoints: 0,
          moves: [{ playerOut: 'Player Out', playerIn: 'Player In' }],
        }],
        transferDetails: [{
          id: 15,
          fantasySeasonId: 9,
          seasonId: 3,
          gameweekId: 101,
          playerInIds: [20],
          playerOutIds: [10],
        }],
        currentFantasySeasonId: 9,
        currentSeasonId: 3,
        members: [
          { fantasySeasonId: 9, playerId: 10, cost: 12, acquiredAt: '2026-09-01T00:00:00Z', removedAt: '2026-10-07T10:00:20Z' },
          { fantasySeasonId: 9, playerId: 20, cost: 10, acquiredAt: '2026-10-07T10:00:00Z', removedAt: null },
        ],
        gameweeks: [
          { id: 101, seasonId: 3, gameweekNumber: 1, status: 'closed', endDate: '2026-10-10T23:59:59Z' },
          { id: 102, seasonId: 3, gameweekNumber: 2, status: 'closed', endDate: '2026-10-17T23:59:59Z' },
          { id: 103, seasonId: 3, gameweekNumber: 3, status: 'locked', endDate: '2026-10-24T23:59:59Z' },
        ],
        scores: [
          { playerId: 10, gameweekId: 101, points: 3 },
          { playerId: 20, gameweekId: 101, points: 8 },
        ],
        prices: [
          { playerId: 10, gameweekId: 101, price: 12 },
          { playerId: 20, gameweekId: 101, price: 10 },
          { playerId: 20, gameweekId: 102, price: 11 },
          { playerId: 20, gameweekId: 103, price: 12 },
        ],
      },
      error: null,
    });

    const result = await getTransferHistoryAnalytics();
    expect(result.transfers[0].budgetImpact).toBe(2);
    expect(result.transfers[0].moves[0].netPointsNextThreeGameweeks).toBe(5);
    expect(result.analytics.netBudgetChange).toBe(2);
    expect(result.analytics.squadValueHistory).toEqual([
      { gameweekNumber: 1, value: 10 },
      { gameweekNumber: 2, value: 11 },
      { gameweekNumber: 3, value: 12 },
    ]);
    expect(mobileFantasyContextRpc).toHaveBeenCalledWith('mobile_get_transfer_history_analytics', {
      p_limit: 100,
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('loads the transfer market through an authenticated Supabase function', async () => {
    mobileFantasyContextRpc.mockResolvedValue({
      data: {
        data: [{
          id: 41,
          name: 'Carry Player',
          in_game_name: 'Carry',
          primary_role: 'Carry',
          profile_image_url: 'https://images.example.test/carry.png',
          availability_status: 'available',
          professional_teams: { id: 8, name: 'Radiant', logo_url: null },
          current_price: 13.5,
          recent_points: 27.4,
        }],
      },
      error: null,
    });

    await expect(getPlayerMarket(' carry ', 8)).resolves.toEqual([{
      id: 41,
      name: 'Carry Player',
      in_game_name: 'Carry',
      primary_role: 'Carry',
      profile_image_url: 'https://images.example.test/carry.png',
      availability_status: 'available',
      professional_teams: { id: 8, name: 'Radiant', logo_url: null },
      current_price: 13.5,
      recent_points: 27.4,
    }]);
    expect(mobileFantasyContextRpc).toHaveBeenCalledWith('mobile_get_player_market', {
      p_search: 'carry',
      p_limit: 50,
      p_team_id: 8,
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('activates Wildcard through the authenticated ownership-checking RPC', async () => {
    mobileFantasyContextRpc.mockResolvedValue({
      data: { success: true, message: 'Wildcard activated.', gameweek_id: 7 },
      error: null,
    });

    await expect(activateWildcard({ fantasySeasonId: 9 })).resolves.toEqual({
      message: 'Wildcard activated.',
      gameweekId: 7,
    });

    expect(mobileFantasyContextRpc).toHaveBeenCalledWith('mobile_activate_wildcard', {
      p_fantasy_season_id: 9,
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('activates a chip through its authenticated ownership-checking RPC', async () => {
    mobileFantasyContextRpc.mockResolvedValue({
      data: { success: true, message: 'Triple Captain activated.', gameweek_id: 7 },
      error: null,
    });

    await expect(activateChip({ fantasySeasonId: 9, chip: 'triple-captain' })).resolves.toEqual({
      message: 'Triple Captain activated.',
      gameweekId: 7,
    });

    expect(mobileFantasyContextRpc).toHaveBeenCalledWith('mobile_activate_triple_captain', {
      p_fantasy_season_id: 9,
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('loads Premium waitlist status through the authenticated Supabase RPC', async () => {
    mobileFantasyContextRpc.mockResolvedValue({
      data: {
        waitlisted: true,
        email: 'waitlist@example.test',
      },
      error: null,
    });

    await expect(getPremiumWaitlistStatus()).resolves.toEqual({
      waitlisted: true,
      email: 'waitlist@example.test',
    });
    expect(mobileFantasyContextRpc).toHaveBeenCalledWith('mobile_get_premium_waitlist');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('joins the Premium waitlist with explicit consent through the authenticated Supabase RPC', async () => {
    mobileFantasyContextRpc.mockResolvedValue({
      data: {
        waitlisted: true,
        email: 'manager@example.test',
      },
      error: null,
    });

    await expect(joinPremiumWaitlist('  Manager@Example.Test ')).resolves.toEqual({
      waitlisted: true,
      email: 'manager@example.test',
    });
    expect(mobileFantasyContextRpc).toHaveBeenCalledWith('mobile_join_premium_waitlist', {
      p_email: 'Manager@Example.Test',
      p_consent: true,
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('withdraws Premium waitlist consent through the authenticated Supabase RPC and reports errors', async () => {
    mobileFantasyContextRpc
      .mockResolvedValueOnce({
        data: { waitlisted: false, email: '' },
        error: null,
      })
      .mockResolvedValueOnce({
        data: null,
        error: { code: '28000', message: 'Authentication is required.' },
      });

    await expect(removePremiumWaitlistEntry()).resolves.toEqual({
      waitlisted: false,
      email: '',
    });
    expect(mobileFantasyContextRpc).toHaveBeenCalledWith('mobile_remove_premium_waitlist');
    await expect(getPremiumWaitlistStatus()).rejects.toMatchObject({
      name: 'ApiError',
      status: 401,
      message: 'Sign in again to manage the Premium waitlist.',
    });
    expect(fetch).not.toHaveBeenCalled();
  });
});
