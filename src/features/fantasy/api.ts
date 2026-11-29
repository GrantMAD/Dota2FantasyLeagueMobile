import { ApiError } from '@/src/lib/errors';
import { getSupabaseClient } from '@/src/lib/supabase';
import {
  calculateTransferHistoryAnalytics,
  type TransferAnalyticsEntry,
  type TransferGameweekHistory,
  type TransferMemberHistory,
  type TransferPriceHistory,
  type TransferScoreHistory,
} from './transfer-history-analytics';
import { parseDashboardPointsBreakdown, type DashboardPointsBreakdown } from './points-breakdown';
import {
  calculateFixtureDifficulty,
  type CompletedTeamMatch,
  type FixtureDifficultyResult,
} from './fixture-difficulty';

export interface FantasyPlayer {
  id: number;
  name: string;
  in_game_name: string | null;
  primary_role: string | null;
  profile_image_url: string | null;
  professional_teams: {
    id: number;
    name: string;
    slug: string | null;
  } | null;
  availability_status: string | null;
  availability_reason: string | null;
  current_price: number;
  ownership_percentage?: number | null;
  current_gw_points?: number;
  last_gw_points: number;
  recent_points: number;
}

export interface FantasyLineupEntry {
  slot: string;
  player_id: number;
  is_starter: boolean;
  is_captain: boolean;
  is_vice_captain: boolean;
  professional_players: FantasyPlayer | null;
}

