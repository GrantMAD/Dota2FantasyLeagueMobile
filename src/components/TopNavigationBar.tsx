import { formatPlayerPriceCompact } from '../lib/format-price';
import { useEffect, useState } from 'react';
import type { ComponentProps } from 'react';
import { SymbolView } from 'expo-symbols';
import { useRouter, type Href } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { getManagerAvatarUrl, getManagerProfile } from '@/src/features/account/api';
import { getPlayers } from '@/src/features/players/api';
import {
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  notificationActionFor,
  notificationCategoryForType,
  type ManagerNotification,
} from '@/src/features/notifications/api';
import { useAuth } from '@/src/lib/auth';
import { useMobileTheme } from '@/src/lib/theme';
import { isPremiumUser, PREMIUM_ENABLED } from '@/src/lib/premium';

type OpenDropdown = 'notifications' | 'profile' | 'search' | null;

const searchDestinations: { label: string; description: string; href: Href }[] = [
  { label: 'Dashboard', description: 'Points, rank, and season overview', href: '/' },
  { label: 'My Team', description: 'Squad, lineup, and transfers', href: '/team' },
  { label: 'Players', description: 'Search professional players', href: '/discover' },
  { label: 'Matches', description: 'Match Center and results', href: '/matches' },
  { label: 'Tournaments', description: 'Tournament schedule and results', href: '/tournaments' },
  { label: 'Gameweeks', description: 'Deadlines and fixtures', href: '/gameweeks' },
  { label: 'Squad Planner', description: 'Availability and upcoming fixtures', href: '/squad-planner' },
  { label: 'Leagues', description: 'Your leagues and standings', href: '/leagues' },
  { label: 'Friends', description: 'Follow managers and view their fantasy activity', href: '/friends' },
  { label: 'Leaderboard', description: 'Global manager rankings', href: '/leaderboard' },
  { label: 'Analytics', description: 'Performance and market insights', href: '/analytics' },
  { label: 'Season Recap', description: 'Review your season', href: '/season-recap' },
  { label: 'Notifications', description: 'Deadlines, scoring, and league updates', href: '/notifications' },
  { label: 'Learn', description: 'Fantasy learning center', href: '/learn' },
  { label: 'Rules', description: 'Official rules and scoring', href: '/rules' },
  { label: 'Help', description: 'Frequently asked questions', href: '/help' },
  { label: 'Report an issue', description: 'Submit a bug, error, or UI problem', href: '/report-issue' },
  { label: 'Profile', description: 'Manager identity and account settings', href: '/profile' },
  ...(PREMIUM_ENABLED
    ? [{ label: 'Premium Tools', description: 'Planned advanced fantasy tools', href: '/premium' as const }]
    : []),
];

const profileMenuItems: {
  label: string;
  href: Href;
  icon: ComponentProps<typeof SymbolView>['name'];
}[] = [
  { label: 'Friends', href: '/friends', icon: { ios: 'person.2', android: 'group', web: 'group' } },
  { label: 'Gameweeks', href: '/gameweeks', icon: { ios: 'calendar', android: 'calendar_month', web: 'calendar_month' } },
  { label: 'Squad Planner', href: '/squad-planner', icon: { ios: 'calendar.badge.clock', android: 'event_note', web: 'event_note' } },
  { label: 'Notifications', href: '/notifications', icon: { ios: 'bell', android: 'notifications', web: 'notifications' } },
  { label: 'Report Issue', href: '/report-issue', icon: { ios: 'exclamationmark.bubble.fill', android: 'feedback', web: 'feedback' } },
];

function getAvatarUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.toString() : null;
  } catch {
    return null;
  }
}

function getInitials(value: string): string {
  const initials = value.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('');
  return initials.toUpperCase() || '?';
}

function relativeTime(value: string): string {
  const timestamp = new Date(value).getTime();
  if (!Number.isFinite(timestamp)) return 'Date unavailable';
  const minutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60_000));
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return days < 7 ? `${days}d ago` : new Date(value).toLocaleDateString();
}