export interface FantasyContext {
  fantasySeasonId: number | null;
  seasonId: number | null;
  hasSquad: boolean;
  hasCompleteLineup?: boolean;
  budget: number;
  freeTransfers: number;
  totalPoints: number;
  globalRank: number | null;
  targetPoints?: number | null;
  targetRank?: number | null;
  gameweek: {
    id: number;
    gameweekNumber: number;
    deadline: string | null;
    status: string;
    isLocked: boolean;
    hasUpcoming: boolean;
  } | null;
  defaultGameweekId: number | null;
  availableGameweeks: {
    id: number;
    gameweekNumber: number;
    deadline: string | null;
    status: string;
    isLocked: boolean;
  }[];
  chips: {
    tripleCaptainUsed: boolean;
    tripleCaptainGameweekId: number | null;
    tripleCaptainGameweekNumber: number | null;
    benchBoostUsed: boolean;
    benchBoostGameweekId: number | null;
    benchBoostGameweekNumber: number | null;
    wildcardUsed: boolean;
    wildcardUsedGameweekId: number | null;
    wildcardUsedGameweekNumber: number | null;
  };
  lineup: FantasyLineupEntry[];
  ownedPlayers: FantasyPlayer[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNullableNumber(value: unknown): value is number | null {
  return value === null || (typeof value === 'number' && Number.isFinite(value));
}

function parsePlayer(value: unknown): FantasyPlayer {
  if (
    !isRecord(value) ||
    typeof value.id !== 'number' ||
    typeof value.name !== 'string' ||
    typeof value.current_price !== 'number' ||
    typeof value.last_gw_points !== 'number' ||
    typeof value.recent_points !== 'number'
  ) {
    throw new ApiError('Fantasy data was returned in an unexpected format.', 502);
  }

  const rawTeam = value.professional_teams;
  const team = Array.isArray(rawTeam) ? rawTeam[0] ?? null : rawTeam;
  let professionalTeam: FantasyPlayer['professional_teams'] = null;
  if (team !== null && team !== undefined) {
    if (
      !isRecord(team) ||
      !Number.isInteger(team.id) ||
      typeof team.name !== 'string'
    ) {
      throw new ApiError('Fantasy data was returned in an unexpected format.', 502);
    }
    professionalTeam = {
      id: Number(team.id),
      name: team.name,
      slug: typeof team.slug === 'string' ? team.slug : null,
    };
  }

  return {
    id: value.id,
    name: value.name,
    in_game_name: typeof value.in_game_name === 'string' ? value.in_game_name : null,
    primary_role: typeof value.primary_role === 'string' ? value.primary_role : null,
    profile_image_url: typeof value.profile_image_url === 'string' ? value.profile_image_url : null,
    professional_teams: professionalTeam,
    availability_status: typeof value.availability_status === 'string' ? value.availability_status : null,
    availability_reason: typeof value.availability_reason === 'string' ? value.availability_reason : null,
    current_price: value.current_price,
    ownership_percentage:
      typeof value.ownership_percentage === 'number' && Number.isFinite(value.ownership_percentage)
        ? value.ownership_percentage
        : null,
    current_gw_points: typeof value.current_gw_points === 'number' ? value.current_gw_points : 0,
    last_gw_points: value.last_gw_points,
    recent_points: value.recent_points,
  };
}

export interface TeamFixture {
  id: number;
  scheduled_time: string;
  team_a_id: number | null;
  team_b_id: number | null;
  team_a: { name: string } | null;
  team_b: { name: string } | null;
  tournament_name: string | null;
}

export async function getFixtureDifficultyForTeams(
  teamIds: number[],
): Promise<Record<number, FixtureDifficultyResult>> {
  const uniqueTeamIds = [...new Set(teamIds)];
  const results = await Promise.all(uniqueTeamIds.map(async (teamId) => {
    if (!Number.isSafeInteger(teamId) || teamId <= 0) {
      throw new ApiError('A valid team ID is required to calculate fixture difficulty.', 400);
    }

    const { data, error } = await getSupabaseClient().rpc('mobile_get_matches', {
      p_status: 'completed',
      p_gameweek_id: null,
      p_team_id: teamId,
      p_tournament_id: null,
      p_search: null,
      p_page: 1,
      p_limit: 10,
    });
    if (error) throw new ApiError(`Unable to load recent results for team ${teamId}: ${error.message}`, 500);
    if (!isRecord(data) || !Array.isArray(data.matches)) {
      throw new ApiError('Recent match data was returned in an unexpected format.', 502);
    }

    const matches: CompletedTeamMatch[] = data.matches.flatMap((value): CompletedTeamMatch[] => {
      if (
        !isRecord(value)
        || !isNullableNumber(value.team_a_id)
        || !isNullableNumber(value.team_b_id)
        || !isNullableNumber(value.winner_team_id)
        || typeof value.scheduled_at !== 'string'
      ) {
        throw new ApiError('Recent match data was returned in an unexpected format.', 502);
      }
      return [{
        team_a_id: value.team_a_id,
        team_b_id: value.team_b_id,
        winner_team_id: value.winner_team_id,
        scheduled_time: value.scheduled_at,
      }];
    });

    return [teamId, calculateFixtureDifficulty(teamId, matches)] as const;
  }));
  return Object.fromEntries(results);
}

function parseTeamFixture(value: unknown): TeamFixture {
  if (
    !isRecord(value) ||
    !Number.isInteger(value.id) ||
    typeof value.scheduled_time !== 'string' ||
    !isNullableNumber(value.team_a_id) ||
    !isNullableNumber(value.team_b_id)
  ) {
    throw new ApiError('Fixture data was returned in an unexpected format.', 502);
  }
  const radiant = value.radiant_team;
  const dire = value.dire_team;
  const tournament = value.tournaments;
  if (
    (radiant !== null && (!isRecord(radiant) || typeof radiant.name !== 'string')) ||
    (dire !== null && (!isRecord(dire) || typeof dire.name !== 'string')) ||
    (tournament !== null && (!isRecord(tournament) || typeof tournament.name !== 'string'))
  ) {
    throw new ApiError('Fixture data was returned in an unexpected format.', 502);
  }
  return {
    id: Number(value.id),
    scheduled_time: value.scheduled_time,
    team_a_id: value.team_a_id,
    team_b_id: value.team_b_id,
    team_a: isRecord(radiant) ? { name: String(radiant.name) } : null,
    team_b: isRecord(dire) ? { name: String(dire.name) } : null,
    tournament_name: isRecord(tournament) ? String(tournament.name) : null,
  };
}

export async function getUpcomingTeamFixtures(teamId: number, gameweekId?: number): Promise<TeamFixture[]> {
  const limit = 100;
  const fetchPage = async (page: number): Promise<{ matches: unknown[]; total: number }> => {
    const { data: result, error } = await getSupabaseClient().rpc('mobile_get_matches', {
      p_status: 'scheduled',
      p_gameweek_id: gameweekId ?? null,
      p_team_id: teamId,
      p_tournament_id: null,
      p_page: page,
      p_limit: limit,
    });
    if (error) throw new ApiError(`Unable to load team fixtures: ${error.message}`, 500);
    if (
      !isRecord(result) ||
      !Array.isArray(result.matches) ||
      !Number.isInteger(result.total)
    ) {
      throw new ApiError('Fixture data was returned in an unexpected format.', 502);
    }
    return { matches: result.matches, total: Number(result.total) };
  };
  const firstPage = await fetchPage(1);
  const totalPages = Math.max(1, Math.ceil(firstPage.total / limit));
  const remainingPages = await Promise.all(
    Array.from({ length: totalPages - 1 }, (_, index) => fetchPage(index + 2))
  );
  const now = Date.now();
  return [firstPage, ...remainingPages]
    .flatMap((page) => page.matches)
    .map(parseTeamFixture)
    .filter((match) => {
      const scheduled = new Date(match.scheduled_time).getTime();
      return Number.isFinite(scheduled) && scheduled >= now;
    })
    .sort((a, b) => new Date(a.scheduled_time).getTime() - new Date(b.scheduled_time).getTime());
}

export async function getUpcomingFixturesForTeams(
  teamIds: number[],
  gameweekId?: number,
): Promise<{ fixtures: TeamFixture[]; failedTeamIds: number[] }> {
  const uniqueTeamIds = [...new Set(teamIds)];
  const results = await Promise.allSettled(
    uniqueTeamIds.map(async (teamId) => ({
      teamId,
      fixtures: await getUpcomingTeamFixtures(teamId, gameweekId),
    })),
  );
  const byMatchId = new Map<number, TeamFixture>();
  const failedTeamIds: number[] = [];

  results.forEach((result, index) => {
    if (result.status === 'rejected') {
      failedTeamIds.push(uniqueTeamIds[index]);
      return;
    }
    result.value.fixtures.forEach((fixture) => byMatchId.set(fixture.id, fixture));
  });

  return {
    fixtures: [...byMatchId.values()].sort(
      (a, b) => new Date(a.scheduled_time).getTime() - new Date(b.scheduled_time).getTime(),
    ),
    failedTeamIds,
  };
}

function parseLineupEntry(value: unknown): FantasyLineupEntry {
  if (
    !isRecord(value) ||
    typeof value.slot !== 'string' ||
    typeof value.player_id !== 'number' ||
    typeof value.is_starter !== 'boolean' ||
    typeof value.is_captain !== 'boolean' ||
    typeof value.is_vice_captain !== 'boolean'
  ) {
    throw new ApiError('Fantasy data was returned in an unexpected format.', 502);
  }

  const player = value.professional_players;
  return {
    slot: value.slot,
    player_id: value.player_id,
    is_starter: value.is_starter,
    is_captain: value.is_captain,
    is_vice_captain: value.is_vice_captain,
    professional_players: player === null ? null : parsePlayer(player),
  };
}

export function getFantasyContext(gameweekId?: number): Promise<FantasyContext> {
  return loadFantasyContext(gameweekId, false);
}

export function getDashboardFantasyContext(): Promise<FantasyContext> {
  return loadFantasyContext(undefined, true);
}

async function loadFantasyContext(
  gameweekId: number | undefined,
  dashboardCurrentGameweek: boolean,
): Promise<FantasyContext> {
  let { data: value, error } = dashboardCurrentGameweek
    ? await getSupabaseClient().rpc('mobile_get_dashboard_fantasy_context')
    : await getSupabaseClient().rpc('mobile_get_fantasy_lineup_context', {
        p_gameweek_id: gameweekId ?? null,
      });

  if (
    error &&
    !dashboardCurrentGameweek &&
    gameweekId === undefined &&
    error.message.includes('not available for lineup planning')
  ) {
    const fallback = await getSupabaseClient().rpc('mobile_get_fantasy_context');
    if (!fallback.error && isRecord(fallback.data)) {
      let availableGameweeks: unknown[] = [];
      try {
        const gwRes = await getSupabaseClient().rpc('mobile_get_gameweeks');
        if (!gwRes.error && isRecord(gwRes.data) && Array.isArray(gwRes.data.gameweeks)) {
          const now = Date.now();
          availableGameweeks = gwRes.data.gameweeks
            .filter((gw) =>
              isRecord(gw) &&
              (gw.status === 'active' || gw.status === 'upcoming') &&
              typeof gw.deadline === 'string' &&
              new Date(gw.deadline).getTime() > now
            )
            .map((gw) => ({
              id: (gw as Record<string, unknown>).id,
              gameweekNumber: (gw as Record<string, unknown>).gameweek_number,
              deadline: (gw as Record<string, unknown>).deadline,
              status: (gw as Record<string, unknown>).status,
              isLocked: false,
            }));
        }

      } catch {
        // Fallback to empty if gameweeks RPC fails
      }
      value = {
        ...fallback.data,
        defaultGameweekId: isRecord(fallback.data.gameweek) && typeof fallback.data.gameweek.id === 'number'
          ? fallback.data.gameweek.id
          : null,
        availableGameweeks,
      };
      error = null;
    }
  }

  if (error) {
    throw new ApiError(`Unable to load fantasy context: ${error.message}`, 500);
  }
  const chips = isRecord(value) ? value.chips : null;
  if (
    !isRecord(value) ||
    !isNullableNumber(value.fantasySeasonId) ||
    !isNullableNumber(value.seasonId) ||
    typeof value.hasSquad !== 'boolean' ||
    typeof value.budget !== 'number' ||
    typeof value.freeTransfers !== 'number' ||
    typeof value.totalPoints !== 'number' ||
    !isNullableNumber(value.globalRank) ||
    !isNullableNumber(value.defaultGameweekId) ||
    !Array.isArray(value.availableGameweeks) ||
    !Array.isArray(value.lineup) ||
    !Array.isArray(value.ownedPlayers) ||
    !isRecord(chips) ||
    typeof chips.tripleCaptainUsed !== 'boolean' ||
    !isNullableNumber(chips.tripleCaptainGameweekId) ||
    typeof chips.benchBoostUsed !== 'boolean' ||
    !isNullableNumber(chips.benchBoostGameweekId) ||
    typeof chips.wildcardUsed !== 'boolean' ||
    !isNullableNumber(chips.wildcardUsedGameweekId)
  ) {
    throw new ApiError('Fantasy data was returned in an unexpected format.', 502);
  }

  let tripleCaptainGameweekNumber: number | null = null;
  let benchBoostGameweekNumber: number | null = null;
  let wildcardUsedGameweekNumber: number | null = null;
  if (
    chips.tripleCaptainGameweekId !== null ||
    chips.benchBoostGameweekId !== null ||
    chips.wildcardUsedGameweekId !== null
  ) {
    const { data: gameweeksData, error: gameweeksError } = await getSupabaseClient().rpc('mobile_get_gameweeks');
    if (gameweeksError) {
      throw new ApiError(`Unable to load chip usage details: ${gameweeksError.message}`, 500);
    }
    if (!isRecord(gameweeksData) || !Array.isArray(gameweeksData.gameweeks)) {
      throw new ApiError('Chip usage details were returned in an unexpected format.', 502);
    }
    const gameweeks = gameweeksData.gameweeks;

    const resolveUsedGameweekNumber = (gameweekId: number | null, chipName: string): number | null => {
      if (gameweekId === null) return null;
      const usedGameweek = gameweeks.find(
        (rawGameweek) => isRecord(rawGameweek) && rawGameweek.id === gameweekId
      );
      if (usedGameweek === undefined) return null;
      if (!isRecord(usedGameweek) || !Number.isInteger(usedGameweek.gameweek_number)) {
        throw new ApiError(`${chipName} usage details were returned in an unexpected format.`, 502);
      }
      return Number(usedGameweek.gameweek_number);
    };

    tripleCaptainGameweekNumber = resolveUsedGameweekNumber(chips.tripleCaptainGameweekId, 'Triple Captain');
    benchBoostGameweekNumber = resolveUsedGameweekNumber(chips.benchBoostGameweekId, 'Bench Boost');
    wildcardUsedGameweekNumber = resolveUsedGameweekNumber(chips.wildcardUsedGameweekId, 'Wildcard');
  }

  const availableGameweeks = value.availableGameweeks.map((rawGameweek) => {
    if (
      !isRecord(rawGameweek) ||
      !Number.isInteger(rawGameweek.id) ||
      !Number.isInteger(rawGameweek.gameweekNumber) ||
      (rawGameweek.deadline !== null && typeof rawGameweek.deadline !== 'string') ||
      typeof rawGameweek.status !== 'string' ||
      typeof rawGameweek.isLocked !== 'boolean'
    ) {
      throw new ApiError('Fantasy data was returned in an unexpected format.', 502);
    }
    return {
      id: Number(rawGameweek.id),
      gameweekNumber: Number(rawGameweek.gameweekNumber),
      deadline: rawGameweek.deadline,
      status: rawGameweek.status,
      isLocked: rawGameweek.isLocked,
    };
  });

  let gameweek: FantasyContext['gameweek'] = null;
  if (value.gameweek !== null) {
    if (
      !isRecord(value.gameweek) ||
      typeof value.gameweek.id !== 'number' ||
      typeof value.gameweek.gameweekNumber !== 'number' ||
      (value.gameweek.deadline !== null && typeof value.gameweek.deadline !== 'string') ||
      typeof value.gameweek.status !== 'string' ||
      typeof value.gameweek.isLocked !== 'boolean' ||
      typeof value.gameweek.hasUpcoming !== 'boolean'
    ) {
      throw new ApiError('Fantasy data was returned in an unexpected format.', 502);
    }

    gameweek = {
      id: value.gameweek.id,
      gameweekNumber: value.gameweek.gameweekNumber,
      deadline: value.gameweek.deadline,
      status: value.gameweek.status,
      isLocked: value.gameweek.isLocked,
      hasUpcoming: value.gameweek.hasUpcoming,
    };
  }

  return {
    fantasySeasonId: value.fantasySeasonId,
    seasonId: value.seasonId,
    hasSquad: value.hasSquad,
    hasCompleteLineup: typeof value.hasCompleteLineup === 'boolean' ? value.hasCompleteLineup : undefined,
    budget: value.budget,
    freeTransfers: value.freeTransfers,
    totalPoints: value.totalPoints,
    globalRank: value.globalRank,
    targetPoints: isNullableNumber(value.targetPoints) ? value.targetPoints : null,
    targetRank: isNullableNumber(value.targetRank) ? value.targetRank : null,
    gameweek,
    defaultGameweekId: value.defaultGameweekId,
    availableGameweeks,
    chips: {
      tripleCaptainUsed: chips.tripleCaptainUsed,
      tripleCaptainGameweekId: chips.tripleCaptainGameweekId,
      tripleCaptainGameweekNumber,
      benchBoostUsed: chips.benchBoostUsed,
      benchBoostGameweekId: chips.benchBoostGameweekId,
      benchBoostGameweekNumber,
      wildcardUsed: chips.wildcardUsed,
      wildcardUsedGameweekId: chips.wildcardUsedGameweekId,
      wildcardUsedGameweekNumber,
    },
    lineup: value.lineup.map(parseLineupEntry),
    ownedPlayers: value.ownedPlayers.map(parsePlayer),
  };
}

export interface DashboardSquadSummary {
  activeSquadCount: number;
  squadName: string | null;
}

export async function getDashboardSquadSummary(): Promise<DashboardSquadSummary> {
  const { data, error } = await getSupabaseClient().rpc('mobile_get_dashboard_squad_summary');
  if (error) throw new ApiError(`Unable to load your squad summary: ${error.message}`, 500);
  if (
    !isRecord(data) ||
    !Number.isInteger(data.activeSquadCount) ||
    (data.squadName !== null && typeof data.squadName !== 'string')
  ) {
    throw new ApiError('Squad summary was returned in an unexpected format.', 502);
  }
  return {
    activeSquadCount: Number(data.activeSquadCount),
    squadName: data.squadName,
  };
}

export async function getDashboardPointsBreakdown(): Promise<DashboardPointsBreakdown> {
  const { data, error } = await getSupabaseClient().rpc('mobile_get_points_breakdown');
  if (error) throw new ApiError(`Unable to load your points breakdown: ${error.message}`, 500);
  return parseDashboardPointsBreakdown(data);
}

export interface SaveLineupPayload {
  fantasySeasonId: number;
  gameweekId: number;
  lineup: {
    playerId: number;
    slot: string;
    isCaptain: boolean;
    isViceCaptain: boolean;
  }[];
}

export async function saveLineup(payload: SaveLineupPayload): Promise<void> {
  const { data, error } = await getSupabaseClient().rpc('mobile_save_lineup', {
    p_fantasy_season_id: payload.fantasySeasonId,
    p_gameweek_id: payload.gameweekId,
    p_lineup: payload.lineup,
  });
  if (error) throw new ApiError(`Unable to save lineup: ${error.message}`, 400);
  if (data !== true) throw new ApiError('Lineup could not be saved.', 502);
}

export async function addPlayersToSquad(payload: {
  fantasySeasonId: number;
  playerIds: number[];
}): Promise<{ budget: number; squadSize: number; squadMaxSize: number }> {
  const { data: result, error } = await getSupabaseClient().rpc('mobile_add_players_to_squad', {
    p_fantasy_season_id: payload.fantasySeasonId,
    p_player_ids: payload.playerIds,
  });
  if (error) throw new ApiError(`Unable to add players to your squad: ${error.message}`, 400);
  if (
    !isRecord(result) ||
    typeof result.budget !== 'number' ||
    typeof result.squadSize !== 'number' ||
    typeof result.squadMaxSize !== 'number'
  ) {
    throw new ApiError('Squad update result was returned in an unexpected format.', 502);
  }
  return {
    budget: result.budget,
    squadSize: result.squadSize,
    squadMaxSize: result.squadMaxSize,
  };
}

export interface MarketPlayer {
  id: number;
  name: string;
  in_game_name: string | null;
  primary_role: string | null;
  profile_image_url: string | null;
  availability_status: string | null;
  professional_teams: { id: number; name: string; logo_url: string | null } | null;
  current_price: number | null;
  ownership_percentage?: number | null;
  price_history?: number[] | null;
  recent_points: number | null;
}

export interface TransferHistoryEntry {
  id: number;
  createdAt: string;
  gameweekNumber: number | null;
  penaltyPoints: number | null;
  moves: { playerOut: string | null; playerIn: string | null }[];
}

export interface TransferSuggestion {
  playerOutId: number;
  playerOutName: string;
  playerOutRole: string;
  playerInId: number;
  playerInName: string;
  playerInRole: string;
  playerInCurrentPrice: number;
  budgetAfter: number;
  reasons: string[];
}

export interface TransferSuggestionResult {
  gameweekNumber: number | null;
  status: string;
  completedGameweeks: number;
  requiredGameweeks: number;
  pricedRoleMatchedCandidates: number;
  recommendations: TransferSuggestion[];
}

function parseMarketPlayer(value: unknown): MarketPlayer {
  const currentPrice = isRecord(value) ? value.current_price : undefined;
  const rawTeam = isRecord(value) ? value.professional_teams : undefined;
  const team = Array.isArray(rawTeam) ? rawTeam[0] ?? null : rawTeam;
  if (
    !isRecord(value) ||
    !Number.isInteger(value.id) ||
    typeof value.name !== 'string' ||
    (currentPrice !== null &&
      (typeof currentPrice !== 'number' || !Number.isFinite(currentPrice))) ||
    (team !== null && team !== undefined && (
      !isRecord(team) ||
      !Number.isInteger(team.id) ||
      typeof team.name !== 'string' ||
      !(team.logo_url === null || typeof team.logo_url === 'string')
    ))
  ) {
    throw new ApiError('Player market data was returned in an unexpected format.', 502);
  }
  return {
    id: Number(value.id),
    name: value.name,
    in_game_name: typeof value.in_game_name === 'string' ? value.in_game_name : null,
    primary_role: typeof value.primary_role === 'string' ? value.primary_role : null,
    profile_image_url: typeof value.profile_image_url === 'string' ? value.profile_image_url : null,
    availability_status: typeof value.availability_status === 'string' ? value.availability_status : null,
    professional_teams: isRecord(team)
      ? {
          id: Number(team.id),
          name: String(team.name),
          logo_url: typeof team.logo_url === 'string' ? team.logo_url : null,
        }
      : null,
    current_price: currentPrice === null ? null : Number(currentPrice),
    ...(typeof value.ownership_percentage === 'number'
      ? { ownership_percentage: value.ownership_percentage }
      : {}),
    ...(Array.isArray(value.price_history)
      ? {
          price_history: value.price_history
            .filter((item): item is number => typeof item === 'number' && Number.isFinite(item)),
        }
      : {}),
    recent_points: typeof value.recent_points === 'number' ? value.recent_points : null,
  };
}

export async function getPlayerMarket(search: string, teamId: number | null = null): Promise<MarketPlayer[]> {
  const { data: result, error } = await getSupabaseClient().rpc('mobile_get_player_market', {
    p_search: search.trim(),
    p_limit: 50,
    ...(teamId === null ? {} : { p_team_id: teamId }),
  });
  if (error) throw new ApiError(`Unable to load the player market: ${error.message}`, 500);
  if (!isRecord(result) || !Array.isArray(result.data)) {
    throw new ApiError('Player market data was returned in an unexpected format.', 502);
  }
  return result.data.map(parseMarketPlayer);
}

export async function getTransferSuggestions(): Promise<TransferSuggestionResult> {
  const { data: result, error } = await getSupabaseClient().rpc('mobile_get_transfer_suggestions', {});
  if (error) throw new ApiError(`Unable to load transfer suggestions: ${error.message}`, 500);
  if (
    !isRecord(result) ||
    !isNullableNumber(result.gameweek_number) ||
    typeof result.status !== 'string' ||
    !Number.isInteger(result.completed_gameweeks) ||
    !Number.isInteger(result.required_gameweeks) ||
    !Number.isInteger(result.priced_role_matched_candidates) ||
    !Array.isArray(result.recommendations)
  ) {
    throw new ApiError('Transfer suggestions were returned in an unexpected format.', 502);
  }

  const recommendations = result.recommendations.map((value): TransferSuggestion => {
    if (
      !isRecord(value) ||
      !Number.isInteger(value.player_out_id) ||
      typeof value.player_out_name !== 'string' ||
      typeof value.player_out_role !== 'string' ||
      !Number.isInteger(value.player_in_id) ||
      typeof value.player_in_name !== 'string' ||
      typeof value.player_in_role !== 'string' ||
      typeof value.player_in_current_price !== 'number' ||
      !Number.isFinite(value.player_in_current_price) ||
      typeof value.budget_after !== 'number' ||
      !Number.isFinite(value.budget_after) ||
      !Array.isArray(value.reasons) ||
      !value.reasons.every((reason) => typeof reason === 'string')
    ) {
      throw new ApiError('Transfer suggestions were returned in an unexpected format.', 502);
    }

    return {
      playerOutId: Number(value.player_out_id),
      playerOutName: value.player_out_name,
      playerOutRole: value.player_out_role,
      playerInId: Number(value.player_in_id),
      playerInName: value.player_in_name,
      playerInRole: value.player_in_role,
      playerInCurrentPrice: value.player_in_current_price,
      budgetAfter: value.budget_after,
      reasons: value.reasons,
    };
  });

  return {
    gameweekNumber: result.gameweek_number,
    status: result.status,
    completedGameweeks: Number(result.completed_gameweeks),
    requiredGameweeks: Number(result.required_gameweeks),
    pricedRoleMatchedCandidates: Number(result.priced_role_matched_candidates),
    recommendations,
  };
}

export async function processTransfer(payload: {
  fantasySeasonId: number;
  transfersIn: number[];
  transfersOut: number[];
}): Promise<{ budget: number; freeTransfersRemaining: number; penaltyPoints: number }> {
  const { data: result, error } = await getSupabaseClient().rpc('mobile_process_fantasy_transfer', {
    p_fantasy_season_id: payload.fantasySeasonId,
    p_transfers_in: payload.transfersIn,
    p_transfers_out: payload.transfersOut,
  });
  if (error) throw new ApiError(`Unable to process transfer: ${error.message}`, 400);
  if (isRecord(result) && result.success === false && typeof result.message === 'string') {
    throw new ApiError(result.message, 400);
  }
  if (
    !isRecord(result) ||
    result.success !== true ||
    typeof result.budget !== 'number' ||
    typeof result.free_transfers_remaining !== 'number' ||
    typeof result.penalty_points !== 'number'
  ) {
    throw new ApiError('Transfer result was returned in an unexpected format.', 502);
  }
  return {
    budget: result.budget,
    freeTransfersRemaining: result.free_transfers_remaining,
    penaltyPoints: result.penalty_points,
  };
}

export async function activateWildcard(payload: {
  fantasySeasonId: number;
}): Promise<{ message: string; gameweekId: number | null }> {
  const { data: result, error } = await getSupabaseClient().rpc('mobile_activate_wildcard', {
    p_fantasy_season_id: payload.fantasySeasonId,
  });
  if (error) throw new ApiError(`Unable to activate Wildcard: ${error.message}`, 400);
  if (isRecord(result) && result.success === false && typeof result.message === 'string') {
    throw new ApiError(result.message, 400);
  }
  const gameweekId = isRecord(result) ? result.gameweekId ?? result.gameweek_id : undefined;
  if (
    !isRecord(result) ||
    result.success !== true ||
    typeof result.message !== 'string' ||
    !isNullableNumber(gameweekId)
  ) {
    throw new ApiError('Wildcard activation result was returned in an unexpected format.', 502);
  }
  return {
    message: result.message,
    gameweekId,
  };
}

export async function getTransferHistory(): Promise<TransferHistoryEntry[]> {
  const { data: result, error } = await getSupabaseClient().rpc('mobile_get_transfer_history', {
    p_limit: 100,
  });
  if (error) throw new ApiError(`Unable to load transfer history: ${error.message}`, 500);
  if (!isRecord(result) || !Array.isArray(result.transfers)) {
    throw new ApiError('Transfer history was returned in an unexpected format.', 502);
  }
  return result.transfers.map((entry): TransferHistoryEntry => {
    if (
      !isRecord(entry) ||
      !Number.isInteger(entry.id) ||
      typeof entry.createdAt !== 'string' ||
      !Array.isArray(entry.moves)
    ) {
      throw new ApiError('Transfer history was returned in an unexpected format.', 502);
    }
    return {
      id: Number(entry.id),
      createdAt: entry.createdAt,
      gameweekNumber: isNullableNumber(entry.gameweekNumber) ? entry.gameweekNumber : null,
      penaltyPoints: isNullableNumber(entry.penaltyPoints) ? entry.penaltyPoints : null,
      moves: entry.moves.map((move) => {
        if (!isRecord(move)) throw new ApiError('Transfer history was returned in an unexpected format.', 502);
        return {
          playerOut: typeof move.playerOut === 'string' ? move.playerOut : null,
          playerIn: typeof move.playerIn === 'string' ? move.playerIn : null,
        };
      }),
    };
  });
}

function parsePositiveInteger(value: unknown, message: string): number {
    if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) {
      throw new ApiError(message, 502);
    }
    return value;
  }

  function parseNullablePositiveInteger(value: unknown, message: string): number | null {
    return value === null ? null : parsePositiveInteger(value, message);
  }

  function parseNullableFiniteNumber(value: unknown, message: string): number | null {
    if (value === null) return null;
    if (typeof value !== 'number' || !Number.isFinite(value)) throw new ApiError(message, 502);
    return value;
  }

  export async function getTransferHistoryAnalytics(): Promise<{
    transfers: TransferAnalyticsEntry[];
    analytics: ReturnType<typeof calculateTransferHistoryAnalytics>['analytics'];
  }> {
    const { data: result, error } = await getSupabaseClient().rpc('mobile_get_transfer_history_analytics', {
      p_limit: 100,
    });
    if (error) throw new ApiError(`Unable to load transfer history analytics: ${error.message}`, 500);
    if (
      !isRecord(result) ||
      !Array.isArray(result.transfers) ||
      !Array.isArray(result.transferDetails) ||
      !Array.isArray(result.members) ||
      !Array.isArray(result.gameweeks) ||
      !Array.isArray(result.scores) ||
      !Array.isArray(result.prices)
    ) {
      throw new ApiError('Transfer history analytics were returned in an unexpected format.', 502);
    }

    const detailsById = new Map<number, {
      fantasySeasonId: number | null;
      seasonId: number | null;
      gameweekId: number | null;
      playerInIds: number[];
      playerOutIds: number[];
    }>();
    for (const item of result.transferDetails) {
      if (!isRecord(item) || !Number.isSafeInteger(item.id)) {
        throw new ApiError('Transfer history analytics were returned in an unexpected format.', 502);
      }
      const parsePlayerIds = (ids: unknown): number[] => {
        if (!Array.isArray(ids) || ids.some((id) => typeof id !== 'number' || !Number.isSafeInteger(id) || id <= 0)) {
          throw new ApiError('Transfer history analytics were returned in an unexpected format.', 502);
        }
        return ids;
      };
      detailsById.set(Number(item.id), {
        fantasySeasonId: parseNullablePositiveInteger(item.fantasySeasonId, 'Transfer history analytics were returned in an unexpected format.'),
        seasonId: parseNullablePositiveInteger(item.seasonId, 'Transfer history analytics were returned in an unexpected format.'),
        gameweekId: parseNullablePositiveInteger(item.gameweekId, 'Transfer history analytics were returned in an unexpected format.'),
        playerInIds: parsePlayerIds(item.playerInIds),
        playerOutIds: parsePlayerIds(item.playerOutIds),
      });
    }

    const transfers: TransferAnalyticsEntry[] = result.transfers.map((item) => {
      if (
        !isRecord(item) ||
        !Number.isSafeInteger(item.id) ||
        typeof item.createdAt !== 'string' ||
        !Array.isArray(item.moves)
      ) {
        throw new ApiError('Transfer history analytics were returned in an unexpected format.', 502);
      }
      const details = detailsById.get(Number(item.id));
      if (!details) throw new ApiError('Transfer history analytics were returned in an unexpected format.', 502);
      return {
        id: Number(item.id),
        createdAt: item.createdAt,
        fantasySeasonId: details.fantasySeasonId,
        seasonId: details.seasonId,
        gameweekId: details.gameweekId,
        gameweekNumber: parseNullablePositiveInteger(item.gameweekNumber, 'Transfer history analytics were returned in an unexpected format.'),
        penaltyPoints: parseNullableFiniteNumber(item.penaltyPoints, 'Transfer history analytics were returned in an unexpected format.'),
        budgetImpact: null,
        moves: item.moves.map((move, index) => {
          if (!isRecord(move)) throw new ApiError('Transfer history analytics were returned in an unexpected format.', 502);
          return {
            playerOutId: details.playerOutIds[index] ?? null,
            playerInId: details.playerInIds[index] ?? null,
            playerOut: typeof move.playerOut === 'string' ? move.playerOut : null,
            playerIn: typeof move.playerIn === 'string' ? move.playerIn : null,
            budgetImpact: null,
            netPointsNextThreeGameweeks: null,
            scoredGameweeks: 0,
            scoringGameweeks: [],
          };
        }),
      };
    });

    const members: TransferMemberHistory[] = result.members.map((item) => {
      if (
        !isRecord(item) ||
        typeof item.cost !== 'number' ||
        !Number.isFinite(item.cost) ||
        typeof item.acquiredAt !== 'string' ||
        !(item.removedAt === null || typeof item.removedAt === 'string')
      ) {
        throw new ApiError('Transfer history analytics were returned in an unexpected format.', 502);
      }
      return {
        fantasySeasonId: parsePositiveInteger(item.fantasySeasonId, 'Transfer history analytics were returned in an unexpected format.'),
        playerId: parsePositiveInteger(item.playerId, 'Transfer history analytics were returned in an unexpected format.'),
        cost: item.cost,
        acquiredAt: item.acquiredAt,
        removedAt: item.removedAt,
      };
    });
    const gameweeks: TransferGameweekHistory[] = result.gameweeks.map((item) => {
      if (
        !isRecord(item) ||
        !Number.isSafeInteger(item.gameweekNumber) ||
        typeof item.status !== 'string' ||
        !(item.endDate === null || typeof item.endDate === 'string')
      ) {
        throw new ApiError('Transfer history analytics were returned in an unexpected format.', 502);
      }
      return {
        id: parsePositiveInteger(item.id, 'Transfer history analytics were returned in an unexpected format.'),
        seasonId: parsePositiveInteger(item.seasonId, 'Transfer history analytics were returned in an unexpected format.'),
        gameweekNumber: Number(item.gameweekNumber),
        status: item.status,
        endDate: item.endDate,
      };
    });
    const parseScore = (item: unknown): TransferScoreHistory => {
      if (!isRecord(item) || typeof item.points !== 'number' || !Number.isFinite(item.points)) {
        throw new ApiError('Transfer history analytics were returned in an unexpected format.', 502);
      }
      return {
        playerId: parsePositiveInteger(item.playerId, 'Transfer history analytics were returned in an unexpected format.'),
        gameweekId: parsePositiveInteger(item.gameweekId, 'Transfer history analytics were returned in an unexpected format.'),
        points: item.points,
      };
    };
    const scores = result.scores.map(parseScore);
    const prices: TransferPriceHistory[] = result.prices.map((item) => {
      if (!isRecord(item) || typeof item.price !== 'number' || !Number.isFinite(item.price)) {
        throw new ApiError('Transfer history analytics were returned in an unexpected format.', 502);
      }
      return {
        playerId: parsePositiveInteger(item.playerId, 'Transfer history analytics were returned in an unexpected format.'),
        gameweekId: parsePositiveInteger(item.gameweekId, 'Transfer history analytics were returned in an unexpected format.'),
        price: item.price,
      };
    });

    const currentFantasySeasonId = result.currentFantasySeasonId === null
      ? null
      : parsePositiveInteger(result.currentFantasySeasonId, 'Transfer history analytics were returned in an unexpected format.');
    const currentSeasonId = result.currentSeasonId === null
      ? null
      : parsePositiveInteger(result.currentSeasonId, 'Transfer history analytics were returned in an unexpected format.');
    return calculateTransferHistoryAnalytics({
      transfers,
      members,
      gameweeks,
      scores,
      prices,
      currentFantasySeasonId,
      currentSeasonId,
    });
  }
export async function activateChip(payload: {
  fantasySeasonId: number;
  chip: 'triple-captain' | 'bench-boost';
}): Promise<{ message: string; gameweekId: number | null }> {
  const functionName = payload.chip === 'triple-captain'
    ? 'mobile_activate_triple_captain'
    : 'mobile_activate_bench_boost';
  const { data: result, error } = await getSupabaseClient().rpc(functionName, {
    p_fantasy_season_id: payload.fantasySeasonId,
  });
  if (error) throw new ApiError(`Unable to activate ${payload.chip}: ${error.message}`, 400);
  if (isRecord(result) && result.success === false && typeof result.message === 'string') {
    throw new ApiError(result.message, 400);
  }
  const gameweekId = isRecord(result) ? result.gameweekId ?? result.gameweek_id : undefined;
  if (
    !isRecord(result) ||
    result.success !== true ||
    typeof result.message !== 'string' ||
    !isNullableNumber(gameweekId)
  ) {
    throw new ApiError('Chip activation result was returned in an unexpected format.', 502);
  }
  return {
    message: result.message,
    gameweekId,
  };
}

export async function updateGoals(payload: {
  targetPoints?: number | null;
  targetRank?: number | null;
}): Promise<{
  targetPoints: number | null;
  targetRank: number | null;
  totalPoints: number;
  globalRank: number | null;
}> {
  const { data: result, error } = await getSupabaseClient().rpc('mobile_update_goals', {
    p_target_points: payload.targetPoints ?? null,
    p_target_rank: payload.targetRank ?? null,
  });

  if (error) {
    throw new ApiError(`Unable to update personal goals: ${error.message}`, 400);
  }

  if (!isRecord(result)) {
    throw new ApiError('Goal update result was returned in an unexpected format.', 502);
  }

  return {
    targetPoints: isNullableNumber(result.targetPoints) ? result.targetPoints : null,
    targetRank: isNullableNumber(result.targetRank) ? result.targetRank : null,
    totalPoints: typeof result.totalPoints === 'number' ? result.totalPoints : 0,
    globalRank: isNullableNumber(result.globalRank) ? result.globalRank : null,
  };
}