export function TopNavigationBar() {
  const { session, signOut } = useAuth();
  const { colors, theme } = useMobileTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const insets = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();
  const [openDropdown, setOpenDropdown] = useState<OpenDropdown>(null);
  const [avatarFailed, setAvatarFailed] = useState<string | null>(null);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [notificationActionError, setNotificationActionError] = useState<string | null>(null);
  const [premiumTooltipVisible, setPremiumTooltipVisible] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [debouncedSearchText, setDebouncedSearchText] = useState('');
  const [dismissedNotificationIds, setDismissedNotificationIds] = useState<number[]>([]);
  const user = session?.user;
  const profileQuery = useQuery({
    queryKey: ['manager-profile'],
    queryFn: getManagerProfile,
    enabled: Boolean(user),
    staleTime: 60_000,
  });
  const avatarQuery = useQuery({
    queryKey: ['manager-avatar', user?.id],
    queryFn: () => {
      if (!user) throw new Error('Authentication is required to load the profile image.');
      return getManagerAvatarUrl(user.id);
    },
    enabled: Boolean(user),
    staleTime: 60_000,
  });
  const notificationsQuery = useQuery({
    queryKey: ['notifications', 'preview'],
    queryFn: () => getNotifications('all', 5),
    enabled: Boolean(user),
    staleTime: 30_000,
  });
  const markRead = useMutation({
    mutationFn: markNotificationRead,
    onSuccess: () => Promise.all([
      queryClient.invalidateQueries({ queryKey: ['notifications'] }),
      queryClient.invalidateQueries({ queryKey: ['dashboard-whats-new'] }),
    ]),
    onError: (error) => setNotificationActionError(
      error instanceof Error ? error.message : 'Unable to open this notification.'
    ),
  });
  const markAllRead = useMutation({
    mutationFn: markAllNotificationsRead,
    onSuccess: () => Promise.all([
      queryClient.invalidateQueries({ queryKey: ['notifications'] }),
      queryClient.invalidateQueries({ queryKey: ['dashboard-whats-new'] }),
    ]),
    onError: (error) => setNotificationActionError(
      error instanceof Error ? error.message : 'Unable to mark all notifications as read.'
    ),
  });
  const playerSearchQuery = useQuery({
    queryKey: ['global-player-search', debouncedSearchText],
    queryFn: () => getPlayers({
      search: debouncedSearchText,
      role: '',
      teamId: null,
      availableOnly: false,
      offset: 0,
      limit: 5,
    }),
    enabled: openDropdown === 'search' && debouncedSearchText.length > 0,
    staleTime: 30_000,
  });

  const metadata = user?.user_metadata;
  const avatarUrl = getAvatarUrl(avatarQuery.data ?? metadata?.avatar_url ?? metadata?.picture);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearchText(searchText.trim()), 250);
    return () => clearTimeout(timer);
  }, [searchText]);

  if (!user) return null;

  const userLabel =
    profileQuery.data?.displayName?.trim() ||
    profileQuery.data?.username ||
    (typeof metadata?.full_name === 'string' ? metadata.full_name : null) ||
    user.email?.split('@')[0] ||
    'Manager';
  const rawNotifications = notificationsQuery.data?.notifications ?? [];
  const notifications = rawNotifications.filter((n) => !dismissedNotificationIds.includes(n.id));
  const unreadCount = notificationsQuery.data?.unreadCount ?? 0;
  const dropdownWidth = Math.min(360, width - 24);
  const palette = theme === 'dark'
    ? {
        panel: '#0f172a',
        elevated: '#1e293b',
        border: '#334155',
        text: '#f8fafc',
        secondaryText: '#cbd5e1',
        mutedText: '#94a3b8',
        accent: '#5eead4',
        error: '#fca5a5',
      }
    : {
        panel: '#ffffff',
        elevated: '#f1f5f9',
        border: '#cbd5e1',
        text: '#0f172a',
        secondaryText: '#334155',
        mutedText: '#64748b',
        accent: '#0f766e',
        error: '#b91c1c',
      };

  function closeDropdown() {
    setOpenDropdown(null);
    setPremiumTooltipVisible(false);
  }

  function openNotification(notification: ManagerNotification) {
    const action = notificationActionFor(notification);
    const navigate = () => {
      setNotificationActionError(null);
      closeDropdown();
      router.push(action.href);
    };
    if (notification.is_read) {
      navigate();
      return;
    }
    markRead.mutate(notification.id, { onSuccess: navigate });
  }

  async function handleSignOut() {
    setSignOutError(null);
    setSigningOut(true);
    try {
      await signOut();
      closeDropdown();
    } catch (error) {
      setSignOutError(error instanceof Error ? error.message : 'Unable to sign out. Please try again.');
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <>
      <SafeAreaView className="border-b border-slate-800 bg-slate-950" edges={['top', 'left', 'right']}>
        <View className="h-14 flex-row items-center justify-between px-4">
          <Text className="flex-1 text-sm font-bold uppercase tracking-[2px] text-brand-400">Fantasy Dota</Text>
          <View className="flex-row items-center gap-3">
            <Pressable
              accessibilityLabel="Search players and pages"
              accessibilityRole="button"
              className="h-11 w-11 items-center justify-center rounded-full"
              onPress={() => {
                setSearchText('');
                setOpenDropdown('search');
              }}
            >
              <SymbolView
                name={{ ios: 'magnifyingglass', android: 'search', web: 'search' }}
                size={22}
                tintColor={colors.tabBarInactive}
              />
            </Pressable>
            <Pressable
              accessibilityLabel={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}
              accessibilityRole="button"
              accessibilityState={{ expanded: openDropdown === 'notifications' }}
              className="h-11 w-11 items-center justify-center rounded-full"
              onPress={() => setOpenDropdown(openDropdown === 'notifications' ? null : 'notifications')}
            >
              <SymbolView
                name={{ ios: 'bell', android: 'notifications', web: 'notifications' }}
                size={23}
                tintColor={colors.tabBarInactive}
              />
              {unreadCount > 0 ? (
                <View className="absolute right-0 top-0 min-h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1">
                  <Text className="text-[9px] font-bold text-white">{unreadCount > 99 ? '99+' : unreadCount}</Text>
                </View>
              ) : null}
            </Pressable>
            <Pressable
              accessibilityLabel="Open profile menu"
              accessibilityRole="button"
              accessibilityState={{ expanded: openDropdown === 'profile' }}
              className="h-10 w-10 items-center justify-center overflow-hidden rounded-full border-2 border-brand-500 bg-slate-800"
              onPress={() => {
                setSignOutError(null);
                setPremiumTooltipVisible(false);
                setOpenDropdown(openDropdown === 'profile' ? null : 'profile');
              }}
            >
              {avatarUrl && avatarUrl !== avatarFailed ? (
                <Image
                  accessibilityLabel={`${userLabel} profile image`}
                  className="h-full w-full"
                  onError={() => setAvatarFailed(avatarUrl)}
                  source={{ uri: avatarUrl }}
                />
              ) : (
                <Text className="text-sm font-bold text-white">{getInitials(userLabel)}</Text>
              )}
            </Pressable>
          </View>
        </View>
      </SafeAreaView>

      <Modal
        animationType="fade"
        onRequestClose={closeDropdown}
        statusBarTranslucent
        transparent
        visible={openDropdown !== null}
      >
        <View style={{ flex: 1 }}>
          <Pressable
            accessibilityLabel="Close menu"
            accessibilityRole="button"
            style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(0, 0, 0, 0.35)' }}
            onPress={closeDropdown}
          />
          <View
            style={{
              position: 'absolute',
              right: 12,
              top: insets.top + 64,
              width: dropdownWidth,
              maxHeight: height * 0.78,
              overflow: 'hidden',
              borderRadius: 16,
              borderWidth: 1,
              borderColor: palette.border,
              backgroundColor: palette.panel,
              elevation: 16,
            }}
          >
            {openDropdown === 'profile' ? (
              <ScrollView contentContainerStyle={{ padding: 12 }} showsVerticalScrollIndicator={false}>
                <View style={{ marginBottom: 8, borderBottomWidth: 1, borderBottomColor: palette.border, paddingBottom: 12 }}>
                  <View
                    style={{
                      minHeight: 92,
                      justifyContent: 'center',
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: theme === 'dark' ? '#115e59' : '#99f6e4',
                      backgroundColor: theme === 'dark' ? '#102a2a' : '#f0fdfa',
                      paddingHorizontal: 12,
                      paddingVertical: 10,
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Pressable
                        accessibilityLabel={`Open profile for ${userLabel}`}
                        accessibilityRole="button"
                        accessibilityState={{ disabled: signingOut }}
                        disabled={signingOut}
                        className="min-h-10 flex-1 justify-center"
                        onPress={() => {
                          closeDropdown();
                          router.push('/profile');
                        }}
                      >
                        <Text numberOfLines={1} style={{ color: palette.text, fontSize: 15, fontWeight: '700' }}>
                          {userLabel}
                        </Text>
                      </Pressable>
                      {PREMIUM_ENABLED && isPremiumUser(profileQuery.data) ? (
                        <Pressable
                          accessibilityLabel="Premium subscription"
                          accessibilityHint="Shows information about your Premium subscription"
                          accessibilityRole="button"
                          accessibilityState={{ expanded: premiumTooltipVisible }}
                          style={{
                            minHeight: 28,
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 4,
                            borderRadius: 999,
                            borderWidth: 1,
                            borderColor: theme === 'dark' ? '#fbbf24' : '#b45309',
                            backgroundColor: theme === 'dark' ? '#422006' : '#fffbeb',
                            paddingHorizontal: 8,
                          }}
                          onPress={() => setPremiumTooltipVisible((visible) => !visible)}
                        >
                          <SymbolView
                            name={{ ios: 'crown.fill', android: 'workspace_premium', web: 'workspace_premium' }}
                            size={13}
                            tintColor="#fbbf24"
                          />
                          <Text style={{
                            color: theme === 'dark' ? '#fcd34d' : '#92400e',
                            fontSize: 10,
                            fontWeight: '700',
                          }}>
                            Premium
                          </Text>
                        </Pressable>
                      ) : null}
                    </View>
                    {PREMIUM_ENABLED && premiumTooltipVisible && isPremiumUser(profileQuery.data) ? (
                      <Text
                        accessibilityRole="text"
                        style={{
                          marginTop: 4,
                          color: palette.secondaryText,
                          fontSize: 12,
                          lineHeight: 20,
                        }}
                      >
                        Your account has an active Premium subscription.
                      </Text>
                    ) : null}
                    {user.email ? (
                      <Text numberOfLines={1} style={{ marginTop: 4, color: palette.mutedText, fontSize: 12 }}>
                        {user.email}
                      </Text>
                    ) : null}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ disabled: signingOut }}
                      disabled={signingOut}
                      className="mt-2 min-h-10 flex-row items-center justify-between"
                      onPress={() => {
                        closeDropdown();
                        router.push('/profile');
                      }}
                    >
                      <Text style={{ color: palette.accent, fontSize: 12, fontWeight: '700' }}>View profile</Text>
                      <SymbolView
                        name={{ ios: 'arrow.up.right', android: 'arrow_outward', web: 'arrow_outward' }}
                        size={14}
                        tintColor={palette.accent}
                      />
                    </Pressable>
                  </View>
                  {avatarQuery.isError ? (
                    <Text accessibilityRole="alert" style={{ marginTop: 8, paddingHorizontal: 8, color: palette.error, fontSize: 12 }}>
                      {avatarQuery.error.message}
                    </Text>
                  ) : null}
                </View>
                <View>
                  {PREMIUM_ENABLED && !isPremiumUser(profileQuery.data) ? (
                    <Pressable
                      accessibilityLabel="Upgrade to Premium"
                      accessibilityRole="button"
                      accessibilityState={{ disabled: signingOut }}
                      disabled={signingOut}
                      style={{
                        minHeight: 44,
                        flexDirection: 'row',
                        alignItems: 'center',
                        borderRadius: 10,
                        borderWidth: 1,
                        borderColor: theme === 'dark' ? 'rgba(245, 158, 11, 0.35)' : 'rgba(217, 119, 6, 0.35)',
                        backgroundColor: theme === 'dark' ? 'rgba(245, 158, 11, 0.12)' : 'rgba(251, 191, 36, 0.12)',
                        paddingHorizontal: 12,
                        marginBottom: 4,
                      }}
                      onPress={() => {
                        closeDropdown();
                        router.push('/premium');
                      }}
                    >
                      <SymbolView
                        name={{ ios: 'crown.fill', android: 'workspace_premium', web: 'workspace_premium' }}
                        size={18}
                        tintColor={theme === 'dark' ? '#fbbf24' : '#b45309'}
                      />
                      <Text
                        style={{
                          marginLeft: 12,
                          color: theme === 'dark' ? '#fcd34d' : '#92400e',
                          fontSize: 14,
                          fontWeight: '700',
                        }}
                      >
                        Upgrade to Premium
                      </Text>
                    </Pressable>
                  ) : null}
                  {profileMenuItems.map((item) => (
                    <Pressable
                      key={item.label}
                      accessibilityRole="button"
                      accessibilityState={{ disabled: signingOut }}
                      disabled={signingOut}
                      style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', borderRadius: 8, paddingHorizontal: 12 }}
                      onPress={() => {
                        closeDropdown();
                        router.push(item.href);
                      }}
                    >
                      <SymbolView name={item.icon} size={18} tintColor={palette.mutedText} />
                      <Text style={{ marginLeft: 12, color: palette.secondaryText, fontSize: 14, fontWeight: '500' }}>{item.label}</Text>
                    </Pressable>
                  ))}
                </View>
                <Pressable
                  accessibilityLabel="Explore more: planning, competitions, insights, and help"
                  accessibilityRole="button"
                  accessibilityState={{ disabled: signingOut }}
                  disabled={signingOut}
                  style={{
                    minHeight: 64,
                    flexDirection: 'row',
                    alignItems: 'center',
                    marginTop: 6,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: palette.border,
                    backgroundColor: palette.elevated,
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                  }}
                  onPress={() => {
                    closeDropdown();
                    router.push('/more');
                  }}
                >
                  <View
                    style={{
                      width: 36,
                      height: 36,
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderRadius: 10,
                      backgroundColor: theme === 'dark' ? '#134e4a' : '#ccfbf1',
                    }}
                  >
                    <SymbolView
                      name={{ ios: 'square.grid.2x2', android: 'apps', web: 'apps' }}
                      size={18}
                      tintColor={palette.accent}
                    />
                  </View>
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={{ color: palette.text, fontSize: 14, fontWeight: '600' }}>Explore more</Text>
                    <Text style={{ marginTop: 3, color: palette.mutedText, fontSize: 11 }}>
                      Planning, competitions, insights & help
                    </Text>
                  </View>
                  <SymbolView
                    name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
                    size={16}
                    tintColor={palette.accent}
                  />
                </Pressable>
                {signOutError ? (
                  <Text accessibilityRole="alert" style={{ paddingHorizontal: 8, paddingTop: 8, color: palette.error, fontSize: 14 }}>
                    {signOutError}
                  </Text>
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ disabled: signingOut, busy: signingOut }}
                  disabled={signingOut}
                  style={{
                    minHeight: 44,
                    flexDirection: 'row',
                    alignItems: 'center',
                    marginTop: 8,
                    borderTopWidth: 1,
                    borderTopColor: palette.border,
                    paddingHorizontal: 12,
                    paddingTop: 8,
                  }}
                  onPress={() => void handleSignOut()}
                >
                  {signingOut ? (
                    <ActivityIndicator accessibilityLabel="Signing out" color={palette.error} />
                  ) : (
                    <SymbolView
                      name={{ ios: 'rectangle.portrait.and.arrow.right', android: 'logout', web: 'logout' }}
                      size={18}
                      tintColor={palette.error}
                    />
                  )}
                  <Text style={{ marginLeft: 12, color: palette.error, fontSize: 14, fontWeight: '600' }}>
                    {signingOut ? 'Signing out...' : 'Sign out'}
                  </Text>
                </Pressable>
              </ScrollView>
            ) : openDropdown === 'notifications' ? (
              <View>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: palette.border, paddingHorizontal: 16, paddingVertical: 12 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text style={{ color: palette.text, fontWeight: '700', fontSize: 14 }}>Notifications</Text>
                    {unreadCount ? (
                      <View style={{ borderRadius: 999, backgroundColor: theme === 'dark' ? '#134e4a' : '#ccfbf1', paddingHorizontal: 8, paddingVertical: 2 }}>
                        <Text style={{ color: palette.accent, fontSize: 11, fontWeight: '700' }}>{unreadCount} unread</Text>
                      </View>
                    ) : null}
                  </View>
                  {unreadCount > 0 || markAllRead.isPending ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={markAllRead.isPending ? 'Marking notifications as read' : 'Mark all notifications as read'}
                      accessibilityState={{ disabled: markAllRead.isPending, busy: markAllRead.isPending }}
                      disabled={markAllRead.isPending}
                      style={{ minHeight: 28, flexDirection: 'row', alignItems: 'center', gap: 4 }}
                      onPress={() => markAllRead.mutate()}
                    >
                      {markAllRead.isPending ? (
                        <ActivityIndicator accessibilityLabel="Loading mark-all action" size="small" color={palette.accent} />
                      ) : (
                        <SymbolView
                          name={{ ios: 'checkmark.circle.fill', android: 'done_all', web: 'done_all' }}
                          size={14}
                          tintColor={palette.accent}
                        />
                      )}
                      <Text style={{ color: palette.accent, fontSize: 12, fontWeight: '600' }}>
                        {markAllRead.isPending ? 'Marking...' : 'Mark all read'}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
                {notificationsQuery.isPending ? (
                  <View style={{ alignItems: 'center', justifyContent: 'center', paddingVertical: 32 }}>
                    <ActivityIndicator accessibilityLabel="Loading notifications" color="#14b8a6" />
                  </View>
                ) : notificationsQuery.isError ? (
                  <View accessibilityRole="alert" style={{ paddingHorizontal: 16, paddingVertical: 20 }}>
                    <Text style={{ color: palette.error, fontSize: 14 }}>Notifications could not be loaded.</Text>
                    <Text style={{ marginTop: 8, color: palette.error, fontSize: 12, lineHeight: 20 }}>
                      {notificationsQuery.error instanceof Error
                        ? notificationsQuery.error.message
                        : 'Please try again.'}
                    </Text>
                    <Pressable accessibilityRole="button" style={{ marginTop: 8, minHeight: 40, justifyContent: 'center' }} onPress={() => void notificationsQuery.refetch()}>
                      <Text style={{ color: palette.text, fontWeight: '600' }}>Try again</Text>
                    </Pressable>
                  </View>
                ) : notifications.length ? (
                  <ScrollView style={{ maxHeight: 340 }} showsVerticalScrollIndicator={false}>
                    {notifications.map((notification) => (
                      <View
                        key={notification.id}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'flex-start',
                          borderBottomWidth: 1,
                          borderBottomColor: palette.border,
                          paddingHorizontal: 16,
                          paddingVertical: 12,
                          backgroundColor: notification.is_read
                            ? 'transparent'
                            : (theme === 'dark' ? 'rgba(30, 41, 59, 0.4)' : 'rgba(241, 245, 249, 0.7)'),
                        }}
                      >
                        <Pressable
                          accessibilityRole="button"
                          style={{ flexDirection: 'row', flex: 1, minWidth: 0, paddingRight: 8 }}
                          disabled={markRead.isPending}
                          onPress={() => openNotification(notification)}
                        >
                          <View
                            style={{
                              width: 8,
                              height: 8,
                              marginTop: 6,
                              marginRight: 10,
                              borderRadius: 4,
                              backgroundColor: palette.accent,
                              opacity: notification.is_read ? 0 : 1,
                            }}
                          />
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                              <Text
                                style={{
                                  flex: 1,
                                  color: palette.text,
                                  fontWeight: notification.is_read ? '600' : '700',
                                  fontSize: 13,
                                }}
                                numberOfLines={1}
                              >
                                {notification.title}
                              </Text>
                              <Text style={{ color: palette.mutedText, fontSize: 10, flexShrink: 0 }}>
                                {relativeTime(notification.created_at)}
                              </Text>
                            </View>
                            <Text
                              style={{
                                marginTop: 3,
                                color: notification.is_read ? palette.mutedText : palette.secondaryText,
                                fontSize: 12,
                                lineHeight: 18,
                              }}
                              numberOfLines={2}
                            >
                              {notification.message}
                            </Text>
                            <Text
                              style={{
                                marginTop: 4,
                                color: palette.mutedText,
                                fontSize: 10,
                                letterSpacing: 0.5,
                                textTransform: 'uppercase',
                                fontWeight: '600',
                              }}
                            >
                              {notificationCategoryForType(notification.type) ?? 'Update'}
                            </Text>
                          </View>
                        </Pressable>

                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingTop: 2 }}>
                          {!notification.is_read ? (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`Mark "${notification.title}" as read`}
                              style={{
                                width: 28,
                                height: 28,
                                borderRadius: 14,
                                alignItems: 'center',
                                justifyContent: 'center',
                                backgroundColor: theme === 'dark' ? 'rgba(94, 234, 212, 0.15)' : 'rgba(15, 118, 110, 0.1)',
                              }}
                              onPress={() => markRead.mutate(notification.id)}
                            >
                              <SymbolView
                                name={{ ios: 'checkmark', android: 'check', web: 'check' }}
                                size={13}
                                tintColor={palette.accent}
                              />
                            </Pressable>
                          ) : null}
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Dismiss "${notification.title}"`}
                            style={{
                              width: 28,
                              height: 28,
                              borderRadius: 14,
                              alignItems: 'center',
                              justifyContent: 'center',
                              backgroundColor: theme === 'dark' ? 'rgba(148, 163, 184, 0.12)' : 'rgba(100, 116, 139, 0.1)',
                            }}
                            onPress={() => {
                              setDismissedNotificationIds((prev) => [...prev, notification.id]);
                            }}
                          >
                            <SymbolView
                              name={{ ios: 'xmark', android: 'close', web: 'close' }}
                              size={12}
                              tintColor={palette.mutedText}
                            />
                          </Pressable>
                        </View>
                      </View>
                    ))}
                  </ScrollView>
                ) : (
                  <View style={{ paddingHorizontal: 16, paddingVertical: 28 }}>
                    <Text style={{ textAlign: 'center', color: palette.text, fontWeight: '600' }}>You are all caught up</Text>
                    <Text style={{ marginTop: 4, textAlign: 'center', color: palette.mutedText, fontSize: 12 }}>New updates will appear here.</Text>
                  </View>
                )}
                {notificationActionError ? (
                  <Text accessibilityRole="alert" style={{ paddingHorizontal: 16, paddingBottom: 8, color: palette.error, fontSize: 12 }}>
                    {notificationActionError}
                  </Text>
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  style={{
                    minHeight: 48,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderTopWidth: 1,
                    borderTopColor: palette.border,
                    paddingHorizontal: 16,
                  }}
                  onPress={() => {
                    closeDropdown();
                    router.push('/notifications');
                  }}
                >
                  <Text style={{ color: palette.accent, fontWeight: '600' }}>View all notifications</Text>
                </Pressable>
              </View>
            ) : openDropdown === 'search' ? (
              <View style={{ padding: 14 }}>
                <Text style={{ color: palette.text, fontSize: 16, fontWeight: '700', marginBottom: 10 }}>
                  Search players and pages
                </Text>
                <TextInput
                  accessibilityLabel="Search players and pages"
                  autoCapitalize="none"
                  autoCorrect={false}
                  onChangeText={setSearchText}
                  placeholder="Find a pro player, page, or feature"
                  placeholderTextColor={palette.mutedText}
                  returnKeyType="search"
                  style={{
                    minHeight: 44,
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor: palette.border,
                    backgroundColor: palette.elevated,
                    color: palette.text,
                    paddingHorizontal: 12,
                    marginBottom: 8,
                  }}
                  value={searchText}
                />
                <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                  {searchText.trim().length > 0 && debouncedSearchText !== searchText.trim() ? (
                    <View style={{ minHeight: 48, justifyContent: 'center' }}>
                      <ActivityIndicator accessibilityLabel="Searching players" color="#14b8a6" />
                    </View>
                  ) : null}
                  {playerSearchQuery.isFetching ? (
                    <View style={{ minHeight: 48, justifyContent: 'center' }}>
                      <ActivityIndicator accessibilityLabel="Searching players" color="#14b8a6" />
                    </View>
                  ) : null}
                  {playerSearchQuery.isError ? (
                    <View accessibilityRole="alert" style={{ paddingVertical: 8 }}>
                      <Text style={{ color: palette.error, fontSize: 12, lineHeight: 18 }}>
                        {playerSearchQuery.error instanceof Error
                          ? playerSearchQuery.error.message
                          : 'Unable to search players.'}
                      </Text>
                      <Pressable accessibilityRole="button" onPress={() => void playerSearchQuery.refetch()}>
                        <Text style={{ color: palette.accent, fontSize: 13, fontWeight: '600', marginTop: 6 }}>
                          Retry player search
                        </Text>
                      </Pressable>
                    </View>
                  ) : null}
                  {debouncedSearchText === searchText.trim()
                    ? playerSearchQuery.data?.players.map((player) => (
                    <Pressable
                      key={`player-${player.id}`}
                      accessibilityRole="button"
                      style={{ minHeight: 52, justifyContent: 'center', borderBottomWidth: 1, borderBottomColor: palette.border, paddingHorizontal: 4 }}
                      onPress={() => {
                        closeDropdown();
                        router.push(`/player/${player.id}`);
                      }}
                    >
                      <Text style={{ color: palette.text, fontSize: 14, fontWeight: '600' }}>
                        {player.in_game_name || player.name}
                      </Text>
                      <Text style={{ marginTop: 3, color: palette.mutedText, fontSize: 12 }}>
                        {player.team_name || 'Free Agent'} · {player.primary_role || 'Player'}
                        {player.current_price === null ? '' : ` · ${formatPlayerPriceCompact(player.current_price)}`}
                      </Text>
                    </Pressable>
                    ))
                    : null}
                  {searchDestinations
                    .filter((item) => `${item.label} ${item.description}`.toLowerCase().includes(searchText.trim().toLowerCase()))
                    .slice(0, 8)
                    .map((item) => (
                      <Pressable
                        key={item.label}
                        accessibilityRole="button"
                        style={{ minHeight: 52, justifyContent: 'center', borderBottomWidth: 1, borderBottomColor: palette.border, paddingHorizontal: 4 }}
                        onPress={() => {
                          closeDropdown();
                          router.push(item.href);
                        }}
                      >
                        <Text style={{ color: palette.text, fontSize: 14, fontWeight: '600' }}>{item.label}</Text>
                        <Text style={{ marginTop: 3, color: palette.mutedText, fontSize: 12 }}>{item.description}</Text>
                      </Pressable>
                    ))}
                  {searchText.trim().length > 0 &&
                  !playerSearchQuery.isPending &&
                  !playerSearchQuery.isError &&
                  !playerSearchQuery.data?.players.length &&
                  !searchDestinations.some((item) => `${item.label} ${item.description}`.toLowerCase().includes(searchText.trim().toLowerCase())) ? (
                    <Text style={{ paddingVertical: 16, textAlign: 'center', color: palette.mutedText, fontSize: 13 }}>
                      No players or pages found.
                    </Text>
                  ) : null}
                </ScrollView>
              </View>
            ) : null}
          </View>
        </View>
      </Modal>
    </>
  );
}
